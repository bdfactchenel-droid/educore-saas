import { Hono } from 'hono';
import { cors } from 'hono/cors';

type Bindings = { DB: D1Database; ASSETS: Fetcher; JWT_SECRET: string };
type AuthUser = { userId: string; email: string; name: string; role: string; tenantId: string | null; branchId?: string };
type GradeRule = { min: number; max: number; grade: string; gpa: number };

const DEFAULT_RULES: GradeRule[] = [
  { min: 80, max: 100, grade: 'A+', gpa: 5.0 },
  { min: 70, max: 79, grade: 'A', gpa: 4.0 },
  { min: 60, max: 69, grade: 'A-', gpa: 3.5 },
  { min: 50, max: 59, grade: 'B', gpa: 3.0 },
  { min: 40, max: 49, grade: 'C', gpa: 2.0 },
  { min: 33, max: 39, grade: 'D', gpa: 1.0 },
  { min: 0, max: 32, grade: 'F', gpa: 0.0 }
];
const DEFAULT_FEATURES: Record<string, number> = { admissions: 1, attendance: 1, diary: 1, accounts: 1, exams: 1, hr: 1, cms: 1 };
const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);

async function hashPassword(password: string, secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${password}::${secret.slice(0, 12)}`));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function signJWT(payload: object, secret: string) {
  const h = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const b = btoa(JSON.stringify({ ...payload, exp: Date.now() + 86400000 * 7 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${h}.${b}`));
  return `${h}.${b}.${btoa(String.fromCharCode(...new Uint8Array(sig)))}`;
}

async function verifyJWT(token: string, secret: string): Promise<AuthUser | null> {
  try {
    const [h, b, s] = token.split('.');
    if (!h || !b || !s) return null;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(s), c => c.charCodeAt(0)), new TextEncoder().encode(`${h}.${b}`));
    if (!ok) return null;
    const p = JSON.parse(atob(b));
    return p.exp > Date.now() ? (p as AuthUser) : null;
  } catch { return null; }
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]!));
const parseJson = <T>(raw: string | null | undefined, fb: T): T => { try { return raw ? ({ ...fb, ...JSON.parse(raw) } as T) : fb; } catch { return fb; } };
const parseRules = (raw: string | null | undefined): GradeRule[] => { try { const p = raw ? JSON.parse(raw) : null; return Array.isArray(p) && p.length ? p : DEFAULT_RULES; } catch { return DEFAULT_RULES; } };

function evalScore(obtained: number, full: number, pass: number, rules: GradeRule[]) {
  const pct = full > 0 ? Math.round((obtained / full) * 10000) / 100 : 0;
  if (obtained < pass) return { grade: 'F', gpa: 0.0 };
  const sorted = [...rules].sort((a, b) => b.min - a.min);
  const f = sorted.find(r => pct >= r.min && pct <= r.max) || sorted[sorted.length - 1];
  return { grade: f.grade, gpa: f.gpa };
}

function gpaToLetter(gpa: number, rules: GradeRule[]) {
  if (gpa <= 0) return 'F';
  const f = [...rules].sort((a, b) => b.gpa - a.gpa).find(r => gpa >= r.gpa);
  return f ? f.grade : 'F';
}

async function logAudit(db: D1Database, tid: string | null, email: string, action: string, details: string) {
  await db.prepare('INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, email, action, details).run();
}

const app = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
app.use('/api/*', cors());

const requireAuth = async (c: any, next: any) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return c.json({ error: 'Unauthorized' }, 401);
  const user = await verifyJWT(token, c.env.JWT_SECRET);
  if (!user) return c.json({ error: 'Session expired' }, 401);
  if (user.role !== 'super_admin' && user.tenantId) {
    const t = await c.env.DB.prepare('SELECT subscription_status FROM tenants WHERE id = ?').bind(user.tenantId).first<any>();
    if (!t || t.subscription_status !== 'active') return c.json({ error: 'Subscription suspended. Data is preserved.', code: 'LOCKED' }, 402);
  }
  c.set('user', user);
  await next();
};

// ---------- AUTH ----------
app.get('/api/auth/has-super-admin', async (c) => {
  const ex = await c.env.DB.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").first();
  return c.json({ initialized: !!ex });
});

app.post('/api/auth/setup', async (c) => {
  const ex = await c.env.DB.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").first();
  if (ex) return c.json({ error: 'Already initialized' }, 403);
  const { name, email, password } = await c.req.json();
  const hash = await hashPassword(password, c.env.JWT_SECRET);
  await c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, NULL, ?, ?, ?, 'super_admin')")
    .bind(crypto.randomUUID(), name, email.trim().toLowerCase(), hash).run();
  return c.json({ success: true });
});

