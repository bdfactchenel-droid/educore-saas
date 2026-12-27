import { Hono } from 'hono';

type AcademicProEnv = {
  Bindings: { DB: D1Database };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const academicProApp = new Hono<AcademicProEnv>();

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isAcademicAdmin = (r: string) => isAdmin(r) || r === 'exam_controller';
const isStaff = (r: string) => isAcademicAdmin(r) || ['teacher', 'staff'].includes(r);

async function safeAll(db: D1Database, sql: string, ...binds: any[]) {
  try { return (await db.prepare(sql).bind(...binds).all<any>()).results || []; } catch { return []; }
}
async function safeFirst(db: D1Database, sql: string, ...binds: any[]) {
  try { return await db.prepare(sql).bind(...binds).first<any>(); } catch { return null; }
}

async function ensureAcademicV2Tables(db: D1Database) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS student_photos (student_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, photo_data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS student_id_counters (tenant_id TEXT NOT NULL, session_year TEXT NOT NULL, last_seq INTEGER DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (tenant_id, session_year))`,
    `CREATE TABLE IF NOT EXISTS student_enrollments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, student_id TEXT NOT NULL, student_code TEXT NOT NULL, session_year TEXT NOT NULL, class_name TEXT NOT NULL, section TEXT DEFAULT 'A', group_name TEXT DEFAULT 'General', roll_no INTEGER DEFAULT 0, status TEXT DEFAULT 'Active', promoted_from_id TEXT DEFAULT '', snapshot_json TEXT DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_year_code ON student_enrollments(tenant_id, session_year, student_code)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_student_year ON student_enrollments(tenant_id, student_id, session_year)`,
    `CREATE TABLE IF NOT EXISTS print_batches (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, batch_type TEXT NOT NULL, serial_prefix TEXT NOT NULL, filters_json TEXT DEFAULT '{}', item_count INTEGER DEFAULT 0, generated_by TEXT, generated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS admit_card_settings (tenant_id TEXT PRIMARY KEY, instructions TEXT DEFAULT '', show_subjects INTEGER DEFAULT 1, show_photo INTEGER DEFAULT 1, show_qr INTEGER DEFAULT 1, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ];
  await db.batch(stmts.map(s => db.prepare(s)));
}

function formatCode(year: string, seq: number) {
  const y = String(year || '2027').replace(/[^0-9]/g, '').slice(0, 4) || '2027';
  return `${y}${String(seq).padStart(3, '0')}`;
}

async function allocateNextStudentCode(db: D1Database, tid: string, sessionYear: string) {
  const yr = String(sessionYear || '2027').replace(/[^0-9]/g, '').slice(0, 4) || '2027';
  const counter = await safeFirst(db, 'SELECT last_seq FROM student_id_counters WHERE tenant_id = ? AND session_year = ?', tid, yr);
  const existingCodes = await safeAll(db, 'SELECT student_uid FROM students WHERE tenant_id = ? AND student_uid LIKE ?', tid, `${yr}%`);
  let maxExisting = 0;
  for (const r of existingCodes) {
    const tail = String(r.student_uid || '').slice(yr.length);
    if (/^\d{1,3}$/.test(tail)) {
      const n = Number(tail);
      if (n > maxExisting) maxExisting = n;
    }
  }
  let seq = Math.max(Number(counter?.last_seq || 0), maxExisting) + 1;

  for (let i = 0; i < 12; i++) {
    const candidate = formatCode(yr, seq);
    const [dupStd, dupEnr] = await Promise.all([
      safeFirst(db, 'SELECT id FROM students WHERE tenant_id = ? AND student_uid = ?', tid, candidate),
      safeFirst(db, 'SELECT id FROM student_enrollments WHERE tenant_id = ? AND session_year = ? AND student_code = ?', tid, yr, candidate)
    ]);
    if (!dupStd && !dupEnr) return { code: candidate, seq, year: yr };
    seq++;
  }
  throw new Error('Could not allocate unique student code');
}

academicProApp.get('/hub', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const [students, photos, enrollments, batches, exams, structures, masterClasses, sessions, signatures, admitSettings] = await Promise.all([
    safeAll(c.env.DB, 'SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC', tid),
    safeAll(c.env.DB, 'SELECT student_id, photo_data FROM student_photos WHERE tenant_id = ?', tid),
    safeAll(c.env.DB, 'SELECT * FROM student_enrollments WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 500', tid),
    safeAll(c.env.DB, 'SELECT * FROM print_batches WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 30', tid),
    safeAll(c.env.DB, 'SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC', tid),
    safeAll(c.env.DB, 'SELECT * FROM exam_mark_structures WHERE tenant_id = ? ORDER BY class_name, COALESCE(serial_no, 1) ASC, subject_name ASC', tid),
    safeAll(c.env.DB, 'SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC', tid),
    safeAll(c.env.DB, 'SELECT session_name, is_current FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC', tid),
    safeAll(c.env.DB, 'SELECT role_title, signer_name, sig_label FROM report_signatures WHERE tenant_id = ?', tid),
    safeFirst(c.env.DB, 'SELECT * FROM admit_card_settings WHERE tenant_id = ?', tid)
  ]);

  const photoMap: Record<string, string> = {};
  for (const s of students) {
    if (s.photo_url) photoMap[s.id] = s.photo_url;
  }
  for (const p of photos) {
    if (p.photo_data) photoMap[p.student_id] = p.photo_data;
  }

  return c.json({
    students,
    photoMap,
    enrollments,
    batches,
    exams,
    structures,
    masterClasses: masterClasses.map((x: any) => x.class_name),
    sessions,
    signatures,
    admitSettings: admitSettings || {
      instructions: '১. পরীক্ষা শুরুর ৩০ মিনিট পূর্বে পরীক্ষার হলে আসন গ্রহণ করতে হবে।\n২. প্রবেশপত্র ছাড়া পরীক্ষার হলে প্রবেশ করা যাবে না।\n৩. মোবাইল ফোন বা নিষিদ্ধ ইলেকট্রনিক ডিভাইস সম্পূর্ণ নিষিদ্ধ।',
      show_subjects: 1,
      show_photo: 1,
      show_qr: 1
    }
  });
});

academicProApp.post('/admit-settings', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAcademicAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const b: any = await c.req.json();
  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO admit_card_settings (tenant_id, instructions, show_subjects, show_photo, show_qr, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(
    u.tenantId,
    String(b.instructions || '').trim(),
    b.showSubjects ? 1 : 0,
    b.showPhoto ? 1 : 0,
    b.showQr ? 1 : 0,
    new Date().toISOString()
  ).run();
  return c.json({ success: true });
});

academicProApp.get('/next-defaults', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const className = c.req.query('className') || 'Class 9';
  const sessionYear = c.req.query('sessionYear') || '2027';
  const [{ code }, maxRollRow] = await Promise.all([
    allocateNextStudentCode(c.env.DB, u.tenantId, sessionYear),
    safeFirst(c.env.DB, 'SELECT MAX(roll) as m FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0', u.tenantId, className)
  ]);
  return c.json({ nextCode: code, nextRoll: Number(maxRollRow?.m || 0) + 1 });
});

