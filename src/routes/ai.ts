import { Hono } from 'hono';

type AIEnv = {
  Bindings: { DB: D1Database; AI?: any };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const aiApp = new Hono<AIEnv>();

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isStaff = (r: string) => isAdmin(r) || ['teacher', 'exam_controller', 'accountant', 'librarian'].includes(r);

async function ensureAITables(db: D1Database) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_settings (tenant_id TEXT PRIMARY KEY, provider TEXT DEFAULT 'workers_ai', model_name TEXT DEFAULT '@cf/zai-org/glm-4.7-flash', api_key TEXT DEFAULT '', custom_persona TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_chat_history (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, engine_used TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`)
  ]);
}

async function safeAll(db: D1Database, sql: string, ...binds: any[]) {
  try { return (await db.prepare(sql).bind(...binds).all<any>()).results || []; } catch { return []; }
}
async function safeFirst(db: D1Database, sql: string, ...binds: any[]) {
  try { return await db.prepare(sql).bind(...binds).first<any>(); } catch { return null; }
}

async function buildSchoolContext(db: D1Database, tid: string, user: AIEnv['Variables']['user']) {
  const today = new Date().toISOString().slice(0, 10);
  const tenant = await safeFirst(db, 'SELECT name, motto, eiin, sms_balance FROM tenants WHERE id = ?', tid);
  const notices = await safeAll(db, 'SELECT title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 5', tid);

  if (user.role === 'student' || user.role === 'parent') {
    const link = await safeFirst(db, 'SELECT student_id FROM portal_links WHERE user_id = ? AND tenant_id = ?', user.userId, tid);
    const st = link?.student_id ? await safeFirst(db, 'SELECT name, student_uid, class_name, section, roll FROM students WHERE id = ? AND tenant_id = ?', link.student_id, tid) : null;
    const diaries = st ? await safeAll(db, 'SELECT subject, homework, diary_date FROM diaries WHERE tenant_id = ? AND class_name = ? ORDER BY rowid DESC LIMIT 5', tid, st.class_name) : [];
    const results = st ? await safeAll(db, 'SELECT st.subject_name, r.total_obtained, r.grade, r.gpa FROM subject_result_records r JOIN exam_mark_structures st ON r.structure_id = st.id JOIN exams e ON r.exam_id = e.id WHERE r.tenant_id = ? AND r.student_id = ? AND e.is_published = 1 ORDER BY r.rowid DESC LIMIT 8', tid, link.student_id) : [];
    return {
      summary: { school: tenant?.name || 'School', role: user.role, student: st?.name || user.name, className: st?.class_name || '-', noticesCount: notices.length },
      promptText: `Institution: ${tenant?.name || 'School'}. User Role: ${user.role} (${user.name}). Linked Student: ${st ? `${st.name}, ${st.class_name} (${st.section}), Roll ${st.roll}` : 'Not linked yet'}. Recent Homework: ${JSON.stringify(diaries)}. Published Results: ${JSON.stringify(results)}. Notices: ${JSON.stringify(notices)}.`
    };
  }

  const [stdCount, attRows, ledgerRows, exams, overdueBooks] = await Promise.all([
    safeFirst(db, 'SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0', tid),
    safeAll(db, 'SELECT status, COUNT(*) as cnt FROM attendance WHERE tenant_id = ? AND att_date = ? GROUP BY status', tid, today),
    safeAll(db, 'SELECT entry_type, SUM(amount) as total FROM ledger_entries WHERE tenant_id = ? GROUP BY entry_type', tid),
    safeAll(db, 'SELECT exam_name, class_name, is_published FROM exams WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 5', tid),
    safeFirst(db, "SELECT COUNT(*) as cnt FROM library_issues WHERE tenant_id = ? AND status = 'Issued' AND due_date < ?", tid, today)
  ]);

  const classBreakdown = await safeAll(db, 'SELECT class_name, COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0 GROUP BY class_name', tid);
  const presentToday = attRows.find((a: any) => a.status === 'Present')?.cnt || 0;
  const absentToday = attRows.find((a: any) => a.status === 'Absent')?.cnt || 0;
  const income = ledgerRows.find((l: any) => l.entry_type === 'Income')?.total || 0;
  const expense = ledgerRows.find((l: any) => l.entry_type === 'Expense')?.total || 0;

  return {
    summary: { school: tenant?.name || 'School', students: stdCount?.cnt || 0, presentToday, absentToday, income, expense, overdueBooks: overdueBooks?.cnt || 0 },
    promptText: `Institution: ${tenant?.name || 'School'} (EIIN: ${tenant?.eiin || 'N/A'}). Date: ${today}. User: ${user.name} (${user.role}). Total Active Students: ${stdCount?.cnt || 0}. Class-wise counts: ${JSON.stringify(classBreakdown)}. Today's Attendance: Present=${presentToday}, Absent=${absentToday}. Accounts: Total Income=BDT ${income}, Total Expense=BDT ${expense}, Net=BDT ${income - expense}. Overdue Library Books: ${overdueBooks?.cnt || 0}. Recent Exams: ${JSON.stringify(exams)}. Recent Notices: ${JSON.stringify(notices)}.`
  };
}

async function callHybridAI(env: AIEnv['Bindings'], tid: string, messages: { role: string; content: string }[], maxTokens = 1400) {
  const cfg = await safeFirst(env.DB, 'SELECT * FROM ai_settings WHERE tenant_id = ?', tid);
  const provider = cfg?.provider || 'workers_ai';
  const apiKey = String(cfg?.api_key || '').trim();
  const modelName = String(cfg?.model_name || '').trim();

  if (apiKey && provider === 'gemini') {
    try {
      const m = modelName || 'gemini-2.5-flash';
      const sys = messages.filter(x => x.role === 'system').map(x => x.content).join('\n');
      const contents = messages.filter(x => x.role !== 'system').map(x => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] }));
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}), contents, generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4 } })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return { text: txt, engine: `Gemini (${m})` };
      }
    } catch {}
  }

  if (apiKey && (provider === 'groq' || provider === 'openrouter')) {
    try {
      const url = provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
      const m = modelName || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'meta-llama/llama-3.3-70b-instruct:free');
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: m, messages, max_tokens: maxTokens, temperature: 0.4 })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.choices?.[0]?.message?.content;
        if (txt) return { text: txt, engine: `${provider.toUpperCase()} (${m})` };
      }
    } catch {}
  }

  if (env.AI) {
    const candidates = Array.from(new Set([
      provider === 'workers_ai' && modelName ? modelName : '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/meta/llama-3.1-8b-instruct-fast'
    ]));
    for (const m of candidates) {
      try {
        const res: any = await env.AI.run(m, { messages, max_tokens: maxTokens });
        const txt = res?.response || res?.choices?.[0]?.message?.content || '';
        if (txt && String(txt).trim()) return { text: String(txt).trim(), engine: `Workers AI (${m.split('/').pop()})` };
      } catch {}
    }
  }

  return { text: '', engine: 'local_fallback' };
}

