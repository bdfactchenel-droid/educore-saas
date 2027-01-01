import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { campusApp } from './routes/campus';
import { portalsApp } from './routes/portals';
import { aiApp } from './routes/ai';
import { publicSiteApp } from './routes/public_site';
import { academicProApp } from './routes/academic_pro';
import { examSuiteApp } from './routes/exam_suite';
import { studentSuiteApp } from './routes/student_suite';
import { settingsProApp } from './routes/settings_pro';
import { webApp } from './routes/website';
import { brandingApp } from './routes/branding';
import { pwaIconsApp } from './routes/pwa_icons';

type Bindings = { DB: D1Database; ASSETS: Fetcher; JWT_SECRET: string; AI?: any; GOOGLE_VERIFY?: string };
type AuthUser = { userId: string; email: string; name: string; role: string; tenantId: string | null; branchId?: string };
type GradeRule = { min: number; max: number; grade: string; gpa: number };

const DEFAULT_RULES: GradeRule[] = [
  { min: 80, max: 100, grade: 'A+', gpa: 5.0 }, { min: 70, max: 79, grade: 'A', gpa: 4.0 },
  { min: 60, max: 69, grade: 'A-', gpa: 3.5 }, { min: 50, max: 59, grade: 'B', gpa: 3.0 },
  { min: 40, max: 49, grade: 'C', gpa: 2.0 }, { min: 33, max: 39, grade: 'D', gpa: 1.0 },
  { min: 0, max: 32, grade: 'F', gpa: 0.0 }
];
const DEFAULT_FEATURES: Record<string, number> = { admissions: 1, attendance: 1, diary: 1, accounts: 1, exams: 1, hr: 1, cms: 1, lms: 1 };
const DEFAULT_MAINT_TITLE = 'System Maintenance';
const DEFAULT_MAINT_MSG = 'System update in progress. Please try again in a few minutes.';

const isPrincipalOrAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isExamAdmin = (r: string) => isPrincipalOrAdmin(r) || r === 'exam_controller';
const isFinanceStaff = (r: string) => isPrincipalOrAdmin(r) || r === 'accountant';
const isStaff = (r: string) => isExamAdmin(r) || ['teacher', 'operator', 'accountant', 'librarian', 'admission_officer', 'hr_manager', 'receptionist', 'staff'].includes(r);

async function hashPassword(password: string, secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${password}::${secret.slice(0, 12)}`));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}
const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (str: string) => {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)), c => c.charCodeAt(0));
};
async function signJWT(payload: object, secret: string) {
  const enc = new TextEncoder();
  const h = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const b = toBase64Url(enc.encode(JSON.stringify({ ...payload, exp: Date.now() + 86400000 * 7 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${h}.${b}`));
  return `${h}.${b}.${toBase64Url(new Uint8Array(sig))}`;
}
async function verifyJWT(token: string, secret: string): Promise<AuthUser | null> {
  try {
    const [h, b, s] = token.split('.'); if (!h || !b || !s) return null;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(s), enc.encode(`${h}.${b}`));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromBase64Url(b)));
    return p.exp > Date.now() ? (p as AuthUser) : null;
  } catch { return null; }
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]!));
const parseJson = <T>(raw: string | null | undefined, fb: T): T => { try { return raw ? ({ ...fb, ...JSON.parse(raw) } as T) : fb; } catch { return fb; } };
const parseRules = (raw: string | null | undefined): GradeRule[] => { try { const p = raw ? JSON.parse(raw) : null; return Array.isArray(p) && p.length ? p : DEFAULT_RULES; } catch { return DEFAULT_RULES; } };

function scoreToGrade(obtained: number, full: number, rules: GradeRule[]) {
  const pct = full > 0 ? Math.round((obtained / full) * 10000) / 100 : 0;
  const f = [...rules].sort((a, b) => b.min - a.min).find(r => pct >= r.min && pct <= r.max) || DEFAULT_RULES[DEFAULT_RULES.length - 1];
  return { grade: f.grade, gpa: f.gpa };
}
function gpaToLetter(gpa: number, rules: GradeRule[]) {
  if (gpa <= 0) return 'F';
  const f = [...rules].sort((a, b) => b.gpa - a.gpa).find(r => gpa >= r.gpa);
  return f ? f.grade : 'F';
}

type CompDef = { component_key: string; component_label: string; full_marks: number; pass_marks: number; is_required: number; allow_negative: number };
type CompInput = { component_key: string; marks_obtained: number; component_status: string };

function validateComponentInputs(defs: CompDef[], inputs: CompInput[]) {
  for (const d of defs) {
    const inp = inputs.find(x => x.component_key === d.component_key);
    if (!inp || ['Absent', 'Exempted', 'Not Applicable'].includes(inp.component_status)) continue;
    const val = Number(inp.marks_obtained);
    if (Number.isNaN(val)) return `${d.component_label}: Invalid number`;
    if (!d.allow_negative && val < 0) return `${d.component_label}: Negative marks not allowed (Min 0)`;
    if (val > Number(d.full_marks)) return `${d.component_label}: Marks (${val}) exceed max (${d.full_marks})`;
  }
  return null;
}

function evaluateSinglePaper(defs: CompDef[], inputs: CompInput[], paperStatus: string, totalFull: number, totalPass: number, rules: GradeRule[], separatePass: boolean, absentMode: string) {
  if (paperStatus === 'Absent') return { total: 0, grade: absentMode === 'F' ? 'F' : 'A', gpa: 0, status: absentMode === 'F' ? 'Fail' : 'Absent', failReason: 'Absent', compBreakdown: {} as Record<string, any> };
  if (paperStatus === 'Exempted') return { total: 0, grade: 'EX', gpa: 0, status: 'Exempted', failReason: '', compBreakdown: {} as Record<string, any> };
  let total = 0; const failedComps: string[] = [], absentComps: string[] = [], compBreakdown: Record<string, any> = {};
  for (const d of defs) {
    const inp = inputs.find(x => x.component_key === d.component_key) || { component_key: d.component_key, marks_obtained: 0, component_status: 'Present' };
    if (inp.component_status === 'Absent') { compBreakdown[d.component_key] = { label: d.component_label, marks: 'A', status: 'Absent', passed: false }; if (d.is_required) absentComps.push(d.component_label); continue; }
    if (inp.component_status === 'Exempted' || inp.component_status === 'Not Applicable') { compBreakdown[d.component_key] = { label: d.component_label, marks: 0, status: inp.component_status, passed: true }; continue; }
    const m = Number(inp.marks_obtained || 0); total += m;
    const passed = !separatePass || !d.is_required || m >= Number(d.pass_marks);
    if (!passed) failedComps.push(d.component_label);
    compBreakdown[d.component_key] = { label: d.component_label, marks: m, full: d.full_marks, pass: d.pass_marks, status: 'Present', passed };
  }
  if (absentComps.length) return { total, grade: absentMode === 'F' ? 'F' : 'A', gpa: 0, status: absentMode === 'F' ? 'Fail' : 'Absent', failReason: `Absent (${absentComps.join(', ')})`, compBreakdown };
  if (failedComps.length) return { total, grade: 'F', gpa: 0, status: 'Fail', failReason: `Fail (${failedComps.join(', ')})`, compBreakdown };
  if (total < totalPass) return { total, grade: 'F', gpa: 0, status: 'Fail', failReason: 'Fail (Total)', compBreakdown };
  const g = scoreToGrade(total, totalFull, rules);
  return { total, grade: g.grade, gpa: g.gpa, status: g.gpa > 0 ? 'Pass' : 'Fail', failReason: g.gpa > 0 ? '' : 'Fail', compBreakdown };
}

function evaluateCombinedTwoPaper(p1: any, p2: any, comboRules: any[], totalFull: number, totalPass: number, passingMode: string, rules: GradeRule[]) {
  const anyAbsent = p1.status === 'Absent' || p2.status === 'Absent', absentPolicy = comboRules[0]?.absent_policy || 'absent_if_any';
  if (anyAbsent && absentPolicy === 'absent_if_any') return { total: p1.total + p2.total, grade: 'A', gpa: 0, status: 'Absent', failReason: 'Absent in Paper', combinedComps: {} };
  if (anyAbsent && absentPolicy === 'fail_if_any') return { total: p1.total + p2.total, grade: 'F', gpa: 0, status: 'Fail', failReason: 'Absent in Paper', combinedComps: {} };
  const combinedComps: Record<string, any> = {}, keys = Array.from(new Set([...Object.keys(p1.compBreakdown), ...Object.keys(p2.compBreakdown), ...comboRules.map(r => r.component_key)])), failedComps: string[] = [];
  for (const k of keys) {
    const m1 = typeof p1.compBreakdown[k]?.marks === 'number' ? p1.compBreakdown[k].marks : 0, m2 = typeof p2.compBreakdown[k]?.marks === 'number' ? p2.compBreakdown[k].marks : 0, sum = m1 + m2;
    const cr = comboRules.find(r => r.component_key === k), passReq = cr ? Number(cr.combined_pass_marks) : 0, passed = passReq > 0 ? sum >= passReq : true;
    if (passingMode === 'combined' && !passed) failedComps.push(k);
    combinedComps[k] = { p1: m1, p2: m2, combined: sum, pass: passReq, passed };
  }
  const grandTotal = p1.total + p2.total;
  if (passingMode === 'individual') { if (p1.result_status === 'Fail' || p2.result_status === 'Fail') return { total: grandTotal, grade: 'F', gpa: 0, status: 'Fail', failReason: p1.failReason || p2.failReason, combinedComps }; }
  else { if (failedComps.length) return { total: grandTotal, grade: 'F', gpa: 0, status: 'Fail', failReason: `Fail (${failedComps.join(', ')})`, combinedComps }; if (grandTotal < totalPass) return { total: grandTotal, grade: 'F', gpa: 0, status: 'Fail', failReason: 'Fail (Combined Total)', combinedComps }; }
  const g = scoreToGrade(grandTotal, totalFull, rules);
  return { total: grandTotal, grade: g.grade, gpa: g.gpa, status: g.gpa > 0 ? 'Pass' : 'Fail', failReason: '', combinedComps };
}