app.post('/api/auth/login', async (c) => {
  const { email, password } = await c.req.json();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const hash = await hashPassword(password, c.env.JWT_SECRET);
  const user = await c.env.DB.prepare('SELECT id, tenant_id, name, email, role, branch_id FROM users WHERE email = ? AND password_hash = ? AND is_active = 1').bind(cleanEmail, hash).first<any>();
  if (!user) return c.json({ error: 'Invalid email or password' }, 401);
  await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), user.id).run();
  const tenant = user.tenant_id ? await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(user.tenant_id).first() : null;
  const token = await signJWT({ userId: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenant_id, branchId: user.branch_id }, c.env.JWT_SECRET);
  return c.json({ token, user, tenant });
});

// ---------- SUPER ADMIN ----------
app.get('/api/super/overview', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const [tenants, deleted, backups, tickets, customModules, customWebBlocks] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT s.*, t.name as tenant_name FROM students s LEFT JOIN tenants t ON s.tenant_id = t.id WHERE s.is_deleted = 1 ORDER BY s.deleted_at DESC').all(),
    c.env.DB.prepare('SELECT b.id, b.tenant_id, b.record_count, b.created_at, t.name as tenant_name FROM master_backups b LEFT JOIN tenants t ON b.tenant_id = t.id ORDER BY b.created_at DESC LIMIT 30').all(),
    c.env.DB.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT m.*, t.name as tenant_name FROM custom_modules m LEFT JOIN tenants t ON m.tenant_id = t.id ORDER BY m.created_at DESC').all(),
    c.env.DB.prepare('SELECT w.*, t.name as tenant_name FROM custom_web_blocks w LEFT JOIN tenants t ON w.tenant_id = t.id ORDER BY w.created_at DESC').all()
  ]);
  return c.json({ tenants: tenants.results, deletedStudents: deleted.results, backups: backups.results, tickets: tickets.results, customModules: customModules.results, customWebBlocks: customWebBlocks.results });
});

app.post('/api/super/tenants', requireAuth, async (c) => {
  const su = c.get('user'); if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { name, subdomain, eiin, phone, address, planName, monthlyFee, adminName, adminEmail, adminPassword } = await c.req.json();
  const cleanSub = String(subdomain).toLowerCase().replace(/[^a-z0-9-]/g, '');
  const tid = crypto.randomUUID();
  const hash = await hashPassword(adminPassword, c.env.JWT_SECRET);
  const exp = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO tenants (id, name, subdomain, eiin, phone, address, plan_name, monthly_fee, expires_at, features_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(tid, name, cleanSub, eiin || '', phone || '', address || '', planName || 'Pro Monthly', Number(monthlyFee || 2500), exp, JSON.stringify(DEFAULT_FEATURES)),
    c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, 'institution_admin')").bind(crypto.randomUUID(), tid, adminName, adminEmail.trim().toLowerCase(), hash),
    c.env.DB.prepare("INSERT INTO branches (id, tenant_id, name, code, is_main) VALUES ('main', ?, 'Main Campus', 'MAIN', 1)").bind(tid),
    c.env.DB.prepare("INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, '2026', 1)").bind(crypto.randomUUID(), tid),
    c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), tid, `${name} — Online Portal Active`, new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true, tenantId: tid, subdomain: cleanSub });
});

app.patch('/api/super/tenants/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { status, smsAdd, extendDays, features } = await c.req.json();
  const id = c.req.param('id');
  if (status) await c.env.DB.prepare('UPDATE tenants SET subscription_status = ? WHERE id = ?').bind(status, id).run();
  if (smsAdd) await c.env.DB.prepare('UPDATE tenants SET sms_balance = sms_balance + ? WHERE id = ?').bind(Number(smsAdd), id).run();
  if (extendDays) await c.env.DB.prepare("UPDATE tenants SET expires_at = ?, subscription_status = 'active' WHERE id = ?").bind(new Date(Date.now() + Number(extendDays) * 86400000).toISOString().slice(0, 10), id).run();
  if (features) await c.env.DB.prepare('UPDATE tenants SET features_json = ? WHERE id = ?').bind(JSON.stringify(features), id).run();
  return c.json({ success: true });
});

app.post('/api/super/impersonate/:tenantId', requireAuth, async (c) => {
  const su = c.get('user'); if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE id = ?').bind(c.req.param('tenantId')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const user = { userId: su.userId, email: su.email, name: `${su.name} (Super Admin)`, role: 'institution_admin', tenantId: t.id };
  return c.json({ token: await signJWT(user, c.env.JWT_SECRET), user });
});

