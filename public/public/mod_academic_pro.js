window.EduCoreAcademicPro = {
  hub: null,
  loadedKey: '',
  loading: false,
  subTab: 'students',
  search: '',
  filterClass: 'All',
  filterStatus: 'All',
  addSession: '2027',
  addClass: 'SIX',
  autoCode: '',
  autoRoll: '',
  draftPhoto: '',
  detail: null,
  detailTab: 'personal',
  promoFromClass: 'SIX',
  promoFromSession: '2026',
  promoToClass: 'SEVEN',
  promoToSession: '2027',
  promoToSection: 'A',
  promoKeepRoll: true,
  selectedPromoIds: [],
  printClass: 'All',
  printSection: 'All',
  printBatchType: 'admit_card',
  printPickedIds: [],
  seatRoom: 'Room-101',
  seatStart: 1,
  seatPerBench: 2,
  seatMode: 'stickers',
  showAdmitSettings: false,
  testResult: null,

  toast(msg, type = 'ok') {
    if (window.EC && window.EC.toast) window.EC.toast(msg, type);
    else alert(msg);
  },

  currentKey() {
    const { S } = window.EC;
    return `${S.data?.tenant?.id || ''}::${S.user?.id || S.user?.userId || ''}`;
  },

  getClassList(includeAll = false) {
    const h = this.hub || {};
    const fromStds = (h.students || []).map(s => s.class_name).filter(Boolean);
    const list = Array.from(new Set([...(h.masterClasses || []), ...fromStds, 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].filter(Boolean)));
    return includeAll ? ['All', ...list] : list;
  },

  getSessionList() {
    const h = this.hub || {};
    return Array.from(new Set([...(h.sessions || []).map(x => x.session_name), '2026', '2027', '2028'].filter(Boolean)));
  },

  async ensureHub(force = false) {
    const k = this.currentKey();
    if (!force && this.hub && this.loadedKey === k) return;
    if (this.loading) return;
    this.loading = true;
    try {
      this.hub = await window.EC.api('/api/academic-pro/hub');
      this.loadedKey = k;
      const cls = this.getClassList(false);
      if (cls.length && !cls.includes(this.addClass)) this.addClass = cls[0];
      if (cls.length && !cls.includes(this.promoFromClass)) this.promoFromClass = cls[0];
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
      return '<div class="ec-card">Loading Enrollment, Admit Card & Seat Plan Suite...</div>';
    }

    const tabs = [
      ['students', 'Students & Quick Admission'],
      ...(this.detail ? [['folder', `Profile: ${this.detail.student.name}`]] : []),
      ['print', 'Admit Cards, Seat Plan & ID Cards'],
      ['promotion', 'Bulk Promotion Wizard'],
      ['results', '1-Click Auto Exam Setup'],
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
    const clsList = this.getClassList(false);
    const sesList = this.getSessionList();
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
        <div class="ec-card"><div class="ec-kpi-label">Photos Synced</div><div class="ec-kpi-val">${Object.keys(h.photoMap || {}).length}</div></div>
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
            <div><label>Session Year</label><select name="sessionYear" onchange="EduCoreAcademicPro.addSession=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())">${sesList.map(y=>`<option value="${esc(y)}" ${this.addSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
            <div><label>Auto Student ID</label><input value="${esc(this.autoCode)}" readonly style="background:#EFF6FF;font-weight:700;color:var(--ec-navy)"></div>
            <div><label>Class</label><select name="className" onchange="EduCoreAcademicPro.addClass=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())">${clsList.map(c => `<option ${this.addClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
            <div><label>Auto Next Roll</label><input name="roll" type="number" value="${this.autoRoll}" required></div>
            <div><label>Student Full Name</label><input name="name" required placeholder="Full Name"></div>
            <div><label>Section</label><input name="section" value="A"></div>
            <div><label>Group</label><select name="groupName"><option>GENERAL</option><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
            <div><label>Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>Father Name</label><input name="fatherName"></div>
            <div><label>Mother Name</label><input name="motherName"></div>
            <div><label>Guardian Mobile</label><input name="guardianPhone" required placeholder="017..."></div>
            <div><label>Blood Group</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>B+</option><option>O+</option><option>AB+</option><option>A-</option><option>B-</option><option>O-</option></select></div>
            <div><label>Address</label><input name="presentAddress"></div>
          </div>
          <button class="btn btn-primary">Save Student Profile</button>
        </form>
      </div>

      <div class="ec-card">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input style="max-width:240px" placeholder="Search ID, name, roll, phone..." value="${esc(this.search)}" oninput="EduCoreAcademicPro.search=this.value;window.EC.renderApp()">
          <select style="width:auto" onchange="EduCoreAcademicPro.filterClass=this.value;window.EC.renderApp()">
            ${this.getClassList(true).map(c => `<option value="${esc(c)}" ${this.filterClass === c ? 'selected' : ''}>${c==='All'?'All Classes':esc(c)}</option>`).join('')}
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
    const clsList = this.getClassList(false);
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
              <div><label>Class</label><select name="className">${clsList.map(c => `<option ${s.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
              <div><label>Section</label><input name="section" value="${esc(s.section || 'A')}"></div>
              <div><label>Group</label><select name="groupName">${['GENERAL','General','Science','Business','Humanities'].map(g => `<option ${s.group_name === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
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
    const { esc } = window.EC, h = this.hub, clsList = this.getClassList(false), sesList = this.getSessionList();
    return `
      <div class="ec-card" style="border-left:4px solid var(--ec-teal)">
        <h3>1-Click Auto Exam & NCTB Subject Setup</h3>
        <p style="color:var(--ec-muted);margin:4px 0 12px">ক্লাস ও পরীক্ষার নাম দিয়ে ক্লিক করলেই অটোমেটিক বাংলা, ইংরেজি, গণিত, বিজ্ঞান, আইসিটি ও ধর্ম বিষয়গুলোর CQ/MCQ পাস নম্বরসহ পুরো পরীক্ষা তৈরি হয়ে যাবে।</p>
        <form onsubmit="EduCoreAcademicPro.autoSetupExam(event)">
          <div class="ec-grid">
            <div><label>Class</label><select name="className">${clsList.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
            <div><label>Exam Name</label><input name="examName" value="Annual Examination ${new Date().getFullYear()}" required></div>
            <div><label>Exam Type</label><select name="examType"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Model Test</option><option>Test Examination</option></select></div>
            <div><label>Session</label><select name="sessionYear">${sesList.map(y=>`<option>${esc(y)}</option>`).join('')}</select></div>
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
                <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${esc(ex.class_name)}','${esc(ex.exam_name)}','${esc(ex.session_year)}','suite_marks')">Enter Marks</button>
                <button class="btn btn-success btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${esc(ex.class_name)}','${esc(ex.exam_name)}','${esc(ex.session_year)}','suite_rep_tab1')">Tabulation Result</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="5">কোনো পরীক্ষা তৈরি নেই—উপরের 1-Click বাটনে চাপুন!</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  renderPromotion() {
    const { esc } = window.EC, clsList = this.getClassList(false), sesList = this.getSessionList();
    const candidates = (this.hub.students || []).filter(s => s.status === 'Active' && s.class_name === this.promoFromClass);
    return `
      <div class="ec-card">
        <h3>Atomic Bulk Class Promotion Wizard</h3>
        <div class="ec-grid" style="margin-top:10px">
          <div><label>From Session</label><select onchange="EduCoreAcademicPro.promoFromSession=this.value">${sesList.map(y=>`<option ${this.promoFromSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
          <div><label>From Class</label><select onchange="EduCoreAcademicPro.promoFromClass=this.value;EduCoreAcademicPro.syncPromoSelection();window.EC.renderApp()">${clsList.map(c => `<option ${this.promoFromClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div><label>To Session</label><select onchange="EduCoreAcademicPro.promoToSession=this.value">${sesList.map(y=>`<option ${this.promoToSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
          <div><label>To Class</label><select onchange="EduCoreAcademicPro.promoToClass=this.value">${[...clsList, 'Graduated'].map(c => `<option ${this.promoToClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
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
    const { esc } = window.EC, h = this.hub;
    const clsList = this.getClassList(true);
    const admCfg = h.admitSettings || { instructions: '', show_subjects: 1, show_photo: 1, show_qr: 1 };
    const filtered = (h.students || []).filter(s =>
      (this.printClass === 'All' || s.class_name === this.printClass) &&
      (this.printSection === 'All' || (s.section || 'A') === this.printSection)
    );

    return `
      <div class="ec-card" style="background:linear-gradient(120deg,#F3F8FF 0%,#EAF7F3 100%);border-color:#D6E4F0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <h3 style="margin:0">Admit Cards, Exam Seat Plan & Smart ID Cards</h3>
          <small style="color:var(--ec-muted)">রুম/বেঞ্চ অনুযায়ী সিট প্ল্যান, বোর্ড-স্ট্যান্ডার্ড অ্যাডমিট কার্ড এবং QR-ভেরিফাইড A4 আইডি কার্ড প্রিন্ট করুন</small>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.showAdmitSettings=!EduCoreAcademicPro.showAdmitSettings;window.EC.renderApp()">${this.showAdmitSettings ? '✕ Close Settings' : '⚙ Admit Card Settings'}</button>
      </div>

      ${this.showAdmitSettings ? `
        <div class="ec-card" style="border-left:4px solid var(--ec-gold)">
          <h4 style="margin-bottom:8px">O Exam Admit Card Settings (প্রবেশপত্র সেটিংস)</h4>
          <form onsubmit="EduCoreAcademicPro.saveAdmitSettings(event)">
            <label>Instructions on Admit Card (পরীক্ষার্থীদের প্রতি নির্দেশাবলি)</label>
            <textarea name="instructions" rows="3" style="margin-bottom:10px">${esc(admCfg.instructions || '')}</textarea>
            <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px">
              <label class="chk"><input type="checkbox" name="showSubjects" ${Number(admCfg.show_subjects)!==0?'checked':''}> Show Subjects</label>
              <label class="chk"><input type="checkbox" name="showPhoto" ${Number(admCfg.show_photo)!==0?'checked':''}> Show Photo</label>
              <label class="chk"><input type="checkbox" name="showQr" ${Number(admCfg.show_qr)!==0?'checked':''}> Show QR Verification</label>
            </div>
            <button class="btn btn-primary btn-sm" type="submit">Save Admit Settings</button>
          </form>
        </div>` : ''}

      <div class="ec-card">
        <form onsubmit="EduCoreAcademicPro.generatePrintBatch(event)">
          <div class="ec-grid">
            <div>
              <label>Document Type</label>
              <select name="batchType" onchange="EduCoreAcademicPro.printBatchType=this.value;window.EC.renderApp()">
                <option value="admit_card" ${this.printBatchType==='admit_card'?'selected':''}>Exam Admit Cards (with Photo & QR)</option>
                <option value="seat_plan" ${this.printBatchType==='seat_plan'?'selected':''}>Exam Seat Plan (Desk Stickers & Room Chart)</option>
                <option value="id_card" ${this.printBatchType==='id_card'?'selected':''}>Smart ID Cards (A4 Grid with Photo & QR)</option>
              </select>
            </div>
            <div>
              <label>Class</label>
              <select name="className" onchange="EduCoreAcademicPro.printClass=this.value;EduCoreAcademicPro.printPickedIds=[];window.EC.renderApp()">
                ${clsList.map(c => `<option value="${esc(c)}" ${this.printClass===c?'selected':''}>${esc(c)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label>Section</label>
              <input name="section" value="${esc(this.printSection)}" onchange="EduCoreAcademicPro.printSection=this.value;EduCoreAcademicPro.printPickedIds=[];window.EC.renderApp()">
            </div>
            ${this.printBatchType !== 'id_card' ? `
              <div><label>Examination</label><select name="examId">${(h.exams || []).map(e => `<option value="${e.id}">${esc(e.exam_name)} (${esc(e.class_name)})</option>`).join('') || '<option value="">Default Term Exam</option>'}</select></div>
            ` : ''}
          </div>

          ${this.printBatchType === 'seat_plan' ? `
            <div class="ec-grid" style="background:#FAF7F1;padding:12px;border-radius:6px;border:1px solid #E5D9BF;margin-bottom:12px">
              <div><label>Room Name / No (রুম নম্বর)</label><input value="${esc(this.seatRoom)}" onchange="EduCoreAcademicPro.seatRoom=this.value"></div>
              <div><label>Starting Seat No (শুরুর সিট)</label><input type="number" min="1" value="${this.seatStart}" onchange="EduCoreAcademicPro.seatStart=Number(this.value)"></div>
              <div><label>Students Per Bench</label><select onchange="EduCoreAcademicPro.seatPerBench=Number(this.value)"><option value="1" ${this.seatPerBench===1?'selected':''}>1 per bench</option><option value="2" ${this.seatPerBench===2?'selected':''}>2 per bench</option><option value="3" ${this.seatPerBench===3?'selected':''}>3 per bench</option></select></div>
              <div><label>Seat Plan Print Format</label><select onchange="EduCoreAcademicPro.seatMode=this.value"><option value="stickers" ${this.seatMode==='stickers'?'selected':''}>Desk Stickers (বেঞ্চ স্টিকার)</option><option value="chart" ${this.seatMode==='chart'?'selected':''}>Room Door Chart (রুম চার্ট)</option></select></div>
            </div>` : ''}

          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <small style="color:var(--ec-muted)">Matched students: <b>${filtered.length}</b> • ${this.printPickedIds.length ? `Selected: <b>${this.printPickedIds.length}</b>` : 'All matched students will be printed'}</small>
            <button class="btn btn-primary" type="submit">Generate A4 Print Sheet</button>
          </div>
        </form>

        <div class="ec-table-wrap" style="max-height:230px;overflow-y:auto">
          <table>
            <thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreAcademicPro.toggleAllPrint(this.checked)"></th><th>ID</th><th>Name</th><th>Class / Sec</th><th>Roll</th></tr></thead>
            <tbody>
              ${filtered.slice(0, 120).map(s => `<tr>
                <td><input type="checkbox" style="width:auto" ${this.printPickedIds.includes(s.id)?'checked':''} onchange="EduCoreAcademicPro.toggleOnePrint('${s.id}',this.checked)"></td>
                <td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section||'A')})</td><td>${s.roll}</td>
              </tr>`).join('') || '<tr><td colspan="5">No matching students.</td></tr>'}
            </tbody>
          </table>
        </div>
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
          <div><h3>System Verification Tests</h3><small style="color:var(--ec-muted)">Tests Auto ID, Photo Sync, Promotion guards, Tenant isolation & BD Exam rules.</small></div>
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

  toggleAllPrint(ck) {
    const filtered = (this.hub.students || []).filter(s =>
      (this.printClass === 'All' || s.class_name === this.printClass) &&
      (this.printSection === 'All' || (s.section || 'A') === this.printSection)
    );
    this.printPickedIds = ck ? filtered.map(s => s.id) : [];
    window.EC.renderApp();
  },

  toggleOnePrint(id, ck) {
    if (ck && !this.printPickedIds.includes(id)) this.printPickedIds.push(id);
    if (!ck) this.printPickedIds = this.printPickedIds.filter(x => x !== id);
    window.EC.renderApp();
  },

  async saveAdmitSettings(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await window.EC.api('/api/academic-pro/admit-settings', {
        method: 'POST',
        body: JSON.stringify({
          instructions: fd.get('instructions'),
          showSubjects: fd.has('showSubjects'),
          showPhoto: fd.has('showPhoto'),
          showQr: fd.has('showQr')
        })
      });
      this.toast('Admit Card settings saved!');
      await this.ensureHub(true);
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async createStudent(e) {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(e.target));
      if (this.draftPhoto) payload.photoData = this.draftPhoto;
      const res = await window.EC.api('/api/academic-pro/students', { method: 'POST', body: JSON.stringify(payload) });
      this.draftPhoto = '';
      this.toast(`Student Added! Auto ID: ${res.studentCode} • Roll: ${res.roll}`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveFolderEdit(e, id) {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(e.target));
      if (this.draftPhoto) payload.photoData = this.draftPhoto;
      await window.EC.api('/api/academic-pro/students/' + id, { method: 'PATCH', body: JSON.stringify(payload) });
      this.draftPhoto = '';
      this.toast('Profile Updated!');
      await this.openStudent(id, this.detailTab);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async toggleStatus(id, status) {
    try {
      await window.EC.api('/api/academic-pro/students/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
      this.toast(`Status updated to ${status}`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async autoSetupExam(e) {
    e.preventDefault();
    try {
      const res = await window.EC.api('/api/academic-pro/auto-setup-exam', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      if (typeof BDExam !== 'undefined') BDExam.cfg = null;
      if (window.EduCoreExamSuite) EduCoreExamSuite.meta = null;
      this.toast(`Exam Created & ${res.addedSubjects} Board Subjects Configured!`);
      await this.ensureHub(true);
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  jumpToExam(cls, examName, year, targetTab) {
    if (window.EduCoreExamSuite) {
      EduCoreExamSuite.f.className = cls;
      EduCoreExamSuite.f.examName = examName;
      EduCoreExamSuite.f.year = year || '2026';
      EduCoreExamSuite.sheet = null;
      EduCoreExamSuite.repData = null;
    }
    window.EC.S.tab = targetTab;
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
    if (!this.selectedPromoIds.length) return this.toast('Select at least one student', 'err');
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
      this.toast(`Promoted ${res.promotedCount} students to ${res.toClass} (${res.toSession})!`);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async generatePrintBatch(e) {
    e.preventDefault();
    try {
      const body = Object.fromEntries(new FormData(e.target));
      if (this.printPickedIds.length) body.studentIds = this.printPickedIds;
      const data = await window.EC.api('/api/academic-pro/print-batch', { method: 'POST', body: JSON.stringify(body) });
      const { S, esc, renderApp } = window.EC;
      const t = data.tenant, brand = esc(t.brand_color || '#0B1F3A');
      const sigs = data.signatures || [];
      const ecSig = sigs.find(x => String(x.role_title).toLowerCase().includes('controller'))?.signer_name || 'Exam Controller';
      const prSig = sigs.find(x => String(x.role_title).toLowerCase().includes('principal'))?.signer_name || t.principal_name || 'Principal / Headmaster';
      const admCfg = data.admitSettings || { instructions: '', show_subjects: 1, show_photo: 1, show_qr: 1 };

      if (data.batchType === 'id_card') {
        S.printHtml = `
          <style>@page{size:A4 portrait;margin:8mm}.id-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;justify-items:center}</style>
          <div id="printZone">
            <div style="margin-bottom:8px;font-size:11px;color:#475569">Batch: <b>${esc(data.serialPrefix)}</b> • Total Cards: <b>${data.students.length}</b></div>
            <div class="id-grid">
              ${data.students.map((s, idx) => this.buildSmartIdCardHtml(t, s, data.photoMap?.[s.id] || '', `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`)).join('')}
            </div>
          </div>`;
      } else if (data.batchType === 'seat_plan') {
        const examName = data.exam ? data.exam.exam_name : 'TERM EXAMINATION';
        const room = this.seatRoom || 'Room-101';
        const startNo = Math.max(1, Number(this.seatStart || 1));
        const perBench = Math.max(1, Number(this.seatPerBench || 2));

        if (this.seatMode === 'chart') {
          S.printHtml = `
            <style>@page{size:A4 portrait;margin:10mm}</style>
            <div id="printZone" style="padding:10px">
              <div style="text-align:center;border-bottom:2px solid ${brand};padding-bottom:8px;margin-bottom:12px">
                <h2 style="margin:0;color:${brand}">${esc(t.name)}</h2>
                <div style="font-size:14px;font-weight:700;margin-top:4px">EXAMINATION SEAT PLAN — ${esc(examName)}</div>
                <div style="font-size:13px;margin-top:2px">Room: <b>${esc(room)}</b> &nbsp;|&nbsp; Total Examinees: <b>${data.students.length}</b> &nbsp;|&nbsp; Per Bench: <b>${perBench}</b></div>
              </div>
              <table>
                <thead><tr><th>Seat No</th><th>Bench</th><th>Student ID</th><th>Name</th><th>Class & Sec</th><th>Roll</th><th>Signature</th></tr></thead>
                <tbody>
                  ${data.students.map((s, idx) => {
                    const seatNo = startNo + idx;
                    const benchNo = Math.floor(idx / perBench) + 1;
                    return `<tr><td><b>#${seatNo}</b></td><td>Bench ${benchNo}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)} (${esc(s.section||'A')})</td><td><b>${s.roll}</b></td><td style="width:110px"></td></tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`;
        } else {
          S.printHtml = `
            <style>@page{size:A4 portrait;margin:8mm}.seat-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}</style>
            <div id="printZone">
              <div style="margin-bottom:8px;font-size:11px;color:#475569">Room: <b>${esc(room)}</b> • Batch: <b>${esc(data.serialPrefix)}</b> • Total Slips: <b>${data.students.length}</b></div>
              <div class="seat-grid">
                ${data.students.map((s, idx) => {
                  const seatNo = startNo + idx;
                  const benchNo = Math.floor(idx / perBench) + 1;
                  const ph = data.photoMap?.[s.id] || '';
                  return `
                    <div style="border:1.5px solid ${brand};border-radius:6px;padding:10px;background:#FFF;break-inside:avoid;page-break-inside:avoid">
                      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid ${brand};padding-bottom:5px;margin-bottom:7px">
                        <div style="min-width:0"><b style="font-size:12px;color:${brand};display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</b><small style="font-size:10px">${esc(examName)}</small></div>
                        <span style="background:${brand};color:#FFF;padding:3px 9px;border-radius:4px;font-weight:700;font-size:12px;white-space:nowrap">SEAT #${seatNo}</span>
                      </div>
                      <div style="display:flex;gap:10px;align-items:center">
                        <img src="${this.avatarUrl(ph, s.name)}" style="width:46px;height:54px;object-fit:cover;border:1px solid #CBD5E1;border-radius:4px">
                        <div style="font-size:11.5px;line-height:1.45">
                          <div><b style="font-size:12.5px">${esc(s.name)}</b></div>
                          <div>ID: <b>${esc(s.student_uid)}</b> • Roll: <b style="font-size:13px">${s.roll}</b></div>
                          <div>${esc(s.class_name)} (${esc(s.section||'A')}) • <b>${esc(room)} (Bench ${benchNo})</b></div>
                        </div>
                      </div>
                    </div>`;
                }).join('')}
              </div>
            </div>`;
        }
      } else {
        const examName = data.exam ? data.exam.exam_name : 'TERM EXAMINATION';
        const subjList = (data.subjects || []).map(x => `${esc(x.subject_name)}${x.subject_code ? ` (${esc(x.subject_code)})` : ''}`).join(', ') || 'As per examination routine';
        S.printHtml = `
          <style>@page{size:A4 portrait;margin:9mm}.adm-card{border:2px solid ${brand};border-radius:6px;padding:15px;margin-bottom:16px;background:#FFF;break-inside:avoid;page-break-inside:avoid}</style>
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
                      <div style="display:inline-block;background:${brand};color:#FFF;padding:2px 12px;border-radius:4px;font-size:12px;font-weight:700;margin-top:3px">EXAMINATION ADMIT CARD — ${esc(examName)}</div><br>
                      <small>Serial: ${esc(serial)} | EIIN: ${esc(t.eiin || 'N/A')}</small>
                    </div>
                    ${Number(admCfg.show_photo) !== 0 ? `<img src="${this.avatarUrl(ph, s.name)}" style="width:58px;height:68px;object-fit:cover;border:1.5px solid ${brand};border-radius:4px">` : ''}
                  </div>
                  <div style="display:grid;grid-template-columns:1.35fr 1fr auto;gap:8px;align-items:center">
                    <div style="font-size:12.5px;line-height:1.6">
                      <div><b>Name:</b> ${esc(s.name)} ${s.name_bn ? `(${esc(s.name_bn)})` : ''}</div>
                      <div><b>Student ID:</b> ${esc(s.student_uid)}</div>
                      <div><b>Father / Mother:</b> ${esc(s.father_name || '-')} / ${esc(s.mother_name || '-')}</div>
                    </div>
                    <div style="font-size:12.5px;line-height:1.6">
                      <div><b>Class:</b> ${esc(s.class_name)} (${esc(s.section||'A')})</div>
                      <div><b>Exam Roll:</b> <b style="font-size:14.5px;color:${brand}">${s.roll}</b></div>
                      <div><b>Group:</b> ${esc(s.group_name||'General')}</div>
                    </div>
                    ${Number(admCfg.show_qr) !== 0 ? `<img src="${qr}" style="width:58px;height:58px;border:1px solid #CBD5E1;padding:2px">` : ''}
                  </div>
                  ${Number(admCfg.show_subjects) !== 0 ? `<div style="margin-top:8px;font-size:11.8px;background:#F8FAFC;padding:6px 8px;border:1px solid #E2E8F0;border-radius:4px"><b>Subjects:</b> ${subjList}</div>` : ''}
                  ${admCfg.instructions ? `<div style="margin-top:6px;font-size:11px;color:#475569;white-space:pre-line">${esc(admCfg.instructions)}</div>` : ''}
                  <div style="display:flex;justify-content:space-between;margin-top:24px;font-size:11.5px;color:#334155">
                    <span style="border-top:1px solid #94A3B8;padding-top:2px">Examinee Signature</span>
                    <span style="border-top:1px solid #94A3B8;padding-top:2px">${esc(ecSig)}</span>
                    <span style="border-top:1px solid #94A3B8;padding-top:2px"><b>${esc(prSig)}</b></span>
                  </div>
                </div>`;
            }).join('')}
          </div>`;
      }
      await this.ensureHub(true);
      renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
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