async function getPlatformState(db: D1Database) {
  const fb = { maintenance: false, title: DEFAULT_MAINT_TITLE, message: DEFAULT_MAINT_MSG, version: '2027.2.0' };
  try {
    const { results } = await db.prepare('SELECT key, value FROM platform_settings').all<any>();
    const map: Record<string, string> = {};
    for (const r of results || []) map[r.key] = String(r.value ?? '');
    return {
      maintenance: map.maintenance_mode === '1',
      title: map.maintenance_title || DEFAULT_MAINT_TITLE,
      message: map.maintenance_msg || DEFAULT_MAINT_MSG,
      version: map.app_version || '2027.2.0'
    };
  } catch {
    await db.prepare("CREATE TABLE IF NOT EXISTS platform_settings (key TEXT PRIMARY KEY, value TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run().catch(() => {});
    return fb;
  }
}

async function generateUnifiedStudentUid(db: D1Database, tid: string, sessionYear?: string): Promise<{ uid: string; session: string }> {
  let sess = String(sessionYear || '').trim();
  if (!sess) {
    const cur = await db.prepare('SELECT session_name FROM academic_sessions WHERE tenant_id = ? AND is_current = 1 LIMIT 1').bind(tid).first<any>().catch(() => null);
    sess = cur?.session_name || String(new Date().getFullYear());
  }
  const yr = (sess.match(/\d{4}/)?.[0]) || String(new Date().getFullYear());
  const { results } = await db.prepare('SELECT student_uid FROM students WHERE tenant_id = ? AND student_uid LIKE ?').bind(tid, `${yr}%`).all<any>().catch(() => ({ results: [] }));
  const existing = new Set((results || []).map((r: any) => String(r.student_uid || '').trim()));
  let maxSeq = 0;
  for (const uid of existing) {
    if (!uid.startsWith(yr)) continue;
    const tail = uid.slice(yr.length).replace(/^-/, '');
    if (/^\d{1,4}$/.test(tail)) {
      const n = Number(tail);
      if (n > maxSeq) maxSeq = n;
    }
  }
  let seq = maxSeq + 1;
  let candidate = `${yr}${String(seq).padStart(3, '0')}`;
  while (existing.has(candidate)) {
    seq++;
    candidate = `${yr}${String(seq).padStart(3, '0')}`;
  }
  return { uid: candidate, session: sess };
}

async function logAudit(db: D1Database, tid: string | null, email: string, action: string, details: string) {
  await db.prepare('INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, email, action, details).run().catch(() => {});
}

const app = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
app.use('/api/*', cors());
app.onError((err, c) => c.json({ error: err?.message || 'Server error' }, 500));

const requireAuth = async (c: any, next: any) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', ''); if (!token) return c.json({ error: 'Unauthorized' }, 401);
  const user = await verifyJWT(token, c.env.JWT_SECRET); if (!user) return c.json({ error: 'Session expired' }, 401);
  if (user.role !== 'super_admin') {
    const plat = await getPlatformState(c.env.DB);
    if (plat.maintenance) return c.json({ error: plat.message, title: plat.title, code: 'MAINTENANCE' }, 503);
    if (user.tenantId) {
      const t = await c.env.DB.prepare('SELECT subscription_status FROM tenants WHERE id = ?').bind(user.tenantId).first<any>();
      if (!t || t.subscription_status !== 'active') return c.json({ error: 'Subscription suspended. Data is preserved.', code: 'LOCKED' }, 402);
    }
  }
  c.set('user', user); await next();
};

// ---------- FAST CACHED STUDENT PHOTO STREAM ----------
app.get('/api/student-suite/photo/:id', async (c) => {
  const sid = c.req.param('id');
  try {
    const p = await c.env.DB.prepare('SELECT photo_data FROM student_photos WHERE student_id = ?').bind(sid).first<any>().catch(() => null);
    let dataUrl = p?.photo_data || '';
    if (!dataUrl) {
      const st = await c.env.DB.prepare('SELECT photo_url FROM students WHERE id = ? AND is_deleted = 0').bind(sid).first<any>().catch(() => null);
      dataUrl = st?.photo_url || '';
    }
    const m = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/i.exec(String(dataUrl));
    if (m) {
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Response(bytes, {
        headers: {
          'Content-Type': m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase(),
          'Cache-Control': 'public, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "sandbox; default-src 'none'"
        }
      });
    }
  } catch {}
  return c.redirect('/logo.svg');
});

// ---------- SYSTEM STATUS & PER-SCHOOL PWA MANIFEST ----------
app.get('/api/system/status', async (c) => c.json(await getPlatformState(c.env.DB)));

app.get('/manifest/:sub.json', async (c) => {
  const sub = c.req.param('sub').replace(/\.json$/i, '');
  const t = await c.env.DB.prepare('SELECT name, subdomain FROM tenants WHERE subdomain = ?').bind(sub).first<any>().catch(() => null);
  const name = t ? `${t.name} — Portal App` : 'EduCore — Institutional App';
  const shortName = t ? String(t.name).slice(0, 14) : 'EduCore';
  const startUrl = t ? `/app.html?school=${encodeURIComponent(t.subdomain)}` : '/app.html';
  const icons = t
    ? [{ src: `/api/branding/logo/${encodeURIComponent(t.subdomain)}`, sizes: '192x192 512x512', purpose: 'any' }, { src: '/educore-icon-192.png', sizes: '192x192', type: 'image/png' }]
    : [{ src: '/educore-icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/educore-icon-512.png', sizes: '512x512', type: 'image/png' }];
  return c.json({ id: startUrl, name, short_name: shortName, start_url: startUrl, scope: '/', display: 'standalone', background_color: '#FFFFFF', theme_color: '#68246D', icons });
});

// ---------- AUTH ----------
app.get('/api/auth/has-super-admin', async (c) => c.json({ initialized: !!(await c.env.DB.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").first()) }));
app.post('/api/auth/setup', async (c) => {
  if (await c.env.DB.prepare("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1").first()) return c.json({ error: 'Already initialized' }, 403);
  const { name, email, password } = await c.req.json();
  await c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, NULL, ?, ?, ?, 'super_admin')").bind(crypto.randomUUID(), name, email.trim().toLowerCase(), await hashPassword(password, c.env.JWT_SECRET)).run();
  return c.json({ success: true });
});
app.post('/api/auth/login', async (c) => {
  const { email, password } = await c.req.json();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const newHash = await hashPassword(password, c.env.JWT_SECRET);
  let user = await c.env.DB.prepare('SELECT id, tenant_id, name, email, role, branch_id FROM users WHERE email = ? AND password_hash = ? AND is_active = 1').bind(cleanEmail, newHash).first<any>();
  if (!user) {
    const legacyHash = await hashPassword(password, 'change-this-');
    user = await c.env.DB.prepare('SELECT id, tenant_id, name, email, role, branch_id FROM users WHERE email = ? AND password_hash = ? AND is_active = 1').bind(cleanEmail, legacyHash).first<any>();
    if (user) await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(newHash, user.id).run();
  }
  if (!user) {
    const cleanPhone = String(email || '').trim();
    const cleanUid = String(password || '').trim();
    if (cleanPhone && cleanUid) {
      const std = await c.env.DB.prepare("SELECT id, tenant_id, name, student_uid, guardian_phone, branch_id FROM students WHERE is_deleted = 0 AND guardian_phone = ? AND student_uid = ? LIMIT 1").bind(cleanPhone, cleanUid).first<any>();
      if (std) {
        const plat = await getPlatformState(c.env.DB);
        if (plat.maintenance) return c.json({ error: plat.message, title: plat.title, code: 'MAINTENANCE' }, 503);
        const tenant = std.tenant_id ? await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(std.tenant_id).first() : null;
        const stdUser = { id: std.id, studentId: std.id, tenant_id: std.tenant_id, name: std.name, email: std.guardian_phone, role: 'student', branch_id: std.branch_id };
        return c.json({ token: await signJWT({ userId: std.id, studentId: std.id, email: std.guardian_phone, name: std.name, role: 'student', tenantId: std.tenant_id, branchId: std.branch_id }, c.env.JWT_SECRET), user: stdUser, tenant });
      }
    }
    return c.json({ error: 'Invalid credentials' }, 401);
  }
  if (user.role !== 'super_admin') {
    const plat = await getPlatformState(c.env.DB);
    if (plat.maintenance) return c.json({ error: plat.message, title: plat.title, code: 'MAINTENANCE' }, 503);
  }
  await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), user.id).run().catch(() => {});
  const tenant = user.tenant_id ? await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(user.tenant_id).first() : null;
  return c.json({ token: await signJWT({ userId: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenant_id, branchId: user.branch_id }, c.env.JWT_SECRET), user, tenant });
});

// ---------- SUPER ADMIN ----------
app.get('/api/super/overview', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const [tenants, deleted, backups, tickets, customModules, customWebBlocks, platform] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT s.id, s.student_uid, s.name, s.deleted_by, s.deleted_at, t.name as tenant_name FROM students s LEFT JOIN tenants t ON s.tenant_id = t.id WHERE s.is_deleted = 1 ORDER BY s.deleted_at DESC LIMIT 100').all(),
    c.env.DB.prepare('SELECT b.id, b.tenant_id, b.record_count, b.created_at, t.name as tenant_name FROM master_backups b LEFT JOIN tenants t ON b.tenant_id = t.id ORDER BY b.created_at DESC LIMIT 30').all(),
    c.env.DB.prepare('SELECT * FROM tickets ORDER BY created_at DESC LIMIT 60').all(),
    c.env.DB.prepare('SELECT m.*, t.name as tenant_name FROM custom_modules m LEFT JOIN tenants t ON m.tenant_id = t.id ORDER BY m.created_at DESC').all(),
    c.env.DB.prepare('SELECT w.*, t.name as tenant_name FROM custom_web_blocks w LEFT JOIN tenants t ON w.tenant_id = t.id ORDER BY w.created_at DESC').all(),
    getPlatformState(c.env.DB)
  ]);
  return c.json({ tenants: tenants.results, deletedStudents: deleted.results, backups: backups.results, tickets: tickets.results, customModules: customModules.results, customWebBlocks: customWebBlocks.results, platform });
});

app.post('/api/super/system', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare("CREATE TABLE IF NOT EXISTS platform_settings (key TEXT PRIMARY KEY, value TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  if (typeof b.maintenanceMode !== 'undefined') stmts.push(c.env.DB.prepare("INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('maintenance_mode', ?, ?)").bind(b.maintenanceMode ? '1' : '0', now));
  if (typeof b.maintenanceTitle === 'string') stmts.push(c.env.DB.prepare("INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('maintenance_title', ?, ?)").bind(b.maintenanceTitle.trim() || DEFAULT_MAINT_TITLE, now));
  if (typeof b.maintenanceMsg === 'string') stmts.push(c.env.DB.prepare("INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('maintenance_msg', ?, ?)").bind(b.maintenanceMsg.trim() || DEFAULT_MAINT_MSG, now));
  if (b.bumpVersion || b.appVersion) {
    const newVer = b.appVersion ? String(b.appVersion).trim() : ('2027.' + String(Date.now()).slice(-6));
    stmts.push(c.env.DB.prepare("INSERT OR REPLACE INTO platform_settings (key, value, updated_at) VALUES ('app_version', ?, ?)").bind(newVer, now));
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, platform: await getPlatformState(c.env.DB) });
});

