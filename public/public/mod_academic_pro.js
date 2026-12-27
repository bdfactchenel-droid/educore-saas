window.EduCoreAcademicPro = {
  hub: null,
  loadedKey: '',
  loading: false,
  subTab: 'students',
  search: '',
  filterClass: 'All',
  filterStatus: 'All',
  addSession: '2027',
  addClass: 'Class 9',
  autoCode: '',
  autoRoll: '',
  draftPhoto: '',
  detail: null,
  detailTab: 'personal',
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
      await this.loadAutoDefaults();
    } finally {
      this.loading = false;
    }
  },

  async loadAutoDefaults() {
    try {
      const r = await window.EC.api(`/api/academic-pro/next-defaults?className=${encodeURIComponent(this.addClass)}&sessionYear=${encodeURIComponent(this.addSession)}`);
      this.autoCode = r.nextCode || '';
      this.autoRoll = r.nextRoll || 1;
    } catch {}
  },

  async openStudent(id, tab = 'personal') {
    this.detailTab = tab;
    this.draftPhoto = '';
    this.detail = await window.EC.api('/api/academic-pro/student-detail/' + id);
    this.subTab = 'folder';
    window.EC.renderApp();
  },

  compressImage(file, cb) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const w = 220, h = 260;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        const scale = Math.max(w / img.width, h / img.height);
        const dw = img.width * scale, dh = img.height * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        cb(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  },

  onPickAddPhoto(e) {
    const f = e.target.files[0];
    this.compressImage(f, (dataUrl) => {
      this.draftPhoto = dataUrl;
      const prev = document.getElementById('apAddPhotoPrev');
      if (prev) prev.src = dataUrl;
    });
  },

  onPickEditPhoto(e) {
    const f = e.target.files[0];
    this.compressImage(f, (dataUrl) => {
      this.draftPhoto = dataUrl;
      const prev = document.getElementById('apEditPhotoPrev');
      if (prev) prev.src = dataUrl;
    });
  },

  syncPromoSelection() {
    if (!this.hub) return;
    this.selectedPromoIds = (this.hub.students || [])
      .filter(s => s.status === 'Active' && s.class_name === this.promoFromClass)
      .map(s => s.id);
  },

  avatarUrl(photo, name) {
    if (photo) return photo;
    const letter = encodeURIComponent(String(name || 'S').trim().charAt(0).toUpperCase() || 'S');
    return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140"><rect width="100%" height="100%" fill="%23E2E8F0"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="48" font-weight="bold" fill="%23475569">${letter}</text></svg>`;
  },

  buildSmartIdCardHtml(t, s, photo, serial) {
    const { esc } = window.EC;
    const brand = esc(t.brand_color || '#0B1F3A');
    const yr = new Date().getFullYear();
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=85x85&data=${encodeURIComponent(`${t.subdomain || 'ec'}|${s.student_uid}|${s.name}|${serial}`)}`;
    return `
      <div style="width:100%;max-width:360px;background:#FFF;border:1.5px solid ${brand};border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,.10);font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;break-inside:avoid;page-break-inside:avoid">
        <div style="background:${brand};color:#FFF;padding:10px 14px;border-bottom:3px solid #D4A13E;display:flex;align-items:center;gap:10px">
          <img src="/logo.svg" style="width:34px;height:34px;background:#FFF;padding:3px;border-radius:6px;flex-shrink:0">
          <div style="min-width:0;flex:1">
            <div style="font-size:13px;font-weight:700;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</div>
            <div style="font-size:9.5px;color:#F3D283;letter-spacing:.08em;font-weight:700;margin-top:2px">STUDENT IDENTITY CARD ${t.eiin ? `• EIIN ${esc(t.eiin)}` : ''}</div>
          </div>
        </div>
        <div style="padding:14px;display:flex;gap:12px;align-items:center;background:linear-gradient(180deg,#FFFFFF 0%,#F8FAFC 100%)">
          <div style="flex-shrink:0;text-align:center">
            <img src="${this.avatarUrl(photo, s.name)}" style="width:76px;height:90px;object-fit:cover;border-radius:6px;border:2px solid ${brand};display:block;background:#E2E8F0">
            <span style="display:inline-block;margin-top:5px;background:#FEE2E2;color:#991B1B;font-size:10px;font-weight:700;padding:1px 7px;border-radius:10px;border:1px solid #FECACA">Blood: ${esc(s.blood_group || 'N/A')}</span>
          </div>
          <div style="flex:1;min-width:0;font-size:11.5px;line-height:1.55;color:#1E293B">
            <div style="font-size:14.5px;font-weight:700;color:${brand};margin-bottom:2px">${esc(s.name)}</div>
            <div style="display:inline-block;background:#EFF6FF;color:#1E3A8A;border:1px solid #BFDBFE;padding:1px 7px;border-radius:4px;font-weight:700;font-size:11px;margin-bottom:4px">ID: ${esc(s.student_uid)}</div>
            <div><b>Class:</b> ${esc(s.class_name)} (${esc(s.section || 'A')})</div>
            <div><b>Roll:</b> ${s.roll} &nbsp;|&nbsp; <b>Group:</b> ${esc(s.group_name || 'General')}</div>
            <div><b>Guardian:</b> ${esc(s.guardian_phone)}</div>
          </div>
        </div>
        <div style="background:#F1F5F9;border-top:1px dashed #CBD5E1;padding:8px 14px;display:flex;justify-content:space-between;align-items:center">
          <div style="font-size:9.5px;color:#475569;line-height:1.4">
            <div>Valid: <b>${yr}-${yr + 1}</b></div>
            <div>Card No: ${esc(serial)}</div>
            <div style="margin-top:8px;border-top:1px solid #64748B;display:inline-block;padding-top:1px;font-weight:700;color:#0F172A">${esc(t.principal_name || 'Principal / Head')}</div>
          </div>
          <img src="${qr}" style="width:52px;height:52px;border:1px solid #CBD5E1;background:#FFF;padding:2px;border-radius:4px">
        </div>
      </div>`;
  },

  render() {
    if (!this.hub || this.loadedKey !== this.currentKey()) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">Loading Student & Result Suite...</div>';
    }

    const tabs = [
      ['students', 'Students & Auto Admission'],
      ...(this.detail ? [['folder', `Profile: ${this.detail.student.name}`]] : []),
      ['results', 'Auto Exam & Result Setup'],
      ['promotion', 'Bulk Promotion Wizard'],
      ['print', 'Batch A4 ID & Admit Cards'],
      ['tests', 'System Tests']
    ];

    return `
      <div class="tabs-bar">
        ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCoreAcademicPro.subTab='${k}';window.EC.renderApp()">${window.EC.esc(lbl)}</button>`).join('')}
      </div>
      ${this.subTab === 'students' ? this.renderStudents() : ''}
      ${this.subTab === 'folder' && this.detail ? this.renderStudentFolder() : ''}
      ${this.subTab === 'results' ? this.renderAutoResults() : ''}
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

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Total Students</div><div class="ec-kpi-val">${h.students.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Active</div><div class="ec-kpi-val">${h.students.filter(s => s.status === 'Active').length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Photos Uploaded</div><div class="ec-kpi-val">${Object.keys(h.photoMap || {}).length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Next Auto ID</div><div class="ec-kpi-val">${esc(this.autoCode || 'Auto')}</div></div>
      </div>

      <div class="ec-card">
        <h3>Auto Student Admission (Auto ID, Auto Roll & Photo Upload)</h3>
        <form onsubmit="EduCoreAcademicPro.createStudent(event)" style="margin-top:10px">
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:12px;background:#F8FAFC;padding:12px;border:1px solid var(--ec-border);border-radius:6px">
            <img id="apAddPhotoPrev" src="${this.avatarUrl(this.draftPhoto, 'S')}" style="width:68px;height:80px;object-fit:cover;border-radius:6px;border:2px solid var(--ec-navy);background:#FFF">
            <div>
              <label>Upload Student Photo (Optional — Auto Compressed)</label>
              <input type="file" accept="image/*" onchange="EduCoreAcademicPro.onPickAddPhoto(event)" style="width:auto;background:#FFF">
            </div>
          </div>
          <div class="ec-grid">
            <div><label>Session Year</label><input name="sessionYear" value="${esc(this.addSession)}" onchange="EduCoreAcademicPro.addSession=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())" required></div>
            <div><label>Auto Student ID</label><input value="${esc(this.autoCode)}" readonly style="background:#EFF6FF;font-weight:700;color:var(--ec-navy)"></div>
            <div><label>Class</label><select name="className" onchange="EduCoreAcademicPro.addClass=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())">${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option ${this.addClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
            <div><label>Auto Next Roll</label><input name="roll" type="number" value="${this.autoRoll}" required></div>
            <div><label>Student Full Name</label><input name="name" required placeholder="Full Name"></div>
            <div><label>Section</label><input name="section" value="A"></div>
            <div><label>Group</label><select name="groupName"><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
            <div><label>Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>Father Name</label><input name="fatherName"></div>
            <div><label>Mother Name</label><input name="motherName"></div>
            <div><label>Guardian Mobile</label><input name="guardianPhone" required placeholder="017..."></div>
            <div><label>Blood Group</label><select name="bloodGroup"><option>A+</option><option>B+</option><option>O+</option><option>AB+</option><option>A-</option><option>B-</option><option>O-</option></select></div>
            <div><label>Address</label><input name="presentAddress"></div>
          </div>
          <button class="btn btn-primary">Save Student Profile</button>
        </form>
      </div>

      <div class="ec-card">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input style="max-width:240px" placeholder="Search ID, name, roll, phone..." value="${esc(this.search)}" oninput="EduCoreAcademicPro.search=this.value;window.EC.renderApp()">
          <select style="width:auto" onchange="EduCoreAcademicPro.filterClass=this.value;window.EC.renderApp()">
            <option value="All">All Classes</option>
            ${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option ${this.filterClass === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select style="width:auto" onchange="EduCoreAcademicPro.filterStatus=this.value;window.EC.renderApp()">
            <option value="All">All Status</option>
            <option value="Active" ${this.filterStatus === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${this.filterStatus === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>

        <div class="ec-table-wrap"><table>
          <thead><tr><th>Photo</th><th>Student ID</th><th>Name & Class</th><th>Guardian</th><th>Status</th><th>Open Separated Folder</th></tr></thead>
          <tbody>${list.map(s => {
            const ph = h.photoMap?.[s.id] || '';
            return `
              <tr>
                <td><img src="${this.avatarUrl(ph, s.name)}" style="width:36px;height:42px;object-fit:cover;border-radius:4px;border:1px solid #CBD5E1"></td>
                <td><b>${esc(s.student_uid)}</b></td>
                <td><b>${esc(s.name)}</b><br><small>${esc(s.class_name)} (${esc(s.section)}) • Roll #${s.roll}</small></td>
                <td>${esc(s.guardian_phone)}</td>
                <td><span class="badge ${s.status === 'Active' ? 'badge-ok' : 'badge-err'}">${esc(s.status)}</span></td>
                <td style="display:flex;gap:4px;flex-wrap:wrap">
                  <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.openStudent('${s.id}','personal')">Open Profile</button>
                  <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.openStudent('${s.id}','idcard')">Smart ID</button>
                  <button class="btn btn-sm ${s.status === 'Active' ? 'btn-danger' : 'btn-success'}" onclick="EduCoreAcademicPro.toggleStatus('${s.id}','${s.status === 'Active' ? 'Inactive' : 'Active'}')">${s.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="6">No matching students.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  renderStudentFolder() {
    const { esc, S } = window.EC;
    const d = this.detail;
    const s = d.student;
    const ph = this.draftPhoto || d.photo;
    const ftabs = [
      ['personal', '1. Personal & Photo'],
      ['guardian', '2. Guardian & Address'],
      ['academic', '3. Academic & History'],
      ['idcard', '4. Smart ID Card'],
      ['records', '5. Attendance, Fees & Results']
    ];

    return `
      <div class="ec-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-left:4px solid var(--ec-navy)">
        <div style="display:flex;align-items:center;gap:12px">
          <img src="${this.avatarUrl(ph, s.name)}" style="width:58px;height:68px;object-fit:cover;border-radius:6px;border:2px solid var(--ec-navy)">
          <div>
            <h3 style="margin:0">${esc(s.name)} <span class="badge ${s.status === 'Active' ? 'badge-ok' : 'badge-err'}">${esc(s.status)}</span></h3>
            <div style="font-size:12.5px;color:var(--ec-muted)">ID: <b>${esc(s.student_uid)}</b> • ${esc(s.class_name)} (${esc(s.section)}) • Roll #${s.roll}</div>
          </div>
        </div>
        <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.subTab='students';window.EC.renderApp()">← All Students</button>
      </div>

      <div class="tabs-bar">
        ${ftabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.detailTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCoreAcademicPro.detailTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
      </div>

      ${this.detailTab === 'personal' ? `
        <div class="ec-card">
          <h4>Personal Information & Photo Update</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:12px;background:#F8FAFC;padding:12px;border-radius:6px;border:1px solid var(--ec-border)">
              <img id="apEditPhotoPrev" src="${this.avatarUrl(ph, s.name)}" style="width:82px;height:96px;object-fit:cover;border-radius:6px;border:2px solid var(--ec-navy)">
              <div>
                <label>Change Student Photo (Phone Gallery / Camera)</label>
                <input type="file" accept="image/*" onchange="EduCoreAcademicPro.onPickEditPhoto(event)" style="width:auto;background:#FFF">
              </div>
            </div>
            <div class="ec-grid">
              <div><label>Full Name</label><input name="name" value="${esc(s.name)}" required></div>
              <div><label>Gender</label><select name="gender"><option ${s.gender === 'Male' ? 'selected' : ''}>Male</option><option ${s.gender === 'Female' ? 'selected' : ''}>Female</option></select></div>
              <div><label>Blood Group</label><input name="bloodGroup" value="${esc(s.blood_group || 'N/A')}"></div>
              <div><label>Status</label><select name="status"><option ${s.status === 'Active' ? 'selected' : ''}>Active</option><option ${s.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
            </div>
            <button class="btn btn-primary">Save Personal & Photo</button>
          </form>
        </div>
      ` : ''}

      ${this.detailTab === 'guardian' ? `
        <div class="ec-card">
          <h4>Guardian & Contact Details</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div class="ec-grid">
              <div><label>Father Name</label><input name="fatherName" value="${esc(s.father_name || '')}"></div>
              <div><label>Mother Name</label><input name="motherName" value="${esc(s.mother_name || '')}"></div>
              <div><label>Guardian Mobile</label><input name="guardianPhone" value="${esc(s.guardian_phone || '')}" required></div>
              <div><label>Present Address</label><input name="presentAddress" value="${esc(s.present_address || '')}"></div>
            </div>
            <button class="btn btn-primary">Save Guardian Info</button>
          </form>
        </div>
      ` : ''}

      ${this.detailTab === 'academic' ? `
        <div class="ec-card">
          <h4>Current Academic Placement</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div class="ec-grid">
              <div><label>Class</label><select name="className">${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option ${s.class_name === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
              <div><label>Section</label><input name="section" value="${esc(s.section || 'A')}"></div>
              <div><label>Group</label><select name="groupName">${['General','Science','Business','Humanities'].map(g => `<option ${s.group_name === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
              <div><label>Roll Number</label><input name="roll" type="number" value="${s.roll}" required></div>
            </div>
            <button class="btn btn-primary">Update Academic Placement</button>
          </form>
        </div>
        <div class="ec-card">
          <h4>Session Enrollment History</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Session</th><th>Code</th><th>Class</th><th>Section</th><th>Roll</th><th>Status</th></tr></thead>
            <tbody>${(d.enrollments || []).map(r => `<tr><td><b>${esc(r.session_year)}</b></td><td>${esc(r.student_code)}</td><td>${esc(r.class_name)}</td><td>${esc(r.section)}</td><td>${r.roll_no}</td><td><span class="badge ${r.status === 'Active' ? 'badge-ok' : 'badge-warn'}">${esc(r.status)}</span></td></tr>`).join('') || '<tr><td colspan="6">Current session only.</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}

      ${this.detailTab === 'idcard' ? `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px">
            <h4>World-Class Smart Student ID Card</h4>
            <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.printSingleId()">Print This ID Card</button>
          </div>
          <div style="display:flex;justify-content:center">${this.buildSmartIdCardHtml(S.data.tenant, s, ph, s.student_uid)}</div>
        </div>
      ` : ''}

      ${this.detailTab === 'records' ? `
        <div class="ec-grid">
          <div class="ec-card">
            <h4>Recent Attendance (${d.attendance.length})</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Date</th><th>Status</th></tr></thead><tbody>${d.attendance.slice(0, 10).map(a => `<tr><td>${esc(a.att_date)}</td><td><span class="badge ${a.status === 'Present' ? 'badge-ok' : 'badge-err'}">${esc(a.status)}</span></td></tr>`).join('') || '<tr><td colspan="2">No attendance records.</td></tr>'}</tbody></table></div>
          </div>
          <div class="ec-card">
            <h4>Fee Receipts (${d.fees.length})</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Receipt</th><th>Purpose</th><th>Amount</th></tr></thead><tbody>${d.fees.map(f => `<tr><td><b>${esc(f.receipt_no)}</b></td><td>${esc(f.fee_month)}</td><td>৳${f.amount}</td></tr>`).join('') || '<tr><td colspan="3">No fee records.</td></tr>'}</tbody></table></div>
          </div>
        </div>
        <div class="ec-card">
          <h4>Subject-Wise Exam Results</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Exam</th><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th><th>Status</th></tr></thead><tbody>${d.results.map(r => `<tr><td><b>${esc(r.exam_name)}</b></td><td>${esc(r.subject_name)}</td><td>${r.total_obtained}/${r.total_full}</td><td><span class="badge ${r.result_status === 'Pass' ? 'badge-ok' : 'badge-err'}">${esc(r.grade)}</span></td><td>${Number(r.gpa || 0).toFixed(2)}</td><td>${esc(r.fail_reason || r.result_status)}</td></tr>`).join('') || '<tr><td colspan="6">No exam marks entered yet.</td></tr>'}</tbody></table></div>
        </div>
      ` : ''}
    `;
  },

  renderAutoResults() {
    const { esc } = window.EC;
    const h = this.hub;
    return `
      <div class="ec-card" style="border-left:4px solid var(--ec-teal)">
        <h3>1-Click Auto Exam & NCTB Subject Setup</h3>
        <p style="color:var(--ec-muted);margin:4px 0 12px">হাতে সব বিষয় বানাতে হবে না! ক্লাস ও পরীক্ষার নাম দিয়ে ক্লিক করলেই অটোমেটিক **বাংলা, ইংরেজি, গণিত, বিজ্ঞান, আইসিটি ও ধর্ম** বিষয়গুলোর CQ/MCQ পাস নম্বরসহ পুরো পরীক্ষা তৈরি হয়ে যাবে।</p>
        <form onsubmit="EduCoreAcademicPro.autoSetupExam(event)">
          <div class="ec-grid">
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option selected>Class 9</option><option>Class 10</option><option>Class 11</option></select></div>
            <div><label>Exam Name</label><input name="examName" value="Annual Examination ${new Date().getFullYear()}" required></div>
            <div><label>Exam Type</label><select name="examType"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Model Test</option><option>Test Examination</option></select></div>
            <div><label>Session</label><input name="sessionYear" value="2026"></div>
          </div>
          <button class="btn btn-primary">1-Click Auto Create Exam & Subjects</button>
        </form>
      </div>

      <div class="ec-card">
        <h3>Configured Examinations — Quick Mark Entry & Result Generator</h3>
        <div class="ec-table-wrap" style="margin-top:10px"><table>
          <thead><tr><th>Exam Name</th><th>Class</th><th>Session</th><th>Published</th><th>Actions</th></tr></thead>
          <tbody>${(h.exams || []).map(ex => `
            <tr>
              <td><b>${esc(ex.exam_name)}</b></td>
              <td>${esc(ex.class_name)}</td>
              <td>${esc(ex.session_year)}</td>
              <td><span class="badge ${ex.is_published ? 'badge-ok' : 'badge-warn'}">${ex.is_published ? 'Published' : 'Draft'}</span></td>
              <td style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${ex.id}','entry')">Enter Marks</button>
                <button class="btn btn-success btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${ex.id}','tabulation')">Generate Result & Merit</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="5">কোনো পরীক্ষা তৈরি নেই—উপরের 1-Click বাটনে চাপুন!</td></tr>'}</tbody>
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
        <div class="ec-grid" style="margin-top:10px">
          <div><label>From Session</label><input value="${esc(this.promoFromSession)}" onchange="EduCoreAcademicPro.promoFromSession=this.value"></div>
          <div><label>From Class</label><select onchange="EduCoreAcademicPro.promoFromClass=this.value;EduCoreAcademicPro.syncPromoSelection();window.EC.renderApp()">${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11'].map(c => `<option ${this.promoFromClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div><label>To Session</label><input value="${esc(this.promoToSession)}" onchange="EduCoreAcademicPro.promoToSession=this.value"></div>
          <div><label>To Class</label><select onchange="EduCoreAcademicPro.promoToClass=this.value">${['Class 7','Class 8','Class 9','Class 10','Class 11','Class 12','Graduated'].map(c => `<option ${this.promoToClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div><label>Target Section</label><input value="${esc(this.promoToSection)}" onchange="EduCoreAcademicPro.promoToSection=this.value"></div>
          <div style="display:flex;align-items:end"><label class="chk"><input type="checkbox" ${this.promoKeepRoll ? 'checked' : ''} onchange="EduCoreAcademicPro.promoKeepRoll=this.checked"> Keep Same Roll</label></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0">
          <b>Eligible Active Students: ${candidates.length} (Selected: ${this.selectedPromoIds.length})</b>
          <div style="display:flex;gap:6px">
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=${JSON.stringify(candidates.map(x => x.id))};window.EC.renderApp()">Select All</button>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=[];window.EC.renderApp()">Clear</button>
          </div>
        </div>
        <div class="ec-table-wrap"><table>
          <thead><tr><th>Pick</th><th>ID</th><th>Name</th><th>Section</th><th>Roll</th></tr></thead>
          <tbody>${candidates.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.selectedPromoIds.includes(s.id) ? 'checked' : ''} onchange="EduCoreAcademicPro.togglePromoId('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.section)}</td><td>${s.roll}</td></tr>`).join('') || '<tr><td colspan="5">No active students.</td></tr>'}</tbody>
        </table></div>
        <button class="btn btn-primary" style="margin-top:12px" onclick="EduCoreAcademicPro.runPromotion()">Execute Bulk Promotion</button>
      </div>
    `;
  },

  renderBatchPrint() {
    const { esc } = window.EC;
    const h = this.hub;
    return `
      <div class="ec-card">
        <h3>One-Click A4 Batch Smart ID Cards & Admit Cards</h3>
        <form onsubmit="EduCoreAcademicPro.generatePrintBatch(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Document Type</label><select name="batchType" onchange="document.getElementById('bpExamBox').style.display=this.value==='admit_card'?'block':'none'"><option value="id_card">Smart ID Cards (A4 Grid with Photo & QR)</option><option value="admit_card">Exam Admit Cards (with Photo & Subjects)</option></select></div>
            <div><label>Class</label><select name="className"><option value="All">All Classes</option>${['Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'].map(c => `<option>${c}</option>`).join('')}</select></div>
            <div><label>Section</label><input name="section" value="All"></div>
            <div id="bpExamBox" style="display:none"><label>Examination</label><select name="examId">${(h.exams || []).map(e => `<option value="${e.id}">${esc(e.exam_name)} (${esc(e.class_name)})</option>`).join('') || '<option value="">Create Exam First</option>'}</select></div>
          </div>
          <button class="btn btn-primary">Generate A4 Print Sheet</button>
        </form>
      </div>
      <div class="ec-card">
        <h3>Print Batches History</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Batch Serial</th><th>Type</th><th>Count</th><th>Generated By</th><th>Time</th></tr></thead>
          <tbody>${(h.batches || []).map(b => `<tr><td><b>${esc(b.serial_prefix)}</b></td><td>${esc(b.batch_type)}</td><td>${b.item_count}</td><td>${esc(b.generated_by)}</td><td>${esc(b.generated_at)}</td></tr>`).join('') || '<tr><td colspan="5">No print batches yet.</td></tr>'}</tbody>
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
          <div><h3>System Verification Tests</h3><small style="color:var(--ec-muted)">Tests Auto ID, Photo table isolation, Promotion guards, Tenant isolation & BD Exam rules.</small></div>
          <button class="btn btn-primary" onclick="EduCoreAcademicPro.runTests()">Run Verification Tests</button>
        </div>
        ${tr ? `<div class="ec-table-wrap" style="margin-top:12px"><table><thead><tr><th>Scenario</th><th>Expected</th><th>Actual</th><th>Status</th></tr></thead><tbody>${tr.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.expected)}</td><td>${esc(t.actual)}</td><td><span class="badge ${t.ok ? 'badge-ok' : 'badge-err'}">${t.ok ? 'PASS' : 'FAIL'}</span></td></tr>`).join('')}</tbody></table></div>` : ''}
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
      const payload = Object.fromEntries(new FormData(e.target));
      if (this.draftPhoto) payload.photoData = this.draftPhoto;
      const res = await window.EC.api('/api/academic-pro/students', { method: 'POST', body: JSON.stringify(payload) });
      this.draftPhoto = '';
      alert(`Student Added! Auto ID: ${res.studentCode} • Roll: ${res.roll}`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async saveFolderEdit(e, id) {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(e.target));
      if (this.draftPhoto) payload.photoData = this.draftPhoto;
      await window.EC.api('/api/academic-pro/students/' + id, { method: 'PATCH', body: JSON.stringify(payload) });
      this.draftPhoto = '';
      alert('Profile Updated!');
      await this.openStudent(id, this.detailTab);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async toggleStatus(id, status) {
    await window.EC.api('/api/academic-pro/students/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
    await this.ensureHub(true);
    await window.EC.refreshData();
  },

  async autoSetupExam(e) {
    e.preventDefault();
    try {
      const res = await window.EC.api('/api/academic-pro/auto-setup-exam', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      if (typeof BDExam !== 'undefined') BDExam.cfg = null;
      alert(`Exam Created & ${res.addedSubjects} Board Subjects Auto-Configured!`);
      await this.ensureHub(true);
      window.EC.renderApp();
    } catch (err) { alert(err.message); }
  },

  jumpToExam(examId, subTab) {
    if (typeof BDExam !== 'undefined') {
      BDExam.cfg = null;
      BDExam.sel.examId = examId;
      BDExam.subTab = subTab;
    }
    window.EC.S.tab = 'exams';
    window.EC.renderApp();
  },

  printSingleId() {
    const { S, renderApp } = window.EC;
    const s = this.detail.student;
    const ph = this.draftPhoto || this.detail.photo;
    S.printHtml = `<div id="printZone" style="display:flex;justify-content:center;padding:20px">${this.buildSmartIdCardHtml(S.data.tenant, s, ph, s.student_uid)}</div>`;
    renderApp();
  },

  async runPromotion() {
    if (!this.selectedPromoIds.length) return alert('Select at least one student');
    if (!confirm(`Promote ${this.selectedPromoIds.length} students?`)) return;
    try {
      const res = await window.EC.api('/api/academic-pro/promote', {
        method: 'POST',
        body: JSON.stringify({
          fromSession: this.promoFromSession, toSession: this.promoToSession,
          fromClass: this.promoFromClass, toClass: this.promoToClass,
          toSection: this.promoToSection, keepRoll: this.promoKeepRoll, studentIds: this.selectedPromoIds
        })
      });
      alert(`Promoted ${res.promotedCount} students to ${res.toClass} (${res.toSession})!`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async generatePrintBatch(e) {
    e.preventDefault();
    try {
      const data = await window.EC.api('/api/academic-pro/print-batch', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      const { S, esc, renderApp } = window.EC;
      const t = data.tenant, brand = esc(t.brand_color || '#0B1F3A');

      if (data.batchType === 'id_card') {
        S.printHtml = `
          <style>@page{size:A4 portrait;margin:8mm}.id-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;justify-items:center}</style>
          <div id="printZone">
            <div style="margin-bottom:8px;font-size:11px;color:#475569">Batch: <b>${esc(data.serialPrefix)}</b> • Total Cards: <b>${data.students.length}</b></div>
            <div class="id-grid">
              ${data.students.map((s, idx) => this.buildSmartIdCardHtml(t, s, data.photoMap?.[s.id] || '', `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`)).join('')}
            </div>
          </div>`;
      } else {
        const examName = data.exam ? data.exam.exam_name : 'TERM EXAMINATION';
        const subjList = (data.subjects || []).map(x => esc(x.subject_name)).join(', ') || 'As per routine';
        S.printHtml = `
          <style>@page{size:A4 portrait;margin:10mm}.adm-card{border:2px solid ${brand};border-radius:6px;padding:16px;margin-bottom:16px;background:#FFF;break-inside:avoid;page-break-inside:avoid}</style>
          <div id="printZone">
            ${data.students.map((s, idx) => {
              const serial = `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`;
              const ph = data.photoMap?.[s.id] || '';
              const qr = `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(`${t.name}|${examName}|${s.student_uid}|Roll:${s.roll}|${serial}`)}`;
              return `
                <div class="adm-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid ${brand};padding-bottom:8px;margin-bottom:10px;gap:10px">
                    <img src="/logo.svg" style="width:44px;height:44px">
                    <div style="text-align:center;flex:1">
                      <h3 style="margin:0;color:${brand}">${esc(t.name)}</h3>
                      <b style="font-size:13px">EXAMINATION ADMIT CARD — ${esc(examName)}</b><br>
                      <small>Serial: ${esc(serial)} | EIIN: ${esc(t.eiin || 'N/A')}</small>
                    </div>
                    <img src="${this.avatarUrl(ph, s.name)}" style="width:56px;height:66px;object-fit:cover;border:1.5px solid ${brand};border-radius:4px">
                  </div>
                  <div style="display:grid;grid-template-columns:1.3fr 1fr auto;gap:8px;align-items:center">
                    <div style="font-size:12.5px;line-height:1.6">
                      <div><b>Name:</b> ${esc(s.name)}</div>
                      <div><b>Student ID:</b> ${esc(s.student_uid)}</div>
                      <div><b>Guardian:</b> ${esc(s.guardian_phone)}</div>
                    </div>
                    <div style="font-size:12.5px;line-height:1.6">
                      <div><b>Class:</b> ${esc(s.class_name)} (${esc(s.section)})</div>
                      <div><b>Exam Roll:</b> <b style="font-size:14px">${s.roll}</b></div>
                      <div><b>Group:</b> ${esc(s.group_name)}</div>
                    </div>
                    <img src="${qr}" style="width:58px;height:58px;border:1px solid #CBD5E1;padding:2px">
                  </div>
                  <div style="margin-top:8px;font-size:12px;background:#F8FAFC;padding:6px 8px;border:1px solid #E2E8F0;border-radius:4px"><b>Subjects:</b> ${subjList}</div>
                  <div style="display:flex;justify-content:space-between;margin-top:24px;font-size:11.5px;color:#334155">
                    <span>Examinee Signature</span>
                    <span>Exam Controller</span>
                    <span><b>${esc(t.principal_name || 'Principal / Headmaster')}</b></span>
                  </div>
                </div>`;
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
