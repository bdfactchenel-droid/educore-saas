import { Hono } from 'hono';
import {
  Bindings, AuthUser, requireAuth, parseRules, evaluateScore, gpaToLetter, logAudit, isAdminRole
} from '../lib/core';

const examRoutes = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
examRoutes.use('*', requireAuth);

// Subjects Management
examRoutes.get('/subjects', async (c) => {
  const tid = c.get('user').tenantId;
  const cls = c.req.query('class');
  const q = cls
    ? c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? AND class_name = ? ORDER BY subject_type, subject_name').bind(tid, cls)
    : c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? ORDER BY class_name, subject_type, subject_name').bind(tid);
  const { results } = await q.all();
  return c.json({ subjects: results });
});

examRoutes.post('/subjects', async (c) => {
  const user = c.get('user');
  const b = await c.req.json();
  await c.env.DB.prepare(
    'INSERT INTO subjects (id, tenant_id, class_name, subject_code, subject_name, subject_type, full_marks, pass_marks, written_max, mcq_max, practical_max, viva_max, teacher_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    crypto.randomUUID(), user.tenantId, b.className, b.subjectCode || '', b.subjectName.trim(),
    b.subjectType || 'Compulsory', Number(b.fullMarks || 100), Number(b.passMarks || 33),
    Number(b.writtenMax ?? 70), Number(b.mcqMax ?? 30), Number(b.practicalMax ?? 0), Number(b.vivaMax ?? 0), b.teacherId || ''
  ).run();
  return c.json({ success: true });
});

examRoutes.delete('/subjects/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM subjects WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), c.get('user').tenantId).run();
  return c.json({ success: true });
});

// Exams Configuration
examRoutes.get('/list', async (c) => {
  const tid = c.get('user').tenantId;
  const { results } = await c.env.DB.prepare('SELECT * FROM exams WHERE tenant_id = ? ORDER BY created_at DESC').bind(tid).all();
  return c.json({ exams: results });
});

examRoutes.post('/create', async (c) => {
  const user = c.get('user');
  const b = await c.req.json();
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO exams (id, tenant_id, exam_name, exam_type, session_year, class_name, section, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, user.tenantId, b.examName.trim(), b.examType || 'Annual Examination', b.sessionYear || '2026', b.className, b.section || 'All', b.startDate || '').run();
  await logAudit(c.env.DB, user.tenantId, user.email, 'CREATE_EXAM', `${b.examName} (${b.className})`);
  return c.json({ success: true, id });
});

examRoutes.patch('/:examId/state', async (c) => {
  const user = c.get('user');
  if (!isAdminRole(user.role) && user.role !== 'exam_controller') return c.json({ error: 'Permission denied' }, 403);
  const { isLocked, isPublished } = await c.req.json();
  const examId = c.req.param('examId');
  if (typeof isLocked === 'number') {
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE exams SET is_locked = ? WHERE id = ? AND tenant_id = ?').bind(isLocked, examId, user.tenantId),
      c.env.DB.prepare('UPDATE exam_marks SET is_locked = ? WHERE exam_id = ? AND tenant_id = ?').bind(isLocked, examId, user.tenantId)
    ]);
  }
  if (typeof isPublished === 'number') {
    await c.env.DB.prepare('UPDATE exams SET is_published = ? WHERE id = ? AND tenant_id = ?').bind(isPublished, examId, user.tenantId).run();
  }
  await logAudit(c.env.DB, user.tenantId, user.email, 'EXAM_STATE_CHANGE', `Exam ${examId}: lock=${isLocked}, pub=${isPublished}`);
  return c.json({ success: true });
});

// Load Spreadsheet Mark Input Grid
examRoutes.get('/:examId/sheet', async (c) => {
  const tid = c.get('user').tenantId;
  const examId = c.req.param('examId');
  const subjectName = c.req.query('subject') || '';
  const exam = await c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, tid).first<any>();
  if (!exam) return c.json({ error: 'Exam not found' }, 404);

  const sectionFilter = exam.section && exam.section !== 'All';
  const studentsQuery = sectionFilter
    ? c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND section = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name, exam.section)
    : c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name);

  const [studentsRes, marksRes, subjectRes] = await Promise.all([
    studentsQuery.all<any>(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND exam_id = ? AND subject = ?').bind(tid, examId, subjectName).all<any>(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(tid, exam.class_name, subjectName).first<any>()
  ]);

  const marksByRoll = new Map<number, any>();
  for (const m of marksRes.results) marksByRoll.set(Number(m.roll), m);

  // Detect duplicate rolls
  const seenRolls = new Set<number>();
  const duplicateRolls: number[] = [];
  for (const s of studentsRes.results) {
    if (seenRolls.has(Number(s.roll))) duplicateRolls.push(Number(s.roll));
    seenRolls.add(Number(s.roll));
  }

  const rows = studentsRes.results.map(s => {
    const m = marksByRoll.get(Number(s.roll));
    return {
      studentId: s.id,
      studentUid: s.student_uid,
      roll: Number(s.roll),
      studentName: s.name,
      section: s.section,
      written: m ? Number(m.written_marks) : 0,
      mcq: m ? Number(m.mcq_marks) : 0,
      practical: m ? Number(m.practical_marks) : 0,
      viva: m ? Number(m.viva_marks) : 0,
      total: m ? Number(m.obtained_marks) : 0,
      grade: m ? m.grade : '-',
      gpa: m ? Number(m.gpa) : 0,
      isAbsent: m ? !!m.is_absent : false,
      isExempted: m ? !!m.is_exempted : false,
      isDraft: m ? !!m.is_draft : true,
      hasEntry: !!m
    };
  });

  const missingCount = rows.filter(r => !r.hasEntry).length;
  return c.json({
    exam,
    subjectConfig: subjectRes || { subject_name: subjectName, full_marks: 100, pass_marks: 33, written_max: 70, mcq_max: 30, practical_max: 0, viva_max: 0, subject_type: 'Compulsory' },
    rows,
    duplicateRolls,
    missingCount
  });
});