app.post('/api/super/custom-modules', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { tenantId, moduleName, fieldsCsv } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_modules (id, tenant_id, module_name, fields_csv) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), tenantId, moduleName.trim(), fieldsCsv.trim()).run();
  return c.json({ success: true });
});
app.delete('/api/super/custom-modules/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM custom_records WHERE module_id = ?').bind(c.req.param('id')), c.env.DB.prepare('DELETE FROM custom_modules WHERE id = ?').bind(c.req.param('id'))]);
  return c.json({ success: true });
});
app.post('/api/super/custom-web-blocks', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { tenantId, title, content } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_web_blocks (id, tenant_id, title, content) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), tenantId, title.trim(), content.trim()).run();
  return c.json({ success: true });
});
app.post('/api/super/vault/restore-student/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('UPDATE students SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});
app.post('/api/super/vault/snapshot-now', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await runNightlyMasterBackup(c.env); return c.json({ success: true });
});
app.get('/api/super/vault/download-snapshot/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const row = await c.env.DB.prepare('SELECT snapshot_json FROM master_backups WHERE id = ?').bind(c.req.param('id')).first<any>();
  return row ? new Response(row.snapshot_json, { headers: { 'Content-Type': 'application/json' } }) : c.json({ error: 'Not found' }, 404);
});
app.patch('/api/super/tickets/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { reply } = await c.req.json();
  await c.env.DB.prepare("UPDATE tickets SET reply = ?, status = 'Resolved' WHERE id = ?").bind(reply, c.req.param('id')).run();
  return c.json({ success: true });
});

// ---------- EXAMS & TABULATION ----------
app.post('/api/exams/subjects', requireAuth, async (c) => {
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO subjects (id, tenant_id, class_name, subject_code, subject_name, subject_type, full_marks, pass_marks, written_max, mcq_max, practical_max, viva_max) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), c.get('user').tenantId, b.className, b.subjectCode || '', b.subjectName.trim(), b.subjectType || 'Compulsory', Number(b.fullMarks || 100), Number(b.passMarks || 33), Number(b.writtenMax ?? 70), Number(b.mcqMax ?? 30), Number(b.practicalMax ?? 0), Number(b.vivaMax ?? 0)).run();
  return c.json({ success: true });
});

app.post('/api/exams/create', requireAuth, async (c) => {
  const b = await c.req.json(); const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO exams (id, tenant_id, exam_name, exam_type, session_year, class_name, section, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, c.get('user').tenantId, b.examName.trim(), b.examType || 'Annual Examination', b.sessionYear || '2026', b.className, b.section || 'All', b.startDate || '').run();
  return c.json({ success: true, id });
});

app.patch('/api/exams/:examId/state', requireAuth, async (c) => {
  const u = c.get('user'); if (!isAdmin(u.role) && u.role !== 'exam_controller') return c.json({ error: 'Forbidden' }, 403);
  const { isLocked, isPublished } = await c.req.json(); const eid = c.req.param('examId');
  if (typeof isLocked === 'number') await c.env.DB.batch([c.env.DB.prepare('UPDATE exams SET is_locked = ? WHERE id = ? AND tenant_id = ?').bind(isLocked, eid, u.tenantId), c.env.DB.prepare('UPDATE exam_marks SET is_locked = ? WHERE exam_id = ? AND tenant_id = ?').bind(isLocked, eid, u.tenantId)]);
  if (typeof isPublished === 'number') await c.env.DB.prepare('UPDATE exams SET is_published = ? WHERE id = ? AND tenant_id = ?').bind(isPublished, eid, u.tenantId).run();
  return c.json({ success: true });
});

app.get('/api/exams/:examId/sheet', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const eid = c.req.param('examId'); const sub = c.req.query('subject') || '';
  const exam = await c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(eid, tid).first<any>();
  if (!exam) return c.json({ error: 'Exam not found' }, 404);
  const sec = exam.section && exam.section !== 'All';
  const sq = sec ? c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND section = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name, exam.section) : c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name);
  const [stds, mrks, subCfg] = await Promise.all([sq.all<any>(), c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND exam_id = ? AND subject = ?').bind(tid, eid, sub).all<any>(), c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(tid, exam.class_name, sub).first<any>()]);
  const map = new Map<number, any>(); mrks.results.forEach(m => map.set(Number(m.roll), m));
  const seen = new Set<number>(); const duplicateRolls: number[] = [];
  stds.results.forEach(s => { const r = Number(s.roll); if (seen.has(r)) duplicateRolls.push(r); seen.add(r); });
  const rows = stds.results.map(s => { const m = map.get(Number(s.roll)); return { studentId: s.id, studentUid: s.student_uid, roll: Number(s.roll), studentName: s.name, section: s.section, written: m ? Number(m.written_marks) : 0, mcq: m ? Number(m.mcq_marks) : 0, practical: m ? Number(m.practical_marks) : 0, viva: m ? Number(m.viva_marks) : 0, total: m ? Number(m.obtained_marks) : 0, grade: m ? m.grade : '-', gpa: m ? Number(m.gpa) : 0, isAbsent: m ? !!m.is_absent : false, isExempted: m ? !!m.is_exempted : false, hasEntry: !!m }; });
  return c.json({ exam, subjectConfig: subCfg || { subject_name: sub, full_marks: 100, pass_marks: 33, written_max: 70, mcq_max: 30, practical_max: 0, viva_max: 0 }, rows, duplicateRolls, missingCount: rows.filter(r => !r.hasEntry).length });
});

