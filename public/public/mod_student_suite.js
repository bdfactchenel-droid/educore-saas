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
  delTab: 'delete',
  trashIds: [],
  showYearBox: false,
  draftUid: '',
  selectedSession: '',
  csvPreview: [],
  pickedIds: [],
  f: { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' },

  toast(msg, type = 'ok') {
    if (window.EC && window.EC.toast) window.EC.toast(msg, type);
    else alert(msg);
  },

  getLogo() {
    const s = window.EC?.S;
    if (s?.data?.branding?.logoData) return s.data.branding.logoData;
    const sub = this.rep?.tenant?.subdomain || this.data?.tenant?.subdomain || s?.data?.tenant?.subdomain;
    return sub ? '/api/branding/logo/' + encodeURIComponent(sub) : '/logo.svg';
  },

  getSig() {
    const sigs = window.EC?.S?.data?.branding?.signatures || [];
    return sigs.find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || sigs[0] || null;
  },

  enDateToBn(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-');
    const bnD = s => String(s).replace(/\d/g, x => '০১২৩৪৫৬৭৮৯'[x]);
    const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
    return `${bnD(Number(d))} ${months[Number(m) - 1] || ''} ${bnD(y)}`;
  },

  async loadList() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&group=${encodeURIComponent(f.groupName)}&shift=${encodeURIComponent(f.shift)}&session=${encodeURIComponent(f.session)}&status=${encodeURIComponent(f.status)}`;
    this.data = await window.EC.api('/api/student-suite/list?' + qs);
    if (!this.selectedSession) this.selectedSession = this.data.activeSession || String(new Date().getFullYear());
    if (!this.draftUid) this.draftUid = this.data.nextSuggestedId || '';
  },

  async loadReports() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&session=${encodeURIComponent(f.session)}`;
    this.rep = await window.EC.api('/api/student-suite/reports?' + qs);
  },

  optList(arr, fallback) {
    return Array.from(new Set([...(arr || []), ...fallback].filter(Boolean)));
  },

  render(tab) {
    if (this.err) {
      return `<div class="ec-card" style="color:#9F1239"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.err='';EduCoreStudentSuite.data=null;window.EC.renderApp()">Retry</button></div>`;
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

  banner(title, sub, rightHtml = '') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:linear-gradient(120deg,#F9F6FB 0%,#F3EDF6 100%);border:1px solid #E5DFEA;border-top:3px solid #68246D;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:15px 20px">
      <div>
        <h3 style="margin:0;font-size:18px;color:#240A27;font-weight:700">${esc(title)}</h3>
        <small style="color:#5C5561">${esc(sub)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${rightHtml}</div>
    </div>`;
  },

  secHead(num, title, sub = '') {
    return `<div style="margin:20px 0 12px;padding-bottom:7px;border-bottom:2px solid #EFEAF2;display:flex;align-items:center;gap:9px">
      <span style="width:24px;height:24px;border-radius:0 0 8px 0;background:#68246D;color:#FFF;display:inline-grid;place-items:center;font-size:11.5px;font-weight:700">${num}</span>
      <div><b style="color:#240A27;font-size:14px">${title}</b> ${sub ? `<small style="color:#5C5561;margin-left:6px">${sub}</small>` : ''}</div>
    </div>`;
  },

  filterBar(onFind, showAllClass = true) {
    const f = this.f, d = this.data || this.rep || {}, { esc } = window.EC;
    const cls = [...(showAllClass ? ['All'] : []), ...this.optList(d.distinctClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'])];
    const secs = ['All', ...this.optList(d.masterSections, ['A', 'B', 'C'])];
    const grps = ['All', ...this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities'])];
    const shfs = ['All', ...this.optList(d.masterShifts, ['Day', 'Morning'])];
    const sesList = ['All', ...this.optList((d.sessions || []).map(x => x.session_name), ['2024', '2025', '2026', '2027', '2028', '2026-2027', '2027-2028'])];

    return `<div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;padding:14px 16px">
      <div><label>Class</label><select onchange="EduCoreStudentSuite.f.className=this.value">${cls.map(c => `<option value="${esc(c)}" ${f.className===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div><label>Group</label><select onchange="EduCoreStudentSuite.f.groupName=this.value">${grps.map(g => `<option value="${esc(g)}" ${f.groupName===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div><label>Section</label><select onchange="EduCoreStudentSuite.f.section=this.value">${secs.map(s => `<option value="${esc(s)}" ${f.section===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Shift</label><select onchange="EduCoreStudentSuite.f.shift=this.value">${shfs.map(sh => `<option value="${esc(sh)}" ${f.shift===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
      <div><label>Session</label><select onchange="EduCoreStudentSuite.f.session=this.value">${sesList.map(y => `<option value="${esc(y)}" ${f.session===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
      <button class="btn btn-primary btn-sm" onclick="${onFind}">Find</button>
      <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.resetFilters('${onFind}')">Reset</button>
    </div>`;
  },

  resetFilters(cb) {
    this.f = { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' };
    this.profSearch = '';
    if (cb.includes('reloadReports')) this.reloadReports();
    else this.reloadList();
  },

  renderAdd() {
    const { esc } = window.EC, d = this.data;
    const classes = this.optList(d.masterClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
    const sections = this.optList(d.masterSections, ['A', 'B', 'C']);
    const shifts = this.optList(d.masterShifts, ['Day', 'Morning']);
    const groups = this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities']);
    const categories = this.optList(d.masterCategories, ['General', 'Stipend', 'Freedom Fighter', 'Orphan', 'Tribal']);
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2024', '2025', '2026', '2027', '2028', '2026-2027', '2027-2028']);
    const activeSes = this.selectedSession || d.activeSession || '2027';

    return `
      ${this.banner('Add New Student (নতুন শিক্ষার্থী ভর্তি)', 'ইংরেজি ও বাংলা প্রোফাইল, অটো সালভিত্তিক Student ID (যেমন: 2027-0001) এবং স্মার্ট ছবি আপলোড', `<span class="badge badge-ok">${d.allCount} Active</span><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.showYearBox=!EduCoreStudentSuite.showYearBox;window.EC.renderApp()">${this.showYearBox ? '✕ Close' : '+ নতুন ইয়ার যোগ করুন'}</button>`)}
      <div class="ec-card">
        ${this.showYearBox ? `
          <form onsubmit="EduCoreStudentSuite.createNewYear(event)" style="background:#FAF7FB;border:1px solid #E5DFEA;border-radius:4px;padding:12px 14px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <div style="min-width:180px"><label>New Academic Year (নতুন সাল)</label><input name="sessionName" placeholder="e.g. 2027 or 2027-2028" required></div>
            <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent" checked> Set Active Year</label></div>
            <button type="submit" class="btn btn-primary btn-sm">Save New Year</button>
          </form>` : ''}

        <form id="ssAddForm" onsubmit="EduCoreStudentSuite.saveNewStudent(event)">
          ${this.secHead('1', 'শিক্ষার্থীর ভর্তি বিবরণ (Student Admission Details)')}
          <div class="ec-grid">
            <div><label>শিক্ষার্থীর নাম * English</label><input name="name" required placeholder="Full Name in English"></div>
            <div><label>শিক্ষার্থীর নাম বাংলা</label><input name="nameBn" placeholder="বাংলায় পূর্ণ নাম"></div>
            <div>
              <label>STUDENT ID (সাল প্রথমে) *</label>
              <div style="display:flex;gap:6px">
                <input id="ssAddUid" name="studentUid" value="${esc(this.draftUid || d.nextSuggestedId)}" required style="font-weight:700;color:#68246D">
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.refreshNextId()" title="নতুন অটো আইডি">↻ Auto</button>
              </div>
            </div>
            <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" placeholder="Registration number"></div>
            <div><label>মোবাইল * Mobile</label><input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX"></div>
            <div><label>ক্লাস * Class</label><select name="className">${classes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div><label>গ্রুপ * Group</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
            <div><label>শাখা Section</label><select name="section">${sections.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></div>
            <div><label>শিফট * Shift</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}">${esc(sh)}</option>`).join('')}</select></div>
            <div><label>রোল Roll *</label><input name="roll" type="number" min="1" required value="1"></div>
            <div><label>ক্যাটাগরি Category</label><select name="category">${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div>
              <label>একাডেমিক বছর / Session *</label>
              <select id="ssAddSession" name="sessionYear" onchange="EduCoreStudentSuite.onSessionChange(this.value)">
                ${sessions.map(y => `<option value="${esc(y)}" ${activeSes===y?'selected':''}>${esc(y)}</option>`).join('')}
              </select>
            </div>
            <div><label>জন্ম তারিখ English</label><input name="dob" type="date" onchange="document.getElementById('addDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>জন্ম তারিখ বাংলা (অটো)</label><input id="addDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>ভর্তির তারিখ Admission date</label><input name="admissionDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
            <div><label>লিঙ্গ Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>রক্তের গ্রুপ Blood group</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></div>
            <div><label>ধর্ম Religion</label><select name="religion"><option>Islam</option><option>Hindu</option><option>Christian</option><option>Buddhist</option><option>Other</option></select></div>
            <div><label>জাতীয়তা Nationality</label><input name="nationality" value="Bangladeshi"></div>
            <div><label>জন্ম নিবন্ধন / NID</label><input name="birthRegNo" placeholder="Birth registration or NID"></div>
          </div>

          <div style="margin:12px 0;padding:12px;border:1.5px dashed #C8B8D0;border-radius:4px;background:#FAF8FB;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
            <div style="position:relative">
              <img src="${this.addPhoto || '/logo.svg'}" style="width:92px;height:102px;object-fit:cover;border:1px solid #D1C9D5;border-radius:4px;background:#FFF">
              ${this.addPhoto ? `<button type="button" onclick="EduCoreStudentSuite.addPhoto='';window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#9F1239;color:#FFF;font-weight:700;cursor:pointer;font-size:12px">✕</button>` : ''}
            </div>
            <div>
              <label>ছবি Student photo (অটো কম্প্রেসড)</label>
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickAddPhoto(event)">
            </div>
          </div>

          ${this.secHead('2', 'পিতা-মাতার বিবরণ (Father & Mother Details)')}
          <div class="ec-grid">
            <div><label>পিতার নাম English</label><input name="fatherName" placeholder="Father's Name"></div>
            <div><label>পিতার নাম বাংলা</label><input name="fatherNameBn" placeholder="পিতার নাম"></div>
            <div><label>পিতার মোবাইল</label><input name="fatherPhone" type="tel" placeholder="01XXXXXXXXX"></div>
            <div><label>পিতার NID</label><input name="fatherNid" placeholder="NID number"></div>
            <div><label>পিতার জন্ম তারিখ English</label><input name="fatherDob" type="date" onchange="document.getElementById('addFDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>পিতার জন্ম তারিখ বাংলা</label><input id="addFDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>পিতার পেশা English</label><input name="fatherOccupation" placeholder="Occupation"></div>
            <div><label>পিতার পেশা বাংলা</label><input name="fatherOccupationBn" placeholder="পেশা"></div>
            <div><label>পিতার আয় Monthly income</label><input name="fatherIncome" type="number" value="15000"></div>
            <div><label>মাতার নাম English</label><input name="motherName" placeholder="Mother's Name"></div>
            <div><label>মাতার নাম বাংলা</label><input name="motherNameBn" placeholder="মাতার নাম"></div>
            <div><label>মাতার মোবাইল</label><input name="motherPhone" type="tel" placeholder="01XXXXXXXXX"></div>
            <div><label>মাতার NID</label><input name="motherNid" placeholder="NID number"></div>
            <div><label>মাতার জন্ম তারিখ English</label><input name="motherDob" type="date" onchange="document.getElementById('addMDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>মাতার জন্ম তারিখ বাংলা</label><input id="addMDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>মাতার পেশা English</label><input name="motherOccupation" placeholder="Occupation"></div>
            <div><label>মাতার পেশা বাংলা</label><input name="motherOccupationBn" placeholder="পেশা"></div>
            <div><label>মাতার আয় Monthly income</label><input name="motherIncome" type="number" value="0"></div>
          </div>

          ${this.secHead('3', 'বর্তমান ও স্থায়ী ঠিকানা (Address Details)')}
          <div class="ec-grid">
            <div><label>গ্রাম বাংলা</label><input name="villageBn" placeholder="গ্রাম"></div>
            <div><label>পোস্ট অফিস বাংলা</label><input name="postOfficeBn" placeholder="পোস্ট অফিস"></div>
            <div><label>উপজেলা Upazila</label><input name="upazila" placeholder="Upazila"></div>
            <div><label>জেলা District</label><input name="district" placeholder="District"></div>
            <div><label>বর্তমান ঠিকানা Present address</label><input id="ssAddPres" name="presentAddress" placeholder="Current address"></div>
            <div><label>স্থায়ী ঠিকানা Permanent address</label><input id="ssAddPerm" name="permanentAddress" placeholder="Permanent address"></div>
            <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution" placeholder="Previous school (if any)"></div>
          </div>

          <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-primary" type="submit" style="padding:10px 22px">Save Student Admission →</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ssAddPerm').value=document.getElementById('ssAddPres').value">Same as Present Address</button>
            <button type="reset" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.addPhoto='';setTimeout(()=>EduCoreStudentSuite.refreshNextId(),50)">Reset</button>
          </div>
        </form>
      </div>`;
  },

  renderBasicUpdate() {
    const { esc } = window.EC;
    const q = this.basicSearch.trim().toLowerCase();
    const list = this.data.students.filter(s => !q || String(s.name).toLowerCase().includes(q) || String(s.student_uid).toLowerCase().includes(q) || String(s.roll).includes(q));
    return `
      ${this.banner('Update Student Basic Info', 'দ্রুত আইডি, নাম, রোল, শাখা, শিফট, বিভাগ ও মোবাইল নম্বর আপডেট করুন', `<span class="badge badge-ok">${list.length} loaded</span>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <input style="max-width:260px" placeholder="Search Name / ID / Roll..." value="${esc(this.basicSearch)}" oninput="EduCoreStudentSuite.basicSearch=this.value;window.EC.renderApp()">
          <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.saveBasicBulk()">Save All Changes</button>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>Student ID</th><th>Name</th><th>Roll</th><th>Section</th><th>Shift</th><th>Group</th><th>Mobile</th><th>Status</th></tr></thead><tbody>
          ${this.data.students.map((s, i) => {
            if (q && !String(s.name).toLowerCase().includes(q) && !String(s.student_uid).toLowerCase().includes(q) && !String(s.roll).includes(q)) return '';
            return `<tr>
              <td><input style="width:105px;font-weight:700" value="${esc(s.student_uid)}" onchange="EduCoreStudentSuite.data.students[${i}].student_uid=this.value"></td>
              <td><input value="${esc(s.name)}" onchange="EduCoreStudentSuite.data.students[${i}].name=this.value"></td>
              <td><input type="number" style="width:65px" value="${s.roll}" onchange="EduCoreStudentSuite.data.students[${i}].roll=Number(this.value)"></td>
              <td><input style="width:58px" value="${esc(s.section)}" onchange="EduCoreStudentSuite.data.students[${i}].section=this.value"></td>
              <td><select style="width:88px" onchange="EduCoreStudentSuite.data.students[${i}].shift=this.value"><option ${s.shift==='Day'?'selected':''}>Day</option><option ${s.shift==='Morning'?'selected':''}>Morning</option></select></td>
              <td><input style="width:95px" value="${esc(s.group_name)}" onchange="EduCoreStudentSuite.data.students[${i}].group_name=this.value"></td>
              <td><input style="width:115px" value="${esc(s.guardian_phone)}" onchange="EduCoreStudentSuite.data.students[${i}].guardian_phone=this.value"></td>
              <td><select style="width:95px" onchange="EduCoreStudentSuite.data.students[${i}].status=this.value"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>`;
  },

  renderProfileUpdate() {
    const { esc } = window.EC;
    const pq = this.profSearch.trim().toLowerCase();
    const allFiltered = this.data.students.filter(s => !pq || String(s.name).toLowerCase().includes(pq) || String(s.name_bn||'').toLowerCase().includes(pq) || String(s.student_uid).toLowerCase().includes(pq) || String(s.roll).includes(pq) || String(s.guardian_phone).includes(pq));

    if (this.profMode === 'edit') {
      const s = this.data.students.find(x => x.id === this.editId);
      if (!s) { this.profMode = 'list'; return this.renderProfileUpdate(); }
      const d = this.data;
      const classes = this.optList(d.masterClasses, [s.class_name, 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR']);
      const sections = this.optList(d.masterSections, [s.section, 'A', 'B', 'C']);
      const shifts = this.optList(d.masterShifts, [s.shift, 'Day', 'Morning']);
      const groups = this.optList(d.masterGroups, [s.group_name, 'GENERAL', 'Science', 'Business', 'Humanities']);
      const categories = this.optList(d.masterCategories, [s.category, 'General', 'Stipend', 'Freedom Fighter', 'Orphan']);
      const sessions = this.optList((d.sessions || []).map(x => x.session_name), [s.session_year, '2024', '2025', '2026', '2027', '2028']);
      const activePhoto = this.removeEditPhoto ? '' : (this.editPhoto || s.photo_url || '');

      return `
        ${this.banner('Edit Student', `স্টুডেন্ট ইনফরমেশন — ${s.name} (${s.student_uid})`, `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.profMode='list';window.EC.renderApp()">← Back to List</button><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.editPhoto='';EduCoreStudentSuite.removeEditPhoto=false;window.EC.renderApp()">↻ Reset</button><button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('ssEditForm').requestSubmit()">Update Student</button>`)}
        <div class="ec-card">
          <form id="ssEditForm" onsubmit="EduCoreStudentSuite.saveProfile(event,'${s.id}')">
            ${this.secHead('1', 'শিক্ষার্থীর ভর্তি বিবরণ (Student Admission Details)')}
            <div class="ec-grid">
              <div><label>শিক্ষার্থীর নাম * English</label><input name="name" value="${esc(s.name)}" required></div>
              <div><label>শিক্ষার্থীর নাম বাংলা</label><input name="nameBn" value="${esc(s.name_bn)}"></div>
              <div>
                <label>STUDENT ID *</label>
                <div style="display:flex;gap:6px">
                  <input id="ssEditUid" name="studentUid" value="${esc(s.student_uid)}" required style="font-weight:700">
                  <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.genEditUid('${esc(s.session_year||'2027')}')" title="নতুন অটো আইডি">↻</button>
                </div>
              </div>
              <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" value="${esc(s.reg_no)}"></div>
              <div><label>মোবাইল * Mobile</label><input name="guardianPhone" value="${esc(s.guardian_phone)}" required></div>
              <div><label>ক্লাস * Class</label><select name="className">${classes.map(c => `<option value="${esc(c)}" ${s.class_name===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
              <div><label>গ্রুপ * Group</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}" ${(s.group_name||'General')===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
              <div><label>শাখা Section</label><select name="section">${sections.map(sc => `<option value="${esc(sc)}" ${(s.section||'A')===sc?'selected':''}>${esc(sc)}</option>`).join('')}</select></div>
              <div><label>শিফট * Shift</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}" ${(s.shift||'Day')===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
              <div><label>রোল Roll *</label><input name="roll" type="number" value="${s.roll}" required></div>
              <div><label>ক্যাটাগরি Category</label><select name="category">${categories.map(ct => `<option value="${esc(ct)}" ${(s.category||'General')===ct?'selected':''}>${esc(ct)}</option>`).join('')}</select></div>
              <div><label>একাডেমিক বছর / Session</label><select name="sessionYear">${sessions.map(y => `<option value="${esc(y)}" ${(s.session_year||'2026')===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
              <div><label>জন্ম তারিখ English</label><input name="dob" type="date" value="${esc(s.dob)}" onchange="document.getElementById('editDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
              <div><label>জন্ম তারিখ বাংলা</label><input id="editDobBn" value="${esc(this.enDateToBn(s.dob))}" placeholder="জন্ম তারিখ"></div>
              <div><label>ভর্তির তারিখ Admission date</label><input name="admissionDate" type="date" value="${esc(s.admission_date)}"></div>
              <div><label>লিঙ্গ Gender</label><select name="gender"><option ${s.gender==='Male'?'selected':''}>Male</option><option ${s.gender==='Female'?'selected':''}>Female</option></select></div>
              <div><label>রক্তের গ্রুপ Blood group</label><input name="bloodGroup" value="${esc(s.blood_group||'N/A')}"></div>
              <div><label>ধর্ম Religion</label><input name="religion" value="${esc(s.religion||'Islam')}"></div>
              <div><label>জাতীয়তা Nationality</label><input name="nationality" value="${esc(s.nationality||'Bangladeshi')}"></div>
              <div><label>জন্ম নিবন্ধন / NID</label><input name="birthRegNo" value="${esc(s.birth_reg_no)}"></div>
              <div><label>Status</label><select name="status"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></div>
            </div>

            <div style="margin:12px 0;padding:12px;border:1.5px dashed #C8B8D0;border-radius:4px;background:#FAF8FB;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
              <div style="position:relative">
                <img src="${activePhoto || '/logo.svg'}" style="width:92px;height:102px;object-fit:cover;border:1px solid #D1C9D5;border-radius:4px;background:#FFF">
                ${activePhoto ? `<button type="button" onclick="EduCoreStudentSuite.editPhoto='';EduCoreStudentSuite.removeEditPhoto=true;window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#9F1239;color:#FFF;font-weight:700;cursor:pointer;font-size:12px">✕</button>` : ''}
              </div>
              <div>
                <label>ছবি Student photo</label>
                <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickEditPhoto(event)">
              </div>
            </div>

            ${this.secHead('2', 'পিতা-মাতার বিবরণ (Father & Mother Details)')}
            <div class="ec-grid">
              <div><label>পিতার নাম * English</label><input name="fatherName" value="${esc(s.father_name)}"></div>
              <div><label>পিতার নাম বাংলা</label><input name="fatherNameBn" value="${esc(s.father_name_bn)}"></div>
              <div><label>পিতার মোবাইল</label><input name="fatherPhone" value="${esc(s.father_phone)}"></div>
              <div><label>পিতার NID</label><input name="fatherNid" value="${esc(s.father_nid)}"></div>
              <div><label>পিতার জন্ম তারিখ English</label><input name="fatherDob" type="date" value="${esc(s.father_dob)}"></div>
              <div><label>পিতার পেশা English</label><input name="fatherOccupation" value="${esc(s.father_occupation)}"></div>
              <div><label>পিতার পেশা বাংলা</label><input name="fatherOccupationBn" value="${esc(s.father_occupation_bn)}"></div>
              <div><label>পিতার আয় Monthly income</label><input name="fatherIncome" type="number" value="${s.father_income||0}"></div>
              <div><label>মাতার নাম * English</label><input name="motherName" value="${esc(s.mother_name)}"></div>
              <div><label>মাতার নাম বাংলা</label><input name="motherNameBn" value="${esc(s.mother_name_bn)}"></div>
              <div><label>মাতার মোবাইল</label><input name="motherPhone" value="${esc(s.mother_phone)}"></div>
              <div><label>মাতার NID</label><input name="motherNid" value="${esc(s.mother_nid)}"></div>
              <div><label>মাতার জন্ম তারিখ English</label><input name="motherDob" type="date" value="${esc(s.mother_dob)}"></div>
              <div><label>মাতার পেশা English</label><input name="motherOccupation" value="${esc(s.mother_occupation)}"></div>
              <div><label>মাতার পেশা বাংলা</label><input name="motherOccupationBn" value="${esc(s.mother_occupation_bn)}"></div>
              <div><label>মাতার আয় Monthly income</label><input name="motherIncome" type="number" value="${s.mother_income||0}"></div>
            </div>

            ${this.secHead('3', 'বর্তমান ও স্থায়ী ঠিকানা')}
            <div class="ec-grid">
              <div><label>গ্রাম বাংলা</label><input name="villageBn" value="${esc(s.village_bn)}"></div>
              <div><label>পোস্ট অফিস বাংলা</label><input name="postOfficeBn" value="${esc(s.post_office_bn)}"></div>
              <div><label>উপজেলা</label><input name="upazila" value="${esc(s.upazila)}"></div>
              <div><label>জেলা</label><input name="district" value="${esc(s.district)}"></div>
              <div><label>বর্তমান ঠিকানা</label><input name="presentAddress" value="${esc(s.present_address)}"></div>
              <div><label>স্থায়ী ঠিকানা</label><input name="permanentAddress" value="${esc(s.permanent_address)}"></div>
              <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution" value="${esc(s.previous_institution)}"></div>
            </div>
            <div style="margin-top:12px;display:flex;gap:10px">
              <button class="btn btn-primary" type="submit">Update Student</button>
              <button type="button" class="btn btn-outline" onclick="EduCoreStudentSuite.profMode='list';window.EC.renderApp()">Cancel</button>
            </div>
          </form>
        </div>`;
    }

    const shown = this.profLimit === 'All' ? allFiltered : allFiltered.slice(0, Number(this.profLimit || 100));
    return `
      ${this.banner('Student Profile Update', 'Find a student, then edit, view or print their profile', `<span class="badge badge-ok">${allFiltered.length} students loaded</span><button class="btn btn-primary btn-sm" onclick="goTab('ss_add')">+ Add New Student</button>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1">
            <select style="width:auto" onchange="EduCoreStudentSuite.profLimit=this.value;window.EC.renderApp()">
              <option value="50" ${this.profLimit==50?'selected':''}>50 rows</option>
              <option value="100" ${this.profLimit==100?'selected':''}>100 rows</option>
              <option value="200" ${this.profLimit==200?'selected':''}>200 rows</option>
              <option value="All" ${this.profLimit==='All'?'selected':''}>All rows</option>
            </select>
            <input style="max-width:300px" placeholder="Name, ID, roll, mobile..." value="${esc(this.profSearch)}" oninput="EduCoreStudentSuite.profSearch=this.value;window.EC.renderApp()">
          </div>
          <small style="color:var(--ec-muted)">Showing ${shown.length} of ${allFiltered.length}</small>
        </div>
        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>Student ID</th><th>Name</th><th>Class</th><th>Section</th><th>Group</th><th>Roll</th><th>Mobile</th><th>Blood</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${shown.map((s, idx) => `<tr>
                <td>${idx + 1}</td>
                <td><b style="color:#68246D">${esc(s.student_uid)}</b></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px">
                    <img src="${s.photo_url || '/logo.svg'}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid #D1C9D5;flex-shrink:0">
                    <div><b>${esc(s.name)}</b>${s.name_bn ? `<br><small style="color:var(--ec-muted)">${esc(s.name_bn)}</small>` : ''}</div>
                  </div>
                </td>
                <td>${esc(s.class_name)}</td>
                <td>${esc(s.section || '-')}</td>
                <td>${esc(s.group_name || '-')}</td>
                <td><b>${s.roll}</b></td>
                <td>${esc(s.guardian_phone)}</td>
                <td>${esc(s.blood_group || '-')}</td>
                <td><span class="badge ${s.status==='Active'?'badge-ok':'badge-warn'}">${esc(s.status || 'Active')}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button type="button" class="btn btn-outline btn-sm" title="Edit Student" onclick="EduCoreStudentSuite.openEdit('${s.id}')">✏️</button>
                    <button type="button" class="btn btn-outline btn-sm" title="Print Profile" onclick="EduCoreStudentSuite.printSingleProfile('${s.id}')">🖨️</button>
                    <button type="button" class="btn btn-danger btn-sm" title="Safe Delete / Archive" onclick="EduCoreStudentSuite.sendToSafeDelete('${s.id}')">🚫</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--ec-muted);padding:20px">No students found matching your filter.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  renderExcel() {
    const { esc } = window.EC;
    return `
      ${this.banner('Upload Excel / CSV File', 'Bulk import students with auto year-based ID & pre-import auto-backup')}
      <div class="ec-card">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
          <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadCsvTemplate()">Download Excel/CSV Template</button>
          <input type="file" accept=".csv" style="width:auto" onchange="EduCoreStudentSuite.parseExcelCsv(event)">
        </div>
        ${this.csvPreview.length ? `
          <div class="ec-table-wrap" style="margin-bottom:10px"><table><thead><tr><th>Name</th><th>Class</th><th>Section</th><th>Roll</th><th>Session</th><th>Mobile</th><th>Father</th></tr></thead><tbody>
            ${this.csvPreview.slice(0, 20).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.className)}</td><td>${esc(r.section)}</td><td>${r.roll}</td><td>${esc(r.sessionYear||'2027')}</td><td>${esc(r.guardianPhone)}</td><td>${esc(r.fatherName)}</td></tr>`).join('')}
          </tbody></table></div>
          <button class="btn btn-primary" onclick="EduCoreStudentSuite.uploadParsedCsv()">Confirm & Import ${this.csvPreview.length} Students</button>` : '<small style="color:var(--ec-muted)">Upload a CSV file exported from Excel to preview before importing. (Student ID blank থাকলে সাল অনুযায়ী অটো তৈরি হবে)</small>'}
      </div>`;
  },

  renderPhotos() {
    const { esc } = window.EC, list = this.data.students;
    return `
      ${this.banner('Upload Student Photo', 'Tap Choose File on any student to upload or snap a compressed photo')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-grid">
        ${list.map(s => `<div class="ec-card" style="text-align:center">
          <img src="${s.photo_url || '/logo.svg'}" style="width:82px;height:95px;object-fit:cover;border:1px solid #D1C9D5;border-radius:4px;margin-bottom:8px">
          <div><b>${esc(s.name)}</b></div>
          <small style="color:var(--ec-muted)">${esc(s.student_uid)} • ${esc(s.class_name)} • Roll ${s.roll}</small>
          <input type="file" accept="image/*" style="margin-top:8px;font-size:11px" onchange="EduCoreStudentSuite.uploadRowPhoto(event,'${s.id}')">
        </div>`).join('')}
      </div>`;
  },

  renderMigrate() {
    const d = this.data, list = d.students, { esc } = window.EC;
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027', '2028', '2026-2027', '2027-2028']);
    return `
      ${this.banner('Migrate / Promote Students', 'প্রমোশনের আগে অটো ব্যাকআপ সংরক্ষিত হয় যাতে কোনো তথ্য না হারায়')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>Target Class</label><input id="migCls" value="SEVEN"></div>
        <div><label>Target Section</label><input id="migSec" value="A"></div>
        <div><label>New Academic Year</label><select id="migSes">${sessions.map(y => `<option value="${esc(y)}" ${y==='2027'?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
        <button class="btn btn-primary" onclick="EduCoreStudentSuite.runMigrate()">Migrate Selected (${this.pickedIds.length})</button>
      </div>
      ${this.pickTable(list)}`;
  },

  renderDelete() {
    const d = this.data, list = d.students, delList = d.deletedStudents || [], backups = d.autoBackups || [], { esc } = window.EC;
    const tabs = [
      ['delete', `Protected Safe Delete (${list.length})`],
      ['trash', `Trash / Recovery Vault (${delList.length})`],
      ['backup', `Auto Backup History (${backups.length})`]
    ];

    let inner = '';
    if (this.delTab === 'delete') {
      inner = `
        ${this.filterBar('EduCoreStudentSuite.reloadList()')}
        <div class="ec-card" style="border-left:4px solid #9F1239;background:#FFFDFD">
          <h4 style="color:#9F1239;margin-bottom:6px">নিরাপদ ডিলিট সিস্টেম (দুই ধাপ নিরাপত্তা)</h4>
          <p style="font-size:12.5px;color:#5C5561;margin-bottom:12px">ভুল করে কোনো শিক্ষার্থী যেন ডিলিট না হয়, সেজন্য কারণ লেখা এবং কনফার্মেশন বক্সে <b>DELETE</b> লেখা বাধ্যতামূলক।</p>
          <form onsubmit="EduCoreStudentSuite.runBulkDelete(event)" class="ec-grid" style="align-items:end;margin-bottom:0">
            <div><label>Delete Reason (কারণ) *</label><input id="delReason" required placeholder="যেমন: ভুল এন্ট্রি / ভর্তি বাতিল"></div>
            <div><label>Type "DELETE" to Confirm *</label><input id="delConfirm" required placeholder="DELETE"></div>
            <div><button type="submit" class="btn btn-danger" style="width:100%">Archive Selected (${this.pickedIds.length})</button></div>
          </form>
        </div>
        ${this.pickTable(list)}`;
    } else if (this.delTab === 'trash') {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>School Recovery Trash Vault</h3><small style="color:var(--ec-muted)">ডিলিটকৃত শিক্ষার্থীদের ১ ক্লিকে পুনরায় Active তালিকায় ফিরিয়ে আনুন।</small></div>
            <button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreBulk()">Restore Selected (${this.trashIds.length})</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAllTrash(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Roll</th><th>Reason</th><th>Deleted By</th><th>Action</th></tr></thead><tbody>
            ${delList.map(s => `<tr>
              <td><input type="checkbox" style="width:auto" ${this.trashIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOneTrash('${s.id}',this.checked)"></td>
              <td><b>${esc(s.student_uid)}</b></td>
              <td>${esc(s.name)}</td>
              <td>${esc(s.class_name)} (${esc(s.section)}) #${s.roll}</td>
              <td><span class="badge badge-warn">${esc(s.delete_reason || 'Archived')}</span></td>
              <td>${esc(s.deleted_by || '-')}<br><small style="color:var(--ec-muted)">${esc((s.deleted_at||'').slice(0,10))}</small></td>
              <td><button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreOne('${s.id}')">Restore</button></td>
            </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:18px">Trash ভল্ট খালি।</td></tr>'}
          </tbody></table></div>
        </div>`;
    } else {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>Automatic Student Backups</h3><small style="color:var(--ec-muted)">সিস্টেম প্রতিদিন স্বয়ংক্রিয়ভাবে এবং ডিলিট/মাইগ্রেশনের আগে ব্যাকআপ রাখে।</small></div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.takeBackupNow()">+ Take Backup Now</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Date</th><th>Trigger</th><th>Total Records</th><th>Created By</th><th>Download</th></tr></thead><tbody>
            ${backups.map(b => `<tr>
              <td><b>${esc(b.backup_date)}</b></td>
              <td><span class="badge badge-ok">${esc(b.trigger_type)}</span></td>
              <td>${b.student_count} students</td>
              <td>${esc(b.created_by || 'System')}</td>
              <td><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadAutoBackup('${b.id}','${esc(b.backup_date)}')">Download JSON</button></td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted);padding:18px">No backup snapshots yet.</td></tr>'}
          </tbody></table></div>
        </div>`;
    }

    return `
      ${this.banner('Data Protection, Safe Delete & Auto Backup', 'কোনো ডেটা স্থায়ীভাবে নষ্ট হবে না — স্কুল থেকেই রিস্টোর ও অটো ব্যাকআপ ডাউনলোড করা যাবে', `<span class="badge badge-warn">${delList.length} in Trash • ${backups.length} Backups</span>`)}
      <div class="ec-card" style="padding:12px 16px">
        <div class="tabs-bar" style="margin-bottom:0;border-bottom:none;padding-bottom:0">
          ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.delTab===k?'btn-primary':'btn-outline'}" onclick="EduCoreStudentSuite.delTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
        </div>
      </div>
      ${inner}`;
  },

  pickTable(list) {
    const { esc } = window.EC;
    return `<div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAll(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Roll</th><th>Session</th><th>Mobile</th></tr></thead><tbody>
      ${list.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.pickedIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOne('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${s.roll}</td><td>${esc(s.session_year||'2027')}</td><td>${esc(s.guardian_phone)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:16px">No students match filter.</td></tr>'}
    </tbody></table></div>`;
  },

  // 8. ALL REPORTS + FORMAL LETTERS (Prottoyon Potro, Testimonial, TC)
  renderReportShell(tab) {
    if (tab === 'ss_rep_idcard' && window.EduCoreStudios) {
      return window.EduCoreStudios.render('id_studio');
    }
    const { esc } = window.EC, r = this.rep, stds = r.students, t = r.tenant, logo = this.getLogo(), sig = this.getSig();
    const titles = {
      ss_rep_details:'Student Details Report', ss_rep_short:'Student Short List', ss_rep_photo:'Student List with Photo',
      ss_rep_esif:'e-SIF List (Education Board)', ss_rep_profile:'Student Profile Print', ss_rep_idcard:'Student ID Card',
      ss_rep_religion:'Religion Wise Student Summary', ss_rep_adm:'Admission Summary', ss_rep_clstotal:'Class Section Student Total',
      ss_rep_category:'Category Wise Student Report', ss_rep_age:'Age Wise Student Report', ss_rep_income:'Monthly Income Wise Report',
      ss_rep_prottoyon:'প্রত্যয়নপত্র (Prottoyon Potro)', ss_rep_tc:'Transfer Certificate (ছাড়পত্র / TC)', ss_rep_testimonial:'Testimonial (প্রশংসাপত্র)', ss_rep_tclist:'Transfer Certificate List'
    };
    const hdr = `<div style="display:flex;align-items:center;justify-content:center;gap:14px;border-bottom:2.5px solid #68246D;padding-bottom:10px;margin-bottom:14px;text-align:center"><img src="${esc(logo)}" onerror="this.style.display='none'" style="width:48px;height:48px;object-fit:contain"><div><h2 style="margin:0;color:#240A27">${esc(t.name)}</h2><small style="color:#5C5561">EIIN: ${esc(t.eiin||'-')} | ${esc(t.address||'')} | <b>${titles[tab]}</b></small></div></div>`;

    let body = '';
    if (tab === 'ss_rep_details') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Father / Mother</th><th>Class/Sec</th><th>DOB / Blood</th><th>Mobile</th><th>Address</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td><b>${esc(s.student_uid)}</b></td><td><b>${esc(s.name)}</b><br><small>${esc(s.name_bn)}</small></td><td>${esc(s.father_name)}<br><small>${esc(s.mother_name)}</small></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.dob)} / ${esc(s.blood_group)}</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.present_address)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_short') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Mobile</th><th>Blood</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td><b>${esc(s.student_uid)}</b></td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.blood_group)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_photo') body = hdr + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${stds.map(s=>`<div style="border:1px solid #E5DFEA;padding:10px;text-align:center;border-radius:4px"><img src="${s.photo_url||'/logo.svg'}" style="width:70px;height:80px;object-fit:cover;border-radius:4px"><div style="margin-top:6px"><b>${esc(s.name)}</b></div><small>${esc(s.student_uid)} | Roll: ${s.roll}</small></div>`).join('')}</div>`;
    else if (tab === 'ss_rep_esif') body = hdr + `<div style="margin-bottom:8px" class="no-print"><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.exportEsifCsv()">Export e-SIF CSV</button></div><table><thead><tr><th>SL</th><th>Reg No</th><th>Student Name</th><th>Father</th><th>Mother</th><th>DOB</th><th>Gender</th><th>Religion</th><th>Group</th></tr></thead><tbody>${stds.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.reg_no||s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.father_name)}</td><td>${esc(s.mother_name)}</td><td>${esc(s.dob)}</td><td>${esc(s.gender)}</td><td>${esc(s.religion)}</td><td>${esc(s.group_name)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_profile') body = stds.slice(0, 30).map(s=>`<div style="border:1.5px solid #68246D;padding:16px;margin-bottom:14px;page-break-inside:avoid">${hdr}<div style="display:flex;justify-content:space-between;gap:14px"><div><h3 style="margin-bottom:6px;color:#68246D">${esc(s.name)} ${s.name_bn?`(${esc(s.name_bn)})`:''}</h3><p><b>ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll}</p><p><b>Father:</b> ${esc(s.father_name)} | <b>Mother:</b> ${esc(s.mother_name)}</p><p><b>DOB:</b> ${esc(s.dob||'-')} | <b>Religion:</b> ${esc(s.religion)} | <b>Mobile:</b> ${esc(s.guardian_phone)}</p><p><b>Address:</b> ${esc(s.present_address||'-')}</p></div><img src="${s.photo_url||'/logo.svg'}" style="width:85px;height:100px;object-fit:cover;border:1px solid #D1C9D5"></div>${sig?.sig_data?`<div style="margin-top:14px;text-align:right"><img src="${esc(sig.sig_data)}" style="max-height:32px;display:inline-block"><div style="font-size:11px;font-weight:700">Principal</div></div>`:''}</div>`).join('');
    else if (tab === 'ss_rep_religion') body = hdr + `<table><thead><tr><th>Religion</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.religionSummary.map(x=>`<tr><td><b>${esc(x.religion)}</b></td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_adm') body = hdr + `<table><thead><tr><th>Admission Date</th><th>ID</th><th>Student Name</th><th>Class</th><th>Previous School</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${esc(s.admission_date||s.created_at?.slice(0,10))}</td><td><b>${esc(s.student_uid)}</b></td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)}</td><td>${esc(s.previous_institution)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_clstotal') body = hdr + `<table><thead><tr><th>Class</th><th>Section</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.classSectionTotal.map(x=>`<tr><td><b>${esc(x.cls)}</b></td><td>${esc(x.sec)}</td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_category') body = hdr + `<table><thead><tr><th>Category / Quota</th><th>Total Students</th></tr></thead><tbody>${r.categorySummary.map(x=>`<tr><td><b>${esc(x.category)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_age') body = hdr + `<table><thead><tr><th>Age Bracket</th><th>Total Students</th></tr></thead><tbody>${r.ageSummary.map(x=>`<tr><td><b>${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_income') body = hdr + `<table><thead><tr><th>Guardian Monthly Income (BDT)</th><th>Student Count</th></tr></thead><tbody>${r.incomeSummary.map(x=>`<tr><td><b>৳ ${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_tclist') body = hdr + `<table><thead><tr><th>Cert Code</th><th>Type</th><th>Student</th><th>Class</th><th>Roll</th><th>Issue Date</th><th>Verify</th></tr></thead><tbody>${r.tcList.map(x=>`<tr><td><b>${esc(x.cert_code)}</b></td><td>${esc(x.cert_type)}</td><td>${esc(x.student_name)}</td><td>${esc(x.class_name)}</td><td>${x.roll}</td><td>${esc(x.issue_date)}</td><td><a target="_blank" href="/verify/${esc(x.cert_code)}">Verify ↗</a></td></tr>`).join('') || '<tr><td colspan="7">No certificates issued yet.</td></tr>'}</tbody></table>`;
    else {
      const docType = tab === 'ss_rep_tc' ? 'Transfer Certificate' : tab === 'ss_rep_testimonial' ? 'Testimonial' : 'Prottoyon Potro';
      return `
        ${this.banner(titles[tab], 'প্রমিত বোর্ড মানের আনুষ্ঠানিক পত্র তৈরি, QR রেজিস্ট্রি ও প্রিন্ট (প্রিন্সিপালের অটো-স্বাক্ষরসহ)')}
        <div class="ec-card"><form onsubmit="EduCoreStudentSuite.issueAndPrintDoc(event,'${docType}')"><div class="ec-grid">
          <div><label>Student *</label><select name="studentId">${stds.map(s=>`<option value="${s.id}">#${s.roll} ${esc(s.name)} (${esc(s.student_uid)} • ${esc(s.class_name)})</option>`).join('')}</select></div>
          <div><label>Ref / Memo No (স্মারক নং - ঐচ্ছিক)</label><input name="memoNo" placeholder="যেমন: ২০২৭/প্রশা/০১"></div>
          ${tab==='ss_rep_testimonial'?`
            <div><label>Language (ভাষা)</label><select name="lang"><option value="en">English (Board Standard)</option><option value="bn">বাংলা (প্রশংসাপত্র)</option></select></div>
            <div><label>Exam Name / Year</label><input name="examYear" placeholder="SSC / Annual Exam 2027"></div>
            <div><label>Board Roll</label><input name="boardRoll" placeholder="Optional"></div>
            <div><label>Board Reg No</label><input name="boardReg" placeholder="Optional"></div>
            <div><label>Result / GPA</label><input name="gpa" placeholder="e.g. 5.00"></div>
          `:''}
          ${tab==='ss_rep_tc'?`
            <div><label>Tuition &amp; Dues Status</label><select name="duesStatus"><option>Paid up to date (সকল বেতন পরিশোধিত)</option><option>Cleared with Scholarship</option></select></div>
            <div><label>Reason for Leaving</label><input name="reason" value="অভিভাবকের আবেদনের প্রেক্ষিতে / Guardian's Request"></div>
          `:''}
          ${tab==='ss_rep_prottoyon'?`
            <div><label>উদ্দেশ্য / মন্তব্য (Purpose)</label><input name="reason" value="অত্র প্রতিষ্ঠানের একজন নিয়মিত, সৎ ও অধ্যবসায়ী শিক্ষার্থী।"></div>
          `:''}
        </div><button class="btn btn-primary" type="submit">Issue &amp; Print ${docType} →</button></form></div>`;
    }

    return `
      ${this.banner(titles[tab], 'Real-time Institutional Student Analytics & Reports', `<span class="badge badge-ok">${stds.length} students</span>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadReports()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px" class="no-print"><button class="btn btn-primary btn-sm" onclick="window.print()">Print / Save PDF</button></div>
        <div id="printZone">${body}</div>
      </div>`;
  },

  openEdit(id) {
    this.editId = id; this.editPhoto = ''; this.removeEditPhoto = false; this.profMode = 'edit';
    window.EC.renderApp();
  },
  printSingleProfile(id) {
    const s = this.data.students.find(x => x.id === id), t = this.data.tenant, { esc } = window.EC;
    const logo = this.getLogo(), sig = this.getSig();
    if (!s) return;
    window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:720px;margin:auto;padding:24px;border:2px solid #68246D">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #68246D;padding-bottom:10px;margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px"><img src="${esc(logo)}" onerror="this.style.display='none'" style="width:46px;height:46px;object-fit:contain"><div><h2 style="margin:0;color:#240A27">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin||'-')} | ${esc(t.address||'')}</small></div></div>
        <img src="${s.photo_url||'/logo.svg'}" style="width:76px;height:88px;object-fit:cover;border:1px solid #D1C9D5;border-radius:3px">
      </div>
      <h3 style="margin-bottom:10px;color:#68246D">${esc(s.name)} ${s.name_bn ? `(${esc(s.name_bn)})` : ''}</h3>
      <p><b>Student ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll} | <b>Session:</b> ${esc(s.session_year)}</p>
      <p><b>DOB:</b> ${esc(s.dob||'-')} | <b>Gender:</b> ${esc(s.gender)} | <b>Blood:</b> ${esc(s.blood_group)} | <b>Religion:</b> ${esc(s.religion)}</p>
      <p><b>Father:</b> ${esc(s.father_name)} ${s.father_name_bn?`(${esc(s.father_name_bn)})`:''} | <b>Mother:</b> ${esc(s.mother_name)} ${s.mother_name_bn?`(${esc(s.mother_name_bn)})`:''}</p>
      <p><b>Guardian Mobile:</b> ${esc(s.guardian_phone)} | <b>Address:</b> ${esc(s.present_address)}</p>
      ${sig?.sig_data?`<div style="margin-top:24px;text-align:right"><img src="${esc(sig.sig_data)}" style="max-height:36px;display:inline-block"><div style="font-size:12px;font-weight:700">Principal</div></div>`:''}
    </div>`;
    window.EC.renderApp();
  },
  sendToSafeDelete(id) { this.pickedIds = [id]; this.delTab = 'delete'; window.EC.S.tab = 'ss_delete'; window.EC.renderApp(); },
  async genEditUid(ses) {
    try { const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses)); const inp = document.getElementById('ssEditUid'); if (inp) inp.value = r.nextId; } catch (e) { this.toast(e.message, 'err'); }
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
  async uploadRowPhoto(e, id) { const f = e.target.files[0]; if (!f) return; const photoUrl = await this.compressPhoto(f); await window.EC.api('/api/student-suite/photo/' + id, { method: 'PATCH', body: JSON.stringify({ photoUrl }) }); this.toast('Photo updated!'); await this.loadList(); window.EC.renderApp(); },
  async reloadList() { await this.loadList(); window.EC.renderApp(); },
  async reloadReports() { await this.loadReports(); window.EC.renderApp(); },
  async onSessionChange(val) { this.selectedSession = val; await this.refreshNextId(); },
  async refreshNextId() {
    try {
      const ses = this.selectedSession || document.getElementById('ssAddSession')?.value || String(new Date().getFullYear());
      const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses));
      this.draftUid = r.nextId; const inp = document.getElementById('ssAddUid'); if (inp) inp.value = r.nextId;
    } catch (e) { this.toast(e.message, 'err'); }
  },
  async createNewYear(e) {
    e.preventDefault(); const fd = new FormData(e.target);
    try {
      const r = await window.EC.api('/api/student-suite/sessions', { method: 'POST', body: JSON.stringify({ sessionName: fd.get('sessionName'), makeCurrent: fd.has('makeCurrent') }) });
      this.selectedSession = r.sessionName; this.draftUid = r.nextId; this.showYearBox = false;
      this.toast(`নতুন সেশন ${r.sessionName} যুক্ত হয়েছে! ID: ${r.nextId}`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveNewStudent(e) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.addPhoto };
    try {
      const r = await window.EC.api('/api/student-suite/add', { method: 'POST', body: JSON.stringify(body) });
      this.addPhoto = ''; this.draftUid = ''; this.toast(`শিক্ষার্থী যুক্ত হয়েছে! Student ID: ${r.uid}`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveBasicBulk() {
    try {
      await window.EC.api('/api/student-suite/bulk-basic-update', { method: 'POST', body: JSON.stringify({ rows: this.data.students }) });
      this.toast('সকল তথ্য আপডেট হয়েছে!'); await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveProfile(e, id) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.editPhoto };
    try {
      await window.EC.api('/api/student-suite/profile/' + id, { method: 'PATCH', body: JSON.stringify(body) });
      this.editPhoto = ''; this.removeEditPhoto = false; this.profMode = 'list';
      this.toast('শিক্ষার্থীর প্রোফাইল আপডেট হয়েছে!'); await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  downloadCsvTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFFName,Name_BN,Class,Section,Shift,Group,Roll,Session,Gender,Religion,Category,Mobile,Father,Mother,DOB,Blood\nMd. Karim,মোঃ করিম,SIX,A,Day,GENERAL,1,2027,Male,Islam,General,01711000000,Abdul Awal,Salma Begum,2014-05-10,B+'], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'student-import-template.csv'; a.click();
  },
  parseExcelCsv(e) {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      this.csvPreview = String(rd.result).trim().split('\n').slice(1).filter(Boolean).map(l => {
        const [name, nameBn, className, section, shift, groupName, roll, sessionYear, gender, religion, category, guardianPhone, fatherName, motherName, dob, bloodGroup] = l.split(',');
        return { name, nameBn, className, section, shift, groupName, roll, sessionYear, gender, religion, category, guardianPhone, fatherName, motherName, dob, bloodGroup };
      });
      window.EC.renderApp();
    };
    rd.readAsText(f);
  },
  async uploadParsedCsv() {
    try {
      const r = await window.EC.api('/api/student-suite/upload-excel', { method: 'POST', body: JSON.stringify({ rows: this.csvPreview }) });
      this.csvPreview = []; this.toast(`সফলভাবে ${r.imported} জন শিক্ষার্থী ইম্পোর্ট হয়েছে!`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  toggleAll(ck) { this.pickedIds = ck ? this.data.students.map(s => s.id) : []; window.EC.renderApp(); },
  toggleOne(id, ck) { if (ck && !this.pickedIds.includes(id)) this.pickedIds.push(id); if (!ck) this.pickedIds = this.pickedIds.filter(x => x !== id); window.EC.renderApp(); },
  toggleAllTrash(ck) { this.trashIds = ck ? (this.data.deletedStudents || []).map(s => s.id) : []; window.EC.renderApp(); },
  toggleOneTrash(id, ck) { if (ck && !this.trashIds.includes(id)) this.trashIds.push(id); if (!ck) this.trashIds = this.trashIds.filter(x => x !== id); window.EC.renderApp(); },
  async runMigrate() {
    try {
      await window.EC.api('/api/student-suite/migrate', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds, toClass: document.getElementById('migCls').value, toSection: document.getElementById('migSec').value, toSession: document.getElementById('migSes').value }) });
      this.pickedIds = []; this.toast('সফলভাবে মাইগ্রেশন সম্পন্ন হয়েছে!'); await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async runBulkDelete(e) {
    e.preventDefault();
    const reason = document.getElementById('delReason').value.trim(), confirmText = document.getElementById('delConfirm').value.trim();
    try {
      const r = await window.EC.api('/api/student-suite/delete-bulk', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds, reason, confirmText }) });
      this.pickedIds = []; this.toast(`${r.deleted} জন শিক্ষার্থী নিরাপদে Trash ভল্টে সরানো হয়েছে!`); await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreOne(id) { try { await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: [id] }) }); this.toast('শিক্ষার্থী পুনরায় ফিরিয়ে আনা হয়েছে!'); await this.loadList(); window.EC.renderApp(); } catch (err) { this.toast(err.message, 'err'); } },
  async restoreBulk() {
    if (!this.trashIds.length) return this.toast('পুনরুদ্ধারের জন্য শিক্ষার্থী নির্বাচন করুন', 'err');
    try { const r = await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: this.trashIds }) }); this.trashIds = []; this.toast(`${r.restored} জন শিক্ষার্থী ফিরিয়ে আনা হয়েছে!`); await this.loadList(); window.EC.renderApp(); } catch (err) { this.toast(err.message, 'err'); }
  },
  async takeBackupNow() { try { await window.EC.api('/api/student-suite/backup-now', { method: 'POST' }); this.toast('নতুন ব্যাকআপ সংরক্ষিত হয়েছে!'); await this.loadList(); window.EC.renderApp(); } catch (err) { this.toast(err.message, 'err'); } },
  async downloadAutoBackup(id, dt) {
    try { const data = await window.EC.api('/api/student-suite/backup-download/' + id); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `educore-students-backup-${dt}.json`; a.click(); this.toast('ডাউনলোড হয়েছে!'); } catch (err) { this.toast(err.message, 'err'); }
  },
  exportEsifCsv() {
    const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const l = ['SL,RegNo,Name,Father,Mother,DOB,Gender,Religion,Group', ...this.rep.students.map((s, i) => [i + 1, s.reg_no || s.student_uid, s.name, s.father_name, s.mother_name, s.dob, s.gender, s.religion, s.group_name].map(csvCell).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + l.join('\n')], { type: 'text/csv;charset=utf-8;' })); a.download = 'esif-board-export.csv'; a.click();
  },

  async issueAndPrintDoc(e, docType) {
    e.preventDefault();
    const { esc } = window.EC;
    const f = Object.fromEntries(new FormData(e.target));
    const st = this.rep.students.find(x => x.id === f.studentId), t = this.rep.tenant;
    if (!st) return;
    try {
      const res = await window.EC.api('/api/student-suite/issue-doc', { method: 'POST', body: JSON.stringify({ ...f, docType }) });
      const qr = `https://api.qrserver.com/v1/create-qr-code/?size=82x82&data=${encodeURIComponent(location.origin + '/verify/' + res.certCode)}`;
      const logo = this.getLogo(), sig = this.getSig();
      const todayIso = new Date().toISOString().slice(0, 10), todayBn = this.enDateToBn(todayIso);
      const addr = [st.village_bn, st.post_office_bn, st.upazila, st.district].filter(Boolean).join(', ') || st.present_address || 'বাংলাদেশ';
      const dobBn = this.enDateToBn(st.dob) || st.dob || '-';
      const sigImg = sig?.sig_data ? `<img src="${esc(sig.sig_data)}" style="max-height:42px;max-width:140px;object-fit:contain;display:block;margin:0 auto 2px">` : `<div style="height:34px"></div>`;
      const isBnDoc = docType === 'Prottoyon Potro' || (docType === 'Testimonial' && f.lang === 'bn');
      const titleMap = {
        'Prottoyon Potro': 'শিক্ষার্থী প্রত্যয়নপত্র (PROTTON / CERTIFICATE)',
        'Transfer Certificate': 'ছাড়পত্র (TRANSFER CERTIFICATE)',
        'Testimonial': f.lang === 'bn' ? 'প্রশংসাপত্র (TESTIMONIAL)' : 'TESTIMONIAL'
      };

      let docBody = '';
      if (docType === 'Prottoyon Potro') {
        docBody = `
          <div style="text-align:center;margin:14px 0 18px"><span style="background:#68246D;color:#FFF;padding:5px 22px;font-size:15px;font-weight:800;border-radius:0 0 14px 0;display:inline-block">প্রত্যয়নপত্র</span></div>
          <p style="font-size:15.5px;line-height:2.05;text-align:justify;color:#1E1921">
            এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <b>${esc(st.name_bn || st.name)}</b> (Student ID: <b>${esc(st.student_uid)}</b>), পিতা: <b>${esc(st.father_name_bn || st.father_name || '-')}</b>, মাতা: <b>${esc(st.mother_name_bn || st.mother_name || '-')}</b>, ঠিকানা: <b>${esc(addr)}</b>। ভর্তি রেজিস্টার অনুযায়ী তার জন্ম তারিখ <b>${esc(dobBn)}</b>।<br>
            সে <b>${esc(st.session_year || '2027')}</b> শিক্ষাবর্ষে অত্র প্রতিষ্ঠানের <b>${esc(st.class_name)}</b> শ্রেণির (শাখা: <b>${esc(st.section || 'A')}</b>, বিভাগ: <b>${esc(st.group_name || 'General')}</b>, শ্রেণি রোল: <b>${st.roll}</b>${st.reg_no ? `, রেজিস্ট্রেশন নং: <b>${esc(st.reg_no)}</b>` : ''}) একজন নিয়মিত শিক্ষার্থী।<br><br>
            আমার জানামতে সে একজন সৎ, বিনয়ী, অধ্যবসায়ী ও উত্তম চরিত্রের অধিকারী। প্রতিষ্ঠানের শৃঙ্খলা ও আইন পরিপন্থী কোনো কাজে সে কখনো জড়িত ছিল না। ${esc(f.reason || '')}<br>
            আমি তার সর্বাঙ্গীণ মঙ্গল ও উজ্জ্বল ভবিষ্যৎ কামনা করি।
          </p>`;
      } else if (docType === 'Transfer Certificate') {
        docBody = `
          <div style="text-align:center;margin:12px 0 16px"><span style="background:#68246D;color:#FFF;padding:5px 22px;font-size:14px;font-weight:800;border-radius:0 0 14px 0;display:inline-block">TRANSFER CERTIFICATE • ছাড়পত্র</span></div>
          <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px">
            <tr><td style="width:40%;background:#FAF8FB"><b>Student Name</b></td><td><b>${esc(st.name)}</b> ${st.name_bn?`(${esc(st.name_bn)})`:''}</td></tr>
            <tr><td style="background:#FAF8FB"><b>Student ID / Reg No</b></td><td>${esc(st.student_uid)} ${st.reg_no?`/ ${esc(st.reg_no)}`:''}</td></tr>
            <tr><td style="background:#FAF8FB"><b>Father's &amp; Mother's Name</b></td><td>${esc(st.father_name||'-')} &amp; ${esc(st.mother_name||'-')}</td></tr>
            <tr><td style="background:#FAF8FB"><b>Date of Birth (As per Register)</b></td><td>${esc(st.dob||'-')}</td></tr>
            <tr><td style="background:#FAF8FB"><b>Class, Section &amp; Roll</b></td><td>${esc(st.class_name)} (${esc(st.section||'A')}) • Roll: ${st.roll} • Session: ${esc(st.session_year||'2027')}</td></tr>
            <tr><td style="background:#FAF8FB"><b>Tuition &amp; Institutional Dues</b></td><td><b>${esc(f.duesStatus || 'Paid up to date')}</b></td></tr>
            <tr><td style="background:#FAF8FB"><b>Character &amp; Conduct</b></td><td>Exemplary / Good Moral Character</td></tr>
            <tr><td style="background:#FAF8FB"><b>Reason for Leaving</b></td><td>${esc(f.reason || "Guardian's Request")}</td></tr>
          </table>
          <p style="font-size:14px;line-height:1.8;text-align:justify">All institutional dues having been cleared up to date, he/she is hereby granted this Transfer Certificate and permitted to seek admission to any other recognized educational institution. We wish him/her continued success.</p>`;
      } else if (f.lang === 'bn') {
        docBody = `
          <div style="text-align:center;margin:14px 0 18px"><span style="background:#68246D;color:#FFF;padding:5px 22px;font-size:15px;font-weight:800;border-radius:0 0 14px 0;display:inline-block">প্রশংসাপত্র (TESTIMONIAL)</span></div>
          <p style="font-size:15.5px;line-height:2.05;text-align:justify;color:#1E1921">
            এই মর্মে প্রশংসা ও প্রত্যয়ন করা যাচ্ছে যে, <b>${esc(st.name_bn || st.name)}</b> (আইডি: <b>${esc(st.student_uid)}</b>), পিতা: <b>${esc(st.father_name_bn || st.father_name || '-')}</b>, মাতা: <b>${esc(st.mother_name_bn || st.mother_name || '-')}</b>, ঠিকানা: <b>${esc(addr)}</b>, জন্ম তারিখ: <b>${esc(dobBn)}</b> — অত্র প্রতিষ্ঠানের <b>${esc(st.class_name)}</b> শ্রেণির (বিভাগ: <b>${esc(st.group_name || 'General')}</b>, রোল: <b>${st.roll}</b>, শিক্ষাবর্ষ: <b>${esc(st.session_year || '2027')}</b>) একজন নিয়মিত শিক্ষার্থী ছিল।<br>
            ${f.boardRoll ? `সে <b>${esc(f.examYear || '2027')}</b> সালের পরীক্ষায় অংশগ্রহণ করে (বোর্ড রোল: <b>${esc(f.boardRoll)}</b>, রেজিস্ট্রেশন: <b>${esc(f.boardReg || '-')}</b>) সফলতার সাথে <b>GPA ${esc(f.gpa || '-')}</b> অর্জন করেছে।<br>` : ''}
            অত্র প্রতিষ্ঠানে অধ্যয়নকালে তার আচরণ, শৃঙ্খলা ও নৈতিক চরিত্র অত্যন্ত সন্তোষজনক ছিল। রাষ্ট্র বা প্রতিষ্ঠানবিরোধী কোনো কর্মকাণ্ডে সে কখনো জড়িত ছিল না। আমি তার জীবনের সর্বক্ষেত্রে সাফল্য কামনা করি।
          </p>`;
      } else {
        docBody = `
          <div style="text-align:center;margin:14px 0 18px"><span style="background:#68246D;color:#FFF;padding:5px 24px;font-size:15px;font-weight:800;letter-spacing:.08em;border-radius:0 0 14px 0;display:inline-block">TESTIMONIAL</span></div>
          <p style="font-size:12px;font-weight:700;letter-spacing:.06em;color:#68246D;margin-bottom:10px">TO WHOM IT MAY CONCERN</p>
          <p style="font-size:15px;line-height:2;text-align:justify;color:#1E1921">
            This is to certify that <b>${esc(st.name)}</b> (Student ID: <b>${esc(st.student_uid)}</b>), son/daughter of <b>${esc(st.father_name || '-')}</b> and <b>${esc(st.mother_name || '-')}</b>, residing at <b>${esc(st.present_address || addr)}</b>, whose date of birth according to the institutional admission register is <b>${esc(st.dob || '-')}</b>, was a bonafide student of this institution in Class <b>${esc(st.class_name)}</b> (${esc(st.group_name || 'General')} Group, Session <b>${esc(st.session_year || '2027')}</b>), bearing Class Roll No. <b>${st.roll}</b>.<br>
            ${f.boardRoll ? `He/She duly appeared at the <b>${esc(f.examYear || 'Board / Final Examination')}</b> bearing Roll No. <b>${esc(f.boardRoll)}</b>, Registration No. <b>${esc(f.boardReg || '-')}</b> and passed successfully securing GPA <b>${esc(f.gpa || '-')}</b>.<br>` : ''}
            During his/her tenure at this institution, he/she bore an exemplary moral character, diligent academic conduct, and was never involved in any activity subversive of the state or institutional discipline. We wish him/her every success in all future academic and professional endeavors.
          </p>`;
      }

      window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:780px;margin:auto;padding:34px 38px;border:4px double #68246D;position:relative;overflow:hidden;font-family:'Newsreader','Noto Serif Bengali','Hind Siliguri',serif">
        <img src="${esc(logo)}" onerror="this.style.display='none'" style="position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);width:280px;opacity:.055;pointer-events:none">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #68246D;padding-bottom:12px;position:relative;z-index:2">
          <img src="${esc(logo)}" onerror="this.style.display='none'" style="width:62px;height:62px;object-fit:contain">
          <div style="text-align:center;padding:0 12px">
            <h2 style="margin:0;font-size:23px;color:#240A27">${esc(t.name)}</h2>
            <div style="font-size:12px;color:#5C5561">${esc(t.address || '')} ${t.eiin ? `• EIIN: ${esc(t.eiin)}` : ''} ${t.phone ? `• ${esc(t.phone)}` : ''}</div>
            <div style="font-size:11px;color:#68246D;font-style:italic">${esc(t.motto || '')}</div>
          </div>
          <img src="${qr}" style="width:66px;height:66px;border:1px solid #E5DFEA;padding:2px">
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:#5C5561;margin-top:10px;position:relative;z-index:2">
          <span>${isBnDoc ? 'স্মারক/সার্টিফিকেট নং' : 'Ref / Cert No'}: <b style="color:#240A27">${esc(f.memoNo || res.certCode)}</b></span>
          <span>${isBnDoc ? 'তারিখ' : 'Date of Issue'}: <b>${isBnDoc ? esc(todayBn) : esc(todayIso)}</b></span>
        </div>
        <div style="position:relative;z-index:2">${docBody}</div>
        <div style="margin-top:44px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12.5px;position:relative;z-index:2">
          <div style="text-align:center">
            <div style="font-size:10.5px;color:#5C5561">Verify Online: ${esc(res.certCode)}</div>
            <div style="height:26px"></div>
            <div style="border-top:1px solid #334155;padding:3px 16px 0">${isBnDoc ? 'প্রস্তুতকারী / অফিস সহকারী' : 'Office Assistant / Prepared By'}</div>
          </div>
          <div style="text-align:center;min-width:170px">
            ${sigImg}
            <div style="border-top:1.5px solid #240A27;padding:3px 14px 0;font-weight:700;color:#240A27">${isBnDoc ? 'অধ্যক্ষ / প্রধান শিক্ষক' : 'Principal / Head of Institution'}</div>
            <div style="font-size:11px;color:#5C5561">${esc(t.name)}</div>
          </div>
        </div>
      </div>`;
      await this.loadReports(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
