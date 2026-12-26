import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  Bindings, AuthUser, hashPassword, signJWT, esc, requireAuth,
  logAudit, buildTenantSnapshot, runNightlyMasterBackup, parseJson, DEFAULT_FEATURES, evaluateScore, parseRules
} from './lib/core';
import superRoutes from './routes/super';
import examRoutes from './routes/exams';

const app = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
app.use('/api/*', cors());

// ---------- Auth & Setup ----------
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
  const user = await c.env.DB.prepare(
    'SELECT id, tenant_id, name, email, role, branch_id, permissions_json FROM users WHERE email = ? AND password_hash = ? AND is_active = 1'
  ).bind(cleanEmail, hash).first<any>();

  const ip = c.req.header('cf-connecting-ip') || '';
  const ua = c.req.header('user-agent') || '';
  if (!user) {
    await c.env.DB.prepare("INSERT INTO login_history (id, user_email, ip_address, user_agent, status) VALUES (?, ?, ?, ?, 'FAILED')")
      .bind(crypto.randomUUID(), cleanEmail, ip, ua).run();
    return c.json({ error: 'Invalid email or password' }, 401);
  }

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), user.id),
    c.env.DB.prepare("INSERT INTO login_history (id, tenant_id, user_email, ip_address, user_agent, status) VALUES (?, ?, ?, ?, ?, 'SUCCESS')")
      .bind(crypto.randomUUID(), user.tenant_id, cleanEmail, ip, ua)
  ]);

  let tenant = null;
  if (user.tenant_id) tenant = await c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(user.tenant_id).first();
  const token = await signJWT({ userId: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenant_id, branchId: user.branch_id }, c.env.JWT_SECRET);
  return c.json({ token, user, tenant });
});

// Mount Modular Enterprise Routes
app.route('/api/super', superRoutes);
app.route('/api/exams', examRoutes);

// ---------- School Enterprise Dashboard & Modules ----------
app.get('/api/school/dashboard', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const branchId = c.req.query('branch') || '';
  const sessionFilter = c.req.query('session') || '';
  const today = new Date().toISOString().slice(0, 10);

  const [tenant, branches, sessions, students, apps, attendanceToday, fees, ledger, inventory, marks, exams, subjects, routines, staff, notices, diaries, tickets, users, customModules, customRecords, auditLogs] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM branches WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM academic_sessions WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC').bind(tid).all<any>(),
    c.env.DB.prepare("SELECT * FROM admissions WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100").bind(tid).all(),
    c.env.DB.prepare('SELECT status, COUNT(*) as cnt FROM attendance WHERE tenant_id = ? AND att_date = ? GROUP BY status').bind(tid, today).all<any>(),
    c.env.DB.prepare('SELECT * FROM fee_invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 150').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM ledger_entries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 150').bind(tid).all<any>(),
    c.env.DB.prepare('SELECT * FROM inventory_items WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? ORDER BY class_name, roll ASC LIMIT 200').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? ORDER BY class_name, subject_name').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM diaries WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM tickets WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT id, name, email, role, branch_id, is_active, last_login_at FROM users WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM custom_modules WHERE tenant_id = ? ORDER BY created_at ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM custom_records WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30').bind(tid).all()
  ]);

  let filteredStudents = students.results;
  if (branchId && branchId !== 'all') filteredStudents = filteredStudents.filter((s: any) => (s.branch_id || 'main') === branchId);
  if (sessionFilter && sessionFilter !== 'all') filteredStudents = filteredStudents.filter((s: any) => (s.session_year || '2026') === sessionFilter);

  const presentToday = attendanceToday.results.find((a: any) => a.status === 'Present')?.cnt || 0;
  const absentToday = attendanceToday.results.find((a: any) => a.status === 'Absent')?.cnt || 0;

  return c.json({
    tenant, features: parseJson(tenant?.features_json, DEFAULT_FEATURES),
    branches: branches.results, sessions: sessions.results,
    students: filteredStudents, allStudentsCount: students.results.length,
    admissions: apps.results,
    stats: { presentToday, absentToday },
    fees: fees.results, ledger: ledger.results, inventory: inventory.results,
    marks: marks.results, exams: exams.results, subjects: subjects.results,
    routines: routines.results, staff: staff.results, notices: notices.results,
    diaries: diaries.results, tickets: tickets.results, users: users.results,
    customModules: customModules.results, customRecords: customRecords.results,
    auditLogs: auditLogs.results
  });
});

