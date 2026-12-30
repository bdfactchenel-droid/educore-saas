window.EduCoreSettingsPro = {
  data: null,
  loading: false,
  subTab: 'classes',
  permRole: 'teacher',
  editClassId: null,

  async ensure() {
    if (this.data || this.loading) return;
    this.loading = true;
    try {
      this.data = await EC.api('/api/settings-pro/all');
    } catch (e) {
      this.data = { error: e.message };
    } finally {
      this.loading = false;
      EC.renderApp();
    }
  },

  toast(msg, type = 'ok') {
    if (EC.toast) EC.toast(msg, type);
    else alert(msg);
  },

  async reload(syncApp = false) {
    this.data = await EC.api('/api/settings-pro/all');
    if (syncApp && EC.refreshData) await EC.refreshData();
    else EC.renderApp();
  },

  banner(title, sub, rightHtml = '') {
    const e = EC.esc;
    return `<div class="ec-card" style="background:linear-gradient(120deg,#FFFFFF 0%,var(--ec-side-active) 100%);border:1px solid var(--ec-border);border-left:4px solid var(--ec-navy);border-radius:0 0 14px 0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:15px 20px">
      <div>
        <h3 style="margin:0;font-size:17.5px;color:var(--ec-plum-ink)">${e(title)}</h3>
        <small style="color:var(--ec-muted)">${e(sub)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${rightHtml}</div>
    </div>`;
  },

  render(tab) {
    if (!this.data) {
      this.ensure();
      return `<div class="ec-card" style="padding:28px;text-align:center"><b>Loading Settings Engine...</b><div style="font-size:12px;color:var(--ec-muted);margin-top:4px">প্রতিষ্ঠানের মাস্টার সেটিংস লোড হচ্ছে</div></div>`;
    }
    if (this.data.error) {
      return `<div class="ec-card" style="border-left:4px solid var(--ec-danger)"><b>Settings Engine Notice:</b> ${EC.esc(this.data.error)}<div style="margin-top:8px"><button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.data=null;EduCoreSettingsPro.ensure()">Retry</button></div></div>`;
    }

    if (tab === 'cfg_institution') return this.viewInstitution();
    if (tab === 'cfg_classes') return this.viewClasses();
    if (tab === 'cfg_sections') return this.viewSections();
    if (tab === 'cfg_common') return this.viewCommon();
    if (tab === 'cfg_staff_setup') return this.viewStaffSetup();
    if (tab === 'cfg_fee_setup') return this.viewFeeSetup();
    if (tab === 'cfg_exam_setup') return this.viewExamSetup();
    if (tab === 'cfg_calendar') return this.viewCalendar();
    if (tab === 'cfg_messaging') return this.viewMessaging();
    if (tab === 'cfg_security') return this.viewSecurity();
    return this.viewCommon();
  },

  viewInstitution() {
    const t = this.data.tenant || {};
    const e = EC.esc;
    return `
      ${this.banner('Institution Profile & Branding (প্রতিষ্ঠানের মূল তথ্য)', 'এই তথ্যগুলো ওয়েবসাইট, আইডি কার্ড, মার্কশিট ও প্রত্যয়নপত্রে স্বয়ংক্রিয়ভাবে ব্যবহৃত হয়', `<a class="btn btn-outline btn-sm" target="_blank" href="/s/${e(t.subdomain)}">Public Site ↗</a>`)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.saveInstitution(event)">
          <div class="ec-grid">
            <div><label>Institution Name (প্রতিষ্ঠানের নাম)</label><input name="name" value="${e(t.name)}" required></div>
            <div><label>EIIN Number (ইআইআইএন)</label><input name="eiin" value="${e(t.eiin || '')}" placeholder="e.g. 108245"></div>
            <div><label>Official Phone (ফোন)</label><input name="phone" value="${e(t.phone || '')}" placeholder="017..."></div>
            <div><label>Brand Theme Color (থিম কালার)</label><input name="brandColor" type="color" value="${e(t.brand_color || '#68246D')}"></div>
          </div>
          <div class="ec-grid">
            <div><label>Address (ঠিকানা)</label><input name="address" value="${e(t.address || '')}" placeholder="Upazila, District"></div>
            <div><label>Motto / Slogan (মূলমন্ত্র)</label><input name="motto" value="${e(t.motto || '')}"></div>
            <div><label>Principal / Head Name (অধ্যক্ষ / প্রধান শিক্ষক)</label><input name="principalName" value="${e(t.principal_name || '')}"></div>
          </div>
          <div style="margin-bottom:12px">
            <label>Principal's Message (অধ্যক্ষের বাণী)</label>
            <textarea name="principalMsg" rows="3">${e(t.principal_msg || '')}</textarea>
          </div>
          <button class="btn btn-primary">Save Institution Info</button>
        </form>
      </div>`;
  },

  renderClassesTableHtml() {
    const d = this.data, e = EC.esc;
    return `
      <form onsubmit="EduCoreSettingsPro.addItem(event,'classes')" class="ec-grid" style="align-items:end">
        <div><label>Class Name (শ্রেণি) *</label><input name="className" placeholder="e.g. SIX, Class 6, HSC 1st Year" required></div>
        <div><label>Numeric Code</label><input name="numericCode" placeholder="e.g. 6"></div>
        <div><label>Sort Order</label><input name="sortOrder" type="number" value="${d.classes.length + 1}"></div>
        <div><button class="btn btn-primary" style="width:100%">+ Add Class</button></div>
      </form>
      <div class="ec-table-wrap"><table><thead><tr><th>Order</th><th>Class Name</th><th>Code</th><th>Actions</th></tr></thead>
      <tbody>${d.classes.map(x => {
        if (this.editClassId === x.id) {
          return `<tr>
            <td colspan="4">
              <form onsubmit="EduCoreSettingsPro.saveClassEdit(event,'${x.id}')" class="ec-grid" style="align-items:end;margin:0">
                <div><label>Order</label><input name="sortOrder" type="number" value="${Number(x.sort_order || 1)}" required></div>
                <div><label>Class Name</label><input name="className" value="${e(x.class_name)}" required></div>
                <div><label>Code</label><input name="numericCode" value="${e(x.numeric_code || '')}"></div>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-success btn-sm" style="flex:1">Save</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.editClassId=null;EC.renderApp()">Cancel</button>
                </div>
              </form>
            </td>
          </tr>`;
        }
        return `<tr>
          <td>${x.sort_order}</td>
          <td><b>${e(x.class_name)}</b></td>
          <td>${e(x.numeric_code || '-')}</td>
          <td style="display:flex;gap:6px">
            <button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.editClassId='${x.id}';EC.renderApp()">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('classes','${x.id}')">Delete</button>
          </td>
        </tr>`;
      }).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No classes configured yet. Click "Load Default Classes" or add manually.</td></tr>'}</tbody></table></div>`;
  },

  viewClasses() {
    return `
      ${this.banner('Add & Manage Classes (শ্রেণি সেটআপ)', 'এখানে সেট করা ক্লাসগুলো ভর্তি, সাবজেক্ট সেটআপ, রুটিন ও পরীক্ষার ড্রপডাউনে স্বয়ংক্রিয়ভাবে দেখাবে', `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaultClasses()">+ Load Default Classes (SIX–TEN)</button>`)}
      <div class="ec-card">${this.renderClassesTableHtml()}</div>`;
  },

  viewSections() {
    const d = this.data, e = EC.esc;
    return `
      ${this.banner('Add & Manage Sections (শাখা সেটআপ)', 'প্রতিষ্ঠানের সকল শাখা (A, B, C বা বাংলা নাম) এখান থেকে যোগ ও নিয়ন্ত্রণ করুন', `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaultSections()">+ Load Default Sections (A, B, C, D)</button>`)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'sections')" class="ec-grid" style="align-items:end">
          <div><label>Section Name (শাখা) *</label><input name="sectionName" placeholder="e.g. A, B, C, Padma" required></div>
          <div><button class="btn btn-primary">+ Add Section</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Section Name</th><th>Action</th></tr></thead>
        <tbody>${d.sections.map((x, idx) => `<tr><td>${idx + 1}</td><td><b>${e(x.section_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('sections','${x.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--ec-muted)">No sections added yet. Click "Load Default Sections" above or add manually.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewCommon() {
    const d = this.data, e = EC.esc;
    const tabs = [
      ['classes', `Classes (${d.classes.length})`],
      ['sections', `Sections (${d.sections.length})`],
      ['shifts', `Shifts (${d.shifts.length})`],
      ['groups', `Groups (${d.groups.length})`],
      ['categories', `Categories (${d.categories.length})`],
      ['sessions', `Academic Sessions (${d.sessions.length})`]
    ];
    let body = '';

    if (this.subTab === 'classes') {
      body = this.renderClassesTableHtml();
    } else if (this.subTab === 'sections') {
      body = `
        <form onsubmit="EduCoreSettingsPro.addItem(event,'sections')" class="ec-grid" style="align-items:end">
          <div><label>Section Name (শাখা)</label><input name="sectionName" placeholder="e.g. A, B, Padma" required></div>
          <div><button class="btn btn-primary">+ Add Section</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Section Name</th><th>Action</th></tr></thead>
        <tbody>${d.sections.map(x => `<tr><td><b>${e(x.section_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('sections','${x.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">No sections added yet.</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'shifts') {
      body = `
        <form onsubmit="EduCoreSettingsPro.addItem(event,'shifts')" class="ec-grid" style="align-items:end">
          <div><label>Shift Name (শিফট)</label><input name="shiftName" placeholder="Morning / Day" required></div>
          <div><label>Start Time</label><input name="startTime" placeholder="07:30 AM"></div>
          <div><label>End Time</label><input name="endTime" placeholder="12:00 PM"></div>
          <div><button class="btn btn-primary" style="width:100%">+ Add Shift</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Shift</th><th>Time</th><th>Action</th></tr></thead>
        <tbody>${d.shifts.map(x => `<tr><td><b>${e(x.shift_name)}</b></td><td>${e(x.start_time)} - ${e(x.end_time)}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('shifts','${x.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--ec-muted)">No shifts added yet.</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'groups') {
      body = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px">
          <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaultGroups()">+ Load Default Groups (General, Science, Humanities, Business Studies)</button>
        </div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'groups')" class="ec-grid" style="align-items:end">
          <div><label>Group Name (বিভাগ)</label><input name="groupName" placeholder="Science / Humanities / Business Studies" required></div>
          <div><button class="btn btn-primary">+ Add Group</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Group Name</th><th>Action</th></tr></thead>
        <tbody>${d.groups.map(x => `<tr><td><b>${e(x.group_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('groups','${x.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">No groups added yet.</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'categories') {
      body = `
        <form onsubmit="EduCoreSettingsPro.addItem(event,'categories')" class="ec-grid" style="align-items:end">
          <div><label>Student Category (ক্যাটাগরি)</label><input name="categoryName" placeholder="Regular / Scholarship / Stipend / Residential" required></div>
          <div><button class="btn btn-primary">+ Add Category</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Category Name</th><th>Action</th></tr></thead>
        <tbody>${d.categories.map(x => `<tr><td><b>${e(x.category_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('categories','${x.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">No categories added yet.</td></tr>'}</tbody></table></div>`;
    } else {
      body = `
        <form onsubmit="EduCoreSettingsPro.addSession(event)" class="ec-grid" style="align-items:end">
          <div><label>Academic Year / Session (শিক্ষাবর্ষ/সাল)</label><input name="sessionName" placeholder="e.g. 2027 or 2026-2027" required></div>
          <div><label>Section / Level Label (ঐচ্ছিক)</label><input name="sectionLabel" placeholder="e.g. School / Inter 1st Year"></div>
          <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent" checked> Set as Active Session</label></div>
          <div><button class="btn btn-primary" style="width:100%">+ Create Session</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Session Name</th><th>Label</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${d.sessions.map(s => `<tr><td><b>${e(s.session_name)}</b></td><td>${e(s.section_label || '-')}</td><td><span class="badge ${Number(s.is_current)===1?'badge-ok':'badge-warn'}">${Number(s.is_current)===1?'Active':'Inactive'}</span></td><td style="display:flex;gap:6px"><button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.activateSession('${s.id}')">${Number(s.is_current)===1?'Turn Off':'Activate'}</button><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delSession('${s.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No sessions found.</td></tr>'}</tbody></table></div>`;
    }

    return `
      ${this.banner('Common Academic Settings (মাস্টার সেটিংস)', 'শ্রেণি, শাখা, শিফট, বিভাগ, ক্যাটাগরি ও নতুন একাডেমিক সেশন এখান থেকে নিয়ন্ত্রণ করুন')}
      <div class="ec-card">
        <div class="tabs-bar">${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab===k?'btn-primary':'btn-outline'}" onclick="EduCoreSettingsPro.subTab='${k}';EC.renderApp()">${lbl}</button>`).join('')}</div>
        ${body}
      </div>`;
  },

  viewStaffSetup() {
    const d = this.data, e = EC.esc;
    const clsOpts = (d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']).map(c => `<option value="${e(c)}">${e(c)}</option>`).join('');
    const secOpts = (d.sections.length ? d.sections.map(s => s.section_name) : ['A', 'B', 'C']).map(s => `<option value="${e(s)}">${e(s)}</option>`).join('');
    const staffOpts = d.staff.map(s => `<option value="${e(s.name)}">${e(s.name)} (${e(s.designation)})</option>`).join('');

    return `
      ${this.banner('Staff, Periods & Class Teacher Setup', 'বিভাগ, পদবি, ক্লাস পিরিয়ড ও শ্রেণি শিক্ষক নির্ধারণ করুন')}
      <div class="ec-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="ec-card">
          <h3 style="margin-bottom:10px">Departments (বিভাগসমূহ)</h3>
          <form onsubmit="EduCoreSettingsPro.addItem(event,'departments')" style="display:flex;gap:8px;margin-bottom:10px">
            <input name="name" placeholder="e.g. Science, Administration" required>
            <button class="btn btn-primary btn-sm">Add</button>
          </form>
          <div class="ec-table-wrap"><table><tbody>${d.departments.map(x => `<tr><td><b>${e(x.name)}</b></td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('departments','${x.id}')">Del</button></td></tr>`).join('') || '<tr><td style="color:var(--ec-muted)">No departments yet.</td></tr>'}</tbody></table></div>
        </div>

        <div class="ec-card">
          <h3 style="margin-bottom:10px">Designations (পদবিসমূহ)</h3>
          <form onsubmit="EduCoreSettingsPro.addItem(event,'designations')" style="display:flex;gap:8px;margin-bottom:10px">
            <input name="title" placeholder="e.g. Senior Teacher, Lecturer" required>
            <input name="department" placeholder="Dept (optional)">
            <button class="btn btn-primary btn-sm">Add</button>
          </form>
          <div class="ec-table-wrap"><table><tbody>${d.designations.map(x => `<tr><td><b>${e(x.title)}</b> <small style="color:var(--ec-muted)">${e(x.department)}</small></td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('designations','${x.id}')">Del</button></td></tr>`).join('') || '<tr><td style="color:var(--ec-muted)">No designations yet.</td></tr>'}</tbody></table></div>
        </div>
      </div>

      <div class="ec-card">
        <h3 style="margin-bottom:10px">Class Periods / Bell Schedule (পিরিয়ড সময়সূচি)</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'periods')" class="ec-grid" style="align-items:end">
          <div><label>Period Name</label><input name="periodName" placeholder="1st Period / Tiffin Break" required></div>
          <div><label>Start Time</label><input name="startTime" placeholder="09:00 AM" required></div>
          <div><label>End Time</label><input name="endTime" placeholder="09:45 AM" required></div>
          <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="isBreak"> Break / Tiffin</label></div>
          <div><button class="btn btn-primary" style="width:100%">+ Add Period</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Period</th><th>Time</th><th>Type</th><th>Action</th></tr></thead>
        <tbody>${d.periods.map(p => `<tr><td><b>${e(p.period_name)}</b></td><td>${e(p.start_time)} - ${e(p.end_time)}</td><td><span class="badge ${p.is_break?'badge-warn':'badge-ok'}">${p.is_break?'Break':'Class'}</span></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('periods','${p.id}')">Del</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No periods configured.</td></tr>'}</tbody></table></div>
      </div>

      <div class="ec-card">
        <h3 style="margin-bottom:10px">Class Teacher Assign (শ্রেণি শিক্ষক নির্ধারণ)</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'class_teachers')" class="ec-grid" style="align-items:end">
          <div><label>Class</label><select name="className">${clsOpts}</select></div>
          <div><label>Section</label><select name="sectionName">${secOpts}</select></div>
          <div><label>Teacher</label>${d.staff.length ? `<select name="teacherName">${staffOpts}</select>` : `<input name="teacherName" placeholder="Teacher Name" required>`}</div>
          <div><label>Phone</label><input name="phone" placeholder="017..."></div>
          <div><button class="btn btn-primary" style="width:100%">Assign Teacher</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Class</th><th>Section</th><th>Class Teacher</th><th>Phone</th><th>Action</th></tr></thead>
        <tbody>${d.classTeachers.map(ct => `<tr><td><b>${e(ct.class_name)}</b></td><td>${e(ct.section_name)}</td><td>${e(ct.teacher_name)}</td><td>${e(ct.phone || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('class_teachers','${ct.id}')">Remove</button></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">No class teachers assigned yet.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewFeeSetup() {
    const d = this.data, e = EC.esc;
    const clsOpts = (d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']).map(c => `<option value="${e(c)}">${e(c)}</option>`).join('');
    return `
      ${this.banner('Class-wise Fee Structure (ফি সেটিংস ও কাঠামো)', 'প্রতিটি শ্রেণির মাসিক বেতন, ভর্তি ফি, পরীক্ষার ফি ও অন্যান্য খাত নির্ধারণ করুন')}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'fee_structures')" class="ec-grid" style="align-items:end">
          <div><label>Class</label><select name="className">${clsOpts}</select></div>
          <div><label>Fee Head (ফি-এর খাত)</label><input name="feeHead" placeholder="Tuition Fee / Exam Fee / Session Fee" required></div>
          <div><label>Amount (৳)</label><input name="amount" type="number" min="0" required></div>
          <div><label>Frequency</label><select name="frequency"><option>Monthly</option><option>One-Time</option><option>Yearly</option><option>Per Exam</option></select></div>
          <div><button class="btn btn-primary" style="width:100%">+ Save Fee Rule</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Class</th><th>Fee Head</th><th>Amount</th><th>Frequency</th><th>Action</th></tr></thead>
        <tbody>${d.feeStructures.map(f => `<tr><td><b>${e(f.class_name)}</b></td><td>${e(f.fee_head)}</td><td><b>৳${Number(f.amount).toLocaleString()}</b></td><td><span class="badge badge-ok">${e(f.frequency)}</span></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('fee_structures','${f.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">No fee structures defined yet.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewExamSetup() {
    const d = this.data, t = d.tenant || {}, e = EC.esc;
    return `
      ${this.banner('Exam Publication & Signatures', 'পাবলিক ওয়েবসাইটে ফলাফল প্রকাশ এবং মার্কশিট/প্রবেশপত্রে স্বাক্ষর নিয়ন্ত্রণ করুন', `<span class="badge ${Number(t.result_published)!==0?'badge-ok':'badge-err'}">${Number(t.result_published)!==0?'Results Published':'Results Locked'}</span><button class="btn btn-primary btn-sm" onclick="EduCoreSettingsPro.toggleResultPublish(${Number(t.result_published)!==0?0:1})">${Number(t.result_published)!==0?'Lock Public Results':'Publish Results Now'}</button>`)}

      <div class="ec-card">
        <h3 style="margin-bottom:10px">Report &amp; Admit Card Signatures (স্বাক্ষর সেটআপ)</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'signatures')" class="ec-grid" style="align-items:end">
          <div><label>Role Title (পদবি)</label><select name="roleTitle"><option>Principal / Headmaster</option><option>Class Teacher</option><option>Exam Controller</option><option>Guardian</option></select></div>
          <div><label>Signer Name (স্বাক্ষরকারীর নাম)</label><input name="signerName" placeholder="e.g. Md. Abdul Karim" required></div>
          <div><label>Label on Sheet</label><input name="sigLabel" placeholder="Signature of Principal"></div>
          <div><button class="btn btn-primary" style="width:100%">+ Save Signature</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Role</th><th>Name</th><th>Sheet Label</th><th>Action</th></tr></thead>
        <tbody>${d.signatures.map(s => `<tr><td><b>${e(s.role_title)}</b></td><td>${e(s.signer_name)}</td><td>${e(s.sig_label || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('signatures','${s.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No signatures configured yet.</td></tr>'}</tbody></table></div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h3>Configured Subjects &amp; Mark Structures (${d.structures.length})</h3>
          <button class="btn btn-outline btn-sm" onclick="goTab('suite_subj_setup')">Open Subject Setup →</button>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>Class</th><th>Subject</th><th>Code</th><th>Full Marks</th><th>Pass Marks</th><th>Role</th></tr></thead>
        <tbody>${d.structures.map(st => `<tr><td><b>${e(st.class_name)}</b></td><td>${e(st.subject_name)}</td><td>${e(st.subject_code||'-')}</td><td>${st.total_full_marks}</td><td>${st.total_pass_marks}</td><td><span class="badge badge-ok">${e(st.subject_role)}</span></td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--ec-muted)">No subjects configured yet.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewCalendar() {
    const d = this.data, e = EC.esc;
    return `
      ${this.banner('Academic Calendar & Holidays (একাডেমিক ক্যালেন্ডার)', 'প্রতিষ্ঠানের ছুটি, পরীক্ষা ও বার্ষিক অনুষ্ঠানের সময়সূচি')}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'calendar')" class="ec-grid" style="align-items:end">
          <div><label>Event / Holiday Title</label><input name="title" placeholder="e.g. Eid-ul-Fitr Holiday / Annual Sports" required></div>
          <div><label>Type</label><select name="eventType"><option>Academic</option><option>Holiday</option><option>Examination</option><option>Cultural Event</option></select></div>
          <div><label>Start Date</label><input name="startDate" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div><label>End Date</label><input name="endDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div><button class="btn btn-primary" style="width:100%">+ Add Event</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Action</th></tr></thead>
        <tbody>${d.calendar.map(ev => `<tr><td style="white-space:nowrap"><b>${e(ev.start_date)}</b>${ev.end_date && ev.end_date!==ev.start_date ? ' → ' + e(ev.end_date) : ''}</td><td><span class="badge ${ev.event_type==='Holiday'?'badge-err':(ev.event_type==='Examination'?'badge-warn':'badge-ok')}">${e(ev.event_type)}</span></td><td><b>${e(ev.title)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('calendar','${ev.id}')">Del</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No calendar events added yet.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewMessaging() {
    const d = this.data, t = d.tenant || {}, e = EC.esc;
    const clsOpts = (d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']).map(c => `<option value="${e(c)}">Class: ${e(c)}</option>`).join('');
    return `
      ${this.banner('Bulk Messaging & SMS Broadcast (যোগাযোগ কেন্দ্র)', 'অভিভাবক ও শিক্ষকদের কাছে জরুরি নোটিশ বা ফলাফলের বার্তা পাঠান', `<span class="badge badge-ok">SMS Balance: ${Number(t.sms_balance || 0)}</span>`)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.sendSms(event)">
          <div class="ec-grid">
            <div><label>Target Audience</label><select name="targetGroup"><option>All Students &amp; Guardians</option><option>All Staff</option>${clsOpts}</select></div>
            <div><label>Quick Template</label><select onchange="if(this.value)document.getElementById('smsMsgBox').value=this.value"><option value="">-- Choose Template --</option><option value="প্রিয় অভিভাবক, আগামীকাল বিদ্যালয় যথাসময়ে চলবে।">সাধারণ নোটিশ</option><option value="প্রিয় অভিভাবক, আপনার সন্তানের পরীক্ষার ফলাফল প্রকাশিত হয়েছে। ওয়েবসাইট থেকে ফলাফল দেখুন।">ফলাফল প্রকাশ</option><option value="প্রিয় অভিভাবক, অনুগ্রহ করে চলতি মাসের বেতন পরিশোধ করার জন্য অনুরোধ করা হলো।">বেতন রিমাইন্ডার</option></select></div>
          </div>
          <label>Message Text</label>
          <textarea id="smsMsgBox" name="message" rows="3" required placeholder="বার্তা লিখুন..." oninput="document.getElementById('smsCharCnt').textContent=this.value.length"></textarea>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
            <small style="color:var(--ec-muted)">Characters: <b id="smsCharCnt">0</b></small>
            <button class="btn btn-primary">Send Broadcast</button>
          </div>
        </form>
      </div>
      <div class="ec-card">
        <h3 style="margin-bottom:10px">Recent Broadcast Logs</h3>
        <div class="ec-table-wrap"><table><thead><tr><th>Target</th><th>Message</th><th>Recipients</th><th>Sent By</th></tr></thead>
        <tbody>${d.smsLogs.map(m => `<tr><td><b>${e(m.target_group)}</b></td><td>${e(m.message)}</td><td>${m.recipient_count}</td><td>${e(m.sent_by)}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No messages sent yet.</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewSecurity() {
    const d = this.data, e = EC.esc;
    const roles = ['teacher', 'exam_controller', 'accountant', 'principal', 'student', 'parent'];
    const permKeys = [
      ['view_students', 'View Students'],
      ['edit_students', 'Add / Edit Students'],
      ['mark_attendance', 'Take Attendance'],
      ['enter_marks', 'Enter Exam Marks'],
      ['publish_results', 'Publish / Lock Results'],
      ['collect_fees', 'Collect Fees & Accounts'],
      ['manage_cms', 'Manage Website & Notices'],
      ['export_data', 'Export Reports & Backup']
    ];
    const saved = d.rolePermissions.find(r => r.role_name === this.permRole);
    let perms = {};
    try { perms = saved ? JSON.parse(saved.permissions_json || '{}') : {}; } catch {}

    return `
      ${this.banner('Security R&P — Role & Permission Matrix (অ্যাক্সেস নিয়ন্ত্রণ)', 'প্রতিটি ইউজার রোলের জন্য অনুমোদিত কাজের তালিকা নির্ধারণ করুন')}
      <div class="ec-card">
        <div style="max-width:280px;margin-bottom:14px">
          <label>Select Role</label>
          <select onchange="EduCoreSettingsPro.permRole=this.value;EC.renderApp()">
            ${roles.map(r => `<option value="${r}" ${this.permRole===r?'selected':''}>${r.toUpperCase()}</option>`).join('')}
          </select>
        </div>
        <form onsubmit="EduCoreSettingsPro.savePermissions(event)">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:16px">
            ${permKeys.map(([k, lbl]) => `
              <label class="chk" style="padding:10px;border:1px solid var(--ec-border);border-radius:4px;background:#FAF8FB;margin:0">
                <input type="checkbox" name="${k}" ${perms[k] ? 'checked' : ''}> <b>${lbl}</b>
              </label>`).join('')}
          </div>
          <button class="btn btn-primary">Save Permissions for ${e(this.permRole.toUpperCase())}</button>
        </form>
      </div>`;
  },

  async seedDefaultClasses() {
    const existing = new Set((this.data?.classes || []).map(x => String(x.class_name).toUpperCase()));
    const defaults = [['SIX', '6', 1], ['SEVEN', '7', 2], ['EIGHT', '8', 3], ['NINE', '9', 4], ['TEN', '10', 5]];
    const missing = defaults.filter(([name]) => !existing.has(name));
    if (!missing.length) return this.toast('All default classes already exist');
    try {
      for (const [className, numericCode, sortOrder] of missing) {
        await EC.api('/api/settings-pro/item/classes', { method: 'POST', body: JSON.stringify({ className, numericCode, sortOrder }) });
      }
      this.toast(`Added ${missing.length} default classes!`);
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedDefaultSections() {
    const existing = new Set((this.data?.sections || []).map(x => String(x.section_name).toUpperCase()));
    const defaults = ['A', 'B', 'C', 'D'];
    const missing = defaults.filter(name => !existing.has(name));
    if (!missing.length) return this.toast('All default sections already exist');
    try {
      for (const sectionName of missing) {
        await EC.api('/api/settings-pro/item/sections', { method: 'POST', body: JSON.stringify({ sectionName }) });
      }
      this.toast(`Added ${missing.length} default sections!`);
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedDefaultGroups() {
    const existing = new Set((this.data?.groups || []).map(x => String(x.group_name).toUpperCase()));
    const defaults = ['General', 'Science', 'Humanities', 'Business Studies'];
    const missing = defaults.filter(name => !existing.has(name.toUpperCase()));
    if (!missing.length) return this.toast('All default groups already exist');
    try {
      for (const groupName of missing) {
        await EC.api('/api/settings-pro/item/groups', { method: 'POST', body: JSON.stringify({ groupName }) });
      }
      this.toast(`Added ${missing.length} default groups!`);
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveInstitution(e) {
    e.preventDefault();
    try {
      await EC.api('/api/settings-pro/institution', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('Institution profile updated!');
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async addItem(e, kind) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd);
    if (kind === 'periods') body.isBreak = fd.has('isBreak');
    try {
      await EC.api('/api/settings-pro/item/' + kind, { method: 'POST', body: JSON.stringify(body) });
      this.toast('Saved successfully!');
      e.target.reset();
      await this.reload(kind === 'classes' || kind === 'groups' || kind === 'sections');
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveClassEdit(e, id) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      await EC.api('/api/settings-pro/item/classes/' + id, { method: 'PATCH', body: JSON.stringify(body) });
      this.editClassId = null;
      this.toast('Class updated!');
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async delItem(kind, id) {
    if (!confirm('Delete this item?')) return;
    try {
      await EC.api('/api/settings-pro/item/' + kind + '/' + id, { method: 'DELETE' });
      this.toast('Removed');
      await this.reload(kind === 'classes' || kind === 'groups' || kind === 'sections');
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async addSession(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await EC.api('/api/school/sessions', { method: 'POST', body: JSON.stringify({ sessionName: fd.get('sessionName'), sectionLabel: fd.get('sectionLabel') || '', makeCurrent: fd.has('makeCurrent') }) });
      this.toast('Academic session created!');
      e.target.reset();
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async activateSession(id) {
    try {
      await EC.api('/api/school/sessions/' + id + '/activate', { method: 'PATCH', body: JSON.stringify({}) });
      this.toast('Session status updated!');
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async delSession(id) {
    if (!confirm('এই শিক্ষাবর্ষ/সালটি ডিলিট করতে চান?')) return;
    try {
      await EC.api('/api/school/sessions/' + id, { method: 'DELETE' });
      this.toast('Session deleted!');
      await this.reload(true);
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async toggleResultPublish(val) {
    try {
      await EC.api('/api/school/settings', { method: 'PATCH', body: JSON.stringify({ resultPublished: val }) });
      this.toast(val ? 'Results published!' : 'Public results locked');
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async sendSms(e) {
    e.preventDefault();
    try {
      const r = await EC.api('/api/settings-pro/messaging/send', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast(`Broadcast logged for ${r.recipientCount} recipients!`);
      e.target.reset();
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async savePermissions(e) {
    e.preventDefault();
    const fd = new FormData(e.target), permissions = {};
    for (const [k] of fd.entries()) permissions[k] = 1;
    try {
      await EC.api('/api/settings-pro/permissions', { method: 'POST', body: JSON.stringify({ roleName: this.permRole, permissions }) });
      this.toast('Permissions updated!');
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