// Bulk Spreadsheet Mark Input (Draft or Final Submit + Validation)
examRoutes.post('/:examId/marks-bulk', async (c) => {
  const user = c.get('user');
  const examId = c.req.param('examId');
  const { subjectName, entries, isDraft } = await c.req.json();

  const exam = await c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, user.tenantId).first<any>();
  if (!exam) return c.json({ error: 'Exam not found' }, 404);
  if (exam.is_locked && !isAdminRole(user.role)) return c.json({ error: 'Marks are locked for this exam.' }, 403);

  const [tenant, subjectCfg] = await Promise.all([
    c.env.DB.prepare('SELECT grading_rules_json FROM tenants WHERE id = ?').bind(user.tenantId).first<any>(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ? AND class_name = ? AND subject_name = ?').bind(user.tenantId, exam.class_name, subjectName).first<any>()
  ]);

  const fullMarks = Number(subjectCfg?.full_marks || 100);
  const passMarks = Number(subjectCfg?.pass_marks || 33);
  const rules = parseRules(tenant?.grading_rules_json);

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM exam_marks WHERE tenant_id = ? AND exam_id = ? AND subject = ?').bind(user.tenantId, examId, subjectName)
  ];

  for (const e of entries || []) {
    const w = e.isAbsent || e.isExempted ? 0 : Number(e.written || 0);
    const m = e.isAbsent || e.isExempted ? 0 : Number(e.mcq || 0);
    const p = e.isAbsent || e.isExempted ? 0 : Number(e.practical || 0);
    const v = e.isAbsent || e.isExempted ? 0 : Number(e.viva || 0);
    const total = w + m + p + v;
    if (total > fullMarks) return c.json({ error: `Roll ${e.roll}: Total (${total}) exceeds full marks (${fullMarks})` }, 400);

    const evalRes = e.isAbsent
      ? { grade: 'F', gpa: 0.0 }
      : e.isExempted
      ? { grade: 'EX', gpa: 0.0 }
      : evaluateScore(total, fullMarks, passMarks, rules);

    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO exam_marks (id, tenant_id, exam_id, exam_name, session_year, class_name, section, roll, student_name, subject, written_marks, mcq_marks, practical_marks, viva_marks, obtained_marks, full_marks, grade, gpa, is_absent, is_exempted, is_draft, is_locked, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        crypto.randomUUID(), user.tenantId, examId, exam.exam_name, exam.session_year, exam.class_name, e.section || 'A',
        Number(e.roll), e.studentName, subjectName, w, m, p, v, total, fullMarks, evalRes.grade, evalRes.gpa,
        e.isAbsent ? 1 : 0, e.isExempted ? 1 : 0, isDraft ? 1 : 0, exam.is_locked ? 1 : 0, user.email
      )
    );
  }

  await c.env.DB.batch(stmts);
  await logAudit(c.env.DB, user.tenantId, user.email, isDraft ? 'SAVE_MARKS_DRAFT' : 'SUBMIT_MARKS', `${exam.exam_name} - ${subjectName} (${entries?.length || 0} rows)`);
  return c.json({ success: true, saved: entries?.length || 0 });
});