// Ultra-fast non-reasoning JSON extractor (avoids slow thinking loops)
async function callFastJsonAI(env: AIEnv['Bindings'], tid: string, messages: { role: string; content: string }[], maxTokens = 3200) {
  const cfg = await safeFirst(env.DB, 'SELECT * FROM ai_settings WHERE tenant_id = ?', tid);
  const provider = cfg?.provider || 'workers_ai';
  const apiKey = String(cfg?.api_key || '').trim();
  const modelName = String(cfg?.model_name || '').trim();

  if (apiKey && provider === 'gemini') {
    try {
      const m = modelName || 'gemini-2.5-flash';
      const sys = messages.filter(x => x.role === 'system').map(x => x.content).join('\n');
      const contents = messages.filter(x => x.role !== 'system').map(x => ({ role: 'user', parts: [{ text: x.content }] }));
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
          contents,
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.1, responseMimeType: 'application/json' }
        })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return { text: txt, engine: `Gemini (${m})` };
      }
    } catch {}
  }

  if (apiKey && (provider === 'groq' || provider === 'openrouter')) {
    try {
      const url = provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
      const m = modelName || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'meta-llama/llama-3.3-70b-instruct:free');
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: m, messages, max_tokens: maxTokens, temperature: 0.1 })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.choices?.[0]?.message?.content;
        if (txt) return { text: txt, engine: `${provider.toUpperCase()}` };
      }
    } catch {}
  }

  if (env.AI) {
    for (const m of ['@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.3-70b-instruct-fp8-fast']) {
      try {
        const res: any = await env.AI.run(m, { messages, max_tokens: maxTokens, temperature: 0.1 });
        const txt = res?.response || res?.choices?.[0]?.message?.content || '';
        if (txt && String(txt).trim()) return { text: String(txt).trim(), engine: `Workers AI (${m.split('/').pop()})` };
      } catch {}
    }
  }
  return { text: '', engine: 'none' };
}

