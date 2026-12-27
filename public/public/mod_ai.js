window.EduCoreAI = {
  hub: null,
  loadedKey: '',
  loading: false,
  busyMsg: '',
  subTab: 'chat',
  genQuestions: [],
  genMeta: null,
  noticeDraft: null,
  lessonDraft: null,

  currentKey() {
    const { S } = window.EC;
    return `${S.data?.tenant?.id || ''}::${S.user?.id || S.user?.userId || ''}`;
  },

  async ensureHub(force = false) {
    const k = this.currentKey();
    if (!force && this.hub && this.loadedKey === k) return;
    if (this.loading) return;
    this.loading = true;
    try {
      this.hub = await window.EC.api('/api/ai/hub');
      this.loadedKey = k;
    } finally {
      this.loading = false;
    }
  },

  fmt(txt) {
    const { esc } = window.EC;
    return esc(txt || '')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\n/g, '<br>');
  },

  render() {
    const { S } = window.EC;
    const role = S.user?.role || '';
    const isAdm = ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(role);
    const isStaff = isAdm || ['teacher', 'exam_controller', 'accountant', 'librarian'].includes(role);

    if (!this.hub || this.loadedKey !== this.currentKey()) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">Initializing EduCore AI Studio...</div>';
    }

    const tabs = [['chat', 'AI Copilot Chat']];
    if (isStaff) tabs.push(['qgen', 'AI Question Generator'], ['lesson', 'Lesson Plan & Diary']);
    if (isAdm) tabs.push(['notice', 'AI Notice Writer'], ['settings', 'AI Engine & Free Keys']);

    const st = this.hub.stats || {};
    const engBadge = this.hub.hasWorkersAI
      ? '<span class="badge badge-ok">Built-in Workers AI Active</span>'
      : '<span class="badge badge-warn">Key / Fallback Mode</span>';

    return `
      <div class="ec-card" style="background:linear-gradient(135deg,#0F2942 0%,#163A5C 60%,#0D9488 100%);color:#FFF;border:none">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <h2 style="margin:0;font-size:19px">✨ EduCore AI Studio & Copilot</h2>
            <div style="font-size:12px;opacity:.9;margin-top:2px">Live Database Connected • Bilingual (বাংলা + English) • Zero-Cost Hybrid Engine</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            ${engBadge}
            ${st.students !== undefined ? `<span class="badge" style="background:rgba(255,255,255,.18);color:#FFF">Students: ${st.students} | Present: ${st.presentToday || 0}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="tabs-bar">
        ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCoreAI.subTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
      </div>

      ${this.busyMsg ? `<div class="ec-card" style="background:#EFF6FF;border-color:#93C5FD;color:#1E3A8A;font-weight:600">⏳ ${window.EC.esc(this.busyMsg)}</div>` : ''}

      ${this.subTab === 'chat' ? this.renderChat(role) : ''}
      ${this.subTab === 'qgen' && isStaff ? this.renderQGen() : ''}
      ${this.subTab === 'lesson' && isStaff ? this.renderLesson() : ''}
      ${this.subTab === 'notice' && isAdm ? this.renderNotice() : ''}
      ${this.subTab === 'settings' && isAdm ? this.renderSettings() : ''}
    `;
  },

  renderChat(role) {
    const { esc } = window.EC;
    const hist = this.hub.history || [];
    const chips = (role === 'student' || role === 'parent')
      ? [
          'আমার আজকের হোমওয়ার্ক ও রেজাল্টের সামারি দাও',
          'নিউটনের গতির ৩টি সূত্র সহজ বাংলায় উদাহরণসহ বুঝিয়ে দাও',
          'English Grammar: Active থেকে Passive Voice করার সহজ নিয়ম বলো',
          'পরীক্ষায় ভালো ফলাফলের জন্য ৭ দিনের একটি স্টাডি রুটিন দাও'
        ]
      : [
          'স্কুলের আজকের উপস্থিতি, শিক্ষার্থী ও আয়-ব্যয়ের পূর্ণ বিশ্লেষণ দাও',
          'অনুপস্থিতি কমানোর জন্য কার্যকর ৫টি পদক্ষেপ প্রস্তাব করো',
          'ক্লাস ৯-এর শিক্ষার্থীদের পড়াশোনার মান বাড়াতে শিক্ষকদের জন্য গাইডলাইন দাও',
          'অভিভাবক সমাবেশের জন্য একটি সুন্দর ও পেশাদার বক্তব্য তৈরি করো'
        ];

    return `
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <b>Smart School Copilot (Live Data + Study Tutor)</b>
          <button class="btn btn-outline btn-sm" onclick="EduCoreAI.clearHistory()">Clear Chat</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${chips.map(c => `<button type="button" class="btn btn-outline btn-sm" style="border-radius:16px;font-size:11.5px" onclick="EduCoreAI.quickAsk(this.textContent)">${esc(c)}</button>`).join('')}
        </div>

        <div id="aiChatBox" style="height:360px;overflow-y:auto;background:#F8FAFC;border:1px solid var(--ec-border);border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:10px">
          ${hist.length ? hist.map((m, idx) => `
            <div style="max-width:86%;align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};background:${m.role === 'user' ? 'var(--ec-navy)' : '#FFF'};color:${m.role === 'user' ? '#FFF' : 'var(--ec-text)'};border:1px solid ${m.role === 'user' ? 'transparent' : 'var(--ec-border)'};padding:10px 13px;border-radius:10px;box-shadow:0 1px 2px rgba(0,0,0,.04)">
              <div style="font-size:10.5px;opacity:.75;margin-bottom:3px;display:flex;justify-content:space-between;gap:10px">
                <span>${m.role === 'user' ? 'You' : `✨ AI (${esc(m.engine_used || 'Copilot')})`}</span>
                ${m.role !== 'user' ? `<a href="javascript:void(0)" style="color:var(--ec-teal);text-decoration:none;font-weight:600" onclick="EduCoreAI.copyMsg(${idx})">Copy</a>` : ''}
              </div>
              <div style="font-size:13px;line-height:1.55">${this.fmt(m.content)}</div>
            </div>
          `).join('') : '<div style="margin:auto;text-align:center;color:var(--ec-muted)"><div style="font-size:28px">🤖</div><b>যেকোনো প্রশ্ন করুন!</b><br><small>স্কুলের লাইভ তথ্য বিশ্লেষণ, পড়াশোনা, গণিত, বিজ্ঞান, বাংলা বা ইংরেজি—সবকিছুর উত্তর পাবেন।</small></div>'}
        </div>

        <form onsubmit="EduCoreAI.sendChat(event)" style="display:flex;gap:8px;margin-top:10px">
          <input id="aiChatInput" placeholder="বাংলা বা ইংরেজিতে আপনার প্রশ্ন লিখুন..." required autocomplete="off">
          <button class="btn btn-primary" type="submit" style="white-space:nowrap">Send ✨</button>
        </form>
      </div>
    `;
  },

  renderQGen() {
    const { esc } = window.EC;
    return `
      <div class="ec-card">
        <h3>AI Exam Question Generator → Direct Save to Question Bank</h3>
        <form onsubmit="EduCoreAI.generateQuestions(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option selected>Class 9</option><option>Class 10</option><option>Class 11</option><option>Class 12</option></select></div>
            <div><label>Subject</label><input name="subjectName" required placeholder="e.g. Physics / বাংলা / English"></div>
            <div><label>Chapter</label><input name="chapter" placeholder="Chapter 2"></div>
            <div><label>Topic</label><input name="topic" required placeholder="e.g. Motion / সমাস / Tense"></div>
            <div><label>Question Type</label><select name="qType"><option value="MCQ">MCQ (4 Options)</option><option value="CQ">Creative Question (CQ)</option><option value="Short">Short Question</option></select></div>
            <div><label>Difficulty</label><select name="difficulty"><option>Easy</option><option selected>Medium</option><option>Hard</option></select></div>
            <div><label>Count</label><input name="count" type="number" min="1" max="15" value="5"></div>
            <div><label>Language</label><select name="language"><option value="bn">বাংলা (Bangla)</option><option value="en">English</option></select></div>
          </div>
          <button class="btn btn-primary">✨ Generate Questions with AI</button>
        </form>
      </div>

      ${this.genQuestions.length ? `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <b>Generated ${this.genQuestions.length} Questions (${esc(this.genMeta?.engine || '')})</b>
            <button class="btn btn-success" onclick="EduCoreAI.saveGeneratedQuestions()">💾 Save All Directly to Question Bank</button>
          </div>
          ${this.genQuestions.map((q, i) => `
            <div style="border:1px solid var(--ec-border);border-radius:6px;padding:10px;margin-bottom:8px;background:#F8FAFC">
              <div><b>Q${i + 1} (${q.marks || 1} Marks):</b> ${esc(q.questionText)}</div>
              ${Array.isArray(q.options) && q.options.length ? `<div style="margin:6px 0;font-size:12px;color:var(--ec-muted)">${q.options.map((o, j) => `<span>(${String.fromCharCode(65 + j)}) ${esc(o)}</span>`).join(' &nbsp;|&nbsp; ')}</div>` : ''}
              <div style="font-size:12px;color:var(--ec-success)"><b>Answer:</b> ${esc(q.correctAnswer)}</div>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `;
  },

  renderLesson() {
    const { esc } = window.EC;
    return `
      <div class="ec-card">
        <h3>AI Lesson Plan & Homework Generator → Digital Diary</h3>
        <form onsubmit="EduCoreAI.generateLesson(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option selected>Class 9</option><option>Class 10</option><option>Class 11</option></select></div>
            <div><label>Subject</label><input name="subject" required placeholder="Mathematics / বিজ্ঞান"></div>
            <div><label>Topic</label><input name="topic" required placeholder="Pythagoras Theorem / সালোকসংশ্লেষণ"></div>
            <div><label>Language</label><select name="language"><option value="bn">বাংলা</option><option value="en">English</option></select></div>
          </div>
          <button class="btn btn-primary">✨ Generate 40-Min Lesson Plan & Homework</button>
        </form>
      </div>

      ${this.lessonDraft ? `
        <div class="ec-card">
          <h4>40-Minute Class Lesson Plan (${esc(this.lessonDraft.engine || '')})</h4>
          <div style="background:#F8FAFC;border:1px solid var(--ec-border);padding:12px;border-radius:6px;margin:8px 0;line-height:1.6">${this.fmt(this.lessonDraft.plan)}</div>
          <h4>Homework for Digital Diary</h4>
          <textarea id="aiHwText" rows="3" style="margin:6px 0">${esc(this.lessonDraft.homework)}</textarea>
          <button class="btn btn-success" onclick="EduCoreAI.postToDiary()">📅 Post Directly to Digital Diary</button>
        </div>
      ` : ''}
    `;
  },

  renderNotice() {
    const { esc } = window.EC;
    return `
      <div class="ec-card">
        <h3>AI Official Notice & Circular Writer → Website & Portals</h3>
        <form onsubmit="EduCoreAI.draftNotice(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Notice Topic</label><input name="topic" required placeholder="e.g. ঈদের ছুটি ও পরীক্ষা পেছানোর নোটিশ"></div>
            <div><label>Target Audience</label><input name="audience" value="All Students, Teachers & Guardians"></div>
            <div><label>Language</label><select name="language"><option value="bn">বাংলা (Bangla)</option><option value="en">English</option></select></div>
          </div>
          <button class="btn btn-primary">✨ Draft Official Notice</button>
        </form>
      </div>

      ${this.noticeDraft ? `
        <div class="ec-card">
          <label>Notice Headline (Website Notice Board)</label>
          <input id="aiNoticeTitle" value="${esc(this.noticeDraft.title)}" style="margin-bottom:8px">
          <label>Full Notice Body (Copy/Print)</label>
          <textarea id="aiNoticeBody" rows="6">${esc(this.noticeDraft.body)}</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn btn-success" onclick="EduCoreAI.publishNotice()">📢 Publish Headline to School Website & Portals</button>
            <button class="btn btn-outline" onclick="EduCoreAI.printNotice()">🖨️ Print Notice</button>
          </div>
        </div>
      ` : ''}
    `;
  },

  renderSettings() {
    const { esc } = window.EC;
    const cfg = this.hub.settings || {};
    return `
      <div class="ec-card">
        <h3>AI Provider & Unlimited Free Key Configuration</h3>
        <p style="color:var(--ec-muted);margin:6px 0 12px">Built-in <b>Cloudflare Workers AI</b> works automatically with zero API key. To get unlimited high-speed capacity, you may optionally add a free key from <b>Groq</b> (console.groq.com), <b>Google AI Studio</b> (aistudio.google.com), or <b>OpenRouter</b>.</p>
        <form onsubmit="EduCoreAI.saveSettings(event)">
          <div class="ec-grid">
            <div>
              <label>AI Engine Provider</label>
              <select name="provider" id="aiProvSel" onchange="EduCoreAI.onProviderChange(this.value)">
                <option value="workers_ai" ${cfg.provider === 'workers_ai' ? 'selected' : ''}>Cloudflare Workers AI (Built-in Free)</option>
                <option value="groq" ${cfg.provider === 'groq' ? 'selected' : ''}>Groq Cloud (Free API Key - Ultra Fast)</option>
                <option value="gemini" ${cfg.provider === 'gemini' ? 'selected' : ''}>Google Gemini (Free API Key)</option>
                <option value="openrouter" ${cfg.provider === 'openrouter' ? 'selected' : ''}>OpenRouter (:free Models Key)</option>
              </select>
            </div>
            <div>
              <label>Model Name</label>
              <input name="modelName" id="aiModelInp" value="${esc(cfg.model_name || '@cf/zai-org/glm-4.7-flash')}" list="aiModelPresets">
              <datalist id="aiModelPresets">
                <option value="@cf/zai-org/glm-4.7-flash">
                <option value="@cf/meta/llama-3.3-70b-instruct-fp8-fast">
                <option value="@cf/meta/llama-3.1-8b-instruct-fast">
                <option value="llama-3.3-70b-versatile">
                <option value="gemini-2.5-flash">
                <option value="meta-llama/llama-3.3-70b-instruct:free">
              </datalist>
            </div>
            <div>
              <label>Optional Free API Key ${cfg.has_key ? '(Saved ✓)' : ''}</label>
              <input name="apiKey" type="password" placeholder="${cfg.has_key ? '*** (Saved - leave blank to keep)' : 'Optional unless using Gemini/Groq'}">
            </div>
          </div>
          <label>Custom School AI Instructions / Persona</label>
          <textarea name="customPersona" rows="2" placeholder="e.g. Always greet politely as Ideal High School AI Assistant.">${esc(cfg.custom_persona || '')}</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn btn-primary">Save AI Configuration</button>
            ${cfg.has_key ? `<button type="button" class="btn btn-danger btn-sm" onclick="EduCoreAI.clearKey()">Remove Saved Key</button>` : ''}
          </div>
        </form>
      </div>
    `;
  },

  onProviderChange(p) {
    const defaults = {
      workers_ai: '@cf/zai-org/glm-4.7-flash',
      groq: 'llama-3.3-70b-versatile',
      gemini: 'gemini-2.5-flash',
      openrouter: 'meta-llama/llama-3.3-70b-instruct:free'
    };
    const el = document.getElementById('aiModelInp');
    if (el && defaults[p]) el.value = defaults[p];
  },

  scrollChat() {
    setTimeout(() => {
      const box = document.getElementById('aiChatBox');
      if (box) box.scrollTop = box.scrollHeight;
    }, 50);
  },

  async quickAsk(text) {
    const inp = document.getElementById('aiChatInput');
    if (inp) inp.value = text;
    await this.runChat(text);
  },

  async sendChat(e) {
    e.preventDefault();
    const inp = document.getElementById('aiChatInput');
    const msg = inp.value.trim();
    if (!msg) return;
    inp.value = '';
    await this.runChat(msg);
  },

  async runChat(msg) {
    this.busyMsg = 'AI Copilot চিন্তা করছে...';
    window.EC.renderApp();
    try {
      await window.EC.api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message: msg }) });
      await this.ensureHub(true);
    } catch (err) {
      alert(err.message);
    } finally {
      this.busyMsg = '';
      window.EC.renderApp();
      this.scrollChat();
    }
  },

  copyMsg(idx) {
    const txt = this.hub?.history?.[idx]?.content || '';
    navigator.clipboard?.writeText(txt);
    alert('Copied!');
  },

  async clearHistory() {
    if (!confirm('Clear AI chat history?')) return;
    await window.EC.api('/api/ai/history', { method: 'DELETE' });
    await this.ensureHub(true);
    window.EC.renderApp();
  },

  async generateQuestions(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    this.busyMsg = 'AI প্রশ্ন তৈরি করছে...';
    window.EC.renderApp();
    try {
      const res = await window.EC.api('/api/ai/generate-questions', { method: 'POST', body: JSON.stringify(data) });
      this.genQuestions = res.questions || [];
      this.genMeta = { ...data, engine: res.engine };
    } catch (err) {
      alert(err.message);
    } finally {
      this.busyMsg = '';
      window.EC.renderApp();
    }
  },

  async saveGeneratedQuestions() {
    if (!this.genQuestions.length || !this.genMeta) return;
    const res = await window.EC.api('/api/ai/save-questions', {
      method: 'POST',
      body: JSON.stringify({ ...this.genMeta, questions: this.genQuestions })
    });
    if (window.EduCoreAcademics) window.EduCoreAcademics.hub = null;
    alert(`${res.savedCount}টি প্রশ্ন সরাসরি Question Bank-এ সেভ হয়েছে!`);
  },

  async generateLesson(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    this.busyMsg = 'AI লেসন প্ল্যান তৈরি করছে...';
    window.EC.renderApp();
    try {
      const res = await window.EC.api('/api/ai/lesson-plan', { method: 'POST', body: JSON.stringify(data) });
      this.lessonDraft = { ...data, ...res };
    } catch (err) {
      alert(err.message);
    } finally {
      this.busyMsg = '';
      window.EC.renderApp();
    }
  },

  async postToDiary() {
    if (!this.lessonDraft) return;
    const hw = document.getElementById('aiHwText').value.trim();
    await window.EC.api('/api/ai/post-diary', {
      method: 'POST',
      body: JSON.stringify({ className: this.lessonDraft.className, subject: this.lessonDraft.subject, homework: hw })
    });
    alert('Homework posted to Digital Diary!');
    await window.EC.refreshData();
  },

  async draftNotice(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    this.busyMsg = 'AI অফিসিয়াল নোটিশ লিখছে...';
    window.EC.renderApp();
    try {
      this.noticeDraft = await window.EC.api('/api/ai/draft-notice', { method: 'POST', body: JSON.stringify(data) });
    } catch (err) {
      alert(err.message);
    } finally {
      this.busyMsg = '';
      window.EC.renderApp();
    }
  },

  async publishNotice() {
    const title = document.getElementById('aiNoticeTitle').value.trim();
    if (!title) return;
    await window.EC.api('/api/ai/publish-notice', { method: 'POST', body: JSON.stringify({ title }) });
    alert('Notice published to School Website & Portals!');
    await window.EC.refreshData();
  },

  printNotice() {
    const { S, esc, renderApp } = window.EC;
    const title = document.getElementById('aiNoticeTitle').value;
    const body = document.getElementById('aiNoticeBody').value;
    S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:680px;margin:auto"><h2 style="text-align:center">${esc(S.data.tenant.name)}</h2><div style="text-align:center;font-size:12px;margin-bottom:14px">OFFICIAL NOTICE • Date: ${new Date().toISOString().slice(0, 10)}</div><h3 style="margin-bottom:10px">${esc(title)}</h3><p style="white-space:pre-line;line-height:1.7">${esc(body)}</p><div style="margin-top:40px;text-align:right"><b>Principal</b><br>${esc(S.data.tenant.name)}</div></div>`;
    renderApp();
  },

  async saveSettings(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    await window.EC.api('/api/ai/settings', { method: 'POST', body: JSON.stringify(data) });
    alert('AI Settings Saved!');
    await this.ensureHub(true);
    window.EC.renderApp();
  },

  async clearKey() {
    await window.EC.api('/api/ai/settings', { method: 'POST', body: JSON.stringify({ clearKey: true }) });
    await this.ensureHub(true);
    window.EC.renderApp();
  }
};
