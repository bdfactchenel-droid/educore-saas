window.EduCoreStudentSuite = {
  data: null,
  rep: null,
  loading: false,
  err: '',
  addPhoto: '',
  editId: '',
  csvPreview: [],
  pickedIds: [],
  f: { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: '2026', status: 'Active' },

  async loadList() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&group=${encodeURIComponent(f.groupName)}&shift=${encodeURIComponent(f.shift)}&session=${encodeURIComponent(f.session)}&status=${encodeURIComponent(f.status)}`;
    this.data = await window.EC.api('/api/student-suite/list?' + qs);
  },

  async loadReports() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&session=${encodeURIComponent(f.session)}`;
    this.rep = await window.EC.api('/api/student-suite/reports?' + qs);
  },

  render(tab) {
    if (this.err) return `<div class="ec-card" style="color:#B91C1C"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.err='';EduCoreStudentSuite.data=null;window.EC.renderApp()">Retry</button></div>`;
    if (tab.startsWith('ss_rep_') && !this.rep) {
      if (!this.loading) { this.loading = true; this.loadReports().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); }); }
      return '<div class="ec-card">Loading Student Reports...</div>';
    }
    if (!tab.startsWith('ss_rep_') && !this.data) {
      if (!this.loading) { this.loading = true; this.loadList().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); }); }
      return '<div class="ec-card">Loading Student Management Suite...</div>';
    }
    if (tab === 'ss_add') return this.renderAdd();
    if (tab === 'ss_basic') return this.renderBasicUpdate();
    if (tab === 'ss_profile') return this.renderProfileUpdate();
    if (tab === 'ss_excel') return this.renderExcel();
    if (tab === 'ss_photo') return this.renderPhotos();
    if (tab === 'ss_migrate') return this.renderMigrate();
    if (tab === 'ss_delete') return this.renderDelete();
    if (tab.startsWith('ss_rep_')) return this.renderReportShell(tab);
    return '';
  },

  banner(title, sub, pill, bg = '#EEF2FF', bd = '#C7D2FE') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:${bg};border-color:${bd};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:16px;color:#0B1F3A">${esc(title)}</h3><small style="color:#475569">${esc(sub)}</small></div>
      ${pill ? `<span style="background:#FFF;border:1px solid ${bd};padding:4px 12px;border-radius:16px;font-weight:700;font-size:12px">${esc(pill)}</span>` : ''}
    </div>`;
  },

  filterBar(onFind, showAllClass = true) {
    const f = this.f;
    const cls = [ ...(showAllClass ? ['All'] : []), 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11' ];
    return `<div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
      <div><label>Class</label><select onchange="EduCoreStudentSuite.f.className=this.value">${cls.map(c=>`<option ${f.className===c?'selected':''}>${c}</option>`).join('')}</select></div>
      <div><label>Section</label><select onchange="EduCoreStudentSuite.f.section=this.value"><option>All</option><option ${f.section==='A'?'selected':''}>A</option><option ${f.section==='B'?'selected':''}>B</option><option>C</option></select></div>
      <div><label>Group</label><select onchange="EduCoreStudentSuite.f.groupName=this.value"><option>All</option><option>GENERAL</option><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
      <div><label>Session</label><input style="width:90px" value="${window.EC.esc(f.session)}" onchange="EduCoreStudentSuite.f.session=this.value"></div>
      <button class="btn btn-primary btn-sm" onclick="${onFind}">Find</button>
    </div>`;
  },

  // 1. ADD NEW STUDENT (Bilingual EN/BN + Photo + Full BD Fields)
  renderAdd() {
    const { esc } = window.EC;
    return `
      ${this.banner('Add New Student', 'Bilingual EN/বাংলা Registration with Photo & Guardian Info', `${this.data.allCount} total students`, '#ECFDF5', '#A7F3D0')}
      <div class="ec-card">
        <form onsubmit="EduCoreStudentSuite.saveNewStudent(event)">
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:14px;flex-wrap:wrap">
            <img src="${this.addPhoto || '/logo.svg'}" style="width:76px;height:86px;object-fit:cover;border:1px solid #CBD5E1;border-radius:6px;padding:2px">
            <div><label>Student Photograph (Auto-Compressed)</label><input type="file" accept="image/*" style="width:auto" onchange="EduCoreStudentSuite.pickAddPhoto(event)"></div>
          </div>
          <div class="ec-grid">
            <div><label>Student Name (English) *</label><input name="name" required placeholder="Full Name"></div>
            <div><label>শিক্ষার্থীর নাম (বাংলা)</label><input name="nameBn" placeholder="বাংলায় নাম"></div>
            <div><label>Registration No</label><input name="regNo" placeholder="Board/School Reg No"></div>
            <div><label>Class *</label><select name="className"><option>SIX</option><option>SEVEN</option><option>EIGHT</option><option>NINE</option><option>TEN</option><option>INTER 1ST YEAR</option><option>INTER 2ND YEAR</option><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option></select></div>
            <div><label>Section</label><select name="section"><option>A</option><option>B</option><option>C</option></select></div>
            <div><label>Shift</label><select name="shift"><option>Day</option><option>Morning</option></select></div>
            <div><label>Group</label><select name="groupName"><option>GENERAL</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
            <div><label>Roll *</label><input name="roll" type="number" required value="1"></div>
            <div><label>Academic Year</label><input name="sessionYear" value="2026"></div>
            <div><label>Date of Birth</label><input name="dob" type="date"></div>
            <div><label>Admission Date</label><input name="admissionDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
            <div><label>Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>Blood Group</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></div>
            <div><label>Religion</label><select name="religion"><option>Islam</option><option>Hindu</option><option>Christian</option><option>Buddhist</option><option>Other</option></select></div>
            <div><label>Category / Quota</label><select name="category"><option>General</option><option>Stipend</option><option>Freedom Fighter</option><option>Orphan</option><option>Tribal</option></select></div>
            <div><label>Nationality</label><input name="nationality" value="Bangladeshi"></div>
            <div><label>Birth Reg / NID</label><input name="birthRegNo"></div>
            <div><label>Father Name (EN)</label><input name="fatherName"></div>
            <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn"></div>
            <div><label>Mother Name (EN)</label><input name="motherName"></div>
            <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn"></div>
            <div><label>Guardian Mobile *</label><input name="guardianPhone" required placeholder="017XXXXXXXX"></div>
            <div><label>Emergency Contact</label><input name="emergencyPhone"></div>
            <div><label>Guardian Monthly Income (৳)</label><input name="guardianIncome" type="number" value="15000"></div>
            <div><label>Present Address</label><input name="presentAddress"></div>
            <div><label>Permanent Address</label><input name="permanentAddress"></div>
            <div><label>Previous Institution</label><input name="previousInstitution"></div>
          </div>
          <button class="btn btn-primary" type="submit">Save Student Admission</button>
        </form>
      </div>`;
  },

  // 2. UPDATE STUDENT BASIC INFO (Bulk Inline Grid)
  renderBasicUpdate() {
    const { esc } = window.EC, list = this.data.students;
    return `
      ${this.banner('Update Student Basic Info', 'Edit Roll, Section, Shift, Group & Mobile inline for the whole class', `${list.length} loaded`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.saveBasicBulk()">Save All Changes</button></div>
        <div class="ec-table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Roll</th><th>Section</th><th>Shift</th><th>Group</th><th>Mobile</th><th>Status</th></tr></thead><tbody>
          ${list.map((s, i) => `<tr>
            <td><b>${esc(s.student_uid)}</b></td>
            <td><input value="${esc(s.name)}" onchange="EduCoreStudentSuite.data.students[${i}].name=this.value"></td>
            <td><input type="number" style="width:65px" value="${s.roll}" onchange="EduCoreStudentSuite.data.students[${i}].roll=Number(this.value)"></td>
            <td><input style="width:60px" value="${esc(s.section)}" onchange="EduCoreStudentSuite.data.students[${i}].section=this.value"></td>
            <td><select style="width:90px" onchange="EduCoreStudentSuite.data.students[${i}].shift=this.value"><option ${s.shift==='Day'?'selected':''}>Day</option><option ${s.shift==='Morning'?'selected':''}>Morning</option></select></td>
            <td><input style="width:95px" value="${esc(s.group_name)}" onchange="EduCoreStudentSuite.data.students[${i}].group_name=this.value"></td>
            <td><input style="width:115px" value="${esc(s.guardian_phone)}" onchange="EduCoreStudentSuite.data.students[${i}].guardian_phone=this.value"></td>
            <td><select style="width:95px" onchange="EduCoreStudentSuite.data.students[${i}].status=this.value"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>`;
  },

  // 3. STUDENT PROFILE UPDATE
  renderProfileUpdate() {
    const { esc } = window.EC, list = this.data.students;
    if (!this.editId && list.length) this.editId = list[0].id;
    const s = list.find(x => x.id === this.editId);
    return `
      ${this.banner('Student Profile Update', 'Modify complete academic, parent & contact profile')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <label>Select Student to Edit</label>
        <select onchange="EduCoreStudentSuite.editId=this.value;window.EC.renderApp()">${list.map(x=>`<option value="${x.id}" ${x.id===this.editId?'selected':''}>#${x.roll} — ${esc(x.name)} (${esc(x.class_name)})</option>`).join('')}</select>
      </div>
      ${s ? `<div class="ec-card"><form onsubmit="EduCoreStudentSuite.saveProfile(event,'${s.id}')"><div class="ec-grid">
        <div><label>Name (EN)</label><input name="name" value="${esc(s.name)}" required></div>
        <div><label>নাম (বাংলা)</label><input name="nameBn" value="${esc(s.name_bn)}"></div>
        <div><label>Reg No</label><input name="regNo" value="${esc(s.reg_no)}"></div>
        <div><label>Class</label><input name="className" value="${esc(s.class_name)}" required></div>
        <div><label>Section</label><input name="section" value="${esc(s.section)}"></div>
        <div><label>Shift</label><input name="shift" value="${esc(s.shift)}"></div>
        <div><label>Group</label><input name="groupName" value="${esc(s.group_name)}"></div>
        <div><label>Roll</label><input name="roll" type="number" value="${s.roll}" required></div>
        <div><label>Session</label><input name="sessionYear" value="${esc(s.session_year)}"></div>
        <div><label>DOB</label><input name="dob" type="date" value="${esc(s.dob)}"></div>
        <div><label>Gender</label><select name="gender"><option ${s.gender==='Male'?'selected':''}>Male</option><option ${s.gender==='Female'?'selected':''}>Female</option></select></div>
        <div><label>Religion</label><input name="religion" value="${esc(s.religion||'Islam')}"></div>
        <div><label>Category</label><input name="category" value="${esc(s.category||'General')}"></div>
        <div><label>Blood</label><input name="bloodGroup" value="${esc(s.blood_group)}"></div>
        <div><label>Father (EN)</label><input name="fatherName" value="${esc(s.father_name)}"></div>
        <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn" value="${esc(s.father_name_bn)}"></div>
        <div><label>Mother (EN)</label><input name="motherName" value="${esc(s.mother_name)}"></div>
        <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn" value="${esc(s.mother_name_bn)}"></div>
        <div><label>Guardian Mobile</label><input name="guardianPhone" value="${esc(s.guardian_phone)}"></div>
        <div><label>Monthly Income</label><input name="guardianIncome" type="number" value="${s.guardian_income||0}"></div>
        <div><label>Present Address</label><input name="presentAddress" value="${esc(s.present_address)}"></div>
        <div><label>Status</label><select name="status"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></div>
      </div><button class="btn btn-primary">Update Full Profile</button></form></div>` : ''}`;
  },

  // 4. UPLOAD EXCEL FILE
  renderExcel() {
    const { esc } = window.EC;
    return `
      ${this.banner('Upload Excel / CSV File', 'Bulk import students cleanly with live preview')}
      <div class="ec-card">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
          <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadCsvTemplate()">Download Excel/CSV Template</button>
          <input type="file" accept=".csv" style="width:auto" onchange="EduCoreStudentSuite.parseExcelCsv(event)">
        </div>
        ${this.csvPreview.length ? `
          <div class="ec-table-wrap" style="margin-bottom:10px"><table><thead><tr><th>Name</th><th>Class</th><th>Section</th><th>Roll</th><th>Mobile</th><th>Father</th></tr></thead><tbody>
            ${this.csvPreview.slice(0, 20).map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.className)}</td><td>${esc(r.section)}</td><td>${r.roll}</td><td>${esc(r.guardianPhone)}</td><td>${esc(r.fatherName)}</td></tr>`).join('')}
          </tbody></table></div>
          <button class="btn btn-primary" onclick="EduCoreStudentSuite.uploadParsedCsv()">Confirm & Import ${this.csvPreview.length} Students</button>` : '<small style="color:var(--ec-muted)">Upload a CSV file exported from Excel to preview before importing.</small>'}
      </div>`;
  },

  // 5. UPLOAD PHOTO
  renderPhotos() {
    const { esc } = window.EC, list = this.data.students;
    return `
      ${this.banner('Upload Student Photo', 'Tap Choose File on any student to upload or snap a compressed photo')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-grid">
        ${list.map(s => `<div class="ec-card" style="text-align:center">
          <img src="${s.photo_url || '/logo.svg'}" style="width:82px;height:95px;object-fit:cover;border:1px solid #CBD5E1;border-radius:6px;margin-bottom:8px">
          <div><b>${esc(s.name)}</b></div>
          <small style="color:var(--ec-muted)">${esc(s.class_name)} • Roll ${s.roll}</small>
          <input type="file" accept="image/*" style="margin-top:8px;font-size:11px" onchange="EduCoreStudentSuite.uploadRowPhoto(event,'${s.id}')">
        </div>`).join('')}
      </div>`;
  },

  // 6. MIGRATE STUDENT & 7. STUDENT DELETE
  renderMigrate() {
    const { esc } = window.EC, list = this.data.students;
    return `
      ${this.banner('Migrate / Promote Students', 'Promote selected students to next class & academic session')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
        <div><label>Target Class</label><input id="migCls" value="SEVEN"></div>
        <div><label>Target Section</label><input id="migSec" value="A"></div>
        <div><label>New Session</label><input id="migSes" value="2027"></div>
        <button class="btn btn-primary" onclick="EduCoreStudentSuite.runMigrate()">Migrate Selected (${this.pickedIds.length})</button>
      </div>
      ${this.pickTable(list)}`;
  },

  renderDelete() {
    const list = this.data.students;
    return `
      ${this.banner('Student Delete (Protected)', 'Soft-delete students — safely recoverable from Super Admin Master Vault', `${this.pickedIds.length} selected`, '#FEF2F2', '#FECACA')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card"><button class="btn btn-danger" onclick="EduCoreStudentSuite.runBulkDelete()">Delete Selected (${this.pickedIds.length})</button></div>
      ${this.pickTable(list)}`;
  },

  pickTable(list) {
    const { esc } = window.EC;
    return `<div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAll(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Roll</th><th>Mobile</th></tr></thead><tbody>
      ${list.map(s=>`<tr><td><input type="checkbox" style="width:auto" ${this.pickedIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOne('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${s.roll}</td><td>${esc(s.guardian_phone)}</td></tr>`).join('')}
    </tbody></table></div>`;
  },

  // 8. ALL 16 STUDENT REPORTS
  renderReportShell(tab) {
    const { esc } = window.EC, r = this.rep, stds = r.students, t = r.tenant;
    const titles = {
      ss_rep_details:'Student Details Report', ss_rep_short:'Student Short List', ss_rep_photo:'Student List with Photo',
      ss_rep_esif:'e-SIF List (Education Board)', ss_rep_profile:'Student Profile Print', ss_rep_idcard:'Student ID Card Generator',
      ss_rep_religion:'Religion Wise Student Summary', ss_rep_adm:'Admission Summary', ss_rep_clstotal:'Class Section Student Total',
      ss_rep_category:'Category Wise Student Report', ss_rep_age:'Age Wise Student Report', ss_rep_income:'Monthly Income Wise Report',
      ss_rep_prottoyon:'প্রত্যয়নপত্র (Prottoyon Potro)', ss_rep_tc:'Transfer Certificate (TC)', ss_rep_testimonial:'Testimonial (প্রশংসাপত্র)', ss_rep_tclist:'Transfer Certificate List'
    };
    const hdr = `<div style="text-align:center;border-bottom:2px solid #0B1F3A;padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} | ${esc(t.address||'')} | ${titles[tab]}</small></div>`;

    let body = '';
    if (tab === 'ss_rep_details') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Father / Mother</th><th>Class/Sec</th><th>DOB / Blood</th><th>Mobile</th><th>Address</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b><br><small>${esc(s.name_bn)}</small></td><td>${esc(s.father_name)}<br><small>${esc(s.mother_name)}</small></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.dob)} / ${esc(s.blood_group)}</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.present_address)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_short') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Mobile</th><th>Blood</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.blood_group)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_photo') body = hdr + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${stds.map(s=>`<div style="border:1px solid #CBD5E1;padding:10px;text-align:center;border-radius:6px"><img src="${s.photo_url||'/logo.svg'}" style="width:70px;height:80px;object-fit:cover;border-radius:4px"><div style="margin-top:6px"><b>${esc(s.name)}</b></div><small>Roll: ${s.roll} | ${esc(s.class_name)}</small></div>`).join('')}</div>`;
    else if (tab === 'ss_rep_esif') body = hdr + `<div style="margin-bottom:8px"><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.exportEsifCsv()">Export e-SIF CSV</button></div><table><thead><tr><th>SL</th><th>Reg No</th><th>Student Name</th><th>Father</th><th>Mother</th><th>DOB</th><th>Gender</th><th>Religion</th><th>Group</th></tr></thead><tbody>${stds.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.reg_no||s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.father_name)}</td><td>${esc(s.mother_name)}</td><td>${esc(s.dob)}</td><td>${esc(s.gender)}</td><td>${esc(s.religion)}</td><td>${esc(s.group_name)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_profile') body = hdr + stds.slice(0, 30).map(s=>`<div style="border:1px solid #0B1F3A;padding:14px;margin-bottom:12px;page-break-inside:avoid;display:flex;justify-content:space-between;gap:12px"><div><h3>${esc(s.name)} (${esc(s.name_bn)})</h3><p><b>ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll}</p><p><b>Father:</b> ${esc(s.father_name)} | <b>Mother:</b> ${esc(s.mother_name)}</p><p><b>DOB:</b> ${esc(s.dob)} | <b>Religion:</b> ${esc(s.religion)} | <b>Mobile:</b> ${esc(s.guardian_phone)}</p><p><b>Address:</b> ${esc(s.present_address)}</p></div><img src="${s.photo_url||'/logo.svg'}" style="width:85px;height:100px;object-fit:cover;border:1px solid #CBD5E1"></div>`).join('');
    else if (tab === 'ss_rep_idcard') body = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px">${stds.slice(0, 40).map(s=>{const qr=`https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(t.name+'|'+s.student_uid)}`;return `<div style="border:2px solid #0B1F3A;border-radius:8px;padding:12px;text-align:center;page-break-inside:avoid"><div style="background:#0B1F3A;color:#fff;padding:6px;border-radius:4px;font-size:12px"><b>${esc(t.name)}</b></div><img src="${s.photo_url||'/logo.svg'}" style="width:65px;height:75px;object-fit:cover;margin:8px auto;border:1px solid #CBD5E1;display:block"><b>${esc(s.name)}</b><div style="font-size:12px">ID: ${esc(s.student_uid)} | Roll: ${s.roll}</div><div style="font-size:12px">${esc(s.class_name)} (${esc(s.section)}) • Blood: ${esc(s.blood_group)}</div><img src="${qr}" style="width:58px;margin-top:6px"></div>`;}).join('')}</div>`;
    else if (tab === 'ss_rep_religion') body = hdr + `<table><thead><tr><th>Religion</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.religionSummary.map(x=>`<tr><td><b>${esc(x.religion)}</b></td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_adm') body = hdr + `<table><thead><tr><th>Admission Date</th><th>ID</th><th>Student Name</th><th>Class</th><th>Previous School</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${esc(s.admission_date||s.created_at?.slice(0,10))}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)}</td><td>${esc(s.previous_institution)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_clstotal') body = hdr + `<table><thead><tr><th>Class</th><th>Section</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.classSectionTotal.map(x=>`<tr><td><b>${esc(x.cls)}</b></td><td>${esc(x.sec)}</td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_category') body = hdr + `<table><thead><tr><th>Category / Quota</th><th>Total Students</th></tr></thead><tbody>${r.categorySummary.map(x=>`<tr><td><b>${esc(x.category)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_age') body = hdr + `<table><thead><tr><th>Age Bracket</th><th>Total Students</th></tr></thead><tbody>${r.ageSummary.map(x=>`<tr><td><b>${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_income') body = hdr + `<table><thead><tr><th>Guardian Monthly Income (BDT)</th><th>Student Count</th></tr></thead><tbody>${r.incomeSummary.map(x=>`<tr><td><b>৳ ${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_tclist') body = hdr + `<table><thead><tr><th>Cert Code</th><th>Student</th><th>Class</th><th>Roll</th><th>Issue Date</th><th>Verify</th></tr></thead><tbody>${r.tcList.map(x=>`<tr><td><b>${esc(x.cert_code)}</b></td><td>${esc(x.student_name)}</td><td>${esc(x.class_name)}</td><td>${x.roll}</td><td>${esc(x.issue_date)}</td><td><a target="_blank" href="/verify/${esc(x.cert_code)}">Verify ↗</a></td></tr>`).join('') || '<tr><td colspan="6">No TCs issued yet.</td></tr>'}</tbody></table>`;
    else {
      const docType = tab === 'ss_rep_tc' ? 'Transfer Certificate' : tab === 'ss_rep_testimonial' ? 'Testimonial' : 'Prottoyon Potro';
      return `
        ${this.banner(titles[tab], 'Generate, Save to Registry & Print with QR Code')}
        <div class="ec-card"><form onsubmit="EduCoreStudentSuite.issueAndPrintDoc(event,'${docType}')"><div class="ec-grid">
          <div><label>Student</label><select name="studentId">${stds.map(s=>`<option value="${s.id}">#${s.roll} ${esc(s.name)} (${esc(s.class_name)})</option>`).join('')}</select></div>
          ${tab==='ss_rep_testimonial'?`<div><label>Board Roll</label><input name="boardRoll"></div><div><label>Board Reg</label><input name="boardReg"></div><div><label>GPA</label><input name="gpa" placeholder="5.00"></div>`:`<div><label>Reason / Remarks</label><input name="reason" value="অধ্যয়নরত নিয়মিত শিক্ষার্থী / Good Moral Character"></div>`}
        </div><button class="btn btn-primary" type="submit">Issue & Print ${docType}</button></form></div>`;
    }

    return `
      ${this.banner(titles[tab], 'Real-time Institutional Student Analytics & Reports', `${stds.length} students`)}
      ${this.filterBar('EduCoreStudentSuite.reloadReports()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn btn-primary btn-sm" onclick="window.print()">Print / Save PDF</button></div>
        <div id="printZone">${body}</div>
      </div>`;
  },

  // Helpers & Actions
  compressPhoto(file) {
    return new Promise((resolve) => {
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(180 / img.width, 200 / img.height, 1);
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  },
  async pickAddPhoto(e) { const f = e.target.files[0]; if (!f) return; this.addPhoto = await this.compressPhoto(f); window.EC.renderApp(); },
  async uploadRowPhoto(e, id) { const f = e.target.files[0]; if (!f) return; const photoUrl = await this.compressPhoto(f); await window.EC.api('/api/student-suite/photo/' + id, { method: 'PATCH', body: JSON.stringify({ photoUrl }) }); await this.loadList(); window.EC.renderApp(); },
  async reloadList() { await this.loadList(); window.EC.renderApp(); },
  async reloadReports() { await this.loadReports(); window.EC.renderApp(); },
  async saveNewStudent(e) { e.preventDefault(); const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.addPhoto }; const r = await window.EC.api('/api/student-suite/add', { method: 'POST', body: JSON.stringify(body) }); this.addPhoto = ''; alert(`Saved! Student ID: ${r.uid}`); await this.loadList(); window.EC.renderApp(); },
  async saveBasicBulk() { await window.EC.api('/api/student-suite/bulk-basic-update', { method: 'POST', body: JSON.stringify({ rows: this.data.students }) }); alert('Updated all!'); await this.loadList(); window.EC.renderApp(); },
  async saveProfile(e, id) { e.preventDefault(); await window.EC.api('/api/student-suite/profile/' + id, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); alert('Profile updated!'); await this.loadList(); window.EC.renderApp(); },
  downloadCsvTemplate() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['Name,Name_BN,Class,Section,Shift,Group,Roll,Gender,Religion,Category,Mobile,Father,Mother,DOB,Blood\nMd. Karim,মোঃ করিম,SIX,A,Day,GENERAL,1,Male,Islam,General,01711000000,Abdul Awal,Salma Begum,2014-05-10,B+'])); a.download = 'student-import-template.csv'; a.click(); },
  parseExcelCsv(e) { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { this.csvPreview = String(rd.result).trim().split('\n').slice(1).filter(Boolean).map(l => { const [name, nameBn, className, section, shift, groupName, roll, gender, religion, category, guardianPhone, fatherName, motherName, dob, bloodGroup] = l.split(','); return { name, nameBn, className, section, shift, groupName, roll, gender, religion, category, guardianPhone, fatherName, motherName, dob, bloodGroup }; }); window.EC.renderApp(); }; rd.readAsText(f); },
  async uploadParsedCsv() { const r = await window.EC.api('/api/student-suite/upload-excel', { method: 'POST', body: JSON.stringify({ rows: this.csvPreview }) }); this.csvPreview = []; alert(`Imported ${r.imported} students!`); await this.loadList(); window.EC.renderApp(); },
  toggleAll(ck) { this.pickedIds = ck ? this.data.students.map(s => s.id) : []; window.EC.renderApp(); },
  toggleOne(id, ck) { if (ck && !this.pickedIds.includes(id)) this.pickedIds.push(id); if (!ck) this.pickedIds = this.pickedIds.filter(x => x !== id); window.EC.renderApp(); },
  async runMigrate() { await window.EC.api('/api/student-suite/migrate', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds, toClass: document.getElementById('migCls').value, toSection: document.getElementById('migSec').value, toSession: document.getElementById('migSes').value }) }); this.pickedIds = []; alert('Migrated!'); await this.loadList(); window.EC.renderApp(); },
  async runBulkDelete() { if (!confirm(`Delete ${this.pickedIds.length} students?`)) return; await window.EC.api('/api/student-suite/delete-bulk', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds }) }); this.pickedIds = []; alert('Moved to Vault!'); await this.loadList(); window.EC.renderApp(); },
  exportEsifCsv() { const l = ['SL,RegNo,Name,Father,Mother,DOB,Gender,Religion,Group', ...this.rep.students.map((s, i) => `${i+1},"${s.reg_no||s.student_uid}","${s.name}","${s.father_name}","${s.mother_name}","${s.dob}","${s.gender}","${s.religion}","${s.group_name}"`)]; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([l.join('\n')])); a.download = 'esif-board-export.csv'; a.click(); },
  async issueAndPrintDoc(e, docType) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    const st = this.rep.students.find(x => x.id === f.studentId), t = this.rep.tenant;
    const res = await window.EC.api('/api/student-suite/issue-doc', { method: 'POST', body: JSON.stringify({ ...f, docType }) });
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=${encodeURIComponent(location.origin + '/verify/' + res.certCode)}`;
    const isBn = docType === 'Prottoyon Potro';
    window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:740px;margin:auto;padding:34px;border:3px double #0B1F3A">
      <div style="display:flex;justify-content:space-between;align-items:center"><img src="/logo.svg" style="width:55px"><div style="text-align:center"><h2 style="margin:0">${window.EC.esc(t.name)}</h2><small>EIIN: ${window.EC.esc(t.eiin)} | ${window.EC.esc(t.address||'')}</small><h3 style="margin-top:8px;text-decoration:underline">${isBn ? 'প্রত্যয়নপত্র (Prottoyon Potro)' : docType.toUpperCase()}</h3></div><img src="${qr}" style="width:68px"></div>
      <p style="margin-top:24px;font-size:15px;line-height:2">${isBn
        ? `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <b>${window.EC.esc(st.name_bn||st.name)}</b>, পিতা: <b>${window.EC.esc(st.father_name_bn||st.father_name)}</b>, মাতা: <b>${window.EC.esc(st.mother_name_bn||st.mother_name)}</b>, শ্রেণি: <b>${window.EC.esc(st.class_name)}</b>, শাখা: <b>${window.EC.esc(st.section)}</b>, রোল: <b>${st.roll}</b> — অত্র প্রতিষ্ঠানের একজন নিয়মিত শিক্ষার্থী। ${window.EC.esc(f.reason||'')}`
        : `This is to certify that <b>${window.EC.esc(st.name)}</b> (ID: <b>${window.EC.esc(st.student_uid)}</b>), son/daughter of <b>${window.EC.esc(st.father_name)}</b> and <b>${window.EC.esc(st.mother_name)}</b>, Class: <b>${window.EC.esc(st.class_name)}</b>, Roll: <b>${st.roll}</b>${f.boardRoll ? `, Board Roll: <b>${window.EC.esc(f.boardRoll)}</b>, Reg: <b>${window.EC.esc(f.boardReg)}</b>, GPA: <b>${window.EC.esc(f.gpa)}</b>` : ''}. ${window.EC.esc(f.reason||'')}`
      }</p>
      <div style="margin-top:46px;display:flex;justify-content:space-between"><span>No: <b>${res.certCode}</b></span><span><b>Principal / Headmaster</b></span></div>
    </div>`;
    await this.loadReports(); window.EC.renderApp();
  }
};