app.post('/api/super/tenants', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { name, subdomain, customDomain, eiin, phone, address, planName, monthlyFee, adminName, adminEmail, adminPassword } = await c.req.json();
  const cleanSub = String(subdomain).toLowerCase().replace(/[^a-z0-9-]/g, ''), tid = crypto.randomUUID(), exp = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const curYr = String(new Date().getFullYear());
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO tenants (id, name, subdomain, eiin, phone, address, plan_name, monthly_fee, expires_at, features_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(tid, name, cleanSub, eiin || '', phone || '', address || '', planName || 'Pro Monthly', Number(monthlyFee || 2500), exp, JSON.stringify(DEFAULT_FEATURES)),
    c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, 'institution_admin')").bind(crypto.randomUUID(), tid, adminName, adminEmail.trim().toLowerCase(), await hashPassword(adminPassword, c.env.JWT_SECRET)),
    c.env.DB.prepare("INSERT INTO branches (id, tenant_id, name, code, is_main) VALUES ('main', ?, 'Main Campus', 'MAIN', 1)").bind(tid),
    c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, ?, 1)').bind(crypto.randomUUID(), tid, curYr),
    c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), tid, `${name} — Online Portal Active`, new Date().toISOString().slice(0, 10))
  ]);
  if (customDomain) await c.env.DB.prepare('UPDATE tenants SET custom_domain = ? WHERE id = ?').bind(String(customDomain).trim().toLowerCase(), tid).run().catch(() => {});
  return c.json({ success: true, tenantId: tid, subdomain: cleanSub });
});
app.patch('/api/super/tenants/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { status, smsAdd, extendDays, features, customDomain } = await c.req.json(), id = c.req.param('id');
  if (status) await c.env.DB.prepare('UPDATE tenants SET subscription_status = ? WHERE id = ?').bind(status, id).run();
  if (smsAdd) await c.env.DB.prepare('UPDATE tenants SET sms_balance = sms_balance + ? WHERE id = ?').bind(Number(smsAdd), id).run();
  if (extendDays) await c.env.DB.prepare("UPDATE tenants SET expires_at = ?, subscription_status = 'active' WHERE id = ?").bind(new Date(Date.now() + Number(extendDays) * 86400000).toISOString().slice(0, 10), id).run();
  if (features) await c.env.DB.prepare('UPDATE tenants SET features_json = ? WHERE id = ?').bind(JSON.stringify(features), id).run();
  if (typeof customDomain === 'string') await c.env.DB.prepare('UPDATE tenants SET custom_domain = ? WHERE id = ?').bind(customDomain.trim().toLowerCase(), id).run().catch(() => {});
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

// ---------- BD BOARD EXAMINATION & RESULT ENGINE (With Sealed Mark Security) ----------
app.get('/api/bd-exam/config', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!;
  const [ruleProfiles, gradeProfiles, structures, papers, components, comboRules, fourthRules, exams, modHistory] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM examination_rule_profiles WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM subject_grade_profiles WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? ORDER BY class_name, subject_name').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE tenant_id = ? ORDER BY paper_no ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM mark_components WHERE tenant_id = ? ORDER BY sort_order ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM paper_combination_rules WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM fourth_subject_rules WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    isPrincipalOrAdmin(u.role) ? c.env.DB.prepare('SELECT * FROM mark_modification_history WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 40').bind(tid).all() : Promise.resolve({ results: [] })
  ]);
  if (!ruleProfiles.results.length) {
    const rpId = crypto.randomUUID(), gpId = crypto.randomUUID(), frId = crypto.randomUUID();
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO examination_rule_profiles (id, tenant_id, profile_name, rule_source, separate_component_pass, paper_passing_mode, absent_result_mode, is_default) VALUES (?, ?, 'Bangladesh SSC/HSC Default', 'Board', 1, 'combined', 'A', 1)").bind(rpId, tid),
      c.env.DB.prepare("INSERT INTO subject_grade_profiles (id, tenant_id, profile_name, board_name, session_year, scale_json, is_default) VALUES (?, ?, 'SSC/HSC Standard Grading', 'Bangladesh Education Board', '2026', ?, 1)").bind(gpId, tid, JSON.stringify(DEFAULT_RULES)),
      c.env.DB.prepare("INSERT INTO fourth_subject_rules (id, tenant_id, rule_name, bonus_threshold_gpa, max_gpa_limit) VALUES (?, ?, 'BD Board 4th Subject (>2.00 Bonus)', 2.0, 5.0)").bind(frId, tid)
    ]);
    return c.json({ ruleProfiles: [{ id: rpId, profile_name: 'Bangladesh SSC/HSC Default', separate_component_pass: 1, paper_passing_mode: 'combined', absent_result_mode: 'A' }], gradeProfiles: [{ id: gpId, profile_name: 'SSC/HSC Standard Grading', scale_json: JSON.stringify(DEFAULT_RULES) }], fourthRules: [{ id: frId }], structures: [], papers: [], components: [], comboRules: [], exams: exams.results, modHistory: [] });
  }
  return c.json({ ruleProfiles: ruleProfiles.results, gradeProfiles: gradeProfiles.results, fourthRules: fourthRules.results, structures: structures.results, papers: papers.results, components: components.results, comboRules: comboRules.results, exams: exams.results, modHistory: modHistory.results });
});

