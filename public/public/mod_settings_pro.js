window.EduCoreSettingsPro = {
  data: null,
  loading: false,
  subTab: 'classes',
  permRole: 'teacher',
  feeFilterClass: 'All',
  logoPreview: '',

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

  async reload() {
    this.data = await EC.api('/api/settings-pro/all');
    EC.renderApp();
  },

  banner(title, sub, rightHtml = '') {
    const e = EC.esc;
    return `<div class="ec-card" style="border-left:4px solid var(--ec-navy);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:14px 18px">
      <div>
        <h3 style="margin:0;font-size:17px;color:var(--ec-plum-ink)">${e(title)}</h3>
        <small style="color:var(--ec-muted)">${e(sub)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${rightHtml}</div>
    </div>`;
  },

  render(tab) {
    if (!this.data) {
      this.ensure();
      return `<div class="ec-card" style="padding:28px;text-align:center"><b>প্রতিষ্ঠানের মাস্টার সেটিংস লোড হচ্ছে...</b></div>`;
    }
    if (this.data.error) {
      return `<div class="ec-card" style="border-left:4px solid var(--ec-danger)"><b>Settings Error:</b> ${EC.esc(this.data.error)}<div style="margin-top:8px"><button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.data=null;EduCoreSettingsPro.ensure()">পুনরায় চেষ্টা করুন</button></div></div>`;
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
    const t = this.data.tenant || {}, e = EC.esc;
    const curLogo = this.logoPreview || EC.S.data?.branding?.logoData || (t.subdomain ? '/api/branding/logo/' + encodeURIComponent(t.subdomain) : '/logo.svg');
    return `
      ${this.banner('প্রতিষ্ঠানের মূল তথ্য ও ব্র্যান্ডিং', 'এই তথ্যগুলো ওয়েবসাইট, আইডি কার্ড, প্রবেশপত্র, মার্কশিট ও প্রত্যয়নপত্রে ব্যবহৃত হয়', `<a class="btn btn-outline btn-sm" target="_blank" href="/s/${e(t.subdomain)}">Public Site ↗</a>`)}

      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">সাবস্ক্রিপশন প্ল্যান</div><div class="ec-kpi-val" style="font-size:19px">${e(t.plan_name || 'Pro')}</div><div class="ec-kpi-sub">মেয়াদ: ${e(t.expires_at || '-')}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">অবস্থা</div><div class="ec-kpi-val" style="font-size:19px;color:var(--ec-success)">${e((t.subscription_status || 'active').toUpperCase())}</div><div class="ec-kpi-sub">Subdomain: /s/${e(t.subdomain || '')}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">SMS ব্যালেন্স</div><div class="ec-kpi-val">${Number(t.sms_balance || 0)}</div><div class="ec-kpi-sub">রিচার্জের জন্য অ্যাডমিনের সাথে যোগাযোগ</div></div>
      </div>

      <div class="ec-card">
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:12px;border:1px dashed var(--ec-border);border-radius:4px;background:#FAF8FB;margin-bottom:16px">
          <img src="${e(curLogo)}" onerror="this.src='/logo.svg'" style="width:68px;height:68px;object-fit:contain;background:#FFF;border:1px solid var(--ec-border);padding:4px;border-radius:3px">
          <div>
            <label>প্রতিষ্ঠানের অফিসিয়াল লোগো (PNG / JPG / SVG)</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreSettingsPro.uploadLogoFile(event)">
              <small style="color:var(--ec-muted)">স্বয়ংক্রিয়ভাবে রিসাইজ হয়ে ওয়েবসাইট ও ড্যাশবোর্ডে যুক্ত হবে</small>
            </div>
          </div>
        </div>

        <form onsubmit="EduCoreSettingsPro.saveInstitution(event)">
          <div class="ec-grid">
            <div><label>প্রতিষ্ঠানের পূর্ণ নাম *</label><input name="name" value="${e(t.name)}" required></div>
            <div><label>EIIN নম্বর</label><input name="eiin" value="${e(t.eiin || '')}" placeholder="e.g. 108245"></div>
            <div><label>অফিসিয়াল ফোন</label><input name="phone" value="${e(t.phone || '')}" placeholder="017XXXXXXXX"></div>
            <div><label>থিম কালার</label><input name="brandColor" type="color" value="${e(t.brand_color || '#68246D')}"></div>
          </div>
          <div class="ec-grid">
            <div><label>ঠিকানা</label><input name="address" value="${e(t.address || '')}" placeholder="উপজেলা, জেলা"></div>
            <div><label>মূলমন্ত্র / স্লোগান (Motto)</label><input name="motto" value="${e(t.motto || '')}"></div>
            <div><label>অধ্যক্ষ / প্রধান শিক্ষকের নাম</label><input name="principalName" value="${e(t.principal_name || '')}"></div>
          </div>
          <div style="margin-bottom:12px">
            <label>অধ্যক্ষের বাণী (ওয়েবসাইটের জন্য)</label>
            <textarea name="principalMsg" rows="3">${e(t.principal_msg || '')}</textarea>
          </div>
          <button class="btn btn-primary">তথ্য সংরক্ষণ করুন</button>
        </form>
      </div>`;
  },

  viewClasses() {
    const d = this.data, e = EC.esc;
    return `
      ${this.banner('শ্রেণি ব্যবস্থাপনা (School & College Classes)', `মোট ${d.classes.length}টি শ্রেণি যুক্ত আছে`, `
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('primary')">+ প্রাইমারি (Play–5)</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('high')">+ হাই স্কুল (SIX–TEN)</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('college')">+ কলেজ (HSC)</button>
      `)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'classes')" class="ec-grid" style="align-items:end">
          <div><label>শ্রেণির নাম *</label><input name="className" placeholder="e.g. SIX, TEN, HSC 1st Year" required></div>
          <div><label>কোড / শ্রেণি নম্বর</label><input name="numericCode" placeholder="e.g. 6, 11"></div>
          <div><label>ক্রম (Sort Order)</label><input name="sortOrder" type="number" value="${d.classes.length + 1}"></div>
          <div><button class="btn btn-primary" style="width:100%">+ শ্রেণি যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>ক্রম</th><th>শ্রেণির নাম</th><th>কোড</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.classes.map(x => `<tr><td>${x.sort_order}</td><td><b>${e(x.class_name)}</b></td><td>${e(x.numeric_code || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('classes','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted);padding:18px">উপরের বাটন থেকে স্কুল বা কলেজের শ্রেণি এক ক্লিকেই লোড করতে পারেন।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewSections() {
    const d = this.data, e = EC.esc;
    return `
      ${this.banner('শাখা ব্যবস্থাপনা (Sections)', `মোট ${d.sections.length}টি শাখা`, `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaults('sections',['A','B','C','D'])">+ ডিফল্ট শাখা (A, B, C, D)</button>`)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'sections')" class="ec-grid" style="align-items:end">
          <div><label>শাখার নাম *</label><input name="sectionName" placeholder="e.g. A, B, Padma, Meghna" required></div>
          <div><button class="btn btn-primary">+ শাখা যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>শাখার নাম</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.sections.map((x, idx) => `<tr><td>${idx + 1}</td><td><b>${e(x.section_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('sections','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--ec-muted);padding:18px">কোনো শাখা নেই।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewCommon() {
    const d = this.data, e = EC.esc;
    const tabs = [
      ['classes', `শ্রেণি (${d.classes.length})`],
      ['sections', `শাখা (${d.sections.length})`],
      ['shifts', `শিফট (${d.shifts.length})`],
      ['groups', `বিভাগ (${d.groups.length})`],
      ['categories', `ক্যাটাগরি (${d.categories.length})`],
      ['sessions', `সাল / সেশন (${d.sessions.length})`]
    ];
    let body = '';

    if (this.subTab === 'classes') {
      body = `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('primary')">+ প্রাইমারি (Play–5)</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('high')">+ হাই স্কুল (SIX–TEN)</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedClasses('college')">+ কলেজ (HSC 1st–2nd)</button>
        </div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'classes')" class="ec-grid" style="align-items:end">
          <div><label>শ্রেণির নাম</label><input name="className" placeholder="e.g. SIX / HSC 1st Year" required></div>
          <div><label>কোড</label><input name="numericCode" placeholder="e.g. 6"></div>
          <div><label>ক্রম</label><input name="sortOrder" type="number" value="${d.classes.length + 1}"></div>
          <div><button class="btn btn-primary" style="width:100%">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>ক্রম</th><th>শ্রেণি</th><th>কোড</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.classes.map(x => `<tr><td>${x.sort_order}</td><td><b>${e(x.class_name)}</b></td><td>${e(x.numeric_code || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('classes','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">কোনো শ্রেণি নেই।</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'sections') {
      body = `
        <div style="margin-bottom:10px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaults('sections',['A','B','C','D'])">+ ডিফল্ট শাখা (A–D) লোড করুন</button></div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'sections')" class="ec-grid" style="align-items:end">
          <div><label>শাখার নাম</label><input name="sectionName" placeholder="e.g. A, B, Padma" required></div>
          <div><button class="btn btn-primary">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>শাখা</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.sections.map(x => `<tr><td><b>${e(x.section_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('sections','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">কোনো শাখা নেই।</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'shifts') {
      body = `
        <div style="margin-bottom:10px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedShifts()">+ ডিফল্ট শিফট (Morning ও Day)</button></div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'shifts')" class="ec-grid" style="align-items:end">
          <div><label>শিফটের নাম</label><input name="shiftName" placeholder="Morning / Day" required></div>
          <div><label>শুরুর সময়</label><input name="startTime" placeholder="07:30 AM"></div>
          <div><label>শেষের সময়</label><input name="endTime" placeholder="12:00 PM"></div>
          <div><button class="btn btn-primary" style="width:100%">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>শিফট</th><th>সময়</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.shifts.map(x => `<tr><td><b>${e(x.shift_name)}</b></td><td>${e(x.start_time)} - ${e(x.end_time)}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('shifts','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--ec-muted)">কোনো শিফট নেই।</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'groups') {
      body = `
        <div style="margin-bottom:10px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaults('groups',['General','Science','Business Studies','Humanities'])">+ ডিফল্ট বিভাগসমূহ লোড করুন</button></div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'groups')" class="ec-grid" style="align-items:end">
          <div><label>বিভাগের নাম</label><input name="groupName" placeholder="Science / Humanities / Business Studies" required></div>
          <div><button class="btn btn-primary">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>বিভাগ</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.groups.map(x => `<tr><td><b>${e(x.group_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('groups','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">কোনো বিভাগ নেই।</td></tr>'}</tbody></table></div>`;
    } else if (this.subTab === 'categories') {
      body = `
        <div style="margin-bottom:10px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaults('categories',['General','Stipend','Freedom Fighter','Orphan','Merit Scholarship'])">+ ডিফল্ট ক্যাটাগরি লোড করুন</button></div>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'categories')" class="ec-grid" style="align-items:end">
          <div><label>ক্যাটাগরির নাম</label><input name="categoryName" placeholder="General / Stipend / Residential" required></div>
          <div><button class="btn btn-primary">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>ক্যাটাগরি</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.categories.map(x => `<tr><td><b>${e(x.category_name)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('categories','${x.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--ec-muted)">কোনো ক্যাটাগরি নেই।</td></tr>'}</tbody></table></div>`;
    } else {
      body = `
        <div style="padding:10px 12px;background:#FAF8FB;border:1px solid var(--ec-border);border-radius:4px;margin-bottom:12px;font-size:12.5px;color:var(--ec-muted)">
          <b>স্কুল ও কলেজ মাল্টি-সেশন নিয়ম:</b> একই প্রতিষ্ঠানে স্কুলের <code>2026</code>/<code>2027</code> এবং কলেজের <code>2025-2026</code>/<code>2026-2027</code> একসাথে <b>Active</b> থাকতে পারে। শুধু যে সেশন শেষ হয়ে গেছে সেটি <b>Archived</b> করুন।
        </div>
        <form onsubmit="EduCoreSettingsPro.addSession(event)" class="ec-grid" style="align-items:end">
          <div><label>শিক্ষাবর্ষ / সেশন *</label><input name="sessionName" placeholder="e.g. 2027 বা 2026-2027" required></div>
          <div><label>শাখা (Wing)</label><select name="wing"><option value="all">School &amp; College (Both)</option><option value="school">School Only</option><option value="college">College (HSC)</option></select></div>
          <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent"> ডিফল্ট সেশন হিসেবে সেট করুন</label></div>
          <div><button class="btn btn-primary" style="width:100%">+ সেশন তৈরি করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>সেশন</th><th>শাখা (Wing)</th><th>অবস্থা</th><th>ডিফল্ট</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.sessions.map(s => {
          const st = s.status || 'active';
          const isCur = Number(s.is_current) === 1;
          const wingLbl = s.wing === 'school' ? 'School' : (s.wing === 'college' ? 'College' : 'Both');
          return `<tr>
            <td><b>${e(s.session_name)}</b></td>
            <td>${wingLbl}</td>
            <td><span class="badge ${st==='archived'?'badge-err':'badge-ok'}">${st === 'archived' ? 'Archived' : 'Active'}</span></td>
            <td>${isCur ? '<span class="badge badge-ok">Default</span>' : `<button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.activateSession('${s.id}')">Set Default</button>`}</td>
            <td><button class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.toggleSessionStatus('${s.id}','${st==='archived'?'active':'archived'}')">${st==='archived'?'Activate':'Archive'}</button></td>
          </tr>`;
        }).join('')}</tbody></table></div>`;
    }

    return `
      ${this.banner('মাস্টার সেটিংস (Common Academic Settings)', 'শ্রেণি, শাখা, শিফট, বিভাগ, ক্যাটাগরি ও স্কুল-কলেজ মাল্টি-সেশন নিয়ন্ত্রণ')}
      <div class="ec-card">
        <div class="tabs-bar">${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab===k?'btn-primary':'btn-outline'}" onclick="EduCoreSettingsPro.subTab='${k}';EC.renderApp()">${lbl}</button>`).join('')}</div>
        ${body}
      </div>`;
  },

  viewStaffSetup() {
    const d = this.data, e = EC.esc;
    const clsOpts = (d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'HSC 1st Year', 'HSC 2nd Year']).map(c => `<option value="${e(c)}">${e(c)}</option>`).join('');
    const secOpts = (d.sections.length ? d.sections.map(s => s.section_name) : ['A', 'B', 'C']).map(s => `<option value="${e(s)}">${e(s)}</option>`).join('');
    const staffOpts = d.staff.map(s => `<option value="${e(s.name)}">${e(s.name)} (${e(s.designation)})</option>`).join('');

    return `
      ${this.banner('স্টাফ, পদবি, পিরিয়ড ও শ্রেণি শিক্ষক সেটআপ', 'বিভাগ, পদবি, ক্লাস পিরিয়ড ও শ্রেণি শিক্ষক নির্ধারণ করুন', `
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDefaults('departments',['Administration','Bangla','English','Science','Mathematics','Social Science','ICT','Commerce'])">+ ডিফল্ট ডিপার্টমেন্ট</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.seedDesignations()">+ ডিফল্ট পদবি</button>
      `)}
      <div class="ec-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="ec-card">
          <h3 style="margin-bottom:10px">বিভাগসমূহ (Departments)</h3>
          <form onsubmit="EduCoreSettingsPro.addItem(event,'departments')" style="display:flex;gap:8px;margin-bottom:10px">
            <input name="name" placeholder="e.g. Science, Administration" required>
            <button class="btn btn-primary btn-sm">Add</button>
          </form>
          <div class="ec-table-wrap"><table><tbody>${d.departments.map(x => `<tr><td><b>${e(x.name)}</b></td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('departments','${x.id}')">Del</button></td></tr>`).join('') || '<tr><td style="color:var(--ec-muted)">কোনো ডিপার্টমেন্ট নেই।</td></tr>'}</tbody></table></div>
        </div>

        <div class="ec-card">
          <h3 style="margin-bottom:10px">পদবিসমূহ (Designations)</h3>
          <form onsubmit="EduCoreSettingsPro.addItem(event,'designations')" style="display:flex;gap:8px;margin-bottom:10px">
            <input name="title" placeholder="e.g. Senior Teacher, Lecturer" required>
            <input name="department" placeholder="Dept (optional)">
            <button class="btn btn-primary btn-sm">Add</button>
          </form>
          <div class="ec-table-wrap"><table><tbody>${d.designations.map(x => `<tr><td><b>${e(x.title)}</b> <small style="color:var(--ec-muted)">${e(x.department)}</small></td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('designations','${x.id}')">Del</button></td></tr>`).join('') || '<tr><td style="color:var(--ec-muted)">কোনো পদবি নেই।</td></tr>'}</tbody></table></div>
        </div>
      </div>

      <div class="ec-card">
        <h3 style="margin-bottom:10px">ক্লাস পিরিয়ড ও টিফিন সময়সূচি (Periods)</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'periods')" class="ec-grid" style="align-items:end">
          <div><label>পিরিয়ডের নাম</label><input name="periodName" placeholder="1st Period / Tiffin Break" required></div>
          <div><label>শুরুর সময়</label><input name="startTime" placeholder="09:00 AM" required></div>
          <div><label>শেষের সময়</label><input name="endTime" placeholder="09:45 AM" required></div>
          <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="isBreak"> বিরতি / টিফিন</label></div>
          <div><button class="btn btn-primary" style="width:100%">+ পিরিয়ড যোগ</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>পিরিয়ড</th><th>সময়</th><th>ধরন</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.periods.map(p => `<tr><td><b>${e(p.period_name)}</b></td><td>${e(p.start_time)} - ${e(p.end_time)}</td><td><span class="badge ${p.is_break?'badge-warn':'badge-ok'}">${p.is_break?'Break':'Class'}</span></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('periods','${p.id}')">Del</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">কোনো পিরিয়ড সেট নেই।</td></tr>'}</tbody></table></div>
      </div>

      <div class="ec-card">
        <h3 style="margin-bottom:10px">শ্রেণি শিক্ষক নির্ধারণ (Class Teacher)</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'class_teachers')" class="ec-grid" style="align-items:end">
          <div><label>শ্রেণি</label><select name="className">${clsOpts}</select></div>
          <div><label>শাখা</label><select name="sectionName">${secOpts}</select></div>
          <div><label>শিক্ষক</label>${d.staff.length ? `<select name="teacherName">${staffOpts}</select>` : `<input name="teacherName" placeholder="Teacher Name" required>`}</div>
          <div><label>মোবাইল</label><input name="phone" placeholder="017..."></div>
          <div><button class="btn btn-primary" style="width:100%">নিযুক্ত করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>শ্রেণি</th><th>শাখা</th><th>শ্রেণি শিক্ষক</th><th>মোবাইল</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.classTeachers.map(ct => `<tr><td><b>${e(ct.class_name)}</b></td><td>${e(ct.section_name)}</td><td>${e(ct.teacher_name)}</td><td>${e(ct.phone || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('class_teachers','${ct.id}')">Remove</button></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">কোনো শ্রেণি শিক্ষক নির্ধারণ করা হয়নি।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewFeeSetup() {
    const d = this.data, e = EC.esc;
    const allCls = d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'HSC 1st Year', 'HSC 2nd Year'];
    const clsOpts = allCls.map(c => `<option value="${e(c)}">${e(c)}</option>`).join('');
    const rows = this.feeFilterClass === 'All' ? d.feeStructures : d.feeStructures.filter(f => f.class_name === this.feeFilterClass);

    const monthlySumByClass = {};
    for (const f of d.feeStructures) {
      if (f.frequency === 'Monthly') {
        monthlySumByClass[f.class_name] = (monthlySumByClass[f.class_name] || 0) + Number(f.amount || 0);
      }
    }

    return `
      ${this.banner('শ্রেণিভিত্তিক ফি কাঠামো (Fee Structure)', 'প্রতিটি শ্রেণির মাসিক বেতন, সেশন ফি ও পরীক্ষার ফি নির্ধারণ করুন')}
      ${Object.keys(monthlySumByClass).length ? `
        <div class="ec-kpi-grid">
          ${Object.entries(monthlySumByClass).map(([c, tot]) => `<div class="ec-card"><div class="ec-kpi-label">${e(c)} (মাসিক মোট)</div><div class="ec-kpi-val">৳${tot.toLocaleString()}</div></div>`).join('')}
        </div>` : ''}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'fee_structures')" class="ec-grid" style="align-items:end">
          <div><label>শ্রেণি</label><select name="className">${clsOpts}</select></div>
          <div><label>ফি-এর খাত</label><input name="feeHead" placeholder="Tuition Fee / Exam Fee / Session Fee" required></div>
          <div><label>টাকা (৳)</label><input name="amount" type="number" min="0" required></div>
          <div><label>সময়কাল</label><select name="frequency"><option>Monthly</option><option>One-Time</option><option>Yearly</option><option>Per Exam</option></select></div>
          <div><button class="btn btn-primary" style="width:100%">+ ফি যোগ করুন</button></div>
        </form>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <b>ফি তালিকা (${rows.length})</b>
          <select style="width:auto" onchange="EduCoreSettingsPro.feeFilterClass=this.value;EC.renderApp()"><option value="All">সকল শ্রেণি</option>${allCls.map(c => `<option value="${e(c)}" ${this.feeFilterClass===c?'selected':''}>${e(c)}</option>`).join('')}</select>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>শ্রেণি</th><th>খাত</th><th>পরিমাণ</th><th>সময়কাল</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${rows.map(f => `<tr><td><b>${e(f.class_name)}</b></td><td>${e(f.fee_head)}</td><td><b>৳${Number(f.amount).toLocaleString()}</b></td><td><span class="badge badge-ok">${e(f.frequency)}</span></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('fee_structures','${f.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">কোনো ফি কাঠামো যোগ করা হয়নি।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewExamSetup() {
    const d = this.data, t = d.tenant || {}, e = EC.esc;
    const pSig = (EC.S.data?.branding?.signatures || []).find(x => ['principal', 'head', 'headmaster'].includes(x.role_key));
    return `
      ${this.banner('পরীক্ষার প্রকাশনা ও স্বাক্ষর সেটআপ', 'ওয়েবসাইটে ফলাফল প্রকাশ এবং মার্কশিট/প্রবেশপত্রে ডিজিটাল স্বাক্ষর নিয়ন্ত্রণ', `<span class="badge ${Number(t.result_published)!==0?'badge-ok':'badge-err'}">${Number(t.result_published)!==0?'Results Published':'Results Locked'}</span><button class="btn btn-primary btn-sm" onclick="EduCoreSettingsPro.toggleResultPublish(${Number(t.result_published)!==0?0:1})">${Number(t.result_published)!==0?'ফলাফল লক করুন':'ফলাফল প্রকাশ করুন'}</button>`)}

      <div class="ec-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
        <div>
          <b>অধ্যক্ষ / প্রধান শিক্ষকের স্ক্যানকৃত স্বাক্ষর (Signature Image)</b>
          <div style="font-size:12.5px;color:var(--ec-muted)">প্রবেশপত্র, প্রশংসাপত্র, প্রত্যয়নপত্র ও মার্কশিটে স্বয়ংক্রিয়ভাবে বসবে</div>
        </div>
        <div style="display:flex;gap:12px;align-items:center">
          ${pSig?.sig_data ? `<img src="${e(pSig.sig_data)}" style="max-height:42px;border:1px solid var(--ec-border);padding:3px;background:#FFF">` : '<small style="color:var(--ec-muted)">স্বাক্ষর আপলোড করা নেই</small>'}
          <button class="btn btn-outline btn-sm" onclick="goTab('sig_studio')">স্বাক্ষর ক্লিন ও আপলোড করুন →</button>
        </div>
      </div>

      <div class="ec-card">
        <h3 style="margin-bottom:10px">রিপোর্ট ও প্রবেশপত্রের স্বাক্ষর পদবি</h3>
        <form onsubmit="EduCoreSettingsPro.addItem(event,'signatures')" class="ec-grid" style="align-items:end">
          <div><label>পদবি</label><select name="roleTitle"><option>Principal / Headmaster</option><option>Class Teacher</option><option>Exam Controller</option><option>Guardian</option></select></div>
          <div><label>স্বাক্ষরকারীর নাম</label><input name="signerName" placeholder="e.g. Md. Abdul Karim" required></div>
          <div><label>শিটে প্রদর্শিত লেবেল</label><input name="sigLabel" placeholder="Signature of Principal"></div>
          <div><button class="btn btn-primary" style="width:100%">+ স্বাক্ষর যোগ</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>পদবি</th><th>নাম</th><th>লেবেল</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.signatures.map(s => `<tr><td><b>${e(s.role_title)}</b></td><td>${e(s.signer_name)}</td><td>${e(s.sig_label || '-')}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('signatures','${s.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">কোনো পদবি যোগ করা হয়নি।</td></tr>'}</tbody></table></div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h3>সেটকৃত বিষয় ও নম্বর কাঠামো (${d.structures.length})</h3>
          <button class="btn btn-outline btn-sm" onclick="goTab('suite_subj_setup')">Subject Setup খুলুন →</button>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>শ্রেণি</th><th>বিষয়</th><th>কোড</th><th>পূর্ণ</th><th>পাস</th><th>ধরন</th></tr></thead>
        <tbody>${d.structures.map(st => `<tr><td><b>${e(st.class_name)}</b></td><td>${e(st.subject_name)}</td><td>${e(st.subject_code||'-')}</td><td>${st.total_full_marks}</td><td>${st.total_pass_marks}</td><td><span class="badge badge-ok">${e(st.subject_role)}</span></td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--ec-muted)">কোনো বিষয় সেট করা নেই।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewCalendar() {
    const d = this.data, e = EC.esc;
    return `
      ${this.banner('একাডেমিক ক্যালেন্ডার ও ছুটি', 'প্রতিষ্ঠানের ছুটি, পরীক্ষা ও বার্ষিক অনুষ্ঠানের তালিকা')}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.addItem(event,'calendar')" class="ec-grid" style="align-items:end">
          <div><label>শিরোনাম</label><input name="title" placeholder="যেমন: ঈদ-উল-ফিতরের ছুটি / অর্ধবার্ষিক পরীক্ষা" required></div>
          <div><label>ধরন</label><select name="eventType"><option>Academic</option><option>Holiday</option><option>Examination</option><option>Cultural Event</option></select></div>
          <div><label>শুরুর তারিখ</label><input name="startDate" type="date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div><label>শেষের তারিখ</label><input name="endDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div><button class="btn btn-primary" style="width:100%">+ যোগ করুন</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>তারিখ</th><th>ধরন</th><th>শিরোনাম</th><th>অ্যাকশন</th></tr></thead>
        <tbody>${d.calendar.map(ev => `<tr><td style="white-space:nowrap"><b>${e(ev.start_date)}</b>${ev.end_date && ev.end_date!==ev.start_date ? ' → ' + e(ev.end_date) : ''}</td><td><span class="badge ${ev.event_type==='Holiday'?'badge-err':(ev.event_type==='Examination'?'badge-warn':'badge-ok')}">${e(ev.event_type)}</span></td><td><b>${e(ev.title)}</b></td><td><button class="btn btn-danger btn-sm" onclick="EduCoreSettingsPro.delItem('calendar','${ev.id}')">Del</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">কোনো ইভেন্ট নেই।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  updateSmsCounter(txt) {
    const len = txt.length;
    const isUnicode = /[^\x00-\x7F]/.test(txt);
    const perSeg = isUnicode ? 70 : 160;
    const segs = len === 0 ? 0 : Math.ceil(len / perSeg);
    const el = document.getElementById('smsCharCnt');
    if (el) el.innerHTML = `অক্ষর: <b>${len}</b> (${isUnicode ? 'বাংলা Unicode' : 'English GSM'}) • আনুমানিক <b>${segs}</b> SMS / জন`;
  },

  viewMessaging() {
    const d = this.data, t = d.tenant || {}, e = EC.esc;
    const clsOpts = (d.classes.length ? d.classes.map(c => c.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']).map(c => `<option value="${e(c)}">Class: ${e(c)}</option>`).join('');
    return `
      ${this.banner('বাল্ক মেসেজিং ও SMS ব্রডকাস্ট', 'অভিভাবক ও শিক্ষকদের কাছে জরুরি বার্তা পাঠান', `<span class="badge badge-ok">SMS ব্যালেন্স: ${Number(t.sms_balance || 0)}</span>`)}
      <div class="ec-card">
        <form onsubmit="EduCoreSettingsPro.sendSms(event)">
          <div class="ec-grid">
            <div><label>প্রাপক শ্রেণি / গ্রুপ</label><select name="targetGroup"><option>All Students &amp; Guardians</option><option>All Staff</option>${clsOpts}</select></div>
            <div><label>রেডিমেড টেমপ্লেট</label><select onchange="if(this.value){const b=document.getElementById('smsMsgBox');b.value=this.value;EduCoreSettingsPro.updateSmsCounter(this.value);}"><option value="">-- টেমপ্লেট বেছে নিন --</option><option value="প্রিয় অভিভাবক, আগামীকাল বিদ্যালয় যথাসময়ে চলবে।">সাধারণ নোটিশ</option><option value="প্রিয় অভিভাবক, আপনার সন্তানের পরীক্ষার ফলাফল প্রকাশিত হয়েছে।">ফলাফল প্রকাশ</option><option value="প্রিয় অভিভাবক, চলতি মাসের বেতন পরিশোধের জন্য অনুরোধ করা হলো।">বেতন রিমাইন্ডার</option></select></div>
          </div>
          <label>SMS বার্তা লিখুন</label>
          <textarea id="smsMsgBox" name="message" rows="3" required placeholder="বার্তা লিখুন..." oninput="EduCoreSettingsPro.updateSmsCounter(this.value)"></textarea>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap;gap:8px">
            <small id="smsCharCnt" style="color:var(--ec-muted)">অক্ষর: <b>0</b></small>
            <button class="btn btn-primary">SMS পাঠান</button>
          </div>
        </form>
      </div>
      <div class="ec-card">
        <h3 style="margin-bottom:10px">সাম্প্রতিক SMS লগ</h3>
        <div class="ec-table-wrap"><table><thead><tr><th>গ্রুপ</th><th>বার্তা</th><th>প্রাপক</th><th>প্রেরক</th></tr></thead>
        <tbody>${d.smsLogs.map(m => `<tr><td><b>${e(m.target_group)}</b></td><td>${e(m.message)}</td><td>${m.recipient_count}</td><td>${e(m.sent_by)}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">কোনো SMS পাঠানো হয়নি।</td></tr>'}</tbody></table></div>
      </div>`;
  },

  viewSecurity() {
    const d = this.data, e = EC.esc;
    const roles = ['teacher', 'exam_controller', 'accountant', 'principal', 'librarian', 'student', 'parent'];
    const permKeys = [
      ['view_students', 'শিক্ষার্থী তালিকা দেখা'],
      ['edit_students', 'নতুন ভর্তি ও প্রোফাইল আপডেট'],
      ['delete_students', 'শিক্ষার্থী আর্কাইভ/রিস্টোর'],
      ['mark_attendance', 'হাজিরা গ্রহণ'],
      ['manage_diary', 'ডিজিটাল ডায়েরি ও অ্যাসাইনমেন্ট'],
      ['enter_marks', 'পরীক্ষার নম্বর এন্ট্রি'],
      ['publish_results', 'ফলাফল লক ও প্রকাশনা'],
      ['collect_fees', 'ফি সংগ্রহ ও রিসিপ্ট'],
      ['manage_accounts', 'হিসাব খাতা ও পে-রোল'],
      ['manage_campus', 'লাইব্রেরি, পরিবহন ও হোস্টেল'],
      ['manage_cms', 'ওয়েবসাইট, নোটিশ ও সেটিংস'],
      ['send_sms', 'SMS ব্রডকাস্ট'],
      ['issue_certs', 'প্রত্যয়নপত্র / TC / প্রশংসাপত্র'],
      ['export_data', 'রিপোর্ট প্রিন্ট ও ব্যাকআপ ডাউনলোড']
    ];
    const saved = d.rolePermissions.find(r => r.role_name === this.permRole);
    let perms = {};
    try { perms = saved ? JSON.parse(saved.permissions_json || '{}') : {}; } catch {}

    return `
      ${this.banner('রোল ও পারমিশন ম্যাট্রিক্স (Security R&P)', 'প্রতিটি পদবির ইউজার কী কী কাজ করতে পারবে তা নির্ধারণ করুন')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:end;flex-wrap:wrap;gap:10px;margin-bottom:14px">
          <div style="min-width:240px">
            <label>রোল নির্বাচন করুন</label>
            <select onchange="EduCoreSettingsPro.permRole=this.value;EC.renderApp()">
              ${roles.map(r => `<option value="${r}" ${this.permRole===r?'selected':''}>${r.toUpperCase()}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreSettingsPro.applyPermPreset()">রিকমেন্ডেড প্রিসেট</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.querySelectorAll('#secPermForm input[type=checkbox]').forEach(c=>c.checked=true)">সব টিক দিন</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.querySelectorAll('#secPermForm input[type=checkbox]').forEach(c=>c.checked=false)">সব খালি করুন</button>
          </div>
        </div>
        <form id="secPermForm" onsubmit="EduCoreSettingsPro.savePermissions(event)">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:10px;margin-bottom:16px">
            ${permKeys.map(([k, lbl]) => `
              <label class="chk" style="padding:10px;border:1px solid var(--ec-border);border-radius:4px;background:#FAF8FB;margin:0">
                <input type="checkbox" name="${k}" ${perms[k] ? 'checked' : ''}> <b>${lbl}</b>
              </label>`).join('')}
          </div>
          <button class="btn btn-primary">${e(this.permRole.toUpperCase())} রোলের পারমিশন সংরক্ষণ করুন</button>
        </form>
      </div>`;
  },

  applyPermPreset() {
    const presets = {
      teacher: ['view_students', 'mark_attendance', 'manage_diary', 'enter_marks'],
      exam_controller: ['view_students', 'enter_marks', 'publish_results', 'issue_certs', 'export_data'],
      accountant: ['view_students', 'collect_fees', 'manage_accounts', 'export_data'],
      principal: ['view_students', 'edit_students', 'mark_attendance', 'manage_diary', 'enter_marks', 'publish_results', 'collect_fees', 'manage_accounts', 'manage_campus', 'manage_cms', 'send_sms', 'issue_certs', 'export_data'],
      librarian: ['view_students', 'manage_campus'],
      student: [],
      parent: []
    };
    const allowed = new Set(presets[this.permRole] || []);
    document.querySelectorAll('#secPermForm input[type=checkbox]').forEach(c => { c.checked = allowed.has(c.name); });
    this.toast(`${this.permRole.toUpperCase()} প্রিসেট বসানো হয়েছে — এখন Save চাপুন`);
  },

  async uploadLogoFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onerror = () => reject(new Error('Failed to read image'));
        rd.onload = () => {
          if (file.type === 'image/svg+xml' && String(rd.result).length < 120000) return resolve(rd.result);
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file'));
          img.onload = () => {
            const c = document.createElement('canvas');
            const scale = Math.min(240 / img.width, 240 / img.height, 1);
            c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/png'));
          };
          img.src = rd.result;
        };
        rd.readAsDataURL(file);
      });
      await EC.api('/api/branding/logo', { method: 'POST', body: JSON.stringify({ logoData: dataUrl }) });
      this.logoPreview = dataUrl;
      this.toast('প্রতিষ্ঠানের লোগো আপডেট হয়েছে!');
      await EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedClasses(tier) {
    const existing = new Set((this.data?.classes || []).map(x => String(x.class_name).toUpperCase()));
    const sets = {
      primary: [['Play', '0', 1], ['Nursery', '0', 2], ['KG', '0', 3], ['Class 1', '1', 4], ['Class 2', '2', 5], ['Class 3', '3', 6], ['Class 4', '4', 7], ['Class 5', '5', 8]],
      high: [['SIX', '6', 9], ['SEVEN', '7', 10], ['EIGHT', '8', 11], ['NINE', '9', 12], ['TEN', '10', 13]],
      college: [['HSC 1st Year', '11', 14], ['HSC 2nd Year', '12', 15]]
    };
    const missing = (sets[tier] || []).filter(([name]) => !existing.has(name.toUpperCase()));
    if (!missing.length) return this.toast('এই শ্রেণিগুলো আগেই যুক্ত আছে');
    try {
      await Promise.all(missing.map(([className, numericCode, sortOrder]) =>
        EC.api('/api/settings-pro/item/classes', { method: 'POST', body: JSON.stringify({ className, numericCode, sortOrder }) })
      ));
      this.toast(`${missing.length}টি শ্রেণি যুক্ত হয়েছে`);
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedDefaults(kind, values) {
    const keyMap = { sections: 'section_name', groups: 'group_name', categories: 'category_name', departments: 'name' };
    const bodyMap = { sections: 'sectionName', groups: 'groupName', categories: 'categoryName', departments: 'name' };
    const existing = new Set((this.data?.[kind] || []).map(x => String(x[keyMap[kind]] || '').toUpperCase()));
    const missing = values.filter(v => !existing.has(v.toUpperCase()));
    if (!missing.length) return this.toast('সবগুলো আগেই যুক্ত আছে');
    try {
      await Promise.all(missing.map(v => EC.api('/api/settings-pro/item/' + kind, { method: 'POST', body: JSON.stringify({ [bodyMap[kind]]: v }) })));
      this.toast(`${missing.length}টি আইটেম যুক্ত হয়েছে`);
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedShifts() {
    const existing = new Set((this.data?.shifts || []).map(x => String(x.shift_name).toUpperCase()));
    const items = [{ shiftName: 'Morning', startTime: '07:30 AM', endTime: '12:00 PM' }, { shiftName: 'Day', startTime: '12:15 PM', endTime: '04:30 PM' }];
    const missing = items.filter(x => !existing.has(x.shiftName.toUpperCase()));
    if (!missing.length) return this.toast('ডিফল্ট শিফট আগেই যুক্ত আছে');
    try {
      await Promise.all(missing.map(x => EC.api('/api/settings-pro/item/shifts', { method: 'POST', body: JSON.stringify(x) })));
      this.toast('শিফট যুক্ত হয়েছে');
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async seedDesignations() {
    const existing = new Set((this.data?.designations || []).map(x => String(x.title).toUpperCase()));
    const titles = ['Principal', 'Vice Principal', 'Headmaster', 'Assistant Headmaster', 'Senior Teacher', 'Assistant Teacher', 'Lecturer', 'Demonstrator', 'Office Assistant'];
    const missing = titles.filter(t => !existing.has(t.toUpperCase()));
    if (!missing.length) return this.toast('ডিফল্ট পদবি আগেই যুক্ত আছে');
    try {
      await Promise.all(missing.map(title => EC.api('/api/settings-pro/item/designations', { method: 'POST', body: JSON.stringify({ title, department: '' }) })));
      this.toast(`${missing.length}টি পদবি যুক্ত হয়েছে`);
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveInstitution(e) {
    e.preventDefault();
    try {
      await EC.api('/api/settings-pro/institution', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('প্রতিষ্ঠানের তথ্য সংরক্ষিত হয়েছে');
      await this.reload();
      EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async addItem(e, kind) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd);
    if (kind === 'periods') body.isBreak = fd.has('isBreak');
    try {
      await EC.api('/api/settings-pro/item/' + kind, { method: 'POST', body: JSON.stringify(body) });
      this.toast('সংরক্ষিত হয়েছে');
      e.target.reset();
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async delItem(kind, id) {
    if (!confirm('মুছে ফেলতে চান?')) return;
    try {
      await EC.api('/api/settings-pro/item/' + kind + '/' + id, { method: 'DELETE' });
      this.toast('মুছে ফেলা হয়েছে');
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async addSession(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await EC.api('/api/school/sessions', {
        method: 'POST',
        body: JSON.stringify({ sessionName: fd.get('sessionName'), wing: fd.get('wing') || 'all', makeCurrent: fd.has('makeCurrent') })
      });
      this.toast('নতুন সেশন তৈরি হয়েছে');
      e.target.reset();
      await this.reload();
      EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async activateSession(id) {
    try {
      await EC.api('/api/school/sessions/' + id + '/activate', { method: 'PATCH' });
      this.toast('ডিফল্ট সেশন পরিবর্তিত হয়েছে');
      await this.reload();
      EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async toggleSessionStatus(id, status) {
    try {
      await EC.api('/api/school/sessions/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
      this.toast(status === 'archived' ? 'সেশন আর্কাইভ করা হয়েছে' : 'সেশন সক্রিয় করা হয়েছে');
      await this.reload();
      EC.refreshData();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async toggleResultPublish(val) {
    try {
      await EC.api('/api/school/settings', { method: 'PATCH', body: JSON.stringify({ resultPublished: val }) });
      this.toast(val ? 'ফলাফল প্রকাশিত হয়েছে' : 'পাবলিক ফলাফল লক করা হয়েছে');
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async sendSms(e) {
    e.preventDefault();
    try {
      const r = await EC.api('/api/settings-pro/messaging/send', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast(`${r.recipientCount} জন প্রাপকের জন্য ব্রডকাস্ট সম্পন্ন হয়েছে`);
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
      this.toast(`${this.permRole.toUpperCase()} রোলের পারমিশন সংরক্ষিত হয়েছে`);
      await this.reload();
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