async function callVisionAI(env: AIEnv['Bindings'], tid: string, prompt: string, dataUrl: string, mimeType = 'image/jpeg', maxTokens = 2600) {
  const cfg = await safeFirst(env.DB, 'SELECT * FROM ai_settings WHERE tenant_id = ?', tid);
  const provider = cfg?.provider || 'workers_ai';
  const apiKey = String(cfg?.api_key || '').trim();
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  if (apiKey && provider === 'gemini') {
    try {
      const m = cfg?.model_name || 'gemini-2.5-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: base64 } }] }],
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.1, responseMimeType: 'application/json' }
        })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return { text: txt, engine: `Gemini Vision` };
      }
    } catch {}
  }

  if (apiKey && (provider === 'groq' || provider === 'openrouter') && mimeType.startsWith('image/')) {
    try {
      const url = provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
      const m = provider === 'groq' ? 'meta-llama/llama-4-scout-17b-16e-instruct' : (cfg?.model_name || 'google/gemma-3-27b-it:free');
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: m,
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }],
          max_tokens: maxTokens,
          temperature: 0.1
        })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.choices?.[0]?.message?.content;
        if (txt) return { text: txt, engine: `${provider.toUpperCase()} Vision` };
      }
    } catch {}
  }

  if (env.AI && mimeType.startsWith('image/')) {
    // Only try the two fastest vision models to avoid long timeouts
    for (const m of ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it']) {
      try {
        const res: any = await env.AI.run(m, {
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }],
          max_tokens: maxTokens,
          temperature: 0.1
        });
        const txt = res?.response || res?.choices?.[0]?.message?.content || '';
        if (txt && String(txt).trim()) return { text: String(txt).trim(), engine: `Workers AI Vision` };
      } catch {}
    }
  }

  return { text: '', engine: 'none' };
}

function extractJsonBlock(raw: string, expectArray = false) {
  const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
  if (!cleaned) return null;
  try {
    const direct = JSON.parse(cleaned);
    if (expectArray && Array.isArray(direct)) return direct;
    if (expectArray && Array.isArray(direct?.students)) return direct.students;
    if (!expectArray && direct && typeof direct === 'object') return direct;
  } catch {}

  if (expectArray) {
    const s = cleaned.indexOf('['), e = cleaned.lastIndexOf(']');
    if (s !== -1 && e > s) {
      try { return JSON.parse(cleaned.slice(s, e + 1)); } catch {}
    }
    // Salvage individual JSON objects if array was truncated near token limit
    if (s !== -1) {
      const objs: any[] = [];
      const matches = cleaned.slice(s).match(/\{[^{}]+\}/g) || [];
      for (const m of matches) {
        try { const o = JSON.parse(m); if (o && (o.name || o.nameBn)) objs.push(o); } catch {}
      }
      if (objs.length) return objs;
    }
  } else {
    const s = cleaned.indexOf('{'), e = cleaned.lastIndexOf('}');
    if (s !== -1 && e > s) {
      try { return JSON.parse(cleaned.slice(s, e + 1)); } catch {}
    }
  }
  return null;
}

aiApp.get('/hub', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensureAITables(c.env.DB);
  const [cfg, history, ctx] = await Promise.all([
    safeFirst(c.env.DB, 'SELECT provider, model_name, custom_persona, (CASE WHEN api_key != "" THEN 1 ELSE 0 END) as has_key FROM ai_settings WHERE tenant_id = ?', u.tenantId),
    safeAll(c.env.DB, 'SELECT id, role, content, engine_used, created_at FROM ai_chat_history WHERE tenant_id = ? AND user_id = ? ORDER BY rowid DESC LIMIT 30', u.tenantId, u.userId),
    buildSchoolContext(c.env.DB, u.tenantId, u)
  ]);
  return c.json({
    settings: cfg || { provider: 'workers_ai', model_name: '@cf/zai-org/glm-4.7-flash', custom_persona: '', has_key: 0 },
    hasWorkersAI: !!c.env.AI,
    history: history.reverse(),
    stats: ctx.summary
  });
});