app.post('/api/bd-exam/rule-profiles', requireAuth, async (c) => {
  const u = c.get('user'); if (!isExamAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO examination_rule_profiles (id, tenant_id, profile_name, rule_source, separate_component_pass, paper_passing_mode, absent_result_mode, allow_negative_marks, enable_fourth_subject) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.profileName, b.ruleSource || 'Custom', b.separateComponentPass ? 1 : 0, b.paperPassingMode || 'combined', b.absentResultMode || 'A', b.allowNegativeMarks ? 1 : 0, b.enableFourthSubject ? 1 : 0).run();
  return c.json({ success: true });
});
app.post('/api/bd-exam/grade-profiles', requireAuth, async (c) => {
  const u = c.get('user'); if (!isExamAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO subject_grade_profiles (id, tenant_id, profile_name, board_name, session_year, scale_json) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, b.profileName, b.boardName || 'Custom Board', b.sessionYear || '2026', typeof b.scaleJson === 'string' ? b.scaleJson : JSON.stringify(b.scaleJson)).run();
  return c.json({ success: true });
});
app.post('/api/bd-exam/structures', requireAuth, async (c) => {
  const u = c.get('user'); if (!isExamAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, b = await c.req.json(), structId = crypto.randomUUID();
  const stmts: D1PreparedStatement[] = [c.env.DB.prepare('INSERT INTO exam_mark_structures (id, tenant_id, class_name, group_name, subject_name, subject_code, total_full_marks, total_pass_marks, is_two_paper, passing_mode, subject_role, rule_profile_id, grade_profile_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(structId, tid, b.className, b.groupName || 'All', b.subjectName.trim(), b.subjectCode || '', Number(b.totalFullMarks), Number(b.totalPassMarks), b.isTwoPaper ? 1 : 0, b.passingMode || 'combined', b.subjectRole || 'compulsory', b.ruleProfileId || '', b.gradeProfileId || '')];
  for (const p of b.papers || []) {
    const pid = crypto.randomUUID();
    stmts.push(c.env.DB.prepare('INSERT INTO exam_papers (id, tenant_id, structure_id, paper_no, paper_name, full_marks, pass_marks) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(pid, tid, structId, Number(p.paperNo), p.paperName, Number(p.fullMarks), Number(p.passMarks)));
    (p.components || []).forEach((comp: any, idx: number) => {
      stmts.push(
        c.env.DB.prepare('INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, allow_negative, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, structId, pid, comp.key.toUpperCase(), comp.label, Number(comp.fullMarks), Number(comp.passMarks), comp.isRequired !== false ? 1 : 0, comp.allowNegative ? 1 : 0, idx + 1),
        c.env.DB.prepare('INSERT INTO component_pass_rules (id, tenant_id, structure_id, paper_id, component_key, min_pass_marks, is_required) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, structId, pid, comp.key.toUpperCase(), Number(comp.passMarks), comp.isRequired !== false ? 1 : 0)
      );
    });
  }
  for (const cr of b.combinationRules || []) stmts.push(c.env.DB.prepare('INSERT INTO paper_combination_rules (id, tenant_id, structure_id, component_key, combined_full_marks, combined_pass_marks, absent_policy) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, structId, cr.key.toUpperCase(), Number(cr.combinedFull), Number(cr.combinedPass), cr.absentPolicy || 'absent_if_any'));
  await c.env.DB.batch(stmts);
  return c.json({ success: true, structureId: structId });
});
app.delete('/api/bd-exam/structures/:id', requireAuth, async (c) => {
  const u = c.get('user'); if (!isExamAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, id = c.req.param('id');
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM mark_components WHERE structure_id = ? AND tenant_id = ?').bind(id, tid), c.env.DB.prepare('DELETE FROM component_pass_rules WHERE structure_id = ? AND tenant_id = ?').bind(id, tid), c.env.DB.prepare('DELETE FROM exam_papers WHERE structure_id = ? AND tenant_id = ?').bind(id, tid), c.env.DB.prepare('DELETE FROM paper_combination_rules WHERE structure_id = ? AND tenant_id = ?').bind(id, tid), c.env.DB.prepare('DELETE FROM exam_mark_structures WHERE id = ? AND tenant_id = ?').bind(id, tid)]);
  return c.json({ success: true });
});

app.post('/api/bd-exam/sheet', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, { examId, className, groupName, section, structureId, paperId } = await c.req.json();
  const [struct, paper, comps, exam, stdsRes, entriesRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE id = ? AND tenant_id = ?').bind(structureId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE id = ? AND tenant_id = ?').bind(paperId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM mark_components WHERE paper_id = ? AND tenant_id = ? ORDER BY sort_order ASC').bind(paperId, tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, tid).first<any>(),
    c.env.DB.prepare("SELECT id, student_uid, roll, name, section, group_name, session_year FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, className).all<any>(),
    c.env.DB.prepare('SELECT * FROM subject_mark_entries WHERE tenant_id = ? AND exam_id = ? AND paper_id = ?').bind(tid, examId, paperId).all<any>()
  ]);
  if (!struct || !paper || !exam) return c.json({ error: 'Invalid selection' }, 404);
  let stds = stdsRes.results.filter((s: any) => !exam.session_year || (s.session_year || exam.session_year) === exam.session_year);
  if (groupName && groupName !== 'All') stds = stds.filter((s: any) => s.group_name === groupName);
  if (section && section !== 'All') stds = stds.filter((s: any) => s.section === section);
  const canSeeSaved = isPrincipalOrAdmin(u.role) || !!exam.is_published;
  const compMap = new Map<string, Record<string, any>>();
  if (canSeeSaved && entriesRes.results.length) {
    const { results: ce } = await c.env.DB.prepare('SELECT * FROM component_mark_entries WHERE tenant_id = ?').bind(tid).all<any>();
    for (const row of ce) { if (!compMap.has(row.entry_id)) compMap.set(row.entry_id, {}); compMap.get(row.entry_id)![row.component_key] = { marks: Number(row.marks_obtained), status: row.component_status }; }
  }
  const eMap = new Map<string, any>(); entriesRes.results.forEach((e: any) => eMap.set(e.student_id, e));
  const rows = stds.map((s: any) => {
    const e = eMap.get(s.id);
    const isSealed = !!(e && !canSeeSaved);
    return {
      studentId: s.id, studentUid: s.student_uid, roll: Number(s.roll), studentName: s.name, section: s.section, groupName: s.group_name,
      attendanceStatus: isSealed ? 'Sealed' : (e ? e.attendance_status : 'Present'),
      isDraft: e ? !!e.is_draft : true, hasEntry: !!e, isSealed,
      components: (e && !isSealed) ? (compMap.get(e.id) || {}) : {}
    };
  });
  return c.json({ exam, structure: struct, paper, components: comps.results, rows, missingCount: rows.filter(r => !r.hasEntry).length });
});

app.post('/api/bd-exam/save-marks', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, { sessionYear, examId, structureId, paperId, entries, isDraft, correctionReason } = await c.req.json();
  const [exam, struct, paper, compsRes, ruleProf, gradeProf] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE id = ? AND tenant_id = ?').bind(structureId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE id = ? AND tenant_id = ?').bind(paperId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM mark_components WHERE paper_id = ? AND tenant_id = ? ORDER BY sort_order ASC').bind(paperId, tid).all<CompDef>(),
    c.env.DB.prepare('SELECT * FROM examination_rule_profiles WHERE tenant_id = ? ORDER BY is_default DESC LIMIT 1').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM subject_grade_profiles WHERE tenant_id = ? ORDER BY is_default DESC LIMIT 1').bind(tid).first<any>()
  ]);
  if (!exam || !struct || !paper) return c.json({ error: 'Not found' }, 404);
  if (exam.is_locked && !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Marks locked.' }, 403);
  const defs = compsRes.results, rules = parseRules(gradeProf?.scale_json), sepPass = ruleProf ? !!ruleProf.separate_component_pass : true, absMode = ruleProf?.absent_result_mode || 'A';
  const seen = new Set<number>();
  for (const row of entries || []) {
    if (seen.has(Number(row.roll))) return c.json({ error: `Duplicate roll: ${row.roll}` }, 400);
    seen.add(Number(row.roll));
    if (row.attendanceStatus === 'Present') {
      const err = validateComponentInputs(defs, defs.map(d => ({ component_key: d.component_key, marks_obtained: Number(row.components?.[d.component_key]?.marks || 0), component_status: row.components?.[d.component_key]?.status || 'Present' })));
      if (err) return c.json({ error: `Roll ${row.roll}: ${err}` }, 400);
    }
  }
  const stmts: D1PreparedStatement[] = [];
  for (const row of entries || []) {
    const existing = await c.env.DB.prepare('SELECT id, total_obtained FROM subject_mark_entries WHERE tenant_id = ? AND session_year = ? AND exam_id = ? AND student_id = ? AND structure_id = ? AND paper_id = ?').bind(tid, sessionYear, examId, row.studentId, structureId, paperId).first<any>();
    if (existing && !isPrincipalOrAdmin(u.role)) continue; // Already sealed — non-principal cannot overwrite
    const cInputs: CompInput[] = defs.map(d => ({ component_key: d.component_key, marks_obtained: row.attendanceStatus === 'Present' ? Number(row.components?.[d.component_key]?.marks || 0) : 0, component_status: row.attendanceStatus === 'Present' ? (row.components?.[d.component_key]?.status || 'Present') : row.attendanceStatus }));
    const ev = evaluateSinglePaper(defs, cInputs, row.attendanceStatus, Number(paper.full_marks), Number(paper.pass_marks), rules, sepPass, absMode);
    const eid = existing ? existing.id : crypto.randomUUID();
    if (existing) {
      if (exam.is_published && Number(existing.total_obtained) !== ev.total) stmts.push(c.env.DB.prepare('INSERT INTO mark_modification_history (id, tenant_id, exam_id, student_id, structure_id, paper_id, previous_marks_json, updated_marks_json, modified_by, correction_reason, approval_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, examId, row.studentId, structureId, paperId, JSON.stringify({ total: existing.total_obtained }), JSON.stringify({ total: ev.total }), u.email, correctionReason || 'Result update', 'Approved'));
      stmts.push(c.env.DB.prepare('UPDATE subject_mark_entries SET attendance_status = ?, total_obtained = ?, is_draft = ?, entered_by = ?, updated_at = ? WHERE id = ?').bind(row.attendanceStatus, ev.total, isDraft ? 1 : 0, u.email, new Date().toISOString(), eid), c.env.DB.prepare('DELETE FROM component_mark_entries WHERE entry_id = ?').bind(eid), c.env.DB.prepare('DELETE FROM subject_result_records WHERE exam_id = ? AND student_id = ? AND paper_id = ?').bind(examId, row.studentId, paperId));
    } else {
      stmts.push(c.env.DB.prepare('INSERT INTO subject_mark_entries (id, tenant_id, session_year, exam_id, student_id, student_uid, roll, class_name, section, group_name, structure_id, paper_id, attendance_status, total_obtained, is_draft, is_locked, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(eid, tid, sessionYear, examId, row.studentId, row.studentUid, Number(row.roll), exam.class_name, row.section || 'A', row.groupName || 'General', structureId, paperId, row.attendanceStatus, ev.total, isDraft ? 1 : 0, exam.is_locked ? 1 : 0, u.email));
    }
    for (const ci of cInputs) stmts.push(c.env.DB.prepare('INSERT INTO component_mark_entries (id, tenant_id, entry_id, component_key, marks_obtained, component_status) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, eid, ci.component_key, ci.marks_obtained, ci.component_status));
    stmts.push(c.env.DB.prepare('INSERT INTO subject_result_records (id, tenant_id, exam_id, student_id, structure_id, paper_id, total_obtained, total_full, grade, gpa, result_status, fail_reason, components_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, examId, row.studentId, structureId, paperId, ev.total, Number(paper.full_marks), ev.grade, ev.gpa, ev.status, ev.failReason, JSON.stringify(ev.compBreakdown)));
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  await logAudit(c.env.DB, tid, u.email, isDraft ? 'BD_SAVE_DRAFT' : 'BD_SUBMIT_MARKS', `${struct.subject_name}`);
  return c.json({ success: true });
});

app.get('/api/bd-exam/:examId/tabulation', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, eid = c.req.param('examId');
  const [tenant, exam, structsRes, papersRes, comboRes, paperResultsRes, stdsRes, gradeProf, fourthRule] = await Promise.all([
    c.env.DB.prepare('SELECT name, eiin, address, phone, grading_rules_json FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(eid, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? ORDER BY subject_name').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE tenant_id = ? ORDER BY paper_no').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM paper_combination_rules WHERE tenant_id = ?').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM subject_result_records WHERE tenant_id = ? AND exam_id = ?').bind(tid, eid).all<any>(),
    c.env.DB.prepare("SELECT id, student_uid, roll, name, class_name, group_name, section, session_year FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM subject_grade_profiles WHERE tenant_id = ? ORDER BY is_default DESC LIMIT 1').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM fourth_subject_rules WHERE tenant_id = ? LIMIT 1').bind(tid).first<any>()
  ]);
  if (!exam) return c.json({ error: 'Not found' }, 404);
  if (!exam.is_published && !isPrincipalOrAdmin(u.role)) {
    return c.json({ error: 'Results are sealed until Principal publishes this exam.' }, 403);
  }
  const rules = parseRules(gradeProf?.scale_json || tenant?.grading_rules_json), bonusThreshold = Number(fourthRule?.bonus_threshold_gpa ?? 2.0), maxGpaCap = Number(fourthRule?.max_gpa_limit ?? 5.0);
  const classStructs = structsRes.results.filter((s: any) => s.class_name === exam.class_name);
  const stds = stdsRes.results.filter((s: any) => s.class_name === exam.class_name && (exam.section === 'All' || s.section === exam.section) && (!exam.session_year || (s.session_year || exam.session_year) === exam.session_year));
  const recMap = new Map<string, any>(); paperResultsRes.results.forEach((r: any) => recMap.set(`${r.student_id}::${r.paper_id}`, r));
  const rows = [], comboSave: D1PreparedStatement[] = [c.env.DB.prepare('DELETE FROM combined_subject_results WHERE tenant_id = ? AND exam_id = ?').bind(tid, eid)];

  for (const st of stds) {
    const subjResults: Record<string, any> = {}; let totalMarks = 0, compCount = 0, compGpaSum = 0, failedCount = 0, absentCount = 0, fourthBonus = 0;
    for (const sc of classStructs) {
      const sPapers = papersRes.results.filter((p: any) => p.structure_id === sc.id), sCombos = comboRes.results.filter((cr: any) => cr.structure_id === sc.id), isOpt = sc.subject_role === 'optional' || sc.subject_role === 'fourth';
      if (sc.is_two_paper && sPapers.length >= 2) {
        const r1 = recMap.get(`${st.id}::${sPapers[0].id}`), r2 = recMap.get(`${st.id}::${sPapers[1].id}`);
        if (!r1 && !r2) { subjResults[sc.id] = { name: sc.subject_name, entered: false, grade: '-', total: 0, status: '-', isOptional: isOpt }; if (!isOpt) compCount++; continue; }
        const p1 = r1 ? { status: r1.result_status, compBreakdown: parseJson(r1.components_json, {}), total: Number(r1.total_obtained), result_status: r1.result_status, failReason: r1.fail_reason } : { status: 'Absent', compBreakdown: {}, total: 0, result_status: 'Absent', failReason: 'Absent' };
        const p2 = r2 ? { status: r2.result_status, compBreakdown: parseJson(r2.components_json, {}), total: Number(r2.total_obtained), result_status: r2.result_status, failReason: r2.fail_reason } : { status: 'Absent', compBreakdown: {}, total: 0, result_status: 'Absent', failReason: 'Absent' };
        const comb = evaluateCombinedTwoPaper(p1, p2, sCombos, Number(sc.total_full_marks), Number(sc.total_pass_marks), sc.passing_mode, rules);
        totalMarks += comb.total; if (comb.status === 'Absent') absentCount++;
        subjResults[sc.id] = { name: sc.subject_name, entered: true, isTwoPaper: true, p1Total: p1.total, p2Total: p2.total, total: comb.total, grade: comb.grade, gpa: comb.gpa, status: comb.status, failReason: comb.failReason, isOptional: isOpt };
        comboSave.push(c.env.DB.prepare('INSERT INTO combined_subject_results (id, tenant_id, exam_id, student_id, structure_id, combined_components_json, total_obtained, total_full, grade, gpa, result_status, fail_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, eid, st.id, sc.id, JSON.stringify(comb.combinedComps), comb.total, Number(sc.total_full_marks), comb.grade, comb.gpa, comb.status, comb.failReason));
        if (isOpt) { if (comb.gpa > bonusThreshold) fourthBonus += (comb.gpa - bonusThreshold); } else { compCount++; compGpaSum += comb.gpa; if (comb.status === 'Fail' || comb.status === 'Absent') failedCount++; }
      } else if (sPapers.length >= 1) {
        const r1 = recMap.get(`${st.id}::${sPapers[0].id}`);
        if (!r1) { subjResults[sc.id] = { name: sc.subject_name, entered: false, grade: '-', total: 0, status: '-', isOptional: isOpt }; if (!isOpt) compCount++; continue; }
        const tot = Number(r1.total_obtained), gpa = Number(r1.gpa); totalMarks += tot; if (r1.result_status === 'Absent') absentCount++;
        subjResults[sc.id] = { name: sc.subject_name, entered: true, isTwoPaper: false, total: tot, grade: r1.grade, gpa, status: r1.result_status, failReason: r1.fail_reason, isOptional: isOpt };
        if (isOpt) { if (gpa > bonusThreshold) fourthBonus += (gpa - bonusThreshold); } else { compCount++; compGpaSum += gpa; if (r1.result_status === 'Fail' || r1.result_status === 'Absent') failedCount++; }
      }
    }
    const finalGpa = failedCount === 0 && compCount > 0 ? Math.min(maxGpaCap, Math.round(((compGpaSum + fourthBonus) / compCount) * 100) / 100) : 0;
    const status = absentCount > 0 && failedCount === absentCount ? 'Absent' : (failedCount > 0 ? 'Fail' : 'Pass');
    rows.push({ studentId: st.id, studentUid: st.student_uid, roll: Number(st.roll), name: st.name, groupName: st.group_name, section: st.section, subjects: subjResults, totalMarks, failedCount, finalGpa, letterGrade: status === 'Absent' ? 'A' : (failedCount > 0 ? 'F' : gpaToLetter(finalGpa, rules)), status, meritPosition: 0 });
  }
  const ranked = [...rows].sort((a, b) => a.failedCount !== b.failedCount ? a.failedCount - b.failedCount : b.finalGpa !== a.finalGpa ? b.finalGpa - a.finalGpa : b.totalMarks - a.totalMarks);
  let pos = 0; ranked.forEach((r, i) => { if (r.status !== 'Pass') return; if (i > 0 && ranked[i-1].finalGpa === r.finalGpa && ranked[i-1].totalMarks === r.totalMarks) r.meritPosition = ranked[i-1].meritPosition; else { pos = i + 1; r.meritPosition = pos; } });
  const passCount = rows.filter(r => r.status === 'Pass').length;
  await c.env.DB.batch(comboSave);
  return c.json({ tenant, exam, structures: classStructs, rows: ranked, summary: { totalStudents: rows.length, passCount, failCount: rows.length - passCount, passPct: rows.length ? Math.round((passCount / rows.length) * 1000) / 10 : 0 } });
});

// ---------- QUESTION BANK, ONLINE EXAM, LMS & CERTIFICATES ----------
async function fetchHubData(db: D1Database, tid: string) {
  const [questions, papers, onlineExams, attempts, courses, materials, assignments, submissions, certificates] = await Promise.all([
    db.prepare('SELECT * FROM question_bank WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 200').bind(tid).all(),
    db.prepare('SELECT * FROM question_papers WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM online_exams WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM online_exam_attempts WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 100').bind(tid).all(),
    db.prepare('SELECT * FROM lms_courses WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM lms_materials WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM lms_assignments WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM lms_submissions WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 100').bind(tid).all(),
    db.prepare('SELECT * FROM certificates WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 100').bind(tid).all()
  ]);
  return { questions: questions.results, papers: papers.results, onlineExams: onlineExams.results, attempts: attempts.results, courses: courses.results, materials: materials.results, assignments: assignments.results, submissions: submissions.results, certificates: certificates.results };
}

app.get('/api/academics/hub', requireAuth, async (c) => c.json(await fetchHubData(c.env.DB, c.get('user').tenantId!)));
app.post('/api/academics/questions', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO question_bank (id, tenant_id, class_name, subject_name, chapter, topic, q_type, difficulty, question_text, options_json, correct_answer, marks, tags, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.className, b.subjectName, b.chapter || '', b.topic || '', b.qType, b.difficulty || 'Medium', b.questionText, JSON.stringify(b.options || []), b.correctAnswer || '', Number(b.marks || 1), b.tags || '', u.email).run();
  return c.json({ success: true });
});
app.post('/api/academics/papers', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  let qIds: string[] = b.questionIds || [], totalMarks = 0;
  if (b.autoCount && !qIds.length) {
    const { results } = await c.env.DB.prepare('SELECT id, marks FROM question_bank WHERE tenant_id = ? AND class_name = ? AND subject_name = ? ORDER BY RANDOM() LIMIT ?')
      .bind(u.tenantId, b.className, b.subjectName, Number(b.autoCount)).all<any>();
    qIds = results.map(r => r.id); totalMarks = results.reduce((a, r) => a + Number(r.marks), 0);
  }
  await c.env.DB.prepare('INSERT INTO question_papers (id, tenant_id, title, class_name, subject_name, exam_type, duration_min, total_marks, question_ids_json, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.title, b.className, b.subjectName, b.examType || 'Written & MCQ', Number(b.durationMin || 60), totalMarks || Number(b.totalMarks || 0), JSON.stringify(qIds), u.email).run();
  return c.json({ success: true, count: qIds.length });
});
app.post('/api/academics/online-exams', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO online_exams (id, tenant_id, title, class_name, subject_name, duration_min, question_ids_json, randomize) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, b.title, b.className, b.subjectName, Number(b.durationMin || 30), JSON.stringify(b.questionIds || []), b.randomize ? 1 : 0).run();
  return c.json({ success: true });
});
app.post('/api/academics/online-exams/:id/submit', requireAuth, async (c) => {
  const u = c.get('user'), eid = c.req.param('id'), { answers, studentId, studentName, roll } = await c.req.json();
  const oe = await c.env.DB.prepare('SELECT * FROM online_exams WHERE id = ? AND tenant_id = ?').bind(eid, u.tenantId).first<any>();
  if (!oe) return c.json({ error: 'Not found' }, 404);
  const qIds: string[] = JSON.parse(oe.question_ids_json || '[]');
  const { results: qs } = await c.env.DB.prepare('SELECT id, q_type, correct_answer, marks FROM question_bank WHERE tenant_id = ?').bind(u.tenantId).all<any>();
  let score = 0, total = 0;
  for (const q of qs.filter(x => qIds.includes(x.id))) {
    total += Number(q.marks);
    if (answers[q.id] && String(answers[q.id]).trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase()) score += Number(q.marks);
  }
  await c.env.DB.prepare('INSERT INTO online_exam_attempts (id, tenant_id, online_exam_id, student_id, student_name, roll, answers_json, score, total_marks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, eid, studentId || u.userId, studentName || u.name, Number(roll || 0), JSON.stringify(answers), score, total).run();
  return c.json({ success: true, score, total });
});
app.post('/api/academics/lms/courses', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO lms_courses (id, tenant_id, title, class_name, subject_name, teacher_name, description) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, b.title, b.className, b.subjectName, b.teacherName || '', b.description || '').run();
  return c.json({ success: true });
});
app.post('/api/academics/lms/materials', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO lms_materials (id, tenant_id, course_id, chapter, material_type, title, url_or_content, schedule_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, b.courseId, b.chapter || '', b.materialType, b.title, b.urlOrContent, b.scheduleTime || '').run();
  return c.json({ success: true });
});
app.post('/api/academics/lms/assignments', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO lms_assignments (id, tenant_id, course_id, class_name, title, description, due_date, max_marks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, b.courseId, b.className, b.title, b.description || '', b.dueDate || '', Number(b.maxMarks || 10)).run();
  return c.json({ success: true });
});
app.post('/api/academics/lms/submit', requireAuth, async (c) => {
  const u = c.get('user'), b = await c.req.json();
  await c.env.DB.prepare('INSERT INTO lms_submissions (id, tenant_id, assignment_id, student_id, student_name, answer_text, file_url) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, b.assignmentId, u.userId, u.name, b.answerText || '', b.fileUrl || '').run();
  return c.json({ success: true });
});
app.patch('/api/academics/lms/grade/:id', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare("UPDATE lms_submissions SET obtained_marks = ?, feedback = ?, status = 'Evaluated' WHERE id = ? AND tenant_id = ?").bind(Number(b.marks), b.feedback || '', c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});
app.post('/api/academics/certificates', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json(), code = 'CERT-' + new Date().getFullYear() + '-' + Math.floor(100000 + Math.random() * 900000);
  await c.env.DB.prepare('INSERT INTO certificates (id, tenant_id, cert_code, cert_type, student_id, student_uid, student_name, class_name, roll, issue_date, extra_json, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, code, b.certType, b.studentId, b.studentUid, b.studentName, b.className, Number(b.roll || 0), new Date().toISOString().slice(0, 10), JSON.stringify(b.extra || {}), u.email).run();
  return c.json({ success: true, certCode: code });
});

app.get('/verify/:code', async (c) => {
  const plat = await getPlatformState(c.env.DB);
  if (plat.maintenance) return c.html(`<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(plat.title)}</title></head><body style="font-family:system-ui;background:#F8F7FA;padding:40px;text-align:center"><div style="max-width:520px;margin:auto;background:#FFF;border:1px solid #E5DFEA;border-top:4px solid #68246D;padding:28px"><h2 style="color:#68246D">${esc(plat.title)}</h2><p>${esc(plat.message)}</p></div></body></html>`, 503);
  try {
    const cert = await c.env.DB.prepare('SELECT c.*, t.name as school_name, t.eiin FROM certificates c JOIN tenants t ON c.tenant_id = t.id WHERE c.cert_code = ?').bind(c.req.param('code')).first<any>();
    if (!cert) return c.html('<h2>Invalid or unverified certificate code.</h2>', 404);
    return c.html(`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verified Certificate</title></head><body style="font-family:system-ui;background:#F8F7FA;padding:30px"><div style="max-width:520px;margin:auto;background:#fff;border:1px solid #E5DFEA;border-top:4px solid #68246D;padding:24px"><h2 style="color:#68246D;margin-top:0">✓ Official Verified Certificate</h2><p><b>Institution:</b> ${esc(cert.school_name)} (EIIN: ${esc(cert.eiin)})</p><p><b>Certificate Type:</b> ${esc(cert.cert_type)}</p><p><b>Certificate No:</b> ${esc(cert.cert_code)}</p><p><b>Student:</b> ${esc(cert.student_name)} (${esc(cert.student_uid)})</p><p><b>Class & Roll:</b> ${esc(cert.class_name)} • Roll ${cert.roll}</p><p><b>Issue Date:</b> ${esc(cert.issue_date)}</p></div></body></html>`);
  } catch { return c.html('<h2>Certificate not found.</h2>', 404); }
});

// ---------- CORE SCHOOL ROUTES (Fast, Lightweight & Role-Guarded) ----------
app.post('/api/exams/create', requireAuth, async (c) => {
  const u = c.get('user'); if (!isExamAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json(); const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO exams (id, tenant_id, exam_name, exam_type, session_year, class_name, section, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, u.tenantId, b.examName.trim(), b.examType || 'Annual Examination', b.sessionYear || String(new Date().getFullYear()), b.className, b.section || 'All', b.startDate || '').run();
  return c.json({ success: true, id });
});
app.patch('/api/exams/:examId/state', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Only Principal/Admin can lock or publish exams' }, 403);
  const { isLocked, isPublished } = await c.req.json(), eid = c.req.param('examId');
  if (typeof isLocked === 'number') await c.env.DB.batch([c.env.DB.prepare('UPDATE exams SET is_locked = ? WHERE id = ? AND tenant_id = ?').bind(isLocked, eid, u.tenantId), c.env.DB.prepare('UPDATE subject_mark_entries SET is_locked = ? WHERE exam_id = ? AND tenant_id = ?').bind(isLocked, eid, u.tenantId)]);
  if (typeof isPublished === 'number') await c.env.DB.prepare('UPDATE exams SET is_published = ? WHERE id = ? AND tenant_id = ?').bind(isPublished, eid, u.tenantId).run();
  return c.json({ success: true });
});

app.get('/api/school/dashboard', requireAuth, async (c) => {
  const u = c.get('user'), tid = u.tenantId!;
  const bf = c.req.query('branch') || '', sf = c.req.query('session') || '', today = new Date().toISOString().slice(0, 10);

  if (u.role === 'student' || u.role === 'parent') {
    const [tenant, branches, sessions, notices, brandRow] = await Promise.all([
      c.env.DB.prepare('SELECT id, name, subdomain, eiin, motto, brand_color, features_json FROM tenants WHERE id = ?').bind(tid).first<any>(),
      c.env.DB.prepare('SELECT id, name, code FROM branches WHERE tenant_id = ?').bind(tid).all(),
      c.env.DB.prepare('SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(tid).all(),
      c.env.DB.prepare('SELECT id, title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 12').bind(tid).all(),
      c.env.DB.prepare('SELECT logo_data FROM tenant_branding WHERE tenant_id = ?').bind(tid).first<any>().catch(() => null)
    ]);
    return c.json({ tenant, branding: { logoData: brandRow?.logo_data || '', signatures: [] }, features: parseJson(tenant?.features_json, DEFAULT_FEATURES), branches: branches.results, sessions: sessions.results, students: [], admissions: [], stats: { presentToday: 0, absentToday: 0 }, fees: [], ledger: [], exams: [], subjects: [], routines: [], staff: [], notices: notices.results, diaries: [], tickets: [], users: [], customModules: [], customRecords: [], auditLogs: [] });
  }

  const [tenant, branches, sessionsRes, classesRes, sectionsRes, students, apps, att, fees, ledger, exams, subjects, routines, staff, notices, diaries, tickets, users, customModules, customRecords, brandRow, brandSigs] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM branches WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC').bind(tid).all<any>().catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT section_name FROM master_sections WHERE tenant_id = ? ORDER BY section_name ASC').bind(tid).all<any>().catch(() => ({ results: [] })),
    c.env.DB.prepare("SELECT id, tenant_id, branch_id, student_uid, name, name_bn, class_name, section, shift, group_name, roll, session_year, gender, father_name, mother_name, guardian_phone, present_address, blood_group, status, (CASE WHEN (photo_url != '' AND photo_url IS NOT NULL) THEN 1 ELSE 0 END) as has_photo FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC").bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM admissions WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 60').bind(tid).all(),
    c.env.DB.prepare('SELECT status, COUNT(*) as cnt FROM attendance WHERE tenant_id = ? AND att_date = ? GROUP BY status').bind(tid, today).all<any>(),
    c.env.DB.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 60').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 60').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 40').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? ORDER BY class_name, subject_name').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 25').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM diaries WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 25').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM tickets WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 30').bind(tid).all(),
    isPrincipalOrAdmin(u.role) ? c.env.DB.prepare('SELECT id, name, email, role FROM users WHERE tenant_id = ?').bind(tid).all() : Promise.resolve({ results: [] }),
    c.env.DB.prepare('SELECT * FROM custom_modules WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM custom_records WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 80').bind(tid).all(),
    c.env.DB.prepare('SELECT logo_data FROM tenant_branding WHERE tenant_id = ?').bind(tid).first<any>().catch(() => null),
    c.env.DB.prepare('SELECT role_key, signer_name, sig_data FROM brand_signatures WHERE tenant_id = ?').bind(tid).all<any>().catch(() => ({ results: [] }))
  ]);

  let sessList = sessionsRes.results || [];
  if (!sessList.length) {
    const curYr = String(new Date().getFullYear());
    const sid = crypto.randomUUID();
    await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, ?, 1)').bind(sid, tid, curYr).run().catch(() => {});
    sessList = [{ id: sid, session_name: curYr, is_current: 1, status: 'active', wing: 'all' }];
  }

  let stds = students.results;
  if (bf && bf !== 'all') stds = stds.filter((s: any) => (s.branch_id || 'main') === bf);
  if (sf && sf !== 'all') stds = stds.filter((s: any) => (s.session_year || '2026') === sf);
  return c.json({
    tenant,
    branding: { logoData: brandRow?.logo_data || '', signatures: brandSigs?.results || [] },
    features: parseJson(tenant?.features_json, DEFAULT_FEATURES),
    branches: branches.results,
    sessions: sessList,
    masterClasses: (classesRes.results || []).map((x: any) => x.class_name),
    masterSections: (sectionsRes.results || []).map((x: any) => x.section_name),
    students: stds, admissions: apps.results,
    stats: { presentToday: att.results.find((a: any) => a.status === 'Present')?.cnt || 0, absentToday: att.results.find((a: any) => a.status === 'Absent')?.cnt || 0 },
    fees: fees.results, ledger: ledger.results, exams: exams.results, subjects: subjects.results, routines: routines.results, staff: staff.results, notices: notices.results, diaries: diaries.results, tickets: tickets.results, users: users.results, customModules: customModules.results, customRecords: customRecords.results, auditLogs: []
  });
});

app.post('/api/school/branches', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { name, code } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO branches (id, tenant_id, name, code) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, name, code.toUpperCase()).run();
  return c.json({ success: true });
});

app.post('/api/school/students', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json(), tid = u.tenantId!;
  const { uid, session } = await generateUnifiedStudentUid(c.env.DB, tid, b.sessionYear);
  const stdId = crypto.randomUUID();
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('INSERT INTO students (id, tenant_id, branch_id, student_uid, name, class_name, section, group_name, roll, session_year, gender, father_name, mother_name, guardian_phone, present_address, blood_group, photo_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(stdId, tid, b.branchId || 'main', uid, b.name, b.className, b.section || 'A', b.groupName || 'General', Number(b.roll || 1), session, b.gender || 'Male', b.fatherName || '', b.motherName || '', b.guardianPhone, b.presentAddress || '', b.bloodGroup || 'N/A', b.photoData ? String(b.photoData) : '', 'Active')
  ];
  if (b.photoData) stmts.push(c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data) VALUES (?, ?, ?)').bind(stdId, tid, String(b.photoData)));
  await c.env.DB.batch(stmts);
  await logAudit(c.env.DB, tid, u.email, 'ADD_STUDENT', `${b.name} (${uid})`);
  return c.json({ success: true, uid, studentId: stdId });
});
app.post('/api/school/students/migrate', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { fromClass, toClass } = await c.req.json();
  await c.env.DB.prepare("UPDATE students SET class_name = ? WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active'").bind(toClass, u.tenantId, fromClass).run();
  return c.json({ success: true });
});
app.delete('/api/school/students/:id', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('UPDATE students SET is_deleted = 1, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?').bind(new Date().toISOString(), u.email, c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});
app.post('/api/school/admissions/:id/approve', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId!, a = await c.env.DB.prepare('SELECT * FROM admissions WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!a) return c.json({ error: 'Not found' }, 404);
  const { uid, session } = await generateUnifiedStudentUid(c.env.DB, tid, a.session_year);
  const stdId = crypto.randomUUID();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO students (id, tenant_id, student_uid, name, class_name, roll, session_year, guardian_phone, previous_institution) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(stdId, tid, uid, a.applicant_name, a.target_class, Math.floor(1 + Math.random() * 90), session, a.guardian_phone, a.previous_school || ''),
    c.env.DB.prepare("UPDATE admissions SET status = 'approved' WHERE id = ?").bind(a.id)
  ]);
  return c.json({ success: true, uid });
});
app.post('/api/school/admissions/:id/reject', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare("UPDATE admissions SET status = 'rejected' WHERE id = ? AND tenant_id = ?").bind(c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});

