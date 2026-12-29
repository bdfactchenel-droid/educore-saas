import { Hono } from 'hono';

type Bindings = { DB: D1Database; JWT_SECRET: string };
type AuthUser = { userId: string; email: string; name: string; role: string; tenantId: string | null };

export const examSuiteApp = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();

const DEFAULT_SCALE = [
  { min: 80, max: 100, grade: 'A+', gpa: 5.0 },
  { min: 70, max: 79, grade: 'A', gpa: 4.0 },
  { min: 60, max: 69, grade: 'A-', gpa: 3.5 },
  { min: 50, max: 59, grade: 'B', gpa: 3.0 },
  { min: 40, max: 49, grade: 'C', gpa: 2.0 },
  { min: 33, max: 39, grade: 'D', gpa: 1.0 },
  { min: 0, max: 32, grade: 'F', gpa: 0.0 }
];

// Complete Bangladesh MPO School (Class 6, 7, 8 NCTB) + SSC/HSC Board Subjects
const BD_BOARD_SUBJECTS = [
  // Class 6, 7, 8 NCTB Core & MPO Books
  ['Bangla 1st Paper (Charupath / Saptabarna / Sahitya Konika)', '101'],
  ['Anandapath (Bangla Rapid Reading)', '101R'],
  ['Bangla 2nd Paper (Bangla Grammar & Composition)', '102'],
  ['English 1st Paper (English For Today)', '107'],
  ['English 2nd Paper (English Grammar & Composition)', '108'],
  ['Mathematics (গণিত)', '109'],
  ['Science (বিজ্ঞান)', '127'],
  ['Bangladesh and Global Studies (বাংলাদেশ ও বিশ্বপরিচয়)', '150'],
  ['Information and Communication Technology (ICT)', '154'],
  ['Islam and Moral Education (ইসলাম ও নৈতিক শিক্ষা)', '111'],
  ['Hindu Religion and Moral Education (হিন্দুধর্ম ও নৈতিক শিক্ষা)', '112'],
  ['Buddhist Religion and Moral Education (বৌদ্ধধর্ম ও নৈতিক শিক্ষা)', '113'],
  ['Christian Religion and Moral Education (খ্রিষ্টধর্ম ও নৈতিক শিক্ষা)', '114'],
  ['Physical Education and Health (শারীরিক শিক্ষা ও স্বাস্থ্য)', '147'],
  ['Work and Life Oriented Education (কর্ম ও জীবনমুখী শিক্ষা)', '155'],
  ['Arts and Crafts (চারু ও কারুকলা)', '148'],
  ['Agriculture Studies (কৃষিশিক্ষা)', '134'],
  ['Home Science (গার্হস্থ্য বিজ্ঞান)', '151'],
  ['Arabic (আরবি)', '125'],
  ['Sanskrit (সংস্কৃত)', '123'],
  ['Pali (পালি)', '124'],
  ['Music (সংগীত)', '149'],
  // Class 9-12 Board Subjects
  ['Bangla 1st Paper', '101'], ['Bangla 2nd Paper', '102'],
  ['English 1st Paper', '107'], ['English 2nd Paper', '108'],
  ['Higher Mathematics', '126'],
  ['Information and Communication Technology', '275'],
  ['Physics', '136'], ['Chemistry', '137'], ['Biology', '138'],
  ['Physics 1st Paper', '174'], ['Physics 2nd Paper', '175'],
  ['Chemistry 1st Paper', '176'], ['Chemistry 2nd Paper', '177'],
  ['Biology 1st Paper', '178'], ['Biology 2nd Paper', '179'],
  ['Higher Math 1st Paper', '265'], ['Higher Math 2nd Paper', '266'],
  ['Civics and Good Governance 1st Paper', '269'], ['Civics and Good Governance 2nd Paper', '270'],
  ['Islamic History and Culture 1st Paper', '267'], ['Islamic History and Culture 2nd Paper', '268'],
  ['Sociology 1st Paper', '117'], ['Sociology 2nd Paper', '118'],
  ['Logic 1st Paper', '121'], ['Logic 2nd Paper', '122'],
  ['Economics 1st Paper', '109E'], ['Economics 2nd Paper', '110E'],
  ['Accounting 1st Paper', '253'], ['Accounting 2nd Paper', '254'],
  ['Finance & Banking', '152'], ['Business Entrepreneurship', '143'],
  ['Geography and Environment', '110'], ['History of Bangladesh', '153'],
  ['Civics & Citizenship', '140']
];