// Branches & Academic Sessions
app.post('/api/school/branches', requireAuth, async (c) => {
  const { name, code, address, phone } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO branches (id, tenant_id, name, code, address, phone) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), c.get('user').tenantId, name, code.toUpperCase(), address || '', phone || '').run();
  return c.json({ success: true });
});

app.post('/api/school/sessions', requireAuth, async (c) => {
  const { sessionName, startDate, endDate } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, start_date, end_date) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), c.get('user').tenantId, sessionName, startDate || '', endDate || '').run();
  return c.json({ success: true });
});

// Students 360 CRUD, Status, Bulk & Migration
app.post('/api/school/students', requireAuth, async (c) => {
  const user = c.get('user');
  const b = await c.req.json();
  const uid = 'STD-' + Math.floor(10000 + Math.random() * 90000);
  const admNo = b.admissionNo || ('ADM-' + new Date().getFullYear() + '-' + Math.floor(100 + Math.random() * 900));
  await c.env.DB.prepare(
    'INSERT INTO students (id, tenant_id, branch_id, student_uid, admission_no, name, class_name, section, shift, group_name, roll, gender, dob, father_name, mother_name, guardian_name, guardian_phone, emergency_phone, present_address, permanent_address, previous_institution, blood_group, session_year, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    crypto.randomUUID(), user.tenantId, b.branchId || 'main', uid, admNo, b.name, b.className, b.section || 'A',
    b.shift || 'Day', b.groupName || 'General', Number(b.roll), b.gender || 'Male', b.dob || '',
    b.fatherName || '', b.motherName || '', b.guardianName || '', b.guardianPhone, b.emergencyPhone || '',
    b.presentAddress || '', b.permanentAddress || '', b.previousInstitution || '', b.bloodGroup || 'N/A', b.sessionYear || '2026', 'Active'
  ).run();
  await logAudit(c.env.DB, user.tenantId, user.email, 'ADD_STUDENT', `${b.name} (${uid})`);
  return c.json({ success: true, uid, admNo });
});

app.patch('/api/school/students/:id/status', requireAuth, async (c) => {
  const user = c.get('user');
  const { status, className, section } = await c.req.json();
  await c.env.DB.prepare('UPDATE students SET status = COALESCE(?, status), class_name = COALESCE(?, class_name), section = COALESCE(?, section) WHERE id = ? AND tenant_id = ?')
    .bind(status ?? null, className ?? null, section ?? null, c.req.param('id'), user.tenantId).run();
  await logAudit(c.env.DB, user.tenantId, user.email, 'UPDATE_STUDENT_STATUS', `Student ${c.req.param('id')} -> ${status || className}`);
  return c.json({ success: true });
});

app.post('/api/school/students/bulk', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { rows } = await c.req.json();
  const stmts = (rows || []).slice(0, 200).map((r: any) =>
    c.env.DB.prepare(
      'INSERT INTO students (id, tenant_id, student_uid, name, class_name, section, group_name, roll, guardian_phone, blood_group, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), tid, 'STD-' + Math.floor(10000 + Math.random() * 90000), r.name, r.className, r.section || 'A', r.groupName || 'General', Number(r.roll || 1), r.guardianPhone || '01700000000', r.bloodGroup || 'N/A', r.gender || 'Male')
  );
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, imported: stmts.length });
});

app.post('/api/school/students/migrate', requireAuth, async (c) => {
  const user = c.get('user');
  const { fromClass, toClass, newSession } = await c.req.json();
  await c.env.DB.prepare("UPDATE students SET class_name = ?, session_year = ? WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active'")
    .bind(toClass, newSession || '2027', user.tenantId, fromClass).run();
  await logAudit(c.env.DB, user.tenantId, user.email, 'PROMOTE_CLASS', `${fromClass} -> ${toClass} (${newSession})`);
  return c.json({ success: true });
});

app.delete('/api/school/students/:id', requireAuth, async (c) => {
  const user = c.get('user');
  await c.env.DB.prepare('UPDATE students SET is_deleted = 1, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?')
    .bind(new Date().toISOString(), user.email, c.req.param('id'), user.tenantId).run();
  await logAudit(c.env.DB, user.tenantId, user.email, 'SOFT_DELETE_STUDENT', `Soft deleted ${c.req.param('id')}`);
  return c.json({ success: true });
});