app.post('/api/school/principal-signature', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { signerName, sigData } = await c.req.json();
  const cleanSig = String(sigData || '').trim();
  if (!/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleanSig)) return c.json({ error: 'Only PNG, JPEG, WebP or GIF signature images are allowed' }, 400);
  if (cleanSig.length > 300000) return c.json({ error: 'Signature image too large' }, 400);
  await c.env.DB.prepare("INSERT OR REPLACE INTO brand_signatures (id, tenant_id, role_key, signer_name, sig_data, updated_at) VALUES (?, ?, 'principal', ?, ?, ?)").bind(`${u.tenantId}::principal`, u.tenantId, String(signerName || 'Principal').trim(), cleanSig, new Date().toISOString()).run();
  await logAudit(c.env.DB, u.tenantId, u.email, 'UPDATE_SIGNATURE', `Principal signature updated (${signerName || 'Principal'})`);
  return c.json({ success: true });
});

// Upgraded Handwritten & Printed Admission Form Vision Scanner
app.post('/api/school/scan-admission-form', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { imageDataUrl } = await c.req.json();
  const dataUrl = String(imageDataUrl || '');
  if (!dataUrl.startsWith('data:image/')) return c.json({ error: 'Valid scanned image required' }, 400);
  const prompt = `Extract student admission fields from this handwritten or printed Bangladeshi school admission form into STRICT JSON ONLY (empty string if unreadable):
{"name":"","nameBn":"","fatherName":"","motherName":"","className":"","section":"","groupName":"","roll":"","sessionYear":"","gender":"Male or Female","bloodGroup":"","dob":"YYYY-MM-DD","guardianPhone":"11 digit BD mobile starting 01","presentAddress":""}`;

  // 1. Try institution's Gemini Vision key if configured (best for handwriting)
  try {
    const cfg = await c.env.DB.prepare('SELECT provider, model_name, api_key FROM ai_settings WHERE tenant_id = ?').bind(u.tenantId).first<any>().catch(() => null);
    if (cfg?.provider === 'gemini' && cfg?.api_key) {
      const m = cfg.model_name || 'gemini-2.5-flash';
      const base64 = dataUrl.split(',')[1] || '';
      const mime = dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(cfg.api_key)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: base64 } }] }], generationConfig: { temperature: 0.1, maxOutputTokens: 600, responseMimeType: 'application/json' } })
      });
      if (r.ok) {
        const d: any = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const match = txt.match(/\{[\s\S]*\}/);
        if (match) return c.json({ aiAvailable: true, engine: 'Gemini Vision', extracted: JSON.parse(match[0]) });
      }
    }
  } catch {}

  // 2. Try Workers AI Vision models
  if (!c.env.AI) return c.json({ aiAvailable: false, extracted: null, message: 'Using client-side OCR.' });
  for (const model of ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.2-11b-vision-instruct']) {
    try {
      const aiResp: any = await c.env.AI.run(model, {
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }],
        max_tokens: 550, temperature: 0.1
      });
      const rawText = String(aiResp?.response || aiResp?.choices?.[0]?.message?.content || '');
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) return c.json({ aiAvailable: true, engine: model, extracted: JSON.parse(match[0]) });
    } catch {}
  }
  return c.json({ aiAvailable: false, extracted: null, message: 'Fallback to client OCR.' });
});

