window.EduCoreStudentSuite = {
  data: null,
  rep: null,
  loading: false,
  err: '',
  addPhoto: '',
  editPhoto: '',
  editId: '',
  profSearch: '',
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
    const merged = Array.from(new Set([...(arr || []), ...fallback].filter(Boolean)));
    return merged;
  },

  render(tab) {
    if (this.err) {
      return `<div class="ec-card" style="color:#B91C1C"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.err='';EduCoreStudentSuite.data=null;window.EC.renderApp()">Retry</button></div>`;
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

  banner(title, sub, pill, bg = '#F4F7FB', bd = '#DCE3EC') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:${bg};border-color:${bd};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:16px;color:#0B1F3A">${esc(title)}</h3><small style="color:#475569">${esc(sub)}</small></div>
      ${pill ? `<span style="background:#FFF;border:1px solid ${bd};padding:4px 12px;border-radius:16px;font-weight:700;font-size:12px;color:#0B1F3A">${esc(pill)}</span>` : ''}
    </div>`;
  },

  secHead(num, title, sub) {
    return `<div style="margin:18px 0 10px;padding-bottom:6px;border-bottom:2px solid #EEF2F6;display:flex;align-items:center;gap:8px">
      <span style="width:22px;height:22px;border-radius:50%;background:#0B1F3A;color:#FFF;display:inline-grid;place-items:center;font-size:11px;font-weight:700">${num}</span>
      <div><b style="color:#0B1F3A;font-size:13.8px">${title}</b> ${sub ? `<small style="color:#64748B;margin-left:6px">${sub}</small>` : ''}</div>
    </div>`;
  },

  filterBar(onFind, showAllClass = true) {
    const f = this.f, d = this.data || this.rep || {}, { esc } = window.EC;
    const cls = [...(showAllClass ? ['All'] : []), ...this.optList(d.distinctClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'])];
    const secs = ['All', ...this.optList(d.masterSections, ['A', 'B', 'C'])];
    const grps = ['All', ...this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities'])];
    const sesList = ['All', ...this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027'])];

    return `<div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
      <div><label>Class</label><select onchange="EduCoreStudentSuite.f.className=this.value">${cls.map(c => `<option value="${esc(c)}" ${f.className===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div><label>Section</label><select onchange="EduCoreStudentSuite.f.section=this.value">${secs.map(s => `<option value="${esc(s)}" ${f.section===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Group</label><select onchange="EduCoreStudentSuite.f.groupName=this.value">${grps.map(g => `<option value="${esc(g)}" ${f.groupName===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div><label>Session</label><select onchange="EduCoreStudentSuite.f.session=this.value">${sesList.map(y => `<option value="${esc(y)}" ${f.session===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
      <button class="btn btn-primary btn-sm" onclick="${onFind}">Find</button>
    </div>`;
  },

  // 1. ADD NEW STUDENT (Auto Year-Based ID + Add Year + Bilingual Full Form)
  renderAdd() {
    const { esc } = window.EC, d = this.data;
    const classes = this.optList(d.masterClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
    const sections = this.optList(d.masterSections, ['A', 'B', 'C']);
    const shifts = this.optList(d.masterShifts, ['Day', 'Morning']);
    const groups = this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities']);
    const categories = this.optList(d.masterCategories, ['General', 'Stipend', 'Freedom Fighter', 'Orphan', 'Tribal']);
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027']);
    const activeSes = this.selectedSession || d.activeSession || '2026';

    return `
      ${this.banner('Add New Student (নতুন শিক্ষার্থী ভর্তি ফরম)', 'অটো সালভিত্তিক Student ID (যেমন: 2027001), বাংলা+English প্রোফাইল ও অটো-কম্প্রেসড ছবি', `${d.allCount} active students`, '#ECFDF5', '#A7F3D0')}
      <div class="ec-card">
        <div style="background:#FAF7F1;border:1px solid #E5D9BF;border-radius:7px;padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <b style="color:#0B1F3A">অটো Student ID ও শিক্ষাবর্ষ সিস্টেম</b>
            <div style="font-size:12px;color:#526075">সাল পরিবর্তন করলে Student ID স্বয়ংক্রিয়ভাবে আপডেট হবে। চাইলে নতুন ইয়ার যোগ করুন।</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.showYearBox=!EduCoreStudentSuite.showYearBox;window.EC.renderApp()">${this.showYearBox ? '✕ Close' : '+ নতুন ইয়ার যোগ করুন'}</button>
        </div>

        ${this.showYearBox ? `
          <form onsubmit="EduCoreStudentSuite.createNewYear(event)" style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:6px;padding:12px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <div style="min-width:170px"><label>New Academic Year (নতুন সাল)</label><input name="sessionName" placeholder="e.g. 2027 or 2028" required></div>
            <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent" checked> Set Active</label></div>
            <button type="submit" class="btn btn-primary btn-sm">Save New Year</button>
          </form>` : ''}

        <form onsubmit="EduCoreStudentSuite.saveNewStudent(event)">
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:14px;flex-wrap:wrap;background:#F8FAFC;padding:12px;border-radius:7px;border:1px solid #E2E8F0">
            <img src="${this.addPhoto || '/logo.svg'}" style="width:82px;height:94px;object-fit:cover;border:2px solid #0B1F3A;border-radius:6px;padding:2px;background:#FFF">
            <div style="flex:1;min-width:220px">
              <label>Student Photograph (ছবি আপলোড — অটো কম্প্রেসড)</label>
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickAddPhoto(event)">
              <small style="display:block;color:#64748B;margin-top:4px">পাসপোর্ট সাইজের ছবি নির্বাচন করুন (মোবাইল ক্যামেরা বা গ্যালারি থেকে)।</small>
            </div>
            <div style="min-width:210px">
              <label>Auto Student ID (অটো আইডি) *</label>
              <div style="display:flex;gap:6px">
                <input id="ssAddUid" name="studentUid" value="${esc(this.draftUid || d.nextSuggestedId)}" required style="font-weight:700;color:#0B1F3A;background:#FFF">
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.refreshNextId()" title="নতুন অটো আইডি">↻ Auto</button>
              </div>
            </div>
          </div>

          ${this.secHead('1', 'প্রাতিষ্ঠানিক তথ্য (Academic Information)')}
          <div class="ec-grid">
            <div>
              <label>Academic Year / Session *</label>
              <select id="ssAddSession" name="sessionYear" onchange="EduCoreStudentSuite.onSessionChange(this.value)">
                ${sessions.map(y => `<option value="${esc(y)}" ${activeSes===y?'selected':''}>${esc(y)}</option>`).join('')}
              </select>
            </div>
            <div><label>Class (শ্রেণি) *</label><select name="className">${classes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div><label>Section (শাখা)</label><select name="section">${sections.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></div>
            <div><label>Shift (শিফট)</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}">${esc(sh)}</option>`).join('')}</select></div>
            <div><label>Group (বিভাগ)</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
            <div><label>Roll No (রোল নম্বর) *</label><input name="roll" type="number" min="1" required value="1"></div>
            <div><label>Admission Date (ভর্তির তারিখ)</label><input name="admissionDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
            <div><label>Board / School Reg No</label><input name="regNo" placeholder="Optional"></div>
          </div>

          ${this.secHead('2', 'শিক্ষার্থীর ব্যক্তিগত তথ্য (Personal Details EN / বাংলা)')}
          <div class="ec-grid">
            <div><label>Student Name (English) *</label><input name="name" required placeholder="Full Name in English"></div>
            <div><label>শিক্ষার্থীর নাম (বাংলা)</label><input name="nameBn" placeholder="বাংলায় পূর্ণ নাম"></div>
            <div><label>Date of Birth (জন্ম তারিখ)</label><input name="dob" type="date"></div>
            <div><label>Gender (লিঙ্গ)</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>Blood Group (রক্তের গ্রুপ)</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></div>
            <div><label>Religion (ধর্ম)</label><select name="religion"><option>Islam</option><option>Hindu</option><option>Christian</option><option>Buddhist</option><option>Other</option></select></div>
            <div><label>Category / Quota (ক্যাটাগরি)</label><select name="category">${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div><label>Nationality (জাতীয়তা)</label><input name="nationality" value="Bangladeshi"></div>
            <div><label>Birth Reg / NID No (জন্ম নিবন্ধন)</label><input name="birthRegNo" placeholder="17-digit Birth Reg No"></div>
          </div>

          ${this.secHead('3', 'পিতার তথ্য (Father Information)')}
          <div class="ec-grid">
            <div><label>Father Name (English)</label><input name="fatherName" placeholder="Father's Name"></div>
            <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn" placeholder="পিতার নাম বাংলায়"></div>
            <div><label>Father NID (পিতার NID)</label><input name="fatherNid" placeholder="NID Number"></div>
            <div><label>Father DOB (জন্ম তারিখ)</label><input name="fatherDob" type="date"></div>
            <div><label>Occupation (পেশা EN)</label><input name="fatherOccupation" placeholder="e.g. Teacher / Business"></div>
            <div><label>পিতার পেশা (বাংলা)</label><input name="fatherOccupationBn" placeholder="যেমন: ব্যবসা / চাকরি"></div>
            <div><label>Father Mobile</label><input name="fatherPhone" type="tel" placeholder="017..."></div>
            <div><label>Father Monthly Income (৳)</label><input name="fatherIncome" type="number" value="15000"></div>
          </div>

          ${this.secHead('4', 'মাতার তথ্য (Mother Information)')}
          <div class="ec-grid">
            <div><label>Mother Name (English)</label><input name="motherName" placeholder="Mother's Name"></div>
            <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn" placeholder="মাতার নাম বাংলায়"></div>
            <div><label>Mother NID (মাতার NID)</label><input name="motherNid" placeholder="NID Number"></div>
            <div><label>Mother DOB (জন্ম তারিখ)</label><input name="motherDob" type="date"></div>
            <div><label>Occupation (পেশা EN)</label><input name="motherOccupation" placeholder="e.g. Homemaker"></div>
            <div><label>মাতার পেশা (বাংলা)</label><input name="motherOccupationBn" placeholder="যেমন: গৃহিণী"></div>
            <div><label>Mother Mobile</label><input name="motherPhone" type="tel" placeholder="017..."></div>
            <div><label>Mother Monthly Income (৳)</label><input name="motherIncome" type="number" value="0"></div>
          </div>

          ${this.secHead('5', 'অভিভাবক ও ঠিকানা (Guardian & Address)')}
          <div class="ec-grid">
            <div><label>Guardian Name (অভিভাবক)</label><input name="guardianName" placeholder="If different from father"></div>
            <div><label>Guardian Mobile (অভিভাবকের মোবাইল) *</label><input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX"></div>
            <div><label>Emergency Contact (জরুরি নম্বর)</label><input name="emergencyPhone" type="tel"></div>
            <div><label>Guardian Monthly Income (৳)</label><input name="guardianIncome" type="number" value="15000"></div>
            <div><label>গ্রাম / মহল্লা (বাংলা)</label><input name="villageBn" placeholder="গ্রাম"></div>
            <div><label>পোস্ট অফিস (বাংলা)</label><input name="postOfficeBn" placeholder="পোস্ট অফিস"></div>
            <div><label>Upazila / Thana (উপজেলা)</label><input name="upazila" placeholder="Upazila"></div>
            <div><label>District (জেলা)</label><input name="district" placeholder="District"></div>
            <div><label>Present Address (বর্তমান ঠিকানা)</label><input id="ssAddPres" name="presentAddress" placeholder="House, Road, Village"></div>
            <div><label>Permanent Address (স্থায়ী ঠিকানা)</label><input id="ssAddPerm" name="permanentAddress" placeholder="Permanent Address"></div>
            <div><label>Previous Institution (পূর্ববর্তী প্রতিষ্ঠান)</label><input name="previousInstitution" placeholder="Optional"></div>
          </div>

          <div style="margin-top:8px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button class="btn btn-primary" type="submit" style="padding:10px 22px">Save Student Admission</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ssAddPerm').value=document.getElementById('ssAddPres').value">Same as Present Address</button>
          </div>
        </form>
      </div>`;
  },

  // 2. UPDATE STUDENT BASIC INFO (Bulk Inline Grid with Search & Student ID)
  renderBasicUpdate() {
    const { esc } = window.EC;
    const q = this.basicSearch.trim().toLowerCase();
    const list = this.data.students.filter(s => !q || String(s.name).toLowerCase().includes(q) || String(s.student_uid).toLowerCase().includes(q) || String(s.roll).includes(q));
    return `
      ${this.banner('Update Student Basic Info', 'দ্রুত আইডি, নাম, রোল, শাখা, শিফট, বিভাগ ও মোবাইল নম্বর আপডেট করুন', `${list.length} loaded`)}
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

  // 3. STUDENT PROFILE UPDATE (Full Bilingual + Photo + Quick Search)
  renderProfileUpdate() {
    const { esc } = window.EC;
    const pq = this.profSearch.trim().toLowerCase();
    const list = this.data.students.filter(s => !pq || String(s.name).toLowerCase().includes(pq) || String(s.student_uid).toLowerCase().includes(pq) || String(s.roll).includes(pq) || String(s.guardian_phone).includes(pq));
    if ((!this.editId || !list.some(x => x.id === this.editId)) && list.length) {
      this.editId = list[0].id;
      this.editPhoto = '';
    }
    const s = list.find(x => x.id === this.editId);

    return `
      ${this.banner('Student Profile Update (পূর্ণাঙ্গ প্রোফাইল আপডেট)', 'শিক্ষার্থী, পিতা-মাতা (NID/পেশা/আয়), ঠিকানা ও ছবি আপডেট করুন')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div class="ec-grid" style="margin-bottom:0">
          <div>
            <label>Quick Search Student</label>
            <input placeholder="নাম, Student ID, রোল বা মোবাইল..." value="${esc(this.profSearch)}" oninput="EduCoreStudentSuite.profSearch=this.value;window.EC.renderApp()">
          </div>
          <div>
            <label>Select Student to Edit (${list.length} found)</label>
            <select onchange="EduCoreStudentSuite.editId=this.value;EduCoreStudentSuite.editPhoto='';window.EC.renderApp()">
              ${list.map(x => `<option value="${x.id}" ${x.id===this.editId?'selected':''}>[${esc(x.student_uid)}] #${x.roll} — ${esc(x.name)} (${esc(x.class_name)})</option>`).join('') || '<option value="">No student found</option>'}
            </select>
          </div>
        </div>
      </div>
      ${s ? `<div class="ec-card">
        <form onsubmit="EduCoreStudentSuite.saveProfile(event,'${s.id}')">
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:14px;flex-wrap:wrap;background:#F8FAFC;padding:12px;border-radius:7px;border:1px solid #E2E8F0">
            <img src="${this.editPhoto || s.photo_url || '/logo.svg'}" style="width:76px;height:88px;object-fit:cover;border:2px solid #0B1F3A;border-radius:6px;background:#FFF">
            <div>
              <label>Update Photo (নতুন ছবি)</label>
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickEditPhoto(event)">
            </div>
            <div style="min-width:190px">
              <label>Student ID</label>
              <input name="studentUid" value="${esc(s.student_uid)}" required style="font-weight:700">
            </div>
          </div>

          ${this.secHead('1', 'প্রাতিষ্ঠানিক ও ব্যক্তিগত তথ্য')}
          <div class="ec-grid">
            <div><label>Name (EN) *</label><input name="name" value="${esc(s.name)}" required></div>
            <div><label>নাম (বাংলা)</label><input name="nameBn" value="${esc(s.name_bn)}"></div>
            <div><label>Reg No</label><input name="regNo" value="${esc(s.reg_no)}"></div>
            <div><label>Class *</label><input name="className" value="${esc(s.class_name)}" required></div>
            <div><label>Section</label><input name="section" value="${esc(s.section)}"></div>
            <div><label>Shift</label><input name="shift" value="${esc(s.shift)}"></div>
            <div><label>Group</label><input name="groupName" value="${esc(s.group_name)}"></div>
            <div><label>Roll *</label><input name="roll" type="number" value="${s.roll}" required></div>
            <div><label>Session</label><input name="sessionYear" value="${esc(s.session_year)}"></div>
            <div><label>DOB</label><input name="dob" type="date" value="${esc(s.dob)}"></div>
            <div><label>Admission Date</label><input name="admissionDate" type="date" value="${esc(s.admission_date)}"></div>
            <div><label>Gender</label><select name="gender"><option ${s.gender==='Male'?'selected':''}>Male</option><option ${s.gender==='Female'?'selected':''}>Female</option></select></div>
            <div><label>Religion</label><input name="religion" value="${esc(s.religion||'Islam')}"></div>
            <div><label>Category</label><input name="category" value="${esc(s.category||'General')}"></div>
            <div><label>Nationality</label><input name="nationality" value="${esc(s.nationality||'Bangladeshi')}"></div>
            <div><label>Blood Group</label><input name="bloodGroup" value="${esc(s.blood_group)}"></div>
            <div><label>Birth Reg / NID</label><input name="birthRegNo" value="${esc(s.birth_reg_no)}"></div>
            <div><label>Status</label><select name="status"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></div>
          </div>

          ${this.secHead('2', 'পিতার তথ্য (Father Details)')}
          <div class="ec-grid">
            <div><label>Father Name (EN)</label><input name="fatherName" value="${esc(s.father_name)}"></div>
            <div><label>পিতার নাম (বাংলা)</label><input name="fatherNameBn" value="${esc(s.father_name_bn)}"></div>
            <div><label>Father NID</label><input name="fatherNid" value="${esc(s.father_nid)}"></div>
            <div><label>Father DOB</label><input name="fatherDob" type="date" value="${esc(s.father_dob)}"></div>
            <div><label>Father Occupation (EN)</label><input name="fatherOccupation" value="${esc(s.father_occupation)}"></div>
            <div><label>পিতার পেশা (বাংলা)</label><input name="fatherOccupationBn" value="${esc(s.father_occupation_bn)}"></div>
            <div><label>Father Mobile</label><input name="fatherPhone" value="${esc(s.father_phone)}"></div>
            <div><label>Father Income (৳)</label><input name="fatherIncome" type="number" value="${s.father_income||0}"></div>
          </div>

          ${this.secHead('3', 'মাতার তথ্য (Mother Details)')}
          <div class="ec-grid">
            <div><label>Mother Name (EN)</label><input name="motherName" value="${esc(s.mother_name)}"></div>
            <div><label>মাতার নাম (বাংলা)</label><input name="motherNameBn" value="${esc(s.mother_name_bn)}"></div>
            <div><label>Mother NID</label><input name="motherNid" value="${esc(s.mother_nid)}"></div>
            <div><label>Mother DOB</label><input name="motherDob" type="date" value="${esc(s.mother_dob)}"></div>
            <div><label>Mother Occupation (EN)</label><input name="motherOccupation" value="${esc(s.mother_occupation)}"></div>
            <div><label>মাতার পেশা (বাংলা)</label><input name="motherOccupationBn" value="${esc(s.mother_occupation_bn)}"></div>
            <div><label>Mother Mobile</label><input name="motherPhone" value="${esc(s.mother_phone)}"></div>
            <div><label>Mother Income (৳)</label><input name="motherIncome" type="number" value="${s.mother_income||0}"></div>
          </div>

          ${this.secHead('4', 'অভিভাবক ও ঠিকানা')}
          <div class="ec-grid">
            <div><label>Guardian Name</label><input name="guardianName" value="${esc(s.guardian_name)}"></div>
            <div><label>Guardian Mobile *</label><input name="guardianPhone" value="${esc(s.guardian_phone)}" required></div>
            <div><label>Emergency Phone</label><input name="emergencyPhone" value="${esc(s.emergency_phone)}"></div>
            <div><label>Guardian Income (৳)</label><input name="guardianIncome" type="number" value="${s.guardian_income||0}"></div>
            <div><label>গ্রাম (বাংলা)</label><input name="villageBn" value="${esc(s.village_bn)}"></div>
            <div><label>পোস্ট অফিস (বাংলা)</label><input name="postOfficeBn" value="${esc(s.post_office_bn)}"></div>
            <div><label>Upazila</label><input name="upazila" value="${esc(s.upazila)}"></div>
            <div><label>District</label><input name="district" value="${esc(s.district)}"></div>
            <div><label>Present Address</label><input name="presentAddress" value="${esc(s.present_address)}"></div>
            <div><label>Permanent Address</label><input name="permanentAddress" value="${esc(s.permanent_address)}"></div>
            <div><label>Previous Institution</label><input name="previousInstitution" value="${esc(s.previous_institution)}"></div>
          </div>
          <button class="btn btn-primary" style="margin-top:8px">Update Full Profile</button>
        </form>
      </div>` : ''}`;
  },

  // 4. UPLOAD EXCEL FILE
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
            ${this.csvPreview.slice(0, 20).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.className)}</td><td>${esc(r.section)}</td><td>${r.roll}</td><td>${esc(r.sessionYear||'2026')}</td><td>${esc(r.guardianPhone)}</td><td>${esc(r.fatherName)}</td></tr>`).join('')}
          </tbody></table></div>
          <button class="btn btn-primary" onclick="EduCoreStudentSuite.uploadParsedCsv()">Confirm & Import ${this.csvPreview.length} Students</button>` : '<small style="color:var(--ec-muted)">Upload a CSV file exported from Excel to preview before importing. (Student ID blank থাকলে সাল অনুযায়ী অটো তৈরি হবে)</small>'}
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
          <small style="color:var(--ec-muted)">${esc(s.student_uid)} • ${esc(s.class_name)} • Roll ${s.roll}</small>
          <input type="file" accept="image/*" style="margin-top:8px;font-size:11px" onchange="EduCoreStudentSuite.uploadRowPhoto(event,'${s.id}')">
        </div>`).join('')}
      </div>`;
  },

  // 6. MIGRATE STUDENT
  renderMigrate() {
    const d = this.data, list = d.students, { esc } = window.EC;
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027', '2028']);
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

  // 7. PROTECTED SAFE DELETE + SCHOOL TRASH RECOVERY + AUTO BACKUP VAULT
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
        <div class="ec-card" style="border-left:4px solid #B91C1C;background:#FFFDFD">
          <h4 style="color:#991B1B;margin-bottom:6px">নিরাপদ ডিলিট সিস্টেম (দুই ধাপ নিরাপত্তা)</h4>
          <p style="font-size:12.5px;color:#526075;margin-bottom:12px">ভুল করে কোনো শিক্ষার্থী যেন ডিলিট না হয়, সেজন্য কারণ লেখা এবং কনফার্মেশন বক্সে <b>DELETE</b> লেখা বাধ্যতামূলক। ডিলিট করার আগে অটো ব্যাকআপ নেওয়া হবে এবং তথ্য Trash ভল্টে সংরক্ষিত থাকবে।</p>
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
            </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:18px">Trash ভল্ট খালি — কোনো ডিলিটকৃত শিক্ষার্থী নেই।</td></tr>'}
          </tbody></table></div>
        </div>`;
    } else {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>Automatic Student Backups</h3><small style="color:var(--ec-muted)">সিস্টেম প্রতিদিন স্বয়ংক্রিয়ভাবে এবং ডিলিট/মাইগ্রেশনের আগে ব্যাকআপ রাখে (সর্বশেষ ২০টি স্ন্যাপশট)।</small></div>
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
      ${this.banner('Data Protection, Safe Delete & Auto Backup', 'কোনো ডেটা স্থায়ীভাবে নষ্ট হবে না — স্কুল থেকেই রিস্টোর ও অটো ব্যাকআপ ডাউনলোড করা যাবে', `${delList.length} in Trash • ${backups.length} Backups`, '#FEF2F2', '#FECACA')}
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
      ${list.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.pickedIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOne('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${s.roll}</td><td>${esc(s.session_year||'2026')}</td><td>${esc(s.guardian_phone)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:16px">No students match filter.</td></tr>'}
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
  async pickEditPhoto(e) { const f = e.target.files[0]; if (!f) return; this.editPhoto = await this.compressPhoto(f); window.EC.renderApp(); },
  async uploadRowPhoto(e, id) { const f = e.target.files[0]; if (!f) return; const photoUrl = await this.compressPhoto(f); await window.EC.api('/api/student-suite/photo/' + id, { method: 'PATCH', body: JSON.stringify({ photoUrl }) }); this.toast('Photo updated!'); await this.loadList(); window.EC.renderApp(); },
  async reloadList() { await this.loadList(); window.EC.renderApp(); },
  async reloadReports() { await this.loadReports(); window.EC.renderApp(); },

  async onSessionChange(val) {
    this.selectedSession = val;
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
        body: JSON.stringify({ sessionName: fd.get('sessionName'), makeCurrent: fd.has('makeCurrent') })
      });
      this.selectedSession = r.sessionName;
      this.draftUid = r.nextId;
      this.showYearBox = false;
      this.toast(`নতুন সেশন ${r.sessionName} যুক্ত হয়েছে! ID: ${r.nextId}`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveNewStudent(e) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.addPhoto };
    try {
      const r = await window.EC.api('/api/student-suite/add', { method: 'POST', body: JSON.stringify(body) });
      this.addPhoto = '';
      this.draftUid = '';
      this.toast(`শিক্ষার্থী যুক্ত হয়েছে! Student ID: ${r.uid}`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveBasicBulk() {
    try {
      await window.EC.api('/api/student-suite/bulk-basic-update', { method: 'POST', body: JSON.stringify({ rows: this.data.students }) });
      this.toast('সকল তথ্য আপডেট হয়েছে!');
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveProfile(e, id) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.editPhoto };
    try {
      await window.EC.api('/api/student-suite/profile/' + id, { method: 'PATCH', body: JSON.stringify(body) });
      this.editPhoto = '';
      this.toast('পূর্ণাঙ্গ প্রোফাইল আপডেট হয়েছে!');
      await this.loadList();
      window.EC.renderApp();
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
      this.csvPreview = [];
      this.toast(`সফলভাবে ${r.imported} জন শিক্ষার্থী ইম্পোর্ট হয়েছে!`);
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
      this.pickedIds = [];
      this.toast('সফলভাবে মাইগ্রেশন সম্পন্ন হয়েছে!');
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
      this.toast(`${r.deleted} জন শিক্ষার্থী নিরাপদে Trash ভল্টে সরানো হয়েছে!`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreOne(id) {
    try {
      await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: [id] }) });
      this.toast('শিক্ষার্থী পুনরায় ফিরিয়ে আনা হয়েছে!');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreBulk() {
    if (!this.trashIds.length) return this.toast('পুনরুদ্ধারের জন্য শিক্ষার্থী নির্বাচন করুন', 'err');
    try {
      const r = await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: this.trashIds }) });
      this.trashIds = [];
      this.toast(`${r.restored} জন শিক্ষার্থী ফিরিয়ে আনা হয়েছে!`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async takeBackupNow() {
    try {
      await window.EC.api('/api/student-suite/backup-now', { method: 'POST' });
      this.toast('নতুন ব্যাকআপ স্ন্যাপশট সংরক্ষিত হয়েছে!');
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
      this.toast('ব্যাকআপ ফাইল ডাউনলোড হয়েছে!');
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
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    const st = this.rep.students.find(x => x.id === f.studentId), t = this.rep.tenant;
    try {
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
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