app.post('/api/exams/:examId/marks-bulk', requireAuth, async (c) => {
  const u = c.get('user'); const eid = c.req.param('examId'); const { subjectName, entries, isDraft } = await c.req.json();
  const exam = await c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(eid, u.tenantId).first<any>();
  if (!exam) return c.json({ error: 'Not found' }, 404);
  if (exam.is_locked && !isAdmin(u.role)) return c.json({ error: 'Marks locked' }, 403);
  const [ten, scfg] = await Promise.all([c.env.DB.prepare('SELECT grading_rules_json FROM tenants WHERE id = ?').bind(u.tenantId).first<any>(), c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(u.tenantId, exam.class_name, subjectName).first<any>()]);
  const full = Number(scfg?.full_marks || 100); const pass = Number(scfg?.pass_marks || 33); const rules = parseRules(ten?.grading_rules_json);
  const stmts: D1PreparedStatement[] = [c.env.DB.prepare('DELETE FROM exam_marks WHERE tenant_id = ? AND exam_id = ? AND subject = ?').bind(u.tenantId, eid, subjectName)];
  for (const e of entries || []) {
    const w = e.isAbsent || e.isExempted ? 0 : Number(e.written || 0), m = e.isAbsent || e.isExempted ? 0 : Number(e.mcq || 0), p = e.isAbsent || e.isExempted ? 0 : Number(e.practical || 0), v = e.isAbsent || e.isExempted ? 0 : Number(e.viva || 0);
    const tot = w + m + p + v; if (tot > full) return c.json({ error: `Roll ${e.roll} exceeds full marks (${full})` }, 400);
    const ev = e.isAbsent ? { grade: 'F', gpa: 0 } : e.isExempted ? { grade: 'EX', gpa: 0 } : evalScore(tot, full, pass, rules);
    stmts.push(c.env.DB.prepare('INSERT INTO exam_marks (id, tenant_id, exam_id, exam_name, session_year, class_name, section, roll, student_name, subject, written_marks, mcq_marks, practical_marks, viva_marks, obtained_marks, full_marks, grade, gpa, is_absent, is_exempted, is_draft, is_locked, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), u.tenantId, eid, exam.exam_name, exam.session_year, exam.class_name, e.section || 'A', Number(e.roll), e.studentName, subjectName, w, m, p, v, tot, full, ev.grade, ev.gpa, e.isAbsent ? 1 : 0, e.isExempted ? 1 : 0, isDraft ? 1 : 0, exam.is_locked ? 1 : 0, u.email));
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true });
});

app.get('/api/exams/:examId/tabulation', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const eid = c.req.param('examId');
  const [tenant, exam, mrks, subjs] = await Promise.all([
    c.env.DB.prepare('SELECT name, eiin, address, phone, grading_rules_json, optional_subject_rule FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(eid, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND exam_id = ? ORDER BY roll ASC').bind(tid, eid).all<any>(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ?').bind(tid).all<any>()
  ]);
  if (!exam) return c.json({ error: 'Not found' }, 404);
  const rules = parseRules(tenant?.grading_rules_json);
  const clsSubjs = subjs.results.filter((s: any) => s.class_name === exam.class_name);
  const smeta = new Map<string, any>(); clsSubjs.forEach((s: any) => smeta.set(s.subject_name, s));
  const subjectNames = Array.from(new Set([...clsSubjs.map((s: any) => s.subject_name), ...mrks.results.map((m: any) => m.subject)]));
  const sec = exam.section && exam.section !== 'All';
  const stds = sec ? await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND section = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name, exam.section).all<any>() : await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name).all<any>();
  const mMap = new Map<number, any[]>(); mrks.results.forEach((m: any) => { const r = Number(m.roll); if (!mMap.has(r)) mMap.set(r, []); mMap.get(r)!.push(m); });

  const rows = stds.results.map((st: any) => {
    const stm = mMap.get(Number(st.roll)) || []; const subjects: Record<string, any> = {};
    let totalMarks = 0, compCount = 0, compGpaSum = 0, failedCount = 0, optBonus = 0;
    for (const sn of subjectNames) {
      const m = stm.find((x: any) => x.subject === sn); const isOpt = smeta.get(sn)?.subject_type === 'Optional';
      if (!m) { subjects[sn] = { entered: false, total: 0, grade: '-', gpa: 0, isOptional: isOpt }; if (!isOpt) compCount++; continue; }
      if (m.is_exempted) { subjects[sn] = { entered: true, exempted: true, total: 0, grade: 'EX', gpa: 0, isOptional: isOpt }; continue; }
      const gpa = Number(m.gpa), tot = Number(m.obtained_marks); totalMarks += tot;
      subjects[sn] = { entered: true, written: Number(m.written_marks), mcq: Number(m.mcq_marks), practical: Number(m.practical_marks), total: tot, grade: m.grade, gpa, isOptional: isOpt, failed: m.grade === 'F' };
      if (isOpt) { if (tenant?.optional_subject_rule !== 'none' && gpa > 2.0) optBonus += (gpa - 2.0); }
      else { compCount++; compGpaSum += gpa; if (m.grade === 'F' || m.is_absent) failedCount++; }
    }
    const finalGpa = failedCount === 0 && compCount > 0 ? Math.min(5.0, Math.round(((compGpaSum + optBonus) / compCount) * 100) / 100) : 0;
    return { studentUid: st.student_uid, roll: Number(st.roll), name: st.name, subjects, totalMarks, failedCount, finalGpa, letterGrade: failedCount > 0 ? 'F' : gpaToLetter(finalGpa, rules), status: failedCount > 0 ? 'Fail' : 'Pass', meritPosition: 0 };
  });
  const ranked = [...rows].sort((a, b) => a.failedCount !== b.failedCount ? a.failedCount - b.failedCount : b.finalGpa !== a.finalGpa ? b.finalGpa - a.finalGpa : b.totalMarks - a.totalMarks);
  let pos = 0; ranked.forEach((r, i) => { if (r.status === 'Fail') return; if (i > 0 && ranked[i-1].finalGpa === r.finalGpa && ranked[i-1].totalMarks === r.totalMarks) r.meritPosition = ranked[i-1].meritPosition; else { pos = i + 1; r.meritPosition = pos; } });
  const passCount = rows.filter(r => r.status === 'Pass').length; const totals = rows.map(r => r.totalMarks);
  return c.json({ tenant, exam, subjectNames, rows: ranked, summary: { totalStudents: rows.length, passCount, failCount: rows.length - passCount, passPct: rows.length ? Math.round((passCount / rows.length) * 1000) / 10 : 0, highestMarks: totals.length ? Math.max(...totals) : 0, lowestMarks: totals.length ? Math.min(...totals) : 0, avgMarks: totals.length ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : 0 } });
});

