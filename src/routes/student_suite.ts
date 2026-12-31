import { Hono } from 'hono';

type Bindings = { DB: D1Database; JWT_SECRET: string };
type AuthUser = { userId: string; email: string; name: string; role: string; tenantId: string | null };

export const studentSuiteApp = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();

const isPrincipalOrAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isStaff = (r: string) => isPrincipalOrAdmin(r) || ['exam_controller', 'teacher', 'operator', 'admission_officer', 'receptionist', 'staff'].includes(r);

let schemaChecked = false;
async function ensureStudentSchemaOnce(db: D1Database) {
  if (schemaChecked) return;
  const hasCol = await db.prepare("SELECT name FROM pragma_table_info('students') WHERE name = 'delete_reason'").first().catch(() => null);
  const hasBackups = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='student_auto_backups'").first().catch(() => null);
  if (hasCol && hasBackups) { schemaChecked = true; return; }

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS certificates (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, serial_no TEXT DEFAULT '', cert_code TEXT UNIQUE NOT NULL, cert_type TEXT NOT NULL, student_id TEXT NOT NULL, student_uid TEXT NOT NULL, student_name TEXT NOT NULL, class_name TEXT NOT NULL, roll INTEGER DEFAULT 0, issue_date TEXT NOT NULL, extra_json TEXT DEFAULT '{}', issued_by TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS student_auto_backups (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, backup_date TEXT NOT NULL, trigger_type TEXT NOT NULL, student_count INTEGER DEFAULT 0, snapshot_json TEXT NOT NULL, created_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ).run();

  const stdCols = [
    "branch_id TEXT DEFAULT 'main'", "admission_no TEXT DEFAULT ''", "reg_no TEXT DEFAULT ''",
    "name_bn TEXT DEFAULT ''", "shift TEXT DEFAULT 'Day'", "gender TEXT DEFAULT 'Male'",
    "dob TEXT DEFAULT ''", "admission_date TEXT DEFAULT ''", "religion TEXT DEFAULT 'Islam'",
    "category TEXT DEFAULT 'General'", "nationality TEXT DEFAULT 'Bangladeshi'",
    "birth_reg_no TEXT DEFAULT ''", "father_name TEXT DEFAULT ''", "father_name_bn TEXT DEFAULT ''",
    "father_nid TEXT DEFAULT ''", "father_dob TEXT DEFAULT ''", "father_occupation TEXT DEFAULT ''",
    "father_occupation_bn TEXT DEFAULT ''", "father_phone TEXT DEFAULT ''", "father_income INTEGER DEFAULT 0",
    "mother_name TEXT DEFAULT ''", "mother_name_bn TEXT DEFAULT ''", "mother_nid TEXT DEFAULT ''",
    "mother_dob TEXT DEFAULT ''", "mother_occupation TEXT DEFAULT ''", "mother_occupation_bn TEXT DEFAULT ''",
    "mother_phone TEXT DEFAULT ''", "mother_income INTEGER DEFAULT 0", "guardian_name TEXT DEFAULT ''",
    "emergency_phone TEXT DEFAULT ''", "guardian_income INTEGER DEFAULT 0",
    "present_address TEXT DEFAULT ''", "permanent_address TEXT DEFAULT ''",
    "village_bn TEXT DEFAULT ''", "post_office_bn TEXT DEFAULT ''", "upazila TEXT DEFAULT ''", "district TEXT DEFAULT ''",
    "previous_institution TEXT DEFAULT ''", "photo_url TEXT DEFAULT ''",
    "status TEXT DEFAULT 'Active'", "delete_reason TEXT DEFAULT ''"
  ];
  for (const col of stdCols) {
    await db.prepare(`ALTER TABLE students ADD COLUMN ${col}`).run().catch(() => {});
  }
  schemaChecked = true;
}

function yearPrefixOf(sessionYear: string) {
  const m = String(sessionYear || '').match(/\d{4}/);
  return m ? m[0] : String(new Date().getFullYear());
}

function computeNextUidFromSet(existing: Set<string>, prefix: string) {
  let maxSeq = 0;
  for (const uid of existing) {
    if (!uid.startsWith(prefix)) continue;
    const tail = uid.slice(prefix.length).replace(/^-/, '');
    if (/^\d{1,4}$/.test(tail)) {
      const n = Number(tail);
      if (n > maxSeq) maxSeq = n;
    }
  }
  let seq = maxSeq + 1;
  let candidate = `${prefix}${String(seq).padStart(3, '0')}`;
  while (existing.has(candidate)) {
    seq++;
    candidate = `${prefix}${String(seq).padStart(3, '0')}`;
  }
  existing.add(candidate);
  return candidate;
}

async function generateNextStudentUid(db: D1Database, tid: string, sessionYear: string) {
  const prefix = yearPrefixOf(sessionYear);
  const { results } = await db
    .prepare('SELECT student_uid FROM students WHERE tenant_id = ? AND student_uid LIKE ?')
    .bind(tid, `${prefix}%`)
    .all<any>()
    .catch(() => ({ results: [] }));
  const existing = new Set(results.map((r: any) => String(r.student_uid || '').trim()));
  return computeNextUidFromSet(existing, prefix);
}

async function captureAutoBackup(db: D1Database, tid: string, triggerType: string, actorEmail: string, force = false) {
  const today = new Date().toISOString().slice(0, 10);
  if (!force) {
    const exists = await db.prepare('SELECT id FROM student_auto_backups WHERE tenant_id = ? AND backup_date = ? LIMIT 1').bind(tid, today).first();
    if (exists) return;
  }
  const { results } = await db.prepare('SELECT id, student_uid, name, name_bn, class_name, section, shift, group_name, roll, session_year, gender, dob, father_name, mother_name, guardian_phone, present_address, status FROM students WHERE tenant_id = ?').bind(tid).all<any>().catch(() => ({ results: [] }));
  if (!results.length && !force) return;
  await db
    .prepare('INSERT INTO student_auto_backups (id, tenant_id, backup_date, trigger_type, student_count, snapshot_json, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, today, triggerType, results.length, JSON.stringify({ backedUpAt: new Date().toISOString(), students: results }), actorEmail)
    .run();
  await db
    .prepare('DELETE FROM student_auto_backups WHERE tenant_id = ? AND id NOT IN (SELECT id FROM student_auto_backups WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 20)')
    .bind(tid, tid)
    .run()
    .catch(() => {});
}

function calcAge(dob: string) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 31557600000));
}