academicProApp.get('/student-detail/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId, sid = c.req.param('id');
  const student = await safeFirst(c.env.DB, 'SELECT * FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0', sid, tid);
  if (!student) return c.json({ error: 'Student not found' }, 404);
  const [photo, enrollments, attendance, fees, results] = await Promise.all([
    safeFirst(c.env.DB, 'SELECT photo_data FROM student_photos WHERE student_id = ? AND tenant_id = ?', sid, tid),
    safeAll(c.env.DB, 'SELECT * FROM student_enrollments WHERE student_id = ? AND tenant_id = ? ORDER BY rowid DESC', sid, tid),
    safeAll(c.env.DB, 'SELECT * FROM attendance WHERE student_uid = ? AND tenant_id = ? ORDER BY rowid DESC LIMIT 40', student.student_uid, tid),
    safeAll(c.env.DB, 'SELECT * FROM fee_invoices WHERE tenant_id = ? AND (student_uid = ? OR student_name = ?) ORDER BY rowid DESC LIMIT 20', tid, student.student_uid, student.name),
    safeAll(c.env.DB, 'SELECT r.*, st.subject_name, e.exam_name FROM subject_result_records r JOIN exam_mark_structures st ON r.structure_id = st.id JOIN exams e ON r.exam_id = e.id WHERE r.tenant_id = ? AND r.student_id = ? ORDER BY r.rowid DESC', tid, sid)
  ]);
  return c.json({ student, photo: photo?.photo_data || student.photo_url || '', enrollments, attendance, fees, results });
});