// ---------- SCHOOL DASHBOARD & MODULES ----------
app.get('/api/school/dashboard', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const bf = c.req.query('branch') || ''; const sf = c.req.query('session') || '';
  const today = new Date().toISOString().slice(0, 10);
  const [tenant, branches, sessions, students, apps, att, fees, ledger, marks, exams, subjects, routines, staff, notices, diaries, tickets, users, customModules, customRecords, auditLogs] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM branches WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM academic_sessions WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM admissions WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT status, COUNT(*) as cnt FROM attendance WHERE tenant_id = ? AND att_date = ? GROUP BY status').bind(tid, today).all<any>(),
    c.env.DB.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? ORDER BY class_name, subject_name').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM diaries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM tickets WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT id, name, email, role FROM users WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM custom_modules WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM custom_records WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 150').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 20').bind(tid).all()
  ]);
  let stds = students.results;
  if (bf && bf !== 'all') stds = stds.filter((s: any) => (s.branch_id || 'main') === bf);
  if (sf && sf !== 'all') stds = stds.filter((s: any) => (s.session_year || '2026') === sf);
  return c.json({
    tenant, features: parseJson(tenant?.features_json, DEFAULT_FEATURES), branches: branches.results, sessions: sessions.results,
    students: stds, admissions: apps.results, stats: { presentToday: att.results.find((a: any) => a.status === 'Present')?.cnt || 0, absentToday: att.results.find((a: any) => a.status === 'Absent')?.cnt || 0 },
    fees: fees.results, ledger: ledger.results, marks: marks.results, exams: exams.results, subjects: subjects.results,
    routines: routines.results, staff: staff.results, notices: notices.results, diaries: diaries.results, tickets: tickets.results,
    users: users.results, customModules: customModules.results, customRecords: customRecords.results, auditLogs: auditLogs.results
  });
});

app.post('/api/school/branches', requireAuth, async (c) => {
  const { name, code } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO branches (id, tenant_id, name, code) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, name, code.toUpperCase()).run();
  return c.json({ success: true });
});

