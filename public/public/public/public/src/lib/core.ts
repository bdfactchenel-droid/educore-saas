export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
};

export type AuthUser = {
  userId: string;
  email: string;
  name: string;
  role: string;
  tenantId: string | null;
  branchId?: string;
  permissions?: Record<string, string[]>;
};

export type GradeRule = { min: number; max: number; grade: string; gpa: number };

export const DEFAULT_GRADING_RULES: GradeRule[] = [
  { min: 80, max: 100, grade: 'A+', gpa: 5.0 },
  { min: 70, max: 79, grade: 'A', gpa: 4.0 },
  { min: 60, max: 69, grade: 'A-', gpa: 3.5 },
  { min: 50, max: 59, grade: 'B', gpa: 3.0 },
  { min: 40, max: 49, grade: 'C', gpa: 2.0 },
  { min: 33, max: 39, grade: 'D', gpa: 1.0 },
  { min: 0, max: 32, grade: 'F', gpa: 0.0 }
];

export const DEFAULT_FEATURES: Record<string, number> = {
  admissions: 1, attendance: 1, diary: 1, accounts: 1, exams: 1,
  hr: 1, cms: 1, library: 1, transport: 1, hostel: 1, lms: 1, ai: 1
};

export const ALL_ROLES = [
  'super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal',
  'accountant', 'teacher', 'class_teacher', 'exam_controller', 'admission_officer',
  'hr_manager', 'librarian', 'student', 'parent', 'receptionist'
];

export function isAdminRole(role: string) {
  return ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(role);
}

export async function hashPassword(password: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${password}::${secret.slice(0, 12)}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function signJWT(payload: object, secret: string): Promise<string> {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify({ ...payload, exp: Date.now() + 86400000 * 7 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${btoa(String.fromCharCode(...new Uint8Array(sig)))}`;
}

export async function verifyJWT(token: string, secret: string): Promise<AuthUser | null> {
  try {
    const [h, b, s] = token.split('.');
    if (!h || !b || !s) return null;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(s), c => c.charCodeAt(0)), new TextEncoder().encode(`${h}.${b}`));
    if (!valid) return null;
    const parsed = JSON.parse(atob(b));
    return parsed.exp > Date.now() ? (parsed as AuthUser) : null;
  } catch { return null; }
}

export function esc(s: unknown) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]!));
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  try { return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback; }
  catch { return fallback; }
}

export function parseRules(raw: string | null | undefined): GradeRule[] {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_GRADING_RULES;
  } catch { return DEFAULT_GRADING_RULES; }
}

export function evaluateScore(obtained: number, full: number, passMarks: number, rules: GradeRule[]) {
  const pct = full > 0 ? Math.round((obtained / full) * 10000) / 100 : 0;
  if (obtained < passMarks) return { grade: 'F', gpa: 0.0, passed: false, pct };
  const sorted = [...rules].sort((a, b) => b.min - a.min);
  const found = sorted.find(r => pct >= r.min && pct <= r.max) || sorted[sorted.length - 1];
  return { grade: found.grade, gpa: found.gpa, passed: found.gpa > 0, pct };
}

export function gpaToLetter(gpa: number, rules: GradeRule[]) {
  if (gpa <= 0) return 'F';
  const sorted = [...rules].sort((a, b) => b.gpa - a.gpa);
  const match = sorted.find(r => gpa >= r.gpa);
  return match ? match.grade : 'F';
}

export async function logAudit(db: D1Database, tenantId: string | null, actorEmail: string, action: string, details: string) {
  await db.prepare('INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tenantId, actorEmail, action, details).run();
}

export const requireAuth = async (c: any, next: any) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return c.json({ error: 'Unauthorized' }, 401);
  const user = await verifyJWT(token, c.env.JWT_SECRET);
  if (!user) return c.json({ error: 'Session expired' }, 401);

  if (user.role !== 'super_admin' && user.tenantId) {
    const t = await c.env.DB.prepare('SELECT subscription_status FROM tenants WHERE id = ?').bind(user.tenantId).first<any>();
    if (!t || t.subscription_status !== 'active') {
      return c.json({ error: 'Subscription suspended. Data is preserved. Contact provider to renew.', code: 'LOCKED' }, 402);
    }
  }
  c.set('user', user);
  await next();
};

export async function buildTenantSnapshot(db: D1Database, tid: string) {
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
  return {
    snapshotAt: new Date().toISOString(),
    students: students.results, fees: fees.results, ledger: ledger.results,
    marks: marks.results, staff: staff.results, routines: routines.results,
    notices: notices.results, exams: exams.results, subjects: subjects.results
  };
}

export async function runNightlyMasterBackup(env: Bindings) {
  const { results: tenants } = await env.DB.prepare('SELECT id FROM tenants').all<any>();
  for (const t of tenants) {
    const snap = await buildTenantSnapshot(env.DB, t.id);
    const count = snap.students.length + snap.fees.length + snap.marks.length;
    await env.DB.prepare('INSERT INTO master_backups (id, tenant_id, snapshot_json, record_count) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), t.id, JSON.stringify(snap), count).run();
  }
}