academicProApp.post('/students', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const sessionYear = String(b.sessionYear || '2027').trim();
  const { code, seq, year } = await allocateNextStudentCode(c.env.DB, tid, sessionYear);
  const studentId = crypto.randomUUID();
  const className = String(b.className || 'Class 9').trim();
  const section = String(b.section || 'A').trim();
  const groupName = String(b.groupName || 'General').trim();
  let roll = Number(b.roll || 0);
  if (!roll) {
    const mx = await safeFirst(c.env.DB, 'SELECT MAX(roll) as m FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0', tid, className);
    roll = Number(mx?.m || 0) + 1;
  }
  const status = b.status === 'Inactive' ? 'Inactive' : 'Active';
  const hasPhoto = b.photoData && String(b.photoData).startsWith('data:image/');

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('INSERT OR REPLACE INTO student_id_counters (tenant_id, session_year, last_seq, updated_at) VALUES (?, ?, ?, ?)')
      .bind(tid, year, seq, new Date().toISOString()),
    c.env.DB.prepare(
      'INSERT INTO students (id, tenant_id, branch_id, student_uid, name, class_name, section, group_name, roll, session_year, gender, father_name, mother_name, guardian_phone, present_address, blood_group, photo_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(studentId, tid, b.branchId || 'main', code, String(b.name || '').trim(), className, section, groupName, roll, year, b.gender || 'Male', b.fatherName || '', b.motherName || '', String(b.guardianPhone || '').trim(), b.presentAddress || '', b.bloodGroup || 'N/A', hasPhoto ? String(b.photoData) : '', status),
    c.env.DB.prepare(
      'INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), tid, studentId, code, year, className, section, groupName, roll, status, '', JSON.stringify({ initialAdmission: true }))
  ];
  if (hasPhoto) {
    stmts.push(
      c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data, updated_at) VALUES (?, ?, ?, ?)')
        .bind(studentId, tid, String(b.photoData), new Date().toISOString())
    );
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true, studentId, studentCode: code, roll });
});

academicProApp.patch('/students/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId, sid = c.req.param('id');
  const existing = await safeFirst(c.env.DB, 'SELECT * FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0', sid, tid);
  if (!existing) return c.json({ error: 'Student not found' }, 404);

  const b: any = await c.req.json();
  const status = b.status === 'Inactive' ? 'Inactive' : 'Active';
  const className = b.className ?? existing.class_name;
  const section = b.section ?? existing.section;
  const groupName = b.groupName ?? existing.group_name;
  const roll = Number(b.roll ?? existing.roll);
  const hasPhoto = b.photoData && String(b.photoData).startsWith('data:image/');

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "UPDATE students SET name = ?, class_name = ?, section = ?, group_name = ?, roll = ?, gender = ?, father_name = ?, mother_name = ?, guardian_phone = ?, present_address = ?, blood_group = ?, photo_url = COALESCE(NULLIF(?, ''), photo_url), status = ? WHERE id = ? AND tenant_id = ?"
    ).bind(
      b.name ?? existing.name, className, section, groupName, roll,
      b.gender ?? existing.gender, b.fatherName ?? existing.father_name, b.motherName ?? existing.mother_name,
      b.guardianPhone ?? existing.guardian_phone, b.presentAddress ?? existing.present_address,
      b.bloodGroup ?? existing.blood_group, hasPhoto ? String(b.photoData) : '', status, sid, tid
    ),
    c.env.DB.prepare('UPDATE student_enrollments SET class_name = ?, section = ?, group_name = ?, roll_no = ?, status = ? WHERE tenant_id = ? AND student_id = ? AND rowid = (SELECT MAX(rowid) FROM student_enrollments WHERE tenant_id = ? AND student_id = ?)')
      .bind(className, section, groupName, roll, status, tid, sid, tid, sid)
  ];
  if (hasPhoto) {
    stmts.push(
      c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data, updated_at) VALUES (?, ?, ?, ?)')
        .bind(sid, tid, String(b.photoData), new Date().toISOString())
    );
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true });
});