app.post('/api/school/admissions/:id/approve', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const appRow = await c.env.DB.prepare('SELECT * FROM admissions WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), tid).first<any>();
  if (!appRow) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO students (id, tenant_id, student_uid, name, class_name, roll, guardian_phone, previous_institution) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tid, 'STD-' + Math.floor(10000 + Math.random() * 90000), appRow.applicant_name, appRow.target_class, Math.floor(1 + Math.random() * 90), appRow.guardian_phone, appRow.previous_school || ''),
    c.env.DB.prepare("UPDATE admissions SET status = 'approved' WHERE id = ?").bind(appRow.id)
  ]);
  return c.json({ success: true });
});

app.post('/api/school/admissions/:id/reject', requireAuth, async (c) => {
  await c.env.DB.prepare("UPDATE admissions SET status = 'rejected' WHERE id = ? AND tenant_id = ?").bind(c.req.param('id'), c.get('user').tenantId).run();
  return c.json({ success: true });
});

// Attendance, Diary, Accounts, HR, CMS, Custom Records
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
  const tenant = await c.env.DB.prepare('SELECT grading_rules_json FROM tenants WHERE id = ?').bind(tid).first<any>();
  const { grade, gpa } = evaluateScore(Number(obtainedMarks), Number(fullMarks || 100), 33, parseRules(tenant?.grading_rules_json));
  await c.env.DB.prepare('INSERT INTO exam_marks (id, tenant_id, exam_name, class_name, roll, student_name, subject, obtained_marks, full_marks, grade, gpa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, examName, className, Number(roll), studentName, subject, Number(obtainedMarks), Number(fullMarks || 100), grade, gpa).run();
  return c.json({ success: true, grade, gpa });
});

app.patch('/api/school/settings', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { motto, tagline, email, website, logoSvg, brandColor, principalName, principalMsg, resultPublished, address, phone, gradingRules, optionalSubjectRule } = await c.req.json();
  await c.env.DB.prepare(
    'UPDATE tenants SET motto = COALESCE(?, motto), tagline = COALESCE(?, tagline), email = COALESCE(?, email), website = COALESCE(?, website), logo_svg = COALESCE(?, logo_svg), brand_color = COALESCE(?, brand_color), principal_name = COALESCE(?, principal_name), principal_msg = COALESCE(?, principal_msg), result_published = COALESCE(?, result_published), address = COALESCE(?, address), phone = COALESCE(?, phone), grading_rules_json = COALESCE(?, grading_rules_json), optional_subject_rule = COALESCE(?, optional_subject_rule) WHERE id = ?'
  ).bind(
    motto ?? null, tagline ?? null, email ?? null, website ?? null, logoSvg ?? null, brandColor ?? null,
    principalName ?? null, principalMsg ?? null, resultPublished ?? null, address ?? null, phone ?? null,
    gradingRules ? JSON.stringify(gradingRules) : null, optionalSubjectRule ?? null, tid
  ).run();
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
  const clash = await c.env.DB.prepare('SELECT id FROM routines WHERE tenant_id = ? AND day_name = ? AND time_slot = ? AND teacher_name = ?')
    .bind(tid, dayName, timeSlot, teacherName).first();
  if (clash) return c.json({ error: `Routine Clash: ${teacherName} already has a class at ${timeSlot} on ${dayName}.` }, 409);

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
  if (!['institution_admin', 'school_admin', 'principal'].includes(user.role)) return c.json({ error: 'Forbidden' }, 403);
  const { name, email, password, role, branchId } = await c.req.json();
  const hash = await hashPassword(password, c.env.JWT_SECRET);
  await c.env.DB.prepare('INSERT INTO users (id, tenant_id, branch_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), user.tenantId, branchId || 'main', name, email.trim().toLowerCase(), hash, role).run();
  return c.json({ success: true });
});

