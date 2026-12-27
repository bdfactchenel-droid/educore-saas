window.EduCoreExamSuite = {
  meta: null, loading: false, err: '', sheet: null, repData: null, grandData: null, permFilterOnly: false,
  f: { className: 'SIX', groupName: 'All', section: 'All', shift: 'All Shifts', subjectName: 'Bangla 1st Paper', examName: 'Annual Examination', year: '2026' },
  grandWeights: [{ examId: '', examName: 'Half Yearly Examination', weight: 40 }, { examId: '', examName: 'Annual Examination', weight: 60 }],

  toast(msg, isErr = false) {
    if (window.EduCoreStudentSuite) return window.EduCoreStudentSuite.toast(msg, isErr);
    alert(msg);
  },

  async ensureMeta() {
    if (!this.meta) {
      this.meta = await window.EC.api('/api/exam-suite/meta');
      const realClasses = Array.from(new Set((this.meta.classes || []).map(c => c.class_name).filter(Boolean)));
      if (realClasses.length && !realClasses.includes(this.f.className)) this.f.className = realClasses[0];
    }
  },

  render(tab) {
    if (this.err) return `<div class="ec-card" style="border-color:#DC2626;color:#B91C1C"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.err='';EduCoreExamSuite.meta=null;window.EC.renderApp()">Retry</button></div>`;
    if (!this.meta) {
      if (!this.loading) { this.loading = true; this.ensureMeta().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); }); }
      return '<div class="ec-card">Loading Examination Suite...</div>';
    }
    if (tab === 'suite_marks') return this.renderMarksInput();
    if (tab === 'suite_delete') return this.renderDeleteSubject();
    if (tab === 'suite_sms' || tab === 'suite_grand_sms') return this.renderExamSms(tab === 'suite_grand_sms');
    if (tab === 'suite_perm') return this.renderPermissions();
    if (tab.startsWith('suite_grand_')) return this.renderGrand(tab);
    if (tab.startsWith('suite_rep_')) return this.renderReports(tab);
    return '';
  },

  banner(title, sub, pill, bg = '#EEF2FF', bd = '#C7D2FE') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:${bg};border-color:${bd};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:16px;color:#0B1F3A">${esc(title)}</h3><small style="color:#475569">${esc(sub)}</small></div>
      ${pill ? `<span style="background:#FFF;border:1px solid ${bd};padding:5px 12px;border-radius:16px;font-weight:700;font-size:12px;color:#0B1F3A">${esc(pill)}</span>` : ''}
    </div>`;
  },

  classOpts(sel) {
    const cls = Array.from(new Set([...(this.meta.classes || []).map(c => c.class_name), 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11'].filter(Boolean)));
    return cls.map(c => `<option ${c === sel ? 'selected' : ''}>${window.EC.esc(c)}</option>`).join('');
  },

  renderMarksInput() {
    const { esc } = window.EC, f = this.f, sh = this.sheet;
    const locked = sh && (sh.exam.is_published || sh.exam.is_locked);
    const subjList = Array.from(new Set(['Bangla 1st Paper', 'Bangla 2nd Paper', 'English 1st Paper', 'English 2nd Paper', 'Mathematics', 'Science', 'ICT', 'Physics', 'Chemistry', 'Biology', ...(this.meta.structures || []).map(s => s.subject_name)]));
    return `
      ${this.banner('Marks Input', 'Record a class marks for one subject and exam', sh ? `${sh.rows.length} students loaded` : 'Pick Class & Click Find', '#ECFDF5', '#A7F3D0')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div><b>Marks Sheet</b><br><small style="color:var(--ec-muted)">Class, subject, exam and year decide which sheet you are filling in</small></div>
          <button class="btn btn-primary" onclick="EduCoreExamSuite.loadMarksSheet()">Find</button>
        </div>
        <div class="ec-grid">
          <div><label>Class *</label><select onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(f.className)}</select></div>
          <div><label>Group</label><select onchange="EduCoreExamSuite.f.groupName=this.value"><option value="All">All</option><option ${f.groupName==='GENERAL'?'selected':''}>GENERAL</option><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
          <div><label>Section</label><select onchange="EduCoreExamSuite.f.section=this.value"><option value="All">All</option><option ${f.section==='A'?'selected':''}>A</option><option>B</option><option>C</option></select></div>
          <div><label>Shift</label><select onchange="EduCoreExamSuite.f.shift=this.value"><option>All Shifts</option><option>Morning</option><option>Day</option></select></div>
          <div><label>Subject *</label><input list="esSubjList" value="${esc(f.subjectName)}" onchange="EduCoreExamSuite.f.subjectName=this.value"><datalist id="esSubjList">${subjList.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
          <div><label>Exam *</label><select onchange="EduCoreExamSuite.f.examName=this.value">${['Annual Examination','Half Yearly Examination','Pre-Test Examination','Test Examination','Model Test','Class Test'].map(x=>`<option ${f.examName===x?'selected':''}>${x}</option>`).join('')}</select></div>
          <div><label>Year *</label><input value="${esc(f.year)}" onchange="EduCoreExamSuite.f.year=this.value"></div>
        </div>
      </div>
      ${sh ? `
        ${locked ? `<div class="ec-card" style="background:#FFFBEB;border-color:#FDE68A;color:#92400E;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><span>🔒 Exam is published — marks are read-only. Set status to Editable to edit marks again.</span><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',0)">Set Editable</button></div>` : `<div style="text-align:right;margin-bottom:10px"><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',1)">Publish & Lock Marks</button></div>`}
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><b>Student Marks</b><br><small style="color:var(--ec-muted)">Type mark per short code; total, grade and GPA follow</small></div>
            <div style="display:flex;gap:6px"><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(true)">Blank</button><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(false)">Print</button>${!locked ? `<button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveMarks()">Save Marks</button>` : ''}</div>
          </div>
          <div id="esErr" style="display:none;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:8px 12px;border-radius:5px;margin-bottom:10px;font-weight:600"></div>
          <div class="ec-table-wrap"><table><thead><tr><th>Student Name</th><th>Student ID</th><th>Class</th><th>Roll</th><th>Subject</th><th>Full</th>${sh.components.map(c=>`<th>${esc(c.component_label)} (${c.full_marks}/${c.pass_marks})</th>`).join('')}<th>Total (${sh.paper.full_marks})</th><th>Grade</th><th>GPA</th><th>Absent</th></tr></thead><tbody>
            ${sh.rows.map((r, i) => `<tr><td><b>${esc(r.studentName)}</b></td><td>${esc(r.studentUid)}</td><td>${esc(r.className)}</td><td>${r.roll}</td><td>${esc(sh.structure.subject_name)}</td><td>${sh.paper.full_marks}</td>
              ${sh.components.map(c => { const v = Number(r.marks?.[c.component_key] || 0); return `<td><input class="sheet-input" data-es-i="${i}" data-es-k="${esc(c.component_key)}" type="number" min="0" max="${c.full_marks}" value="${r.isAbsent ? 0 : v}" ${(locked || r.isAbsent) ? 'disabled' : ''} oninput="EduCoreExamSuite.onCell(${i},'${esc(c.component_key)}',this.value,${c.full_marks},this)"></td>`; }).join('')}
              <td id="es-tot-${i}"><b>${r.isAbsent ? 0 : r.total}</b></td><td id="es-grd-${i}"><span class="badge ${r.isAbsent?'badge-warn':r.grade==='F'?'badge-err':'badge-ok'}">${r.isAbsent ? 'A' : esc(r.grade)}</span></td><td id="es-gpa-${i}">${r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1)}</td>
              <td><input type="checkbox" style="width:auto" ${r.isAbsent ? 'checked' : ''} ${locked ? 'disabled' : ''} onchange="EduCoreExamSuite.onAbs(${i},this.checked)"></td></tr>`).join('') || '<tr><td colspan="12">No active students found in this class/section.</td></tr>'}
          </tbody></table></div>
        </div>` : ''}`;
  },

  renderPermissions() {
    const { esc } = window.EC, allPerms = this.meta.permissions || [];
    const onCnt = allPerms.filter(p => p.is_allowed === 1).length, offCnt = allPerms.length - onCnt;
    const perms = this.permFilterOnly ? allPerms.filter(p => p.class_name === this.f.className) : allPerms;
    return `
      ${this.banner('Exam Report Permission', 'Control which class exams may show their reports', `${allPerms.length} permissions set`, '#F5F3FF', '#DDD6FE')}
      <div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Permission On</div><div class="ec-kpi-val" style="color:#047857">${onCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Permission Off</div><div class="ec-kpi-val" style="color:#B45309">${offCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${allPerms.length}</div></div></div>
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div><b>Set a Permission</b><br><small style="color:var(--ec-muted)">Pick a class, exam and year, then switch its reports on or off</small></div>
          <div style="display:flex;gap:6px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.permFilterOnly=!EduCoreExamSuite.permFilterOnly;window.EC.renderApp()">${this.permFilterOnly?'Show All':'View Current'}</button><button class="btn btn-primary btn-sm" onclick="document.getElementById('permForm').requestSubmit()">Save</button></div>
        </div>
        <form id="permForm" onsubmit="EduCoreExamSuite.savePerm(event)" class="ec-grid">
          <div><label>Class *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(this.f.className)}</select></div>
          <div><label>Exam Name *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
          <div><label>Year *</label><input name="year" value="2026" required></div>
          <div><label>Permission *</label><select name="isAllowed"><option value="1">On</option><option value="0">Off</option></select></div>
        </form>
      </div>
      <div class="ec-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>Report Permission List</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.reloadMeta()">Refresh</button></div>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Class</th><th>Exam</th><th>Year</th><th>Permission</th><th>Updated</th></tr></thead><tbody>
          ${perms.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.class_name)}</b></td><td>${esc(p.exam_name)}</td><td>${esc(p.session_year)}</td><td><span class="badge ${p.is_allowed ? 'badge-ok' : 'badge-warn'}">${p.is_allowed ? 'on' : 'off'}</span></td><td>${esc(p.updated_at)}</td></tr>`).join('') || '<tr><td colspan="6">No permissions recorded yet.</td></tr>'}
        </tbody></table></div>
      </div>`;
  },

  renderDeleteSubject() {
    return `${this.banner('Exam Delete By Subject Wise', 'Safely remove entered marks of a specific subject', 'Audit Logged', '#FEF2F2', '#FECACA')}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.deleteSubjectMarks(event)" class="ec-grid">
        <div><label>Class *</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam Name *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>Year *</label><input name="year" value="2026" required></div>
        <div><label>Subject Name *</label><input name="subjectName" required placeholder="Bangla 1st Paper"></div>
        <div style="display:flex;align-items:end"><button class="btn btn-danger" type="submit">Delete Subject Marks</button></div>
      </form></div>`;
  },

  renderExamSms(isGrand) {
    return `${this.banner(isGrand ? 'Grand Exam SMS Send' : 'Exam SMS', 'Send result or exam alerts to guardians', `SMS Balance: ${this.meta.tenant?.sms_balance || 0}`)}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.sendSms(event)"><div class="ec-grid">
        <div><label>Class</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam Name</label><input name="examName" value="${isGrand ? 'Grand Final 2026' : 'Annual Examination'}" required></div>
        <div><label>Audience</label><select name="audience"><option>All Students</option><option>Passed Only</option><option>Failed Only</option><option>Absent Only</option></select></div>
      </div><label>SMS Message</label><textarea name="customText" rows="3" required>Dear Guardian, Examination result for your child has been published.</textarea><button class="btn btn-primary" style="margin-top:8px" type="submit">Send Exam SMS</button></form></div>`;
  },

  renderGrand(tab) {
    const { esc } = window.EC, cfgs = this.meta.grandConfigs || [], gd = this.grandData;
    if (tab === 'suite_grand_setup') {
      return `${this.banner('Setup Grand Final', 'Combine multiple exams with weightage (%)', `${cfgs.length} setups`)}
        <div class="ec-card"><div class="ec-grid"><div><label>Class</label><select id="gfCls">${this.classOpts(this.f.className)}</select></div><div><label>Year</label><input id="gfYear" value="2026"></div><div><label>Title</label><input id="gfTitle" value="Grand Final 2026"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0"><b>Included Exams & Weight (%)</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.grandWeights.push({examId:'',examName:'',weight:20});window.EC.renderApp()">+ Add Exam</button></div>
          ${this.grandWeights.map((w, i) => `<div class="ec-grid" style="margin-top:6px"><div><label>Select Exam</label><select onchange="EduCoreExamSuite.grandWeights[${i}].examId=this.value;EduCoreExamSuite.grandWeights[${i}].examName=this.options[this.selectedIndex].text"><option value="">-- Pick Exam --</option>${this.meta.exams.map(e=>`<option value="${e.id}" ${w.examId===e.id?'selected':''}>${esc(e.exam_name)} (${esc(e.class_name)})</option>`).join('')}</select></div><div><label>Weight (%)</label><input type="number" value="${w.weight}" onchange="EduCoreExamSuite.grandWeights[${i}].weight=Number(this.value)"></div></div>`).join('')}
          <button class="btn btn-primary" style="margin-top:8px" onclick="EduCoreExamSuite.saveGrandSetup()">Save Grand Setup</button></div>`;
    }
    if (tab === 'suite_grand_process') {
      return `${this.banner('Grand Final Process', 'Calculate combined marks, GPA & merit positions', 'One-Click Engine')}
        <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>Title</th><th>Class</th><th>Year</th><th>Action</th></tr></thead><tbody>
          ${cfgs.map(c => `<tr><td><b>${esc(c.grand_name)}</b></td><td>${esc(c.class_name)}</td><td>${esc(c.session_year)}</td><td><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.processGrand('${c.id}')">Process Now</button></td></tr>`).join('') || '<tr><td colspan="4">Configure Setup Grand first.</td></tr>'}
        </tbody></table></div></div>`;
    }
    return `${this.banner('Grand Final Reports', 'Merit, Fail, Pass/Fail %, Progress & Tabulation', gd ? `${gd.rows.length} students` : 'Load Results')}
      <div class="ec-card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="gfPick" style="width:auto">${cfgs.map(c=>`<option value="${c.id}">${esc(c.grand_name)} (${esc(c.class_name)})</option>`).join('') || '<option value="">No Grand Setup yet</option>'}</select><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadGrandResults()">Load Report</button>${gd ? `<button class="btn btn-outline btn-sm" onclick="window.print()">Print</button>` : ''}</div>
      ${gd ? this.renderGrandView(tab, gd) : ''}`;
  },

  renderGrandView(tab, gd) {
    const { esc } = window.EC;
    if (tab === 'suite_grand_pct') return `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${gd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Passed</div><div class="ec-kpi-val" style="color:#047857">${gd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Failed</div><div class="ec-kpi-val" style="color:#B91C1C">${gd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${gd.summary.passPct}%</div></div></div>`;
    let rows = gd.rows; if (tab === 'suite_grand_merit') rows = rows.filter(r => r.status === 'Pass'); if (tab === 'suite_grand_fail') rows = rows.filter(r => r.status === 'Fail');
    const subjIds = Object.keys(gd.rows[0]?.subjects || {});
    if (tab === 'suite_grand_progress') {
      return `<div class="ec-card" id="printZone">${rows.map(r => `<div style="border:1px solid #CBD5E1;padding:12px;margin-bottom:12px;page-break-inside:avoid"><b>Roll ${r.roll} | ${esc(r.student_name)}</b> — GPA: <b>${Number(r.final_gpa).toFixed(2)}</b> (${esc(r.letter_grade)}) | Merit: ${r.merit_position || '-'}<table style="margin-top:6px"><thead><tr><th>Subject</th><th>Exams Breakdown</th><th>Weighted Total</th><th>Grade</th></tr></thead><tbody>${subjIds.map(id=>{const s=r.subjects[id];return `<tr><td>${esc(s.name)}</td><td><small>${Object.entries(s.examBreakdown||{}).map(([k,v])=>`${esc(k)}: ${v}`).join(' | ')}</small></td><td><b>${s.total}</b></td><td>${esc(s.grade)}</td></tr>`;}).join('')}</tbody></table></div>`).join('')}</div>`;
    }
    return `<div class="ec-card" id="printZone"><div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab==='suite_grand_tab'?subjIds.map(id=>`<th>${esc(gd.rows[0].subjects[id].name)}</th>`).join(''):''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.merit_position || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.student_name)}</b></td>${tab==='suite_grand_tab'?subjIds.map(id=>`<td>${r.subjects[id]?.total??'-'} (${esc(r.subjects[id]?.grade||'-')})</td>`).join(''):''}<td><b>${r.total_marks}</b></td><td><b>${Number(r.final_gpa).toFixed(2)}</b></td><td>${esc(r.letter_grade)}</td><td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.status)}</span></td></tr>`).join('')}
    </tbody></table></div></div>`;
  },

  renderReports(tab) {
    const { esc } = window.EC, f = this.f, rd = this.repData;
    const titles = { suite_rep_single:'Single Mark Sheet', suite_rep_tab1:'Tabulation [Format-1]', suite_rep_tab2:'Tabulation [Format-2] (CQ/MCQ Split)', suite_rep_tab3:'Tabulation [Format-3] (Detailed GPA)', suite_rep_tab4:'Tabulation [Format-4] (A4 Landscape)', suite_rep_merit:'Merit List', suite_rep_pf:'List of Pass-Fail', suite_rep_unassigned:'List of Unassigned Subjects', suite_rep_pct:'List of Pass/Fail Percentage', suite_rep_subj:'Subject Wise Pass/Fail', suite_rep_grade:'List of Grade Info' };
    return `${this.banner(titles[tab] || 'Exam Report', 'Official Board-Standard Examination Reports', rd ? `${rd.rows.length} students` : 'Filter & Generate')}
      <div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
        <div><label>Class</label><select onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(f.className)}</select></div>
        <div><label>Exam</label><select onchange="EduCoreExamSuite.f.examName=this.value"><option ${f.examName==='Annual Examination'?'selected':''}>Annual Examination</option><option ${f.examName==='Half Yearly Examination'?'selected':''}>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>Year</label><input style="width:85px" value="${esc(f.year)}" onchange="EduCoreExamSuite.f.year=this.value"></div>
        <div><label>Section</label><input style="width:75px" value="${esc(f.section)}" onchange="EduCoreExamSuite.f.section=this.value"></div>
        <button class="btn btn-primary" onclick="EduCoreExamSuite.loadReport()">Generate Report</button>${rd ? `<button class="btn btn-outline" onclick="window.print()">Print / PDF</button>` : ''}
      </div>
      ${rd ? `<div class="ec-card" id="printZone">${this.renderReportBody(tab, rd)}</div>` : ''}`;
  },

  renderReportBody(tab, rd) {
    const { esc } = window.EC, t = rd.tenant;
    const hdr = `<div style="text-align:center;border-bottom:2px solid #0B1F3A;padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} • ${esc(rd.exam.exam_name)} (${esc(rd.exam.class_name)} - ${esc(rd.exam.session_year)})</small></div>`;
    if (tab === 'suite_rep_unassigned') return hdr + `<table><thead><tr><th>Roll</th><th>Student</th><th>Unassigned Subject</th></tr></thead><tbody>${rd.unassigned.map(u=>`<tr><td>${u.roll}</td><td>${esc(u.studentName)}</td><td>${esc(u.subject)}</td></tr>`).join('') || '<tr><td colspan="3">All subjects assigned!</td></tr>'}</tbody></table>`;
    if (tab === 'suite_rep_pct') return hdr + `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${rd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass</div><div class="ec-kpi-val" style="color:#047857">${rd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Fail</div><div class="ec-kpi-val" style="color:#B91C1C">${rd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Absent</div><div class="ec-kpi-val">${rd.summary.absCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${rd.summary.passPct}%</div></div></div>`;
    if (tab === 'suite_rep_subj') return hdr + `<table><thead><tr><th>Subject</th><th>Appeared</th><th>Passed</th><th>Failed</th><th>Absent</th><th>Highest</th><th>Average</th><th>Pass %</th></tr></thead><tbody>${rd.subjectStats.map(s=>`<tr><td><b>${esc(s.subject)}</b></td><td>${s.total}</td><td>${s.pass}</td><td>${s.fail}</td><td>${s.absent}</td><td>${s.highest}</td><td>${s.avg}</td><td><b>${s.passPct}%</b></td></tr>`).join('')}</tbody></table>`;
    if (tab === 'suite_rep_grade') return hdr + `<table><thead><tr><th>Letter Grade</th><th>A+</th><th>A</th><th>A-</th><th>B</th><th>C</th><th>D</th><th>F</th><th>Absent (A)</th></tr></thead><tbody><tr><td><b>Student Count</b></td><td>${rd.gradeCounts['A+']}</td><td>${rd.gradeCounts.A}</td><td>${rd.gradeCounts['A-']}</td><td>${rd.gradeCounts.B}</td><td>${rd.gradeCounts.C}</td><td>${rd.gradeCounts.D}</td><td>${rd.gradeCounts.F}</td><td>${rd.gradeCounts.A_ABS}</td></tr></tbody></table>`;
    if (tab === 'suite_rep_single') return hdr + rd.rows.map(r => `<div style="border:1px solid #CBD5E1;padding:14px;margin-bottom:14px;page-break-inside:avoid"><b>Roll: ${r.roll} | ${esc(r.name)}</b> (GPA: <b>${r.finalGpa.toFixed(2)}</b>, Grade: <b>${esc(r.letterGrade)}</b>, Merit: ${r.meritPosition || '-'})<table style="margin-top:6px"><thead><tr><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th><th>Status</th></tr></thead><tbody>${rd.subjects.map(s=>{const x=r.subjects[s.id];return `<tr><td>${esc(s.subject_name)}</td><td>${x?.status==='Absent'?'A':(x?.total??'-')}</td><td>${esc(x?.grade||'-')}</td><td>${x?.gpa??'-'}</td><td>${esc(x?.failReason||x?.status||'-')}</td></tr>`;}).join('')}</tbody></table></div>`).join('');
    let rows = rd.rows; if (tab === 'suite_rep_merit') rows = rows.filter(r => r.status === 'Pass');
    const isSplit = tab === 'suite_rep_tab2', isGpa = tab === 'suite_rep_tab3', isLand = tab === 'suite_rep_tab4';
    return (isLand ? `<style>@page{size:A4 landscape;margin:8mm}</style>` : '') + hdr + `<div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>`<th>${esc(s.subject_name)}</th>`).join(''):''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.meritPosition || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.name)}</b></td>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>{const x=r.subjects[s.id];if(!x||!x.entered)return '<td>-</td>';if(x.status==='Absent')return '<td style="color:#B45309;font-weight:700">A</td>';const sp=isSplit?`<br><small>${Object.values(x.comps||{}).map(c=>`${c.label}:${c.marks}`).join(' ')}</small>`:isGpa?`<br><small>GPA:${Number(x.gpa).toFixed(1)}</small>`:'';return `<td style="${x.status==='Fail'?'color:#B91C1C;background:#FEF2F2':''}"><b>${x.total}</b> (${esc(x.grade)})${sp}</td>`;}).join(''):''}<td><b>${r.totalMarks}</b></td><td><b>${r.finalGpa.toFixed(2)}</b></td><td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.letterGrade)}</span></td><td>${esc(r.status)}</td></tr>`).join('')}
    </tbody></table></div>`;
  },

  async reloadMeta() { try { this.meta = null; await this.ensureMeta(); this.toast('Refreshed!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async loadMarksSheet() { try { this.sheet = await window.EC.api('/api/exam-suite/marks-sheet', { method: 'POST', body: JSON.stringify(this.f) }); this.toast(`Loaded ${this.sheet.rows.length} students`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  onCell(i, key, val, max, el) {
    const r = this.sheet.rows[i]; if (!r.marks) r.marks = {}; r.marks[key] = Number(val);
    const errBox = document.getElementById('esErr');
    if (Number(val) > max || Number(val) < 0) { el.classList.add('invalid'); errBox.style.display = 'block'; errBox.textContent = `Roll ${r.roll}: ${key} must be between 0 and ${max}`; return; }
    el.classList.remove('invalid'); errBox.style.display = 'none';
    let tot = 0, failed = false;
    for (const c of this.sheet.components) { const m = Number(r.marks[c.component_key] || 0); tot += m; if (c.is_required && m < Number(c.pass_marks)) failed = true; }
    r.total = tot; const pct = (tot / Number(this.sheet.paper.full_marks)) * 100;
    const sc = [[80,'A+',5],[70,'A',4],[60,'A-',3.5],[50,'B',3],[40,'C',2],[33,'D',1]].find(x => pct >= x[0]);
    const g = (failed || tot < Number(this.sheet.paper.pass_marks) || !sc) ? ['F', 0] : [sc[1], sc[2]];
    r.grade = g[0]; r.gpa = g[1];
    document.getElementById('es-tot-' + i).innerHTML = `<b>${tot}</b>`;
    document.getElementById('es-grd-' + i).innerHTML = `<span class="badge ${r.grade==='F'?'badge-err':'badge-ok'}">${r.grade}</span>`;
    document.getElementById('es-gpa-' + i).textContent = Number(r.gpa).toFixed(1);
  },
  onAbs(i, ck) { this.sheet.rows[i].isAbsent = ck; window.EC.renderApp(); },
  async saveMarks() {
    try {
      const invalid = document.querySelector('#esErr')?.style.display === 'block';
      if (invalid) return this.toast('Fix highlighted invalid marks before saving!', true);
      const r = await window.EC.api('/api/exam-suite/save-marks', { method: 'POST', body: JSON.stringify({ examId: this.sheet.exam.id, structureId: this.sheet.structure.id, paperId: this.sheet.paper.id, year: this.f.year, rows: this.sheet.rows }) });
      this.toast(`Saved marks for ${r.saved} students!`); await this.loadMarksSheet();
    } catch (e) { this.toast(e.message, true); }
  },
  async toggleLock(id, isPublished) { try { await window.EC.api('/api/exam-suite/exam-status/' + id, { method: 'PATCH', body: JSON.stringify({ isPublished }) }); this.toast(isPublished ? 'Published & Locked' : 'Now Editable'); await this.loadMarksSheet(); } catch (e) { this.toast(e.message, true); } },
  printSheet(blank) {
    const { esc, S } = window.EC, sh = this.sheet;
    S.printHtml = `<div id="printZone"><h3>${esc(sh.structure.subject_name)} — ${esc(sh.exam.exam_name)} (${esc(sh.exam.class_name)})</h3><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th>${sh.components.map(c=>`<th>${esc(c.component_label)}</th>`).join('')}<th>Total</th><th>Grade</th></tr></thead><tbody>${sh.rows.map(r=>`<tr><td>${r.roll}</td><td>${esc(r.studentUid)}</td><td>${esc(r.studentName)}</td>${sh.components.map(c=>`<td>${blank?'':(r.isAbsent?'A':(r.marks[c.component_key]||0))}</td>`).join('')}<td>${blank?'':r.total}</td><td>${blank?'':(r.isAbsent?'A':r.grade)}</td></tr>`).join('')}</tbody></table></div>`;
    window.EC.renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  async savePerm(e) { e.preventDefault(); try { const fd = Object.fromEntries(new FormData(e.target)); await window.EC.api('/api/exam-suite/permissions', { method: 'POST', body: JSON.stringify({ ...fd, isAllowed: Number(fd.isAllowed) }) }); this.meta = null; await this.ensureMeta(); this.toast('Permission Saved!'); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async deleteSubjectMarks(e) { e.preventDefault(); try { if (!confirm('Delete all marks for this subject?')) return; const r = await window.EC.api('/api/exam-suite/delete-subject-marks', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.toast(`Deleted ${r.deletedEntries} entries!`); } catch (err) { this.toast(err.message, true); } },
  async sendSms(e) { e.preventDefault(); try { const r = await window.EC.api('/api/exam-suite/send-sms', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.meta = null; await this.ensureMeta(); this.toast(`Sent to ${r.sent} recipients!`); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async loadReport() { try { this.repData = await window.EC.api('/api/exam-suite/report', { method: 'POST', body: JSON.stringify(this.f) }); this.toast('Report Generated!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async saveGrandSetup() { try { await window.EC.api('/api/exam-suite/grand/setup', { method: 'POST', body: JSON.stringify({ className: document.getElementById('gfCls').value, year: document.getElementById('gfYear').value, grandName: document.getElementById('gfTitle').value, examWeights: this.grandWeights.filter(w => w.examId) }) }); this.meta = null; await this.ensureMeta(); this.toast('Grand Setup Saved!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async processGrand(configId) { try { const r = await window.EC.api('/api/exam-suite/grand/process', { method: 'POST', body: JSON.stringify({ configId }) }); this.toast(`Processed ${r.processed} students!`); } catch (e) { this.toast(e.message, true); } },
  async loadGrandResults() { try { const id = document.getElementById('gfPick').value; if (!id) return this.toast('Create Setup Grand first', true); this.grandData = await window.EC.api(`/api/exam-suite/grand/${id}/results`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } }
};