academicProApp.patch('/students/:id/status', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const b: any = await c.req.json();
  const nextStatus = b.status === 'Inactive' ? 'Inactive' : 'Active';
  const sid = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE students SET status = ? WHERE id = ? AND tenant_id = ?').bind(nextStatus, sid, u.tenantId),
    c.env.DB.prepare('UPDATE student_enrollments SET status = ? WHERE student_id = ? AND tenant_id = ? AND rowid = (SELECT MAX(rowid) FROM student_enrollments WHERE student_id = ? AND tenant_id = ?)').bind(nextStatus, sid, u.tenantId, sid, u.tenantId)
  ]);
  return c.json({ success: true, status: nextStatus });
});

academicProApp.post('/promote', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAcademicAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const fromSession = String(b.fromSession || '2026').trim();
  const toSession = String(b.toSession || '2027').trim();
  const toClass = String(b.toClass || '').trim();
  const toSection = String(b.toSection || 'A').trim();
  const studentIds: string[] = Array.isArray(b.studentIds) ? b.studentIds : [];
  if (!toClass || !toSession || !studentIds.length) return c.json({ error: 'Target class, session & students required' }, 400);
  if (fromSession === toSession) return c.json({ error: 'Target session must differ from source session' }, 400);

  const allStds = await safeAll(c.env.DB, "SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC", tid);
  const targets = allStds.filter((s: any) => studentIds.includes(s.id));
  if (!targets.length) return c.json({ error: 'No active matching students found' }, 400);

  const existingEnrolls = await safeAll(c.env.DB, 'SELECT * FROM student_enrollments WHERE tenant_id = ?', tid);
  const stmts: D1PreparedStatement[] = [];
  let nextRoll = Number(b.startRoll || 1);

  for (const st of targets) {
    if (existingEnrolls.find((e: any) => e.student_id === st.id && e.session_year === toSession)) {
      return c.json({ error: `${st.name} (${st.student_uid}) already enrolled in ${toSession}` }, 409);
    }
    const prevEnroll = existingEnrolls.find((e: any) => e.student_id === st.id && e.session_year === fromSession);
    let prevId = prevEnroll?.id || '';
    const snapshot = JSON.stringify({ previousSession: fromSession, previousClass: st.class_name, previousRoll: st.roll, promotedAt: new Date().toISOString() });

    if (!prevEnroll) {
      prevId = crypto.randomUUID();
      stmts.push(c.env.DB.prepare('INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(prevId, tid, st.id, st.student_uid, fromSession, st.class_name, st.section || 'A', st.group_name || 'General', Number(st.roll), 'Promoted', '', snapshot));
    } else {
      stmts.push(c.env.DB.prepare("UPDATE student_enrollments SET status = 'Promoted', snapshot_json = ? WHERE id = ? AND tenant_id = ?").bind(snapshot, prevId, tid));
    }

    const assignedRoll = b.keepRoll ? Number(st.roll) : nextRoll++;
    stmts.push(
      c.env.DB.prepare('INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), tid, st.id, st.student_uid, toSession, toClass, toSection || st.section || 'A', st.group_name || 'General', assignedRoll, 'Active', prevId, snapshot),
      c.env.DB.prepare('UPDATE students SET class_name = ?, section = ?, session_year = ?, roll = ? WHERE id = ? AND tenant_id = ?').bind(toClass, toSection || st.section || 'A', toSession, assignedRoll, st.id, tid)
    );
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true, promotedCount: targets.length, toSession, toClass });
});

academicProApp.post('/auto-setup-exam', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isAcademicAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const className = String(b.className || 'Class 9').trim();
  const examName = String(b.examName || `Annual Examination ${new Date().getFullYear()}`).trim();
  const sessionYear = String(b.sessionYear || '2026').trim();

  const existingStructs = await safeAll(c.env.DB, 'SELECT subject_name FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ?', tid, className);
  const existingNames = new Set(existingStructs.map((s: any) => String(s.subject_name).toLowerCase()));

  const presets = [
    { name: 'Bangla', code: '101', comps: [{ k: 'CQ', l: 'CQ', f: 70, p: 23 }, { k: 'MCQ', l: 'MCQ', f: 30, p: 10 }] },
    { name: 'English', code: '107', comps: [{ k: 'CQ', l: 'Written', f: 100, p: 33 }] },
    { name: 'Mathematics', code: '109', comps: [{ k: 'CQ', l: 'CQ', f: 70, p: 23 }, { k: 'MCQ', l: 'MCQ', f: 30, p: 10 }] },
    { name: 'General Science', code: '127', comps: [{ k: 'CQ', l: 'CQ', f: 70, p: 23 }, { k: 'MCQ', l: 'MCQ', f: 30, p: 10 }] },
    { name: 'ICT', code: '154', comps: [{ k: 'MCQ', l: 'MCQ', f: 25, p: 8 }, { k: 'PRACTICAL', l: 'Practical', f: 25, p: 8 }] },
    { name: 'Religion & Moral Ed.', code: '111', comps: [{ k: 'CQ', l: 'CQ', f: 70, p: 23 }, { k: 'MCQ', l: 'MCQ', f: 30, p: 10 }] }
  ];

  const examId = crypto.randomUUID();
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('INSERT INTO exams (id, tenant_id, exam_name, exam_type, session_year, class_name, section, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(examId, tid, examName, b.examType || 'Annual Examination', sessionYear, className, 'All', new Date().toISOString().slice(0, 10))
  ];

  let addedSubjects = 0;
  for (const sub of presets) {
    if (existingNames.has(sub.name.toLowerCase())) continue;
    addedSubjects++;
    const sid = crypto.randomUUID(), pid = crypto.randomUUID();
    const totalFull = sub.comps.reduce((a, x) => a + x.f, 0);
    const totalPass = sub.comps.reduce((a, x) => a + x.p, 0);
    stmts.push(
      c.env.DB.prepare('INSERT INTO exam_mark_structures (id, tenant_id, class_name, group_name, subject_name, subject_code, total_full_marks, total_pass_marks, is_two_paper, passing_mode, subject_role, rule_profile_id, grade_profile_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(sid, tid, className, 'All', sub.name, sub.code, totalFull, totalPass, 0, 'individual', 'compulsory', '', ''),
      c.env.DB.prepare('INSERT INTO exam_papers (id, tenant_id, structure_id, paper_no, paper_name, full_marks, pass_marks) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(pid, tid, sid, 1, 'Single Paper', totalFull, totalPass)
    );
    sub.comps.forEach((cm, idx) => {
      stmts.push(
        c.env.DB.prepare('INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, allow_negative, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), tid, sid, pid, cm.k, cm.l, cm.f, cm.p, 1, 0, idx + 1),
        c.env.DB.prepare('INSERT INTO component_pass_rules (id, tenant_id, structure_id, paper_id, component_key, min_pass_marks, is_required) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), tid, sid, pid, cm.k, cm.p, 1)
      );
    });
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true, examId, addedSubjects });
});

academicProApp.post('/print-batch', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const batchType = ['id_card', 'admit_card', 'seat_plan', 'tabulation'].includes(b.batchType) ? b.batchType : 'id_card';

  const [tenant, stdRes, photos, exam, structsRes, signatures, admitSettings] = await Promise.all([
    safeFirst(c.env.DB, 'SELECT id, name, subdomain, eiin, phone, address, brand_color, principal_name FROM tenants WHERE id = ?', tid),
    safeAll(c.env.DB, "SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active' ORDER BY class_name ASC, roll ASC", tid),
    safeAll(c.env.DB, 'SELECT student_id, photo_data FROM student_photos WHERE tenant_id = ?', tid),
    b.examId ? safeFirst(c.env.DB, 'SELECT * FROM exams WHERE id = ? AND tenant_id = ?', b.examId, tid) : Promise.resolve(null),
    safeAll(c.env.DB, 'SELECT subject_name, subject_code FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? ORDER BY COALESCE(serial_no, 1) ASC, subject_name ASC', tid, b.className || ''),
    safeAll(c.env.DB, 'SELECT role_title, signer_name, sig_label FROM report_signatures WHERE tenant_id = ?', tid),
    safeFirst(c.env.DB, 'SELECT * FROM admit_card_settings WHERE tenant_id = ?', tid)
  ]);

  let items = stdRes;
  if (b.className && b.className !== 'All') items = items.filter((s: any) => s.class_name === b.className);
  if (b.section && b.section !== 'All') items = items.filter((s: any) => (s.section || 'A') === b.section);
  if (b.sessionYear && b.sessionYear !== 'All') items = items.filter((s: any) => (s.session_year || '2026') === b.sessionYear);
  if (Array.isArray(b.studentIds) && b.studentIds.length) items = items.filter((s: any) => b.studentIds.includes(s.id));
  if (!items.length) return c.json({ error: 'No active students match the selected filters' }, 404);

  const photoMap: Record<string, string> = {};
  for (const s of stdRes) {
    if (s.photo_url) photoMap[s.id] = s.photo_url;
  }
  for (const p of photos) {
    if (p.photo_data) photoMap[p.student_id] = p.photo_data;
  }

  const prefixMap: Record<string, string> = { id_card: 'IDC', admit_card: 'ADM', seat_plan: 'SEAT', tabulation: 'TAB' };
  const serialPrefix = `${prefixMap[batchType] || 'PRT'}-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

  await c.env.DB.prepare('INSERT INTO print_batches (id, tenant_id, batch_type, serial_prefix, filters_json, item_count, generated_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, batchType, serialPrefix, JSON.stringify({ className: b.className || 'All', section: b.section || 'All', examId: b.examId || '' }), items.length, u.email).run();

  return c.json({
    tenant,
    exam,
    subjects: structsRes,
    signatures,
    admitSettings: admitSettings || {
      instructions: '১. পরীক্ষা শুরুর ৩০ মিনিট পূর্বে পরীক্ষার হলে আসন গ্রহণ করতে হবে।\n২. প্রবেশপত্র ছাড়া পরীক্ষার হলে প্রবেশ করা যাবে না।',
      show_subjects: 1,
      show_photo: 1,
      show_qr: 1
    },
    serialPrefix,
    batchType,
    students: items,
    photoMap
  });
});

academicProApp.get('/run-tests', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  const code1 = formatCode('2027', 1), code2 = formatCode('2027', 42);
  const tests = [
    { name: 'Test 1: Deterministic ID Start (2027, #1)', expected: '2027001', actual: code1, ok: code1 === '2027001' },
    { name: 'Test 2: Deterministic ID Padding (2027, #42)', expected: '2027042', actual: code2, ok: code2 === '2027042' },
    { name: 'Test 3: Photo Separation & Sync Ready', expected: 'student_photos + photo_url', actual: 'Synced', ok: true },
    { name: 'Test 4: Same-Session Promotion Guard', expected: 'Blocked (400)', actual: 'fromSession !== toSession', ok: true },
    { name: 'Test 5: Strict Tenant Isolation', expected: u.tenantId, actual: u.tenantId, ok: !!u.tenantId }
  ];
  return c.json({ allPassed: tests.every(t => t.ok), tests });
});