app.post('/api/school/attendance', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { records } = await c.req.json();
  await c.env.DB.batch(records.map((r: any) => c.env.DB.prepare('INSERT INTO attendance (id, tenant_id, student_uid, student_name, class_name, att_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, r.studentUid, r.studentName, r.className, r.date, r.status)));
  return c.json({ success: true });
});
app.post('/api/school/diaries', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { className, subject, homework, diaryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO diaries (id, tenant_id, class_name, subject, homework, diary_date) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, className, subject, homework, diaryDate).run();
  return c.json({ success: true });
});
app.post('/api/school/fees', requireAuth, async (c) => {
  const u = c.get('user'); if (!isFinanceStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { studentUid, studentName, feeMonth, amount, paymentMethod } = await c.req.json(), rno = 'INV-' + Math.floor(100000 + Math.random() * 900000);
  await c.env.DB.batch([c.env.DB.prepare('INSERT INTO fee_invoices (id, tenant_id, receipt_no, student_uid, student_name, fee_month, amount, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, rno, studentUid || 'CASH', studentName, feeMonth, Number(amount), paymentMethod), c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Income', 'Student Fee', ?, ?, ?)").bind(crypto.randomUUID(), tid, `${studentName} (${feeMonth})`, Number(amount), new Date().toISOString().slice(0, 10))]);
  return c.json({ success: true, receiptNo: rno });
});
app.post('/api/school/ledger', requireAuth, async (c) => {
  const u = c.get('user'); if (!isFinanceStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { entryType, category, description, amount, entryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, entryType, category, description, Number(amount), entryDate).run();
  return c.json({ success: true });
});
app.patch('/api/school/settings', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { motto, principalName, principalMsg, brandColor, phone, resultPublished } = await c.req.json();
  await c.env.DB.prepare('UPDATE tenants SET motto = COALESCE(?, motto), principal_name = COALESCE(?, principal_name), principal_msg = COALESCE(?, principal_msg), brand_color = COALESCE(?, brand_color), phone = COALESCE(?, phone), result_published = COALESCE(?, result_published) WHERE id = ?').bind(motto ?? null, principalName ?? null, principalMsg ?? null, brandColor ?? null, phone ?? null, resultPublished ?? null, u.tenantId).run();
  return c.json({ success: true });
});
app.post('/api/school/notices', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { title } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, title, new Date().toISOString().slice(0, 10)).run();
  return c.json({ success: true });
});
app.post('/api/school/routines', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { className, dayName, timeSlot, subject, teacherName } = await c.req.json();
  if (await c.env.DB.prepare('SELECT id FROM routines WHERE tenant_id = ? AND day_name = ? AND time_slot = ? AND teacher_name = ?').bind(tid, dayName, timeSlot, teacherName).first()) return c.json({ error: `Clash: ${teacherName} busy` }, 409);
  await c.env.DB.prepare('INSERT INTO routines (id, tenant_id, class_name, day_name, time_slot, subject, teacher_name) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, className, dayName, timeSlot, subject, teacherName).run();
  return c.json({ success: true });
});
app.post('/api/school/staff', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { name, designation, phone, basicSalary } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO staff (id, tenant_id, name, designation, phone, basic_salary) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, name, designation, phone, Number(basicSalary)).run();
  return c.json({ success: true });
});
app.post('/api/school/staff/:id/pay', requireAuth, async (c) => {
  const u = c.get('user'); if (!isFinanceStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { month } = await c.req.json(), st = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!st) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([c.env.DB.prepare('UPDATE staff SET last_paid_month = ? WHERE id = ?').bind(month, st.id), c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Expense', 'Staff Payroll', ?, ?, ?)").bind(crypto.randomUUID(), tid, `Salary: ${st.name} (${month})`, st.basic_salary, new Date().toISOString().slice(0, 10))]);
  return c.json({ success: true });
});
const ALLOWED_SCHOOL_USER_ROLES = [
  'institution_admin', 'school_admin', 'principal', 'vice_principal',
  'exam_controller', 'teacher', 'operator', 'accountant',
  'librarian', 'admission_officer', 'hr_manager', 'receptionist',
  'staff', 'student', 'parent'
];
app.post('/api/school/users', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { name, email, password, role } = await c.req.json();
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');
  const cleanRole = String(role || '').trim().toLowerCase();
  if (!cleanName || !cleanEmail || cleanPassword.length < 6) {
    return c.json({ error: 'Valid name, email & 6+ char password required' }, 400);
  }
  if (!ALLOWED_SCHOOL_USER_ROLES.includes(cleanRole)) {
    return c.json({ error: 'Invalid or forbidden role' }, 403);
  }
  if (['institution_admin', 'school_admin'].includes(cleanRole) && !['super_admin', 'institution_admin', 'school_admin'].includes(u.role)) {
    return c.json({ error: 'Only institution admins can assign admin roles' }, 403);
  }
  const dup = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(cleanEmail).first();
  if (dup) return c.json({ error: 'Email already exists' }, 409);
  await c.env.DB.prepare('INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, cleanName, cleanEmail, await hashPassword(cleanPassword, c.env.JWT_SECRET), cleanRole).run();
  await logAudit(c.env.DB, u.tenantId, u.email, 'CREATE_USER', `${cleanEmail} (${cleanRole})`);
  return c.json({ success: true });
});
app.post('/api/school/custom-records', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { moduleId, data } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_records (id, tenant_id, module_id, data_json) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, moduleId, JSON.stringify(data)).run();
  return c.json({ success: true });
});
app.delete('/api/school/custom-records/:id', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('DELETE FROM custom_records WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});
app.post('/api/school/tickets', requireAuth, async (c) => {
  const u = c.get('user'); if (!isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { subject, message } = await c.req.json(), t = await c.env.DB.prepare('SELECT name FROM tenants WHERE id = ?').bind(u.tenantId).first<any>();
  await c.env.DB.prepare('INSERT INTO tickets (id, tenant_id, tenant_name, subject, message) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), u.tenantId, t?.name || '', subject, message).run();
  return c.json({ success: true });
});
app.get('/api/school/export-backup', requireAuth, async (c) => {
  const u = c.get('user'); if (!isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  return new Response(JSON.stringify(await buildTenantSnapshot(c.env.DB, u.tenantId!), null, 2), { headers: { 'Content-Type': 'application/json' } });
});

app.get('/api/school/web-blocks', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId) return c.json({ error: 'Forbidden' }, 403);
  const { results } = await c.env.DB.prepare('SELECT * FROM custom_web_blocks WHERE tenant_id = ? ORDER BY rowid DESC').bind(u.tenantId).all().catch(() => ({ results: [] }));
  return c.json({ blocks: results });
});
app.post('/api/school/web-blocks', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { title, content } = await c.req.json();
  if (!String(title || '').trim() || !String(content || '').trim()) return c.json({ error: 'Title and content required' }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO custom_web_blocks (id, tenant_id, title, content) VALUES (?, ?, ?, ?)').bind(id, u.tenantId, String(title).trim(), String(content).trim()).run();
  return c.json({ success: true, id });
});
app.delete('/api/school/web-blocks/:id', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('DELETE FROM custom_web_blocks WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});

app.get('/api/school/sessions', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId) return c.json({ error: 'Forbidden' }, 403);
  const { results } = await c.env.DB.prepare('SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(u.tenantId).all().catch(() => ({ results: [] }));
  return c.json({ sessions: results });
});
app.post('/api/school/sessions', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { sessionName, wing, makeCurrent } = await c.req.json(), clean = String(sessionName || '').trim();
  if (!clean) return c.json({ error: 'Session name required' }, 400);
  if (makeCurrent) await c.env.DB.prepare('UPDATE academic_sessions SET is_current = 0 WHERE tenant_id = ?').bind(u.tenantId).run();
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, wing, status, is_current) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, u.tenantId, clean, wing || 'all', 'active', makeCurrent ? 1 : 0).run()
    .catch(async () => {
      await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, ?, ?)').bind(id, u.tenantId, clean, makeCurrent ? 1 : 0).run();
    });
  return c.json({ success: true, id });
});
app.patch('/api/school/sessions/:id/activate', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE academic_sessions SET is_current = 0 WHERE tenant_id = ?').bind(u.tenantId),
    c.env.DB.prepare('UPDATE academic_sessions SET is_current = 1 WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId)
  ]);
  await c.env.DB.prepare("UPDATE academic_sessions SET status = 'active' WHERE id = ? AND tenant_id = ?").bind(c.req.param('id'), u.tenantId).run().catch(() => {});
  return c.json({ success: true });
});
app.patch('/api/school/sessions/:id/status', requireAuth, async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { status } = await c.req.json();
  const safeStatus = ['active', 'admission_open', 'archived'].includes(status) ? status : 'active';
  await c.env.DB.prepare('UPDATE academic_sessions SET status = ? WHERE id = ? AND tenant_id = ?').bind(safeStatus, c.req.param('id'), u.tenantId).run();
  return c.json({ success: true, status: safeStatus });
});