aiApp.post('/settings', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAITables(c.env.DB);
  const b: any = await c.req.json();
  const prev = await safeFirst(c.env.DB, 'SELECT api_key FROM ai_settings WHERE tenant_id = ?', u.tenantId);
  const nextKey = b.clearKey ? '' : (b.apiKey && b.apiKey !== '***' ? String(b.apiKey).trim() : (prev?.api_key || ''));
  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO ai_settings (tenant_id, provider, model_name, api_key, custom_persona, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(u.tenantId, b.provider || 'workers_ai', b.modelName || '@cf/zai-org/glm-4.7-flash', nextKey, b.customPersona || '', new Date().toISOString()).run();
  return c.json({ success: true });
});

aiApp.delete('/history', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensureAITables(c.env.DB);
  await c.env.DB.prepare('DELETE FROM ai_chat_history WHERE tenant_id = ? AND user_id = ?').bind(u.tenantId, u.userId).run();
  return c.json({ success: true });
});

aiApp.post('/chat', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensureAITables(c.env.DB);
  const b: any = await c.req.json();
  const msg = String(b.message || '').trim();
  if (!msg) return c.json({ error: 'Empty message' }, 400);

  const [ctx, past, cfg] = await Promise.all([
    buildSchoolContext(c.env.DB, u.tenantId, u),
    safeAll(c.env.DB, 'SELECT role, content FROM ai_chat_history WHERE tenant_id = ? AND user_id = ? ORDER BY rowid DESC LIMIT 6', u.tenantId, u.userId),
    safeFirst(c.env.DB, 'SELECT custom_persona FROM ai_settings WHERE tenant_id = ?', u.tenantId)
  ]);

  const sysPrompt = `You are EduCore AI Copilot, an accurate assistant for a Bangladeshi Education Management System.
Respond in the SAME language the user writes in (natural Bengali or clear English).
${cfg?.custom_persona ? `Custom School Persona: ${cfg.custom_persona}\n` : ''}Live Database Context: ${ctx.promptText}`;

  const messages = [
    { role: 'system', content: sysPrompt },
    ...past.reverse().map((m: any) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) })),
    { role: 'user', content: msg }
  ];

  let out = await callHybridAI(c.env, u.tenantId, messages, 1500);
  if (!out.text) {
    out = {
      text: `লাইভ স্কুল সামারি (${ctx.summary.school}): মোট শিক্ষার্থী ${ctx.summary.students ?? '-'}, আজকের উপস্থিতি ${ctx.summary.presentToday ?? 0}, অনুপস্থিত ${ctx.summary.absentToday ?? 0}, আয় ৳${ctx.summary.income ?? 0}, ব্যয় ৳${ctx.summary.expense ?? 0}।`,
      engine: 'Local Analytics'
    };
  }

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO ai_chat_history (id, tenant_id, user_id, role, content, engine_used) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, u.userId, 'user', msg, ''),
    c.env.DB.prepare('INSERT INTO ai_chat_history (id, tenant_id, user_id, role, content, engine_used) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, u.userId, 'assistant', out.text, out.engine)
  ]);

  return c.json({ reply: out.text, engine: out.engine, stats: ctx.summary });
});

aiApp.post('/generate-questions', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const count = Math.min(15, Math.max(1, Number(b.count || 5)));
  const qType = b.qType || 'MCQ';
  const lang = b.language === 'bn' ? 'Bangla (বাংলা)' : 'English';

  const prompt = `Generate exactly ${count} high-quality ${b.difficulty || 'Medium'} difficulty ${qType} questions for ${b.className}, Subject: ${b.subjectName}, Chapter: ${b.chapter || 'General'}, Topic: ${b.topic || 'Core concepts'}. Language: ${lang}.
Return ONLY a valid JSON array of objects with keys: "questionText", "options" (4 strings if MCQ else []), "correctAnswer", "marks" (default ${qType === 'MCQ' ? 1 : 5}).`;

  const out = await callFastJsonAI(c.env, u.tenantId, [
    { role: 'system', content: 'You are an expert Bangladesh NCTB question setter. Output strictly valid JSON array only.' },
    { role: 'user', content: prompt }
  ], 2000);

  let questions: any[] = extractJsonBlock(out.text, true) || [];
  if (!Array.isArray(questions) || !questions.length) {
    questions = Array.from({ length: count }, (_, idx) => ({
      questionText: `${b.subjectName} (${b.topic || b.chapter || b.className}) — Sample ${qType} Question #${idx + 1}`,
      options: qType === 'MCQ' ? ['Option A', 'Option B', 'Option C', 'Option D'] : [],
      correctAnswer: qType === 'MCQ' ? 'Option A' : 'Model answer outline',
      marks: qType === 'MCQ' ? 1 : 5
    }));
  }

  return c.json({ questions, engine: out.engine || 'Template Fallback' });
});