const LIGHT_STUDENT_COLS = `id, tenant_id, branch_id, student_uid, admission_no, reg_no, name, name_bn, class_name, section, shift, group_name, roll, session_year, gender, dob, admission_date, religion, category, nationality, blood_group, birth_reg_no, father_name, father_name_bn, father_nid, father_dob, father_occupation, father_occupation_bn, father_phone, father_income, mother_name, mother_name_bn, mother_nid, mother_dob, mother_occupation, mother_occupation_bn, mother_phone, mother_income, guardian_name, guardian_phone, emergency_phone, guardian_income, present_address, permanent_address, village_bn, post_office_bn, upazila, district, previous_institution, status, created_at, (CASE WHEN (photo_url != '' AND photo_url IS NOT NULL) THEN 1 ELSE 0 END) as has_photo`;

studentSuiteApp.get('/list', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId;
  const cls = c.req.query('class') || 'All';
  const sec = c.req.query('section') || 'All';
  const grp = c.req.query('group') || 'All';
  const shf = c.req.query('shift') || 'All';
  const ses = c.req.query('session') || 'All';
  const status = c.req.query('status') || 'Active';

  await ensureStudentSchemaOnce(c.env.DB);

  const safeAll = (sql: string) => c.env.DB.prepare(sql).bind(tid).all<any>().catch(() => ({ results: [] }));
  const [tenant, stdsRes, delRes, docsRes, sessionsRes, mCls, mSec, mShf, mGrp, mCat, backupsRes] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, eiin, address, phone, motto FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare(`SELECT ${LIGHT_STUDENT_COLS} FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC`).bind(tid).all<any>(),
    isPrincipalOrAdmin(u.role) ? c.env.DB.prepare('SELECT id, student_uid, name, name_bn, class_name, section, roll, session_year, guardian_phone, delete_reason, deleted_at, deleted_by FROM students WHERE tenant_id = ? AND is_deleted = 1 ORDER BY deleted_at DESC LIMIT 100').bind(tid).all<any>().catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
    safeAll('SELECT * FROM certificates WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 100'),
    safeAll('SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC'),
    safeAll('SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC'),
    safeAll('SELECT section_name FROM master_sections WHERE tenant_id = ? ORDER BY section_name ASC'),
    safeAll('SELECT shift_name FROM master_shifts WHERE tenant_id = ?'),
    safeAll('SELECT group_name FROM master_groups WHERE tenant_id = ?'),
    safeAll('SELECT category_name FROM master_categories WHERE tenant_id = ?'),
    isPrincipalOrAdmin(u.role) ? c.env.DB.prepare('SELECT id, backup_date, trigger_type, student_count, created_by, created_at FROM student_auto_backups WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 20').bind(tid).all<any>().catch(() => ({ results: [] })) : Promise.resolve({ results: [] })
  ]);

  let rows = stdsRes.results;
  if (status && status !== 'All') rows = rows.filter(r => (r.status || 'Active') === status);
  if (cls && cls !== 'All') rows = rows.filter(r => r.class_name === cls);
  if (sec && sec !== 'All') rows = rows.filter(r => (r.section || 'A') === sec);
  if (grp && grp !== 'All') rows = rows.filter(r => (r.group_name || 'General') === grp);
  if (shf && shf !== 'All') rows = rows.filter(r => (r.shift || 'Day') === shf);
  if (ses && ses !== 'All') rows = rows.filter(r => (r.session_year || '') === ses);

  const activeSes = sessionsRes.results.find((s: any) => Number(s.is_current) === 1)?.session_name || (ses !== 'All' ? ses : String(new Date().getFullYear()));
  const nextId = await generateNextStudentUid(c.env.DB, tid, activeSes);
  const distinctClasses = Array.from(new Set([...mCls.results.map((x: any) => x.class_name), ...stdsRes.results.map(s => s.class_name)].filter(Boolean)));

  return c.json({
    tenant,
    students: rows,
    deletedStudents: delRes.results,
    autoBackups: backupsRes.results,
    allCount: stdsRes.results.length,
    nextSuggestedId: nextId,
    activeSession: activeSes,
    sessions: sessionsRes.results,
    masterClasses: mCls.results.map((x: any) => x.class_name),
    masterSections: mSec.results.map((x: any) => x.section_name),
    masterShifts: mShf.results.map((x: any) => x.shift_name),
    masterGroups: mGrp.results.map((x: any) => x.group_name),
    masterCategories: mCat.results.map((x: any) => x.category_name),
    distinctClasses,
    issuedDocs: docsRes.results
  });
});

