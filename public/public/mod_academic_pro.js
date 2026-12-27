window.EduCoreAcademicPro = {
  hub: null,
  loadedKey: '',
  loading: false,
  subTab: 'students',
  search: '',
  filterClass: 'All',
  filterStatus: 'All',
  editingId: null,
  historyStudentId: null,
  promoFromClass: 'Class 6',
  promoFromSession: '2026',
  promoToClass: 'Class 7',
  promoToSession: '2027',
  promoToSection: 'A',
  promoKeepRoll: true,
  selectedPromoIds: [],
  testResult: null,

  currentKey() {
    const { S } = window.EC;
    return `${S.data?.tenant?.id || ''}::${S.user?.id || S.user?.userId || ''}`;
  },

  async ensureHub(force = false) {
    const k = this.currentKey();
    if (!force && this.hub && this.loadedKey === k) return;
    if (this.loading) return;
    this.loading = true;
    try {
      this.hub = await window.EC.api('/api/academic-pro/hub');
      this.loadedKey = k;
      this.syncPromoSelection();
    } finally {
      this.loading = false;
    }
  },

  syncPromoSelection() {
    if (!this.hub) return;
    this.selectedPromoIds = (this.hub.students || [])
      .filter(s => s.status === 'Active' && s.class_name === this.promoFromClass)
      .map(s => s.id);
  },

  render() {
    if (!this.hub || this.loadedKey !== this.currentKey()) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">Loading Academic Pro (Enrollment, Promotion & Batch Print)...</div>';
    }

    const tabs = [
      ['students', 'Students, Sequential ID & Status'],
      ['promotion', 'Bulk Promotion Wizard'],
      ['print', 'Batch A4 ID & Admit Cards'],
      ['tests', 'System Verification Tests']
    ];

    return `
      <div class="tabs-bar">
        ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCoreAcademicPro.subTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
      </div>
      ${this.subTab === 'students' ? this.renderStudents() : ''}
      ${this.subTab === 'promotion' ? this.renderPromotion() : ''}
      ${this.subTab === 'print' ? this.renderBatchPrint() : ''}
      ${this.subTab === 'tests' ? this.renderTests() : ''}
    `;
  },

  renderStudents() {
    const { esc } = window.EC;
    const h = this.hub;
    const q = this.search.toLowerCase();
    const list = (h.students || []).filter(s => {
      if (this.filterClass !== 'All' && s.class_name !== this.filterClass) return false;
      if (this.filterStatus !== 'All' && s.status !== this.filterStatus) return false;
      if (q && !(s.name.toLowerCase().includes(q) || String(s.student_uid).toLowerCase().includes(q) || String(s.roll).includes(q) || String(s.guardian_phone).includes(q))) return false;
      return true;
    });

    const editSt = this.editingId ? h.students.find(x => x.id === this.editingId) : null;
    const histSt = this.historyStudentId ? h.students.find(x => x.id === this.historyStudentId) : null;
    const histRows = this.historyStudentId ? (h.enrollments || []).filter(e => e.student_id === this.historyStudentId) : [];

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Total Students</div><div class="ec-kpi-val">${h.students.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Active</div><div class="ec-kpi-val">${h.students.filter(s => s.status === 'Active').length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Inactive</div><div class="ec-kpi-val">${h.students.filter(s => s.status !== 'Active').length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Enrollment Records</div><div class="ec-kpi-val">${h.enrollments.length}</div></div>
      </div>

      ${editSt ? `
        <div class="ec-card" style="border:2px solid var(--ec-navy)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <h3>Edit Profile: ${esc(editSt.name)} (${esc(editSt.student_uid)})</h3>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.editingId=null;window.EC.renderApp()">Cancel</button>
          </div>
          <form onsubmit="EduCoreAcademicPro.saveEdit(event,'${editSt.id}')">
            <div class="ec-grid">
              <div><label>Full Name</label><input name="name" value="${esc(editSt.name)}" required></div>
              <div><label>Class</label><select name="className">${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option ${editSt.class_name === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
              <div><label>Section</label><input name="section" value="${esc(editSt.section || 'A')}"></div>
              <div><label>Group</label><select name="groupName">${['General','Science','Business','Humanities'].map(g => `<option ${editSt.group_name === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
              <div><label>Roll No</label><input name="roll" type="number" value="${editSt.roll}" required></div>
              <div><label>Status</label><select name="status"><option ${editSt.status === 'Active' ? 'selected' : ''}>Active</option><option ${editSt.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
              <div><label>Father Name</label><input name="fatherName" value="${esc(editSt.father_name || '')}"></div>
              <div><label>Mother Name</label><input name="motherName" value="${esc(editSt.mother_name || '')}"></div>
              <div><label>Guardian Phone</label><input name="guardianPhone" value="${esc(editSt.guardian_phone || '')}" required></div>
              <div><label>Blood Group</label><input name="bloodGroup" value="${esc(editSt.blood_group || 'N/A')}"></div>
              <div><label>Address</label><input name="presentAddress" value="${esc(editSt.present_address || '')}"></div>
            </div>
            <button class="btn btn-primary">Save Profile Changes</button>
          </form>
        </div>
      ` : `
        <div class="ec-card">
          <h3>Register Student (Deterministic Sequential ID e.g. 2027001)</h3>
          <form onsubmit="EduCoreAcademicPro.createStudent(event)" style="margin-top:8px">
            <div class="ec-grid">
              <div><label>Session Year (ID Prefix)</label><input name="sessionYear" value="2027" required></div>
              <div><label>Student Name</label><input name="name" required placeholder="Full Name"></div>
              <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option><option>Class 12</option></select></div>
              <div><label>Section</label><input name="section" value="A"></div>
              <div><label>Group</label><select name="groupName"><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
              <div><label>Roll</label><input name="roll" type="number" required></div>
              <div><label>Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
              <div><label>Father Name</label><input name="fatherName"></div>
              <div><label>Mother Name</label><input name="motherName"></div>
              <div><label>Guardian Phone</label><input name="guardianPhone" required></div>
              <div><label>Blood Group</label><select name="bloodGroup"><option>A+</option><option>B+</option><option>O+</option><option>AB+</option><option>A-</option><option>B-</option><option>O-</option></select></div>
              <div><label>Address</label><input name="presentAddress"></div>
            </div>
            <button class="btn btn-primary">Register & Generate Sequential ID</button>
          </form>
        </div>
      `}

      ${histSt ? `
        <div class="ec-card" style="background:#F8FAFC;border-color:var(--ec-navy)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <h4>Enrollment History: ${esc(histSt.name)} (${esc(histSt.student_uid)})</h4>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.historyStudentId=null;window.EC.renderApp()">Close</button>
          </div>
          <div class="ec-table-wrap"><table>
            <thead><tr><th>Session</th><th>Code</th><th>Class</th><th>Section</th><th>Roll</th><th>Status</th></tr></thead>
            <tbody>${histRows.map(r => `<tr><td><b>${esc(r.session_year)}</b></td><td>${esc(r.student_code)}</td><td>${esc(r.class_name)}</td><td>${esc(r.section)}</td><td>${r.roll_no}</td><td><span class="badge ${r.status === 'Active' ? 'badge-ok' : 'badge-warn'}">${esc(r.status)}</span></td></tr>`).join('') || '<tr><td colspan="6">No archived enrollments yet.</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}

      <div class="ec-card">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input style="max-width:240px" placeholder="Search ID, name, roll, phone..." value="${esc(this.search)}" oninput="EduCoreAcademicPro.search=this.value;window.EC.renderApp()">
          <select style="width:auto" onchange="EduCoreAcademicPro.filterClass=this.value;window.EC.renderApp()">
            <option value="All">All Classes</option>
            ${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option ${this.filterClass === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select style="width:auto" onchange="EduCoreAcademicPro.filterStatus=this.value;window.EC.renderApp()">
            <option value="All">All Status</option>
            <option value="Active" ${this.filterStatus === 'Active' ? 'selected' : ''}>Active Only</option>
            <option value="Inactive" ${this.filterStatus === 'Inactive' ? 'selected' : ''}>Inactive Only</option>
          </select>
        </div>

        <div class="ec-table-wrap"><table>
          <thead><tr><th>Student ID</th><th>Name</th><th>Class / Roll</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${list.map(s => `
            <tr>
              <td><b>${esc(s.student_uid)}</b></td>
              <td><b>${esc(s.name)}</b><br><small>${esc(s.group_name)}</small></td>
              <td>${esc(s.class_name)} (${esc(s.section)}) #${s.roll}</td>
              <td>${esc(s.guardian_phone)}</td>
              <td><span class="badge ${s.status === 'Active' ? 'badge-ok' : 'badge-err'}">${esc(s.status)}</span></td>
              <td style="display:flex;gap:4px;flex-wrap:wrap">
                <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.editingId='${s.id}';window.EC.renderApp()">Edit</button>
                <button class="btn btn-sm ${s.status === 'Active' ? 'btn-danger' : 'btn-success'}" onclick="EduCoreAcademicPro.toggleStatus('${s.id}','${s.status === 'Active' ? 'Inactive' : 'Active'}')">${s.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
                <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.historyStudentId='${s.id}';window.EC.renderApp()">History</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="6">No matching students found.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  renderPromotion() {
    const { esc } = window.EC;
    const candidates = (this.hub.students || []).filter(s => s.status === 'Active' && s.class_name === this.promoFromClass);

    return `
      <div class="ec-card">
        <h3>Atomic Bulk Class Promotion Wizard</h3>
        <p style="color:var(--ec-muted);margin:4px 0 12px">Promotes selected students atomically to the next session/class while preserving full historical enrollment snapshots. Automatically rolls back if any conflict occurs.</p>

        <div class="ec-grid">
          <div><label>From Session</label><input value="${esc(this.promoFromSession)}" onchange="EduCoreAcademicPro.promoFromSession=this.value"></div>
          <div><label>From Class</label><select onchange="EduCoreAcademicPro.promoFromClass=this.value;EduCoreAcademicPro.syncPromoSelection();window.EC.renderApp()">${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11'].map(c => `<option ${this.promoFromClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div><label>To Session</label><input value="${esc(this.promoToSession)}" onchange="EduCoreAcademicPro.promoToSession=this.value"></div>
          <div><label>To Class</label><select onchange="EduCoreAcademicPro.promoToClass=this.value">${['Class 7','Class 8','Class 9','Class 10','Class 11','Class 12','Graduated'].map(c => `<option ${this.promoToClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div><label>Target Section</label><input value="${esc(this.promoToSection)}" onchange="EduCoreAcademicPro.promoToSection=this.value"></div>
          <div style="display:flex;align-items:end"><label class="chk"><input type="checkbox" ${this.promoKeepRoll ? 'checked' : ''} onchange="EduCoreAcademicPro.promoKeepRoll=this.checked"> Keep Same Roll</label></div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;flex-wrap:wrap;gap:8px">
          <b>Eligible Active Students in ${esc(this.promoFromClass)}: ${candidates.length} (Selected: ${this.selectedPromoIds.length})</b>
          <div style="display:flex;gap:6px">
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=${JSON.stringify(candidates.map(x => x.id))};window.EC.renderApp()">Select All</button>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=[];window.EC.renderApp()">Clear</button>
          </div>
        </div>

        <div class="ec-table-wrap"><table>
          <thead><tr><th>Pick</th><th>ID</th><th>Name</th><th>Section</th><th>Current Roll</th></tr></thead>
          <tbody>${candidates.map(s => {
            const checked = this.selectedPromoIds.includes(s.id);
            return `<tr>
              <td><input type="checkbox" style="width:auto" ${checked ? 'checked' : ''} onchange="EduCoreAcademicPro.togglePromoId('${s.id}',this.checked)"></td>
              <td><b>${esc(s.student_uid)}</b></td>
              <td>${esc(s.name)}</td>
              <td>${esc(s.section)}</td>
              <td>${s.roll}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="5">No active students in selected class.</td></tr>'}</tbody>
        </table></div>

        <button class="btn btn-primary" style="margin-top:12px" onclick="EduCoreAcademicPro.runPromotion()">Execute Atomic Bulk Promotion</button>
      </div>
    `;
  },

  renderBatchPrint() {
    const { esc } = window.EC;
    const h = this.hub;
    return `
      <div class="ec-card">
        <h3>One-Click A4 Batch ID Cards & Admit Cards (QR + Serial)</h3>
        <form onsubmit="EduCoreAcademicPro.generatePrintBatch(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Document Type</label><select name="batchType" id="bpType" onchange="document.getElementById('bpExamBox').style.display=this.value==='admit_card'?'block':'none'"><option value="id_card">Student ID Cards (A4 Grid)</option><option value="admit_card">Exam Admit Cards (2 per A4 Page)</option></select></div>
            <div><label>Class</label><select name="className"><option value="All">All Classes</option>${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option>${c}</option>`).join('')}</select></div>
            <div><label>Section</label><input name="section" value="All"></div>
            <div id="bpExamBox" style="display:none"><label>Examination (For Admit Card)</label><select name="examId">${(h.exams || []).map(e => `<option value="${e.id}">${esc(e.exam_name)} (${esc(e.class_name)})</option>`).join('') || '<option value="">No Exam Created</option>'}</select></div>
          </div>
          <button class="btn btn-primary">Generate A4 Print Sheet</button>
        </form>
      </div>

      <div class="ec-card">
        <h3>Generated Print Batches Log</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Serial Prefix</th><th>Type</th><th>Items</th><th>Filters</th><th>Generated By</th><th>Time</th></tr></thead>
          <tbody>${(h.batches || []).map(b => `<tr><td><b>${esc(b.serial_prefix)}</b></td><td>${esc(b.batch_type)}</td><td>${b.item_count}</td><td>${esc(b.filters_json)}</td><td>${esc(b.generated_by)}</td><td>${esc(b.generated_at)}</td></tr>`).join('') || '<tr><td colspan="6">No print batches generated yet.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  renderTests() {
    const { esc } = window.EC;
    const tr = this.testResult;
    return `
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h3>Edge-Case Verification Suite</h3>
            <small style="color:var(--ec-muted)">Verifies deterministic ID formatting, inactive filtering, promotion guards, tenant isolation & BD grading rules.</small>
          </div>
          <button class="btn btn-primary" onclick="EduCoreAcademicPro.runTests()">Run All Verification Tests</button>
        </div>
        ${tr ? `
          <div class="ec-table-wrap" style="margin-top:12px"><table>
            <thead><tr><th>Test Case</th><th>Expected</th><th>Actual</th><th>Status</th></tr></thead>
            <tbody>${tr.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.expected)}</td><td>${esc(t.actual)}</td><td><span class="badge ${t.ok ? 'badge-ok' : 'badge-err'}">${t.ok ? 'PASS' : 'FAIL'}</span></td></tr>`).join('')}</tbody>
          </table></div>
        ` : ''}
      </div>
    `;
  },

  togglePromoId(id, checked) {
    if (checked && !this.selectedPromoIds.includes(id)) this.selectedPromoIds.push(id);
    if (!checked) this.selectedPromoIds = this.selectedPromoIds.filter(x => x !== id);
  },

  async createStudent(e) {
    e.preventDefault();
    try {
      const res = await window.EC.api('/api/academic-pro/students', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      alert(`Student Registered! Assigned ID: ${res.studentCode}`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async saveEdit(e, id) {
    e.preventDefault();
    try {
      await window.EC.api('/api/academic-pro/students/' + id, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.editingId = null;
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async toggleStatus(id, status) {
    await window.EC.api('/api/academic-pro/students/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
    await this.ensureHub(true);
    await window.EC.refreshData();
  },

  async runPromotion() {
    if (!this.selectedPromoIds.length) return alert('Select at least one student to promote');
    if (!confirm(`Promote ${this.selectedPromoIds.length} students from ${this.promoFromClass} (${this.promoFromSession}) to ${this.promoToClass} (${this.promoToSession})?`)) return;
    try {
      const res = await window.EC.api('/api/academic-pro/promote', {
        method: 'POST',
        body: JSON.stringify({
          fromSession: this.promoFromSession,
          toSession: this.promoToSession,
          fromClass: this.promoFromClass,
          toClass: this.promoToClass,
          toSection: this.promoToSection,
          keepRoll: this.promoKeepRoll,
          studentIds: this.selectedPromoIds
        })
      });
      alert(`Successfully promoted ${res.promotedCount} students to ${res.toClass} (${res.toSession})!`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async generatePrintBatch(e) {
    e.preventDefault();
    try {
      const data = await window.EC.api('/api/academic-pro/print-batch', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      const { S, esc, renderApp } = window.EC;
      const t = data.tenant;
      const brand = esc(t.brand_color || '#0B1F3A');

      if (data.batchType === 'id_card') {
        S.printHtml = `
          <style>
            @page{size:A4 portrait;margin:8mm}
            .id-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
            .id-card{border:2px solid ${brand};border-radius:6px;padding:12px;background:#FFF;break-inside:avoid;page-break-inside:avoid}
          </style>
          <div id="printZone">
            <div style="margin-bottom:8px;font-size:11px;color:#475569">Batch Serial: <b>${esc(data.serialPrefix)}</b> • Total Cards: <b>${data.students.length}</b></div>
            <div class="id-grid">
              ${data.students.map((s, idx) => {
                const serial = `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`;
                const qr = `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(`${t.subdomain}|${s.student_uid}|${serial}`)}`;
                return `
                  <div class="id-card">
                    <div style="background:${brand};color:#FFF;padding:7px 10px;border-radius:4px;display:flex;justify-content:space-between;align-items:center">
                      <div><b style="font-size:13px">${esc(t.name)}</b><div style="font-size:10px">STUDENT IDENTITY CARD</div></div>
                      <small style="font-size:9px">${esc(serial)}</small>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:10px">
                      <div style="font-size:12px;line-height:1.55">
                        <div style="font-size:14px;font-weight:700;color:#0B1F3A">${esc(s.name)}</div>
                        <div>ID: <b>${esc(s.student_uid)}</b></div>
                        <div>Class: <b>${esc(s.class_name)}</b> (${esc(s.section)}) • Roll: <b>${s.roll}</b></div>
                        <div>Blood: <b>${esc(s.blood_group || 'N/A')}</b> • Ph: ${esc(s.guardian_phone)}</div>
                      </div>
                      <img src="${qr}" style="width:68px;height:68px;border:1px solid #CBD5E1;padding:2px">
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>`;
      } else {
        const examName = data.exam ? data.exam.exam_name : 'TERM EXAMINATION';
        const subjList = (data.subjects || []).map(x => esc(x.subject_name)).join(', ') || 'As per class routine';
        S.printHtml = `
          <style>
            @page{size:A4 portrait;margin:10mm}
            .adm-card{border:2px solid ${brand};border-radius:6px;padding:16px;margin-bottom:16px;background:#FFF;break-inside:avoid;page-break-inside:avoid}
          </style>
          <div id="printZone">
            ${data.students.map((s, idx) => {
              const serial = `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`;
              const qr = `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(`${t.name}|${examName}|${s.student_uid}|Roll:${s.roll}|${serial}`)}`;
              return `
                <div class="adm-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid ${brand};padding-bottom:8px;margin-bottom:10px">
                    <img src="/logo.svg" style="width:42px;height:42px">
                    <div style="text-align:center">
                      <h3 style="margin:0;color:${brand}">${esc(t.name)}</h3>
                      <b style="font-size:13px">ADMIT CARD — ${esc(examName)}</b><br>
                      <small>Serial: ${esc(serial)} | EIIN: ${esc(t.eiin || 'N/A')}</small>
                    </div>
                    <img src="${qr}" style="width:58px;height:58px">
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px">
                    <div><b>Student Name:</b> ${esc(s.name)}</div>
                    <div><b>Student ID:</b> ${esc(s.student_uid)}</div>
                    <div><b>Class & Section:</b> ${esc(s.class_name)} (${esc(s.section)})</div>
                    <div><b>Exam Roll No:</b> <b>${s.roll}</b> • Group: ${esc(s.group_name)}</div>
                  </div>
                  <div style="margin-top:8px;font-size:12px;background:#F8FAFC;padding:6px 8px;border:1px solid #E2E8F0;border-radius:4px">
                    <b>Subjects:</b> ${subjList}
                  </div>
                  <div style="display:flex;justify-content:space-between;margin-top:24px;font-size:11.5px;color:#334155">
                    <span>Examinee Signature</span>
                    <span>Exam Controller</span>
                    <span><b>${esc(t.principal_name || 'Principal / Headmaster')}</b></span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`;
      }
      await this.ensureHub(true);
      renderApp();
    } catch (err) { alert(err.message); }
  },

  async runTests() {
    const [r1, r2] = await Promise.all([
      window.EC.api('/api/academic-pro/run-tests'),
      window.EC.api('/api/bd-exam/run-tests')
    ]);
    this.testResult = [...(r1.tests || []), ...(r2.tests || [])];
    window.EC.renderApp();
  }
};