aiApp.post('/save-questions', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const qs = Array.isArray(b.questions) ? b.questions : [];
  if (!qs.length) return c.json({ error: 'No questions to save' }, 400);

  await c.env.DB.prepare(`CREATE TABLE IF NOT EXISTS question_bank (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, subject_name TEXT NOT NULL, chapter TEXT DEFAULT '', topic TEXT DEFAULT '', q_type TEXT NOT NULL, difficulty TEXT DEFAULT 'Medium', question_text TEXT NOT NULL, options_json TEXT DEFAULT '[]', correct_answer TEXT DEFAULT '', marks REAL DEFAULT 1, tags TEXT DEFAULT '', created_by TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`).run();

  const stmts = qs.map((q: any) =>
    c.env.DB.prepare(
      'INSERT INTO question_bank (id, tenant_id, class_name, subject_name, chapter, topic, q_type, difficulty, question_text, options_json, correct_answer, marks, tags, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(
      crypto.randomUUID(), u.tenantId, b.className || 'Class 9', b.subjectName || 'General',
      b.chapter || '', b.topic || '', b.qType || 'MCQ', b.difficulty || 'Medium',
      String(q.questionText || ''), JSON.stringify(Array.isArray(q.options) ? q.options : []),
      String(q.correctAnswer || ''), Number(q.marks || 1), 'AI-Generated', u.email
    )
  );
  await c.env.DB.batch(stmts);
  return c.json({ success: true, savedCount: stmts.length });
});

aiApp.post('/draft-notice', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const tenant = await safeFirst(c.env.DB, 'SELECT name FROM tenants WHERE id = ?', u.tenantId);
  const lang = b.language === 'en' ? 'English' : 'formal Bangla (বাংলা)';
  const out = await callFastJsonAI(c.env, u.tenantId, [
    { role: 'system', content: 'Draft a crisp official school notice. Return JSON: {"title":"short headline","body":"full notice text"}.' },
    { role: 'user', content: `School: ${tenant?.name || 'Our School'}. Topic: ${b.topic}. Audience: ${b.audience || 'All Students & Guardians'}. Language: ${lang}.` }
  ], 900);

  let title = b.topic, body = out.text;
  const parsed = extractJsonBlock(out.text, false);
  if (parsed?.title) title = parsed.title;
  if (parsed?.body) body = parsed.body;
  if (!body) body = `এতদ্বারা ${tenant?.name || 'প্রতিষ্ঠানের'} সংশ্লিষ্ট সকলের অবগতির জন্য জানানো যাচ্ছে যে, ${b.topic}। সকলকে যথাসময়ে নির্দেশনা অনুসরণ করার অনুরোধ করা হলো।`;
  return c.json({ title, body, engine: out.engine });
});

aiApp.post('/publish-notice', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  await c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, String(b.title || '').trim(), new Date().toISOString().slice(0, 10)).run();
  return c.json({ success: true });
});

aiApp.post('/lesson-plan', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const lang = b.language === 'en' ? 'English' : 'Bangla (বাংলা)';
  const out = await callFastJsonAI(c.env, u.tenantId, [
    { role: 'system', content: 'You are a master educator. Return JSON: {"plan":"40-minute structured lesson plan","homework":"concise 2-3 sentence homework"}.' },
    { role: 'user', content: `Class: ${b.className}, Subject: ${b.subject}, Topic: ${b.topic}. Language: ${lang}.` }
  ], 1200);

  let plan = out.text, homework = `${b.topic} — অনুশীলন ও মূল পয়েন্টসমূহ খাতায় লিখে আনবে।`;
  const parsed = extractJsonBlock(out.text, false);
  if (parsed?.plan) plan = parsed.plan;
  if (parsed?.homework) homework = parsed.homework;
  if (!plan) plan = `পাঠের উদ্দেশ্য: ${b.topic} সম্পর্কে ধারণা স্পষ্ট করা।\n১০ মি.: পূর্বজ্ঞান যাচাই\n২০ মি.: মূল আলোচনা ও উদাহরণ\n১০ মি.: মূল্যায়ন ও প্রশ্নোত্তর।`;
  return c.json({ plan, homework, engine: out.engine });
});