// Enterprise Result Tabulation Sheet Generator (BD Board Rules + Tie Ranking)
examRoutes.get('/:examId/tabulation', async (c) => {
  const tid = c.get('user').tenantId;
  const examId = c.req.param('examId');
  const [tenant, exam, marksRes, subjectsRes] = await Promise.all([
    c.env.DB.prepare('SELECT name, eiin, address, phone, motto, logo_svg, grading_rules_json, optional_subject_rule FROM tenants WHERE id = ?').bind(tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exams WHERE id = ? AND tenant_id = ?').bind(examId, tid).first<any>(),
    c.env.DB.prepare('SELECT * FROM exam_marks WHERE tenant_id = ? AND exam_id = ? ORDER BY roll ASC').bind(tid, examId).all<any>(),
    c.env.DB.prepare('SELECT * FROM subjects WHERE tenant_id = ?').bind(tid).all<any>()
  ]);
  if (!exam) return c.json({ error: 'Exam not found' }, 404);

  const rules = parseRules(tenant?.grading_rules_json);
  const classSubjects = subjectsRes.results.filter((s: any) => s.class_name === exam.class_name);
  const subjectMeta = new Map<string, any>();
  for (const s of classSubjects) subjectMeta.set(s.subject_name, s);

  // Discover all subjects present in marks or configured
  const subjectNames = Array.from(new Set([
    ...classSubjects.map((s: any) => s.subject_name),
    ...marksRes.results.map((m: any) => m.subject)
  ]));

  const sectionFilter = exam.section && exam.section !== 'All';
  const studentsRes = sectionFilter
    ? await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND section = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name, exam.section).all<any>()
    : await c.env.DB.prepare("SELECT * FROM students WHERE tenant_id = ? AND class_name = ? AND is_deleted = 0 AND status = 'Active' ORDER BY roll ASC").bind(tid, exam.class_name).all<any>();

  const marksByRoll = new Map<number, any[]>();
  for (const m of marksRes.results) {
    const r = Number(m.roll);
    if (!marksByRoll.has(r)) marksByRoll.set(r, []);
    marksByRoll.get(r)!.push(m);
  }

  const rows = studentsRes.results.map((st: any) => {
    const stMarks = marksByRoll.get(Number(st.roll)) || [];
    const subjMap: Record<string, any> = {};
    let totalMarks = 0;
    let compCount = 0;
    let compGpaSum = 0;
    let failedCount = 0;
    let optionalBonus = 0;
    let absentCount = 0;

    for (const sName of subjectNames) {
      const m = stMarks.find((x: any) => x.subject === sName);
      const meta = subjectMeta.get(sName);
      const isOpt = meta?.subject_type === 'Optional';

      if (!m) {
        subjMap[sName] = { entered: false, total: 0, grade: '-', gpa: 0, isOptional: isOpt };
        if (!isOpt) { compCount++; }
        continue;
      }
      if (m.is_exempted) {
        subjMap[sName] = { entered: true, exempted: true, total: 0, grade: 'EX', gpa: 0, isOptional: isOpt };
        continue;
      }
      const gpa = Number(m.gpa);
      const tot = Number(m.obtained_marks);
      totalMarks += tot;
      if (m.is_absent) absentCount++;

      subjMap[sName] = {
        entered: true, written: Number(m.written_marks), mcq: Number(m.mcq_marks),
        practical: Number(m.practical_marks), viva: Number(m.viva_marks),
        total: tot, grade: m.grade, gpa, isAbsent: !!m.is_absent, isOptional: isOpt, failed: m.grade === 'F'
      };

      if (isOpt) {
        if (tenant?.optional_subject_rule !== 'none' && gpa > 2.0) optionalBonus += (gpa - 2.0);
      } else {
        compCount++;
        compGpaSum += gpa;
        if (m.grade === 'F' || m.is_absent) failedCount++;
      }
    }

    let finalGpa = 0;
    if (failedCount === 0 && compCount > 0) {
      finalGpa = Math.min(5.0, Math.round(((compGpaSum + optionalBonus) / compCount) * 100) / 100);
    }
    const letterGrade = failedCount > 0 ? 'F' : gpaToLetter(finalGpa, rules);

    return {
      studentId: st.id, studentUid: st.student_uid, roll: Number(st.roll), name: st.name,
      section: st.section, fatherName: st.father_name, subjects: subjMap,
      totalMarks, failedCount, absentCount, finalGpa, letterGrade,
      status: failedCount > 0 ? 'Fail' : 'Pass', meritPosition: 0
    };
  });

  // Sort for Merit Position with Tie Handling
  const ranked = [...rows].sort((a, b) => {
    if (a.failedCount !== b.failedCount) return a.failedCount - b.failedCount;
    if (b.finalGpa !== a.finalGpa) return b.finalGpa - a.finalGpa;
    return b.totalMarks - a.totalMarks;
  });

  let currentPos = 0;
  ranked.forEach((r, idx) => {
    if (r.status === 'Fail') { r.meritPosition = 0; return; }
    if (idx > 0 && ranked[idx - 1].finalGpa === r.finalGpa && ranked[idx - 1].totalMarks === r.totalMarks) {
      r.meritPosition = ranked[idx - 1].meritPosition;
    } else {
      currentPos = idx + 1;
      r.meritPosition = currentPos;
    }
  });

  const passCount = rows.filter(r => r.status === 'Pass').length;
  const totals = rows.map(r => r.totalMarks);
  const summary = {
    totalStudents: rows.length,
    passCount,
    failCount: rows.length - passCount,
    passPct: rows.length ? Math.round((passCount / rows.length) * 1000) / 10 : 0,
    highestMarks: totals.length ? Math.max(...totals) : 0,
    lowestMarks: totals.length ? Math.min(...totals) : 0,
    avgMarks: totals.length ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : 0
  };

  return c.json({ tenant, exam, subjectNames, rows: ranked, summary });
});

export default examRoutes;