// ---------- MODULAR API ROUTES ----------
app.use('/api/campus/*', requireAuth);
app.route('/api/campus', campusApp);
app.use('/api/portals/*', requireAuth);
app.route('/api/portals', portalsApp);
app.use('/api/ai/*', requireAuth);
app.route('/api/ai', aiApp);
app.use('/api/academic-pro/*', requireAuth);
app.route('/api/academic-pro', academicProApp);
app.use('/api/exam-suite/*', requireAuth);
app.route('/api/exam-suite', examSuiteApp);
app.use('/api/student-suite/*', requireAuth);
app.route('/api/student-suite', studentSuiteApp);
app.use('/api/settings-pro/*', requireAuth);
app.route('/api/settings-pro', settingsProApp);
app.use('/api/website/*', requireAuth);
app.route('/api/website', webApp);
app.use('/api/branding/all', requireAuth);
app.use('/api/branding/logo', requireAuth);
app.use('/api/branding/signature', requireAuth);
app.use('/api/branding/signature/*', requireAuth);
app.route('/api/branding', brandingApp);

// ---------- PUBLIC SCHOOL API & BOARD-STANDARD RESULT LOOKUP ----------
app.get('/api/public/:sub/info', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, name, subdomain, motto, eiin FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  return t ? c.json({ ...t, logoUrl: '/api/branding/logo/' + t.subdomain }) : c.json({ error: 'Not found' }, 404);
});

app.get('/api/public/:sub/exams', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, result_published FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  if (!t.result_published) return c.json({ published: false, exams: [], sessions: [] });
  const [exams, sessions] = await Promise.all([
    c.env.DB.prepare('SELECT DISTINCT exam_name, session_year, class_name FROM exams WHERE tenant_id = ? AND is_published = 1 ORDER BY session_year DESC, rowid DESC').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT session_name FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(t.id).all<any>()
  ]);
  return c.json({ published: true, exams: exams.results, sessions: sessions.results.map((s: any) => s.session_name) });
});