app.post('/api/school/students', requireAuth, async (c) => {
  const u = c.get('user'); const b = await c.req.json(); const uid = 'STD-' + Math.floor(10000 + Math.random() * 90000);
  await c.env.DB.prepare('INSERT INTO students (id, tenant_id, branch_id, student_uid, name, class_name, section, roll, gender, father_name, mother_name, guardian_phone, present_address, blood_group, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.branchId || 'main', uid, b.name, b.className, b.section || 'A', Number(b.roll), b.gender || 'Male', b.fatherName || '', b.motherName || '', b.guardianPhone, b.presentAddress || '', b.bloodGroup || 'N/A', 'Active').run();
  await logAudit(c.env.DB, u.tenantId, u.email, 'ADD_STUDENT', `${b.name} (${uid})`);
  return c.json({ success: true, uid });
});

app.post('/api/school/students/migrate', requireAuth, async (c) => {
  const u = c.get('user'); const { fromClass, toClass } = await c.req.json();
  await c.env.DB.prepare("UPDATE students SET class_name = ? WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active'").bind(toClass, u.tenantId, fromClass).run();
  return c.json({ success: true });
});

app.delete('/api/school/students/:id', requireAuth, async (c) => {
  const u = c.get('user');
  await c.env.DB.prepare('UPDATE students SET is_deleted = 1, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?').bind(new Date().toISOString(), u.email, c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});

app.post('/api/school/admissions/:id/approve', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const a = await c.env.DB.prepare('SELECT * FROM admissions WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!a) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO students (id, tenant_id, student_uid, name, class_name, roll, guardian_phone, previous_institution) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, 'STD-' + Math.floor(10000 + Math.random() * 90000), a.applicant_name, a.target_class, Math.floor(1 + Math.random() * 90), a.guardian_phone, a.previous_school || ''),
    c.env.DB.prepare("UPDATE admissions SET status = 'approved' WHERE id = ?").bind(a.id)
  ]);
  return c.json({ success: true });
});
app.post('/api/school/admissions/:id/reject', requireAuth, async (c) => {
  await c.env.DB.prepare("UPDATE admissions SET status = 'rejected' WHERE id = ? AND tenant_id = ?").bind(c.req.param('id'), c.get('user').tenantId).run();
  return c.json({ success: true });
});

app.post('/api/school/attendance', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const { records } = await c.req.json();
  await c.env.DB.batch(records.map((r: any) => c.env.DB.prepare('INSERT INTO attendance (id, tenant_id, student_uid, student_name, class_name, att_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, r.studentUid, r.studentName, r.className, r.date, r.status)));
  return c.json({ success: true });
});
app.post('/api/school/diaries', requireAuth, async (c) => {
  const { className, subject, homework, diaryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO diaries (id, tenant_id, class_name, subject, homework, diary_date) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, className, subject, homework, diaryDate).run();
  return c.json({ success: true });
});
app.post('/api/school/fees', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const { studentUid, studentName, feeMonth, amount, paymentMethod } = await c.req.json();
  const rno = 'INV-' + Math.floor(100000 + Math.random() * 900000);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO fee_invoices (id, tenant_id, receipt_no, student_uid, student_name, fee_month, amount, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, rno, studentUid || 'CASH', studentName, feeMonth, Number(amount), paymentMethod),
    c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Income', 'Student Fee', ?, ?, ?)").bind(crypto.randomUUID(), tid, `${studentName} (${feeMonth})`, Number(amount), new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true, receiptNo: rno });
});
app.post('/api/school/ledger', requireAuth, async (c) => {
  const { entryType, category, description, amount, entryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, entryType, category, description, Number(amount), entryDate).run();
  return c.json({ success: true });
});
app.patch('/api/school/settings', requireAuth, async (c) => {
  const { motto, principalName, principalMsg, brandColor, phone, resultPublished } = await c.req.json();
  await c.env.DB.prepare('UPDATE tenants SET motto = COALESCE(?, motto), principal_name = COALESCE(?, principal_name), principal_msg = COALESCE(?, principal_msg), brand_color = COALESCE(?, brand_color), phone = COALESCE(?, phone), result_published = COALESCE(?, result_published) WHERE id = ?')
    .bind(motto ?? null, principalName ?? null, principalMsg ?? null, brandColor ?? null, phone ?? null, resultPublished ?? null, c.get('user').tenantId).run();
  return c.json({ success: true });
});
app.post('/api/school/notices', requireAuth, async (c) => {
  const { title } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, title, new Date().toISOString().slice(0, 10)).run();
  return c.json({ success: true });
});
app.post('/api/school/routines', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const { className, dayName, timeSlot, subject, teacherName } = await c.req.json();
  const clash = await c.env.DB.prepare('SELECT id FROM routines WHERE tenant_id = ? AND day_name = ? AND time_slot = ? AND teacher_name = ?').bind(tid, dayName, timeSlot, teacherName).first();
  if (clash) return c.json({ error: `Clash: ${teacherName} busy at ${timeSlot}` }, 409);
  await c.env.DB.prepare('INSERT INTO routines (id, tenant_id, class_name, day_name, time_slot, subject, teacher_name) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, className, dayName, timeSlot, subject, teacherName).run();
  return c.json({ success: true });
});
app.post('/api/school/staff', requireAuth, async (c) => {
  const { name, designation, phone, basicSalary } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO staff (id, tenant_id, name, designation, phone, basic_salary) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, name, designation, phone, Number(basicSalary)).run();
  return c.json({ success: true });
});
app.post('/api/school/staff/:id/pay', requireAuth, async (c) => {
  const tid = c.get('user').tenantId; const { month } = await c.req.json();
  const st = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!st) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE staff SET last_paid_month = ? WHERE id = ?').bind(month, st.id),
    c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Expense', 'Staff Payroll', ?, ?, ?)").bind(crypto.randomUUID(), tid, `Salary: ${st.name} (${month})`, st.basic_salary, new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true });
});
app.post('/api/school/users', requireAuth, async (c) => {
  const u = c.get('user'); if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { name, email, password, role } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, name, email.trim().toLowerCase(), await hashPassword(password, c.env.JWT_SECRET), role).run();
  return c.json({ success: true });
});
app.post('/api/school/custom-records', requireAuth, async (c) => {
  const { moduleId, data } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_records (id, tenant_id, module_id, data_json) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), c.get('user').tenantId, moduleId, JSON.stringify(data)).run();
  return c.json({ success: true });
});
app.delete('/api/school/custom-records/:id', requireAuth, async (c) => {
  await c.env.DB.prepare('DELETE FROM custom_records WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), c.get('user').tenantId).run();
  return c.json({ success: true });
});
app.post('/api/school/tickets', requireAuth, async (c) => {
  const u = c.get('user'); const { subject, message } = await c.req.json();
  const t = await c.env.DB.prepare('SELECT name FROM tenants WHERE id = ?').bind(u.tenantId).first<any>();
  await c.env.DB.prepare('INSERT INTO tickets (id, tenant_id, tenant_name, subject, message) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, t?.name || '', subject, message).run();
  return c.json({ success: true });
});
app.get('/api/school/export-backup', requireAuth, async (c) => new Response(JSON.stringify(await buildTenantSnapshot(c.env.DB, c.get('user').tenantId!), null, 2), { headers: { 'Content-Type': 'application/json' } }));

// ---------- PUBLIC SCHOOL WEBSITE ----------
app.get('/api/public/:sub/info', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, name, subdomain FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first();
  return t ? c.json(t) : c.json({ error: 'Not found' }, 404);
});
app.post('/api/public/:sub/apply', async (c) => {
  const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const { applicantName, targetClass, guardianPhone, previousSchool } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO admissions (id, tenant_id, applicant_name, target_class, guardian_phone, previous_school) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), t.id, applicantName, targetClass, guardianPhone, previousSchool || '').run();
  return c.json({ success: true });
});
app.get('/api/public/:sub/result', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, name, result_published FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  if (!t.result_published) return c.json({ error: 'Results locked by school.' }, 403);
  const { results } = await c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND roll = ? AND class_name = ?').bind(t.id, Number(c.req.query('roll')), c.req.query('class')).all();
  return c.json({ school: t.name, results });
});

