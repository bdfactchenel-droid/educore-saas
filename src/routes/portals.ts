import { Hono } from 'hono';

type PortalEnv = {
  Bindings: { DB: D1Database; JWT_SECRET: string };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const portalsApp = new Hono<PortalEnv>();

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);

async function hashPassword(password: string, secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${password}::${secret.slice(0, 12)}`));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ensurePortalTables(db: D1Database) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS portal_links (user_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role TEXT NOT NULL, student_id TEXT DEFAULT '', student_uid TEXT DEFAULT '', teacher_name TEXT DEFAULT '', class_name TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ).run();
}

async function safeAll(db: D1Database, sql: string, ...binds: any[]) {
  try {
    const r = await db.prepare(sql).bind(...binds).all<any>();
    return r.results || [];
  } catch {
    return [];
  }
}

portalsApp.get('/links', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensurePortalTables(c.env.DB);
  const [users, links] = await Promise.all([
    safeAll(c.env.DB, 'SELECT id, name, email, role FROM users WHERE tenant_id = ? ORDER BY rowid DESC', u.tenantId),
    safeAll(c.env.DB, 'SELECT * FROM portal_links WHERE tenant_id = ?', u.tenantId)
  ]);
  return c.json({ users, links });
});

portalsApp.post('/link', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensurePortalTables(c.env.DB);
  const b: any = await c.req.json();

  if (isAdmin(u.role)) {
    const targetUserId = String(b.userId || '').trim();
    const st = b.studentId
      ? await c.env.DB.prepare('SELECT id, student_uid, class_name FROM students WHERE id = ? AND tenant_id = ?').bind(b.studentId, u.tenantId).first<any>()
      : null;
    await c.env.DB.prepare(
      'INSERT OR REPLACE INTO portal_links (user_id, tenant_id, role, student_id, student_uid, teacher_name, class_name, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(targetUserId, u.tenantId, b.role || 'student', st ? st.id : '', st ? st.student_uid : '', b.teacherName || '', st ? st.class_name : (b.className || ''), new Date().toISOString()).run();
    return c.json({ success: true });
  }

  // Self-verification for Student/Parent using Student ID + Guardian Phone
  const uid = String(b.studentUid || '').trim().toUpperCase();
  const phone = String(b.guardianPhone || '').trim();
  const st = await c.env.DB.prepare(
    'SELECT id, student_uid, class_name FROM students WHERE tenant_id = ? AND UPPER(student_uid) = ? AND guardian_phone = ? AND is_deleted = 0'
  ).bind(u.tenantId, uid, phone).first<any>();
  if (!st) return c.json({ error: 'Student ID or Guardian Phone did not match.' }, 404);

  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO portal_links (user_id, tenant_id, role, student_id, student_uid, teacher_name, class_name, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(u.userId, u.tenantId, u.role, st.id, st.student_uid, '', st.class_name, new Date().toISOString()).run();
  return c.json({ success: true });
});

portalsApp.post('/create-login', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensurePortalTables(c.env.DB);
  const b: any = await c.req.json();
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (!email || password.length < 6) return c.json({ error: 'Valid email & 6+ char password required' }, 400);

  const dup = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (dup) return c.json({ error: 'Email already exists' }, 409);

  const st = b.studentId
    ? await c.env.DB.prepare('SELECT id, student_uid, name, class_name FROM students WHERE id = ? AND tenant_id = ?').bind(b.studentId, u.tenantId).first<any>()
    : null;
  const newUid = crypto.randomUUID();
  const role = ['student', 'parent', 'teacher'].includes(b.role) ? b.role : 'student';
  const displayName = String(b.name || (st ? (role === 'parent' ? `Guardian of ${st.name}` : st.name) : email)).trim();

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newUid, u.tenantId, displayName, email, await hashPassword(password, c.env.JWT_SECRET), role),
    c.env.DB.prepare(
      'INSERT OR REPLACE INTO portal_links (user_id, tenant_id, role, student_id, student_uid, teacher_name, class_name, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(newUid, u.tenantId, role, st ? st.id : '', st ? st.student_uid : '', role === 'teacher' ? displayName : '', st ? st.class_name : (b.className || ''), new Date().toISOString())
  ]);
  return c.json({ success: true, userId: newUid });
});

portalsApp.get('/me', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensurePortalTables(c.env.DB);
  const tid = u.tenantId;
  const previewStudentId = isAdmin(u.role) ? (c.req.query('studentId') || '') : '';
  const link = await c.env.DB.prepare('SELECT * FROM portal_links WHERE user_id = ? AND tenant_id = ?').bind(u.userId, tid).first<any>();

  const targetStudentId = previewStudentId || link?.student_id || '';
  const student = targetStudentId
    ? await c.env.DB.prepare('SELECT * FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0').bind(targetStudentId, tid).first<any>()
    : null;

  const notices = await safeAll(c.env.DB, 'SELECT * FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 12', tid);

  if ((u.role === 'student' || u.role === 'parent') || previewStudentId) {
    if (!student) return c.json({ linked: false, role: u.role, notices });
    const cls = student.class_name;
    const [attendance, diaries, routines, fees, exams, results, onlineExams, attempts, courses, materials, assignments, submissions, libraryIssues, transport, hostel, certificates] = await Promise.all([
      safeAll(c.env.DB, 'SELECT * FROM attendance WHERE tenant_id = ? AND student_uid = ? ORDER BY rowid DESC LIMIT 60', tid, student.student_uid),
      safeAll(c.env.DB, 'SELECT * FROM diaries WHERE tenant_id = ? AND class_name = ? ORDER BY rowid DESC LIMIT 20', tid, cls),
      safeAll(c.env.DB, 'SELECT * FROM routines WHERE tenant_id = ? AND class_name = ?', tid, cls),
      safeAll(c.env.DB, 'SELECT * FROM fee_invoices WHERE tenant_id = ? AND (student_uid = ? OR student_name = ?) ORDER BY rowid DESC LIMIT 30', tid, student.student_uid, student.name),
      safeAll(c.env.DB, 'SELECT * FROM exams WHERE tenant_id = ? AND class_name = ? AND is_published = 1 ORDER BY rowid DESC', tid, cls),
      safeAll(c.env.DB, 'SELECT r.*, st.subject_name, e.exam_name, e.is_published FROM subject_result_records r JOIN exam_mark_structures st ON r.structure_id = st.id JOIN exams e ON r.exam_id = e.id WHERE r.tenant_id = ? AND r.student_id = ? AND e.is_published = 1 ORDER BY r.rowid DESC', tid, student.id),
      safeAll(c.env.DB, 'SELECT * FROM online_exams WHERE tenant_id = ? AND class_name = ? AND is_active = 1 ORDER BY rowid DESC', tid, cls),
      safeAll(c.env.DB, 'SELECT * FROM online_exam_attempts WHERE tenant_id = ? AND (student_id = ? OR student_id = ?) ORDER BY rowid DESC LIMIT 30', tid, student.id, u.userId),
      safeAll(c.env.DB, 'SELECT * FROM lms_courses WHERE tenant_id = ? AND class_name = ? ORDER BY rowid DESC', tid, cls),
      safeAll(c.env.DB, 'SELECT * FROM lms_materials WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 60', tid),
      safeAll(c.env.DB, 'SELECT * FROM lms_assignments WHERE tenant_id = ? AND class_name = ? ORDER BY rowid DESC', tid, cls),
      safeAll(c.env.DB, 'SELECT * FROM lms_submissions WHERE tenant_id = ? AND student_id = ? ORDER BY rowid DESC', tid, u.userId),
      safeAll(c.env.DB, 'SELECT * FROM library_issues WHERE tenant_id = ? AND student_uid = ? ORDER BY rowid DESC LIMIT 20', tid, student.student_uid),
      safeAll(c.env.DB, 'SELECT * FROM transport_allocations WHERE tenant_id = ? AND student_uid = ?', tid, student.student_uid),
      safeAll(c.env.DB, "SELECT * FROM hostel_allocations WHERE tenant_id = ? AND student_uid = ? AND status = 'Active'", tid, student.student_uid),
      safeAll(c.env.DB, 'SELECT * FROM certificates WHERE tenant_id = ? AND student_uid = ? ORDER BY rowid DESC', tid, student.student_uid)
    ]);
    return c.json({
      linked: true, role: u.role, student, notices, attendance, diaries, routines, fees, exams, results,
      onlineExams, attempts, courses, materials, assignments, submissions, libraryIssues,
      transport: transport[0] || null, hostel: hostel[0] || null, certificates
    });
  }

  // Teacher / Staff view
  const tName = link?.teacher_name || u.name;
  const [routines, diaries, exams, courses, assignments] = await Promise.all([
    safeAll(c.env.DB, 'SELECT * FROM routines WHERE tenant_id = ?', tid),
    safeAll(c.env.DB, 'SELECT * FROM diaries WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 20', tid),
    safeAll(c.env.DB, 'SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC', tid),
    safeAll(c.env.DB, 'SELECT * FROM lms_courses WHERE tenant_id = ? ORDER BY rowid DESC', tid),
    safeAll(c.env.DB, 'SELECT * FROM lms_assignments WHERE tenant_id = ? ORDER BY rowid DESC', tid)
  ]);
  return c.json({
    linked: true, role: u.role, teacherName: tName, notices, routines,
    myRoutines: routines.filter((r: any) => String(r.teacher_name || '').toLowerCase().includes(tName.toLowerCase())),
    diaries, exams, courses, assignments
  });
});

// ---------- STUDENT SELF PORTAL (mobile + student UID login) ----------
async function ensureProfileColumn(db: D1Database) {
  await db.prepare('ALTER TABLE students ADD COLUMN profile_locked INTEGER DEFAULT 0').run().catch(() => {});
}

// Student sees ONLY: own profile (one-time update), own published results, tenant-wide notices.
portalsApp.get('/student/dashboard', async (c) => {
  const u = c.get('user');
  if (u.role !== 'student') return c.json({ error: 'Student access only' }, 403);
  const tid = u.tenantId, sid = u.userId;
  await ensureProfileColumn(c.env.DB);
  const student = await c.env.DB.prepare('SELECT id, student_uid, name, name_bn, class_name, section, group_name, roll, session_year, gender, father_name, mother_name, guardian_phone, present_address, blood_group, photo_url, profile_locked FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0').bind(sid, tid).first<any>();
  if (!student) return c.json({ error: 'Student not found' }, 404);
  const [notices, exams, results] = await Promise.all([
    safeAll(c.env.DB, 'SELECT id, title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 30', tid),
    safeAll(c.env.DB, 'SELECT id, exam_name, exam_type, session_year, class_name, is_published FROM exams WHERE tenant_id = ? AND is_published = 1 ORDER BY rowid DESC', tid),
    safeAll(c.env.DB, 'SELECT r.*, st.subject_name, e.exam_name FROM subject_result_records r JOIN exam_mark_structures st ON r.structure_id = st.id JOIN exams e ON r.exam_id = e.id WHERE r.tenant_id = ? AND r.student_id = ? AND e.is_published = 1 ORDER BY r.rowid DESC', tid, sid)
  ]);
  return c.json({ student, notices, exams, results });
});

// One-time profile update. Mobile number and Student ID are NEVER editable.
portalsApp.post('/student/profile', async (c) => {
  const u = c.get('user');
  if (u.role !== 'student') return c.json({ error: 'Student access only' }, 403);
  const tid = u.tenantId, sid = u.userId;
  await ensureProfileColumn(c.env.DB);
  const cur = await c.env.DB.prepare('SELECT profile_locked FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0').bind(sid, tid).first<any>();
  if (!cur) return c.json({ error: 'Student not found' }, 404);
  if (Number(cur.profile_locked) === 1) return c.json({ error: 'Profile is locked. Contact Principal to unlock.' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare('UPDATE students SET father_name = ?, mother_name = ?, present_address = ?, blood_group = ?, profile_locked = 1 WHERE id = ? AND tenant_id = ?').bind(
    String(b.father_name || '').trim(),
    String(b.mother_name || '').trim(),
    String(b.present_address || '').trim(),
    String(b.blood_group || '').trim(),
    sid, tid
  ).run();
  return c.json({ ok: true, profile_locked: 1 });
});

portalsApp.post('/student/:id/unlock-profile', async (c) => {
  const u = c.get('user');
  if (!['institution_admin', 'principal', 'super_admin'].includes(u.role)) return c.json({ error: 'Principal/Admin only' }, 403);
  await ensureProfileColumn(c.env.DB);
  await c.env.DB.prepare('UPDATE students SET profile_locked = 0 WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).run();
  return c.json({ ok: true, profile_locked: 0 });
});