studentSuiteApp.get('/next-id', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const ses = c.req.query('session') || String(new Date().getFullYear());
  const nextId = await generateNextStudentUid(c.env.DB, u.tenantId, ses);
  return c.json({ nextId });
});

studentSuiteApp.post('/sessions', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { sessionName, wing, makeCurrent } = await c.req.json();
  const clean = String(sessionName || '').trim();
  if (!clean) return c.json({ error: 'সেশনের নাম লিখুন (যেমন: 2027)' }, 400);
  const dup = await c.env.DB.prepare('SELECT id FROM academic_sessions WHERE tenant_id = ? AND session_name = ?').bind(tid, clean).first();
  if (dup) return c.json({ error: `"${clean}" সেশনটি আগেই যোগ করা আছে।` }, 409);
  if (makeCurrent) await c.env.DB.prepare('UPDATE academic_sessions SET is_current = 0 WHERE tenant_id = ?').bind(tid).run();
  await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, wing, status, is_current) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, clean, wing || 'all', 'active', makeCurrent ? 1 : 0).run()
    .catch(async () => {
      await c.env.DB.prepare('INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), tid, clean, makeCurrent ? 1 : 0).run();
    });
  const nextId = await generateNextStudentUid(c.env.DB, tid, clean);
  return c.json({ success: true, sessionName: clean, nextId });
});