async function renderSchoolWebsite(c: any, sub: string) {
  const t = await c.env.DB.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) return c.html('<h2>Website not found.</h2>', 404);
  const [notices, routines, staff, webBlocks] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM custom_web_blocks WHERE tenant_id = ? ORDER BY created_at DESC').bind(t.id).all<any>()
  ]);
  return c.html(`<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t.name)}</title><link rel="icon" href="/logo.svg" type="image/svg+xml"><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;font-family:'Hind Siliguri',sans-serif;background:#F6F8FA;color:#0F172A;line-height:1.6}.top{background:#0F2942;color:#CBD5E1;font-size:13px;padding:6px 20px;display:flex;justify-content:space-between}header{background:${esc(t.brand_color||'#0F2942')};color:#fff;padding:34px 20px;text-align:center}.wrap{max-width:1100px;margin:24px auto;padding:0 16px;display:grid;grid-template-columns:1.4fr 1fr;gap:20px}.card{background:#fff;border:1px solid #E2E8F0;border-radius:6px;padding:20px;margin-bottom:18px}h2{margin:0 0 12px;font-size:18px;color:#0F2942;border-bottom:2px solid #E2E8F0;padding-bottom:6px}input,select,button{width:100%;padding:9px;margin:6px 0 12px;border:1px solid #CBD5E1;border-radius:5px;font-family:inherit}button{background:#0F2942;color:#fff;font-weight:600;border:none;cursor:pointer}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:8px;border-bottom:1px solid #E2E8F0;text-align:left}@media(max-width:820px){.wrap{grid-template-columns:1fr}}</style></head><body><div class="top"><span>EIIN: ${esc(t.eiin||'N/A')} | ${esc(t.phone||'')}</span><a href="/app.html?school=${esc(sub)}" style="color:#93C5FD;text-decoration:none">Admin / Staff Portal →</a></div><header><h1 style="margin:0">${esc(t.name)}</h1><p style="margin:6px 0 0;opacity:.9">${esc(t.motto)}</p></header><div class="wrap"><div><div class="card"><h2>নোটিশ বোর্ড</h2>${notices.results.map(n=>`<div style="padding:7px 0;border-bottom:1px solid #F1F5F9"><small>[${esc(n.published_date)}]</small> <b>${esc(n.title)}</b></div>`).join('')||'<p>কোনো নোটিশ নেই।</p>'}</div>${webBlocks.results.map(wb=>`<div class="card"><h2>${esc(wb.title)}</h2><p style="white-space:pre-line">${esc(wb.content)}</p></div>`).join('')}<div class="card"><h2>অনলাইন রেজাল্ট</h2><form onsubmit="checkRes(event)" style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px"><select id="rcls"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option></select><input id="rroll" type="number" placeholder="রোল" required><button style="width:auto;padding:0 16px">দেখুন</button></form><div id="rbox"></div></div><div class="card"><h2>ক্লাস রুটিন</h2><table><thead><tr><th>শ্রেণি</th><th>বার</th><th>সময়</th><th>বিষয়</th></tr></thead><tbody>${routines.results.map(r=>`<tr><td>${esc(r.class_name)}</td><td>${esc(r.day_name)}</td><td>${esc(r.time_slot)}</td><td>${esc(r.subject)}</td></tr>`).join('')||'<tr><td colspan="4">রুটিন নেই।</td></tr>'}</tbody></table></div></div><div><div class="card"><h2>অধ্যক্ষের বাণী</h2><p>${esc(t.principal_msg)}</p><b>— ${esc(t.principal_name||'Principal')}</b></div><div class="card"><h2>অনলাইন ভর্তি আবেদন</h2><form onsubmit="applyOnline(event)"><input id="aname" placeholder="শিক্ষার্থীর নাম" required><select id="acls"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 11</option></select><input id="aphone" placeholder="মোবাইল" required><input id="aprev" placeholder="পূর্ববর্তী প্রতিষ্ঠান"><button>আবেদন জমা দিন</button></form><div id="amsg"></div></div><div class="card"><h2>শিক্ষকমণ্ডলী</h2>${staff.results.map(s=>`<div style="padding:5px 0;border-bottom:1px solid #F1F5F9"><b>${esc(s.name)}</b> — <small>${esc(s.designation)}</small></div>`).join('')||'<p>তালিকা হালনাগাদ হচ্ছে।</p>'}</div></div></div><script>async function applyOnline(e){e.preventDefault();const r=await fetch('/api/public/${esc(sub)}/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({applicantName:aname.value,targetClass:acls.value,guardianPhone:aphone.value,previousSchool:aprev.value})});amsg.innerHTML=r.ok?'<b style="color:green">জমা হয়েছে!</b>':'ত্রুটি।';if(r.ok)e.target.reset();}async function checkRes(e){e.preventDefault();const r=await fetch('/api/public/${esc(sub)}/result?class='+encodeURIComponent(rcls.value)+'&roll='+rroll.value);const d=await r.json();if(!r.ok){rbox.innerHTML='<p style="color:red">'+d.error+'</p>';return;}rbox.innerHTML=d.results.length?'<div style="background:#F0FDF4;padding:10px"><b>'+d.results[0].student_name+'</b><br>'+d.results.map(x=>x.subject+': <b>'+x.obtained_marks+'</b> ('+x.grade+')').join('<br>')+'</div>':'<p>পাওয়া যায়নি।</p>';}</script></body></html>`);
}