async function ensureExamSuiteTables(db: D1Database) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS exam_report_permissions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, exam_name TEXT NOT NULL, session_year TEXT NOT NULL, is_allowed INTEGER DEFAULT 1, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_erp_perm ON exam_report_permissions(tenant_id, class_name, exam_name, session_year)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS grand_final_configs (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, session_year TEXT NOT NULL, grand_name TEXT NOT NULL, exam_weights_json TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS grand_final_results (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, config_id TEXT NOT NULL, class_name TEXT NOT NULL, session_year TEXT NOT NULL, student_id TEXT NOT NULL, student_uid TEXT NOT NULL, roll INTEGER NOT NULL, student_name TEXT NOT NULL, group_name TEXT DEFAULT 'General', section TEXT DEFAULT 'A', subjects_json TEXT NOT NULL, total_marks REAL DEFAULT 0, final_gpa REAL DEFAULT 0, letter_grade TEXT DEFAULT 'F', merit_position INTEGER DEFAULT 0, status TEXT DEFAULT 'Fail', processed_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS master_subjects (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, subject_name TEXT NOT NULL, subject_code TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS exam_short_codes (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, code_key TEXT NOT NULL, code_label TEXT NOT NULL, default_full INTEGER DEFAULT 70, default_pass INTEGER DEFAULT 23, sort_order INTEGER DEFAULT 1)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS student_fourth_subjects (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, session_year TEXT NOT NULL, student_id TEXT NOT NULL, subject_name TEXT NOT NULL)`)
  ]);
  await db.prepare('ALTER TABLE exam_mark_structures ADD COLUMN serial_no INTEGER DEFAULT 1').run().catch(() => {});
  await db.prepare("ALTER TABLE exam_mark_structures ADD COLUMN merge_code TEXT DEFAULT ''").run().catch(() => {});
}

async function seedDefaultsIfNeeded(db: D1Database, tid: string) {
  const existing = await db.prepare('SELECT subject_name FROM master_subjects WHERE tenant_id = ?').bind(tid).all<any>().catch(() => ({ results: [] }));
  const existSet = new Set(existing.results.map((r: any) => String(r.subject_name || '').trim().toLowerCase()));
  const missing = BD_BOARD_SUBJECTS.filter(([name]) => !existSet.has(name.toLowerCase()));
  if (missing.length) {
    const stmts = missing.map(([name, code]) =>
      db.prepare('INSERT INTO master_subjects (id, tenant_id, subject_name, subject_code) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), tid, name, code)
    );
    for (let i = 0; i < stmts.length; i += 25) {
      await db.batch(stmts.slice(i, i + 25));
    }
  }
  const hasCodes = await db.prepare('SELECT id FROM exam_short_codes WHERE tenant_id = ? LIMIT 1').bind(tid).first();
  if (!hasCodes) {
    await db.batch([
      db.prepare("INSERT INTO exam_short_codes (id, tenant_id, code_key, code_label, default_full, default_pass, sort_order) VALUES (?, ?, 'CQ', 'CQ (Creative)', 70, 23, 1)").bind(crypto.randomUUID(), tid),
      db.prepare("INSERT INTO exam_short_codes (id, tenant_id, code_key, code_label, default_full, default_pass, sort_order) VALUES (?, ?, 'MCQ', 'MCQ (Objective)', 30, 10, 2)").bind(crypto.randomUUID(), tid),
      db.prepare("INSERT INTO exam_short_codes (id, tenant_id, code_key, code_label, default_full, default_pass, sort_order) VALUES (?, ?, 'PRACTICAL', 'Practical', 25, 8, 3)").bind(crypto.randomUUID(), tid),
      db.prepare("INSERT INTO exam_short_codes (id, tenant_id, code_key, code_label, default_full, default_pass, sort_order) VALUES (?, ?, 'CT', 'Class Test', 20, 7, 4)").bind(crypto.randomUUID(), tid)
    ]);
  }
}

function gradeFor(total: number, full: number, pass: number, scale = DEFAULT_SCALE) {
  if (total < pass) return { grade: 'F', gpa: 0.0 };
  const pct = full > 0 ? (total / full) * 100 : 0;
  const f = [...scale].sort((a, b) => b.min - a.min).find(r => pct >= r.min && pct <= r.max);
  return f ? { grade: f.grade, gpa: f.gpa } : { grade: 'F', gpa: 0.0 };
}

function gpaLetter(gpa: number) {
  if (gpa >= 5.0) return 'A+';
  if (gpa >= 4.0) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3.0) return 'B';
  if (gpa >= 2.0) return 'C';
  if (gpa >= 1.0) return 'D';
  return 'F';
}

examSuiteApp.get('/meta', async (c) => {
  const tid = c.get('user').tenantId!;
  await ensureExamSuiteTables(c.env.DB);
  await seedDefaultsIfNeeded(c.env.DB, tid);
  const safeAll = (sql: string) => c.env.DB.prepare(sql).bind(tid).all().catch(() => ({ results: [] }));
  const [tenant, students, exams, structures, papers, components, perms, grandConfigs, masterSubjects, shortCodes, mCls, mGrp, sessions] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, eiin, address, phone, sms_balance, grading_rules_json FROM tenants WHERE id = ?').bind(tid).first(),
    c.env.DB.prepare('SELECT DISTINCT class_name, group_name, section, shift, session_year FROM students WHERE tenant_id = ? AND is_deleted = 0').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? ORDER BY class_name, COALESCE(serial_no, 1) ASC, subject_name ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE tenant_id = ?').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM mark_components WHERE tenant_id = ? ORDER BY sort_order ASC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM exam_report_permissions WHERE tenant_id = ? ORDER BY updated_at DESC').bind(tid).all(),
    c.env.DB.prepare('SELECT * FROM grand_final_configs WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    safeAll('SELECT * FROM master_subjects WHERE tenant_id = ? ORDER BY subject_name ASC'),
    safeAll('SELECT * FROM exam_short_codes WHERE tenant_id = ? ORDER BY sort_order ASC'),
    safeAll('SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC'),
    safeAll('SELECT group_name FROM master_groups WHERE tenant_id = ?'),
    safeAll('SELECT session_name, is_current FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC')
  ]);
  return c.json({
    tenant,
    classes: students.results,
    exams: exams.results,
    structures: structures.results,
    papers: papers.results,
    components: components.results,
    permissions: perms.results,
    grandConfigs: grandConfigs.results,
    masterSubjects: masterSubjects.results,
    shortCodes: shortCodes.results,
    masterClasses: mCls.results.map((x: any) => x.class_name),
    masterGroups: mGrp.results.map((x: any) => x.group_name),
    sessions: sessions.results
  });
});

examSuiteApp.post('/master-subjects', async (c) => {
  const tid = c.get('user').tenantId!, { subjectName, subjectCode } = await c.req.json();
  if (!String(subjectName || '').trim()) return c.json({ error: 'Subject name required' }, 400);
  await ensureExamSuiteTables(c.env.DB);
  await c.env.DB.prepare('INSERT INTO master_subjects (id, tenant_id, subject_name, subject_code) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, String(subjectName).trim(), String(subjectCode || '').trim()).run();
  return c.json({ success: true });
});

examSuiteApp.delete('/master-subjects/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM master_subjects WHERE id = ? AND tenant_id = ?')
    .bind(c.req.param('id'), c.get('user').tenantId!).run();
  return c.json({ success: true });
});

examSuiteApp.post('/subject-setup/save', async (c) => {
  const tid = c.get('user').tenantId!;
  const { className, groupName, items } = await c.req.json();
  if (!className) return c.json({ error: 'Class name is required' }, 400);
  await ensureExamSuiteTables(c.env.DB);

  const grp = groupName || 'All';
  const existing = await c.env.DB.prepare(
    'SELECT * FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? AND group_name = ?'
  ).bind(tid, className, grp).all<any>();

  const existByName = new Map<string, any>();
  existing.results.forEach((x: any) => existByName.set(String(x.subject_name).toLowerCase(), x));

  const stmts: D1PreparedStatement[] = [];
  for (const item of items || []) {
    const sName = String(item.subjectName || '').trim();
    if (!sName) continue;
    const role = item.subjectRole || 'compulsory';
    const serial = Number(item.serialNo || 1);
    const mergeCode = String(item.mergeCode || '').trim();
    const sCode = String(item.subjectCode || '').trim();
    const found = existByName.get(sName.toLowerCase());

    if (found) {
      stmts.push(
        c.env.DB.prepare(
          'UPDATE exam_mark_structures SET subject_role = ?, serial_no = ?, merge_code = ?, subject_code = COALESCE(NULLIF(?, \'\'), subject_code) WHERE id = ? AND tenant_id = ?'
        ).bind(role, serial, mergeCode, sCode, found.id, tid)
      );
    } else {
      const sid = crypto.randomUUID(), pid = crypto.randomUUID();
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO exam_mark_structures (id, tenant_id, class_name, group_name, subject_name, subject_code, total_full_marks, total_pass_marks, subject_role, serial_no, merge_code) VALUES (?, ?, ?, ?, ?, ?, 100, 33, ?, ?, ?)'
        ).bind(sid, tid, className, grp, sName, sCode, role, serial, mergeCode),
        c.env.DB.prepare("INSERT INTO exam_papers (id, tenant_id, structure_id, paper_no, paper_name, full_marks, pass_marks) VALUES (?, ?, ?, 1, 'Paper 1', 100, 33)").bind(pid, tid, sid),
        c.env.DB.prepare("INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, sort_order) VALUES (?, ?, ?, ?, 'CQ', 'CQ', 70, 23, 1, 1)").bind(crypto.randomUUID(), tid, sid, pid),
        c.env.DB.prepare("INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, sort_order) VALUES (?, ?, ?, ?, 'MCQ', 'MCQ', 30, 10, 1, 2)").bind(crypto.randomUUID(), tid, sid, pid)
      );
    }
  }
  if (stmts.length) {
    for (let i = 0; i < stmts.length; i += 25) {
      await c.env.DB.batch(stmts.slice(i, i + 25));
    }
  }
  return c.json({ success: true, count: (items || []).length });
});

examSuiteApp.delete('/subject-setup/:id', async (c) => {
  const tid = c.get('user').tenantId!, id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM mark_components WHERE structure_id = ? AND tenant_id = ?').bind(id, tid),
    c.env.DB.prepare('DELETE FROM exam_papers WHERE structure_id = ? AND tenant_id = ?').bind(id, tid),
    c.env.DB.prepare('DELETE FROM exam_mark_structures WHERE id = ? AND tenant_id = ?').bind(id, tid)
  ]);
  return c.json({ success: true });
});

examSuiteApp.post('/short-codes', async (c) => {
  const tid = c.get('user').tenantId!, b = await c.req.json();
  const key = String(b.codeKey || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  if (!key || !b.codeLabel) return c.json({ error: 'Code key and label required' }, 400);
  await ensureExamSuiteTables(c.env.DB);
  await c.env.DB.prepare('INSERT INTO exam_short_codes (id, tenant_id, code_key, code_label, default_full, default_pass, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tid, key, String(b.codeLabel).trim(), Number(b.defaultFull || 50), Number(b.defaultPass || 17), Number(b.sortOrder || 5)).run();
  return c.json({ success: true });
});

examSuiteApp.delete('/short-codes/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM exam_short_codes WHERE id = ? AND tenant_id = ?')
    .bind(c.req.param('id'), c.get('user').tenantId!).run();
  return c.json({ success: true });
});

examSuiteApp.post('/marks-config/save', async (c) => {
  const tid = c.get('user').tenantId!, { structureId, components } = await c.req.json();
  const paper = await c.env.DB.prepare('SELECT id FROM exam_papers WHERE structure_id = ? AND tenant_id = ? ORDER BY paper_no ASC LIMIT 1')
    .bind(structureId, tid).first<any>();
  if (!paper) return c.json({ error: 'Subject paper not found' }, 404);

  const valid = (components || []).filter((x: any) => Number(x.fullMarks) > 0);
  if (!valid.length) return c.json({ error: 'At least one component with marks > 0 required' }, 400);

  const totalFull = valid.reduce((a: number, b: any) => a + Number(b.fullMarks), 0);
  const totalPass = valid.reduce((a: number, b: any) => a + Number(b.passMarks), 0);

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('UPDATE exam_mark_structures SET total_full_marks = ?, total_pass_marks = ? WHERE id = ? AND tenant_id = ?').bind(totalFull, totalPass, structureId, tid),
    c.env.DB.prepare('UPDATE exam_papers SET full_marks = ?, pass_marks = ? WHERE id = ? AND tenant_id = ?').bind(totalFull, totalPass, paper.id, tid),
    c.env.DB.prepare('DELETE FROM mark_components WHERE paper_id = ? AND tenant_id = ?').bind(paper.id, tid)
  ];
  valid.forEach((comp: any, idx: number) => {
    stmts.push(
      c.env.DB.prepare('INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), tid, structureId, paper.id, String(comp.key).toUpperCase(), String(comp.label || comp.key), Number(comp.fullMarks), Number(comp.passMarks), comp.isRequired !== false ? 1 : 0, idx + 1)
    );
  });
  await c.env.DB.batch(stmts);
  return c.json({ success: true, totalFull, totalPass });
});

examSuiteApp.get('/fourth-subjects', async (c) => {
  const tid = c.get('user').tenantId!, cls = c.req.query('className') || '', ses = c.req.query('session') || '2026';
  await ensureExamSuiteTables(c.env.DB);
  const [stdsRes, savedRes, fourthStructs] = await Promise.all([
    c.env.DB.prepare("SELECT id, student_uid, name, roll, section, group_name FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, cls).all<any>(),
    c.env.DB.prepare('SELECT student_id, subject_name FROM student_fourth_subjects WHERE tenant_id = ? AND class_name = ? AND session_year = ?').bind(tid, cls, ses).all<any>(),
    c.env.DB.prepare("SELECT subject_name FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? ORDER BY subject_name ASC").bind(tid, cls).all<any>()
  ]);
  const map: Record<string, string> = {};
  savedRes.results.forEach((r: any) => { map[r.student_id] = r.subject_name; });
  return c.json({ students: stdsRes.results, assignments: map, subjects: fourthStructs.results.map((s: any) => s.subject_name) });
});

examSuiteApp.post('/fourth-subjects/save', async (c) => {
  const tid = c.get('user').tenantId!, { className, session, rows } = await c.req.json();
  await ensureExamSuiteTables(c.env.DB);
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM student_fourth_subjects WHERE tenant_id = ? AND class_name = ? AND session_year = ?').bind(tid, className, session)
  ];
  for (const r of rows || []) {
    if (!r.subjectName) continue;
    stmts.push(
      c.env.DB.prepare('INSERT INTO student_fourth_subjects (id, tenant_id, class_name, session_year, student_id, subject_name) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), tid, className, session, r.studentId, r.subjectName)
    );
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true });
});

examSuiteApp.post('/marks-sheet', async (c) => {
  const tid = c.get('user').tenantId!;
  const { className, groupName, section, shift, subjectName, examName, year } = await c.req.json();
  if (!className || !subjectName || !examName) return c.json({ error: 'Class, Subject and Exam are required' }, 400);

  let exam = await c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? AND class_name = ? AND exam_name = ? AND session_year = ?')
    .bind(tid, className, examName, year).first<any>();
  if (!exam) {
    const eid = crypto.randomUUID();
    await c.env.DB.prepare('INSERT INTO exams (id, tenant_id, exam_name, exam_type, session_year, class_name, section) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(eid, tid, examName, examName, year, className, 'All').run();
    exam = { id: eid, exam_name: examName, session_year: year, class_name: className, is_published: 0, is_locked: 0 };
  }

  let struct = await c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(tid, className, subjectName).first<any>();
  let paper: any = null, comps: any[] = [];

  if (!struct) {
    const sid = crypto.randomUUID(), pid = crypto.randomUUID();
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO exam_mark_structures (id, tenant_id, class_name, group_name, subject_name, total_full_marks, total_pass_marks) VALUES (?, ?, ?, ?, ?, 100, 33)').bind(sid, tid, className, groupName || 'All', subjectName),
      c.env.DB.prepare("INSERT INTO exam_papers (id, tenant_id, structure_id, paper_no, paper_name, full_marks, pass_marks) VALUES (?, ?, ?, 1, 'Paper 1', 100, 33)").bind(pid, tid, sid),
      c.env.DB.prepare("INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, sort_order) VALUES (?, ?, ?, ?, 'CQ', 'CQ', 70, 23, 1, 1)").bind(crypto.randomUUID(), tid, sid, pid),
      c.env.DB.prepare("INSERT INTO mark_components (id, tenant_id, structure_id, paper_id, component_key, component_label, full_marks, pass_marks, is_required, sort_order) VALUES (?, ?, ?, ?, 'MCQ', 'MCQ', 30, 10, 1, 2)").bind(crypto.randomUUID(), tid, sid, pid)
    ]);
    struct = { id: sid, subject_name: subjectName, total_full_marks: 100, total_pass_marks: 33 };
    paper = { id: pid, full_marks: 100, pass_marks: 33 };
    comps = [{ component_key: 'CQ', component_label: 'CQ', full_marks: 70, pass_marks: 23, is_required: 1 }, { component_key: 'MCQ', component_label: 'MCQ', full_marks: 30, pass_marks: 10, is_required: 1 }];
  } else {
    paper = await c.env.DB.prepare('SELECT * FROM exam_papers WHERE structure_id = ? ORDER BY paper_no ASC LIMIT 1').bind(struct.id).first<any>();
    const cRes = await c.env.DB.prepare('SELECT * FROM mark_components WHERE paper_id = ? ORDER BY sort_order ASC').bind(paper.id).all<any>();
    comps = cRes.results;
  }

  const stdsRes = await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, className).all<any>();
  let stds = stdsRes.results;
  if (groupName && groupName !== 'All') stds = stds.filter((s: any) => (s.group_name || 'General').toLowerCase() === groupName.toLowerCase());
  if (section && section !== 'All') stds = stds.filter((s: any) => (s.section || 'A').toLowerCase() === section.toLowerCase());
  if (shift && shift !== 'All Shifts' && shift !== 'All') stds = stds.filter((s: any) => (s.shift || 'Day').toLowerCase() === shift.toLowerCase());

  const entriesRes = await c.env.DB.prepare('SELECT * FROM subject_mark_entries WHERE tenant_id = ? AND exam_id = ? AND paper_id = ?').bind(tid, exam.id, paper.id).all<any>();
  const ceRes = await c.env.DB.prepare('SELECT * FROM component_mark_entries WHERE tenant_id = ?').bind(tid).all<any>();
  const resRes = await c.env.DB.prepare('SELECT * FROM subject_result_records WHERE tenant_id = ? AND exam_id = ? AND paper_id = ?').bind(tid, exam.id, paper.id).all<any>();

  const ceMap = new Map<string, Record<string, number>>();
  for (const ce of ceRes.results) { if (!ceMap.has(ce.entry_id)) ceMap.set(ce.entry_id, {}); ceMap.get(ce.entry_id)![ce.component_key] = Number(ce.marks_obtained); }
  const entMap = new Map<string, any>(); entriesRes.results.forEach((e: any) => entMap.set(e.student_id, e));
  const recMap = new Map<string, any>(); resRes.results.forEach((r: any) => recMap.set(r.student_id, r));

  const rows = stds.map((s: any) => {
    const e = entMap.get(s.id), rec = recMap.get(s.id);
    return {
      studentId: s.id, studentUid: s.student_uid, studentName: s.name, className: s.class_name,
      section: s.section, groupName: s.group_name, roll: Number(s.roll),
      isAbsent: e ? e.attendance_status === 'Absent' : false,
      marks: e ? (ceMap.get(e.id) || {}) : {},
      total: e ? Number(e.total_obtained) : 0,
      grade: rec ? rec.grade : '-', gpa: rec ? Number(rec.gpa) : 0, status: rec ? rec.result_status : '-'
    };
  });

  return c.json({ exam, structure: struct, paper, components: comps, rows });
});

examSuiteApp.post('/save-marks', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, { examId, structureId, paperId, year, rows } = await c.req.json();
  const [exam, paper, compsRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_papers WHERE id = ? AND tenant_id = ?').bind(paperId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM mark_components WHERE paper_id = ? ORDER BY sort_order ASC').bind(paperId).all<any>()
  ]);
  if (!exam || !paper) return c.json({ error: 'Exam not found' }, 404);
  if (exam.is_published || exam.is_locked) return c.json({ error: 'Exam is published/locked — click Set Editable first.' }, 403);

  const comps = compsRes.results;
  for (const r of rows || []) {
    if (r.isAbsent) continue;
    for (const cp of comps) {
      const val = Number(r.marks?.[cp.component_key] || 0);
      if (val < 0 || val > Number(cp.full_marks)) return c.json({ error: `Roll ${r.roll} (${r.studentName}): ${cp.component_label} must be 0 to ${cp.full_marks}` }, 400);
    }
  }

  const stmts: D1PreparedStatement[] = [];
  for (const r of rows || []) {
    const existing = await c.env.DB.prepare('SELECT id FROM subject_mark_entries WHERE tenant_id = ? AND session_year = ? AND exam_id = ? AND student_id = ? AND structure_id = ? AND paper_id = ?').bind(tid, year, examId, r.studentId, structureId, paperId).first<any>();
    const eid = existing ? existing.id : crypto.randomUUID(), attStatus = r.isAbsent ? 'Absent' : 'Present';
    let total = 0, failedComps: string[] = []; const compObj: Record<string, any> = {};
    if (!r.isAbsent) {
      for (const cp of comps) {
        const val = Number(r.marks?.[cp.component_key] || 0); total += val;
        const ok = !cp.is_required || val >= Number(cp.pass_marks);
        if (!ok) failedComps.push(cp.component_label);
        compObj[cp.component_key] = { label: cp.component_label, marks: val, full: cp.full_marks, pass: cp.pass_marks, passed: ok };
      }
    }
    const g = r.isAbsent ? { grade: 'A', gpa: 0 } : (failedComps.length ? { grade: 'F', gpa: 0 } : gradeFor(total, Number(paper.full_marks), Number(paper.pass_marks)));
    const status = r.isAbsent ? 'Absent' : (g.gpa > 0 ? 'Pass' : 'Fail');
    const failReason = r.isAbsent ? 'Absent' : (failedComps.length ? `Fail (${failedComps.join(', ')})` : (g.gpa === 0 ? 'Fail (Total)' : ''));

    if (existing) {
      stmts.push(
        c.env.DB.prepare('UPDATE subject_mark_entries SET attendance_status = ?, total_obtained = ?, entered_by = ?, updated_at = ? WHERE id = ?').bind(attStatus, total, u.email, new Date().toISOString(), eid),
        c.env.DB.prepare('DELETE FROM component_mark_entries WHERE entry_id = ?').bind(eid),
        c.env.DB.prepare('DELETE FROM subject_result_records WHERE exam_id = ? AND student_id = ? AND paper_id = ?').bind(examId, r.studentId, paperId)
      );
    } else {
      stmts.push(c.env.DB.prepare('INSERT INTO subject_mark_entries (id, tenant_id, session_year, exam_id, student_id, student_uid, roll, class_name, section, group_name, structure_id, paper_id, attendance_status, total_obtained, is_draft, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)').bind(eid, tid, year, examId, r.studentId, r.studentUid, Number(r.roll), r.className, r.section || 'A', r.groupName || 'General', structureId, paperId, attStatus, total, u.email));
    }
    for (const cp of comps) stmts.push(c.env.DB.prepare('INSERT INTO component_mark_entries (id, tenant_id, entry_id, component_key, marks_obtained, component_status) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, eid, cp.component_key, r.isAbsent ? 0 : Number(r.marks?.[cp.component_key] || 0), attStatus));
    stmts.push(c.env.DB.prepare('INSERT INTO subject_result_records (id, tenant_id, exam_id, student_id, structure_id, paper_id, total_obtained, total_full, grade, gpa, result_status, fail_reason, components_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, examId, r.studentId, structureId, paperId, total, Number(paper.full_marks), g.grade, g.gpa, status, failReason, JSON.stringify(compObj)));
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ success: true, saved: rows?.length || 0 });
});

examSuiteApp.patch('/exam-status/:id', async (c) => {
  const tid = c.get('user').tenantId!, { isPublished } = await c.req.json();
  await c.env.DB.prepare('UPDATE exams SET is_published = ?, is_locked = ? WHERE id = ? AND tenant_id = ?').bind(isPublished ? 1 : 0, isPublished ? 1 : 0, c.req.param('id'), tid).run();
  return c.json({ success: true });
});

examSuiteApp.post('/delete-subject-marks', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, { className, examName, year, subjectName } = await c.req.json();
  const exam = await c.env.DB.prepare('SELECT id FROM exams WHERE tenant_id = ? AND class_name = ? AND exam_name = ? AND session_year = ?').bind(tid, className, examName, year).first<any>();
  const struct = await c.env.DB.prepare('SELECT id FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(tid, className, subjectName).first<any>();
  if (!exam || !struct) return c.json({ error: 'Matching exam or subject marks not found' }, 404);
  const entries = await c.env.DB.prepare('SELECT id FROM subject_mark_entries WHERE tenant_id = ? AND exam_id = ? AND structure_id = ?').bind(tid, exam.id, struct.id).all<any>();
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM subject_result_records WHERE tenant_id = ? AND exam_id = ? AND structure_id = ?').bind(tid, exam.id, struct.id),
    c.env.DB.prepare('DELETE FROM subject_mark_entries WHERE tenant_id = ? AND exam_id = ? AND structure_id = ?').bind(tid, exam.id, struct.id),
    c.env.DB.prepare("INSERT INTO audit_logs (id, tenant_id, actor_email, action, details) VALUES (?, ?, ?, 'DELETE_SUBJECT_MARKS', ?)").bind(crypto.randomUUID(), tid, u.email, `Deleted ${subjectName} (${className})`)
  ];
  for (const e of entries.results) stmts.push(c.env.DB.prepare('DELETE FROM component_mark_entries WHERE entry_id = ?').bind(e.id));
  await c.env.DB.batch(stmts);
  return c.json({ success: true, deletedEntries: entries.results.length });
});

examSuiteApp.post('/permissions', async (c) => {
  const tid = c.get('user').tenantId!, { className, examName, year, isAllowed } = await c.req.json();
  await ensureExamSuiteTables(c.env.DB);
  await c.env.DB.prepare('INSERT INTO exam_report_permissions (id, tenant_id, class_name, exam_name, session_year, is_allowed, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(tenant_id, class_name, exam_name, session_year) DO UPDATE SET is_allowed = excluded.is_allowed, updated_at = excluded.updated_at')
    .bind(crypto.randomUUID(), tid, className, examName, year, isAllowed ? 1 : 0, new Date().toISOString().replace('T', ' ').slice(0, 19)).run();
  return c.json({ success: true });
});

examSuiteApp.post('/send-sms', async (c) => {
  const u = c.get('user'), tid = u.tenantId!, { className, examName, audience, customText } = await c.req.json();
  const stds = await c.env.DB.prepare("SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active'").bind(tid, className).first<any>();
  const cnt = Number(stds?.cnt || 0);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO communications (id, tenant_id, channel, audience, title, message, sent_count, sent_by) VALUES (?, ?, 'SMS', ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), tid, `${className} (${audience})`, `Exam SMS: ${examName}`, customText, cnt, u.email),
    c.env.DB.prepare('UPDATE tenants SET sms_balance = MAX(0, sms_balance - ?) WHERE id = ?').bind(cnt, tid)
  ]);
  return c.json({ success: true, sent: cnt });
});

examSuiteApp.post('/report', async (c) => {
  const tid = c.get('user').tenantId!, { className, examName, year, section, groupName } = await c.req.json();
  await ensureExamSuiteTables(c.env.DB);
  const perm = await c.env.DB.prepare('SELECT is_allowed FROM exam_report_permissions WHERE tenant_id = ? AND class_name = ? AND exam_name = ? AND session_year = ?').bind(tid, className, examName, year).first<any>();
  if (perm && perm.is_allowed === 0) return c.json({ error: `Report permission is OFF for ${className} (${examName} ${year}). Turn it ON in Exam Report Permission.` }, 403);

  const exam = await c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? AND class_name = ? AND exam_name = ? AND session_year = ?').bind(tid, className, examName, year).first<any>();
  if (!exam) return c.json({ error: `No marks entered yet for ${className} (${examName} ${year}). Enter marks first in Marks Input.` }, 404);

  const [tenant, structsRes, stdsRes, recsRes] = await Promise.all([
    c.env.DB.prepare('SELECT name, eiin, address, phone FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? ORDER BY COALESCE(serial_no, 1) ASC, subject_name ASC').bind(tid, className).all<any>(),
    c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, className).all<any>(),
    c.env.DB.prepare('SELECT * FROM subject_result_records WHERE tenant_id = ? AND exam_id = ?').bind(tid, exam.id).all<any>()
  ]);

  let stds = stdsRes.results;
  if (section && section !== 'All') stds = stds.filter((s: any) => (s.section || 'A').toLowerCase() === section.toLowerCase());
  if (groupName && groupName !== 'All') stds = stds.filter((s: any) => (s.group_name || 'General').toLowerCase() === groupName.toLowerCase());

  const structs = structsRes.results, recMap = new Map<string, any>();
  recsRes.results.forEach((r: any) => recMap.set(`${r.student_id}::${r.structure_id}`, r));

  const gradeCounts: Record<string, number> = { 'A+': 0, A: 0, 'A-': 0, B: 0, C: 0, D: 0, F: 0, A_ABS: 0 };
  const unassigned: any[] = [], subjectStats: Record<string, any> = {};
  structs.forEach((s: any) => { subjectStats[s.id] = { subject: s.subject_name, total: 0, pass: 0, fail: 0, absent: 0, highest: 0, sum: 0 }; });

  const studentRows = stds.map((st: any) => {
    const subjMap: Record<string, any> = {};
    let totalMarks = 0, gpaSum = 0, compCount = 0, failCount = 0, absCount = 0;
    for (const sc of structs) {
      const r = recMap.get(`${st.id}::${sc.id}`);
      if (!r) { subjMap[sc.id] = { entered: false, total: 0, grade: '-', gpa: 0, status: '-', comps: {} }; unassigned.push({ roll: st.roll, studentName: st.name, subject: sc.subject_name }); compCount++; continue; }
      const tot = Number(r.total_obtained), gpa = Number(r.gpa), comps = (() => { try { return JSON.parse(r.components_json || '{}'); } catch { return {}; } })();
      subjMap[sc.id] = { entered: true, total: tot, grade: r.grade, gpa, status: r.result_status, failReason: r.fail_reason, comps };
      const ss = subjectStats[sc.id]; ss.total++; ss.sum += tot; if (tot > ss.highest) ss.highest = tot;
      if (r.result_status === 'Absent') { ss.absent++; absCount++; } else if (r.result_status === 'Fail') { ss.fail++; failCount++; } else ss.pass++;
      totalMarks += tot; compCount++; gpaSum += gpa;
    }
    const finalGpa = failCount === 0 && absCount === 0 && compCount > 0 ? Math.round((gpaSum / compCount) * 100) / 100 : 0;
    const status = absCount > 0 && failCount === 0 && absCount === structs.length ? 'Absent' : (failCount > 0 || absCount > 0 ? 'Fail' : 'Pass');
    const letterGrade = status === 'Absent' ? 'A' : (status === 'Fail' ? 'F' : gpaLetter(finalGpa));
    if (status === 'Absent') gradeCounts.A_ABS++; else gradeCounts[letterGrade] = (gradeCounts[letterGrade] || 0) + 1;
    return { studentId: st.id, studentUid: st.student_uid, roll: Number(st.roll), name: st.name, section: st.section, groupName: st.group_name, subjects: subjMap, totalMarks, finalGpa, letterGrade, status, failCount, meritPosition: 0 };
  });

  const ranked = [...studentRows].sort((a, b) => a.failCount !== b.failCount ? a.failCount - b.failCount : b.finalGpa !== a.finalGpa ? b.finalGpa - a.finalGpa : b.totalMarks - a.totalMarks);
  let pos = 0; ranked.forEach((r, i) => { if (r.status !== 'Pass') return; if (i > 0 && ranked[i - 1].finalGpa === r.finalGpa && ranked[i - 1].totalMarks === r.totalMarks) r.meritPosition = ranked[i - 1].meritPosition; else { pos = i + 1; r.meritPosition = pos; } });
  const passCount = studentRows.filter(r => r.status === 'Pass').length, failCount = studentRows.filter(r => r.status === 'Fail').length, absCount = studentRows.filter(r => r.status === 'Absent').length;
  return c.json({ tenant, exam, subjects: structs, rows: ranked, unassigned, subjectStats: Object.values(subjectStats).map((x: any) => ({ ...x, avg: x.total ? Math.round((x.sum / x.total) * 10) / 10 : 0, passPct: x.total ? Math.round((x.pass / x.total) * 1000) / 10 : 0 })), gradeCounts, summary: { total: studentRows.length, passCount, failCount, absCount, passPct: studentRows.length ? Math.round((passCount / studentRows.length) * 1000) / 10 : 0 } });
});

examSuiteApp.post('/grand/setup', async (c) => {
  const tid = c.get('user').tenantId!, { className, year, grandName, examWeights } = await c.req.json();
  if (!examWeights || !examWeights.length) return c.json({ error: 'Select at least one exam' }, 400);
  await ensureExamSuiteTables(c.env.DB);
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO grand_final_configs (id, tenant_id, class_name, session_year, grand_name, exam_weights_json) VALUES (?, ?, ?, ?, ?, ?)').bind(id, tid, className, year, grandName, JSON.stringify(examWeights)).run();
  return c.json({ success: true, id });
});

examSuiteApp.post('/grand/process', async (c) => {
  const tid = c.get('user').tenantId!, { configId } = await c.req.json();
  const cfg = await c.env.DB.prepare('SELECT * FROM grand_final_configs WHERE id = ? AND tenant_id = ?').bind(configId, tid).first<any>();
  if (!cfg) return c.json({ error: 'Grand Final config not found' }, 404);
  const weights: Array<{ examId: string; examName: string; weight: number }> = JSON.parse(cfg.exam_weights_json || '[]');
  const [stdsRes, structsRes, recsRes] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, cfg.class_name).all<any>(),
    c.env.DB.prepare('SELECT * FROM exam_mark_structures WHERE tenant_id = ? AND class_name = ? ORDER BY COALESCE(serial_no, 1) ASC, subject_name ASC').bind(tid, cfg.class_name).all<any>(),
    c.env.DB.prepare('SELECT * FROM subject_result_records WHERE tenant_id = ?').bind(tid).all<any>()
  ]);
  const stmts: D1PreparedStatement[] = [c.env.DB.prepare('DELETE FROM grand_final_results WHERE tenant_id = ? AND config_id = ?').bind(tid, configId)];
  const computed = stdsRes.results.map((st: any) => {
    const subjMap: Record<string, any> = {}; let totalMarks = 0, gpaSum = 0, failCount = 0;
    for (const sc of structsRes.results) {
      let weightedSum = 0; const examBreakdown: Record<string, number> = {};
      for (const w of weights) {
        const rec = recsRes.results.find((r: any) => r.exam_id === w.examId && r.student_id === st.id && r.structure_id === sc.id);
        const raw = rec ? Number(rec.total_obtained) : 0; examBreakdown[w.examName] = raw; weightedSum += (raw * Number(w.weight)) / 100;
      }
      weightedSum = Math.round(weightedSum * 10) / 10;
      const g = gradeFor(weightedSum, Number(sc.total_full_marks), Number(sc.total_pass_marks));
      if (g.gpa === 0) failCount++; totalMarks += weightedSum; gpaSum += g.gpa;
      subjMap[sc.id] = { name: sc.subject_name, total: weightedSum, grade: g.grade, gpa: g.gpa, examBreakdown };
    }
    const cnt = structsRes.results.length || 1, finalGpa = failCount === 0 ? Math.round((gpaSum / cnt) * 100) / 100 : 0, status = failCount === 0 ? 'Pass' : 'Fail';
    return { studentId: st.id, studentUid: st.student_uid, roll: Number(st.roll), name: st.name, groupName: st.group_name, section: st.section, subjMap, totalMarks: Math.round(totalMarks * 10) / 10, finalGpa, letterGrade: failCount === 0 ? gpaLetter(finalGpa) : 'F', status, failCount, meritPosition: 0 };
  });
  computed.sort((a, b) => a.failCount !== b.failCount ? a.failCount - b.failCount : b.finalGpa !== a.finalGpa ? b.finalGpa - a.finalGpa : b.totalMarks - a.totalMarks);
  let pos = 0; computed.forEach((r, i) => {
    if (r.status === 'Pass') { if (i > 0 && computed[i - 1].finalGpa === r.finalGpa && computed[i - 1].totalMarks === r.totalMarks) r.meritPosition = computed[i - 1].meritPosition; else { pos = i + 1; r.meritPosition = pos; } }
    stmts.push(c.env.DB.prepare('INSERT INTO grand_final_results (id, tenant_id, config_id, class_name, session_year, student_id, student_uid, roll, student_name, group_name, section, subjects_json, total_marks, final_gpa, letter_grade, merit_position, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), tid, configId, cfg.class_name, cfg.session_year, r.studentId, r.studentUid, r.roll, r.name, r.groupName, r.section, JSON.stringify(r.subjMap), r.totalMarks, r.finalGpa, r.letterGrade, r.meritPosition, r.status));
  });
  await c.env.DB.batch(stmts);
  return c.json({ success: true, processed: computed.length });
});

examSuiteApp.get('/grand/:configId/results', async (c) => {
  const tid = c.get('user').tenantId!, cid = c.req.param('configId');
  const [cfg, res, tenant] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM grand_final_configs WHERE id = ? AND tenant_id = ?').bind(cid, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM grand_final_results WHERE config_id = ? AND tenant_id = ? ORDER BY merit_position ASC, roll ASC').bind(cid, tid).all<any>(),
    c.env.DB.prepare('SELECT name, eiin, address, phone FROM tenants WHERE id = ?').bind(tid).first<any>()
  ]);
  const rows = res.results.map(r => ({ ...r, subjects: JSON.parse(r.subjects_json || '{}') })), passCount = rows.filter(r => r.status === 'Pass').length;
  return c.json({ tenant, config: cfg, rows, summary: { total: rows.length, passCount, failCount: rows.length - passCount, passPct: rows.length ? Math.round((passCount / rows.length) * 1000) / 10 : 0 } });
});