app.post('/api/school/custom-records', requireAuth, async (c) => {
  const tid = c.get('user').tenantId;
  const { moduleId, data } = await c.req.json();
  const mod = await c.env.DB.prepare('SELECT id FROM custom_modules WHERE id = ? AND tenant_id = ?').bind(moduleId, tid).first();
  if (!mod) return c.json({ error: 'Module not available' }, 403);
  await c.env.DB.prepare('INSERT INTO custom_records (id, tenant_id, module_id, data_json) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, moduleId, JSON.stringify(data)).run();
  return c.json({ success: true });
});

app.delete('/api/school/custom-records/:id', requireAuth, async (c) => {
  await c.env.DB.prepare('DELETE FROM custom_records WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), c.get('user').tenantId).run();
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
  const snap = await buildTenantSnapshot(c.env.DB, c.get('user').tenantId!);
  return new Response(JSON.stringify(snap, null, 2), { headers: { 'Content-Type': 'application/json' } });
});

// Public School Website Routes
app.get('/api/public/:sub/info', async (c) => {
  const t = await c.env.DB.prepare('SELECT id, name, subdomain, logo_svg FROM tenants WHERE subdomain = ?').bind(c.req.param('sub')).first();
  return t ? c.json(t) : c.json({ error: 'Not found' }, 404);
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
  const [notices, routines, staff, webBlocks] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? LIMIT 12').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM custom_web_blocks WHERE tenant_id = ? ORDER BY created_at DESC').bind(t.id).all<any>()
  ]);

  return c.html(`<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.name)} | Official Website</title>
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box} body{margin:0;font-family:'Hind Siliguri',sans-serif;background:#F6F8FA;color:#0F172A;line-height:1.6}
  .topbar{background:#0F2942;color:#CBD5E1;font-size:13px;padding:6px 20px;display:flex;justify-content:space-between;flex-wrap:wrap}
  header{background:${esc(t.brand_color || '#0F2942')};color:#fff;padding:34px 20px;text-align:center}
  header h1{margin:0;font-size:28px}
  nav{background:#fff;border-bottom:1px solid #E2E8F0;padding:12px 20px;display:flex;justify-content:center;gap:20px;flex-wrap:wrap;font-weight:600}
  nav a{color:#0F2942;text-decoration:none}
  .wrap{max-width:1120px;margin:24px auto;padding:0 16px;display:grid;grid-template-columns:1.4fr 1fr;gap:20px}
  .card{background:#fff;border:1px solid #E2E8F0;border-radius:6px;padding:20px;margin-bottom:18px}
  h2{margin:0 0 12px;font-size:18px;color:#0F2942;border-bottom:2px solid #E2E8F0;padding-bottom:6px}
  input,select,button{width:100%;padding:9px 11px;margin:6px 0 12px;border:1px solid #CBD5E1;border-radius:5px;font-family:inherit}
  button{background:#0F2942;color:#fff;font-weight:600;border:none;cursor:pointer}
  table{width:100%;border-collapse:collapse;font-size:14px} th,td{padding:8px;border-bottom:1px solid #E2E8F0;text-align:left}
  @media(max-width:820px){.wrap{grid-template-columns:1fr}}
</style>
</head>
<body>
  <div class="topbar"><span>EIIN: ${esc(t.eiin || 'N/A')} | Phone: ${esc(t.phone || 'N/A')}</span><a href="/app.html?school=${esc(sub)}" style="color:#93C5FD;text-decoration:none">Admin / Staff Portal Login →</a></div>
  <header><h1>${esc(t.name)}</h1><p style="margin:6px 0 0;opacity:.9">${esc(t.motto)}</p><small>${esc(t.address || '')}</small></header>
  <nav><a href="#notices">নোটিশ বোর্ড</a><a href="#result">রেজাল্ট যাচাই</a><a href="#routine">ক্লাস রুটিন</a><a href="#admission">অনলাইন ভর্তি</a></nav>
  <div class="wrap">
    <div>
      <div class="card" id="notices"><h2>সর্বশেষ নোটিশ বোর্ড</h2>
        ${notices.results.map(n => `<div style="padding:8px 0;border-bottom:1px solid #F1F5F9"><small style="color:#64748B">[${esc(n.published_date)}]</small> <b>${esc(n.title)}</b></div>`).join('') || '<p>কোনো নোটিশ নেই।</p>'}
      </div>
      ${webBlocks.results.map(wb => `<div class="card"><h2>${esc(wb.title)}</h2><p style="white-space:pre-line">${esc(wb.content)}</p></div>`).join('')}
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

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(runNightlyMasterBackup(env));
  }
};