aiApp.post('/post-diary', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  await c.env.DB.prepare('INSERT INTO diaries (id, tenant_id, class_name, subject, homework, diary_date) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.className, b.subject, b.homework, b.diaryDate || new Date().toISOString().slice(0, 10)).run();
  return c.json({ success: true });
});

// Fast AI Student Extractor (1-3s for text PDFs, Vision for scanned images)
aiApp.post('/extract-student', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const mode = b.mode === 'bulk' ? 'bulk' : 'single';
  const rawText = String(b.rawText || '').trim().slice(0, 24000);
  const imageDataUrl = String(b.imageDataUrl || '').trim();
  const pdfBase64 = String(b.pdfBase64 || '').trim();

  if (!rawText && !imageDataUrl && !pdfBase64) {
    return c.json({ error: 'কোনো টেক্সট, ছবি বা PDF পাওয়া যায়নি।' }, 400);
  }

  const singlePrompt = `Extract student & parent info from this Bangladeshi school document (Birth Certificate, NID, Admission Form). Return ONLY JSON object with keys (empty string if missing):
{"name":"","nameBn":"","regNo":"","className":"","section":"","shift":"","groupName":"","roll":"","sessionYear":"","dob":"YYYY-MM-DD","gender":"Male/Female","bloodGroup":"","religion":"","birthRegNo":"","fatherName":"","fatherNameBn":"","fatherNid":"","fatherDob":"YYYY-MM-DD","fatherOccupation":"","fatherPhone":"","motherName":"","motherNameBn":"","motherNid":"","motherDob":"YYYY-MM-DD","motherOccupation":"","motherPhone":"","guardianPhone":"","villageBn":"","postOfficeBn":"","upazila":"","district":"","presentAddress":"","permanentAddress":""}`;

  const bulkPrompt = `Extract EVERY student row from this Bangladeshi school list/table. Rows may be separated by "|" and newlines. Return ONLY a JSON array: [{"name":"","nameBn":"","studentUid":"","className":"","section":"","shift":"","groupName":"","roll":1,"sessionYear":"","gender":"","guardianPhone":"","fatherName":"","motherName":"","dob":"","bloodGroup":"","presentAddress":""}]. Output strictly JSON array only, no extra text.`;

  const prompt = mode === 'bulk' ? bulkPrompt : singlePrompt;
  let out = { text: '', engine: '' };

  // Priority 1: Fast Text Extraction when PDF text is available
  if (rawText.length >= 25) {
    out = await callFastJsonAI(c.env, u.tenantId, [
      { role: 'system', content: 'You extract structured student JSON strictly without commentary or markdown.' },
      { role: 'user', content: `${prompt}\n\nTEXT:\n${rawText}` }
    ], 3200);
  }

  // Priority 2: Vision Extraction (Scanned PDF / Image)
  if (!out.text) {
    const cfg = await safeFirst(c.env.DB, 'SELECT provider, api_key FROM ai_settings WHERE tenant_id = ?', u.tenantId);
    const hasGemini = cfg?.provider === 'gemini' && String(cfg?.api_key || '').trim();
    if (hasGemini && pdfBase64) {
      out = await callVisionAI(c.env, u.tenantId, prompt, pdfBase64, 'application/pdf', 3200);
    }
    if (!out.text && imageDataUrl) {
      const mime = imageDataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
      out = await callVisionAI(c.env, u.tenantId, prompt, imageDataUrl, mime, 2600);
    }
  }

  if (!out.text) {
    return c.json({
      error: 'স্ক্যানকৃত ছবি/PDF থেকে তথ্য পড়া যায়নি। স্পষ্ট ছবি দিন অথবা AI Copilot Settings-এ ফ্রি Gemini Key বসান।'
    }, 422);
  }

  if (mode === 'bulk') {
    const arr = extractJsonBlock(out.text, true);
    if (!Array.isArray(arr) || !arr.length) {
      return c.json({ error: 'PDF থেকে শিক্ষার্থী তালিকা আলাদা করা যায়নি। ফাইলটি সিলেক্টেবল টেক্সট PDF বা Excel হিসেবে দিন।' }, 422);
    }
    return c.json({ students: arr, engine: out.engine });
  } else {
    const obj = extractJsonBlock(out.text, false);
    if (!obj || typeof obj !== 'object') {
      return c.json({ error: 'স্ক্যানকৃত ডকুমেন্ট থেকে তথ্য পাওয়া যায়নি।' }, 422);
    }
    return c.json({ student: obj, engine: out.engine });
  }
});
