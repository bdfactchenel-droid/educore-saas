window.EduCoreExamSuite = {
  meta: null, loading: false, err: '', sheet: null, repData: null, grandData: null, permFilterOnly: false,
  f: { className: 'SIX', groupName: 'All', section: 'All', shift: 'All Shifts', subjectName: '', examName: 'Annual Examination', year: '2026' },
  grandWeights: [{ examId: '', examName: 'Half Yearly Examination', weight: 40 }, { examId: '', examName: 'Annual Examination', weight: 60 }],

  subjSearch: '',
  subjLevelFilter: 'All',
  setupClass: 'SIX',
  setupGroup: 'All',
  draftSubjects: [],
  viewClassFilter: 'All',
  marksEditStructId: '',
  marksDraftComps: [],
  fourthData: null,
  fourthClass: 'NINE',
  fourthGroup: 'All',
  fourthSession: '2026',
  onlyFourthOpted: false,
  customSubjMode: false,

  toast(msg, isErr = false) {
    if (window.EC && window.EC.toast) return window.EC.toast(msg, isErr ? 'err' : 'ok');
    alert(msg);
  },

  async ensureMeta() {
    if (!this.meta) {
      this.meta = await window.EC.api('/api/exam-suite/meta');
      const realClasses = Array.from(new Set([...(this.meta.masterClasses || []), ...(this.meta.classes || []).map(c => c.class_name)].filter(Boolean)));
      if (realClasses.length) {
        if (!realClasses.includes(this.f.className)) this.f.className = realClasses[0];
        if (!realClasses.includes(this.setupClass)) this.setupClass = realClasses[0];
        if (!realClasses.includes(this.fourthClass)) this.fourthClass = realClasses[0];
      }
      this.syncDefaultMarksSubject();
      this.loadDraftFromMeta();
    }
  },

  getClassSubjects(cls, grp = 'All') {
    const gNorm = String(grp || 'All').trim().toLowerCase();
    const configured = (this.meta?.structures || [])
      .filter(s => {
        if (s.class_name !== cls) return false;
        if (!gNorm || gNorm === 'all') return true;
        const sg = String(s.group_name || 'All').trim().toLowerCase();
        return sg === 'all' || sg === gNorm;
      })
      .sort((a, b) => Number(a.serial_no || 1) - Number(b.serial_no || 1))
      .map(s => s.subject_name);
    const master = (this.meta?.masterSubjects || []).map(m => m.subject_name);
    const confSet = new Set(configured.map(x => String(x).toLowerCase()));
    const others = Array.from(new Set(master)).filter(m => !confSet.has(String(m).toLowerCase()));
    return { configured: Array.from(new Set(configured)), others };
  },

  syncDefaultMarksSubject() {
    const { configured, others } = this.getClassSubjects(this.f.className, this.f.groupName);
    const all = [...configured, ...others];
    if (configured.length && !configured.includes(this.f.subjectName)) {
      this.f.subjectName = configured[0];
    } else if (!this.f.subjectName && all.length) {
      this.f.subjectName = all[0];
    }
  },

  loadDraftFromMeta() {
    const existing = (this.meta?.structures || []).filter(
      s => s.class_name === this.setupClass && (s.group_name || 'All') === this.setupGroup
    );
    this.draftSubjects = existing.map((s, idx) => ({
      id: s.id,
      subjectName: s.subject_name,
      subjectCode: s.subject_code || '',
      subjectRole: s.subject_role || 'compulsory',
      serialNo: Number(s.serial_no || idx + 1),
      mergeCode: s.merge_code || ''
    }));
  },

  render(tab) {
    if (this.err) return `<div class="ec-card" style="border-color:var(--ec-danger);color:var(--ec-danger)"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.err='';EduCoreExamSuite.meta=null;window.EC.renderApp()">Retry</button></div>`;
    if (!this.meta) {
      if (!this.loading) { this.loading = true; this.ensureMeta().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); }); }
      return '<div class="ec-card">Loading Examination Suite...</div>';
    }
    if (tab === 'suite_subj_setup') return this.renderSubjectSetup();
    if (tab === 'suite_subj_view') return this.renderSubjectView();
    if (tab === 'suite_short_codes') return this.renderShortCodes();
    if (tab === 'suite_set_marks') return this.renderSetMarks();
    if (tab === 'suite_fourth') return this.renderFourthSubject();
    if (tab === 'suite_marks') return this.renderMarksInput();
    if (tab === 'suite_delete') return this.renderDeleteSubject();
    if (tab === 'suite_sms' || tab === 'suite_grand_sms') return this.renderExamSms(tab === 'suite_grand_sms');
    if (tab === 'suite_perm') return this.renderPermissions();
    if (tab.startsWith('suite_grand_')) return this.renderGrand(tab);
    if (tab.startsWith('suite_rep_')) return this.renderReports(tab);
    return '';
  },

  banner(title, sub, pill, accent = 'var(--ec-navy)') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:linear-gradient(120deg,#FFFFFF 0%,var(--ec-side-active) 100%);border:1px solid var(--ec-border);border-left:4px solid ${accent};border-radius:0 0 14px 0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:17px;color:var(--ec-plum-ink)">${esc(title)}</h3><small style="color:var(--ec-muted)">${esc(sub)}</small></div>
      ${pill ? `<span class="badge badge-ok" style="background:#FFF;border:1px solid var(--ec-border);color:var(--ec-plum-ink);padding:4px 11px">${esc(pill)}</span>` : ''}
    </div>`;
  },

  classOpts(sel) {
    const cfgCls = Array.from(new Set([...(this.meta.masterClasses || []), ...(this.meta.classes || []).map(c => c.class_name)].filter(Boolean)));
    const cls = cfgCls.length ? cfgCls : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'];
    return cls.map(c => `<option value="${window.EC.esc(c)}" ${c === sel ? 'selected' : ''}>${window.EC.esc(c)}</option>`).join('');
  },

  groupOpts(sel, includeAll = true) {
    const grps = Array.from(new Set([...(includeAll ? ['All'] : []), ...(this.meta.masterGroups || []), 'General', 'Science', 'Humanities', 'Business Studies'].filter(Boolean)));
    return grps.map(g => `<option value="${window.EC.esc(g)}" ${g === sel ? 'selected' : ''}>${window.EC.esc(g)}</option>`).join('');
  },

  matchesLevelFilter(ms) {
    const lv = this.subjLevelFilter;
    if (lv === 'All') return true;
    const n = String(ms.subject_name || '').toLowerCase();
    const mpo68 = ['charupath', 'anandapath', 'grammar & composition', 'english for today', 'mathematics (গণিত)', 'science (বিজ্ঞান)', 'global studies', '154', 'moral education', 'physical education', 'work and life', 'arts and crafts', 'agriculture', 'home science', 'arabic', 'sanskrit', 'pali', 'music'];
    const is68 = mpo68.some(k => n.includes(k) || String(ms.subject_code || '').toLowerCase() === k);
    if (lv === 'MPO68') return is68;
    const isHsc = ['1st paper', '2nd paper'].some(k => n.includes(k)) && !n.includes('charupath') && !n.includes('grammar') && !n.includes('for today');
    if (lv === 'HSC') return isHsc;
    return !is68;
  },

  // 1. CLASS & GROUP WISE SUBJECT SETUP
  renderSubjectSetup() {
    const { esc } = window.EC;
    const master = this.meta.masterSubjects || [];
    const q = this.subjSearch.trim().toLowerCase();
    const filteredMaster = master.filter(s =>
      this.matchesLevelFilter(s) &&
      (!q || String(s.subject_name).toLowerCase().includes(q) || String(s.subject_code || '').toLowerCase().includes(q))
    );
    const selectedNames = new Set(this.draftSubjects.map(d => String(d.subjectName).toLowerCase()));
    const levels = [['All', 'All Subjects'], ['MPO68', 'Class 6–8 (MPO Books)'], ['SSC', 'Class 9–10'], ['HSC', 'Class 11–12']];

    return `
      ${this.banner('Class & Group Wise Subject Setup', `${this.setupClass} (${this.setupGroup}) • ${this.draftSubjects.length} selected`, `${this.draftSubjects.length} in table`)}

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
          <div><b>Available Subjects</b><br><small style="color:var(--ec-muted)">গ্রুপ অনুযায়ী বিষয় ও ৪র্থ বিষয় টিক দিন</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.selectMpo68Preset()">+ Class 6–8 MPO</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.selectFourthPreset()">+ ৪র্থ বিষয় (কৃষি/গার্হস্থ্য/উচ্চতর গণিত)</button>
            <input style="width:190px" placeholder="Search subject or code..." value="${esc(this.subjSearch)}" oninput="EduCoreExamSuite.subjSearch=this.value;window.EC.renderApp()">
            <form onsubmit="EduCoreExamSuite.addMasterSubject(event)" style="display:flex;gap:6px">
              <input name="subjectName" placeholder="Custom subject..." required style="width:135px">
              <input name="subjectCode" placeholder="Code" style="width:65px">
              <button class="btn btn-outline btn-sm" type="submit">+ Add</button>
            </form>
          </div>
        </div>
        <div class="tabs-bar" style="margin-bottom:10px;padding-bottom:8px">
          ${levels.map(([k, lbl]) => `<button type="button" class="btn btn-sm ${this.subjLevelFilter===k?'btn-primary':'btn-outline'}" onclick="EduCoreExamSuite.subjLevelFilter='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
        </div>
        <div style="max-height:280px;overflow-y:auto;border:1px solid var(--ec-border);border-radius:4px;padding:12px;background:#FAF8FB;display:grid;grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:8px 16px">
          ${filteredMaster.map(ms => {
            const checked = selectedNames.has(String(ms.subject_name).toLowerCase());
            return `<label class="chk" style="margin:0;padding:5px 7px;border-radius:3px;cursor:pointer;background:${checked?'var(--ec-side-active)':'transparent'};border:1px solid ${checked?'var(--ec-navy)':'transparent'}">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="EduCoreExamSuite.toggleDraftSubj('${esc(ms.subject_name)}','${esc(ms.subject_code||'')}',this.checked)">
              <span><b>${esc(ms.subject_name)}</b> ${ms.subject_code ? `<small style="color:var(--ec-muted)">(${esc(ms.subject_code)})</small>` : ''}</span>
            </label>`;
          }).join('') || '<small style="color:var(--ec-muted)">No subjects match this filter.</small>'}
        </div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:end;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div><b>Class &amp; Group Wise Subject Setting</b><br><small style="color:var(--ec-muted)">ক্লাস এবং গ্রুপ সিলেক্ট করে Compulsory / 4th Subject সেভ করুন</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <div><label>CLASS NAME</label><select style="width:auto;min-width:130px" onchange="EduCoreExamSuite.setupClass=this.value;EduCoreExamSuite.loadDraftFromMeta();window.EC.renderApp()">${this.classOpts(this.setupClass)}</select></div>
            <div><label>GROUP NAME</label><select style="width:auto;min-width:130px" onchange="EduCoreExamSuite.setupGroup=this.value;EduCoreExamSuite.loadDraftFromMeta();window.EC.renderApp()">${this.groupOpts(this.setupGroup, true)}</select></div>
            <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.loadDraftFromMeta();window.EC.renderApp()">Refresh Data</button>
          </div>
        </div>

        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>SUBJECT NAME</th><th>SUBJECT TYPE</th><th>SERIAL</th><th>MERGE CODE</th><th>ACTIONS</th></tr></thead>
            <tbody>
              ${this.draftSubjects.map((d, i) => `<tr>
                <td>${i + 1}</td>
                <td><b>${esc(d.subjectName)}</b> ${d.subjectCode ? `<small style="color:var(--ec-muted)">(${esc(d.subjectCode)})</small>` : ''}</td>
                <td>
                  <select style="width:auto;min-width:140px" onchange="EduCoreExamSuite.draftSubjects[${i}].subjectRole=this.value">
                    <option value="compulsory" ${d.subjectRole==='compulsory'?'selected':''}>Compulsory</option>
                    <option value="fourth" ${d.subjectRole==='fourth'?'selected':''}>4th / Optional</option>
                    <option value="selective" ${d.subjectRole==='selective'?'selected':''}>Selective</option>
                  </select>
                </td>
                <td><input type="number" style="width:72px" value="${d.serialNo}" onchange="EduCoreExamSuite.draftSubjects[${i}].serialNo=Number(this.value)"></td>
                <td><input style="width:95px" placeholder="e.g. 101" value="${esc(d.mergeCode)}" onchange="EduCoreExamSuite.draftSubjects[${i}].mergeCode=this.value"></td>
                <td><button type="button" class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.removeDraftSubj(${i})">Remove</button></td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--ec-muted);padding:24px">No subjects selected — tick subjects above.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:8px">
          <small style="color:var(--ec-muted)">Saving for: <b>${esc(this.setupClass)}</b> → Group: <b>${esc(this.setupGroup)}</b> (${this.draftSubjects.length} subjects)</small>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.draftSubjects=[];window.EC.renderApp()">Clear Table</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveSubjectSetup()">Save Subject Setup</button>
          </div>
        </div>
      </div>`;
  },

  // 2. SUBJECT SETUP VIEW
  renderSubjectView() {
    const { esc } = window.EC, all = this.meta.structures || [];
    const list = this.viewClassFilter === 'All' ? all : all.filter(s => s.class_name === this.viewClassFilter);
    return `
      ${this.banner('Subject Setup View', 'সকল শ্রেণি ও গ্রুপে সেটকৃত বিষয়, সিরিয়াল, মার্জ ও নম্বরের তালিকা', `${list.length} subjects`)}
      <div class="ec-card" style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
        <div><label>Filter by Class</label><select style="width:auto" onchange="EduCoreExamSuite.viewClassFilter=this.value;window.EC.renderApp()"><option value="All">All Classes</option>${this.classOpts(this.viewClassFilter)}</select></div>
        <button class="btn btn-primary btn-sm" onclick="goTab('suite_subj_setup')">+ Setup Subjects</button>
      </div>
      <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Class</th><th>Group</th><th>Subject</th><th>Code</th><th>Type</th><th>Serial</th><th>Merge</th><th>Marks (Full/Pass)</th><th>Del</th></tr></thead><tbody>
        ${list.map((s, i) => `<tr>
          <td>${i + 1}</td><td><b>${esc(s.class_name)}</b></td><td><span class="badge badge-ok">${esc(s.group_name||'All')}</span></td>
          <td><b>${esc(s.subject_name)}</b></td><td>${esc(s.subject_code||'-')}</td>
          <td><span class="badge ${s.subject_role==='fourth'?'badge-warn':'badge-ok'}">${esc(s.subject_role||'compulsory')}</span></td>
          <td>${s.serial_no||1}</td><td>${esc(s.merge_code||'-')}</td>
          <td>${s.total_full_marks} / ${s.total_pass_marks}</td>
          <td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.deleteStruct('${s.id}')">Del</button></td>
        </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--ec-muted)">No subjects configured yet.</td></tr>'}
      </tbody></table></div></div>`;
  },

  // 3. SHORT CODE SETUP
  renderShortCodes() {
    const { esc } = window.EC, codes = this.meta.shortCodes || [];
    return `
      ${this.banner('Add Short Code (নম্বর বিভাজন কোড)', 'CQ, MCQ, Practical, Class Test ইত্যাদি শর্ট কোড ম্যানেজ করুন', `${codes.length} codes`)}
      <div class="ec-card">
        <form onsubmit="EduCoreExamSuite.addShortCode(event)" class="ec-grid" style="align-items:end">
          <div><label>Short Code Key *</label><input name="codeKey" placeholder="e.g. WRITTEN / VIVA" required></div>
          <div><label>Display Label *</label><input name="codeLabel" placeholder="e.g. Written Exam" required></div>
          <div><label>Default Full</label><input name="defaultFull" type="number" value="50"></div>
          <div><label>Default Pass</label><input name="defaultPass" type="number" value="17"></div>
          <div><button class="btn btn-primary" type="submit">+ Add Short Code</button></div>
        </form>
        <div class="ec-table-wrap"><table><thead><tr><th>Code Key</th><th>Label</th><th>Default Full</th><th>Default Pass</th><th>Action</th></tr></thead><tbody>
          ${codes.map(c => `<tr><td><b>${esc(c.code_key)}</b></td><td>${esc(c.code_label)}</td><td>${c.default_full}</td><td>${c.default_pass}</td><td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.delShortCode('${c.id}')">Delete</button></td></tr>`).join('')}
        </tbody></table></div>
      </div>`;
  },

  // 4. CLASS -> SET EXAM MARKS
  renderSetMarks() {
    const { esc } = window.EC, structs = this.meta.structures || [], codes = this.meta.shortCodes || [];
    if (!this.marksEditStructId && structs.length) this.pickMarksStruct(structs[0].id);
    const active = structs.find(s => s.id === this.marksEditStructId);
    const totF = this.marksDraftComps.reduce((a, b) => a + Number(b.fullMarks || 0), 0);
    const totP = this.marksDraftComps.reduce((a, b) => a + Number(b.passMarks || 0), 0);

    return `
      ${this.banner('Class -> Set Exam Marks', 'প্রতিটি বিষয়ের CQ, MCQ, Practical পূর্ণ ও পাস নম্বর নির্ধারণ করুন', active ? `Total: ${totF} / Pass: ${totP}` : '')}
      <div class="ec-card">
        <label>Select Configured Subject</label>
        <select onchange="EduCoreExamSuite.pickMarksStruct(this.value);window.EC.renderApp()">
          ${structs.map(s => `<option value="${s.id}" ${s.id===this.marksEditStructId?'selected':''}>${esc(s.class_name)} [${esc(s.group_name||'All')}] — ${esc(s.subject_name)} (${s.total_full_marks}/${s.total_pass_marks})</option>`).join('') || '<option value="">No subjects setup yet</option>'}
        </select>
      </div>
      ${active ? `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <b>Components for ${esc(active.class_name)} (${esc(active.group_name||'All')}) — ${esc(active.subject_name)}</b>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${codes.map(cd => `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.addCompRow('${esc(cd.code_key)}','${esc(cd.code_key)}',${cd.default_full},${cd.default_pass})">+ ${esc(cd.code_key)}</button>`).join('')}
            </div>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Key</th><th>Label</th><th>Full Marks</th><th>Pass Marks</th><th>Required Pass</th><th>Del</th></tr></thead><tbody>
            ${this.marksDraftComps.map((c, i) => `<tr>
              <td><b>${esc(c.key)}</b></td>
              <td><input value="${esc(c.label)}" onchange="EduCoreExamSuite.marksDraftComps[${i}].label=this.value"></td>
              <td><input type="number" value="${c.fullMarks}" onchange="EduCoreExamSuite.marksDraftComps[${i}].fullMarks=Number(this.value);window.EC.renderApp()"></td>
              <td><input type="number" value="${c.passMarks}" onchange="EduCoreExamSuite.marksDraftComps[${i}].passMarks=Number(this.value);window.EC.renderApp()"></td>
              <td><input type="checkbox" style="width:auto" ${c.isRequired!==false?'checked':''} onchange="EduCoreExamSuite.marksDraftComps[${i}].isRequired=this.checked"></td>
              <td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.marksDraftComps.splice(${i},1);window.EC.renderApp()">x</button></td>
            </tr>`).join('')}
          </tbody></table></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px">
            <span>Calculated Total Full: <b>${totF}</b> • Pass: <b>${totP}</b></span>
            <button class="btn btn-primary" onclick="EduCoreExamSuite.saveMarksConfig()">Save Exam Marks Setup</button>
          </div>
        </div>` : ''}`;
  },

  // 5. SET 4TH SUBJECT PER STUDENT (কৃষি / গার্হস্থ্য / উচ্চতর গণিত ইত্যাদি)
  renderFourthSubject() {
    const { esc } = window.EC, fd = this.fourthData;
    const sessions = Array.from(new Set([...(this.meta.sessions || []).map(x => x.session_name), '2026', '2027']));
    const extra4th = ['Agriculture Studies (কৃষিশিক্ষা)', 'Home Science (গার্হস্থ্য বিজ্ঞান)', 'Higher Mathematics (উচ্চতর গণিত)'];
    const all4thOpts = fd ? Array.from(new Set([...(fd.subjects || []), ...extra4th])) : [];
    const grpNorm = String(this.fourthGroup || 'All').toLowerCase();
    const visibleStudents = fd ? (fd.students || []).filter(st => grpNorm === 'all' || String(st.group_name || 'General').toLowerCase() === grpNorm) : [];

    const summaryCounts = {};
    if (fd) {
      visibleStudents.forEach(st => {
        const picked = fd.assignments[st.id] || 'Not Set';
        summaryCounts[picked] = (summaryCounts[picked] || 0) + 1;
      });
    }

    return `
      ${this.banner('Set 4th / Optional Subject (কৃষি, গার্হস্থ্য, উচ্চতর গণিত)', 'গ্রুপ ও শিক্ষার্থী অনুযায়ী কে কোন ৪র্থ বিষয় নিবে তা নির্ধারণ করুন — মার্ক ইনপুট ও মার্কশীটে এটি স্বয়ংক্রিয়ভাবে ব্যবহৃত হবে')}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>Class</label><select onchange="EduCoreExamSuite.fourthClass=this.value">${this.classOpts(this.fourthClass)}</select></div>
        <div><label>Group</label><select onchange="EduCoreExamSuite.fourthGroup=this.value;window.EC.renderApp()">${this.groupOpts(this.fourthGroup, true)}</select></div>
        <div><label>Session</label><select onchange="EduCoreExamSuite.fourthSession=this.value">${sessions.map(y => `<option ${this.fourthSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
        <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadFourthSubjects()">Get Students</button>
      </div>
      ${fd ? `
        <div class="ec-card">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
            ${Object.entries(summaryCounts).map(([subj, cnt]) => `<span class="badge ${subj==='Not Set'?'badge-warn':'badge-ok'}">${esc(subj)}: ${cnt} জন</span>`).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <select id="bulk4thSel" style="width:auto"><option value="">-- Bulk Assign Visible (${visibleStudents.length}) --</option>${all4thOpts.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.applyBulk4th()">Apply to Listed</button>
            </div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveFourthSubjects()">Save 4th Subjects</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Roll</th><th>ID</th><th>Student Name</th><th>Group</th><th>4th / Optional Subject</th></tr></thead><tbody>
            ${visibleStudents.map((st) => `<tr>
              <td><b>${st.roll}</b></td><td>${esc(st.student_uid)}</td><td><b>${esc(st.name)}</b></td><td><span class="badge badge-ok">${esc(st.group_name||'General')}</span></td>
              <td><select onchange="EduCoreExamSuite.fourthData.assignments['${st.id}']=this.value;window.EC.renderApp()">
                <option value="">-- None --</option>
                ${all4thOpts.map(sb => `<option value="${esc(sb)}" ${fd.assignments[st.id]===sb?'selected':''}>${esc(sb)}</option>`).join('')}
              </select></td>
            </tr>`).join('') || '<tr><td colspan="5">No students in this class/group.</td></tr>'}
          </tbody></table></div>
        </div>` : ''}`;
  },

  computeSheetStats() {
    const rows = this.sheet?.rows || [];
    let abs = 0, pass = 0, fail = 0;
    for (const r of rows) {
      if (r.isAbsent) abs++;
      else if (r.grade === 'F') fail++;
      else if (r.grade && r.grade !== '-') pass++;
    }
    return { total: rows.length, abs, pass, fail };
  },

  // 6. MARKS INPUT WITH GROUP & 4TH SUBJECT AWARENESS
  renderMarksInput() {
    const { esc } = window.EC, f = this.f, sh = this.sheet;
    const locked = sh && (sh.exam.is_published || sh.exam.is_locked);
    const { configured, others } = this.getClassSubjects(f.className, f.groupName);
    const examsList = Array.from(new Set([...(this.meta.exams || []).map(e => e.exam_name), 'Annual Examination', 'Half Yearly Examination', 'Pre-Test Examination', 'Test Examination', 'Model Test', 'Class Test'].filter(Boolean)));
    const sessionsList = Array.from(new Set([...(this.meta.sessions || []).map(s => s.session_name), '2026', '2027', '2025-2026', '2026-2027']));
    const st = sh ? this.computeSheetStats() : null;
    const isFourthSubj = sh?.structure?.subject_role === 'fourth';

    return `
      ${this.banner('Marks Input (নম্বর এন্ট্রি)', 'ক্লাস ও গ্রুপ বাছাই করলে ওই গ্রুপের বিষয়গুলো অটো আসবে — ৪র্থ বিষয়ের ক্ষেত্রে শিক্ষার্থীর ৪র্থ বিষয় মিলিয়ে নম্বর দিন', sh ? `${sh.rows.length} students loaded` : 'Select Class, Group, Subject & Load Sheet')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <div><b>Marks Sheet Selector</b><br><small style="color:var(--ec-muted)">${configured.length ? `${esc(f.className)} (${esc(f.groupName)})-এর ${configured.length}টি বিষয় সেট করা আছে` : 'সাবজেক্ট সেটআপ না থাকলেও নিচের সব বিষয় থেকে বাছাই করা যাবে'}</small></div>
          <button class="btn btn-primary" onclick="EduCoreExamSuite.loadMarksSheet()">Load Marks Sheet</button>
        </div>
        <div class="ec-grid">
          <div><label>Class *</label><select onchange="EduCoreExamSuite.onMarksClassChange(this.value)">${this.classOpts(f.className)}</select></div>
          <div><label>Group</label><select onchange="EduCoreExamSuite.onMarksGroupChange(this.value)">${this.groupOpts(f.groupName, true)}</select></div>
          <div><label>Section</label><select onchange="EduCoreExamSuite.f.section=this.value;EduCoreExamSuite.sheet=null"><option value="All">All</option><option ${f.section==='A'?'selected':''}>A</option><option ${f.section==='B'?'selected':''}>B</option><option ${f.section==='C'?'selected':''}>C</option></select></div>
          <div><label>Shift</label><select onchange="EduCoreExamSuite.f.shift=this.value;EduCoreExamSuite.sheet=null"><option>All Shifts</option><option>Morning</option><option>Day</option></select></div>
          <div style="grid-column:span 1">
            <label>Subject * (গ্রুপ ওয়াইজ ড্রপডাউন)</label>
            ${this.customSubjMode ? `
              <div style="display:flex;gap:4px">
                <input value="${esc(f.subjectName)}" placeholder="Custom subject..." onchange="EduCoreExamSuite.f.subjectName=this.value">
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.customSubjMode=false;window.EC.renderApp()">List</button>
              </div>
            ` : `
              <select onchange="EduCoreExamSuite.onMarksSubjChange(this.value)">
                ${configured.length ? `<optgroup label="Configured for ${esc(f.className)} (${esc(f.groupName)})">${configured.map(x => `<option value="${esc(x)}" ${f.subjectName===x?'selected':''}>${esc(x)}</option>`).join('')}</optgroup>` : ''}
                ${others.length ? `<optgroup label="All Other Subjects &amp; Books">${others.map(x => `<option value="${esc(x)}" ${f.subjectName===x?'selected':''}>${esc(x)}</option>`).join('')}</optgroup>` : ''}
                <option value="__CUSTOM__">+ Type Custom Subject Name...</option>
              </select>
            `}
          </div>
          <div><label>Exam *</label><select onchange="EduCoreExamSuite.f.examName=this.value;EduCoreExamSuite.sheet=null">${examsList.map(x=>`<option ${f.examName===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>
          <div><label>Session / Year *</label><select onchange="EduCoreExamSuite.f.year=this.value;EduCoreExamSuite.sheet=null">${sessionsList.map(y=>`<option value="${esc(y)}" ${f.year===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
        </div>
      </div>
      ${sh ? `
        ${locked ? `<div class="ec-card" style="background:#FFFBEB;border-color:#FDE68A;color:#92400E;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><span>Exam is published — marks are read-only. Set status to Editable to edit marks again.</span><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',0)">Set Editable</button></div>` : `<div style="text-align:right;margin-bottom:10px"><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',1)">Publish &amp; Lock Marks</button></div>`}
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div>
              <b>${esc(sh.structure.subject_name)} — ${esc(sh.exam.exam_name)} (${esc(sh.exam.class_name)})</b>
              ${isFourthSubj ? `<span class="badge badge-warn" style="margin-left:6px">4th / Optional Subject</span>` : ''}
              <div id="esStats" style="font-size:12px;color:var(--ec-muted);margin-top:2px">Total: <b>${st.total}</b> • Pass: <b style="color:var(--ec-success)">${st.pass}</b> • Fail: <b style="color:var(--ec-danger)">${st.fail}</b> • Absent: <b style="color:var(--ec-warn)">${st.abs}</b></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${isFourthSubj ? `<label class="chk" style="margin:0"><input type="checkbox" ${this.onlyFourthOpted?'checked':''} onchange="EduCoreExamSuite.onlyFourthOpted=this.checked;window.EC.renderApp()"> শুধু এই ৪র্থ বিষয়ধারী দেখাও</label>` : ''}
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(true)">Blank</button>
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(false)">Print</button>
              ${!locked ? `<button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveMarks()">Save Marks</button>` : ''}
            </div>
          </div>
          <div id="esErr" style="display:none;background:#FFF1F2;border:1px solid #FECDD3;color:var(--ec-danger);padding:8px 12px;border-radius:4px;margin-bottom:10px;font-weight:600"></div>
          <div class="ec-table-wrap"><table><thead><tr><th>Student Name</th><th>Student ID</th><th>Class / Group</th><th>Roll</th><th>4th Subject</th><th>Full</th>${sh.components.map(c=>`<th>${esc(c.component_label)} (${c.full_marks}/${c.pass_marks})</th>`).join('')}<th>Total (${sh.paper.full_marks})</th><th>Grade</th><th>GPA</th><th>Absent</th></tr></thead><tbody>
            ${sh.rows.map((r, i) => {
              const opted4 = r.fourthSubject || r.fourth_subject || '';
              const matches4th = !opted4 || opted4.toLowerCase() === String(sh.structure.subject_name || '').toLowerCase();
              if (isFourthSubj && this.onlyFourthOpted && opted4 && !matches4th) return '';
              return `<tr style="${isFourthSubj && opted4 && !matches4th ? 'opacity:.55;background:#FAFAFA' : ''}"><td><b>${esc(r.studentName)}</b></td><td>${esc(r.studentUid)}</td><td>${esc(r.className)} <small style="color:var(--ec-muted)">(${esc(r.groupName||r.group_name||'General')})</small></td><td>${r.roll}</td><td>${opted4 ? `<span class="badge ${matches4th?'badge-ok':'badge-warn'}">${esc(opted4)}</span>` : '<small style="color:var(--ec-muted)">-</small>'}</td><td>${sh.paper.full_marks}</td>
              ${sh.components.map(c => { const v = Number(r.marks?.[c.component_key] || 0); return `<td><input class="sheet-input" data-es-i="${i}" data-es-k="${esc(c.component_key)}" type="number" min="0" max="${c.full_marks}" value="${r.isAbsent ? 0 : v}" ${(locked || r.isAbsent) ? 'disabled' : ''} oninput="EduCoreExamSuite.onCell(${i},'${esc(c.component_key)}',this.value,${c.full_marks},this)" onkeydown="EduCoreExamSuite.onCellKey(event,${i},'${esc(c.component_key)}')"></td>`; }).join('')}
              <td id="es-tot-${i}"><b>${r.isAbsent ? 0 : r.total}</b></td><td id="es-grd-${i}"><span class="badge ${r.isAbsent?'badge-warn':r.grade==='F'?'badge-err':'badge-ok'}">${r.isAbsent ? 'A' : esc(r.grade)}</span></td><td id="es-gpa-${i}">${r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1)}</td>
              <td><input type="checkbox" style="width:auto" ${r.isAbsent ? 'checked' : ''} ${locked ? 'disabled' : ''} onchange="EduCoreExamSuite.onAbs(${i},this.checked)"></td></tr>`;
            }).join('') || '<tr><td colspan="12">No active students found in this class/section.</td></tr>'}
          </tbody></table></div>
        </div>` : ''}`;
  },

  renderPermissions() {
    const { esc } = window.EC, allPerms = this.meta.permissions || [];
    const onCnt = allPerms.filter(p => p.is_allowed === 1).length, offCnt = allPerms.length - onCnt;
    const perms = this.permFilterOnly ? allPerms.filter(p => p.class_name === this.f.className) : allPerms;
    return `
      ${this.banner('Exam Report Permission', 'Control which class exams may show their reports', `${allPerms.length} permissions set`)}
      <div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Permission On</div><div class="ec-kpi-val" style="color:var(--ec-success)">${onCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Permission Off</div><div class="ec-kpi-val" style="color:var(--ec-warn)">${offCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${allPerms.length}</div></div></div>
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div><b>Set a Permission</b><br><small style="color:var(--ec-muted)">Pick a class, exam and year, then switch its reports on or off</small></div>
          <div style="display:flex;gap:6px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.permFilterOnly=!EduCoreExamSuite.permFilterOnly;window.EC.renderApp()">${this.permFilterOnly?'Show All':'View Current'}</button><button class="btn btn-primary btn-sm" onclick="document.getElementById('permForm').requestSubmit()">Save</button></div>
        </div>
        <form id="permForm" onsubmit="EduCoreExamSuite.savePerm(event)" class="ec-grid">
          <div><label>Class *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(this.f.className)}</select></div>
          <div><label>Exam Name *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
          <div><label>Year *</label><input name="year" value="2026" required></div>
          <div><label>Permission *</label><select name="isAllowed"><option value="1">On</option><option value="0">Off</option></select></div>
        </form>
      </div>
      <div class="ec-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>Report Permission List</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.reloadMeta()">Refresh</button></div>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Class</th><th>Exam</th><th>Year</th><th>Permission</th><th>Updated</th></tr></thead><tbody>
          ${perms.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.class_name)}</b></td><td>${esc(p.exam_name)}</td><td>${esc(p.session_year)}</td><td><span class="badge ${p.is_allowed ? 'badge-ok' : 'badge-warn'}">${p.is_allowed ? 'on' : 'off'}</span></td><td>${esc(p.updated_at)}</td></tr>`).join('') || '<tr><td colspan="6">No permissions recorded yet.</td></tr>'}
        </tbody></table></div>
      </div>`;
  },

  renderDeleteSubject() {
    const { configured, others } = this.getClassSubjects(this.f.className, this.f.groupName);
    const allSubjs = [...configured, ...others];
    return `${this.banner('Exam Delete By Subject Wise', 'Safely remove entered marks of a specific subject', 'Audit Logged', 'var(--ec-danger)')}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.deleteSubjectMarks(event)" class="ec-grid">
        <div><label>Class *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value;window.EC.renderApp()">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam Name *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>Year *</label><input name="year" value="2026" required></div>
        <div><label>Subject Name *</label><select name="subjectName">${allSubjs.map(s => `<option value="${window.EC.esc(s)}">${window.EC.esc(s)}</option>`).join('')}</select></div>
        <div style="display:flex;align-items:end"><button class="btn btn-danger" type="submit">Delete Subject Marks</button></div>
      </form></div>`;
  },

  renderExamSms(isGrand) {
    return `${this.banner(isGrand ? 'Grand Exam SMS Send' : 'Exam SMS', 'Send result or exam alerts to guardians', `SMS Balance: ${this.meta.tenant?.sms_balance || 0}`)}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.sendSms(event)"><div class="ec-grid">
        <div><label>Class</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam Name</label><input name="examName" value="${isGrand ? 'Grand Final 2026' : 'Annual Examination'}" required></div>
        <div><label>Audience</label><select name="audience"><option>All Students</option><option>Passed Only</option><option>Failed Only</option><option>Absent Only</option></select></div>
      </div><label>SMS Message</label><textarea name="customText" rows="3" required>Dear Guardian, Examination result for your child has been published.</textarea><button class="btn btn-primary" style="margin-top:8px" type="submit">Send Exam SMS</button></form></div>`;
  },

  renderGrand(tab) {
    const { esc } = window.EC, cfgs = this.meta.grandConfigs || [], gd = this.grandData;
    if (tab === 'suite_grand_setup') {
      return `${this.banner('Setup Grand Final', 'Combine multiple exams with weightage (%)', `${cfgs.length} setups`)}
        <div class="ec-card"><div class="ec-grid"><div><label>Class</label><select id="gfCls">${this.classOpts(this.f.className)}</select></div><div><label>Year</label><input id="gfYear" value="2026"></div><div><label>Title</label><input id="gfTitle" value="Grand Final 2026"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0"><b>Included Exams &amp; Weight (%)</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.grandWeights.push({examId:'',examName:'',weight:20});window.EC.renderApp()">+ Add Exam</button></div>
          ${this.grandWeights.map((w, i) => `<div class="ec-grid" style="margin-top:6px"><div><label>Select Exam</label><select onchange="EduCoreExamSuite.grandWeights[${i}].examId=this.value;EduCoreExamSuite.grandWeights[${i}].examName=this.options[this.selectedIndex].text"><option value="">-- Pick Exam --</option>${this.meta.exams.map(e=>`<option value="${e.id}" ${w.examId===e.id?'selected':''}>${esc(e.exam_name)} (${esc(e.class_name)})</option>`).join('')}</select></div><div><label>Weight (%)</label><input type="number" value="${w.weight}" onchange="EduCoreExamSuite.grandWeights[${i}].weight=Number(this.value)"></div></div>`).join('')}
          <button class="btn btn-primary" style="margin-top:8px" onclick="EduCoreExamSuite.saveGrandSetup()">Save Grand Setup</button></div>`;
    }
    if (tab === 'suite_grand_process') {
      return `${this.banner('Grand Final Process', 'Calculate combined marks, GPA & merit positions', 'One-Click Engine')}
        <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>Title</th><th>Class</th><th>Year</th><th>Action</th></tr></thead><tbody>
          ${cfgs.map(c => `<tr><td><b>${esc(c.grand_name)}</b></td><td>${esc(c.class_name)}</td><td>${esc(c.session_year)}</td><td><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.processGrand('${c.id}')">Process Now</button></td></tr>`).join('') || '<tr><td colspan="4">Configure Setup Grand first.</td></tr>'}
        </tbody></table></div></div>`;
    }
    return `${this.banner('Grand Final Reports', 'Merit, Fail, Pass/Fail %, Progress & Tabulation', gd ? `${gd.rows.length} students` : 'Load Results')}
      <div class="ec-card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="gfPick" style="width:auto">${cfgs.map(c=>`<option value="${c.id}">${esc(c.grand_name)} (${esc(c.class_name)})</option>`).join('') || '<option value="">No Grand Setup yet</option>'}</select><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadGrandResults()">Load Report</button>${gd ? `<button class="btn btn-outline btn-sm" onclick="window.print()">Print</button>` : ''}</div>
      ${gd ? this.renderGrandView(tab, gd) : ''}`;
  },

  renderGrandView(tab, gd) {
    const { esc } = window.EC;
    if (tab === 'suite_grand_pct') return `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${gd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Passed</div><div class="ec-kpi-val" style="color:var(--ec-success)">${gd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Failed</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${gd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${gd.summary.passPct}%</div></div></div>`;
    let rows = gd.rows; if (tab === 'suite_grand_merit') rows = rows.filter(r => r.status === 'Pass'); if (tab === 'suite_grand_fail') rows = rows.filter(r => r.status === 'Fail');
    const subjIds = Object.keys(gd.rows[0]?.subjects || {});
    if (tab === 'suite_grand_progress') {
      return `<div class="ec-card" id="printZone">${rows.map(r => `<div style="border:1px solid var(--ec-border);padding:12px;margin-bottom:12px;page-break-inside:avoid"><b>Roll ${r.roll} | ${esc(r.student_name)}</b> — GPA: <b>${Number(r.final_gpa).toFixed(2)}</b> (${esc(r.letter_grade)}) | Merit: ${r.merit_position || '-'}<table style="margin-top:6px"><thead><tr><th>Subject</th><th>Exams Breakdown</th><th>Weighted Total</th><th>Grade</th></tr></thead><tbody>${subjIds.map(id=>{const s=r.subjects[id];return `<tr><td>${esc(s.name)}</td><td><small>${Object.entries(s.examBreakdown||{}).map(([k,v])=>`${esc(k)}: ${v}`).join(' | ')}</small></td><td><b>${s.total}</b></td><td>${esc(s.grade)}</td></tr>`;}).join('')}</tbody></table></div>`).join('')}</div>`;
    }
    return `<div class="ec-card" id="printZone"><div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab==='suite_grand_tab'?subjIds.map(id=>`<th>${esc(gd.rows[0].subjects[id].name)}</th>`).join(''):''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.merit_position || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.student_name)}</b></td>${tab==='suite_grand_tab'?subjIds.map(id=>`<td>${r.subjects[id]?.total??'-'} (${esc(r.subjects[id]?.grade||'-')})</td>`).join(''):''}<td><b>${r.total_marks}</b></td><td><b>${Number(r.final_gpa).toFixed(2)}</b></td><td>${esc(r.letter_grade)}</td><td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.status)}</span></td></tr>`).join('')}
    </tbody></table></div></div>`;
  },

  renderReports(tab) {
    const { esc } = window.EC, f = this.f, rd = this.repData;
    const titles = { suite_rep_single:'Single Mark Sheet', suite_rep_tab1:'Tabulation [Format-1]', suite_rep_tab2:'Tabulation [Format-2] (CQ/MCQ Split)', suite_rep_tab3:'Tabulation [Format-3] (Detailed GPA)', suite_rep_tab4:'Tabulation [Format-4] (A4 Landscape)', suite_rep_merit:'Merit List', suite_rep_pf:'List of Pass-Fail', suite_rep_unassigned:'List of Unassigned Subjects', suite_rep_pct:'List of Pass/Fail Percentage', suite_rep_subj:'Subject Wise Pass/Fail', suite_rep_grade:'List of Grade Info' };
    return `${this.banner(titles[tab] || 'Exam Report', 'Official Board-Standard Examination Reports', rd ? `${rd.rows.length} students` : 'Filter & Generate')}
      <div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
        <div><label>Class</label><select onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(f.className)}</select></div>
        <div><label>Group</label><select onchange="EduCoreExamSuite.f.groupName=this.value">${this.groupOpts(f.groupName, true)}</select></div>
        <div><label>Exam</label><select onchange="EduCoreExamSuite.f.examName=this.value"><option ${f.examName==='Annual Examination'?'selected':''}>Annual Examination</option><option ${f.examName==='Half Yearly Examination'?'selected':''}>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>Year</label><input style="width:85px" value="${esc(f.year)}" onchange="EduCoreExamSuite.f.year=this.value"></div>
        <div><label>Section</label><input style="width:75px" value="${esc(f.section)}" onchange="EduCoreExamSuite.f.section=this.value"></div>
        <button class="btn btn-primary" onclick="EduCoreExamSuite.loadReport()">Generate Report</button>${rd ? `<button class="btn btn-outline" onclick="window.print()">Print / PDF</button>` : ''}
      </div>
      ${rd ? `<div class="ec-card" id="printZone">${this.renderReportBody(tab, rd)}</div>` : ''}`;
  },

  renderReportBody(tab, rd) {
    const { esc } = window.EC, t = rd.tenant;
    const hdr = `<div style="text-align:center;border-bottom:2px solid var(--ec-navy);padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} • ${esc(rd.exam.exam_name)} (${esc(rd.exam.class_name)} - ${esc(rd.exam.session_year)})</small></div>`;
    if (tab === 'suite_rep_unassigned') return hdr + `<table><thead><tr><th>Roll</th><th>Student</th><th>Unassigned Subject</th></tr></thead><tbody>${rd.unassigned.map(u=>`<tr><td>${u.roll}</td><td>${esc(u.studentName)}</td><td>${esc(u.subject)}</td></tr>`).join('') || '<tr><td colspan="3">All subjects assigned!</td></tr>'}</tbody></table>`;
    if (tab === 'suite_rep_pct') return hdr + `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${rd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass</div><div class="ec-kpi-val" style="color:var(--ec-success)">${rd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Fail</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${rd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Absent</div><div class="ec-kpi-val">${rd.summary.absCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${rd.summary.passPct}%</div></div></div>`;
    if (tab === 'suite_rep_subj') return hdr + `<table><thead><tr><th>Subject</th><th>Appeared</th><th>Passed</th><th>Failed</th><th>Absent</th><th>Highest</th><th>Average</th><th>Pass %</th></tr></thead><tbody>${rd.subjectStats.map(s=>`<tr><td><b>${esc(s.subject)}</b></td><td>${s.total}</td><td>${s.pass}</td><td>${s.fail}</td><td>${s.absent}</td><td>${s.highest}</td><td>${s.avg}</td><td><b>${s.passPct}%</b></td></tr>`).join('')}</tbody></table>`;
    if (tab === 'suite_rep_grade') return hdr + `<table><thead><tr><th>Letter Grade</th><th>A+</th><th>A</th><th>A-</th><th>B</th><th>C</th><th>D</th><th>F</th><th>Absent (A)</th></tr></thead><tbody><tr><td><b>Student Count</b></td><td>${rd.gradeCounts['A+']}</td><td>${rd.gradeCounts.A}</td><td>${rd.gradeCounts['A-']}</td><td>${rd.gradeCounts.B}</td><td>${rd.gradeCounts.C}</td><td>${rd.gradeCounts.D}</td><td>${rd.gradeCounts.F}</td><td>${rd.gradeCounts.A_ABS}</td></tr></tbody></table>`;
    if (tab === 'suite_rep_single') {
      return hdr + rd.rows.map(r => {
        const stu4th = r.fourthSubject || r.fourth_subject || '';
        const stuGrp = r.groupName || r.group_name || 'General';
        return `<div style="border:1.5px solid var(--ec-navy);border-radius:0 0 12px 0;padding:15px;margin-bottom:16px;page-break-inside:avoid">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--ec-border)">
            <div><b>Roll: ${r.roll} | ${esc(r.name)}</b> <small style="color:var(--ec-muted)">(${esc(stuGrp)})</small>${stu4th ? ` • <small>4th: <b>${esc(stu4th)}</b></small>` : ''}</div>
            <div>GPA: <b>${r.finalGpa.toFixed(2)}</b> • Grade: <b>${esc(r.letterGrade)}</b> • Merit: <b>${r.meritPosition || '-'}</b></div>
          </div>
          <table style="margin-top:4px"><thead><tr><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th><th>Status</th></tr></thead><tbody>
            ${rd.subjects.map(s => {
              const x = r.subjects[s.id];
              const is4thRow = s.subject_role === 'fourth' || x?.isFourth || (stu4th && stu4th.toLowerCase() === String(s.subject_name).toLowerCase());
              if (is4thRow && (!x || !x.entered) && (!stu4th || stu4th.toLowerCase() !== String(s.subject_name).toLowerCase())) return '';
              return `<tr><td>${esc(s.subject_name)} ${is4thRow ? '<span class="badge badge-warn">4th</span>' : ''}</td><td>${x?.status==='Absent'?'A':(x?.total??'-')}</td><td>${esc(x?.grade||'-')}</td><td>${x?.gpa??'-'}</td><td>${esc(x?.failReason||x?.status||'-')}</td></tr>`;
            }).join('')}
          </tbody></table>
        </div>`;
      }).join('');
    }
    let rows = rd.rows; if (tab === 'suite_rep_merit') rows = rows.filter(r => r.status === 'Pass');
    const isSplit = tab === 'suite_rep_tab2', isGpa = tab === 'suite_rep_tab3', isLand = tab === 'suite_rep_tab4';
    return (isLand ? `<style>@page{size:A4 landscape;margin:8mm}</style>` : '') + hdr + `<div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>`<th>${esc(s.subject_name)}</th>`).join(''):''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.meritPosition || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.name)}</b></td>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>{const x=r.subjects[s.id];if(!x||!x.entered)return '<td>-</td>';if(x.status==='Absent')return '<td style="color:var(--ec-warn);font-weight:700">A</td>';const sp=isSplit?`<br><small>${Object.values(x.comps||{}).map(c=>`${c.label}:${c.marks}`).join(' ')}</small>`:isGpa?`<br><small>GPA:${Number(x.gpa).toFixed(1)}</small>`:'';return `<td style="${x.status==='Fail'?'color:var(--ec-danger);background:#FFF1F2':''}"><b>${x.total}</b> (${esc(x.grade)})${sp}</td>`;}).join(''):''}<td><b>${r.totalMarks}</b></td><td><b>${r.finalGpa.toFixed(2)}</b></td><td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.letterGrade)}</span></td><td>${esc(r.status)}</td></tr>`).join('')}
    </tbody></table></div>`;
  },

  onMarksClassChange(cls) {
    this.f.className = cls;
    this.sheet = null;
    this.customSubjMode = false;
    this.syncDefaultMarksSubject();
    window.EC.renderApp();
  },

  onMarksGroupChange(grp) {
    this.f.groupName = grp;
    this.sheet = null;
    this.customSubjMode = false;
    this.syncDefaultMarksSubject();
    window.EC.renderApp();
  },

  onMarksSubjChange(val) {
    if (val === '__CUSTOM__') {
      this.customSubjMode = true;
      this.f.subjectName = '';
    } else {
      this.f.subjectName = val;
    }
    this.sheet = null;
    window.EC.renderApp();
  },

  selectMpo68Preset() {
    const core = [
      ['Bangla 1st Paper (Charupath / Saptabarna / Sahitya Konika)', '101', 'compulsory', '101'],
      ['Bangla 2nd Paper (Bangla Grammar & Composition)', '102', 'compulsory', '101'],
      ['English 1st Paper (English For Today)', '107', 'compulsory', '107'],
      ['English 2nd Paper (English Grammar & Composition)', '108', 'compulsory', '107'],
      ['Mathematics (গণিত)', '109', 'compulsory', ''],
      ['Science (বিজ্ঞান)', '127', 'compulsory', ''],
      ['Bangladesh and Global Studies (বাংলাদেশ ও বিশ্বপরিচয়)', '150', 'compulsory', ''],
      ['Information and Communication Technology (ICT)', '154', 'compulsory', ''],
      ['Islam and Moral Education (ইসলাম ও নৈতিক শিক্ষা)', '111', 'compulsory', ''],
      ['Physical Education and Health (শারীরিক শিক্ষা ও স্বাস্থ্য)', '147', 'compulsory', ''],
      ['Work and Life Oriented Education (কর্ম ও জীবনমুখী শিক্ষা)', '155', 'compulsory', ''],
      ['Arts and Crafts (চারু ও কারুকলা)', '148', 'compulsory', ''],
      ['Agriculture Studies (কৃষিশিক্ষা)', '134', 'fourth', '']
    ];
    for (const [subjectName, subjectCode, subjectRole, mergeCode] of core) {
      if (!this.draftSubjects.some(d => d.subjectName.toLowerCase() === subjectName.toLowerCase())) {
        this.draftSubjects.push({ subjectName, subjectCode, subjectRole, serialNo: this.draftSubjects.length + 1, mergeCode });
      }
    }
    this.toast('Class 6–8 standard MPO books added to table!');
    window.EC.renderApp();
  },

  selectFourthPreset() {
    const fourthOpts = [
      ['Agriculture Studies (কৃষিশিক্ষা)', '134', 'fourth', ''],
      ['Home Science (গার্হস্থ্য বিজ্ঞান)', '151', 'fourth', ''],
      ['Higher Mathematics (উচ্চতর গণিত)', '126', 'fourth', '']
    ];
    for (const [subjectName, subjectCode, subjectRole, mergeCode] of fourthOpts) {
      if (!this.draftSubjects.some(d => d.subjectName.toLowerCase() === subjectName.toLowerCase())) {
        this.draftSubjects.push({ subjectName, subjectCode, subjectRole, serialNo: this.draftSubjects.length + 1, mergeCode });
      }
    }
    this.toast('৪র্থ বিষয় অপশন (কৃষি, গার্হস্থ্য, উচ্চতর গণিত) টেবিলে যোগ হয়েছে!');
    window.EC.renderApp();
  },

  toggleDraftSubj(subjectName, subjectCode, ck) {
    if (ck) {
      if (!this.draftSubjects.some(d => d.subjectName.toLowerCase() === subjectName.toLowerCase())) {
        this.draftSubjects.push({ subjectName, subjectCode, subjectRole: 'compulsory', serialNo: this.draftSubjects.length + 1, mergeCode: '' });
      }
    } else {
      this.draftSubjects = this.draftSubjects.filter(d => d.subjectName.toLowerCase() !== subjectName.toLowerCase());
    }
    window.EC.renderApp();
  },
  removeDraftSubj(i) { this.draftSubjects.splice(i, 1); window.EC.renderApp(); },
  async addMasterSubject(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/exam-suite/master-subjects', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('Subject added to catalog!');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async saveSubjectSetup() {
    try {
      const r = await window.EC.api('/api/exam-suite/subject-setup/save', {
        method: 'POST',
        body: JSON.stringify({ className: this.setupClass, groupName: this.setupGroup, items: this.draftSubjects })
      });
      this.toast(`Saved ${r.count} subjects for ${this.setupClass} (${this.setupGroup})!`);
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async deleteStruct(id) {
    if (!confirm('Remove this subject from class?')) return;
    try {
      await window.EC.api('/api/exam-suite/subject-setup/' + id, { method: 'DELETE' });
      this.toast('Subject removed');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async addShortCode(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/exam-suite/short-codes', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('Short code added!');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async delShortCode(id) {
    try {
      await window.EC.api('/api/exam-suite/short-codes/' + id, { method: 'DELETE' });
      this.toast('Deleted');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  pickMarksStruct(structId) {
    this.marksEditStructId = structId;
    const p = (this.meta.papers || []).find(x => x.structure_id === structId);
    const comps = p ? (this.meta.components || []).filter(c => c.paper_id === p.id) : [];
    this.marksDraftComps = comps.map(c => ({ key: c.component_key, label: c.component_label, fullMarks: Number(c.full_marks), passMarks: Number(c.pass_marks), isRequired: !!c.is_required }));
  },
  addCompRow(key, label, fullMarks, passMarks) {
    this.marksDraftComps.push({ key, label, fullMarks, passMarks, isRequired: true });
    window.EC.renderApp();
  },
  async saveMarksConfig() {
    try {
      const r = await window.EC.api('/api/exam-suite/marks-config/save', { method: 'POST', body: JSON.stringify({ structureId: this.marksEditStructId, components: this.marksDraftComps }) });
      this.toast(`Saved! Total ${r.totalFull} / Pass ${r.totalPass}`);
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async loadFourthSubjects() {
    try {
      this.fourthData = await window.EC.api(`/api/exam-suite/fourth-subjects?className=${encodeURIComponent(this.fourthClass)}&session=${encodeURIComponent(this.fourthSession)}`);
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  applyBulk4th() {
    const val = document.getElementById('bulk4thSel').value;
    if (!val || !this.fourthData) return;
    const grpNorm = String(this.fourthGroup || 'All').toLowerCase();
    this.fourthData.students.forEach(st => {
      if (grpNorm === 'all' || String(st.group_name || 'General').toLowerCase() === grpNorm) {
        this.fourthData.assignments[st.id] = val;
      }
    });
    window.EC.renderApp();
  },
  async saveFourthSubjects() {
    try {
      const rows = (this.fourthData?.students || []).map(st => ({ studentId: st.id, subjectName: this.fourthData.assignments[st.id] || '' }));
      await window.EC.api('/api/exam-suite/fourth-subjects/save', { method: 'POST', body: JSON.stringify({ className: this.fourthClass, session: this.fourthSession, rows }) });
      this.toast('4th subjects saved!');
    } catch (err) { this.toast(err.message, true); }
  },

  async reloadMeta() { try { this.meta = null; await this.ensureMeta(); this.toast('Refreshed!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async loadMarksSheet() { try { this.sheet = await window.EC.api('/api/exam-suite/marks-sheet', { method: 'POST', body: JSON.stringify(this.f) }); this.toast(`Loaded ${this.sheet.rows.length} students`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  onCellKey(e, i, key) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nxt = document.querySelector(`[data-es-i="${i + 1}"][data-es-k="${key}"]`);
    if (nxt) { nxt.focus(); nxt.select?.(); }
  },
  onCell(i, key, val, max, el) {
    const r = this.sheet.rows[i]; if (!r.marks) r.marks = {}; r.marks[key] = Number(val);
    const errBox = document.getElementById('esErr');
    if (Number(val) > max || Number(val) < 0) { el.classList.add('invalid'); errBox.style.display = 'block'; errBox.textContent = `Roll ${r.roll}: ${key} must be between 0 and ${max}`; return; }
    el.classList.remove('invalid'); errBox.style.display = 'none';
    let tot = 0, failed = false;
    for (const c of this.sheet.components) { const m = Number(r.marks[c.component_key] || 0); tot += m; if (c.is_required && m < Number(c.pass_marks)) failed = true; }
    r.total = tot; const pct = (tot / Number(this.sheet.paper.full_marks)) * 100;
    const sc = [[80,'A+',5],[70,'A',4],[60,'A-',3.5],[50,'B',3],[40,'C',2],[33,'D',1]].find(x => pct >= x[0]);
    const g = (failed || tot < Number(this.sheet.paper.pass_marks) || !sc) ? ['F', 0] : [sc[1], sc[2]];
    r.grade = g[0]; r.gpa = g[1];
    document.getElementById('es-tot-' + i).innerHTML = `<b>${tot}</b>`;
    document.getElementById('es-grd-' + i).innerHTML = `<span class="badge ${r.grade==='F'?'badge-err':'badge-ok'}">${r.grade}</span>`;
    document.getElementById('es-gpa-' + i).textContent = Number(r.gpa).toFixed(1);
    const stBox = document.getElementById('esStats');
    if (stBox) {
      const st = this.computeSheetStats();
      stBox.innerHTML = `Total: <b>${st.total}</b> • Pass: <b style="color:var(--ec-success)">${st.pass}</b> • Fail: <b style="color:var(--ec-danger)">${st.fail}</b> • Absent: <b style="color:var(--ec-warn)">${st.abs}</b>`;
    }
  },
  onAbs(i, ck) { this.sheet.rows[i].isAbsent = ck; window.EC.renderApp(); },
  async saveMarks() {
    try {
      const invalid = document.querySelector('#esErr')?.style.display === 'block';
      if (invalid) return this.toast('Fix highlighted invalid marks before saving!', true);
      const r = await window.EC.api('/api/exam-suite/save-marks', { method: 'POST', body: JSON.stringify({ examId: this.sheet.exam.id, structureId: this.sheet.structure.id, paperId: this.sheet.paper.id, year: this.f.year, rows: this.sheet.rows }) });
      this.toast(`Saved marks for ${r.saved} students!`); await this.loadMarksSheet();
    } catch (e) { this.toast(e.message, true); }
  },
  async toggleLock(id, isPublished) { try { await window.EC.api('/api/exam-suite/exam-status/' + id, { method: 'PATCH', body: JSON.stringify({ isPublished }) }); this.toast(isPublished ? 'Published & Locked' : 'Now Editable'); await this.loadMarksSheet(); } catch (e) { this.toast(e.message, true); } },
  printSheet(blank) {
    const { esc, S } = window.EC, sh = this.sheet;
    S.printHtml = `<div id="printZone"><h3>${esc(sh.structure.subject_name)} — ${esc(sh.exam.exam_name)} (${esc(sh.exam.class_name)})</h3><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th>${sh.components.map(c=>`<th>${esc(c.component_label)}</th>`).join('')}<th>Total</th><th>Grade</th></tr></thead><tbody>${sh.rows.map(r=>`<tr><td>${r.roll}</td><td>${esc(r.studentUid)}</td><td>${esc(r.studentName)}</td>${sh.components.map(c=>`<td>${blank?'':(r.isAbsent?'A':(r.marks[c.component_key]||0))}</td>`).join('')}<td>${blank?'':r.total}</td><td>${blank?'':(r.isAbsent?'A':r.grade)}</td></tr>`).join('')}</tbody></table></div>`;
    window.EC.renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  async savePerm(e) { e.preventDefault(); try { const fd = Object.fromEntries(new FormData(e.target)); await window.EC.api('/api/exam-suite/permissions', { method: 'POST', body: JSON.stringify({ ...fd, isAllowed: Number(fd.isAllowed) }) }); this.meta = null; await this.ensureMeta(); this.toast('Permission Saved!'); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async deleteSubjectMarks(e) { e.preventDefault(); try { if (!confirm('Delete all marks for this subject?')) return; const r = await window.EC.api('/api/exam-suite/delete-subject-marks', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.toast(`Deleted ${r.deletedEntries} entries!`); } catch (err) { this.toast(err.message, true); } },
  async sendSms(e) { e.preventDefault(); try { const r = await window.EC.api('/api/exam-suite/send-sms', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.meta = null; await this.ensureMeta(); this.toast(`Sent to ${r.sent} recipients!`); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async loadReport() { try { this.repData = await window.EC.api('/api/exam-suite/report', { method: 'POST', body: JSON.stringify(this.f) }); this.toast('Report Generated!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async saveGrandSetup() { try { await window.EC.api('/api/exam-suite/grand/setup', { method: 'POST', body: JSON.stringify({ className: document.getElementById('gfCls').value, year: document.getElementById('gfYear').value, grandName: document.getElementById('gfTitle').value, examWeights: this.grandWeights.filter(w => w.examId) }) }); this.meta = null; await this.ensureMeta(); this.toast('Grand Setup Saved!'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async processGrand(configId) { try { const r = await window.EC.api('/api/exam-suite/grand/process', { method: 'POST', body: JSON.stringify({ configId }) }); this.toast(`Processed ${r.processed} students!`); } catch (e) { this.toast(e.message, true); } },
  async loadGrandResults() { try { const id = document.getElementById('gfPick').value; if (!id) return this.toast('Create Setup Grand first', true); this.grandData = await window.EC.api(`/api/exam-suite/grand/${id}/results`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } }
};