app.get('/s/:sub', (c) => renderSchoolWebsite(c, c.req.param('sub')));
app.get('/', async (c) => {
  const host = c.req.header('host') || ''; const sub = host.split('.')[0];
  if (sub && sub !== 'www' && sub !== 'app' && !host.includes('workers.dev') && !host.includes('localhost')) {
    const t = await c.env.DB.prepare('SELECT subdomain FROM tenants WHERE subdomain = ?').bind(sub).first();
    if (t) return renderSchoolWebsite(c, sub);
  }
  return c.redirect('/app.html');
});

async function buildTenantSnapshot(db: D1Database, tid: string) {
  const [students, fees, ledger, marks, staff, routines, notices, exams, subjects] = await Promise.all([
    db.prepare('SELECT * FROM students WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM exam_marks WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM staff WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM notices WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM exams WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM subjects WHERE tenant_id = ?').bind(tid).all(),
  ]);
  return { snapshotAt: new Date().toISOString(), students: students.results, fees: fees.results, ledger: ledger.results, marks: marks.results, staff: staff.results, routines: routines.results, notices: notices.results, exams: exams.results, subjects: subjects.results };
}

async function runNightlyMasterBackup(env: Bindings) {
  const { results: tenants } = await env.DB.prepare('SELECT id FROM tenants').all<any>();
  for (const t of tenants) {
    const snap = await buildTenantSnapshot(env.DB, t.id);
    await env.DB.prepare('INSERT INTO master_backups (id, tenant_id, snapshot_json, record_count) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), t.id, JSON.stringify(snap), snap.students.length + snap.fees.length + snap.marks.length).run();
  }
}

export default { fetch: app.fetch, async scheduled(e: ScheduledEvent, env: Bindings, ctx: ExecutionContext) { ctx.waitUntil(runNightlyMasterBackup(env)); } };
