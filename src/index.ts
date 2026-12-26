import { Hono } from 'hono';
import { cors } from 'hono/cors';

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
};

type AuthUser = {
  userId: string;
  email: string;
  name: string;
  role: 'super_admin' | 'school_admin' | 'accountant' | 'teacher';
  tenantId: string | null;
};

const app = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
app.use('/api/*', cors());

async function hashPassword(password: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${password}::${secret.slice(0, 12)}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function signJWT(payload: object, secret: string): Promise<string> {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify({ ...payload, exp: Date.now() + 86400000 * 7 }));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${btoa(String.fromCharCode(...new Uint8Array(sig)))}`;
}

async function verifyJWT(token: string, secret: string): Promise<AuthUser | null> {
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

function calcBDGrade(obtained: number, full = 100) {
  const pct = (obtained / full) * 100;
  if (pct >= 80) return { grade: 'A+', gpa: 5.0 };
  if (pct >= 70) return { grade: 'A', gpa: 4.0 };
  if (pct >= 60) return { grade: 'A-', gpa: 3.5 };
  if (pct >= 50) return { grade: 'B', gpa: 3.0 };
  if (pct >= 40) return { grade: 'C', gpa: 2.0 };
  if (pct >= 33) return { grade: 'D', gpa: 1.0 };
  return { grade: 'F', gpa: 0.0 };
}

function esc(s: unknown) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]!));
}

const requireAuth = async (c: any, next: any) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return c.json({ error: 'Unauthorized' }, 401);
  const user = await verifyJWT(token, c.env.JWT_SECRET);
  if (!user) return c.json({ error: 'Session expired' }, 401);

  if (user.role !== 'super_admin' && user.tenantId) {
    const t = await c.env.DB.prepare('SELECT subscription_status FROM tenants WHERE id = ?').bind(user.tenantId).first<any>();
    if (!t || t.subscription_status !== 'active') {
      return c.json({ error: 'Subscription suspended. Your data is safe. Contact provider to renew.', code: 'LOCKED' }, 402);
    }
  }
  c.set('user', user);
  await next();
};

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
    .bind(crypto.randomUUID(), name, email.toLowerCase(), hash).run();
  return c.json({ success: true });
});

app.post('/api/auth/login', async (c) => {
  const { email, password } = await c.req.json();
  const hash = await hashPassword(password, c.env.JWT_SECRET);
  const user = await c.env.DB.prepare(
    'SELECT id, tenant_id, name, email, role FROM users WHERE email = ? AND password_hash = ? AND is_active = 1'
  ).bind(email.toLowerCase(), hash).first<any>();
  if (!user) return c.json({ error: 'Invalid email or password' }, 401);

  let tenant = null;
  if (user.tenant_id) {
    tenant = await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(user.tenant_id).first();
  }
  const token = await signJWT({ userId: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenant_id }, c.env.JWT_SECRET);
  return c.json({ token, user, tenant });
});

app.get('/api/super/overview', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const [tenants, deleted, backups, tickets] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT s.*, t.name as tenant_name FROM students s LEFT JOIN tenants t ON s.tenant_id = t.id WHERE s.is_deleted = 1 ORDER BY s.deleted_at DESC').all(),
    c.env.DB.prepare('SELECT b.id, b.tenant_id, b.record_count, b.created_at, t.name as tenant_name FROM master_backups b LEFT JOIN tenants t ON b.tenant_id = t.id ORDER BY b.created_at DESC LIMIT 30').all(),
    c.env.DB.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all()
  ]);
  return c.json({ tenants: tenants.results, deletedStudents: deleted.results, backups: backups.results, tickets: tickets.results });
});

app.post('/api/super/tenants', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { name, subdomain, eiin, phone, address, planName, monthlyFee, adminName, adminEmail, adminPassword } = await c.req.json();
  const cleanSub = subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const tenantId = crypto.randomUUID();
  const hash = await hashPassword(adminPassword, c.env.JWT_SECRET);
  const expires = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO tenants (id, name, subdomain, eiin, phone, address, plan_name, monthly_fee, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(tenantId, name, cleanSub, eiin || '', phone || '', address || '', planName || 'Pro Monthly', Number(monthlyFee || 2500), expires),
    c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, 'school_admin')")
      .bind(crypto.randomUUID(), tenantId, adminName, adminEmail.toLowerCase(), hash),
    c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tenantId, `${name} — Online Portal & Admission Open`, new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true, tenantId, subdomain: cleanSub });
});

app.patch('/api/super/tenants/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { status, smsAdd, extendDays } = await c.req.json();
  if (status) {
    await c.env.DB.prepare('UPDATE tenants SET subscription_status = ? WHERE id = ?').bind(status, c.req.param('id')).run();
  }
  if (smsAdd) {
    await c.env.DB.prepare('UPDATE tenants SET sms_balance = sms_balance + ? WHERE id = ?').bind(Number(smsAdd), c.req.param('id')).run();
  }
  if (extendDays) {
    const newExp = new Date(Date.now() + Number(extendDays) * 86400000).toISOString().slice(0, 10);
    await c.env.DB.prepare("UPDATE tenants SET expires_at = ?, subscription_status = 'active' WHERE id = ?").bind(newExp, c.req.param('id')).run();
  }
  return c.json({ success: true });
});

app.post('/api/super/vault/restore-student/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('UPDATE students SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

app.post('/api/super/vault/snapshot-now', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await runNightlyMasterBackup(c.env);
  return c.json({ success: true });
});

app.get('/api/super/vault/download-snapshot/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const row = await c.env.DB.prepare('SELECT snapshot_json FROM master_backups WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return new Response(row.snapshot_json, { headers: { 'Content-Type': 'application/json' } });
});

app.patch('/api/super/tickets/:id', requireAuth, async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { reply } = await c.req.json();
  await c.env.DB.prepare("UPDATE tickets SET reply = ?, status = 'Resolved' WHERE id = ?").bind(reply, c.req.param('id')).run();
  return c.json({ success: true });
});

app.get('/api/school/dashboard', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const [tenant, students, apps, fees, ledger, inventory, marks, routines, staff, notices, diaries, tickets, users] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare('SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC').bind(tid).all(),
    c.env.DB.prepare("SELECT * FROM admissions WHERE tenant_id = ? AND status = 'pending' ORDER BY created_at DESC").bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM inventory_items WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? ORDER BY class_name, roll ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM diaries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM tickets WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT id, name, email, role, is_active FROM users WHERE tenant_id = ?').bind(tid).all(),
  ]);
  return c.json({
    tenant, students: students.results, admissions: apps.results, fees: fees.results,
    ledger: ledger.results, inventory: inventory.results, marks: marks.results,
    routines: routines.results, staff: staff.results, notices: notices.results,
    diaries: diaries.results, tickets: tickets.results, users: users.results
  });
});

app.post('/api/school/students', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const b = await c.req.json();
  const uid = 'STD-' + Math.floor(10000 + Math.random() * 90000);
  await c.env.DB.prepare(
    'INSERT INTO students (id, tenant_id, student_uid, name, class_name, section, shift, group_name, roll, guardian_phone, blood_group, session_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), tid, uid, b.name, b.className, b.section || 'A', b.shift || 'Day', b.groupName || 'General', Number(b.roll), b.guardianPhone, b.bloodGroup || 'N/A', b.sessionYear || '2026').run();
  return c.json({ success: true, uid });
});

app.post('/api/school/students/bulk', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { rows } = await c.req.json();
  const stmts = (rows || []).slice(0, 200).map((r: any) =>
    c.env.DB.prepare(
      'INSERT INTO students (id, tenant_id, student_uid, name, class_name, section, group_name, roll, guardian_phone, blood_group) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), tid, 'STD-' + Math.floor(10000 + Math.random() * 90000), r.name, r.className, r.section || 'A', r.groupName || 'General', Number(r.roll || 1), r.guardianPhone || '01700000000', r.bloodGroup || 'N/A')
  );
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, imported: stmts.length });
});

app.post('/api/school/students/migrate', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { fromClass, toClass, newSession } = await c.req.json();
  await c.env.DB.prepare('UPDATE students SET class_name = ?, session_year = ? WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0')
    .bind(toClass, newSession || '2027', tid, fromClass).run();
  return c.json({ success: true });
});

app.delete('/api/school/students/:id', requireAuth, async (c) => {
  const user = c.get('user');
  await c.env.DB.prepare('UPDATE students SET is_deleted = 1, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?')
    .bind(new Date().toISOString(), user.email, c.req.param('id'), user.tenantId).run();
  return c.json({ success: true });
});

app.post('/api/school/admissions/:id/approve', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const appRow = await c.env.DB.prepare('SELECT * FROM admissions WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!appRow) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO students (id, tenant_id, student_uid, name, class_name, roll, guardian_phone) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tid, 'STD-' + Math.floor(10000 + Math.random() * 90000), appRow.applicant_name, appRow.target_class, Math.floor(1 + Math.random() * 90), appRow.guardian_phone),
    c.env.DB.prepare("UPDATE admissions SET status = 'approved' WHERE id = ?").bind(appRow.id)
  ]);
  return c.json({ success: true });
});

app.post('/api/school/attendance', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { records } = await c.req.json();
  const stmts = records.map((r: any) =>
    c.env.DB.prepare('INSERT INTO attendance (id, tenant_id, student_uid, student_name, class_name, att_date, status, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tid, r.studentUid, r.studentName, r.className, r.date, r.status, r.source || 'Manual')
  );
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true });
});

app.post('/api/school/diaries', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { className, subject, homework, diaryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO diaries (id, tenant_id, class_name, subject, homework, diary_date) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, className, subject, homework, diaryDate).run();
  return c.json({ success: true });
});

app.post('/api/school/fees', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { studentUid, studentName, className, feeMonth, amount, paymentMethod } = await c.req.json();
  const receiptNo = 'INV-' + Math.floor(100000 + Math.random() * 900000);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO fee_invoices (id, tenant_id, receipt_no, student_uid, student_name, class_name, fee_month, amount, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tid, receiptNo, studentUid || 'CASH', studentName, className || '', feeMonth, Number(amount), paymentMethod),
    c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Income', 'Student Fee', ?, ?, ?)")
      .bind(crypto.randomUUID(), tid, `${studentName} (${feeMonth}) - ${receiptNo}`, Number(amount), new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true, receiptNo });
});

app.post('/api/school/ledger', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { entryType, category, description, amount, entryDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, entryType, category, description, Number(amount), entryDate).run();
  return c.json({ success: true });
});

app.post('/api/school/inventory', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { itemName, category, quantity, unitPrice } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO inventory_items (id, tenant_id, item_name, category, quantity, unit_price) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, itemName, category, Number(quantity), Number(unitPrice)).run();
  return c.json({ success: true });
});

app.post('/api/school/marks', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { examName, className, roll, studentName, subject, obtainedMarks, fullMarks } = await c.req.json();
  const { grade, gpa } = calcBDGrade(Number(obtainedMarks), Number(fullMarks || 100));
  await c.env.DB.prepare('INSERT INTO exam_marks (id, tenant_id, exam_name, class_name, roll, student_name, subject, obtained_marks, full_marks, grade, gpa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, examName, className, Number(roll), studentName, subject, Number(obtainedMarks), Number(fullMarks || 100), grade, gpa).run();
  return c.json({ success: true, grade, gpa });
});

app.patch('/api/school/settings', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { motto, principalName, principalMsg, resultPublished, address, phone } = await c.req.json();
  await c.env.DB.prepare('UPDATE tenants SET motto = COALESCE(?, motto), principal_name = COALESCE(?, principal_name), principal_msg = COALESCE(?, principal_msg), result_published = COALESCE(?, result_published), address = COALESCE(?, address), phone = COALESCE(?, phone) WHERE id = ?')
    .bind(motto ?? null, principalName ?? null, principalMsg ?? null, resultPublished ?? null, address ?? null, phone ?? null, tid).run();
  return c.json({ success: true });
});

app.post('/api/school/notices', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { title } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, title, new Date().toISOString().slice(0, 10)).run();
  return c.json({ success: true });
});

app.post('/api/school/routines', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { className, dayName, timeSlot, subject, teacherName } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO routines (id, tenant_id, class_name, day_name, time_slot, subject, teacher_name) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, className, dayName, timeSlot, subject, teacherName).run();
  return c.json({ success: true });
});

app.post('/api/school/staff', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { name, designation, phone, basicSalary } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO staff (id, tenant_id, name, designation, phone, basic_salary) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, name, designation, phone, Number(basicSalary)).run();
  return c.json({ success: true });
});

app.post('/api/school/staff/:id/pay', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { month } = await c.req.json();
  const st = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!st) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE staff SET last_paid_month = ? WHERE id = ?').bind(month, st.id),
    c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Expense', 'Staff Payroll', ?, ?, ?)")
      .bind(crypto.randomUUID(), tid, `Salary: ${st.name} (${month})`, st.basic_salary, new Date().toISOString().slice(0, 10))
  ]);
  return c.json({ success: true });
});

app.post('/api/school/users', requireAuth, async (c) => {
  const user = c.get('user');
  if (user.role !== 'school_admin') return c.json({ error: 'Forbidden' }, 403);
  const { name, email, password, role } = await c.req.json();
  const hash = await hashPassword(password, c.env.JWT_SECRET);
  await c.env.DB.prepare('INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), user.tenantId, name, email.toLowerCase(), hash, role).run();
  return c.json({ success: true });
});

app.post('/api/school/tickets', requireAuth, async (c) => {
  const user = c.get('user');
  const { subject, message } = await c.req.json();
  const t = await c.env.DB.prepare('SELECT name FROM tenants WHERE id = ?').bind(user.tenantId).first<any>();
  await c.env.DB.prepare('INSERT INTO tickets (id, tenant_id, tenant_name, subject, message) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), user.tenantId, t?.name || '', subject, message).run();
  return c.json({ success: true });
});

app.get('/api/school/export-backup', requireAuth, async (c) => {
  const tid = c.get('user').tenantId!;
  const snap = await buildTenantSnapshot(c.env.DB, tid);
  return new Response(JSON.stringify(snap, null, 2), { headers: { 'Content-Type': 'application/json' } });
});

app.post('/api/public/:sub/apply', async (c) => {
  const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'School not found' }, 404);
  const { applicantName, targetClass, guardianPhone, previousSchool } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO admissions (id, tenant_id, applicant_name, target_class, guardian_phone, previous_school) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), t.id, applicantName, targetClass, guardianPhone, previousSchool || '').run();
  return c.json({ success: true });
});

app.get('/api/public/:sub/result', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, name, result_published FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first<any>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  if (!t.result_published) return c.json({ error: 'Result publishing is currently locked by school administration.' }, 403);
  const roll = Number(c.req.query('roll'));
  const cls = c.req.query('class');
  const { results } = await c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND roll = ? AND class_name = ?').bind(t.id, roll, cls).all();
  return c.json({ school: t.name, results });
});

async function renderSchoolWebsite(c: any, sub: string) {
  const t = await c.env.DB.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) return c.html('<h2>Institution website not found.</h2>', 404);
  const [notices, routines, staff] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>()
  ]);

  return c.html(`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.name)} | Official Website</title>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box} body{margin:0;font-family:'Hind Siliguri',sans-serif;background:#F8FAFC;color:#0F172A;line-height:1.6}
  .topbar{background:#0F172A;color:#CBD5E1;font-size:13px;padding:6px 20px;display:flex;justify-content:space-between;flex-wrap:wrap}
  header{background:#173B7A;color:#fff;padding:36px 20px;text-align:center}
  header h1{margin:0;font-size:30px}
  nav{background:#fff;border-bottom:1px solid #E2E8F0;padding:12px 20px;display:flex;justify-content:center;gap:20px;flex-wrap:wrap;font-weight:600}
  nav a{color:#173B7A;text-decoration:none}
  .wrap{max-width:1100px;margin:28px auto;padding:0 16px;display:grid;grid-template-columns:1.4fr 1fr;gap:22px}
  .card{background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:20px;margin-bottom:20px}
  h2{margin:0 0 14px;font-size:19px;color:#173B7A;border-bottom:2px solid #E2E8F0;padding-bottom:6px}
  input,select,button{width:100%;padding:9px 11px;margin:6px 0 12px;border:1px solid #CBD5E1;border-radius:6px;font-family:inherit}
  button{background:#173B7A;color:#fff;font-weight:600;border:none;cursor:pointer}
  table{width:100%;border-collapse:collapse;font-size:14px} th,td{padding:8px;border-bottom:1px solid #E2E8F0;text-align:left}
  @media(max-width:820px){.wrap{grid-template-columns:1fr}}
</style>
</head>
<body>
  <div class="topbar"><span>EIIN: ${esc(t.eiin || 'N/A')} | Phone: ${esc(t.phone || 'N/A')}</span><a href="/app.html" style="color:#93C5FD;text-decoration:none">Admin / Staff Login →</a></div>
  <header><h1>${esc(t.name)}</h1><p style="margin:6px 0 0;opacity:.9">${esc(t.motto)}</p><small>${esc(t.address || '')}</small></header>
  <nav><a href="#notices">নোটিশ বোর্ড</a><a href="#result">রেজাল্ট যাচাই</a><a href="#routine">ক্লাস রুটিন</a><a href="#admission">অনলাইন ভর্তি</a></nav>
  <div class="wrap">
    <div>
      <div class="card" id="notices"><h2>সর্বশেষ নোটিশ বোর্ড</h2>
        ${notices.results.map(n => `<div style="padding:8px 0;border-bottom:1px solid #F1F5F9"><small style="color:#64748B">[${esc(n.published_date)}]</small> <b>${esc(n.title)}</b></div>`).join('') || '<p>কোনো নোটিশ নেই।</p>'}
      </div>
      <div class="card" id="result"><h2>অনলাইন রেজাল্ট যাচাই</h2>
        <form onsubmit="checkRes(event)" style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px">
          <select id="rcls"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option></select>
          <input id="rroll" type="number" placeholder="রোল নম্বর" required>
          <button type="submit" style="width:auto;padding:0 18px">দেখুন</button>
        </form>
        <div id="rbox"></div>
      </div>
      <div class="card" id="routine"><h2>ক্লাস রুটিন</h2>
        <table><thead><tr><th>শ্রেণি</th><th>বার</th><th>সময়</th><th>বিষয়</th><th>শিক্ষক</th></tr></thead><tbody>
          ${routines.results.map(r => `<tr><td>${esc(r.class_name)}</td><td>${esc(r.day_name)}</td><td>${esc(r.time_slot)}</td><td>${esc(r.subject)}</td><td>${esc(r.teacher_name)}</td></tr>`).join('') || '<tr><td colspan="5">রুটিন আপলোড করা হয়নি।</td></tr>'}
        </tbody></table>
      </div>
    </div>
    <div>
      <div class="card"><h2>অধ্যক্ষ / প্রধান শিক্ষকের বাণী</h2><p>${esc(t.principal_msg)}</p><b>— ${esc(t.principal_name || 'Principal')}</b></div>
      <div class="card" id="admission"><h2>অনলাইন ভর্তি আবেদন</h2>
        <form onsubmit="applyOnline(event)">
          <input id="aname" placeholder="শিক্ষার্থীর পুরো নাম" required>
          <select id="acls"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 11 (HSC)</option></select>
          <input id="aphone" placeholder="অভিভাবকের মোবাইল নম্বর" required>
          <input id="aprev" placeholder="পূর্ববর্তী প্রতিষ্ঠানের নাম">
          <button type="submit">আবেদন জমা দিন</button>
        </form><div id="amsg"></div>
      </div>
      <div class="card"><h2>শিক্ষকমণ্ডলী</h2>
        ${staff.results.map(s => `<div style="padding:6px 0;border-bottom:1px solid #F1F5F9"><b>${esc(s.name)}</b> — <small>${esc(s.designation)}</small></div>`).join('') || '<p>তালিকা হালনাগাদ হচ্ছে।</p>'}
      </div>
    </div>
  </div>
  <script>
    async function applyOnline(e){e.preventDefault();const r=await fetch('/api/public/${esc(sub)}/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({applicantName:aname.value,targetClass:acls.value,guardianPhone:aphone.value,previousSchool:aprev.value})});amsg.innerHTML=r.ok?'<span style="color:green;font-weight:600">আবেদন সফলভাবে জমা হয়েছে!</span>':'ত্রুটি হয়েছে।';if(r.ok)e.target.reset();}
    async function checkRes(e){e.preventDefault();const r=await fetch('/api/public/${esc(sub)}/result?class='+encodeURIComponent(rcls.value)+'&roll='+rroll.value);const d=await r.json();if(!r.ok){rbox.innerHTML='<p style="color:red">'+d.error+'</p>';return;}rbox.innerHTML=d.results.length?'<div style="background:#F0FDF4;padding:12px;border-radius:6px"><b>'+d.results[0].student_name+'</b><br>'+d.results.map(x=>x.subject+': <b>'+x.obtained_marks+'</b> ('+x.grade+' / GPA '+x.gpa+')').join('<br>')+'</div>':'<p>কোনো রেজাল্ট পাওয়া যায়নি।</p>';}
  </script>
</body></html>`);
}

app.get('/s/:sub', (c) => renderSchoolWebsite(c, c.req.param('sub')));

app.get('/', async (c) => {
  const host = c.req.header('host') || '';
  const sub = host.split('.')[0];
  if (sub && sub !== 'www' && sub !== 'app' && !host.includes('workers.dev') && !host.includes('localhost')) {
    const t = await c.env.DB.prepare('SELECT subdomain FROM tenants WHERE subdomain = ?').bind(sub).first();
    if (t) return renderSchoolWebsite(c, sub);
  }
  return c.redirect('/app.html');
});

async function buildTenantSnapshot(db: D1Database, tid: string) {
  const [students, fees, ledger, marks, staff, routines, notices] = await Promise.all([
    db.prepare('SELECT * FROM students WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM exam_marks WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM staff WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    db.prepare('SELECT * FROM notices WHERE tenant_id = ?').bind(tid).all(),
  ]);
  return {
    snapshotAt: new Date().toISOString(),
    students: students.results, fees: fees.results, ledger: ledger.results,
    marks: marks.results, staff: staff.results, routines: routines.results, notices: notices.results
  };
}

async function runNightlyMasterBackup(env: Bindings) {
  const { results: tenants } = await env.DB.prepare('SELECT id FROM tenants').all<any>();
  for (const t of tenants) {
    const snap = await buildTenantSnapshot(env.DB, t.id);
    const count = snap.students.length + snap.fees.length + snap.marks.length;
    await env.DB.prepare('INSERT INTO master_backups (id, tenant_id, snapshot_json, record_count) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), t.id, JSON.stringify(snap), count).run();
  }
}

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runNightlyMasterBackup(env));
  }
};