studentSuiteApp.post('/add', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, b = await c.req.json();
  await ensureStudentSchemaOnce(c.env.DB);
  if (!b.name || !b.className || !b.guardianPhone) return c.json({ error: 'Name, Class and Guardian Mobile are required.' }, 400);

  const sessionYear = String(b.sessionYear || new Date().getFullYear()).trim();
  const uid = (b.studentUid || '').trim() || await generateNextStudentUid(c.env.DB, tid, sessionYear);
  const dup = await c.env.DB.prepare('SELECT id FROM students WHERE tenant_id = ? AND student_uid = ? AND is_deleted = 0').bind(tid, uid).first();
  if (dup) return c.json({ error: `Student ID "${uid}" is already in use.` }, 409);

  const stdId = crypto.randomUUID();
  const admNo = (b.admissionNo || '').trim() || ('ADM-' + sessionYear.slice(-2) + '-' + Math.floor(10000 + Math.random() * 90000));
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO students (
        id, tenant_id, branch_id, student_uid, admission_no, reg_no, name, name_bn,
        class_name, section, shift, group_name, roll, session_year, gender, dob, admission_date,
        religion, category, nationality, blood_group, birth_reg_no,
        father_name, father_name_bn, father_nid, father_dob, father_occupation, father_occupation_bn, father_phone, father_income,
        mother_name, mother_name_bn, mother_nid, mother_dob, mother_occupation, mother_occupation_bn, mother_phone, mother_income,
        guardian_name, guardian_phone, emergency_phone, guardian_income,
        present_address, permanent_address, village_bn, post_office_bn, upazila, district,
        previous_institution, photo_url, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
    ).bind(
      stdId, tid, b.branchId || 'main', uid, admNo, b.regNo || '', b.name.trim(), b.nameBn || '',
      b.className, b.section || 'A', b.shift || 'Day', b.groupName || 'General', Number(b.roll || 1), sessionYear,
      b.gender || 'Male', b.dob || '', b.admissionDate || new Date().toISOString().slice(0, 10),
      b.religion || 'Islam', b.category || 'General', b.nationality || 'Bangladeshi', b.bloodGroup || 'N/A', b.birthRegNo || '',
      b.fatherName || '', b.fatherNameBn || '', b.fatherNid || '', b.fatherDob || '', b.fatherOccupation || '', b.fatherOccupationBn || '', b.fatherPhone || '', Number(b.fatherIncome || 0),
      b.motherName || '', b.motherNameBn || '', b.motherNid || '', b.motherDob || '', b.motherOccupation || '', b.motherOccupationBn || '', b.motherPhone || '', Number(b.motherIncome || 0),
      b.guardianName || '', b.guardianPhone.trim(), b.emergencyPhone || '', Number(b.guardianIncome || b.fatherIncome || 0),
      b.presentAddress || '', b.permanentAddress || '', b.villageBn || '', b.postOfficeBn || '', b.upazila || '', b.district || '',
      b.previousInstitution || '', b.photoUrl || ''
    ),
    c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'ADD_STUDENT', ?)")
      .bind(crypto.randomUUID(), tid, u.email, `${b.name} (${uid})`)
  ];
  if (b.photoUrl && String(b.photoUrl).startsWith('data:image/')) {
    stmts.push(c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data) VALUES (?, ?, ?)').bind(stdId, tid, String(b.photoUrl)));
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true, uid, admNo });
});

studentSuiteApp.post('/bulk-basic-update', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { rows } = await c.req.json();
  const stmts = (rows || []).map((r: any) =>
    c.env.DB.prepare('UPDATE students SET student_uid = ?, name = ?, roll = ?, section = ?, shift = ?, group_name = ?, guardian_phone = ?, status = ? WHERE id = ? AND tenant_id = ?')
      .bind(r.student_uid, r.name, Number(r.roll), r.section || 'A', r.shift || 'Day', r.group_name || 'General', r.guardian_phone || '', r.status || 'Active', r.id, tid)
  );
  if (stmts.length) for (let i = 0; i < stmts.length; i += 25) await c.env.DB.batch(stmts.slice(i, i + 25));
  return c.json({ success: true, updated: stmts.length });
});

