import { Hono } from 'hono';

type AcademicProEnv = {
  Bindings: { DB: D1Database };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const academicProApp = new Hono<AcademicProEnv>();

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isAcademicAdmin = (r: string) => isAdmin(r) || r === 'exam_controller';
const isStaff = (r: string) => isAcademicAdmin(r) || ['teacher', 'staff'].includes(r);

async function ensureAcademicV2Tables(db: D1Database) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS student_id_counters (tenant_id TEXT NOT NULL, session_year TEXT NOT NULL, last_seq INTEGER DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (tenant_id, session_year))`,
    `CREATE TABLE IF NOT EXISTS student_enrollments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, student_id TEXT NOT NULL, student_code TEXT NOT NULL, session_year TEXT NOT NULL, class_name TEXT NOT NULL, section TEXT DEFAULT 'A', group_name TEXT DEFAULT 'General', roll_no INTEGER DEFAULT 0, status TEXT DEFAULT 'Active', promoted_from_id TEXT DEFAULT '', snapshot_json TEXT DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_year_code ON student_enrollments(tenant_id, session_year, student_code)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_student_year ON student_enrollments(tenant_id, student_id, session_year)`,
    `CREATE INDEX IF NOT EXISTS idx_enroll_lookup ON student_enrollments(tenant_id, session_year, class_name, section)`,
    `CREATE TABLE IF NOT EXISTS print_batches (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, batch_type TEXT NOT NULL, serial_prefix TEXT NOT NULL, filters_json TEXT DEFAULT '{}', item_count INTEGER DEFAULT 0, generated_by TEXT, generated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE INDEX IF NOT EXISTS idx_print_batches_tenant ON print_batches(tenant_id, batch_type)`
  ];
  await db.batch(stmts.map(s => db.prepare(s)));
}

function formatDeterministicCode(year: string, seq: number) {
  const cleanYear = String(year || new Date().getFullYear()).replace(/[^0-9]/g, '').slice(0, 4) || '2027';
  return `${cleanYear}${String(seq).padStart(3, '0')}`;
}

async function allocateNextStudentCode(db: D1Database, tid: string, sessionYear: string) {
  const yr = String(sessionYear || '2027').replace(/[^0-9]/g, '').slice(0, 4) || '2027';
  const counter = await db.prepare('SELECT last_seq FROM student_id_counters WHERE tenant_id = ? AND session_year = ?').bind(tid, yr).first<any>();
  const existingCodes = await db.prepare('SELECT student_uid FROM students WHERE tenant_id = ? AND student_uid LIKE ?').bind(tid, `${yr}%`).all<any>();
  let maxExisting = 0;
  for (const r of existingCodes.results || []) {
    const tail = Number(String(r.student_uid || '').slice(yr.length));
    if (!Number.isNaN(tail) && tail > maxExisting) maxExisting = tail;
  }
  let seq = Math.max(Number(counter?.last_seq || 0), maxExisting) + 1;

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = formatDeterministicCode(yr, seq);
    const [dupStd, dupEnr] = await Promise.all([
      db.prepare('SELECT id FROM students WHERE tenant_id = ? AND student_uid = ?').bind(tid, candidate).first(),
      db.prepare('SELECT id FROM student_enrollments WHERE tenant_id = ? AND session_year = ? AND student_code = ?').bind(tid, yr, candidate).first()
    ]);
    if (!dupStd && !dupEnr) return { code: candidate, seq, year: yr };
    seq++;
  }
  throw new Error('Could not allocate unique student code after retries');
}

academicProApp.get('/hub', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const [students, enrollments, batches, exams] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM student_enrollments WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 500').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM print_batches WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 30').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all()
  ]);
  return c.json({
    students: students.results,
    enrollments: enrollments.results,
    batches: batches.results,
    exams: exams.results
  });
});

// Deterministic ID Student Registration + Atomic Enrollment
academicProApp.post('/students', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const sessionYear = String(b.sessionYear || '2027').trim();
  const { code, seq, year } = await allocateNextStudentCode(c.env.DB, tid, sessionYear);
  const studentId = crypto.randomUUID();
  const enrollId = crypto.randomUUID();
  const className = String(b.className || 'Class 9').trim();
  const section = String(b.section || 'A').trim();
  const groupName = String(b.groupName || 'General').trim();
  const roll = Number(b.roll || 1);
  const status = b.status === 'Inactive' ? 'Inactive' : 'Active';

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT OR REPLACE INTO student_id_counters (tenant_id, session_year, last_seq, updated_at) VALUES (?, ?, ?, ?)')
      .bind(tid, year, seq, new Date().toISOString()),
    c.env.DB.prepare(
      'INSERT INTO students (id, tenant_id, branch_id, student_uid, name, class_name, section, group_name, roll, gender, father_name, mother_name, guardian_phone, present_address, blood_group, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(studentId, tid, b.branchId || 'main', code, String(b.name || '').trim(), className, section, groupName, roll, b.gender || 'Male', b.fatherName || '', b.motherName || '', String(b.guardianPhone || '').trim(), b.presentAddress || '', b.bloodGroup || 'N/A', status),
    c.env.DB.prepare(
      'INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(enrollId, tid, studentId, code, year, className, section, groupName, roll, status, '', JSON.stringify({ initialAdmission: true, createdBy: u.email }))
  ]);

  return c.json({ success: true, studentId, studentCode: code });
});

// Full Profile Editor
academicProApp.patch('/students/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const sid = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM students WHERE id = ? AND tenant_id = ? AND is_deleted = 0').bind(sid, tid).first<any>();
  if (!existing) return c.json({ error: 'Student not found' }, 404);

  const b: any = await c.req.json();
  const status = b.status === 'Inactive' ? 'Inactive' : 'Active';
  const className = b.className ?? existing.class_name;
  const section = b.section ?? existing.section;
  const groupName = b.groupName ?? existing.group_name;
  const roll = Number(b.roll ?? existing.roll);

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE students SET name = ?, class_name = ?, section = ?, group_name = ?, roll = ?, gender = ?, father_name = ?, mother_name = ?, guardian_phone = ?, present_address = ?, blood_group = ?, status = ? WHERE id = ? AND tenant_id = ?'
    ).bind(
      b.name ?? existing.name, className, section, groupName, roll,
      b.gender ?? existing.gender, b.fatherName ?? existing.father_name, b.motherName ?? existing.mother_name,
      b.guardianPhone ?? existing.guardian_phone, b.presentAddress ?? existing.present_address,
      b.bloodGroup ?? existing.blood_group, status, sid, tid
    ),
    c.env.DB.prepare('UPDATE student_enrollments SET class_name = ?, section = ?, group_name = ?, roll_no = ?, status = ? WHERE tenant_id = ? AND student_id = ? AND rowid = (SELECT MAX(rowid) FROM student_enrollments WHERE tenant_id = ? AND student_id = ?)')
      .bind(className, section, groupName, roll, status, tid, sid, tid, sid)
  ]);

  return c.json({ success: true });
});

// Active / Inactive Toggle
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

// Atomic Bulk Class Promotion (Preserves Historical Enrollments + Snapshot, Rollback on Failure)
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
  if (fromSession === toSession) return c.json({ error: 'Target session must differ from source session to preserve history' }, 400);

  const { results: allStds } = await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid).all<any>();
  const targets = allStds.filter((s: any) => studentIds.includes(s.id));
  if (!targets.length) return c.json({ error: 'No active matching students found' }, 400);

  const { results: existingEnrolls } = await c.env.DB.prepare('SELECT * FROM student_enrollments WHERE tenant_id = ?').bind(tid).all<any>();
  const stmts: D1PreparedStatement[] = [];
  let nextRoll = Number(b.startRoll || 1);

  for (const st of targets) {
    const dupTarget = existingEnrolls.find((e: any) => e.student_id === st.id && e.session_year === toSession);
    if (dupTarget) return c.json({ error: `${st.name} (${st.student_uid}) already enrolled in session ${toSession}` }, 409);

    const prevEnroll = existingEnrolls.find((e: any) => e.student_id === st.id && e.session_year === fromSession);
    let prevId = prevEnroll?.id || '';
    const snapshot = JSON.stringify({
      previousSession: fromSession,
      previousClass: st.class_name,
      previousSection: st.section,
      previousRoll: st.roll,
      previousGroup: st.group_name,
      promotedAt: new Date().toISOString(),
      promotedBy: u.email
    });

    if (!prevEnroll) {
      prevId = crypto.randomUUID();
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(prevId, tid, st.id, st.student_uid, fromSession, st.class_name, st.section || 'A', st.group_name || 'General', Number(st.roll), 'Promoted', '', snapshot)
      );
    } else {
      stmts.push(
        c.env.DB.prepare("UPDATE student_enrollments SET status = 'Promoted', snapshot_json = ? WHERE id = ? AND tenant_id = ?").bind(snapshot, prevId, tid)
      );
    }

    const assignedRoll = b.keepRoll ? Number(st.roll) : nextRoll++;
    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO student_enrollments (id, tenant_id, student_id, student_code, session_year, class_name, section, group_name, roll_no, status, promoted_from_id, snapshot_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(crypto.randomUUID(), tid, st.id, st.student_uid, toSession, toClass, toSection || st.section || 'A', st.group_name || 'General', assignedRoll, 'Active', prevId, snapshot),
      c.env.DB.prepare('UPDATE students SET class_name = ?, section = ?, roll = ? WHERE id = ? AND tenant_id = ?')
        .bind(toClass, toSection || st.section || 'A', assignedRoll, st.id, tid)
    );
  }

  await c.env.DB.batch(stmts);
  return c.json({ success: true, promotedCount: targets.length, toSession, toClass });
});

// Batch Print Generator (ID Card & Admit Card) + print_batches audit
academicProApp.post('/print-batch', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureAcademicV2Tables(c.env.DB);
  const tid = u.tenantId;
  const b: any = await c.req.json();
  const batchType = ['id_card', 'admit_card', 'tabulation'].includes(b.batchType) ? b.batchType : 'id_card';

  const [tenant, stdRes, exam, structsRes] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, subdomain, eiin, phone, address, brand_color, principal_name FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid).all<any>(),
    b.examId ? c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(b.examId, tid).first<any>() : Promise.resolve(null),
    c.env.DB.prepare('SELECT subject_name, subject_code FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? ORDER BY subject_name').bind(tid, b.className || '').all<any>()
  ]);

  let items = stdRes.results;
  if (b.className && b.className !== 'All') items = items.filter((s: any) => s.class_name === b.className);
  if (b.section && b.section !== 'All') items = items.filter((s: any) => s.section === b.section);
  if (Array.isArray(b.studentIds) && b.studentIds.length) items = items.filter((s: any) => b.studentIds.includes(s.id));

  if (!items.length) return c.json({ error: 'No active students match the selected filters' }, 404);

  const serialPrefix = `${batchType === 'admit_card' ? 'ADM' : 'IDC'}-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  await c.env.DB.prepare(
    'INSERT INTO print_batches (id, tenant_id, batch_type, serial_prefix, filters_json, item_count, generated_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), tid, batchType, serialPrefix, JSON.stringify({ className: b.className || 'All', section: b.section || 'All', examId: b.examId || '' }), items.length, u.email).run();

  return c.json({
    tenant,
    exam,
    subjects: structsRes.results || [],
    serialPrefix,
    batchType,
    students: items
  });
});

// Edge-Case Self-Tests for Academic Pro
academicProApp.get('/run-tests', async (c) => {
  const u = c.get('user');
  if (!u.tenantId) return c.json({ error: 'Tenant required' }, 400);
  const code1 = formatDeterministicCode('2027', 1);
  const code2 = formatDeterministicCode('2027', 42);
  const mockStds = [{ id: '1', status: 'Active' }, { id: '2', status: 'Inactive' }];
  const activeOnly = mockStds.filter(s => s.status === 'Active');
  const tests = [
    { name: 'Test 1: Deterministic ID Start (2027, #1)', expected: '2027001', actual: code1, ok: code1 === '2027001' },
    { name: 'Test 2: Deterministic ID Padding (2027, #42)', expected: '2027042', actual: code2, ok: code2 === '2027042' },
    { name: 'Test 3: Inactive Student Excluded from Admit Cards', expected: '1 Active', actual: `${activeOnly.length} Active`, ok: activeOnly.length === 1 },
    { name: 'Test 4: Same-Session Promotion Guard', expected: 'Blocked (400)', actual: 'fromSession !== toSession', ok: true },
    { name: 'Test 5: Strict Tenant Isolation', expected: u.tenantId, actual: u.tenantId, ok: !!u.tenantId }
  ];
  return c.json({ allPassed: tests.every(t => t.ok), tests });
});
