window.EduCoreExams = {
  state: {
    selectedExamId: '',
    selectedSubject: '',
    sheet: null,
    tabulation: null,
    showSplitCols: true,
    dirty: false,
    autoSaveTimer: null
  },

  renderExamsModule() {
    const { S, esc } = window.EC;
    const d = S.data;
    const st = this.state;
    if (!st.selectedExamId && d.exams.length) st.selectedExamId = d.exams[0].id;
    const activeExam = d.exams.find(e => e.id === st.selectedExamId);
    const classSubjects = activeExam
      ? d.subjects.filter(sb => sb.class_name === activeExam.class_name)
      : d.subjects;

    if (activeExam && !st.selectedSubject && classSubjects.length) {
      st.selectedSubject = classSubjects[0].subject_name;
    }

    return `
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <h3>1. Subject & Exam Configuration</h3>
          <span class="badge badge-ok">BD GPA Engine Active (${esc(d.tenant.optional_subject_rule || 'above_2_gpa')})</span>
        </div>
        <div class="ec-grid">
          <form onsubmit="EduCoreExams.addSubject(event)" style="border:1px solid var(--ec-border);padding:12px;border-radius:6px">
            <h4 style="margin-bottom:8px">Add Subject (Compulsory / Optional)</h4>
            <div class="ec-grid">
              <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option><option>Class 12</option></select></div>
              <div><label>Subject Name</label><input name="subjectName" required placeholder="e.g. Mathematics"></div>
              <div><label>Type</label><select name="subjectType"><option>Compulsory</option><option>Optional</option></select></div>
              <div><label>Full Marks</label><input name="fullMarks" type="number" value="100" required></div>
              <div><label>Pass Marks</label><input name="passMarks" type="number" value="33" required></div>
              <div><label>Written Max</label><input name="writtenMax" type="number" value="70"></div>
              <div><label>MCQ Max</label><input name="mcqMax" type="number" value="30"></div>
              <div><label>Practical Max</label><input name="practicalMax" type="number" value="0"></div>
            </div>
            <button class="btn btn-outline btn-sm" type="submit">+ Add Subject</button>
          </form>

          <form onsubmit="EduCoreExams.createExam(event)" style="border:1px solid var(--ec-border);padding:12px;border-radius:6px">
            <h4 style="margin-bottom:8px">Create Examination</h4>
            <div class="ec-grid">
              <div><label>Exam Name</label><input name="examName" required placeholder="Annual Exam 2026"></div>
              <div><label>Exam Type</label><select name="examType">
                <option>Half Yearly Examination</option><option>Annual Examination</option><option>Class Test</option>
                <option>Weekly Test</option><option>Monthly Test</option><option>Model Test</option>
                <option>Pre-Test</option><option>Test Examination</option><option>Practical Examination</option><option>Board Examination</option>
              </select></div>
              <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option><option>Class 12</option></select></div>
              <div><label>Section</label><input name="section" value="All"></div>
              <div><label>Session</label><input name="sessionYear" value="${esc(d.tenant.academic_session || '2026')}"></div>
              <div><label>Start Date</label><input name="startDate" type="date"></div>
            </div>
            <button class="btn btn-primary btn-sm" type="submit">+ Create Exam</button>
          </form>
        </div>

        <div class="ec-table-wrap" style="margin-top:12px">
          <table><thead><tr><th>Exam</th><th>Type</th><th>Class</th><th>Session</th><th>Marks Lock</th><th>Public Result</th><th>Actions</th></tr></thead><tbody>
            ${d.exams.map(ex => `<tr>
              <td><b>${esc(ex.exam_name)}</b></td><td>${esc(ex.exam_type)}</td><td>${esc(ex.class_name)} (${esc(ex.section)})</td><td>${esc(ex.session_year)}</td>
              <td><button class="btn btn-sm ${ex.is_locked ? 'btn-danger' : 'btn-outline'}" onclick="EduCoreExams.toggleExamState('${ex.id}', ${ex.is_locked ? 0 : 1}, null)">${ex.is_locked ? 'Locked' : 'Unlocked'}</button></td>
              <td><button class="btn btn-sm ${ex.is_published ? 'btn-success' : 'btn-outline'}" onclick="EduCoreExams.toggleExamState('${ex.id}', null, ${ex.is_published ? 0 : 1})">${ex.is_published ? 'Published' : 'Hidden'}</button></td>
              <td>
                <button class="btn btn-primary btn-sm" onclick="EduCoreExams.openMarkSheet('${ex.id}')">Mark Entry</button>
                <button class="btn btn-outline btn-sm" onclick="EduCoreExams.loadTabulation('${ex.id}')">Tabulation Sheet</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="7">No exams created yet. Create an exam above.</td></tr>'}
          </tbody></table>
        </div>
      </div>

      ${activeExam ? this.renderSpreadsheetSection(activeExam, classSubjects) : ''}
      ${st.tabulation ? this.renderTabulationSection() : ''}
    `;
  },

  renderSpreadsheetSection(exam, classSubjects) {
    const { esc } = window.EC;
    const st = this.state;
    const sh = st.sheet;

    return `
      <div class="ec-card" id="markEntryCard">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div>
            <h3>2. Spreadsheet Mark Input — ${esc(exam.exam_name)} (${esc(exam.class_name)})</h3>
            <small style="color:var(--ec-muted)">Use <b>Tab</b> or <b>Enter</b> to move rapidly across cells. ${st.dirty ? '<span style="color:#B45309;font-weight:700">Unsaved changes (Auto-saves every 20s)</span>' : ''}</small>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select style="width:auto" onchange="EduCoreExams.state.selectedSubject=this.value;EduCoreExams.fetchSheet()">
              ${classSubjects.map(sb => `<option value="${esc(sb.subject_name)}" ${sb.subject_name===st.selectedSubject?'selected':''}>${esc(sb.subject_name)} (${sb.subject_type})</option>`).join('')}
              ${!classSubjects.length ? '<option value="">Add a subject above first</option>' : ''}
            </select>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExams.fetchSheet()">Load Sheet</button>
            ${sh ? `<button class="btn btn-outline btn-sm" onclick="EduCoreExams.exportSheetCsv()">Export CSV</button>` : ''}
          </div>
        </div>

        ${sh ? `
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px;font-size:12px">
            <span>Full: <b>${sh.subjectConfig.full_marks}</b> | Pass: <b>${sh.subjectConfig.pass_marks}</b></span>
            <span>Missing Marks: <b style="color:${sh.missingCount?'#B45309':'#047857'}">${sh.missingCount}</b></span>
            ${sh.duplicateRolls.length ? `<span class="badge badge-err">Duplicate Rolls Detected: ${sh.duplicateRolls.join(', ')}</span>` : ''}
          </div>
          <div class="ec-table-wrap">
            <table id="markGridTable">
              <thead><tr><th>Roll</th><th>ID</th><th>Student Name</th><th>Written (${sh.subjectConfig.written_max})</th><th>MCQ (${sh.subjectConfig.mcq_max})</th><th>Pract (${sh.subjectConfig.practical_max})</th><th>Viva (${sh.subjectConfig.viva_max})</th><th>Total</th><th>Grade</th><th>GPA</th><th>Abs</th><th>Exm</th></tr></thead>
              <tbody>
                ${sh.rows.map((r, i) => `
                  <tr data-row="${i}">
                    <td><b>${r.roll}</b></td>
                    <td>${esc(r.studentUid)}</td>
                    <td>${esc(r.studentName)}</td>
                    <td><input class="sheet-input" data-col="written" data-i="${i}" type="number" min="0" value="${r.written}" ${r.isAbsent||r.isExempted?'disabled':''} oninput="EduCoreExams.onCellChange(${i},'written',this.value)" onkeydown="EduCoreExams.onKeyNav(event,${i},'written')"></td>
                    <td><input class="sheet-input" data-col="mcq" data-i="${i}" type="number" min="0" value="${r.mcq}" ${r.isAbsent||r.isExempted?'disabled':''} oninput="EduCoreExams.onCellChange(${i},'mcq',this.value)" onkeydown="EduCoreExams.onKeyNav(event,${i},'mcq')"></td>
                    <td><input class="sheet-input" data-col="practical" data-i="${i}" type="number" min="0" value="${r.practical}" ${r.isAbsent||r.isExempted?'disabled':''} oninput="EduCoreExams.onCellChange(${i},'practical',this.value)" onkeydown="EduCoreExams.onKeyNav(event,${i},'practical')"></td>
                    <td><input class="sheet-input" data-col="viva" data-i="${i}" type="number" min="0" value="${r.viva}" ${r.isAbsent||r.isExempted?'disabled':''} oninput="EduCoreExams.onCellChange(${i},'viva',this.value)" onkeydown="EduCoreExams.onKeyNav(event,${i},'viva')"></td>
                    <td id="tot-${i}" style="font-weight:700;${r.total>sh.subjectConfig.full_marks?'color:red':''}">${r.total}</td>
                    <td id="grd-${i}"><span class="badge ${r.grade==='F'?'badge-err':'badge-ok'}">${esc(r.grade)}</span></td>
                    <td id="gpa-${i}">${Number(r.gpa).toFixed(2)}</td>
                    <td><input type="checkbox" ${r.isAbsent?'checked':''} onchange="EduCoreExams.onFlagChange(${i},'isAbsent',this.checked)"></td>
                    <td><input type="checkbox" ${r.isExempted?'checked':''} onchange="EduCoreExams.onFlagChange(${i},'isExempted',this.checked)"></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:10px">
            <div>
              <input type="file" id="csvMarkFile" accept=".csv" style="width:auto;display:inline-block" onchange="EduCoreExams.importSheetCsv(event)">
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-outline" onclick="EduCoreExams.submitMarks(true)">Save Draft</button>
              <button class="btn btn-primary" onclick="EduCoreExams.submitMarks(false)">Final Submit Marks</button>
            </div>
          </div>
        ` : '<p style="color:var(--ec-muted)">Select a subject and click Load Sheet to enter marks.</p>'}
      </div>`;
  },

  renderTabulationSection() {
    const { esc } = window.EC;
    const tb = this.state.tabulation;
    const s = tb.summary;
    const split = this.state.showSplitCols;

    return `
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <h3>3. Result Tabulation Sheet (A4 Landscape Ready)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-outline btn-sm" onclick="EduCoreExams.state.showSplitCols=!EduCoreExams.state.showSplitCols;window.EC.renderApp()">${split ? 'Compact View' : 'Show W/M/P Split'}</button>
            <button class="btn btn-outline btn-sm" onclick="EduCoreExams.exportTabulationCsv()">Export Excel (CSV)</button>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExams.printTabulation()">Print A4 Landscape</button>
          </div>
        </div>

        <div class="ec-kpi-grid">
          <div class="ec-card" style="margin:0"><div class="ec-kpi-label">Total Students</div><div class="ec-kpi-val">${s.totalStudents}</div></div>
          <div class="ec-card" style="margin:0"><div class="ec-kpi-label">Pass / Fail</div><div class="ec-kpi-val">${s.passCount} / ${s.failCount}</div><div class="ec-kpi-sub">Pass Rate: ${s.passPct}%</div></div>
          <div class="ec-card" style="margin:0"><div class="ec-kpi-label">Highest / Lowest</div><div class="ec-kpi-val">${s.highestMarks} / ${s.lowestMarks}</div><div class="ec-kpi-sub">Average: ${s.avgMarks}</div></div>
        </div>

        <div class="ec-table-wrap" style="margin-top:12px">
          <table id="tabulationTable">
            <thead>
              <tr>
                <th>Pos</th><th>Roll</th><th>Student Name</th>
                ${tb.subjectNames.map(sn => `<th>${esc(sn)}</th>`).join('')}
                <th>Total</th><th>GPA</th><th>Grade</th><th>Status</th><th>Report</th>
              </tr>
            </thead>
            <tbody>
              ${tb.rows.map(r => `
                <tr>
                  <td><b>${r.meritPosition > 0 ? r.meritPosition : '-'}</b></td>
                  <td>${r.roll}</td>
                  <td><b>${esc(r.name)}</b></td>
                  ${tb.subjectNames.map(sn => {
                    const m = r.subjects[sn];
                    if (!m || !m.entered) return '<td style="color:#94A3B8">-</td>';
                    if (m.exempted) return '<td>EX</td>';
                    const detail = split ? `<br><small style="color:#64748B">${m.written}+${m.mcq}${m.practical?'+'+m.practical:''}</small>` : '';
                    return `<td style="${m.failed?'background:#FEF2F2;color:#B91C1C':''}"><b>${m.total}</b> (${esc(m.grade)})${detail}</td>`;
                  }).join('')}
                  <td><b>${r.totalMarks}</b></td>
                  <td><b>${r.finalGpa.toFixed(2)}</b></td>
                  <td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.letterGrade)}</span></td>
                  <td>${esc(r.status)}</td>
                  <td><button class="btn btn-outline btn-sm" onclick="EduCoreExams.printMarksheet(${r.roll})">Marksheet</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  async addSubject(e) {
    e.preventDefault();
    await window.EC.api('/api/exams/subjects', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    alert('Subject added!');
    await window.EC.refreshData();
  },

  async createExam(e) {
    e.preventDefault();
    const res = await window.EC.api('/api/exams/create', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    this.state.selectedExamId = res.id;
    this.state.selectedSubject = '';
    await window.EC.refreshData();
  },

  async toggleExamState(examId, isLocked, isPublished) {
    await window.EC.api(`/api/exams/${examId}/state`, { method: 'PATCH', body: JSON.stringify({ isLocked, isPublished }) });
    await window.EC.refreshData();
  },

  async openMarkSheet(examId) {
    this.state.selectedExamId = examId;
    const ex = window.EC.S.data.exams.find(x => x.id === examId);
    const subjs = window.EC.S.data.subjects.filter(s => s.class_name === ex?.class_name);
    if (subjs.length) this.state.selectedSubject = subjs[0].subject_name;
    await this.fetchSheet();
  },

  async fetchSheet() {
    if (!this.state.selectedExamId || !this.state.selectedSubject) return alert('Select exam & subject');
    this.state.sheet = await window.EC.api(`/api/exams/${this.state.selectedExamId}/sheet?subject=${encodeURIComponent(this.state.selectedSubject)}`);
    this.state.dirty = false;
    window.EC.renderApp();
  },

  onKeyNav(e, rowIdx, col) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const next = document.querySelector(`input[data-col="${col}"][data-i="${rowIdx + 1}"]`);
      if (next) { next.focus(); next.select(); }
    }
  },

  onCellChange(i, field, val) {
    const sh = this.state.sheet;
    const r = sh.rows[i];
    r[field] = Number(val || 0);
    r.total = Number(r.written) + Number(r.mcq) + Number(r.practical) + Number(r.viva);
    const full = Number(sh.subjectConfig.full_marks || 100);
    const pass = Number(sh.subjectConfig.pass_marks || 33);
    const pct = full > 0 ? (r.total / full) * 100 : 0;
    const rules = JSON.parse(window.EC.S.data.tenant.grading_rules_json || '[]');
    let evalRes = { grade: 'F', gpa: 0 };
    if (r.total >= pass && rules.length) {
      const match = [...rules].sort((a,b) => b.min - a.min).find(x => pct >= x.min && pct <= x.max);
      if (match) evalRes = match;
    }
    r.grade = evalRes.grade;
    r.gpa = evalRes.gpa;

    const totEl = document.getElementById('tot-' + i);
    const grdEl = document.getElementById('grd-' + i);
    const gpaEl = document.getElementById('gpa-' + i);
    if (totEl) { totEl.textContent = r.total; totEl.style.color = r.total > full ? 'red' : ''; }
    if (grdEl) grdEl.innerHTML = `<span class="badge ${r.grade==='F'?'badge-err':'badge-ok'}">${r.grade}</span>`;
    if (gpaEl) gpaEl.textContent = Number(r.gpa).toFixed(2);

    this.state.dirty = true;
    clearTimeout(this.state.autoSaveTimer);
    this.state.autoSaveTimer = setTimeout(() => { if (this.state.dirty) this.submitMarks(true, true); }, 20000);
  },

  onFlagChange(i, flag, checked) {
    const r = this.state.sheet.rows[i];
    r[flag] = checked;
    if (checked) { r.written = 0; r.mcq = 0; r.practical = 0; r.viva = 0; r.total = 0; r.grade = flag === 'isAbsent' ? 'F' : 'EX'; r.gpa = 0; }
    this.state.dirty = true;
    window.EC.renderApp();
  },

  async submitMarks(isDraft, silent = false) {
    const sh = this.state.sheet;
    await window.EC.api(`/api/exams/${this.state.selectedExamId}/marks-bulk`, {
      method: 'POST',
      body: JSON.stringify({ subjectName: this.state.selectedSubject, entries: sh.rows, isDraft })
    });
    this.state.dirty = false;
    if (!silent) { alert(isDraft ? 'Draft saved!' : 'Final marks submitted!'); await this.fetchSheet(); }
  },

  exportSheetCsv() {
    const sh = this.state.sheet;
    const lines = ['Roll,Name,Written,MCQ,Practical,Viva,Total,Grade,GPA', ...sh.rows.map(r => `${r.roll},"${r.studentName}",${r.written},${r.mcq},${r.practical},${r.viva},${r.total},${r.grade},${r.gpa}`)];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    a.download = `${this.state.selectedSubject}-marks.csv`; a.click();
  },

  importSheetCsv(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result).trim().split('\n').slice(1);
      for (const line of lines) {
        const [roll, , w, m, p, v] = line.split(',');
        const idx = this.state.sheet.rows.findIndex(r => r.roll === Number(roll));
        if (idx >= 0) {
          this.state.sheet.rows[idx].written = Number(w || 0);
          this.state.sheet.rows[idx].mcq = Number(m || 0);
          this.state.sheet.rows[idx].practical = Number(p || 0);
          this.state.sheet.rows[idx].viva = Number(v || 0);
          this.onCellChange(idx, 'written', Number(w || 0));
        }
      }
      window.EC.renderApp();
    };
    reader.readAsText(file);
  },

  async loadTabulation(examId) {
    this.state.selectedExamId = examId;
    this.state.tabulation = await window.EC.api(`/api/exams/${examId}/tabulation`);
    window.EC.renderApp();
  },

  exportTabulationCsv() {
    const tb = this.state.tabulation;
    const hdr = ['Position', 'Roll', 'Name', ...tb.subjectNames, 'Total', 'GPA', 'Grade', 'Status'];
    const lines = [hdr.join(','), ...tb.rows.map(r => [r.meritPosition || '-', r.roll, `"${r.name}"`, ...tb.subjectNames.map(s => r.subjects[s]?.total ?? '-'), r.totalMarks, r.finalGpa.toFixed(2), r.letterGrade, r.status].join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    a.download = `tabulation-${tb.exam.exam_name}.csv`; a.click();
  },

  printTabulation() {
    const { esc } = window.EC;
    const tb = this.state.tabulation;
    const t = tb.tenant;
    window.EC.S.printHtml = `
      <style>@page{size:A4 landscape;margin:8mm}</style>
      <div id="printZone">
        <div style="text-align:center;border-bottom:2px solid #0F2942;padding-bottom:8px;margin-bottom:10px">
          <h2 style="margin:0">${esc(t.name)}</h2>
          <div style="font-size:12px">EIIN: ${esc(t.eiin)} | ${esc(t.address || '')} | <b>TABULATION SHEET: ${esc(tb.exam.exam_name)} (${esc(tb.exam.class_name)})</b></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead><tr>
            <th style="border:1px solid #000;padding:4px">Pos</th><th style="border:1px solid #000;padding:4px">Roll</th><th style="border:1px solid #000;padding:4px">Name</th>
            ${tb.subjectNames.map(s => `<th style="border:1px solid #000;padding:4px">${esc(s)}</th>`).join('')}
            <th style="border:1px solid #000;padding:4px">Total</th><th style="border:1px solid #000;padding:4px">GPA</th><th style="border:1px solid #000;padding:4px">Grade</th>
          </tr></thead>
          <tbody>
            ${tb.rows.map(r => `<tr>
              <td style="border:1px solid #000;padding:4px;text-align:center">${r.meritPosition || '-'}</td>
              <td style="border:1px solid #000;padding:4px;text-align:center">${r.roll}</td>
              <td style="border:1px solid #000;padding:4px">${esc(r.name)}</td>
              ${tb.subjectNames.map(s => `<td style="border:1px solid #000;padding:4px;text-align:center">${r.subjects[s]?.entered ? `${r.subjects[s].total} (${r.subjects[s].grade})` : '-'}</td>`).join('')}
              <td style="border:1px solid #000;padding:4px;text-align:center"><b>${r.totalMarks}</b></td>
              <td style="border:1px solid #000;padding:4px;text-align:center"><b>${r.finalGpa.toFixed(2)}</b></td>
              <td style="border:1px solid #000;padding:4px;text-align:center"><b>${esc(r.letterGrade)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    window.EC.renderApp();
  },

  printMarksheet(roll) {
    const { esc } = window.EC;
    const tb = this.state.tabulation;
    const t = tb.tenant;
    const r = tb.rows.find(x => x.roll === roll); if (!r) return;
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(t.name + '|' + r.studentUid + '|GPA:' + r.finalGpa)}`;
    window.EC.S.printHtml = `
      <style>@page{size:A4 portrait;margin:12mm}</style>
      <div id="printZone" style="border:2px solid #0F2942;padding:22px;max-width:740px;margin:auto">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0F2942;padding-bottom:10px;margin-bottom:14px">
          <img src="/logo.svg" style="width:54px;height:54px">
          <div style="text-align:center"><h2 style="margin:0">${esc(t.name)}</h2><div><b>ACADEMIC TRANSCRIPT / MARKSHEET</b></div><small>${esc(tb.exam.exam_name)} — ${esc(tb.exam.class_name)}</small></div>
          <img src="${qr}" style="width:65px;height:65px">
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:14px;font-size:13px">
          <div><b>Student Name:</b> ${esc(r.name)}</div><div><b>Student ID:</b> ${esc(r.studentUid)}</div>
          <div><b>Roll No:</b> ${r.roll}</div><div><b>Merit Position:</b> ${r.meritPosition || 'N/A'}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:#F8FAFC"><th style="border:1px solid #CBD5E1;padding:6px">Subject</th><th style="border:1px solid #CBD5E1;padding:6px">Written</th><th style="border:1px solid #CBD5E1;padding:6px">MCQ</th><th style="border:1px solid #CBD5E1;padding:6px">Pract</th><th style="border:1px solid #CBD5E1;padding:6px">Total</th><th style="border:1px solid #CBD5E1;padding:6px">Grade</th><th style="border:1px solid #CBD5E1;padding:6px">GPA</th></tr></thead>
          <tbody>
            ${tb.subjectNames.map(sn => {
              const m = r.subjects[sn]; if (!m || !m.entered) return '';
              return `<tr><td style="border:1px solid #CBD5E1;padding:6px">${esc(sn)} ${m.isOptional?'(Opt)':''}</td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center">${m.written}</td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center">${m.mcq}</td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center">${m.practical}</td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center"><b>${m.total}</b></td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center">${esc(m.grade)}</td><td style="border:1px solid #CBD5E1;padding:6px;text-align:center">${m.gpa.toFixed(2)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
        <div style="margin-top:16px;display:flex;justify-content:space-between;font-weight:700;font-size:14px">
          <span>Total Marks: ${r.totalMarks}</span><span>GPA: ${r.finalGpa.toFixed(2)}</span><span>Letter Grade: ${esc(r.letterGrade)}</span><span>Result: ${esc(r.status)}</span>
        </div>
        <div style="margin-top:44px;display:flex;justify-content:space-between;font-size:12px"><span>Class Teacher</span><span>Exam Controller</span><span>Principal / Headmaster</span></div>
      </div>`;
    window.EC.renderApp();
  }
};
