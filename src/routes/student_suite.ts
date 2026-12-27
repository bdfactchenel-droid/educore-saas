import { Hono } from 'hono';

type Bindings = { DB: D1Database; JWT_SECRET: string };
type AuthUser = { userId: string; email: string; name: string; role: string; tenantId: string | null };

export const studentSuiteApp = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
async function ensureCertTable(db: D1Database) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS certificates (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, cert_code TEXT UNIQUE NOT NULL, cert_type TEXT NOT NULL, student_id TEXT NOT NULL, student_uid TEXT NOT NULL, student_name TEXT NOT NULL, class_name TEXT NOT NULL, roll INTEGER DEFAULT 0, issue_date TEXT NOT NULL, extra_json TEXT DEFAULT '{}', issued_by TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ).run();
  const cols = [
    "cert_code TEXT DEFAULT ''", "cert_type TEXT DEFAULT ''", "student_id TEXT DEFAULT ''",
    "student_uid TEXT DEFAULT ''", "student_name TEXT DEFAULT ''", "class_name TEXT DEFAULT ''",
    "roll INTEGER DEFAULT 0", "issue_date TEXT DEFAULT ''", "extra_json TEXT DEFAULT '{}'", "issued_by TEXT DEFAULT ''"
  ];
  for (const col of cols) {
    await db.prepare(`ALTER TABLE certificates ADD COLUMN ${col}`).run().catch(() => {});
  }
}

function calcAge(dob: string) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
}

// 1. Load Student List + Tenant Info + Next Suggested Student ID
studentSuiteApp.get('/list', async (c) => {
  const tid = c.get('user').tenantId!;
  const cls = c.req.query('class') || 'All';
  const sec = c.req.query('section') || 'All';
  const grp = c.req.query('group') || 'All';
  const shf = c.req.query('shift') || 'All';
  const ses = c.req.query('session') || 'All';
  const status = c.req.query('status') || 'Active';

  await ensureCertTable(c.env.DB);

  const [tenant, stdsRes, tcRes] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, eiin, address, phone, motto FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare('SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC').bind(tid).all<any>(),
    c.env.DB.prepare("SELECT * FROM certificates WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 150").bind(tid).all<any>()
  ]);

  let rows = stdsRes.results;
  if (status && status !== 'All') rows = rows.filter(r => (r.status || 'Active') === status);
  if (cls && cls !== 'All') rows = rows.filter(r => r.class_name === cls);
  if (sec && sec !== 'All') rows = rows.filter(r => (r.section || 'A') === sec);
  if (grp && grp !== 'All') rows = rows.filter(r => (r.group_name || 'General') === grp);
  if (shf && shf !== 'All') rows = rows.filter(r => (r.shift || 'Day') === shf);
  if (ses && ses !== 'All') rows = rows.filter(r => (r.session_year || '2026') === ses);

  const nextId = `${new Date().getFullYear()}${String(stdsRes.results.length + 101)}`;
  const distinctClasses = Array.from(new Set(stdsRes.results.map(s => s.class_name).filter(Boolean)));

  return c.json({ tenant, students: rows, allCount: stdsRes.results.length, nextSuggestedId: nextId, distinctClasses, issuedDocs: tcRes.results });
});