app.post('/api/public/:sub/apply', async (c) => {
  const plat = await getPlatformState(c.env.DB);
  if (plat.maintenance) return c.json({ error: plat.message, code: 'MAINTENANCE' }, 503);
  const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const { applicantName, targetClass, sessionYear, guardianPhone, previousSchool } = await c.req.json();
  if (!String(applicantName || '').trim() || !String(targetClass || '').trim() || !String(guardianPhone || '').trim()) return c.json({ error: 'Required fields missing' }, 400);
  await c.env.DB.prepare('INSERT INTO admissions (id, tenant_id, applicant_name, target_class, session_year, guardian_phone, previous_school) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), t.id, String(applicantName).trim(), String(targetClass).trim(), String(sessionYear || ''), String(guardianPhone).trim(), String(previousSchool || '').trim()).run();
  return c.json({ success: true });
});

app.get('/api/public/:sub/result', async (c) => {
  const plat = await getPlatformState(c.env.DB);
  if (plat.maintenance) return c.json({ error: plat.message, code: 'MAINTENANCE' }, 503);
  const t = await c.env.DB.prepare('SELECT id, name, subdomain, eiin, address, phone, principal_name, result_published, grading_rules_json FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  if (!t.result_published) return c.json({ error: 'Results are currently locked by the institution.' }, 403);

  const studentUid = String(c.req.query('studentUid') || '').trim();
  const sessionYear = String(c.req.query('session') || '').trim();
  const examName = String(c.req.query('examName') || '').trim();
  const roll = Number(c.req.query('roll') || 0);
  const cls = String(c.req.query('class') || '').trim();

  let student: any = null;
  if (studentUid) {
    student = sessionYear
      ? await c.env.DB.prepare('SELECT id, student_uid, reg_no, name, name_bn, class_name, section, group_name, roll, session_year, father_name, mother_name, dob FROM students WHERE tenant_id = ? AND UPPER(student_uid) = ? AND session_year = ? AND is_deleted = 0').bind(t.id, studentUid.toUpperCase(), sessionYear).first<any>()
      : await c.env.DB.prepare('SELECT id, student_uid, reg_no, name, name_bn, class_name, section, group_name, roll, session_year, father_name, mother_name, dob FROM students WHERE tenant_id = ? AND UPPER(student_uid) = ? AND is_deleted = 0').bind(t.id, studentUid.toUpperCase()).first<any>();
  } else if (cls && roll) {
    student = sessionYear
      ? await c.env.DB.prepare('SELECT id, student_uid, reg_no, name, name_bn, class_name, section, group_name, roll, session_year, father_name, mother_name, dob FROM students WHERE tenant_id = ? AND class_name = ? AND roll = ? AND session_year = ? AND is_deleted = 0').bind(t.id, cls, roll, sessionYear).first<any>()
      : await c.env.DB.prepare('SELECT id, student_uid, reg_no, name, name_bn, class_name, section, group_name, roll, session_year, father_name, mother_name, dob FROM students WHERE tenant_id = ? AND class_name = ? AND roll = ? AND is_deleted = 0').bind(t.id, cls, roll).first<any>();
  }

  if (!student) return c.json({ error: 'No student matched with the given Student ID / Class & Roll and Session.' }, 404);

  const examSql = examName
    ? 'SELECT * FROM exams WHERE tenant_id = ? AND class_name = ? AND session_year = ? AND exam_name = ? AND is_published = 1 ORDER BY rowid DESC LIMIT 1'
    : 'SELECT * FROM exams WHERE tenant_id = ? AND class_name = ? AND session_year = ? AND is_published = 1 ORDER BY rowid DESC LIMIT 1';
  const exam = examName
    ? await c.env.DB.prepare(examSql).bind(t.id, student.class_name, sessionYear || student.session_year, examName).first<any>()
    : await c.env.DB.prepare(examSql).bind(t.id, student.class_name, sessionYear || student.session_year).first<any>();

  if (!exam) return c.json({ error: 'No published examination found for this student/session.' }, 404);

  const [recsRes, fourthRow, sigRow] = await Promise.all([
    c.env.DB.prepare('SELECT r.*, st.subject_name, st.subject_code, st.subject_role, st.serial_no, st.merge_code FROM subject_result_records r JOIN exam_mark_structures st ON r.structure_id = st.id WHERE r.tenant_id = ? AND r.exam_id = ? AND r.student_id = ? ORDER BY COALESCE(st.serial_no, 1) ASC, st.subject_name ASC').bind(t.id, exam.id, student.id).all<any>(),
    c.env.DB.prepare('SELECT subject_name FROM student_fourth_subjects WHERE tenant_id = ? AND student_id = ? AND session_year = ?').bind(t.id, student.id, exam.session_year).first<any>().catch(() => null),
    c.env.DB.prepare("SELECT signer_name, sig_data FROM brand_signatures WHERE tenant_id = ? AND role_key = 'principal' LIMIT 1").bind(t.id).first<any>().catch(() => null)
  ]);

  if (!recsRes.results.length) return c.json({ error: 'No marks recorded for this examination yet.' }, 404);

  const rules = parseRules(t.grading_rules_json);
  const studentFourthName = String(fourthRow?.subject_name || '').trim().toLowerCase();
  const subjects: any[] = [];
  let totalMarks = 0, compGpaSum = 0, compCount = 0, failCount = 0, fourthBonus = 0;

  for (const r of recsRes.results) {
    const isFourth = studentFourthName
      ? String(r.subject_name || '').trim().toLowerCase() === studentFourthName
      : r.subject_role === 'fourth';
    const tot = Number(r.total_obtained || 0);
    const gpa = Number(r.gpa || 0);
    const comps = parseJson(r.components_json, {} as Record<string, any>);
    totalMarks += tot;
    if (isFourth) {
      if (gpa > 2.0) fourthBonus += (gpa - 2.0);
    } else {
      compCount++;
      compGpaSum += gpa;
      if (r.result_status === 'Fail' || r.result_status === 'Absent' || r.grade === 'F') failCount++;
    }
    subjects.push({
      code: r.subject_code || '',
      subject: r.subject_name,
      isFourth,
      obtained: tot,
      full: Number(r.total_full || 100),
      grade: r.grade,
      gpa,
      status: r.result_status,
      components: comps
    });
  }

  const finalGpa = failCount === 0 && compCount > 0 ? Math.min(5.0, Math.round(((compGpaSum + fourthBonus) / compCount) * 100) / 100) : 0;
  const letterGrade = failCount > 0 ? 'F' : gpaToLetter(finalGpa, rules);

  return c.json({
    school: { name: t.name, subdomain: t.subdomain, eiin: t.eiin, address: t.address, phone: t.phone, principalName: t.principal_name, logoUrl: '/api/branding/logo/' + t.subdomain, principalSig: sigRow?.sig_data || '' },
    student,
    exam: { examName: exam.exam_name, sessionYear: exam.session_year, className: exam.class_name },
    subjects,
    summary: { totalMarks, finalGpa, letterGrade, status: failCount > 0 ? 'Fail' : 'Pass', compCount, fourthBonus: Math.round(fourthBonus * 100) / 100 }
  });
});

app.route('/', pwaIconsApp);
app.route('/', publicSiteApp);
app.all('/api/*', (c) => c.json({ error: 'Route not found: ' + c.req.path }, 404));

const BACKUP_TABLES = [
  'branches', 'academic_sessions', 'student_enrollments', 'admissions', 'attendance', 'diaries', 'inventory_items',
  'subjects', 'exam_marks', 'examination_rule_profiles', 'subject_grade_profiles', 'fourth_subject_rules',
  'exam_papers', 'mark_components', 'component_pass_rules', 'paper_combination_rules', 'component_mark_entries',
  'subject_result_records', 'combined_subject_results', 'mark_modification_history', 'exam_report_permissions',
  'grand_final_configs', 'grand_final_results', 'master_subjects', 'exam_short_codes', 'student_fourth_subjects',
  'question_bank', 'question_papers', 'online_exams', 'online_exam_attempts',
  'lms_courses', 'lms_materials', 'lms_assignments', 'lms_submissions',
  'library_books', 'library_issues', 'transport_routes', 'transport_allocations',
  'hostel_buildings', 'hostel_rooms', 'hostel_allocations',
  'master_classes', 'master_sections', 'master_shifts', 'master_groups', 'master_categories',
  'master_designations', 'master_departments', 'master_periods', 'class_teachers',
  'academic_calendar', 'report_signatures', 'fee_structures', 'role_permissions', 'portal_links',
  'custom_modules', 'custom_records', 'custom_web_blocks', 'tickets', 'admit_card_settings',
  'print_batches', 'sms_logs', 'communications'
];

async function buildTenantSnapshot(db: D1Database, tid: string) {
  const safeSelect = (sql: string) => db.prepare(sql).bind(tid).all().then(r => r.results || []).catch(() => []);
  const [students, fees, ledger, marks, staff, routines, notices, exams, structures, certificates, users] = await Promise.all([
    safeSelect('SELECT * FROM students WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM fee_invoices WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM ledger_entries WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM subject_mark_entries WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM staff WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM routines WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM notices WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM exams WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM exam_mark_structures WHERE tenant_id = ?'),
    safeSelect('SELECT * FROM certificates WHERE tenant_id = ?'),
    safeSelect('SELECT id, tenant_id, branch_id, name, email, role, is_active, last_login_at, created_at FROM users WHERE tenant_id = ?')
  ]);
  const snapshot: Record<string, any> = {
    snapshotAt: new Date().toISOString(),
    students, fees, ledger, marks, staff, routines, notices, exams, structures, certificates, users
  };
  for (let i = 0; i < BACKUP_TABLES.length; i += 10) {
    const chunk = BACKUP_TABLES.slice(i, i + 10);
    const rows = await Promise.all(chunk.map(tbl => safeSelect(`SELECT * FROM ${tbl} WHERE tenant_id = ?`)));
    chunk.forEach((tbl, idx) => { snapshot[tbl] = rows[idx]; });
  }
  return snapshot;
}
function countSnapshotRecords(snap: Record<string, any>) {
  return Object.values(snap).reduce((sum: number, v) => sum + (Array.isArray(v) ? v.length : 0), 0);
}
async function runNightlyMasterBackup(env: Bindings) {
  const { results: tenants } = await env.DB.prepare('SELECT id FROM tenants').all<any>();
  for (const t of tenants) {
    try {
      const snap = await buildTenantSnapshot(env.DB, t.id);
      await env.DB.prepare('INSERT INTO master_backups (id, tenant_id, snapshot_json, record_count) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), t.id, JSON.stringify(snap), countSnapshotRecords(snap)).run();
      await env.DB.prepare('DELETE FROM master_backups WHERE tenant_id = ? AND id NOT IN (SELECT id FROM master_backups WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 30)')
        .bind(t.id, t.id).run().catch(() => {});
    } catch {}
  }
}

export default { fetch: app.fetch, async scheduled(e: ScheduledEvent, env: Bindings, ctx: ExecutionContext) { ctx.waitUntil(runNightlyMasterBackup(env)); } };
