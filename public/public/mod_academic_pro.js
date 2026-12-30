window.EduCoreAcademicPro = {
  hub: null,
  loadedKey: '',
  loading: false,
  subTab: 'students',
  search: '',
  filterClass: 'All',
  filterSession: 'All',
  filterStatus: 'All',
  addSession: '2026',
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
  printSession: 'All',
  printBatchType: 'admit_card',
  printPickedIds: [],
  seatRoom: 'Room-101',
  seatStart: 1,
  seatPerBench: 2,
  seatMode: 'stickers',
  showAdmitSettings: false,

  toast(msg, type = 'ok') {
    if (window.EC && window.EC.toast) window.EC.toast(msg, type);
    else alert(msg);
  },

  currentKey() {
    const { S } = window.EC;
    return `${S.data?.tenant?.id || ''}::${S.user?.id || S.user?.userId || ''}`;
  },

  getSchoolLogo(t) {
    const { S } = window.EC;
    if (S.data?.branding?.logoData) return S.data.branding.logoData;
    if (t?.subdomain) return '/api/branding/logo/' + encodeURIComponent(t.subdomain);
    return '/logo.svg';
  },

  getPrincipalSigImg() {
    const sigs = window.EC.S.data?.branding?.signatures || [];
    const hit = sigs.find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || sigs[0];
    return hit?.sig_data || '';
  },

  getClassList(includeAll = false) {
    const h = this.hub || {};
    const fromStds = (h.students || []).map(s => s.class_name).filter(Boolean);
    const list = Array.from(new Set([...(h.masterClasses || []), ...fromStds, 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'HSC 1st Year', 'HSC 2nd Year'].filter(Boolean)));
    return includeAll ? ['All', ...list] : list;
  },

  getSessionList(includeAll = false) {
    const h = this.hub || {};
    const list = Array.from(new Set([...(h.sessions || []).map(x => x.session_name), '2025-2026', '2026', '2026-2027', '2027'].filter(Boolean)));
    return includeAll ? ['All', ...list] : list;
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
      const curSes = (this.hub.sessions || []).find(s => Number(s.is_current) === 1)?.session_name || '2026';
      this.addSession = curSes;
      this.promoFromSession = curSes;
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
      .filter(s => s.status === 'Active' && s.class_name === this.promoFromClass && (s.session_year || '2026') === this.promoFromSession)
      .map(s => s.id);
  },

  avatarUrl(photo, name) {
    if (photo) return photo;
    const letter = encodeURIComponent(String(name || 'S').trim().charAt(0).toUpperCase() || 'S');
    return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140"><rect width="100%" height="100%" fill="%23E2E8F0"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="48" font-weight="bold" fill="%23475569">${letter}</text></svg>`;
  },

  buildSmartIdCardHtml(t, s, photo, serial) {
    const { esc } = window.EC;
    const brand = esc(t.brand_color || '#68246D');
    const logo = this.getSchoolLogo(t);
    const sigImg = this.getPrincipalSigImg();
    const ses = esc(s.session_year || new Date().getFullYear());
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=85x85&data=${encodeURIComponent(`${t.subdomain || 'ec'}|${s.student_uid}|${s.name}|${serial}`)}`;
    return `
      <div style="width:100%;max-width:360px;background:#FFF;border:1.5px solid ${brand};border-radius:6px;overflow:hidden;font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;break-inside:avoid;page-break-inside:avoid">
        <div style="background:${brand};color:#FFF;padding:10px 14px;border-bottom:3px solid #D4A13E;display:flex;align-items:center;gap:10px">
          <img src="${esc(logo)}" onerror="this.src='/logo.svg'" style="width:36px;height:36px;background:#FFF;padding:2px;border-radius:4px;object-fit:contain;flex-shrink:0">
          <div style="min-width:0;flex:1">
            <div style="font-size:13px;font-weight:700;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</div>
            <div style="font-size:9.5px;color:#F3E8FF;letter-spacing:.07em;font-weight:700;margin-top:2px">STUDENT IDENTITY CARD ${t.eiin ? `• EIIN ${esc(t.eiin)}` : ''}</div>
          </div>
        </div>
        <div style="padding:14px;display:flex;gap:12px;align-items:center;background:#FFF">
          <div style="flex-shrink:0;text-align:center">
            <img src="${this.avatarUrl(photo, s.name)}" style="width:76px;height:90px;object-fit:cover;border-radius:4px;border:1.5px solid ${brand};display:block;background:#F1F5F9">
            <span style="display:inline-block;margin-top:5px;background:#FFF1F2;color:#9F1239;font-size:10px;font-weight:700;padding:1px 7px;border-radius:3px;border:1px solid #FECDD3">Blood: ${esc(s.blood_group || 'N/A')}</span>
          </div>
          <div style="flex:1;min-width:0;font-size:11.5px;line-height:1.55;color:#1E293B">
            <div style="font-size:14.5px;font-weight:700;color:${brand};margin-bottom:2px">${esc(s.name)}</div>
            <div style="display:inline-block;background:#F6F1F7;color:${brand};border:1px solid #E5DFEA;padding:1px 7px;border-radius:3px;font-weight:700;font-size:11px;margin-bottom:4px">ID: ${esc(s.student_uid)}</div>
            <div><b>Class:</b> ${esc(s.class_name)} (${esc(s.section || 'A')})</div>
            <div><b>Roll:</b> ${s.roll} &nbsp;|&nbsp; <b>Session:</b> ${ses}</div>
            <div><b>Guardian:</b> ${esc(s.guardian_phone)}</div>
          </div>
        </div>
        <div style="background:#FAF8FB;border-top:1px dashed #CBD5E1;padding:8px 14px;display:flex;justify-content:space-between;align-items:flex-end">
          <div style="font-size:9.5px;color:#475569;line-height:1.4">
            <div>Card No: ${esc(serial)}</div>
            ${sigImg ? `<img src="${esc(sigImg)}" style="max-height:24px;display:block;margin-top:4px">` : '<div style="height:14px"></div>'}
            <div style="border-top:1px solid #64748B;display:inline-block;padding-top:1px;font-weight:700;color:#0F172A">${esc(t.principal_name || 'Principal / Head')}</div>
          </div>
          <img src="${qr}" style="width:50px;height:50px;border:1px solid #CBD5E1;background:#FFF;padding:2px;border-radius:3px">
        </div>
      </div>`;
  },

  render() {
    if (!this.hub || this.loadedKey !== this.currentKey()) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">লোড হচ্ছে...</div>';
    }

    const tabs = [
      ['students', 'ভর্তি ও শিক্ষার্থী তালিকা'],
      ...(this.detail ? [['folder', `প্রোফাইল: ${this.detail.student.name}`]] : []),
      ['print', 'প্রবেশপত্র, সিট প্ল্যান ও আইডি কার্ড'],
      ['promotion', 'শ্রেণি প্রমোশন'],
      ['results', 'অটো পরীক্ষা সেটআপ']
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
    `;
  },

  studentsRowsHtml() {
    const { esc } = window.EC, h = this.hub;
    const q = this.search.trim().toLowerCase();
    const list = (h.students || []).filter(s => {
      if (this.filterClass !== 'All' && s.class_name !== this.filterClass) return false;
      if (this.filterSession !== 'All' && (s.session_year || '2026') !== this.filterSession) return false;
      if (this.filterStatus !== 'All' && s.status !== this.filterStatus) return false;
      if (q && !(s.name.toLowerCase().includes(q) || String(s.student_uid).toLowerCase().includes(q) || String(s.roll).includes(q) || String(s.guardian_phone).includes(q))) return false;
      return true;
    });

    return list.map(s => {
      const ph = h.photoMap?.[s.id] || '';
      return `
        <tr>
          <td><img src="${this.avatarUrl(ph, s.name)}" loading="lazy" style="width:34px;height:40px;object-fit:cover;border-radius:3px;border:1px solid #CBD5E1"></td>
          <td><b>${esc(s.student_uid)}</b></td>
          <td><b>${esc(s.name)}</b><br><small>${esc(s.class_name)} (${esc(s.section)}) • রোল #${s.roll} • ${esc(s.session_year || '2026')}</small></td>
          <td>${esc(s.guardian_phone)}</td>
          <td><span class="badge ${s.status === 'Active' ? 'badge-ok' : 'badge-err'}">${esc(s.status)}</span></td>
          <td style="display:flex;gap:4px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.openStudent('${s.id}','personal')">প্রোফাইল</button>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.openStudent('${s.id}','idcard')">ID কার্ড</button>
            <button class="btn btn-sm ${s.status === 'Active' ? 'btn-danger' : 'btn-success'}" onclick="EduCoreAcademicPro.toggleStatus('${s.id}','${s.status === 'Active' ? 'Inactive' : 'Active'}')">${s.status === 'Active' ? 'নিষ্ক্রিয়' : 'সক্রিয়'}</button>
          </td>
        </tr>`;
    }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--ec-muted);padding:18px">কোনো শিক্ষার্থী পাওয়া যায়নি।</td></tr>';
  },

  filterStudentsDom(val) {
    this.search = val;
    const tb = document.getElementById('apStudentsTbody');
    if (tb) tb.innerHTML = this.studentsRowsHtml();
  },

  renderStudents() {
    const { esc } = window.EC, h = this.hub;
    const clsList = this.getClassList(false);
    const sesList = this.getSessionList(false);

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">মোট শিক্ষার্থী</div><div class="ec-kpi-val">${h.students.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">সক্রিয় (Active)</div><div class="ec-kpi-val">${h.students.filter(s => s.status === 'Active').length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">ছবি সংযুক্ত</div><div class="ec-kpi-val">${Object.keys(h.photoMap || {}).length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">পরবর্তী অটো ID</div><div class="ec-kpi-val">${esc(this.autoCode || 'Auto')}</div></div>
      </div>

      <div class="ec-card">
        <h3>দ্রুত শিক্ষার্থী ভর্তি (অটো ID ও রোলসহ)</h3>
        <form onsubmit="EduCoreAcademicPro.createStudent(event)" style="margin-top:10px">
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:12px;background:#FAF8FB;padding:10px 12px;border:1px solid var(--ec-border);border-radius:4px">
            <img id="apAddPhotoPrev" src="${this.avatarUrl(this.draftPhoto, 'S')}" style="width:62px;height:74px;object-fit:cover;border-radius:4px;border:1.5px solid var(--ec-navy);background:#FFF">
            <div>
              <label>শিক্ষার্থীর ছবি (ঐচ্ছিক)</label>
              <input type="file" accept="image/*" onchange="EduCoreAcademicPro.onPickAddPhoto(event)" style="width:auto;background:#FFF">
            </div>
          </div>
          <div class="ec-grid">
            <div><label>শিক্ষাবর্ষ / সেশন</label><select name="sessionYear" onchange="EduCoreAcademicPro.addSession=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())">${sesList.map(y=>`<option value="${esc(y)}" ${this.addSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
            <div><label>অটো Student ID</label><input value="${esc(this.autoCode)}" readonly style="background:#F6F1F7;font-weight:700;color:var(--ec-navy)"></div>
            <div><label>শ্রেণি</label><select name="className" onchange="EduCoreAcademicPro.addClass=this.value;EduCoreAcademicPro.loadAutoDefaults().then(()=>window.EC.renderApp())">${clsList.map(c => `<option ${this.addClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
            <div><label>রোল নম্বর</label><input name="roll" type="number" value="${this.autoRoll}" required></div>
            <div><label>শিক্ষার্থীর নাম *</label><input name="name" required placeholder="Full Name"></div>
            <div><label>শাখা</label><input name="section" value="A"></div>
            <div><label>বিভাগ</label><select name="groupName"><option>General</option><option>Science</option><option>Business</option><option>Humanities</option></select></div>
            <div><label>লিঙ্গ</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>পিতার নাম</label><input name="fatherName"></div>
            <div><label>মাতার নাম</label><input name="motherName"></div>
            <div><label>অভিভাবকের মোবাইল *</label><input name="guardianPhone" required placeholder="017..."></div>
            <div><label>রক্তের গ্রুপ</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>B+</option><option>O+</option><option>AB+</option><option>A-</option><option>B-</option><option>O-</option></select></div>
            <div><label>ঠিকানা</label><input name="presentAddress"></div>
          </div>
          <button class="btn btn-primary">শিক্ষার্থী সংরক্ষণ করুন</button>
        </form>
      </div>

      <div class="ec-card">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input style="max-width:250px" placeholder="ID, নাম, রোল বা মোবাইল..." value="${esc(this.search)}" oninput="EduCoreAcademicPro.filterStudentsDom(this.value)">
          <select style="width:auto" onchange="EduCoreAcademicPro.filterClass=this.value;EduCoreAcademicPro.filterStudentsDom(EduCoreAcademicPro.search)">
            ${this.getClassList(true).map(c => `<option value="${esc(c)}" ${this.filterClass === c ? 'selected' : ''}>${c==='All'?'সকল শ্রেণি':esc(c)}</option>`).join('')}
          </select>
          <select style="width:auto" onchange="EduCoreAcademicPro.filterSession=this.value;EduCoreAcademicPro.filterStudentsDom(EduCoreAcademicPro.search)">
            ${this.getSessionList(true).map(y => `<option value="${esc(y)}" ${this.filterSession === y ? 'selected' : ''}>${y==='All'?'সকল সেশন':esc(y)}</option>`).join('')}
          </select>
          <select style="width:auto" onchange="EduCoreAcademicPro.filterStatus=this.value;EduCoreAcademicPro.filterStudentsDom(EduCoreAcademicPro.search)">
            <option value="All">সব অবস্থা</option>
            <option value="Active" ${this.filterStatus === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${this.filterStatus === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>

        <div class="ec-table-wrap"><table>
          <thead><tr><th>ছবি</th><th>Student ID</th><th>নাম ও শ্রেণি</th><th>মোবাইল</th><th>অবস্থা</th><th>অ্যাকশন</th></tr></thead>
          <tbody id="apStudentsTbody">${this.studentsRowsHtml()}</tbody>
        </table></div>
      </div>
    `;
  },

  renderStudentFolder() {
    const { esc, S } = window.EC;
    const d = this.detail, s = d.student, ph = this.draftPhoto || d.photo;
    const clsList = this.getClassList(false);
    const ftabs = [
      ['personal', '১. ব্যক্তিগত তথ্য ও ছবি'],
      ['guardian', '২. অভিভাবক ও ঠিকানা'],
      ['academic', '৩. শ্রেণি ও ইতিহাস'],
      ['idcard', '৪. আইডি কার্ড'],
      ['records', '৫. হাজিরা, ফি ও ফলাফল']
    ];

    return `
      <div class="ec-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-left:4px solid var(--ec-navy)">
        <div style="display:flex;align-items:center;gap:12px">
          <img src="${this.avatarUrl(ph, s.name)}" style="width:58px;height:68px;object-fit:cover;border-radius:4px;border:1.5px solid var(--ec-navy)">
          <div>
            <h3 style="margin:0">${esc(s.name)} <span class="badge ${s.status === 'Active' ? 'badge-ok' : 'badge-err'}">${esc(s.status)}</span></h3>
            <div style="font-size:12.5px;color:var(--ec-muted)">ID: <b>${esc(s.student_uid)}</b> • ${esc(s.class_name)} (${esc(s.section)}) • রোল #${s.roll} • ${esc(s.session_year || '2026')}</div>
          </div>
        </div>
        <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.subTab='students';window.EC.renderApp()">← তালিকায় ফিরুন</button>
      </div>

      <div class="tabs-bar">
        ${ftabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.detailTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCoreAcademicPro.detailTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
      </div>

      ${this.detailTab === 'personal' ? `
        <div class="ec-card">
          <h4>ব্যক্তিগত তথ্য ও ছবি পরিবর্তন</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:12px;background:#FAF8FB;padding:12px;border-radius:4px;border:1px solid var(--ec-border)">
              <img id="apEditPhotoPrev" src="${this.avatarUrl(ph, s.name)}" style="width:80px;height:94px;object-fit:cover;border-radius:4px;border:1.5px solid var(--ec-navy)">
              <div>
                <label>নতুন ছবি আপলোড</label>
                <input type="file" accept="image/*" onchange="EduCoreAcademicPro.onPickEditPhoto(event)" style="width:auto;background:#FFF">
              </div>
            </div>
            <div class="ec-grid">
              <div><label>পূর্ণ নাম</label><input name="name" value="${esc(s.name)}" required></div>
              <div><label>লিঙ্গ</label><select name="gender"><option ${s.gender === 'Male' ? 'selected' : ''}>Male</option><option ${s.gender === 'Female' ? 'selected' : ''}>Female</option></select></div>
              <div><label>রক্তের গ্রুপ</label><input name="bloodGroup" value="${esc(s.blood_group || 'N/A')}"></div>
              <div><label>অবস্থা</label><select name="status"><option ${s.status === 'Active' ? 'selected' : ''}>Active</option><option ${s.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
            </div>
            <button class="btn btn-primary">সংরক্ষণ করুন</button>
          </form>
        </div>` : ''}

      ${this.detailTab === 'guardian' ? `
        <div class="ec-card">
          <h4>অভিভাবক ও ঠিকানা</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div class="ec-grid">
              <div><label>পিতার নাম</label><input name="fatherName" value="${esc(s.father_name || '')}"></div>
              <div><label>মাতার নাম</label><input name="motherName" value="${esc(s.mother_name || '')}"></div>
              <div><label>অভিভাবকের মোবাইল</label><input name="guardianPhone" value="${esc(s.guardian_phone || '')}" required></div>
              <div><label>বর্তমান ঠিকানা</label><input name="presentAddress" value="${esc(s.present_address || '')}"></div>
            </div>
            <button class="btn btn-primary">সংরক্ষণ করুন</button>
          </form>
        </div>` : ''}

      ${this.detailTab === 'academic' ? `
        <div class="ec-card">
          <h4>বর্তমান শ্রেণি ও রোল</h4>
          <form onsubmit="EduCoreAcademicPro.saveFolderEdit(event,'${s.id}')" style="margin-top:10px">
            <div class="ec-grid">
              <div><label>শ্রেণি</label><select name="className">${clsList.map(c => `<option ${s.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
              <div><label>শাখা</label><input name="section" value="${esc(s.section || 'A')}"></div>
              <div><label>বিভাগ</label><select name="groupName">${['General','Science','Business','Humanities'].map(g => `<option ${(s.group_name||'General') === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
              <div><label>রোল</label><input name="roll" type="number" value="${s.roll}" required></div>
            </div>
            <button class="btn btn-primary">আপডেট করুন</button>
          </form>
        </div>
        <div class="ec-card">
          <h4>সেশনভিত্তিক ইতিহাস</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>সেশন</th><th>কোড</th><th>শ্রেণি</th><th>শাখা</th><th>রোল</th><th>অবস্থা</th></tr></thead>
            <tbody>${(d.enrollments || []).map(r => `<tr><td><b>${esc(r.session_year)}</b></td><td>${esc(r.student_code)}</td><td>${esc(r.class_name)}</td><td>${esc(r.section)}</td><td>${r.roll_no}</td><td><span class="badge ${r.status === 'Active' ? 'badge-ok' : 'badge-warn'}">${esc(r.status)}</span></td></tr>`).join('') || '<tr><td colspan="6">বর্তমান সেশন।</td></tr>'}</tbody>
          </table></div>
        </div>` : ''}

      ${this.detailTab === 'idcard' ? `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px">
            <h4>শিক্ষার্থী আইডি কার্ড</h4>
            <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.printSingleId()">প্রিন্ট করুন</button>
          </div>
          <div style="display:flex;justify-content:center">${this.buildSmartIdCardHtml(S.data.tenant, s, ph, s.student_uid)}</div>
        </div>` : ''}

      ${this.detailTab === 'records' ? `
        <div class="ec-grid">
          <div class="ec-card">
            <h4>সাম্প্রতিক হাজিরা (${d.attendance.length})</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>তারিখ</th><th>অবস্থা</th></tr></thead><tbody>${d.attendance.slice(0, 10).map(a => `<tr><td>${esc(a.att_date)}</td><td><span class="badge ${a.status === 'Present' ? 'badge-ok' : 'badge-err'}">${esc(a.status)}</span></td></tr>`).join('') || '<tr><td colspan="2">হাজিরার তথ্য নেই।</td></tr>'}</tbody></table></div>
          </div>
          <div class="ec-card">
            <h4>ফি রিসিপ্ট (${d.fees.length})</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>রিসিপ্ট</th><th>খাত</th><th>টাকা</th></tr></thead><tbody>${d.fees.map(f => `<tr><td><b>${esc(f.receipt_no)}</b></td><td>${esc(f.fee_month)}</td><td>৳${f.amount}</td></tr>`).join('') || '<tr><td colspan="3">কোনো রিসিপ্ট নেই।</td></tr>'}</tbody></table></div>
          </div>
        </div>
        <div class="ec-card">
          <h4>পরীক্ষার ফলাফল</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>পরীক্ষা</th><th>বিষয়</th><th>নম্বর</th><th>গ্রেড</th><th>GPA</th><th>অবস্থা</th></tr></thead><tbody>${d.results.map(r => `<tr><td><b>${esc(r.exam_name)}</b></td><td>${esc(r.subject_name)}</td><td>${r.total_obtained}/${r.total_full}</td><td><span class="badge ${r.result_status === 'Pass' ? 'badge-ok' : 'badge-err'}">${esc(r.grade)}</span></td><td>${Number(r.gpa || 0).toFixed(2)}</td><td>${esc(r.fail_reason || r.result_status)}</td></tr>`).join('') || '<tr><td colspan="6">ফলাফল পাওয়া যায়নি।</td></tr>'}</tbody></table></div>
        </div>` : ''}
    `;
  },

  renderAutoResults() {
    const { esc } = window.EC, h = this.hub, clsList = this.getClassList(false), sesList = this.getSessionList(false);
    return `
      <div class="ec-card" style="border-left:4px solid var(--ec-teal)">
        <h3>১-ক্লিক অটো পরীক্ষা ও বিষয় সেটআপ</h3>
        <p style="color:var(--ec-muted);margin:4px 0 12px">শ্রেণি, পরীক্ষা ও সেশন দিলে স্বয়ংক্রিয়ভাবে বাংলা, ইংরেজি, গণিত, বিজ্ঞান, আইসিটি ও ধর্ম বিষয়ের পূর্ণ/পাস নম্বরসহ পরীক্ষা তৈরি হবে।</p>
        <form onsubmit="EduCoreAcademicPro.autoSetupExam(event)">
          <div class="ec-grid">
            <div><label>শ্রেণি</label><select name="className">${clsList.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
            <div><label>পরীক্ষার নাম</label><input name="examName" value="Annual Examination ${new Date().getFullYear()}" required></div>
            <div><label>পরীক্ষার ধরন</label><select name="examType"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Model Test</option><option>Test Examination</option></select></div>
            <div><label>সেশন</label><select name="sessionYear">${sesList.map(y=>`<option>${esc(y)}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-primary">পরীক্ষা ও বিষয় তৈরি করুন</button>
        </form>
      </div>

      <div class="ec-card">
        <h3>তৈরিকৃত পরীক্ষাসমূহ</h3>
        <div class="ec-table-wrap" style="margin-top:10px"><table>
          <thead><tr><th>পরীক্ষা</th><th>শ্রেণি</th><th>সেশন</th><th>অবস্থা</th><th>অ্যাকশন</th></tr></thead>
          <tbody>${(h.exams || []).map(ex => `
            <tr>
              <td><b>${esc(ex.exam_name)}</b></td>
              <td>${esc(ex.class_name)}</td>
              <td>${esc(ex.session_year)}</td>
              <td><span class="badge ${ex.is_published ? 'badge-ok' : 'badge-warn'}">${ex.is_published ? 'Published' : 'Draft'}</span></td>
              <td style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-primary btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${esc(ex.class_name)}','${esc(ex.exam_name)}','${esc(ex.session_year)}','suite_marks')">নম্বর তুলুন</button>
                <button class="btn btn-success btn-sm" onclick="EduCoreAcademicPro.jumpToExam('${esc(ex.class_name)}','${esc(ex.exam_name)}','${esc(ex.session_year)}','suite_rep_tab1')">ট্যাবুলেশন</button>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="5">এখনো কোনো পরীক্ষা তৈরি হয়নি।</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  renderPromotion() {
    const { esc } = window.EC, clsList = this.getClassList(false), sesList = this.getSessionList(false);
    const candidates = (this.hub.students || []).filter(
      s => s.status === 'Active' && s.class_name === this.promoFromClass && (s.session_year || '2026') === this.promoFromSession
    );
    return `
      <div class="ec-card">
        <h3>ব্যাচভিত্তিক শ্রেণি প্রমোশন (Bulk Promotion)</h3>
        <div class="ec-grid" style="margin-top:10px">
          <div><label>বর্তমান সেশন</label><select onchange="EduCoreAcademicPro.promoFromSession=this.value;EduCoreAcademicPro.syncPromoSelection();window.EC.renderApp()">${sesList.map(y=>`<option ${this.promoFromSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
          <div><label>বর্তমান শ্রেণি</label><select onchange="EduCoreAcademicPro.promoFromClass=this.value;EduCoreAcademicPro.syncPromoSelection();window.EC.renderApp()">${clsList.map(c => `<option ${this.promoFromClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div><label>নতুন সেশন</label><select onchange="EduCoreAcademicPro.promoToSession=this.value">${sesList.map(y=>`<option ${this.promoToSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
          <div><label>নতুন শ্রেণি</label><select onchange="EduCoreAcademicPro.promoToClass=this.value">${[...clsList, 'Graduated'].map(c => `<option ${this.promoToClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div><label>নতুন শাখা</label><input value="${esc(this.promoToSection)}" onchange="EduCoreAcademicPro.promoToSection=this.value"></div>
          <div style="display:flex;align-items:end"><label class="chk"><input type="checkbox" ${this.promoKeepRoll ? 'checked' : ''} onchange="EduCoreAcademicPro.promoKeepRoll=this.checked"> আগের রোল রাখুন</label></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0">
          <b>যোগ্য শিক্ষার্থী: ${candidates.length} জন (নির্বাচিত: ${this.selectedPromoIds.length})</b>
          <div style="display:flex;gap:6px">
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=${JSON.stringify(candidates.map(x => x.id))};window.EC.renderApp()">সব নির্বাচন</button>
            <button class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.selectedPromoIds=[];window.EC.renderApp()">খালি করুন</button>
          </div>
        </div>
        <div class="ec-table-wrap"><table>
          <thead><tr><th>Pick</th><th>ID</th><th>নাম</th><th>শাখা</th><th>রোল</th></tr></thead>
          <tbody>${candidates.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.selectedPromoIds.includes(s.id) ? 'checked' : ''} onchange="EduCoreAcademicPro.togglePromoId('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.section)}</td><td>${s.roll}</td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">এই সেশন ও শ্রেণিতে কোনো শিক্ষার্থী নেই।</td></tr>'}</tbody>
        </table></div>
        <button class="btn btn-primary" style="margin-top:12px" onclick="EduCoreAcademicPro.runPromotion()">প্রমোশন সম্পন্ন করুন</button>
      </div>
    `;
  },

  renderBatchPrint() {
    const { esc } = window.EC, h = this.hub;
    const clsList = this.getClassList(true);
    const sesList = this.getSessionList(true);
    const admCfg = h.admitSettings || { instructions: '', show_subjects: 1, show_photo: 1, show_qr: 1 };
    const filtered = (h.students || []).filter(s =>
      (this.printClass === 'All' || s.class_name === this.printClass) &&
      (this.printSection === 'All' || (s.section || 'A') === this.printSection) &&
      (this.printSession === 'All' || (s.session_year || '2026') === this.printSession)
    );

    return `
      <div class="ec-card" style="border-left:4px solid var(--ec-navy);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <h3 style="margin:0">প্রবেশপত্র, পরীক্ষার সিট প্ল্যান ও আইডি কার্ড</h3>
          <small style="color:var(--ec-muted)">সেশন ও শ্রেণি অনুযায়ী A4 প্রিন্ট শিট তৈরি করুন</small>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreAcademicPro.showAdmitSettings=!EduCoreAcademicPro.showAdmitSettings;window.EC.renderApp()">${this.showAdmitSettings ? 'সেটিংস বন্ধ করুন' : 'প্রবেশপত্রের নির্দেশাবলি'}</button>
      </div>

      ${this.showAdmitSettings ? `
        <div class="ec-card" style="border-left:4px solid var(--ec-gold)">
          <h4 style="margin-bottom:8px">প্রবেশপত্রের নিয়মাবলি ও অপশন</h4>
          <form onsubmit="EduCoreAcademicPro.saveAdmitSettings(event)">
            <label>পরীক্ষার্থীদের প্রতি নির্দেশনা</label>
            <textarea name="instructions" rows="3" style="margin-bottom:10px">${esc(admCfg.instructions || '')}</textarea>
            <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px">
              <label class="chk"><input type="checkbox" name="showSubjects" ${Number(admCfg.show_subjects)!==0?'checked':''}> বিষয়সমূহ দেখান</label>
              <label class="chk"><input type="checkbox" name="showPhoto" ${Number(admCfg.show_photo)!==0?'checked':''}> ছবি দেখান</label>
              <label class="chk"><input type="checkbox" name="showQr" ${Number(admCfg.show_qr)!==0?'checked':''}> QR কোড দেখান</label>
            </div>
            <button class="btn btn-primary btn-sm" type="submit">সেটিংস সেভ করুন</button>
          </form>
        </div>` : ''}

      <div class="ec-card">
        <form onsubmit="EduCoreAcademicPro.generatePrintBatch(event)">
          <div class="ec-grid">
            <div>
              <label>ডকুমেন্টের ধরন</label>
              <select name="batchType" onchange="EduCoreAcademicPro.printBatchType=this.value;window.EC.renderApp()">
                <option value="admit_card" ${this.printBatchType==='admit_card'?'selected':''}>পরীক্ষার প্রবেশপত্র (Admit Card)</option>
                <option value="seat_plan" ${this.printBatchType==='seat_plan'?'selected':''}>সিট প্ল্যান (Desk Stickers / Chart)</option>
                <option value="id_card" ${this.printBatchType==='id_card'?'selected':''}>স্মার্ট আইডি কার্ড (A4 Grid)</option>
              </select>
            </div>
            <div>
              <label>শ্রেণি</label>
              <select name="className" onchange="EduCoreAcademicPro.printClass=this.value;EduCoreAcademicPro.printPickedIds=[];window.EC.renderApp()">
                ${clsList.map(c => `<option value="${esc(c)}" ${this.printClass===c?'selected':''}>${c==='All'?'সকল শ্রেণি':esc(c)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label>সেশন</label>
              <select name="sessionYear" onchange="EduCoreAcademicPro.printSession=this.value;EduCoreAcademicPro.printPickedIds=[];window.EC.renderApp()">
                ${sesList.map(y => `<option value="${esc(y)}" ${this.printSession===y?'selected':''}>${y==='All'?'সকল সেশন':esc(y)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label>শাখা</label>
              <input name="section" value="${esc(this.printSection)}" onchange="EduCoreAcademicPro.printSection=this.value;EduCoreAcademicPro.printPickedIds=[];window.EC.renderApp()">
            </div>
            ${this.printBatchType !== 'id_card' ? `
              <div><label>পরীক্ষা</label><select name="examId">${(h.exams || []).map(e => `<option value="${e.id}">${esc(e.exam_name)} (${esc(e.class_name)} - ${esc(e.session_year)})</option>`).join('') || '<option value="">Term Examination</option>'}</select></div>
            ` : ''}
          </div>

          ${this.printBatchType === 'seat_plan' ? `
            <div class="ec-grid" style="background:#FAF8FB;padding:12px;border-radius:4px;border:1px solid var(--ec-border);margin-bottom:12px">
              <div><label>কক্ষ নম্বর (Room)</label><input value="${esc(this.seatRoom)}" onchange="EduCoreAcademicPro.seatRoom=this.value"></div>
              <div><label>শুরুর সিট নম্বর</label><input type="number" min="1" value="${this.seatStart}" onchange="EduCoreAcademicPro.seatStart=Number(this.value)"></div>
              <div><label>প্রতি বেঞ্চে শিক্ষার্থী</label><select onchange="EduCoreAcademicPro.seatPerBench=Number(this.value)"><option value="1" ${this.seatPerBench===1?'selected':''}>১ জন</option><option value="2" ${this.seatPerBench===2?'selected':''}>২ জন</option><option value="3" ${this.seatPerBench===3?'selected':''}>৩ জন</option></select></div>
              <div><label>প্রিন্ট ফরম্যাট</label><select onchange="EduCoreAcademicPro.seatMode=this.value"><option value="stickers" ${this.seatMode==='stickers'?'selected':''}>বেঞ্চ স্টিকার</option><option value="chart" ${this.seatMode==='chart'?'selected':''}>রুম চার্ট</option></select></div>
            </div>` : ''}

          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <small style="color:var(--ec-muted)">পাওয়া গেছে: <b>${filtered.length}</b> জন • ${this.printPickedIds.length ? `নির্বাচিত: <b>${this.printPickedIds.length}</b> জন` : 'সবার জন্য প্রিন্ট হবে'}</small>
            <button class="btn btn-primary" type="submit">A4 প্রিন্ট শিট তৈরি করুন</button>
          </div>
        </form>

        <div class="ec-table-wrap" style="max-height:230px;overflow-y:auto">
          <table>
            <thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreAcademicPro.toggleAllPrint(this.checked)"></th><th>ID</th><th>নাম</th><th>শ্রেণি / সেশন</th><th>রোল</th></tr></thead>
            <tbody>
              ${filtered.slice(0, 120).map(s => `<tr>
                <td><input type="checkbox" style="width:auto" ${this.printPickedIds.includes(s.id)?'checked':''} onchange="EduCoreAcademicPro.toggleOnePrint('${s.id}',this.checked)"></td>
                <td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section||'A')}) • ${esc(s.session_year||'2026')}</td><td>${s.roll}</td>
              </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">কোনো শিক্ষার্থী পাওয়া যায়নি।</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="ec-card">
        <h3>সাম্প্রতিক প্রিন্ট ব্যাচ</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Batch Serial</th><th>Type</th><th>Count</th><th>Generated By</th><th>Time</th></tr></thead>
          <tbody>${(h.batches || []).map(b => `<tr><td><b>${esc(b.serial_prefix)}</b></td><td>${esc(b.batch_type)}</td><td>${b.item_count}</td><td>${esc(b.generated_by)}</td><td>${esc(b.generated_at)}</td></tr>`).join('') || '<tr><td colspan="5">এখনো কোনো প্রিন্ট ব্যাচ নেই।</td></tr>'}</tbody>
        </table></div>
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
      (this.printSection === 'All' || (s.section || 'A') === this.printSection) &&
      (this.printSession === 'All' || (s.session_year || '2026') === this.printSession)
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
      this.toast('প্রবেশপত্রের সেটিংস সংরক্ষিত হয়েছে');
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
      this.toast(`ভর্তি সম্পন্ন! ID: ${res.studentCode} • রোল: ${res.roll}`);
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
      this.toast('প্রোফাইল আপডেট হয়েছে');
      await this.openStudent(id, this.detailTab);
      await this.ensureHub(true);
      await window.EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async toggleStatus(id, status) {
    try {
      await window.EC.api('/api/academic-pro/students/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
      this.toast(`অবস্থা পরিবর্তিত হয়েছে: ${status}`);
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
      this.toast(`পরীক্ষা ও ${res.addedSubjects}টি বিষয় সেটআপ হয়েছে`);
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
    if (!this.selectedPromoIds.length) return this.toast('কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন', 'err');
    if (!confirm(`${this.selectedPromoIds.length} জন শিক্ষার্থীকে প্রমোশন দিতে চান?`)) return;
    try {
      const res = await window.EC.api('/api/academic-pro/promote', {
        method: 'POST',
        body: JSON.stringify({
          fromSession: this.promoFromSession, toSession: this.promoToSession,
          fromClass: this.promoFromClass, toClass: this.promoToClass,
          toSection: this.promoToSection, keepRoll: this.promoKeepRoll, studentIds: this.selectedPromoIds
        })
      });
      this.toast(`${res.promotedCount} জন শিক্ষার্থী ${res.toClass} (${res.toSession}) শ্রেণিতে উন্নীত হয়েছে`);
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
      const t = data.tenant, brand = esc(t.brand_color || '#68246D');
      const logo = this.getSchoolLogo(t);
      const sigImg = this.getPrincipalSigImg();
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
                <div style="font-size:13px;margin-top:2px">Room: <b>${esc(room)}</b> &nbsp;|&nbsp; Examinees: <b>${data.students.length}</b> &nbsp;|&nbsp; Per Bench: <b>${perBench}</b></div>
              </div>
              <table>
                <thead><tr><th>Seat</th><th>Bench</th><th>Student ID</th><th>Name</th><th>Class &amp; Sec</th><th>Roll</th><th>Signature</th></tr></thead>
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
              <div style="margin-bottom:8px;font-size:11px;color:#475569">Room: <b>${esc(room)}</b> • Batch: <b>${esc(data.serialPrefix)}</b> • Total: <b>${data.students.length}</b></div>
              <div class="seat-grid">
                ${data.students.map((s, idx) => {
                  const seatNo = startNo + idx;
                  const benchNo = Math.floor(idx / perBench) + 1;
                  const ph = data.photoMap?.[s.id] || '';
                  return `
                    <div style="border:1.5px solid ${brand};border-radius:4px;padding:10px;background:#FFF;break-inside:avoid;page-break-inside:avoid">
                      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid ${brand};padding-bottom:5px;margin-bottom:7px">
                        <div style="min-width:0"><b style="font-size:12px;color:${brand};display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</b><small style="font-size:10px">${esc(examName)}</small></div>
                        <span style="background:${brand};color:#FFF;padding:3px 9px;border-radius:3px;font-weight:700;font-size:12px;white-space:nowrap">SEAT #${seatNo}</span>
                      </div>
                      <div style="display:flex;gap:10px;align-items:center">
                        <img src="${this.avatarUrl(ph, s.name)}" style="width:46px;height:54px;object-fit:cover;border:1px solid #CBD5E1;border-radius:3px">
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
          <style>@page{size:A4 portrait;margin:9mm}.adm-card{border:2px solid ${brand};border-radius:4px;padding:15px;margin-bottom:16px;background:#FFF;break-inside:avoid;page-break-inside:avoid}</style>
          <div id="printZone">
            ${data.students.map((s, idx) => {
              const serial = `${data.serialPrefix}-${String(idx + 1).padStart(3, '0')}`;
              const ph = data.photoMap?.[s.id] || '';
              const qr = `https://api.qrserver.com/v1/create-qr-code/?size=75x75&data=${encodeURIComponent(`${t.name}|${examName}|${s.student_uid}|Roll:${s.roll}|${serial}`)}`;
              return `
                <div class="adm-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid ${brand};padding-bottom:8px;margin-bottom:10px;gap:10px">
                    <img src="${esc(logo)}" onerror="this.src='/logo.svg'" style="width:46px;height:46px;object-fit:contain">
                    <div style="text-align:center;flex:1">
                      <h3 style="margin:0;color:${brand}">${esc(t.name)}</h3>
                      <div style="display:inline-block;background:${brand};color:#FFF;padding:2px 12px;border-radius:3px;font-size:12px;font-weight:700;margin-top:3px">ADMIT CARD — ${esc(examName)}</div><br>
                      <small>Serial: ${esc(serial)} | EIIN: ${esc(t.eiin || 'N/A')} | Session: ${esc(s.session_year || '2026')}</small>
                    </div>
                    ${Number(admCfg.show_photo) !== 0 ? `<img src="${this.avatarUrl(ph, s.name)}" style="width:58px;height:68px;object-fit:cover;border:1.5px solid ${brand};border-radius:3px">` : ''}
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
                  ${Number(admCfg.show_subjects) !== 0 ? `<div style="margin-top:8px;font-size:11.8px;background:#FAF8FB;padding:6px 8px;border:1px solid #E5DFEA;border-radius:3px"><b>Subjects:</b> ${subjList}</div>` : ''}
                  ${admCfg.instructions ? `<div style="margin-top:6px;font-size:11px;color:#475569;white-space:pre-line">${esc(admCfg.instructions)}</div>` : ''}
                  <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:22px;font-size:11.5px;color:#334155">
                    <span style="border-top:1px solid #94A3B8;padding-top:2px">Examinee Signature</span>
                    <span style="border-top:1px solid #94A3B8;padding-top:2px">${esc(ecSig)}</span>
                    <span style="text-align:center">${sigImg ? `<img src="${esc(sigImg)}" style="max-height:30px;display:block;margin:0 auto 2px">` : ''}<span style="border-top:1px solid #94A3B8;padding-top:2px;display:inline-block"><b>${esc(prSig)}</b></span></span>
                  </div>
                </div>`;
            }).join('')}
          </div>`;
      }
      await this.ensureHub(true);
      renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
