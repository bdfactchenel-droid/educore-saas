window.EduCoreStudentSuite = {
  data: null,
  rep: null,
  loading: false,
  err: '',
  addPhoto: '',
  editPhoto: '',
  removeEditPhoto: false,
  editId: '',
  profMode: 'list',
  profSearch: '',
  profLimit: 100,
  basicSearch: '',
  basicDirty: {},
  photoSearch: '',
  photoPage: 1,
  delTab: 'delete',
  trashIds: [],
  showYearBox: false,
  draftUid: '',
  selectedSession: '',
  csvPreview: [],
  importUpdateExisting: true,
  importDefClass: 'SIX',
  importDefSession: '2026',
  importBusy: false,
  importSummary: '',
  importIsErr: false,
  pickedIds: [],
  _libs: {},
  f: { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' },

  toast(msg, type = 'ok') {
    if (window.EC && window.EC.toast) window.EC.toast(msg, type);
    else alert(msg);
  },

  ico(name) {
    const p = {
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'
    };
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px">${p[name] || ''}</svg>`;
  },

  enDateToBn(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-');
    const bnD = s => String(s).replace(/\d/g, x => '০১২৩৪৫৬৭৮৯'[x]);
    const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
    return `${bnD(Number(d))} ${months[Number(m) - 1] || ''} ${bnD(y)}`;
  },

  loadScriptOnce(key, url) {
    if (this._libs[key]) return this._libs[key];
    this._libs[key] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${key} library`));
      document.head.appendChild(s);
    });
    return this._libs[key];
  },

  async ensureXLSX() {
    if (window.XLSX) return window.XLSX;
    await this.loadScriptOnce('xlsx', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    return window.XLSX;
  },

  isDashOrEmpty(v) {
    const s = String(v ?? '').trim();
    return !s || /^[-—–_.\s]+$/.test(s) || /^(n\/a|na|null|none|undefined)$/i.test(s);
  },

  normalizePhone(raw) {
    let s = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (s.startsWith('+88')) s = s.slice(3);
    else if (s.startsWith('880') && s.length >= 13) s = s.slice(2);
    if (/^1[3-9]\d{8}$/.test(s)) s = '0' + s;
    return s.length >= 10 && s.length <= 14 ? s : '';
  },

  normalizeDateStr(val) {
    const s = String(val || '').trim();
    if (!s || this.isDashOrEmpty(s)) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return '';
  },

  parseCsvText(text) {
    const rows = [];
    let row = [], cell = '', inQuotes = false;
    const clean = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i], nx = clean[i + 1];
      if (ch === '"') {
        if (inQuotes && nx === '"') { cell += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        row.push(cell.trim()); cell = '';
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (ch === '\r' && nx === '\n') i++;
        row.push(cell.trim());
        if (row.some(x => x !== '')) rows.push(row);
        row = []; cell = '';
      } else {
        cell += ch;
      }
    }
    if (cell.length || row.length) {
      row.push(cell.trim());
      if (row.some(x => x !== '')) rows.push(row);
    }
    if (rows.length < 2) return [];
    const headers = rows[0];
    return rows.slice(1).map(cells => {
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = cells[idx] || ''; });
      return obj;
    });
  },

  mapExcelRow(raw) {
    const entries = Object.keys(raw || {}).map(k => ({
      norm: k.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, ''),
      val: String(raw[k] ?? '').trim()
    }));

    const pick = (exactKeys, partialKeys = []) => {
      for (const ek of exactKeys) {
        const hit = entries.find(e => e.norm === ek && !this.isDashOrEmpty(e.val));
        if (hit) return hit.val;
      }
      for (const pk of partialKeys) {
        const hit = entries.find(e => e.norm.includes(pk) && !this.isDashOrEmpty(e.val));
        if (hit) return hit.val;
      }
      return '';
    };

    const rawSec = pick(['section', 'sec', 'শাখা']);
    const cleanSec = !this.isDashOrEmpty(rawSec) && rawSec.length <= 12 ? rawSec : 'A';
    const rawPhone = pick(['mobile', 'phone', 'guardianphone', 'guardianmobile', 'contact', 'cell', 'মোবাইল'], ['guardianphone', 'mobile']);
    const rawFatherPhone = pick(['fatherphone', 'fathermobile', 'পিতারমোবাইল']);
    const rawMotherPhone = pick(['motherphone', 'mothermobile', 'মাতারমোবাইল']);

    return {
      studentUid: pick(['sid', 'studentid', 'studentuid', 'uid', 'id', 'আইডি']),
      regNo: pick(['regno', 'registrationno', 'registration', 'রেজিস্ট্রেশন']),
      name: pick(['name', 'studentname', 'nameen', 'fullname', 'শিক্ষার্থীরনাম', 'নাম']),
      nameBn: pick(['namebn', 'banglaname', 'studentnamebn', 'শিক্ষার্থীরনামবাংলা']),
      className: pick(['class', 'classname', 'শ্রেণি', 'ক্লাস']) || this.importDefClass,
      section: cleanSec,
      shift: pick(['shift', 'শিফট']) || 'Day',
      groupName: pick(['group', 'groupname', 'বিভাগ', 'গ্রুপ']) || 'General',
      roll: Number(pick(['roll', 'rollno', 'রোল']).replace(/[^\d]/g, '') || 1) || 1,
      sessionYear: pick(['session', 'sessionyear', 'academicyear', 'year', 'সেশন', 'সাল', 'বছর']) || this.importDefSession,
      gender: pick(['gender', 'sex', 'লিঙ্গ']) || 'Male',
      religion: pick(['religion', 'ধর্ম']) || 'Islam',
      category: pick(['category', 'quota', 'ক্যাটাগরি']) || 'General',
      guardianPhone: this.normalizePhone(rawPhone || rawFatherPhone),
      fatherPhone: this.normalizePhone(rawFatherPhone),
      motherPhone: this.normalizePhone(rawMotherPhone),
      fatherName: pick(['father', 'fathername', 'fathernameen', 'পিতারনাম']),
      fatherNameBn: pick(['fathernamebn', 'পিতারনামবাংলা']),
      fatherNid: pick(['fathernid', 'পিতারnid']),
      motherName: pick(['mother', 'mothername', 'mothernameen', 'মাতারনাম']),
      motherNameBn: pick(['mothernamebn', 'মাতারনামবাংলা']),
      motherNid: pick(['mothernid', 'মাতারnid']),
      dob: this.normalizeDateStr(pick(['dob', 'dateofbirth', 'birthdate', 'জন্মতারিখ'])),
      bloodGroup: pick(['blood', 'bloodgroup', 'রক্তেরগ্রুপ']) || 'N/A',
      birthRegNo: pick(['birthreg', 'birthregno', 'জন্মনিবন্ধন']),
      villageBn: pick(['village', 'villagebn', 'গ্রাম']),
      postOfficeBn: pick(['postoffice', 'postofficebn', 'ডাকঘর', 'পোস্টঅফিস']),
      upazila: pick(['upazila', 'thana', 'উপজেলা']),
      district: pick(['district', 'জেলা']),
      presentAddress: pick(['address', 'presentaddress', 'ঠিকানা'])
    };
  },

  assignPreviewAutoIds(rows) {
    const existingSet = new Set((this.data?.students || []).map(s => String(s.student_uid || '').trim()).filter(Boolean));
    const dbExisting = new Set(existingSet);
    for (const r of rows) {
      if (r.studentUid) existingSet.add(r.studentUid);
    }
    for (const r of rows) {
      r.__isExisting = !!(r.studentUid && dbExisting.has(r.studentUid));
      if (!r.studentUid) {
        const m = String(r.sessionYear || this.importDefSession || new Date().getFullYear()).match(/\d{4}/);
        const prefix = m ? m[0] : String(new Date().getFullYear());
        let maxSeq = 0;
        for (const uid of existingSet) {
          if (!uid.startsWith(prefix)) continue;
          const tail = uid.slice(prefix.length);
          if (/^\d{1,3}$/.test(tail)) {
            const n = Number(tail);
            if (n > maxSeq) maxSeq = n;
          }
        }
        let seq = maxSeq + 1;
        let cand = `${prefix}${String(seq).padStart(3, '0')}`;
        while (existingSet.has(cand)) {
          seq++;
          cand = `${prefix}${String(seq).padStart(3, '0')}`;
        }
        existingSet.add(cand);
        r.studentUid = cand;
      }
    }
    return rows;
  },

  suggestNextRoll(cls, sec, ses) {
    const stds = this.data?.students || [];
    let maxRoll = 0;
    for (const s of stds) {
      if (s.class_name === cls && (!sec || (s.section || 'A') === sec) && (!ses || (s.session_year || '2026') === ses)) {
        const r = Number(s.roll || 0);
        if (r > maxRoll) maxRoll = r;
      }
    }
    return maxRoll + 1;
  },

  photoSrcOf(s) {
    if (!s) return '/logo.svg';
    if (s.photo_url) return s.photo_url;
    if (s.has_photo) return '/api/student-suite/photo/' + encodeURIComponent(s.id);
    return '/logo.svg';
  },

  async loadList() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&group=${encodeURIComponent(f.groupName)}&shift=${encodeURIComponent(f.shift)}&session=${encodeURIComponent(f.session)}&status=${encodeURIComponent(f.status)}`;
    this.data = await window.EC.api('/api/student-suite/list?' + qs);
    this.basicDirty = {};
    if (!this.selectedSession) this.selectedSession = this.data.activeSession || String(new Date().getFullYear());
    if (!this.draftUid) this.draftUid = this.data.nextSuggestedId || '';
    if (this.data.activeSession) this.importDefSession = this.data.activeSession;
    if (this.data.masterClasses?.length && !this.data.masterClasses.includes(this.importDefClass)) {
      this.importDefClass = this.data.masterClasses[0];
    }
  },

  async loadReports() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&session=${encodeURIComponent(f.session)}`;
    this.rep = await window.EC.api('/api/student-suite/reports?' + qs);
  },

  optList(arr, fallback) {
    return Array.from(new Set([...(arr || []), ...fallback].filter(Boolean)));
  },

  sessionOptionsList(d) {
    const list = (d?.sessions || []).map(x => x.session_name);
    return this.optList(list, ['2025-2026', '2026', '2026-2027', '2027']);
  },

  render(tab) {
    if (this.err) {
      return `<div class="ec-card" style="color:var(--ec-danger)"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.err='';EduCoreStudentSuite.data=null;window.EC.renderApp()">Retry</button></div>`;
    }
    if (tab.startsWith('ss_rep_') && !this.rep) {
      if (!this.loading) {
        this.loading = true;
        this.loadReports().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); });
      }
      return '<div class="ec-card">Loading Student Reports...</div>';
    }
    if (!tab.startsWith('ss_rep_') && !this.data) {
      if (!this.loading) {
        this.loading = true;
        this.loadList().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); });
      }
      return '<div class="ec-card">Loading Student Records...</div>';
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

  banner(title, sub, rightHtml = '', accent = 'var(--ec-navy)') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="border-left:4px solid ${accent};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:14px 18px">
      <div>
        <h3 style="margin:0;font-size:17px;color:var(--ec-plum-ink);font-weight:700">${esc(title)}</h3>
        <small style="color:var(--ec-muted)">${esc(sub)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${rightHtml}</div>
    </div>`;
  },

  secHead(title) {
    return `<div style="margin:18px 0 10px;padding-bottom:6px;border-bottom:1.5px solid var(--ec-border);font-weight:700;color:var(--ec-plum-ink);font-size:13.5px">${title}</div>`;
  },

  filterBar(onFind, showAllClass = true) {
    const f = this.f, d = this.data || this.rep || {}, { esc } = window.EC;
    const cls = [...(showAllClass ? ['All'] : []), ...this.optList(d.distinctClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'])];
    const secs = ['All', ...this.optList(d.masterSections, ['A', 'B', 'C'])];
    const grps = ['All', ...this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities'])];
    const shfs = ['All', ...this.optList(d.masterShifts, ['Day', 'Morning'])];
    const sesList = ['All', ...this.sessionOptionsList(d)];

    return `<div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;padding:12px 16px">
      <div><label>Class</label><select onchange="EduCoreStudentSuite.f.className=this.value">${cls.map(c => `<option value="${esc(c)}" ${f.className===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div><label>Group</label><select onchange="EduCoreStudentSuite.f.groupName=this.value">${grps.map(g => `<option value="${esc(g)}" ${f.groupName===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div><label>Section</label><select onchange="EduCoreStudentSuite.f.section=this.value">${secs.map(s => `<option value="${esc(s)}" ${f.section===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Shift</label><select onchange="EduCoreStudentSuite.f.shift=this.value">${shfs.map(sh => `<option value="${esc(sh)}" ${f.shift===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
      <div><label>Session / Year</label><select onchange="EduCoreStudentSuite.f.session=this.value">${sesList.map(y => `<option value="${esc(y)}" ${f.session===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
      <button class="btn btn-primary btn-sm" onclick="${onFind}">Search</button>
      <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.resetFilters('${onFind}')">Reset</button>
    </div>`;
  },

  resetFilters(cb) {
    this.f = { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' };
    this.profSearch = '';
    this.basicSearch = '';
    if (cb.includes('reloadReports')) this.reloadReports();
    else this.reloadList();
  },

  renderAdd() {
    const { esc } = window.EC, d = this.data;
    const classes = d.masterClasses?.length ? d.masterClasses : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'];
    const sections = this.optList(d.masterSections, ['A', 'B', 'C']);
    const shifts = this.optList(d.masterShifts, ['Day', 'Morning']);
    const groups = this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities']);
    const categories = this.optList(d.masterCategories, ['General', 'Stipend', 'Freedom Fighter', 'Orphan', 'Tribal']);
    const sessions = this.sessionOptionsList(d);
    const activeSes = this.selectedSession || d.activeSession || '2026';
    const nextRoll = this.suggestNextRoll(classes[0], sections[0], activeSes);

    return `
      ${this.banner('নতুন শিক্ষার্থী ভর্তি (New Admission)', `মোট সক্রিয় শিক্ষার্থী: ${d.allCount} জন`, `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.showYearBox=!EduCoreStudentSuite.showYearBox;window.EC.renderApp()">${this.showYearBox ? 'বন্ধ করুন' : '+ নতুন সাল / সেশন'}</button>`)}
      <div class="ec-card">
        ${this.showYearBox ? `
          <form onsubmit="EduCoreStudentSuite.createNewYear(event)" style="background:var(--ec-side-active);border:1px solid var(--ec-border);border-radius:4px;padding:12px 14px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <div style="min-width:190px"><label>সেশন / সাল (যেমন: 2027 বা 2026-2027)</label><input name="sessionName" placeholder="2027 / 2026-2027" required></div>
            <div><label>প্রতিষ্ঠানের শাখা (Wing)</label><select name="wing"><option value="all">School &amp; College (Both)</option><option value="school">School Only</option><option value="college">College (HSC)</option></select></div>
            <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent"> ডিফল্ট সেশন করুন</label></div>
            <button type="submit" class="btn btn-primary btn-sm">সেশন যোগ করুন</button>
          </form>` : ''}

        <form id="ssAddForm" onsubmit="EduCoreStudentSuite.saveNewStudent(event)">
          ${this.secHead('১. ভর্তি ও প্রাতিষ্ঠানিক তথ্য')}
          <div class="ec-grid">
            <div><label>শিক্ষার্থীর নাম (English) *</label><input name="name" required placeholder="Full Name"></div>
            <div><label>শিক্ষার্থীর নাম (বাংলা)</label><input name="nameBn" placeholder="বাংলায় নাম"></div>
            <div>
              <label>Student ID *</label>
              <div style="display:flex;gap:6px">
                <input id="ssAddUid" name="studentUid" value="${esc(this.draftUid || d.nextSuggestedId)}" required style="font-weight:700;color:var(--ec-navy)">
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.refreshNextId()" title="পরবর্তী আইডি">${this.ico('refresh')}</button>
              </div>
            </div>
            <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" placeholder="Board/Reg No"></div>
            <div><label>শ্রেণি *</label><select id="ssAddCls" name="className" onchange="EduCoreStudentSuite.updateAddRollHint()">${classes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div><label>শাখা (Section)</label><select id="ssAddSec" name="section" onchange="EduCoreStudentSuite.updateAddRollHint()">${sections.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></div>
            <div><label>বিভাগ (Group)</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
            <div><label>শিফট</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}">${esc(sh)}</option>`).join('')}</select></div>
            <div><label>রোল নম্বর *</label><input id="ssAddRoll" name="roll" type="number" min="1" required value="${nextRoll}"></div>
            <div>
              <label>শিক্ষাবর্ষ / সেশন *</label>
              <select id="ssAddSession" name="sessionYear" onchange="EduCoreStudentSuite.onSessionChange(this.value)">
                ${sessions.map(y => `<option value="${esc(y)}" ${activeSes===y?'selected':''}>${esc(y)}</option>`).join('')}
              </select>
            </div>
            <div><label>অভিভাবকের মোবাইল *</label><input id="ssAddGPhone" name="guardianPhone" type="tel" required placeholder="017XXXXXXXX"></div>
            <div><label>ক্যাটাগরি / কোটা</label><select name="category">${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div>
              <label>জন্ম তারিখ</label>
              <input name="dob" type="date" onchange="const b=document.getElementById('addDobBnHint');if(b)b.textContent=this.value?EduCoreStudentSuite.enDateToBn(this.value):''">
              <small id="addDobBnHint" style="color:var(--ec-navy);font-weight:600"></small>
            </div>
            <div><label>ভর্তির তারিখ</label><input name="admissionDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
            <div><label>লিঙ্গ</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>রক্তের গ্রুপ</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></div>
            <div><label>ধর্ম</label><select name="religion"><option>Islam</option><option>Hindu</option><option>Christian</option><option>Buddhist</option><option>Other</option></select></div>
            <div><label>জন্ম নিবন্ধন নম্বর</label><input name="birthRegNo" placeholder="17-digit BRN"></div>
            <div><label>জাতীয়তা</label><input name="nationality" value="Bangladeshi"></div>
          </div>

          <div style="margin:12px 0;padding:12px;border:1px dashed var(--ec-border);border-radius:4px;background:#FAF8FB;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
            <div style="position:relative">
              <img src="${this.addPhoto || '/logo.svg'}" style="width:82px;height:94px;object-fit:cover;border:1px solid var(--ec-border);border-radius:3px;background:#FFF">
              ${this.addPhoto ? `<button type="button" onclick="EduCoreStudentSuite.addPhoto='';window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:none;background:var(--ec-danger);color:#FFF;font-weight:700;cursor:pointer;font-size:11px">×</button>` : ''}
            </div>
            <div>
              <label>শিক্ষার্থীর ছবি (পাসপোর্ট সাইজ)</label>
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickAddPhoto(event)">
            </div>
          </div>

          ${this.secHead('২. পিতা ও মাতার তথ্য')}
          <div class="ec-grid">
            <div><label>পিতার নাম (English)</label><input name="fatherName"></div>
            <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn"></div>
            <div><label>পিতার মোবাইল</label><div style="display:flex;gap:4px"><input id="ssAddFPhone" name="fatherPhone" type="tel" placeholder="01XXXXXXXXX"><button type="button" class="btn btn-outline btn-sm" title="অভিভাবকের নম্বরে বসান" onclick="const v=document.getElementById('ssAddFPhone').value;if(v)document.getElementById('ssAddGPhone').value=v;">↳</button></div></div>
            <div><label>পিতার NID</label><input name="fatherNid"></div>
            <div><label>পিতার পেশা</label><input name="fatherOccupation"></div>
            <div><label>পিতার পেশা (বাংলা)</label><input name="fatherOccupationBn"></div>
            <div><label>মাসিক আয় (৳)</label><input name="fatherIncome" type="number" value="15000"></div>
            <div><label>পিতার জন্ম তারিখ</label><input name="fatherDob" type="date"></div>
            <div><label>মাতার নাম (English)</label><input name="motherName"></div>
            <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn"></div>
            <div><label>মাতার মোবাইল</label><input name="motherPhone" type="tel"></div>
            <div><label>মাতার NID</label><input name="motherNid"></div>
            <div><label>মাতার পেশা</label><input name="motherOccupation"></div>
            <div><label>মাতার পেশা (বাংলা)</label><input name="motherOccupationBn"></div>
            <div><label>মাতার আয় (৳)</label><input name="motherIncome" type="number" value="0"></div>
            <div><label>মাতার জন্ম তারিখ</label><input name="motherDob" type="date"></div>
          </div>

          ${this.secHead('৩. ঠিকানা ও পূর্ববর্তী প্রতিষ্ঠান')}
          <div class="ec-grid">
            <div><label>গ্রাম (বাংলা)</label><input name="villageBn"></div>
            <div><label>ডাকঘর (বাংলা)</label><input name="postOfficeBn"></div>
            <div><label>উপজেলা</label><input name="upazila"></div>
            <div><label>জেলা</label><input name="district"></div>
            <div><label>বর্তমান ঠিকানা</label><input id="ssAddPres" name="presentAddress"></div>
            <div><label>স্থায়ী ঠিকানা</label><input id="ssAddPerm" name="permanentAddress"></div>
            <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution"></div>
          </div>

          <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-primary" type="submit" style="padding:10px 22px">ভর্তি সংরক্ষণ করুন</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ssAddPerm').value=document.getElementById('ssAddPres').value">স্থায়ী = বর্তমান ঠিকানা</button>
            <button type="reset" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.addPhoto='';setTimeout(()=>{EduCoreStudentSuite.refreshNextId();EduCoreStudentSuite.updateAddRollHint();},50)">ফর্ম খালি করুন</button>
          </div>
        </form>
      </div>`;
  },

  updateAddRollHint() {
    const cls = document.getElementById('ssAddCls')?.value;
    const sec = document.getElementById('ssAddSec')?.value;
    const ses = document.getElementById('ssAddSession')?.value;
    const rInp = document.getElementById('ssAddRoll');
    if (rInp && cls) rInp.value = this.suggestNextRoll(cls, sec, ses);
  },

  basicRowsHtml() {
    const { esc } = window.EC;
    const q = this.basicSearch.trim().toLowerCase();
    return this.data.students.map((s, i) => {
      if (q && !String(s.name).toLowerCase().includes(q) && !String(s.student_uid).toLowerCase().includes(q) && !String(s.roll).includes(q)) return '';
      const dirtyStyle = this.basicDirty[s.id] ? 'background:#FFFBEB;' : '';
      return `<tr style="${dirtyStyle}">
        <td><input style="width:105px;font-weight:700" value="${esc(s.student_uid)}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'student_uid',this.value)"></td>
        <td><input value="${esc(s.name)}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'name',this.value)"></td>
        <td><input type="number" style="width:65px" value="${s.roll}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'roll',Number(this.value))"></td>
        <td><input style="width:58px" value="${esc(s.section)}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'section',this.value)"></td>
        <td><select style="width:88px" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'shift',this.value)"><option ${s.shift==='Day'?'selected':''}>Day</option><option ${s.shift==='Morning'?'selected':''}>Morning</option></select></td>
        <td><input style="width:95px" value="${esc(s.group_name)}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'group_name',this.value)"></td>
        <td><input style="width:115px" value="${esc(s.guardian_phone)}" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'guardian_phone',this.value)"></td>
        <td><select style="width:95px" onchange="EduCoreStudentSuite.markBasicDirty('${s.id}',${i},'status',this.value)"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--ec-muted);padding:18px">কোনো শিক্ষার্থী পাওয়া যায়নি।</td></tr>';
  },

  markBasicDirty(id, idx, field, val) {
    this.data.students[idx][field] = val;
    this.basicDirty[id] = true;
    const btn = document.getElementById('ssBasicSaveBtn');
    if (btn) btn.textContent = `পরিবর্তন সংরক্ষণ (${Object.keys(this.basicDirty).length})`;
  },

  filterBasicDom(val) {
    this.basicSearch = val;
    const tb = document.getElementById('ssBasicTbody');
    if (tb) tb.innerHTML = this.basicRowsHtml();
  },

  renderBasicUpdate() {
    const { esc } = window.EC;
    const dirtyCnt = Object.keys(this.basicDirty).length;
    return `
      ${this.banner('দ্রুত তথ্য সংশোধন (Bulk Basic Update)', `তালিকায় ${this.data.students.length} জন শিক্ষার্থী রয়েছে — শুধু পরিবর্তিত সারিগুলো সেভ হবে`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <input style="max-width:260px" placeholder="নাম, আইডি বা রোল দিয়ে খুঁজুন..." value="${esc(this.basicSearch)}" oninput="EduCoreStudentSuite.filterBasicDom(this.value)">
          <button id="ssBasicSaveBtn" class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.saveBasicBulk()">${dirtyCnt ? `পরিবর্তন সংরক্ষণ (${dirtyCnt})` : 'পরিবর্তন সংরক্ষণ করুন'}</button>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>Student ID</th><th>Name</th><th>Roll</th><th>Section</th><th>Shift</th><th>Group</th><th>Mobile</th><th>Status</th></tr></thead>
          <tbody id="ssBasicTbody">${this.basicRowsHtml()}</tbody>
        </table></div>
      </div>`;
  },

  profileFiltered() {
    const pq = this.profSearch.trim().toLowerCase();
    return this.data.students.filter(s =>
      !pq || String(s.name).toLowerCase().includes(pq) || String(s.name_bn || '').toLowerCase().includes(pq) ||
      String(s.student_uid).toLowerCase().includes(pq) || String(s.roll).includes(pq) || String(s.guardian_phone).includes(pq)
    );
  },

  profileRowsHtml() {
    const { esc } = window.EC;
    const allFiltered = this.profileFiltered();
    const shown = this.profLimit === 'All' ? allFiltered : allFiltered.slice(0, Number(this.profLimit || 100));
    const meta = document.getElementById('ssProfCountMeta');
    if (meta) meta.textContent = `প্রদর্শিত: ${shown.length} / মোট ${allFiltered.length}`;

    return shown.map((s, idx) => `<tr>
      <td>${idx + 1}</td>
      <td><b style="color:var(--ec-navy)">${esc(s.student_uid)}</b></td>
      <td>
        <div style="display:flex;align-items:center;gap:8px;cursor:pointer" onclick="EduCoreStudentSuite.openEdit('${s.id}')">
          <img src="${this.photoSrcOf(s)}" loading="lazy" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid var(--ec-border);flex-shrink:0">
          <div><b style="color:var(--ec-navy);text-decoration:underline;text-underline-offset:2px">${esc(s.name)}</b>${s.name_bn ? `<br><small style="color:var(--ec-muted)">${esc(s.name_bn)}</small>` : ''}</div>
        </div>
      </td>
      <td>${esc(s.class_name)}</td>
      <td>${esc(s.section || '-')}</td>
      <td>${esc(s.group_name || '-')}</td>
      <td><b>${s.roll}</b></td>
      <td>${esc(s.session_year || '2026')}</td>
      <td>${esc(s.guardian_phone)}</td>
      <td><span class="badge ${s.status==='Active'?'badge-ok':'badge-warn'}">${esc(s.status || 'Active')}</span></td>
      <td>
        <div style="display:flex;gap:4px">
          <button type="button" class="btn btn-outline btn-sm" title="এডিট" onclick="EduCoreStudentSuite.openEdit('${s.id}')">${this.ico('edit')}</button>
          <button type="button" class="btn btn-outline btn-sm" title="প্রিন্ট" onclick="EduCoreStudentSuite.printSingleProfile('${s.id}')">${this.ico('print')}</button>
          <button type="button" class="btn btn-danger btn-sm" title="আর্কাইভ" onclick="EduCoreStudentSuite.sendToSafeDelete('${s.id}')">${this.ico('ban')}</button>
        </div>
      </td>
    </tr>`).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--ec-muted);padding:20px">ফিল্টার অনুযায়ী কোনো শিক্ষার্থী পাওয়া যায়নি।</td></tr>';
  },

  filterProfileDom(val) {
    this.profSearch = val;
    const tb = document.getElementById('ssProfTbody');
    if (tb) tb.innerHTML = this.profileRowsHtml();
  },

  renderProfileUpdate() {
    const { esc } = window.EC;
    const allFiltered = this.profileFiltered();

    if (this.profMode === 'edit') {
      const s = this.data.students.find(x => x.id === this.editId);
      if (!s) { this.profMode = 'list'; return this.renderProfileUpdate(); }
      const d = this.data;
      const classes = this.optList(d.masterClasses, [s.class_name, 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR']);
      const sections = this.optList(d.masterSections, [s.section, 'A', 'B', 'C']);
      const shifts = this.optList(d.masterShifts, [s.shift, 'Day', 'Morning']);
      const groups = this.optList(d.masterGroups, [s.group_name, 'GENERAL', 'Science', 'Business', 'Humanities']);
      const categories = this.optList(d.masterCategories, [s.category, 'General', 'Stipend', 'Freedom Fighter', 'Orphan']);
      const sessions = this.optList(this.sessionOptionsList(d), [s.session_year]);
      const activePhoto = this.removeEditPhoto ? '' : (this.editPhoto || (s.photo_url || (s.has_photo ? this.photoSrcOf(s) : '')));

      return `
        ${this.banner('শিক্ষার্থীর প্রোফাইল সংশোধন', `${s.name} (${s.student_uid})`, `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.profMode='list';window.EC.renderApp()">তালিকায় ফিরুন</button><button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('ssEditForm').requestSubmit()">আপডেট করুন</button>`)}
        <div class="ec-card">
          <form id="ssEditForm" onsubmit="EduCoreStudentSuite.saveProfile(event,'${s.id}')">
            ${this.secHead('১. ভর্তি ও প্রাতিষ্ঠানিক তথ্য')}
            <div class="ec-grid">
              <div><label>শিক্ষার্থীর নাম (English) *</label><input name="name" value="${esc(s.name)}" required></div>
              <div><label>শিক্ষার্থীর নাম (বাংলা)</label><input name="nameBn" value="${esc(s.name_bn)}"></div>
              <div>
                <label>Student ID *</label>
                <div style="display:flex;gap:6px">
                  <input id="ssEditUid" name="studentUid" value="${esc(s.student_uid)}" required style="font-weight:700;color:var(--ec-navy)">
                  <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.genEditUid('${esc(s.session_year||'2026')}')" title="নতুন অটো আইডি">${this.ico('refresh')}</button>
                </div>
              </div>
              <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" value="${esc(s.reg_no)}"></div>
              <div><label>অভিভাবকের মোবাইল *</label><input name="guardianPhone" value="${esc(s.guardian_phone)}" required></div>
              <div><label>শ্রেণি *</label><select name="className">${classes.map(c => `<option value="${esc(c)}" ${s.class_name===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
              <div><label>বিভাগ (Group)</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}" ${(s.group_name||'General')===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
              <div><label>শাখা</label><select name="section">${sections.map(sc => `<option value="${esc(sc)}" ${(s.section||'A')===sc?'selected':''}>${esc(sc)}</option>`).join('')}</select></div>
              <div><label>শিফট</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}" ${(s.shift||'Day')===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
              <div><label>রোল নম্বর *</label><input name="roll" type="number" value="${s.roll}" required></div>
              <div><label>ক্যাটাগরি</label><select name="category">${categories.map(ct => `<option value="${esc(ct)}" ${(s.category||'General')===ct?'selected':''}>${esc(ct)}</option>`).join('')}</select></div>
              <div><label>শিক্ষাবর্ষ / সেশন</label><select name="sessionYear">${sessions.map(y => `<option value="${esc(y)}" ${(s.session_year||'2026')===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
              <div>
                <label>জন্ম তারিখ</label>
                <input name="dob" type="date" value="${esc(s.dob)}" onchange="const b=document.getElementById('editDobBnHint');if(b)b.textContent=this.value?EduCoreStudentSuite.enDateToBn(this.value):''">
                <small id="editDobBnHint" style="color:var(--ec-navy);font-weight:600">${s.dob ? esc(this.enDateToBn(s.dob)) : ''}</small>
              </div>
              <div><label>ভর্তির তারিখ</label><input name="admissionDate" type="date" value="${esc(s.admission_date)}"></div>
              <div><label>লিঙ্গ</label><select name="gender"><option ${s.gender==='Male'?'selected':''}>Male</option><option ${s.gender==='Female'?'selected':''}>Female</option></select></div>
              <div><label>রক্তের গ্রুপ</label><input name="bloodGroup" value="${esc(s.blood_group||'N/A')}"></div>
              <div><label>ধর্ম</label><input name="religion" value="${esc(s.religion||'Islam')}"></div>
              <div><label>জাতীয়তা</label><input name="nationality" value="${esc(s.nationality||'Bangladeshi')}"></div>
              <div><label>জন্ম নিবন্ধন / NID</label><input name="birthRegNo" value="${esc(s.birth_reg_no)}"></div>
              <div><label>Status</label><select name="status"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></div>
            </div>

            <div style="margin:12px 0;padding:12px;border:1px dashed var(--ec-border);border-radius:4px;background:#FAF8FB;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
              <div style="position:relative">
                <img src="${activePhoto || '/logo.svg'}" style="width:82px;height:94px;object-fit:cover;border:1px solid var(--ec-border);border-radius:3px;background:#FFF">
                ${activePhoto ? `<button type="button" onclick="EduCoreStudentSuite.editPhoto='';EduCoreStudentSuite.removeEditPhoto=true;window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:none;background:var(--ec-danger);color:#FFF;font-weight:700;cursor:pointer;font-size:11px">×</button>` : ''}
              </div>
              <div>
                <label>শিক্ষার্থীর ছবি</label>
                <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickEditPhoto(event)">
              </div>
            </div>

            ${this.secHead('২. পিতা ও মাতার তথ্য')}
            <div class="ec-grid">
              <div><label>পিতার নাম (English)</label><input name="fatherName" value="${esc(s.father_name)}"></div>
              <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn" value="${esc(s.father_name_bn)}"></div>
              <div><label>পিতার মোবাইল</label><input name="fatherPhone" value="${esc(s.father_phone)}"></div>
              <div><label>পিতার NID</label><input name="fatherNid" value="${esc(s.father_nid)}"></div>
              <div><label>পিতার জন্ম তারিখ</label><input name="fatherDob" type="date" value="${esc(s.father_dob)}"></div>
              <div><label>পিতার পেশা</label><input name="fatherOccupation" value="${esc(s.father_occupation)}"></div>
              <div><label>পিতার পেশা (বাংলা)</label><input name="fatherOccupationBn" value="${esc(s.father_occupation_bn)}"></div>
              <div><label>পিতার আয়</label><input name="fatherIncome" type="number" value="${s.father_income||0}"></div>
              <div><label>মাতার নাম (English)</label><input name="motherName" value="${esc(s.mother_name)}"></div>
              <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn" value="${esc(s.mother_name_bn)}"></div>
              <div><label>মাতার মোবাইল</label><input name="motherPhone" value="${esc(s.mother_phone)}"></div>
              <div><label>মাতার NID</label><input name="motherNid" value="${esc(s.mother_nid)}"></div>
              <div><label>মাতার জন্ম তারিখ</label><input name="motherDob" type="date" value="${esc(s.mother_dob)}"></div>
              <div><label>মাতার পেশা</label><input name="motherOccupation" value="${esc(s.mother_occupation)}"></div>
              <div><label>মাতার পেশা (বাংলা)</label><input name="motherOccupationBn" value="${esc(s.mother_occupation_bn)}"></div>
              <div><label>মাতার আয়</label><input name="motherIncome" type="number" value="${s.mother_income||0}"></div>
            </div>

            ${this.secHead('৩. ঠিকানা ও পূর্ববর্তী প্রতিষ্ঠান')}
            <div class="ec-grid">
              <div><label>গ্রাম (বাংলা)</label><input name="villageBn" value="${esc(s.village_bn)}"></div>
              <div><label>পোস্ট অফিস (বাংলা)</label><input name="postOfficeBn" value="${esc(s.post_office_bn)}"></div>
              <div><label>উপজেলা</label><input name="upazila" value="${esc(s.upazila)}"></div>
              <div><label>জেলা</label><input name="district" value="${esc(s.district)}"></div>
              <div><label>বর্তমান ঠিকানা</label><input name="presentAddress" value="${esc(s.present_address)}"></div>
              <div><label>স্থায়ী ঠিকানা</label><input name="permanentAddress" value="${esc(s.permanent_address)}"></div>
              <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution" value="${esc(s.previous_institution)}"></div>
            </div>
            <div style="margin-top:12px;display:flex;gap:10px">
              <button class="btn btn-primary" type="submit">পরিবর্তন সংরক্ষণ করুন</button>
              <button type="button" class="btn btn-outline" onclick="EduCoreStudentSuite.profMode='list';window.EC.renderApp()">বাতিল</button>
            </div>
          </form>
        </div>`;
    }

    const shown = this.profLimit === 'All' ? allFiltered : allFiltered.slice(0, Number(this.profLimit || 100));
    return `
      ${this.banner('শিক্ষার্থী তালিকা ও প্রোফাইল আপডেট', 'যেকোনো শিক্ষার্থীর নামের ওপর ক্লিক করে পূর্ণাঙ্গ তথ্য সংশোধন করুন', `<button class="btn btn-primary btn-sm" onclick="goTab('ss_add')">+ নতুন ভর্তি</button>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1">
            <select style="width:auto" onchange="EduCoreStudentSuite.profLimit=this.value;EduCoreStudentSuite.filterProfileDom(EduCoreStudentSuite.profSearch)">
              <option value="50" ${this.profLimit==50?'selected':''}>50 rows</option>
              <option value="100" ${this.profLimit==100?'selected':''}>100 rows</option>
              <option value="200" ${this.profLimit==200?'selected':''}>200 rows</option>
              <option value="All" ${this.profLimit==='All'?'selected':''}>All rows</option>
            </select>
            <input style="max-width:300px" placeholder="নাম, আইডি, রোল বা মোবাইল লিখুন..." value="${esc(this.profSearch)}" oninput="EduCoreStudentSuite.filterProfileDom(this.value)">
          </div>
          <small id="ssProfCountMeta" style="color:var(--ec-muted)">প্রদর্শিত: ${shown.length} / মোট ${allFiltered.length}</small>
        </div>
        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>ID</th><th>নাম</th><th>শ্রেণি</th><th>শাখা</th><th>বিভাগ</th><th>রোল</th><th>সেশন</th><th>মোবাইল</th><th>অবস্থা</th><th>অ্যাকশন</th></tr></thead>
            <tbody id="ssProfTbody">${this.profileRowsHtml()}</tbody>
          </table>
        </div>
      </div>`;
  },

  renderExcel() {
    const { esc } = window.EC, d = this.data;
    const classes = d.masterClasses?.length ? d.masterClasses : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'];
    const sessions = this.sessionOptionsList(d);

    return `
      ${this.banner('Excel / CSV ফাইল আপলোড', 'এক্সেল শিট থেকে প্রিভিউ দেখে একসাথে অনেক শিক্ষার্থী যুক্ত বা আপডেট করুন')}
      <div class="ec-card">
        <div class="ec-grid" style="align-items:end;margin-bottom:14px">
          <div>
            <label>ডিফল্ট শ্রেণি (শিটে না থাকলে)</label>
            <select onchange="EduCoreStudentSuite.importDefClass=this.value">${classes.map(c => `<option value="${esc(c)}" ${this.importDefClass===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
          </div>
          <div>
            <label>ডিফল্ট সেশন (শিটে না থাকলে)</label>
            <select onchange="EduCoreStudentSuite.importDefSession=this.value">${sessions.map(y => `<option value="${esc(y)}" ${this.importDefSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="chk" style="margin-bottom:8px">
              <input type="checkbox" ${this.importUpdateExisting?'checked':''} onchange="EduCoreStudentSuite.importUpdateExisting=this.checked">
              <span>বিদ্যমান SID মিললে তথ্য আপডেট হবে</span>
            </label>
          </div>
          <div>
            <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadCsvTemplate()">নমুনা ফাইল (.csv)</button>
          </div>
        </div>

        <div style="border:1.5px dashed var(--ec-border);border-radius:4px;padding:20px;text-align:center;background:#FAF8FB;margin-bottom:14px">
          <div style="font-size:14.5px;font-weight:700;color:var(--ec-plum-ink);margin-bottom:6px">
            ${this.ico('upload')} &nbsp;${this.importBusy ? 'ফাইল পড়া হচ্ছে...' : 'Excel (.xlsx, .xls, .csv) ফাইল বেছে নিন'}
          </div>
          <div style="font-size:12.5px;color:var(--ec-muted);margin-bottom:12px">SID, Name, Class, Section, Roll, Session, Mobile, Father, Mother কলামগুলো স্বয়ংক্রিয়ভাবে মিলিয়ে নেবে।</div>
          <input type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" style="width:auto;background:#FFF" ${this.importBusy?'disabled':''} onchange="EduCoreStudentSuite.handleExcelFile(event)">
        </div>

        ${this.importSummary ? `<div class="ec-card" style="background:${this.importIsErr?'#FFF1F2':'#ECFDF5'};border-color:${this.importIsErr?'#FECDD3':'#A7F3D0'};color:${this.importIsErr?'var(--ec-danger)':'#065F46'};font-weight:600">${esc(this.importSummary)}</div>` : ''}

        ${this.csvPreview.length ? `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <b>প্রিভিউ (${this.csvPreview.length} জন)</b>
            <div style="display:flex;gap:8px">
              <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.csvPreview=[];window.EC.renderApp()">বাতিল</button>
              <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.uploadParsedCsv('excel')">নিশ্চিত করে সেভ করুন (${this.csvPreview.length})</button>
            </div>
          </div>
          <div class="ec-table-wrap" style="margin-bottom:10px"><table><thead><tr><th>SL</th><th>Action</th><th>SID</th><th>Name</th><th>Class</th><th>Sec</th><th>Roll</th><th>Session</th><th>Mobile</th><th>Father</th></tr></thead><tbody>
            ${this.csvPreview.slice(0, 120).map((r, i) => `<tr>
              <td>${i + 1}</td>
              <td><span class="badge ${r.__isExisting?'badge-warn':'badge-ok'}">${r.__isExisting?(this.importUpdateExisting?'UPDATE':'SKIP'):'NEW'}</span></td>
              <td><input style="width:98px;font-weight:700" value="${esc(r.studentUid)}" onchange="EduCoreStudentSuite.csvPreview[${i}].studentUid=this.value"></td>
              <td><input style="min-width:140px" value="${esc(r.name)}" onchange="EduCoreStudentSuite.csvPreview[${i}].name=this.value"></td>
              <td><input style="width:80px" value="${esc(r.className)}" onchange="EduCoreStudentSuite.csvPreview[${i}].className=this.value"></td>
              <td><input style="width:48px" value="${esc(r.section)}" onchange="EduCoreStudentSuite.csvPreview[${i}].section=this.value"></td>
              <td><input type="number" style="width:55px" value="${r.roll}" onchange="EduCoreStudentSuite.csvPreview[${i}].roll=Number(this.value)"></td>
              <td><input style="width:85px" value="${esc(r.sessionYear)}" onchange="EduCoreStudentSuite.csvPreview[${i}].sessionYear=this.value"></td>
              <td><input style="width:112px" value="${esc(r.guardianPhone)}" onchange="EduCoreStudentSuite.csvPreview[${i}].guardianPhone=this.value"></td>
              <td>${esc(r.fatherName)}</td>
            </tr>`).join('')}
          </tbody></table></div>` : ''}
      </div>`;
  },

  renderPhotos() {
    const { esc } = window.EC;
    const pq = this.photoSearch.trim().toLowerCase();
    const filtered = this.data.students.filter(s => !pq || String(s.name).toLowerCase().includes(pq) || String(s.student_uid).toLowerCase().includes(pq) || String(s.roll).includes(pq));
    const perPage = 36;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (this.photoPage > totalPages) this.photoPage = totalPages;
    const slice = filtered.slice((this.photoPage - 1) * perPage, this.photoPage * perPage);

    return `
      ${this.banner('শিক্ষার্থীর ছবি আপলোড', `ফাইল সিলেক্ট করলেই ছবি স্বয়ংক্রিয়ভাবে রিসাইজ ও সেভ হয়ে যাবে (${filtered.length} জন)`)}
      ${this.filterBar('EduCoreStudentSuite.photoPage=1;EduCoreStudentSuite.reloadList()')}
      <div class="ec-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <input style="max-width:280px" placeholder="নাম, আইডি বা রোল..." value="${esc(this.photoSearch)}" oninput="EduCoreStudentSuite.photoSearch=this.value;EduCoreStudentSuite.photoPage=1;window.EC.renderApp()">
        <div style="display:flex;gap:6px;align-items:center">
          <button class="btn btn-outline btn-sm" ${this.photoPage<=1?'disabled':''} onclick="EduCoreStudentSuite.photoPage--;window.EC.renderApp()">← পূর্বের</button>
          <span style="font-size:12px;font-weight:600">পেজ ${this.photoPage} / ${totalPages}</span>
          <button class="btn btn-outline btn-sm" ${this.photoPage>=totalPages?'disabled':''} onclick="EduCoreStudentSuite.photoPage++;window.EC.renderApp()">পরের →</button>
        </div>
      </div>
      <div class="ec-grid">
        ${slice.map(s => `<div class="ec-card" style="text-align:center">
          <img src="${this.photoSrcOf(s)}" loading="lazy" style="width:82px;height:95px;object-fit:cover;border:1px solid var(--ec-border);border-radius:3px;margin-bottom:8px">
          <div><b>${esc(s.name)}</b></div>
          <small style="color:var(--ec-muted)">${esc(s.student_uid)} • ${esc(s.class_name)} • Roll ${s.roll}</small>
          <input type="file" accept="image/*" style="margin-top:8px;font-size:11px" onchange="EduCoreStudentSuite.uploadRowPhoto(event,'${s.id}')">
        </div>`).join('')}
      </div>`;
  },

  renderMigrate() {
    const d = this.data, list = d.students, { esc } = window.EC;
    const classes = d.masterClasses?.length ? d.masterClasses : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'];
    const sessions = this.sessionOptionsList(d);
    return `
      ${this.banner('শ্রেণি উত্তীর্ণ ও মাইগ্রেশন (Promote / Migrate)', 'প্রমোশনের আগে সিস্টেম স্বয়ংক্রিয়ভাবে ব্যাকআপ সংরক্ষণ করে')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>নতুন শ্রেণি</label><select id="migCls">${[...classes, 'Graduated'].map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
        <div><label>শাখা</label><input id="migSec" value="A"></div>
        <div><label>নতুন শিক্ষাবর্ষ / সেশন</label><select id="migSes">${sessions.map(y => `<option value="${esc(y)}" ${y==='2027'?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
        <button class="btn btn-primary" onclick="EduCoreStudentSuite.runMigrate()">নির্বাচিতদের প্রমোশন দিন (${this.pickedIds.length})</button>
      </div>
      ${this.pickTable(list)}`;
  },

  renderDelete() {
    const d = this.data, list = d.students, delList = d.deletedStudents || [], backups = d.autoBackups || [], { esc } = window.EC;
    const tabs = [
      ['delete', `আর্কাইভ / ডিলিট (${list.length})`],
      ['trash', `পুনরুদ্ধার ভল্ট (${delList.length})`],
      ['backup', `অটো ব্যাকআপ (${backups.length})`]
    ];

    let inner = '';
    if (this.delTab === 'delete') {
      inner = `
        ${this.filterBar('EduCoreStudentSuite.reloadList()')}
        <div class="ec-card" style="border-left:4px solid var(--ec-danger);background:#FFFDFD">
          <h4 style="color:var(--ec-danger);margin-bottom:6px">নিরাপদ ডিলিট (Archive)</h4>
          <p style="font-size:12.5px;color:var(--ec-muted);margin-bottom:12px">কারণ লিখে কনফার্মেশন ঘরে <b>DELETE</b> লিখুন। মুছে ফেলা শিক্ষার্থীরা Trash ভল্টে সংরক্ষিত থাকবে এবং যেকোনো সময় ফেরত আনা যাবে।</p>
          <form onsubmit="EduCoreStudentSuite.runBulkDelete(event)" class="ec-grid" style="align-items:end;margin-bottom:0">
            <div><label>কারণ *</label><input id="delReason" required placeholder="যেমন: ভুল এন্ট্রি / ভর্তি বাতিল"></div>
            <div><label>নিশ্চিত করতে "DELETE" লিখুন *</label><input id="delConfirm" required placeholder="DELETE"></div>
            <div><button type="submit" class="btn btn-danger" style="width:100%">আর্কাইভে পাঠান (${this.pickedIds.length})</button></div>
          </form>
        </div>
        ${this.pickTable(list)}`;
    } else if (this.delTab === 'trash') {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>পুনরুদ্ধার ভল্ট (Recovery Trash)</h3><small style="color:var(--ec-muted)">মুছে ফেলা শিক্ষার্থীদের পুনরায় সক্রিয় তালিকায় ফেরত আনুন।</small></div>
            <button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreBulk()">নির্বাচিতদের ফিরিয়ে আনুন (${this.trashIds.length})</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAllTrash(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Roll</th><th>Reason</th><th>Deleted By</th><th>Action</th></tr></thead><tbody>
            ${delList.map(s => `<tr>
              <td><input type="checkbox" style="width:auto" ${this.trashIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOneTrash('${s.id}',this.checked)"></td>
              <td><b>${esc(s.student_uid)}</b></td>
              <td>${esc(s.name)}</td>
              <td>${esc(s.class_name)} (${esc(s.section)}) #${s.roll}</td>
              <td><span class="badge badge-warn">${esc(s.delete_reason || 'Archived')}</span></td>
              <td>${esc(s.deleted_by || '-')}<br><small style="color:var(--ec-muted)">${esc((s.deleted_at||'').slice(0,10))}</small></td>
              <td><button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreOne('${s.id}')">ফিরিয়ে আনুন</button></td>
            </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:18px">ভল্ট খালি।</td></tr>'}
          </tbody></table></div>
        </div>`;
    } else {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>স্বয়ংক্রিয় ব্যাকআপ তালিকা</h3><small style="color:var(--ec-muted)">সর্বশেষ ২০টি স্ন্যাপশট সংরক্ষিত থাকে।</small></div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.takeBackupNow()">+ এখনই ব্যাকআপ নিন</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Date</th><th>Trigger</th><th>Records</th><th>Created By</th><th>Download</th></tr></thead><tbody>
            ${backups.map(b => `<tr>
              <td><b>${esc(b.backup_date)}</b></td>
              <td><span class="badge badge-ok">${esc(b.trigger_type)}</span></td>
              <td>${b.student_count} students</td>
              <td>${esc(b.created_by || 'System')}</td>
              <td><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadAutoBackup('${b.id}','${esc(b.backup_date)}')">Download JSON</button></td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted);padding:18px">কোনো ব্যাকআপ নেই।</td></tr>'}
          </tbody></table></div>
        </div>`;
    }

    return `
      ${this.banner('নিরাপদ ডিলিট ও ব্যাকআপ ভল্ট', `ভল্টে ${delList.length} জন • ব্যাকআপ ${backups.length}টি`, '', 'var(--ec-danger)')}
      <div class="ec-card" style="padding:10px 14px">
        <div class="tabs-bar" style="margin-bottom:0;border-bottom:none;padding-bottom:0">
          ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.delTab===k?'btn-primary':'btn-outline'}" onclick="EduCoreStudentSuite.delTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
        </div>
      </div>
      ${inner}`;
  },

  pickTable(list) {
    const { esc } = window.EC;
    return `<div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAll(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Roll</th><th>Session</th><th>Mobile</th></tr></thead><tbody>
      ${list.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.pickedIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOne('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${s.roll}</td><td>${esc(s.session_year||'2026')}</td><td>${esc(s.guardian_phone)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:16px">কোনো শিক্ষার্থী নেই।</td></tr>'}
    </tbody></table></div>`;
  },

  renderReportShell(tab) {
    const { esc } = window.EC, r = this.rep, stds = r.students, t = r.tenant;
    const titles = {
      ss_rep_details:'Student Details Report', ss_rep_short:'Student Short List', ss_rep_photo:'Student List with Photo',
      ss_rep_esif:'e-SIF List (Education Board)', ss_rep_profile:'Student Profile Print', ss_rep_idcard:'Student ID Card Generator',
      ss_rep_religion:'Religion Wise Student Summary', ss_rep_adm:'Admission Summary', ss_rep_clstotal:'Class Section Student Total',
      ss_rep_category:'Category Wise Student Report', ss_rep_age:'Age Wise Student Report', ss_rep_income:'Monthly Income Wise Report',
      ss_rep_prottoyon:'প্রত্যয়নপত্র (Prottoyon Potro)', ss_rep_tc:'Transfer Certificate (TC)', ss_rep_testimonial:'Testimonial (প্রশংসাপত্র)', ss_rep_tclist:'Transfer Certificate List'
    };
    const hdr = `<div style="text-align:center;border-bottom:2px solid var(--ec-navy);padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin || 'N/A')} | ${esc(t.address||'')} | ${titles[tab]} | Class: ${esc(this.f.className)} | Session: ${esc(this.f.session)}</small></div>`;

    let body = '';
    if (tab === 'ss_rep_details') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Father / Mother</th><th>Class/Sec</th><th>DOB / Blood</th><th>Mobile</th><th>Address</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b><br><small>${esc(s.name_bn)}</small></td><td>${esc(s.father_name)}<br><small>${esc(s.mother_name)}</small></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.dob)} / ${esc(s.blood_group)}</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.present_address)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_short') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Session</th><th>Mobile</th><th>Blood</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.session_year||'2026')}</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.blood_group)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_photo') body = hdr + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${stds.slice(0, 120).map(s=>`<div style="border:1px solid var(--ec-border);padding:10px;text-align:center;border-radius:4px"><img src="${this.photoSrcOf(s)}" loading="lazy" style="width:70px;height:80px;object-fit:cover;border-radius:3px"><div style="margin-top:6px"><b>${esc(s.name)}</b></div><small>Roll: ${s.roll} | ${esc(s.class_name)}</small></div>`).join('')}</div>`;
    else if (tab === 'ss_rep_esif') body = hdr + `<div style="margin-bottom:8px" class="no-print"><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.exportEsifCsv()">Export e-SIF CSV</button></div><table><thead><tr><th>SL</th><th>Reg No</th><th>Student Name</th><th>Father</th><th>Mother</th><th>DOB</th><th>Gender</th><th>Religion</th><th>Group</th></tr></thead><tbody>${stds.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.reg_no||s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.father_name)}</td><td>${esc(s.mother_name)}</td><td>${esc(s.dob)}</td><td>${esc(s.gender)}</td><td>${esc(s.religion)}</td><td>${esc(s.group_name)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_profile') body = hdr + stds.slice(0, 40).map(s=>`<div style="border:1px solid var(--ec-navy);padding:14px;margin-bottom:12px;page-break-inside:avoid;display:flex;justify-content:space-between;gap:12px"><div><h3>${esc(s.name)} ${s.name_bn?`(${esc(s.name_bn)})`:''}</h3><p><b>ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll} | <b>Session:</b> ${esc(s.session_year||'2026')}</p><p><b>Father:</b> ${esc(s.father_name)} | <b>Mother:</b> ${esc(s.mother_name)}</p><p><b>DOB:</b> ${esc(s.dob)} | <b>Religion:</b> ${esc(s.religion)} | <b>Mobile:</b> ${esc(s.guardian_phone)}</p><p><b>Address:</b> ${esc(s.present_address)}</p></div><img src="${this.photoSrcOf(s)}" loading="lazy" style="width:85px;height:100px;object-fit:cover;border:1px solid var(--ec-border)"></div>`).join('');
    else if (tab === 'ss_rep_idcard') body = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px">${stds.slice(0, 40).map(s=>{const qr=`https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(t.name+'|'+s.student_uid)}`;return `<div style="border:2px solid var(--ec-navy);border-radius:4px;padding:12px;text-align:center;page-break-inside:avoid"><div style="background:var(--ec-navy);color:#fff;padding:6px;border-radius:2px;font-size:12px"><b>${esc(t.name)}</b></div><img src="${this.photoSrcOf(s)}" loading="lazy" style="width:65px;height:75px;object-fit:cover;margin:8px auto;border:1px solid var(--ec-border);display:block"><b>${esc(s.name)}</b><div style="font-size:12px">ID: ${esc(s.student_uid)} | Roll: ${s.roll}</div><div style="font-size:12px">${esc(s.class_name)} (${esc(s.section)}) • Blood: ${esc(s.blood_group)}</div><img src="${qr}" loading="lazy" style="width:58px;margin-top:6px"></div>`;}).join('')}</div>`;
    else if (tab === 'ss_rep_religion') body = hdr + `<table><thead><tr><th>Religion</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.religionSummary.map(x=>`<tr><td><b>${esc(x.religion)}</b></td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_adm') body = hdr + `<table><thead><tr><th>Admission Date</th><th>ID</th><th>Student Name</th><th>Class</th><th>Session</th><th>Previous School</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${esc(s.admission_date||s.created_at?.slice(0,10))}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)}</td><td>${esc(s.session_year||'2026')}</td><td>${esc(s.previous_institution)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_clstotal') body = hdr + `<table><thead><tr><th>Class</th><th>Section</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.classSectionTotal.map(x=>`<tr><td><b>${esc(x.cls)}</b></td><td>${esc(x.sec)}</td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_category') body = hdr + `<table><thead><tr><th>Category / Quota</th><th>Total Students</th></tr></thead><tbody>${r.categorySummary.map(x=>`<tr><td><b>${esc(x.category)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_age') body = hdr + `<table><thead><tr><th>Age Bracket</th><th>Total Students</th></tr></thead><tbody>${r.ageSummary.map(x=>`<tr><td><b>${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_income') body = hdr + `<table><thead><tr><th>Guardian Monthly Income (BDT)</th><th>Student Count</th></tr></thead><tbody>${r.incomeSummary.map(x=>`<tr><td><b>৳ ${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_tclist') body = hdr + `<table><thead><tr><th>Cert Code</th><th>Student</th><th>Class</th><th>Roll</th><th>Issue Date</th><th>Verify</th></tr></thead><tbody>${r.tcList.map(x=>`<tr><td><b>${esc(x.cert_code)}</b></td><td>${esc(x.student_name)}</td><td>${esc(x.class_name)}</td><td>${x.roll}</td><td>${esc(x.issue_date)}</td><td><a target="_blank" href="/verify/${esc(x.cert_code)}">Verify</a></td></tr>`).join('') || '<tr><td colspan="6">No TCs issued yet.</td></tr>'}</tbody></table>`;
    else {
      const docType = tab === 'ss_rep_tc' ? 'Transfer Certificate' : tab === 'ss_rep_testimonial' ? 'Testimonial' : 'Prottoyon Potro';
      const boards = ['Dhaka', 'Sylhet', 'Cumilla', 'Rajshahi', 'Chattogram', 'Jashore', 'Dinajpur', 'Barishal', 'Mymensingh', 'Madrasah', 'Technical'];
      return `
        ${this.banner(titles[tab], 'QR-যাচাইযোগ্য অফিসিয়াল সনদ তৈরি ও প্রিন্ট করুন')}
        ${this.filterBar('EduCoreStudentSuite.reloadReports()')}
        <div class="ec-card">
          <form onsubmit="EduCoreStudentSuite.issueAndPrintDoc(event,'${docType}')">
            <div class="ec-grid">
              <div><label>শিক্ষার্থী নির্বাচন করুন *</label><select name="studentId" required>${stds.map(s=>`<option value="${s.id}">#${s.roll} ${esc(s.name)} (${esc(s.class_name)} - ${esc(s.session_year||'2026')})</option>`).join('')}</select></div>
              ${tab === 'ss_rep_testimonial' ? `
                <div><label>পরীক্ষার নাম</label><select name="examName"><option>SSC Examination</option><option>HSC Examination</option><option>Dakhil Examination</option><option>Alim Examination</option><option>Annual Examination</option></select></div>
                <div><label>শিক্ষা বোর্ড</label><select name="boardName">${boards.map(b=>`<option>${b}</option>`).join('')}</select></div>
                <div><label>পাশের সাল</label><input name="passingYear" value="${new Date().getFullYear()}"></div>
                <div><label>বোর্ড রোল</label><input name="boardRoll" placeholder="e.g. 323839"></div>
                <div><label>রেজিস্ট্রেশন নম্বর</label><input name="boardReg" placeholder="e.g. 2116599434"></div>
                <div><label>GPA</label><input name="gpa" placeholder="e.g. 5.00"></div>
                <div><label>চরিত্র ও আচরণ</label><select name="conduct"><option>Excellent</option><option selected>Good</option><option>Satisfactory</option></select></div>
              ` : `
                <div><label>কারণ / মন্তব্য</label><input name="reason" value="অত্র প্রতিষ্ঠানের নিয়মিত শিক্ষার্থী।"></div>
                ${tab === 'ss_rep_tc' ? `<div><label>বকেয়া পরিশোধ</label><select name="duesCleared"><option>Yes</option><option>No</option></select></div>` : ''}
              `}
            </div>
            <button class="btn btn-primary" type="submit" style="margin-top:6px">তৈরি ও প্রিন্ট করুন</button>
          </form>
        </div>`;
    }

    return `
      ${this.banner(titles[tab], `মোট শিক্ষার্থী: ${stds.length} জন`)}
      ${this.filterBar('EduCoreStudentSuite.reloadReports()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px" class="no-print"><button class="btn btn-primary btn-sm" onclick="window.print()">প্রিন্ট / PDF সেভ</button></div>
        <div id="printZone">${body}</div>
      </div>`;
  },

  async handleExcelFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    this.importBusy = true;
    this.importIsErr = false;
    this.importSummary = '';
    window.EC.renderApp();

    try {
      const lower = file.name.toLowerCase();
      let rows = [];

      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const XLSX = await this.ensureXLSX();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
        rows = jsonRows.map(r => this.mapExcelRow(r)).filter(r => r.name || r.nameBn);
      } else {
        const txt = await file.text();
        const parsed = this.parseCsvText(txt);
        rows = parsed.map(r => this.mapExcelRow(r)).filter(r => r.name || r.nameBn);
      }

      if (!rows.length) throw new Error('ফাইল থেকে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।');
      this.assignPreviewAutoIds(rows);
      this.csvPreview = rows;
      const newCnt = rows.filter(x => !x.__isExisting).length;
      const updCnt = rows.filter(x => x.__isExisting).length;
      this.importSummary = `${rows.length} জন শিক্ষার্থী পাওয়া গেছে (${newCnt} জন নতুন, ${updCnt} জন বিদ্যমান)।`;
    } catch (err) {
      this.importIsErr = true;
      this.toast(err.message, 'err');
      this.importSummary = err.message;
    } finally {
      this.importBusy = false;
      window.EC.renderApp();
    }
  },

  openEdit(id) {
    this.editId = id;
    this.editPhoto = '';
    this.removeEditPhoto = false;
    this.profMode = 'edit';
    window.EC.renderApp();
  },
  printSingleProfile(id) {
    const s = this.data.students.find(x => x.id === id), t = this.data.tenant, { esc } = window.EC;
    if (!s) return;
    window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:720px;margin:auto;padding:24px">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--ec-navy);padding-bottom:10px;margin-bottom:14px">
        <div><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin || 'N/A')} | ${esc(t.address||'')}</small></div>
        <img src="${this.photoSrcOf(s)}" style="width:76px;height:88px;object-fit:cover;border:1px solid var(--ec-border);border-radius:3px">
      </div>
      <h3 style="margin-bottom:10px">${esc(s.name)} ${s.name_bn ? `(${esc(s.name_bn)})` : ''}</h3>
      <p><b>Student ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll} | <b>Session:</b> ${esc(s.session_year)}</p>
      <p><b>DOB:</b> ${esc(s.dob||'-')} | <b>Gender:</b> ${esc(s.gender)} | <b>Blood:</b> ${esc(s.blood_group)} | <b>Religion:</b> ${esc(s.religion)}</p>
      <p><b>Father:</b> ${esc(s.father_name)} ${s.father_name_bn?`(${esc(s.father_name_bn)})`:''} | <b>Mother:</b> ${esc(s.mother_name)} ${s.mother_name_bn?`(${esc(s.mother_name_bn)})`:''}</p>
      <p><b>Guardian Mobile:</b> ${esc(s.guardian_phone)} | <b>Address:</b> ${esc(s.present_address)}</p>
    </div>`;
    window.EC.renderApp();
  },
  sendToSafeDelete(id) {
    this.pickedIds = [id];
    this.delTab = 'delete';
    window.EC.S.tab = 'ss_delete';
    window.EC.renderApp();
  },
  async genEditUid(ses) {
    try {
      const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses));
      const inp = document.getElementById('ssEditUid');
      if (inp) inp.value = r.nextId;
    } catch (e) { this.toast(e.message, 'err'); }
  },
  compressPhoto(file) {
    return new Promise((resolve) => {
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(200 / img.width, 230 / img.height, 1);
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.76));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  },
  async pickAddPhoto(e) { const f = e.target.files[0]; if (!f) return; this.addPhoto = await this.compressPhoto(f); window.EC.renderApp(); },
  async pickEditPhoto(e) { const f = e.target.files[0]; if (!f) return; this.editPhoto = await this.compressPhoto(f); this.removeEditPhoto = false; window.EC.renderApp(); },
  async uploadRowPhoto(e, id) { const f = e.target.files[0]; if (!f) return; const photoUrl = await this.compressPhoto(f); await window.EC.api('/api/student-suite/photo/' + id, { method: 'PATCH', body: JSON.stringify({ photoUrl }) }); this.toast('ছবি আপডেট হয়েছে'); await this.loadList(); window.EC.renderApp(); },
  async reloadList() { await this.loadList(); window.EC.renderApp(); },
  async reloadReports() { await this.loadReports(); window.EC.renderApp(); },

  async onSessionChange(val) {
    this.selectedSession = val;
    this.updateAddRollHint();
    await this.refreshNextId();
  },
  async refreshNextId() {
    try {
      const ses = this.selectedSession || document.getElementById('ssAddSession')?.value || String(new Date().getFullYear());
      const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses));
      this.draftUid = r.nextId;
      const inp = document.getElementById('ssAddUid');
      if (inp) inp.value = r.nextId;
    } catch (e) { this.toast(e.message, 'err'); }
  },
  async createNewYear(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const r = await window.EC.api('/api/student-suite/sessions', {
        method: 'POST',
        body: JSON.stringify({
          sessionName: fd.get('sessionName'),
          wing: fd.get('wing') || 'all',
          makeCurrent: fd.has('makeCurrent')
        })
      });
      this.selectedSession = r.sessionName;
      this.draftUid = r.nextId;
      this.showYearBox = false;
      this.toast(`নতুন সেশন ${r.sessionName} যুক্ত হয়েছে`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveNewStudent(e) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.target));
    const cleanPhone = this.normalizePhone(raw.guardianPhone) || raw.guardianPhone.trim();
    if (cleanPhone.length < 10) return this.toast('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন', 'err');
    const body = { ...raw, guardianPhone: cleanPhone, photoUrl: this.addPhoto };
    try {
      const r = await window.EC.api('/api/student-suite/add', { method: 'POST', body: JSON.stringify(body) });
      this.addPhoto = '';
      this.draftUid = '';
      this.toast(`ভর্তি সম্পন্ন! Student ID: ${r.uid}`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveBasicBulk() {
    const dirtyIds = Object.keys(this.basicDirty);
    const rowsToSave = dirtyIds.length
      ? this.data.students.filter(s => this.basicDirty[s.id])
      : this.data.students;
    if (!rowsToSave.length) return this.toast('কোনো তথ্য পরিবর্তন করা হয়নি');
    try {
      await window.EC.api('/api/student-suite/bulk-basic-update', { method: 'POST', body: JSON.stringify({ rows: rowsToSave }) });
      this.basicDirty = {};
      this.toast(`${rowsToSave.length} জন শিক্ষার্থীর তথ্য সংরক্ষিত হয়েছে`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveProfile(e, id) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.editPhoto, removePhoto: this.removeEditPhoto };
    try {
      await window.EC.api('/api/student-suite/profile/' + id, { method: 'PATCH', body: JSON.stringify(body) });
      this.editPhoto = '';
      this.removeEditPhoto = false;
      this.profMode = 'list';
      this.toast('প্রোফাইল আপডেট হয়েছে');
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  downloadCsvTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFFSID,Name,Name_BN,Class,Section,Shift,Group,Roll,Session,Gender,Religion,Category,Mobile,Father,Mother,DOB,Blood,Birth_Reg,Address\n2027001,Md. Karim,মোঃ করিম,SIX,B,Day,GENERAL,1,2027,Male,Islam,General,01711000000,Abdul Awal,Salma Begum,2014-05-10,B+,20141234567890123,"Mirpur, Dhaka"'], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'student-import-template.csv'; a.click();
  },
  async uploadParsedCsv(source = 'excel') {
    try {
      const r = await window.EC.api('/api/student-suite/upload-excel', {
        method: 'POST',
        body: JSON.stringify({ rows: this.csvPreview, source, updateExisting: this.importUpdateExisting })
      });
      this.csvPreview = [];
      this.importIsErr = false;
      this.importSummary = `সম্পন্ন: নতুন ${r.imported} জন, আপডেট ${r.updated || 0} জন।`;
      this.toast(`ইম্পোর্ট সম্পন্ন (নতুন ${r.imported}, আপডেট ${r.updated || 0})`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  toggleAll(ck) { this.pickedIds = ck ? this.data.students.map(s => s.id) : []; window.EC.renderApp(); },
  toggleOne(id, ck) { if (ck && !this.pickedIds.includes(id)) this.pickedIds.push(id); if (!ck) this.pickedIds = this.pickedIds.filter(x => x !== id); window.EC.renderApp(); },
  toggleAllTrash(ck) { this.trashIds = ck ? (this.data.deletedStudents || []).map(s => s.id) : []; window.EC.renderApp(); },
  toggleOneTrash(id, ck) { if (ck && !this.trashIds.includes(id)) this.trashIds.push(id); if (!ck) this.trashIds = this.trashIds.filter(x => x !== id); window.EC.renderApp(); },

  async runMigrate() {
    if (!this.pickedIds.length) return this.toast('কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন', 'err');
    try {
      await window.EC.api('/api/student-suite/migrate', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds, toClass: document.getElementById('migCls').value, toSection: document.getElementById('migSec').value, toSession: document.getElementById('migSes').value }) });
      this.pickedIds = [];
      this.toast('মাইগ্রেশন সম্পন্ন হয়েছে');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async runBulkDelete(e) {
    e.preventDefault();
    const reason = document.getElementById('delReason').value.trim();
    const confirmText = document.getElementById('delConfirm').value.trim();
    try {
      const r = await window.EC.api('/api/student-suite/delete-bulk', {
        method: 'POST',
        body: JSON.stringify({ studentIds: this.pickedIds, reason, confirmText })
      });
      this.pickedIds = [];
      this.toast(`${r.deleted} জন শিক্ষার্থী ভল্টে সরানো হয়েছে`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreOne(id) {
    try {
      await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: [id] }) });
      this.toast('শিক্ষার্থী ফিরিয়ে আনা হয়েছে');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreBulk() {
    if (!this.trashIds.length) return this.toast('পুনরুদ্ধারের জন্য শিক্ষার্থী নির্বাচন করুন', 'err');
    try {
      const r = await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: this.trashIds }) });
      this.trashIds = [];
      this.toast(`${r.restored} জন শিক্ষার্থী ফিরিয়ে আনা হয়েছে`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async takeBackupNow() {
    try {
      await window.EC.api('/api/student-suite/backup-now', { method: 'POST' });
      this.toast('ব্যাকআপ সংরক্ষিত হয়েছে');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async downloadAutoBackup(id, dt) {
    try {
      const data = await window.EC.api('/api/student-suite/backup-download/' + id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `educore-students-backup-${dt}.json`;
      a.click();
      this.toast('ব্যাকআপ ডাউনলোড হয়েছে');
    } catch (err) { this.toast(err.message, 'err'); }
  },

  exportEsifCsv() {
    const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const l = ['SL,RegNo,Name,Father,Mother,DOB,Gender,Religion,Group', ...this.rep.students.map((s, i) => [i + 1, s.reg_no || s.student_uid, s.name, s.father_name, s.mother_name, s.dob, s.gender, s.religion, s.group_name].map(csvCell).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + l.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'esif-board-export.csv'; a.click();
  },

  async issueAndPrintDoc(e, docType) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const st = this.rep.students.find(x => x.id === f.studentId), t = this.rep.tenant;
    if (!st) return this.toast('শিক্ষার্থী পাওয়া যায়নি', 'err');
    const { esc, S } = window.EC;
    const isFemale = String(st.gender || '').toLowerCase() === 'female';
    const relWord = isFemale ? 'daughter' : 'son';
    const pronSubj = isFemale ? 'She' : 'He';
    const pronPoss = isFemale ? 'her' : 'his';
    const pronObj = isFemale ? 'her' : 'him';

    try {
      const res = await window.EC.api('/api/student-suite/issue-doc', { method: 'POST', body: JSON.stringify({ ...f, docType }) });
      const qr = `https://api.qrserver.com/v1/create-qr-code/?size=85x85&data=${encodeURIComponent(location.origin + '/verify/' + res.certCode)}`;
      const logo = S.data?.branding?.logoData || (S.data?.tenant?.subdomain ? '/api/branding/logo/' + encodeURIComponent(S.data.tenant.subdomain) : '/logo.svg');
      const sigObj = (S.data?.branding?.signatures || []).find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || (S.data?.branding?.signatures || [])[0];
      const issueDate = new Date().toISOString().slice(0, 10);

      if (docType === 'Testimonial') {
        S.printHtml = `
          <style>@page{size:A4 landscape;margin:10mm}</style>
          <div id="printZone" style="max-width:960px;margin:auto;background:#FFF;border:6px double #1E1921;padding:10px;color:#0F172A">
            <div style="border:1.5px solid #8C6D32;padding:28px 36px;background:#FFF">
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #68246D;padding-bottom:14px;margin-bottom:16px;gap:16px">
                <img src="${esc(logo)}" onerror="this.src='/logo.svg'" style="width:68px;height:68px;object-fit:contain">
                <div style="text-align:center;flex:1">
                  <h1 style="margin:0;font-family:'Newsreader','Noto Serif Bengali',serif;font-size:26px;color:#240A27">${esc(t.name)}</h1>
                  <div style="font-size:13px;color:#334155;margin-top:3px">${esc(t.address || 'Bangladesh')} &nbsp;|&nbsp; EIIN: <b>${esc(t.eiin || 'N/A')}</b> ${t.phone ? `&nbsp;|&nbsp; Phone: ${esc(t.phone)}` : ''}</div>
                  <div style="display:inline-block;margin-top:10px;background:#68246D;color:#FFF;padding:4px 24px;font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase">TESTIMONIAL</div>
                </div>
                <img src="${qr}" style="width:70px;height:70px;border:1px solid #CBD5E1;padding:2px;background:#FFF">
              </div>

              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:18px;color:#334155">
                <span>Ref No: <b style="color:#0F172A">${esc(res.certCode)}</b></span>
                <span>Student ID: <b style="color:#0F172A">${esc(st.student_uid)}</b></span>
                <span>Date of Issue: <b style="color:#0F172A">${esc(issueDate)}</b></span>
              </div>

              <p style="font-family:'Newsreader',Georgia,serif;font-size:16.5px;line-height:2.05;text-align:justify;color:#0F172A;margin:10px 0 26px">
                This is to certify that <b>${esc(st.name)}</b>, ${relWord} of <b>${esc(st.father_name || 'N/A')}</b> and <b>${esc(st.mother_name || 'N/A')}</b>, residing at <b>${esc(st.present_address || t.address || 'Bangladesh')}</b>, was a bonafide student of this institution in Class <b>${esc(st.class_name)}</b> (${esc(st.group_name || 'General')} Group), Class Roll No. <b>${st.roll}</b>.
                ${pronSubj} duly appeared at the <b>${esc(f.examName || 'SSC Examination')}</b> of <b>${esc(f.passingYear || new Date().getFullYear())}</b> under the Board of Intermediate &amp; Secondary Education, <b>${esc(f.boardName || 'Dhaka')}</b>, bearing Roll No. <b>${esc(f.boardRoll || st.roll)}</b>, Registration No. <b>${esc(f.boardReg || st.reg_no || st.student_uid)}</b>, and secured GPA <b>${esc(f.gpa || 'Passed')}</b>.
                <br><br>
                According to our office records, ${pronPoss} date of birth is <b>${esc(st.dob || 'N/A')}</b>. During ${pronPoss} stay in this institution, ${pronPoss} conduct and moral character were found to be <b>${esc(f.conduct || 'Good')}</b>. I wish ${pronObj} every success in life.
              </p>

              <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:34px;padding-top:10px">
                <div style="text-align:center;min-width:150px">
                  <div style="border-top:1.5px solid #334155;padding-top:4px;font-size:12.5px;font-weight:700">Prepared By / Office</div>
                </div>
                <div style="text-align:center;font-size:11px;color:#64748B">
                  Verify online: ${esc(location.origin)}/verify/${esc(res.certCode)}
                </div>
                <div style="text-align:center;min-width:190px">
                  ${sigObj?.sig_data ? `<img src="${esc(sigObj.sig_data)}" style="max-height:42px;display:block;margin:0 auto 4px">` : '<div style="height:38px"></div>'}
                  <div style="border-top:1.5px solid #0F172A;padding-top:4px;font-size:13px;font-weight:700;color:#240A27">Principal / Headmaster</div>
                  <div style="font-size:11.5px;color:#475569">${esc(t.name)}</div>
                </div>
              </div>
            </div>
          </div>`;
      } else {
        const isBn = docType === 'Prottoyon Potro';
        S.printHtml = `
          <style>@page{size:A4 portrait;margin:14mm}</style>
          <div id="printZone" style="max-width:740px;margin:auto;background:#FFF;border:5px double #240A27;padding:8px;color:#0F172A">
            <div style="border:1px solid #8C6D32;padding:28px 30px">
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #68246D;padding-bottom:12px;margin-bottom:16px;gap:12px">
                <img src="${esc(logo)}" onerror="this.src='/logo.svg'" style="width:60px;height:60px;object-fit:contain">
                <div style="text-align:center;flex:1">
                  <h2 style="margin:0;font-family:'Noto Serif Bengali','Newsreader',serif;font-size:22px;color:#240A27">${esc(t.name)}</h2>
                  <small style="font-size:12.5px;color:#334155">EIIN: <b>${esc(t.eiin || 'N/A')}</b> | ${esc(t.address || '')}</small>
                  <div style="margin-top:8px"><span style="background:#68246D;color:#FFF;padding:3px 18px;font-size:14px;font-weight:700">${isBn ? 'প্রত্যয়নপত্র' : docType.toUpperCase()}</span></div>
                </div>
                <img src="${qr}" style="width:66px;height:66px;border:1px solid #CBD5E1;padding:2px">
              </div>

              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:20px;color:#334155">
                <span>স্মারক / Ref: <b>${esc(res.certCode)}</b></span>
                <span>তারিখ / Date: <b>${esc(issueDate)}</b></span>
              </div>

              <p style="font-size:16px;line-height:2.15;text-align:justify;color:#0F172A;margin-bottom:36px">${isBn
                ? `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <b>${esc(st.name_bn||st.name)}</b> (আইডি: <b>${esc(st.student_uid)}</b>), পিতা: <b>${esc(st.father_name_bn||st.father_name||'—')}</b>, মাতা: <b>${esc(st.mother_name_bn||st.mother_name||'—')}</b>, শ্রেণি: <b>${esc(st.class_name)}</b>, শাখা: <b>${esc(st.section)}</b>, রোল নম্বর: <b>${st.roll}</b>, শিক্ষাবর্ষ: <b>${esc(st.session_year||'2026')}</b> — ${esc(f.reason||'অত্র প্রতিষ্ঠানের একজন নিয়মিত শিক্ষার্থী।')} ${st.dob ? `অফিস নথি অনুযায়ী তার জন্ম তারিখ <b>${esc(st.dob)}</b>।` : ''}<br><br>আমি তার উজ্জ্বল ভবিষ্যৎ ও সর্বাঙ্গীণ মঙ্গল কামনা করি।`
                : `This is to certify that <b>${esc(st.name)}</b> (Student ID: <b>${esc(st.student_uid)}</b>), ${relWord} of <b>${esc(st.father_name||'N/A')}</b> and <b>${esc(st.mother_name||'N/A')}</b>, was a student of Class <b>${esc(st.class_name)}</b> (Section: <b>${esc(st.section)}</b>, Roll: <b>${st.roll}</b>) during session <b>${esc(st.session_year||'2026')}</b>. ${f.duesCleared ? `All institutional dues cleared: <b>${esc(f.duesCleared)}</b>. ` : ''}${esc(f.reason||'')}`
              }</p>

              <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:42px">
                <div style="text-align:center;min-width:140px"><div style="border-top:1.5px solid #334155;padding-top:4px;font-size:12px;font-weight:700">Office / Class Teacher</div></div>
                <div style="text-align:center;min-width:180px">
                  ${sigObj?.sig_data ? `<img src="${esc(sigObj.sig_data)}" style="max-height:40px;display:block;margin:0 auto 4px">` : '<div style="height:36px"></div>'}
                  <div style="border-top:1.5px solid #0F172A;padding-top:4px;font-size:13px;font-weight:700;color:#240A27">অধ্যক্ষ / প্রধান শিক্ষক</div>
                  <div style="font-size:11.5px;color:#475569">${esc(t.name)}</div>
                </div>
              </div>
            </div>
          </div>`;
      }
      await this.loadReports();
      window.EC.renderApp();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