studentSuiteApp.patch('/profile/:id', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, id = c.req.param('id'), b = await c.req.json();
  await ensureStudentSchemaOnce(c.env.DB);
  const photoSql = b.removePhoto ? "''" : "COALESCE(NULLIF(?, ''), photo_url)";
  const binds: any[] = [
    b.studentUid || null, b.name, b.nameBn || '', b.regNo || '',
    b.className, b.section || 'A', b.shift || 'Day', b.groupName || 'General', Number(b.roll), b.sessionYear || '2026',
    b.gender || 'Male', b.dob || '', b.admissionDate || '', b.religion || 'Islam', b.category || 'General', b.nationality || 'Bangladeshi', b.bloodGroup || 'N/A', b.birthRegNo || '',
    b.fatherName || '', b.fatherNameBn || '', b.fatherNid || '', b.fatherDob || '', b.fatherOccupation || '', b.fatherOccupationBn || '', b.fatherPhone || '', Number(b.fatherIncome || 0),
    b.motherName || '', b.motherNameBn || '', b.motherNid || '', b.motherDob || '', b.motherOccupation || '', b.motherOccupationBn || '', b.motherPhone || '', Number(b.motherIncome || 0),
    b.guardianName || '', b.guardianPhone || '', b.emergencyPhone || '', Number(b.guardianIncome || b.fatherIncome || 0),
    b.presentAddress || '', b.permanentAddress || '', b.villageBn || '', b.postOfficeBn || '', b.upazila || '', b.district || '',
    b.previousInstitution || ''
  ];
  if (!b.removePhoto) binds.push(b.photoUrl || '');
  binds.push(b.status || 'Active', id, tid);

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE students SET
        student_uid = COALESCE(?, student_uid), name = ?, name_bn = ?, reg_no = ?,
        class_name = ?, section = ?, shift = ?, group_name = ?, roll = ?, session_year = ?,
        gender = ?, dob = ?, admission_date = ?, religion = ?, category = ?, nationality = ?, blood_group = ?, birth_reg_no = ?,
        father_name = ?, father_name_bn = ?, father_nid = ?, father_dob = ?, father_occupation = ?, father_occupation_bn = ?, father_phone = ?, father_income = ?,
        mother_name = ?, mother_name_bn = ?, mother_nid = ?, mother_dob = ?, mother_occupation = ?, mother_occupation_bn = ?, mother_phone = ?, mother_income = ?,
        guardian_name = ?, guardian_phone = ?, emergency_phone = ?, guardian_income = ?,
        present_address = ?, permanent_address = ?, village_bn = ?, post_office_bn = ?, upazila = ?, district = ?,
        previous_institution = ?, photo_url = ${photoSql}, status = ?
       WHERE id = ? AND tenant_id = ?`
    ).bind(...binds)
  ];
  if (b.removePhoto) {
    stmts.push(c.env.DB.prepare('DELETE FROM student_photos WHERE student_id = ? AND tenant_id = ?').bind(id, tid));
  } else if (b.photoUrl && String(b.photoUrl).startsWith('data:image/')) {
    stmts.push(c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data) VALUES (?, ?, ?)').bind(id, tid, String(b.photoUrl)));
  }
  await c.env.DB.batch(stmts);
  await c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'UPDATE_PROFILE', ?)")
    .bind(crypto.randomUUID(), tid, u.email, `${b.name} (${b.studentUid || id})`).run().catch(() => {});
  return c.json({ success: true });
});

studentSuiteApp.patch('/photo/:id', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, sid = c.req.param('id'), { photoUrl } = await c.req.json();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE students SET photo_url = ? WHERE id = ? AND tenant_id = ?').bind(photoUrl, sid, tid),
    c.env.DB.prepare('INSERT OR REPLACE INTO student_photos (student_id, tenant_id, photo_data) VALUES (?, ?, ?)').bind(sid, tid, photoUrl)
  ]);
  return c.json({ success: true });
});

studentSuiteApp.post('/upload-excel', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { rows, source, updateExisting } = await c.req.json();
  await ensureStudentSchemaOnce(c.env.DB);
  await captureAutoBackup(c.env.DB, tid, source === 'pdf' ? 'Pre-PDF-Import' : 'Pre-Excel-Import', u.email, true).catch(() => {});

  const { results: existingRows } = await c.env.DB.prepare('SELECT id, student_uid FROM students WHERE tenant_id = ? AND is_deleted = 0').bind(tid).all<any>().catch(() => ({ results: [] }));
  const existingMap = new Map<string, string>();
  const existingUids = new Set<string>();
  for (const x of existingRows) {
    const uid = String(x.student_uid || '').trim();
    if (uid) { existingUids.add(uid); existingMap.set(uid, x.id); }
  }

  const list = (rows || []).slice(0, 300);
  const stmts: D1PreparedStatement[] = [];
  const createdIds: string[] = [];
  let updated = 0, skipped = 0;

  for (const r of list) {
    const cleanName = String(r.name || r.nameBn || '').trim();
    if (!cleanName) { skipped++; continue; }
    const ses = String(r.sessionYear || new Date().getFullYear()).trim();
    const prefix = yearPrefixOf(ses);
    const providedUid = String(r.studentUid || '').trim();
    const phone = String(r.guardianPhone || r.fatherPhone || '').trim();
    const sec = String(r.section || 'A').trim() || 'A';
    const photo = String(r.photoUrl || '').startsWith('data:image/') ? String(r.photoUrl) : '';

    if (providedUid && existingMap.has(providedUid)) {
      if (updateExisting) {
        const existingId = existingMap.get(providedUid)!;
        updated++;
        stmts.push(
          c.env.DB.prepare(
            `UPDATE students SET
              name = COALESCE(NULLIF(?, ''), name), name_bn = COALESCE(NULLIF(?, ''), name_bn),
              class_name = COALESCE(NULLIF(?, ''), class_name), section = COALESCE(NULLIF(?, ''), section),
              shift = COALESCE(NULLIF(?, ''), shift), group_name = COALESCE(NULLIF(?, ''), group_name),
              roll = CASE WHEN ? > 0 THEN ? ELSE roll END, guardian_phone = COALESCE(NULLIF(?, ''), guardian_phone),
              father_name = COALESCE(NULLIF(?, ''), father_name), mother_name = COALESCE(NULLIF(?, ''), mother_name),
              present_address = COALESCE(NULLIF(?, ''), present_address), photo_url = COALESCE(NULLIF(?, ''), photo_url)
             WHERE id = ? AND tenant_id = ?`
          ).bind(cleanName, String(r.nameBn || ''), String(r.className || ''), sec, String(r.shift || ''), String(r.groupName || ''), Number(r.roll || 0), Number(r.roll || 0), phone, String(r.fatherName || ''), String(r.motherName || ''), String(r.presentAddress || ''), photo, existingId, tid)
        );
      } else skipped++;
      continue;
    }

    const uid = providedUid || computeNextUidFromSet(existingUids, prefix);
    existingUids.add(uid);
    const admNo = 'ADM-' + prefix.slice(-2) + '-' + Math.floor(10000 + Math.random() * 90000);
    const today = new Date().toISOString().slice(0, 10);
    createdIds.push(uid);

    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO students (
          id, tenant_id, branch_id, student_uid, admission_no, reg_no, name, name_bn,
          class_name, section, shift, group_name, roll, session_year, gender, dob, admission_date,
          religion, category, nationality, blood_group, birth_reg_no,
          father_name, father_name_bn, father_nid, father_occupation, father_occupation_bn, father_phone, father_income,
          mother_name, mother_name_bn, mother_nid, mother_occupation, mother_occupation_bn, mother_phone, mother_income,
          guardian_name, guardian_phone, guardian_income,
          present_address, permanent_address, village_bn, post_office_bn, upazila, district,
          previous_institution, photo_url, status
        ) VALUES (?, ?, 'main', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Bangladeshi', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
      ).bind(
        crypto.randomUUID(), tid, uid, admNo, String(r.regNo || ''), cleanName, String(r.nameBn || ''),
        String(r.className || 'SIX'), sec, String(r.shift || 'Day'), String(r.groupName || 'General'),
        Number(r.roll || 1), ses, String(r.gender || 'Male'), String(r.dob || ''), String(r.admissionDate || today),
        String(r.religion || 'Islam'), String(r.category || 'General'), String(r.bloodGroup || 'N/A'), String(r.birthRegNo || ''),
        String(r.fatherName || ''), String(r.fatherNameBn || ''), String(r.fatherNid || ''), String(r.fatherOccupation || ''), String(r.fatherOccupationBn || ''), String(r.fatherPhone || ''), Number(r.fatherIncome || 0),
        String(r.motherName || ''), String(r.motherNameBn || ''), String(r.motherNid || ''), String(r.motherOccupation || ''), String(r.motherOccupationBn || ''), String(r.motherPhone || ''), Number(r.motherIncome || 0),
        String(r.guardianName || ''), phone, Number(r.guardianIncome || r.fatherIncome || 0),
        String(r.presentAddress || ''), String(r.permanentAddress || r.presentAddress || ''), String(r.villageBn || ''), String(r.postOfficeBn || ''), String(r.upazila || ''), String(r.district || ''),
        String(r.previousInstitution || ''), photo
      )
    );
  }
  for (let i = 0; i < stmts.length; i += 25) await c.env.DB.batch(stmts.slice(i, i + 25));
  await c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'BULK_IMPORT_STUDENT', ?)")
    .bind(crypto.randomUUID(), tid, u.email, `Imported ${createdIds.length}, Updated ${updated}`).run().catch(() => {});
  return c.json({ success: true, imported: createdIds.length, updated, skipped, sampleIds: createdIds.slice(0, 10) });
});

studentSuiteApp.post('/migrate', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { studentIds, toClass, toSection, toSession } = await c.req.json();
  if (!Array.isArray(studentIds) || !studentIds.length) return c.json({ error: 'Select students to migrate' }, 400);
  await captureAutoBackup(c.env.DB, tid, 'Pre-Migration', u.email, true).catch(() => {});
  const stmts = studentIds.map((id: string) => c.env.DB.prepare('UPDATE students SET class_name = ?, section = COALESCE(?, section), session_year = ? WHERE id = ? AND tenant_id = ?').bind(toClass, toSection || null, toSession || String(new Date().getFullYear()), id, tid));
  for (let i = 0; i < stmts.length; i += 25) await c.env.DB.batch(stmts.slice(i, i + 25));
  return c.json({ success: true, migrated: studentIds.length });
});

studentSuiteApp.post('/delete-bulk', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Only Principal/Admin can archive students' }, 403);
  const tid = u.tenantId, { studentIds, reason, confirmText } = await c.req.json();
  if (!Array.isArray(studentIds) || !studentIds.length) return c.json({ error: 'Select at least one student.' }, 400);
  if (!String(reason || '').trim()) return c.json({ error: 'Delete reason is required.' }, 400);
  if (String(confirmText || '').trim().toUpperCase() !== 'DELETE') return c.json({ error: 'Type "DELETE" to confirm.' }, 400);
  await ensureStudentSchemaOnce(c.env.DB);
  await captureAutoBackup(c.env.DB, tid, 'Pre-Safe-Delete', u.email, true).catch(() => {});
  const now = new Date().toISOString();
  await c.env.DB.batch(studentIds.map((id: string) => c.env.DB.prepare('UPDATE students SET is_deleted = 1, delete_reason = ?, deleted_at = ?, deleted_by = ? WHERE id = ? AND tenant_id = ?').bind(String(reason).trim(), now, u.email, id, tid)));
  await c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'SAFE_DELETE_STUDENT', ?)").bind(crypto.randomUUID(), tid, u.email, `${studentIds.length} archived (${String(reason).trim()})`).run().catch(() => {});
  return c.json({ success: true, deleted: studentIds.length });
});

studentSuiteApp.post('/restore', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, { studentIds } = await c.req.json();
  if (!Array.isArray(studentIds) || !studentIds.length) return c.json({ error: 'Select students to restore' }, 400);
  await c.env.DB.batch(studentIds.map((id: string) => c.env.DB.prepare("UPDATE students SET is_deleted = 0, delete_reason = '', deleted_at = NULL, deleted_by = NULL WHERE id = ? AND tenant_id = ?").bind(id, tid)));
  return c.json({ success: true, restored: studentIds.length });
});

studentSuiteApp.post('/backup-now', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureStudentSchemaOnce(c.env.DB);
  await captureAutoBackup(c.env.DB, u.tenantId, 'Manual Snapshot', u.email, true);
  return c.json({ success: true });
});

studentSuiteApp.get('/backup-download/:id', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isPrincipalOrAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const row = await c.env.DB.prepare('SELECT snapshot_json FROM student_auto_backups WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).first<any>();
  return row ? new Response(row.snapshot_json, { headers: { 'Content-Type': 'application/json' } }) : c.json({ error: 'Backup not found' }, 404);
});

studentSuiteApp.post('/issue-doc', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId, b = await c.req.json();
  if (!b.studentId) return c.json({ error: 'Please select a student first' }, 400);
  await ensureStudentSchemaOnce(c.env.DB);
  const st = await c.env.DB.prepare('SELECT * FROM students WHERE id = ? AND tenant_id = ?').bind(b.studentId, tid).first<any>();
  if (!st) return c.json({ error: 'Student not found' }, 404);

  const code = 'CERT-' + new Date().getFullYear() + '-' + Math.floor(100000 + Math.random() * 900000);
  const issueDate = new Date().toISOString().slice(0, 10);
  const extra = {
    reason: b.reason || '', boardRoll: b.boardRoll || '', boardReg: b.boardReg || '',
    gpa: b.gpa || '', examName: b.examName || 'SSC Examination', passingYear: b.passingYear || '2026',
    boardName: b.boardName || 'Dhaka', conduct: b.conduct || 'Good', duesCleared: b.duesCleared || 'Yes',
    leavingDate: b.leavingDate || issueDate, lang: b.lang || 'bn',
    fatherName: st.father_name, motherName: st.mother_name, nameBn: st.name_bn
  };
  await c.env.DB.prepare('INSERT INTO certificates (id, tenant_id, serial_no, cert_code, cert_type, student_id, student_uid, student_name, class_name, roll, issue_date, extra_json, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, code, code, b.docType, st.id, st.student_uid, st.name, st.class_name, Number(st.roll || 0), issueDate, JSON.stringify(extra), u.email).run();
  if (b.docType === 'Transfer Certificate') {
    await c.env.DB.prepare("UPDATE students SET status = 'Transferred' WHERE id = ? AND tenant_id = ?").bind(st.id, tid).run();
  }
  return c.json({ success: true, certCode: code, student: st, extra });
});

studentSuiteApp.get('/reports', async (c) => {
  const u = c.get('user'); if (!u.tenantId || !isStaff(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const tid = u.tenantId;
  const cls = c.req.query('class') || 'All', sec = c.req.query('section') || 'All', ses = c.req.query('session') || 'All';
  await ensureStudentSchemaOnce(c.env.DB);

  const [tenant, stdsRes, docsRes, mCls, mSec, sessRes] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, eiin, address, phone FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare(`SELECT ${LIGHT_STUDENT_COLS} FROM students WHERE tenant_id = ? AND is_deleted = 0 ORDER BY class_name, roll ASC`).bind(tid).all<any>(),
    c.env.DB.prepare("SELECT * FROM certificates WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 150").bind(tid).all<any>(),
    c.env.DB.prepare('SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC').bind(tid).all<any>().catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT section_name FROM master_sections WHERE tenant_id = ? ORDER BY section_name ASC').bind(tid).all<any>().catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT session_name, is_current FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(tid).all<any>().catch(() => ({ results: [] }))
  ]);

  let stds = stdsRes.results;
  const distinctClasses = Array.from(new Set([...mCls.results.map((x: any) => x.class_name), ...stds.map(s => s.class_name)].filter(Boolean)));
  if (cls !== 'All') stds = stds.filter(s => s.class_name === cls);
  if (sec !== 'All') stds = stds.filter(s => (s.section || 'A') === sec);
  if (ses !== 'All') stds = stds.filter(s => (s.session_year || '') === ses);

  const religionMap: Record<string, { boys: number; girls: number; total: number }> = {};
  const categoryMap: Record<string, number> = {};
  const classSecMap: Record<string, { cls: string; sec: string; boys: number; girls: number; total: number }> = {};
  const ageMap: Record<string, number> = { 'Under 10': 0, '10-12 Yrs': 0, '13-15 Yrs': 0, '16-18 Yrs': 0, '18+ Yrs': 0, 'Unknown': 0 };
  const incomeMap: Record<string, number> = { '0 - 10,000': 0, '10,001 - 25,000': 0, '25,001 - 50,000': 0, '50,000+': 0 };

  for (const s of stds) {
    const isGirl = s.gender === 'Female', rel = s.religion || 'Islam';
    if (!religionMap[rel]) religionMap[rel] = { boys: 0, girls: 0, total: 0 };
    religionMap[rel].total++; if (isGirl) religionMap[rel].girls++; else religionMap[rel].boys++;
    const cat = s.category || 'General'; categoryMap[cat] = (categoryMap[cat] || 0) + 1;
    const csKey = `${s.class_name}::${s.section || 'A'}`;
    if (!classSecMap[csKey]) classSecMap[csKey] = { cls: s.class_name, sec: s.section || 'A', boys: 0, girls: 0, total: 0 };
    classSecMap[csKey].total++; if (isGirl) classSecMap[csKey].girls++; else classSecMap[csKey].boys++;
    const age = calcAge(s.dob);
    if (age === null) ageMap['Unknown']++; else if (age < 10) ageMap['Under 10']++; else if (age <= 12) ageMap['10-12 Yrs']++; else if (age <= 15) ageMap['13-15 Yrs']++; else if (age <= 18) ageMap['16-18 Yrs']++; else ageMap['18+ Yrs']++;
    const inc = Number(s.guardian_income || s.father_income || 0);
    if (inc <= 10000) incomeMap['0 - 10,000']++; else if (inc <= 25000) incomeMap['10,001 - 25,000']++; else if (inc <= 50000) incomeMap['25,001 - 50,000']++; else incomeMap['50,000+']++;
  }

  return c.json({
    tenant, students: stds, distinctClasses,
    masterSections: mSec.results.map((x: any) => x.section_name),
    sessions: sessRes.results,
    religionSummary: Object.entries(religionMap).map(([religion, v]) => ({ religion, ...v })),
    categorySummary: Object.entries(categoryMap).map(([category, count]) => ({ category, count })),
    classSectionTotal: Object.values(classSecMap),
    ageSummary: Object.entries(ageMap).map(([bracket, count]) => ({ bracket, count })),
    incomeSummary: Object.entries(incomeMap).map(([bracket, count]) => ({ bracket, count })),
    allDocs: docsRes.results,
    tcList: docsRes.results.filter(d => d.cert_type === 'Transfer Certificate')
  });
});