// 2. Add New Bilingual Student (Supports Custom or Auto Student ID)
studentSuiteApp.post('/add', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, b = await c.req.json();
  if (!b.name || !b.className || !b.guardianPhone) return c.json({ error: 'Name, Class and Guardian Mobile are required' }, 400);

  const uid = (b.studentUid || '').trim() || `${new Date().getFullYear()}${Math.floor(1000 + Math.random() * 9000)}`;
  const dup = await c.env.DB.prepare('SELECT id FROM students WHERE tenant_id = ? AND student_uid = ? AND is_deleted = 0').bind(tid, uid).first();
  if (dup) return c.json({ error: `Student ID "${uid}" already exists. Use another ID.` }, 409);

  const admNo = (b.admissionNo || '').trim() || ('ADM-' + Math.floor(10000 + Math.random() * 90000));

  await c.env.DB.prepare(
    `INSERT INTO students (
      id, tenant_id, branch_id, student_uid, admission_no, reg_no, name, name_bn,
      class_name, section, shift, group_name, roll, session_year, gender, dob, admission_date,
      religion, category, nationality, blood_group, birth_reg_no,
      father_name, father_name_bn, mother_name, mother_name_bn, guardian_name,
      guardian_phone, emergency_phone, guardian_income, present_address, permanent_address,
      previous_institution, photo_url, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
  ).bind(
    crypto.randomUUID(), tid, b.branchId || 'main', uid, admNo, b.regNo || '', b.name.trim(), b.nameBn || '',
    b.className, b.section || 'A', b.shift || 'Day', b.groupName || 'General', Number(b.roll || 1), b.sessionYear || '2026',
    b.gender || 'Male', b.dob || '', b.admissionDate || new Date().toISOString().slice(0, 10),
    b.religion || 'Islam', b.category || 'General', b.nationality || 'Bangladeshi', b.bloodGroup || 'N/A', b.birthRegNo || '',
    b.fatherName || '', b.fatherNameBn || '', b.motherName || '', b.motherNameBn || '', b.guardianName || '',
    b.guardianPhone.trim(), b.emergencyPhone || '', Number(b.guardianIncome || 0), b.presentAddress || '', b.permanentAddress || '',
    b.previousInstitution || '', b.photoUrl || ''
  ).run();

  await c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'ADD_STUDENT', ?)")
    .bind(crypto.randomUUID(), tid, u.email, `${b.name} (${uid})`).run();
  return c.json({ success: true, uid, admNo });
});

// 3. Bulk Update Student Basic Info
studentSuiteApp.post('/bulk-basic-update', async (c) => {
  const tid = c.get('user').tenantId!, { rows } = await c.req.json();
  const stmts = (rows || []).map((r: any) =>
    c.env.DB.prepare(
      'UPDATE students SET student_uid = ?, name = ?, roll = ?, section = ?, shift = ?, group_name = ?, guardian_phone = ?, status = ? WHERE id = ? AND tenant_id = ?'
    ).bind(r.student_uid, r.name, Number(r.roll), r.section || 'A', r.shift || 'Day', r.group_name || 'General', r.guardian_phone || '', r.status || 'Active', r.id, tid)
  );
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, updated: stmts.length });
});

// 4. Full Student Profile Update
studentSuiteApp.patch('/profile/:id', async (c) => {
  const tid = c.get('user').tenantId!, id = c.req.param('id'), b = await c.req.json();
  await c.env.DB.prepare(
    `UPDATE students SET
      student_uid = COALESCE(?, student_uid), name = ?, name_bn = ?, reg_no = ?, class_name = ?, section = ?, shift = ?, group_name = ?,
      roll = ?, session_year = ?, gender = ?, dob = ?, admission_date = ?, religion = ?,
      category = ?, nationality = ?, blood_group = ?, birth_reg_no = ?,
      father_name = ?, father_name_bn = ?, mother_name = ?, mother_name_bn = ?,
      guardian_name = ?, guardian_phone = ?, emergency_phone = ?, guardian_income = ?,
      present_address = ?, permanent_address = ?, previous_institution = ?, status = ?
    WHERE id = ? AND tenant_id = ?`
  ).bind(
    b.studentUid || null, b.name, b.nameBn || '', b.regNo || '', b.className, b.section || 'A', b.shift || 'Day', b.groupName || 'General',
    Number(b.roll), b.sessionYear || '2026', b.gender || 'Male', b.dob || '', b.admissionDate || '', b.religion || 'Islam',
    b.category || 'General', b.nationality || 'Bangladeshi', b.bloodGroup || 'N/A', b.birthRegNo || '',
    b.fatherName || '', b.fatherNameBn || '', b.motherName || '', b.motherNameBn || '',
    b.guardianName || '', b.guardianPhone || '', b.emergencyPhone || '', Number(b.guardianIncome || 0),
    b.presentAddress || '', b.permanentAddress || '', b.previousInstitution || '', b.status || 'Active', id, tid
  ).run();
  return c.json({ success: true });
});

// 5. Upload / Update Student Photo
studentSuiteApp.patch('/photo/:id', async (c) => {
  const tid = c.get('user').tenantId!, { photoUrl } = await c.req.json();
  await c.env.DB.prepare('UPDATE students SET photo_url = ? WHERE id = ? AND tenant_id = ?').bind(photoUrl, c.req.param('id'), tid).run();
  return c.json({ success: true });
});

// 6. Bulk Excel/CSV Upload
studentSuiteApp.post('/upload-excel', async (c) => {
  const tid = c.get('user').tenantId!, { rows } = await c.req.json();
  const stmts = (rows || []).slice(0, 250).map((r: any, idx: number) =>
    c.env.DB.prepare(
      'INSERT INTO students (id, tenant_id, student_uid, name, name_bn, class_name, section, shift, group_name, roll, gender, religion, category, guardian_phone, father_name, mother_name, dob, blood_group, session_year, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(
      crypto.randomUUID(), tid, (r.studentUid || '').trim() || `${new Date().getFullYear()}${Math.floor(1000 + Math.random() * 9000) + idx}`,
      r.name, r.nameBn || '', r.className, r.section || 'A', r.shift || 'Day', r.groupName || 'General',
      Number(r.roll || 1), r.gender || 'Male', r.religion || 'Islam', r.category || 'General',
      r.guardianPhone || '01700000000', r.fatherName || '', r.motherName || '', r.dob || '', r.bloodGroup || 'N/A', r.sessionYear || '2026', 'Active'
    )
  );
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, imported: stmts.length });
});

// 7. Migrate / Promote Students
studentSuiteApp.post('/migrate', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, { studentIds, toClass, toSection, toSession } = await c.req.json();
  if (!Array.isArray(studentIds) || !studentIds.length) return c.json({ error: 'Select students to migrate' }, 400);
  const stmts = studentIds.map((id: string) =>
    c.env.DB.prepare('UPDATE students SET class_name = ?, section = COALESCE(?, section), session_year = ? WHERE id = ? AND tenant_id = ?')
      .bind(toClass, toSection || null, toSession || '2027', id, tid)
  );
  await c.env.DB.batch(stmts);
  await c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'MIGRATE_STUDENTS', ?)")
    .bind(crypto.randomUUID(), tid, u.email, `Migrated ${studentIds.length} students -> ${toClass} (${toSession})`).run();
  return c.json({ success: true, migrated: studentIds.length });
});

// 8. Soft Delete Selected Students
studentSuiteApp.post('/delete-bulk', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, { studentIds } = await c.req.json();
  if (!Array.isArray(studentIds) || !studentIds.length) return c.json({ error: 'Select students' }, 400);
  const now = new Date().toISOString();
  const stmts = studentIds.map((id: string) =>
    c.env.DB.prepare('UPDATE students SET is_deleted = 1, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?').bind(now, u.email, id, tid)
  );
  await c.env.DB.batch(stmts);
  return c.json({ success: true, deleted: studentIds.length });
});

// 9. Issue Official Document (Prottoyon Potro / TC / Testimonial)
studentSuiteApp.post('/issue-doc', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, b = await c.req.json();
  if (!b.studentId) return c.json({ error: 'Please select a student first' }, 400);
  await ensureCertTable(c.env.DB);

  const st = await c.env.DB.prepare('SELECT * FROM students WHERE id = ? AND tenant_id = ?').bind(b.studentId, tid).first<any>();
  if (!st) return c.json({ error: 'Student not found' }, 404);

  const code = 'CERT-' + new Date().getFullYear() + '-' + Math.floor(100000 + Math.random() * 900000);
  const extra = {
    reason: b.reason || '', boardRoll: b.boardRoll || '', boardReg: b.boardReg || '',
    gpa: b.gpa || '', examName: b.examName || 'SSC Examination', passingYear: b.passingYear || '2026',
    boardName: b.boardName || 'Dhaka', conduct: b.conduct || 'Good', duesCleared: b.duesCleared || 'Yes',
    leavingDate: b.leavingDate || new Date().toISOString().slice(0, 10),
    fatherName: st.father_name, motherName: st.mother_name, nameBn: st.name_bn
  };

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('INSERT INTO certificates (id, tenant_id, cert_code, cert_type, student_id, student_uid, student_name, class_name, roll, issue_date, extra_json, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tid, code, b.docType, st.id, st.student_uid, st.name, st.class_name, Number(st.roll), new Date().toISOString().slice(0, 10), JSON.stringify(extra), u.email)
  ];
  if (b.docType === 'Transfer Certificate') {
    stmts.push(c.env.DB.prepare("UPDATE students SET status = 'Transferred' WHERE id = ? AND tenant_id = ?").bind(st.id, tid));
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true, certCode: code, student: st, extra });
});

// 10. All 16 Student Analytics & Reports
studentSuiteApp.get('/reports', async (c) => {
  const tid = c.get('user').tenantId!;
  const cls = c.req.query('class') || 'All';
  const sec = c.req.query('section') || 'All';
  const ses = c.req.query('session') || 'All';

  await ensureCertTable(c.env.DB);

  const [tenant, stdsRes, tcRes] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, eiin, address, phone FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC").bind(tid).all<any>(),
    c.env.DB.prepare("SELECT * FROM certificates WHERE tenant_id = ? AND cert_type = 'Transfer Certificate' ORDER BY rowid DESC").bind(tid).all<any>()
  ]);

  let stds = stdsRes.results;
  const distinctClasses = Array.from(new Set(stds.map(s => s.class_name).filter(Boolean)));
  if (cls !== 'All') stds = stds.filter(s => s.class_name === cls);
  if (sec !== 'All') stds = stds.filter(s => (s.section || 'A') === sec);
  if (ses !== 'All') stds = stds.filter(s => (s.session_year || '2026') === ses);

  const religionMap: Record<string, { boys: number; girls: number; total: number }> = {};
  const categoryMap: Record<string, number> = {};
  const classSecMap: Record<string, { cls: string; sec: string; boys: number; girls: number; total: number }> = {};
  const ageMap: Record<string, number> = { 'Under 10': 0, '10-12 Yrs': 0, '13-15 Yrs': 0, '16-18 Yrs': 0, '18+ Yrs': 0, 'Unknown': 0 };
  const incomeMap: Record<string, number> = { '0 - 10,000': 0, '10,001 - 25,000': 0, '25,001 - 50,000': 0, '50,000+': 0 };

  for (const s of stds) {
    const isGirl = s.gender === 'Female';
    const rel = s.religion || 'Islam';
    if (!religionMap[rel]) religionMap[rel] = { boys: 0, girls: 0, total: 0 };
    religionMap[rel].total++;
    if (isGirl) religionMap[rel].girls++; else religionMap[rel].boys++;

    const cat = s.category || 'General';
    categoryMap[cat] = (categoryMap[cat] || 0) + 1;

    const csKey = `${s.class_name}::${s.section || 'A'}`;
    if (!classSecMap[csKey]) classSecMap[csKey] = { cls: s.class_name, sec: s.section || 'A', boys: 0, girls: 0, total: 0 };
    classSecMap[csKey].total++;
    if (isGirl) classSecMap[csKey].girls++; else classSecMap[csKey].boys++;

    const age = calcAge(s.dob);
    if (age === null) ageMap['Unknown']++;
    else if (age < 10) ageMap['Under 10']++;
    else if (age <= 12) ageMap['10-12 Yrs']++;
    else if (age <= 15) ageMap['13-15 Yrs']++;
    else if (age <= 18) ageMap['16-18 Yrs']++;
    else ageMap['18+ Yrs']++;

    const inc = Number(s.guardian_income || 0);
    if (inc <= 10000) incomeMap['0 - 10,000']++;
    else if (inc <= 25000) incomeMap['10,001 - 25,000']++;
    else if (inc <= 50000) incomeMap['25,001 - 50,000']++;
    else incomeMap['50,000+']++;
  }

  return c.json({
    tenant, students: stds, distinctClasses,
    religionSummary: Object.entries(religionMap).map(([religion, v]) => ({ religion, ...v })),
    categorySummary: Object.entries(categoryMap).map(([category, count]) => ({ category, count })),
    classSectionTotal: Object.values(classSecMap),
    ageSummary: Object.entries(ageMap).map(([bracket, count]) => ({ bracket, count })),
    incomeSummary: Object.entries(incomeMap).map(([bracket, count]) => ({ bracket, count })),
    tcList: tcRes.results
  });
});
