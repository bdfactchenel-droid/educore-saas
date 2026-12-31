window.EduCoreExamSuite = {
  meta: null, loading: false, err: '', sheet: null, repData: null, grandData: null, permFilterOnly: false,
  f: { className: '', groupName: 'All', section: 'All', shift: 'All', subjectName: '', examName: 'Annual Examination', year: '', roll: '', studentUid: '' },
  grandWeights: [{ examId: '', examName: 'Half Yearly Examination', weight: 40 }, { examId: '', examName: 'Annual Examination', weight: 60 }],

  subjSearch: '',
  subjLevelFilter: 'All',
  setupClass: '',
  setupGroup: 'All',
  draftSubjects: [],
  viewClassFilter: 'All',
  marksEditStructId: '',
  marksDraftComps: [],
  fourthData: null,
  fourthClass: '',
  fourthSession: '',
  fourthFilterGroup: 'All',
  fourthFilterSec: 'All',
  onlySubjectExaminees: false,
  fourthMapForSheet: {},

  tr(en, bn) {
    return window.EC?.tr ? window.EC.tr(en, bn) : en;
  },

  toast(msg, isErr = false) {
    if (window.EC && window.EC.toast) return window.EC.toast(msg, isErr ? 'err' : 'ok');
    alert(msg);
  },

  getRealClasses() {
    const m = this.meta?.masterClasses || [];
    const c = (this.meta?.classes || []).map(x => x.class_name);
    const list = Array.from(new Set([...m, ...c].filter(Boolean)));
    return list.length ? list : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'];
  },

  getRealSections() {
    const m = this.meta?.masterSections || [];
    const c = (this.meta?.classes || []).map(x => x.section);
    const list = Array.from(new Set([...m, ...c].filter(Boolean)));
    return list.length ? list : ['A'];
  },

  getRealGroups() {
    const m = this.meta?.masterGroups || [];
    const c = (this.meta?.classes || []).map(x => x.group_name);
    const list = Array.from(new Set([...m, ...c].filter(Boolean)));
    return list.length ? list : ['General'];
  },

  getRealShifts() {
    const m = this.meta?.masterShifts || [];
    const c = (this.meta?.classes || []).map(x => x.shift);
    const list = Array.from(new Set([...m, ...c].filter(Boolean)));
    return list.length ? list : ['Day'];
  },

  getRealSessions() {
    const list = (this.meta?.sessions || []).map(x => x.session_name).filter(Boolean);
    return list.length ? list : [String(new Date().getFullYear())];
  },

  getClassSubjects(cls, grp = 'All') {
    const all = (this.meta?.structures || []).filter(s => s.class_name === cls);
    if (!grp || grp === 'All') return all;
    const filtered = all.filter(s => !s.group_name || s.group_name === 'All' || s.group_name.toLowerCase() === grp.toLowerCase());
    return filtered.length ? filtered : all;
  },

  async ensureMeta() {
    if (!this.meta) {
      this.meta = await window.EC.api('/api/exam-suite/meta');
      const realClasses = this.getRealClasses();
      const realSessions = this.getRealSessions();
      const curSes = (this.meta.sessions || []).find(s => Number(s.is_current) === 1)?.session_name || realSessions[0];
      if (!this.f.className || !realClasses.includes(this.f.className)) this.f.className = realClasses[0];
      if (!this.setupClass || !realClasses.includes(this.setupClass)) this.setupClass = realClasses[0];
      if (!this.fourthClass || !realClasses.includes(this.fourthClass)) this.fourthClass = realClasses[0];
      if (!this.f.year || !realSessions.includes(this.f.year)) this.f.year = curSes;
      if (!this.fourthSession || !realSessions.includes(this.fourthSession)) this.fourthSession = curSes;

      const subjs = this.getClassSubjects(this.f.className, this.f.groupName);
      if (subjs.length && !subjs.some(s => s.subject_name === this.f.subjectName)) {
        this.f.subjectName = subjs[0].subject_name;
      }
      this.loadDraftFromMeta();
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
      return `<div class="ec-card">${this.tr('Loading Examination Suite...','পরীক্ষা মডিউল লোড হচ্ছে...')}</div>`;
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

  banner(title, sub, pill = '', accent = 'var(--ec-navy)') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="border-left:4px solid ${accent};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:17px;color:var(--ec-plum-ink)">${esc(title)}</h3><small style="color:var(--ec-muted)">${esc(sub)}</small></div>
      ${pill ? `<span class="badge badge-ok" style="background:#FFF;border:1px solid var(--ec-border);color:var(--ec-plum-ink);padding:4px 11px">${esc(pill)}</span>` : ''}
    </div>`;
  },

  classOpts(sel) {
    return this.getRealClasses().map(c => `<option value="${window.EC.esc(c)}" ${c === sel ? 'selected' : ''}>${window.EC.esc(c)}</option>`).join('');
  },
  sectionOpts(sel, includeAll = true) {
    const list = [...(includeAll ? ['All'] : []), ...this.getRealSections()];
    return list.map(s => `<option value="${window.EC.esc(s)}" ${s === sel ? 'selected' : ''}>${s === 'All' ? this.tr('All Sections','সকল শাখা') : window.EC.esc(s)}</option>`).join('');
  },
  shiftOpts(sel, includeAll = true) {
    const list = [...(includeAll ? ['All'] : []), ...this.getRealShifts()];
    return list.map(sh => `<option value="${window.EC.esc(sh)}" ${sh === sel ? 'selected' : ''}>${sh === 'All' ? this.tr('All Shifts','সকল শিফট') : window.EC.esc(sh)}</option>`).join('');
  },
  groupOpts(sel, includeAll = true) {
    const list = [...(includeAll ? ['All'] : []), ...this.getRealGroups()];
    return list.map(g => `<option value="${window.EC.esc(g)}" ${g === sel ? 'selected' : ''}>${g === 'All' ? this.tr('All Groups','সকল বিভাগ') : window.EC.esc(g)}</option>`).join('');
  },
  sessionOpts(sel) {
    return this.getRealSessions().map(y => `<option value="${window.EC.esc(y)}" ${y === sel ? 'selected' : ''}>${window.EC.esc(y)}</option>`).join('');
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

  subjectCatalogHtml() {
    const { esc } = window.EC;
    const master = this.meta.masterSubjects || [];
    const q = this.subjSearch.trim().toLowerCase();
    const filteredMaster = master.filter(s =>
      this.matchesLevelFilter(s) &&
      (!q || String(s.subject_name).toLowerCase().includes(q) || String(s.subject_code || '').toLowerCase().includes(q))
    );
    const selectedNames = new Set(this.draftSubjects.map(d => String(d.subjectName).toLowerCase()));
    return filteredMaster.map(ms => {
      const checked = selectedNames.has(String(ms.subject_name).toLowerCase());
      return `<label class="chk" style="margin:0;padding:5px 7px;border-radius:3px;cursor:pointer;background:${checked?'var(--ec-side-active)':'transparent'};border:1px solid ${checked?'var(--ec-navy)':'transparent'}">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="EduCoreExamSuite.toggleDraftSubj('${esc(ms.subject_name)}','${esc(ms.subject_code||'')}',this.checked)">
        <span><b>${esc(ms.subject_name)}</b> ${ms.subject_code ? `<small style="color:var(--ec-muted)">(${esc(ms.subject_code)})</small>` : ''}</span>
      </label>`;
    }).join('') || `<small style="color:var(--ec-muted)">${this.tr('No matching subjects.','কোনো বিষয় পাওয়া যায়নি।')}</small>`;
  },

  filterCatalogDom(val) {
    this.subjSearch = val;
    const box = document.getElementById('esSubjCatalog');
    if (box) box.innerHTML = this.subjectCatalogHtml();
  },

  // 1. CLASS BY SUBJECT SETUP
  renderSubjectSetup() {
    const { esc } = window.EC;
    const master = this.meta.masterSubjects || [];
    const levels = [['All', this.tr('All Subjects','সকল বিষয়')], ['MPO68', this.tr('Class 6–8','৬ষ্ঠ–৮ম')], ['SSC', this.tr('Class 9–10 (SSC)','৯ম–১০ম')], ['HSC', this.tr('Class 11–12 (HSC)','১১শ–১২শ')]];

    return `
      ${this.banner(this.tr('Class Subject Setup','শ্রেণিভিত্তিক বিষয় নির্ধারণ'), this.tr(`${this.draftSubjects.length} selected · ${master.length} in catalog`,`নির্বাচিত: ${this.draftSubjects.length}টি · মোট তালিকা: ${master.length}টি`))}

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
          <div><b>${this.tr('Subject Catalog','বিষয়ের তালিকা')}</b><br><small style="color:var(--ec-muted)">${this.tr('Select the subjects taught in this class and group','এই শ্রেণি ও বিভাগের বিষয়গুলোতে টিক দিন')}</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.selectMpo68Preset()">+ ${this.tr('Class 6–8 Preset','৬ষ্ঠ–৮ম প্রিসেট')}</button>
            <input style="width:200px" placeholder="${this.tr('Search subject or code...','বিষয় বা কোড খুঁজুন...')}" value="${esc(this.subjSearch)}" oninput="EduCoreExamSuite.filterCatalogDom(this.value)">
            <form onsubmit="EduCoreExamSuite.addMasterSubject(event)" style="display:flex;gap:6px">
              <input name="subjectName" placeholder="${this.tr('Custom subject...','নতুন বিষয়...')}" required style="width:140px">
              <input name="subjectCode" placeholder="Code" style="width:65px">
              <button class="btn btn-outline btn-sm" type="submit">+ ${this.tr('Add','যোগ')}</button>
            </form>
          </div>
        </div>
        <div class="tabs-bar" style="margin-bottom:10px;padding-bottom:8px">
          ${levels.map(([k, lbl]) => `<button type="button" class="btn btn-sm ${this.subjLevelFilter===k?'btn-primary':'btn-outline'}" onclick="EduCoreExamSuite.subjLevelFilter='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
        </div>
        <div id="esSubjCatalog" style="max-height:280px;overflow-y:auto;border:1px solid var(--ec-border);border-radius:4px;padding:12px;background:#FAF8FB;display:grid;grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:8px 16px">
          ${this.subjectCatalogHtml()}
        </div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:end;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div><b>${this.tr('Class Subject Configuration','শ্রেণি ও বিভাগ অনুযায়ী সাজানো')}</b><br><small style="color:var(--ec-muted)">${this.tr('Set role (Compulsory / 4th Subject), serial order, and merge code for 1st+2nd papers','বিষয়ের ধরন (Compulsory / 4th Subject), সিরিয়াল ও মার্জ কোড সেট করুন')}</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <div><label>${this.tr('Class','শ্রেণি')}</label><select style="width:auto;min-width:130px" onchange="EduCoreExamSuite.setupClass=this.value">${this.classOpts(this.setupClass)}</select></div>
            <div><label>${this.tr('Group','বিভাগ')}</label><select style="width:auto;min-width:120px" onchange="EduCoreExamSuite.setupGroup=this.value">${this.groupOpts(this.setupGroup, true)}</select></div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadDraftFromMeta();window.EC.renderApp()">${this.tr('Load','তথ্য আনুন')}</button>
          </div>
        </div>

        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>${this.tr('Subject','বিষয়')}</th><th>${this.tr('Type','ধরন')}</th><th>${this.tr('Serial','সিরিয়াল')}</th><th>${this.tr('Merge Code','মার্জ কোড')}</th><th>${this.tr('Remove','বাদ')}</th></tr></thead>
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
                <td><button type="button" class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.removeDraftSubj(${i})">${this.tr('Remove','বাদ')}</button></td>
              </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--ec-muted);padding:24px">${this.tr('Select subjects above or click Load.','উপরে বিষয় সিলেক্ট করুন অথবা "তথ্য আনুন" বাটনে ক্লিক করুন।')}</td></tr>`}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:8px">
          <small style="color:var(--ec-muted)">${this.tr('Total','মোট')}: <b>${this.draftSubjects.length}</b></small>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.draftSubjects=[];window.EC.renderApp()">${this.tr('Clear','খালি করুন')}</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveSubjectSetup()">${this.tr('Save Subject Setup','সেটআপ সংরক্ষণ করুন')}</button>
          </div>
        </div>
      </div>`;
  },

  // 2. SUBJECT SETUP VIEW
  renderSubjectView() {
    const { esc } = window.EC, all = this.meta.structures || [];
    const list = this.viewClassFilter === 'All' ? all : all.filter(s => s.class_name === this.viewClassFilter);
    return `
      ${this.banner(this.tr('Subject Setup View','সেটকৃত বিষয়ের তালিকা'), this.tr(`${list.length} subjects configured`,`মোট ${list.length}টি বিষয় সেট করা আছে`))}
      <div class="ec-card" style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
        <div><label>${this.tr('Filter Class','শ্রেণি')}</label><select style="width:auto" onchange="EduCoreExamSuite.viewClassFilter=this.value;window.EC.renderApp()"><option value="All">${this.tr('All Classes','সকল শ্রেণি')}</option>${this.classOpts(this.viewClassFilter)}</select></div>
        <button class="btn btn-primary btn-sm" onclick="goTab('suite_subj_setup')">+ ${this.tr('Setup Subjects','বিষয় সেটআপ')}</button>
      </div>
      <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Class</th><th>Group</th><th>Subject</th><th>Code</th><th>Type</th><th>Serial</th><th>Merge</th><th>Full/Pass</th><th>Del</th></tr></thead><tbody>
        ${list.map((s, i) => `<tr>
          <td>${i + 1}</td><td><b>${esc(s.class_name)}</b></td><td>${esc(s.group_name||'All')}</td>
          <td><b>${esc(s.subject_name)}</b></td><td>${esc(s.subject_code||'-')}</td>
          <td><span class="badge ${s.subject_role==='fourth'?'badge-warn':'badge-ok'}">${esc(s.subject_role||'compulsory')}</span></td>
          <td>${s.serial_no||1}</td><td>${esc(s.merge_code||'-')}</td>
          <td>${s.total_full_marks} / ${s.total_pass_marks}</td>
          <td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.deleteStruct('${s.id}')">Del</button></td>
        </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;color:var(--ec-muted)">${this.tr('No subjects configured yet.','কোনো বিষয় সেট করা হয়নি।')}</td></tr>`}
      </tbody></table></div></div>`;
  },

  // 3. SHORT CODE SETUP
  renderShortCodes() {
    const { esc } = window.EC, codes = this.meta.shortCodes || [];
    return `
      ${this.banner(this.tr('Exam Short Codes','শর্ট কোড সেটআপ (CQ / MCQ / Practical)'), `${codes.length} codes`)}
      <div class="ec-card">
        <form onsubmit="EduCoreExamSuite.addShortCode(event)" class="ec-grid" style="align-items:end">
          <div><label>Code Key *</label><input name="codeKey" placeholder="WRITTEN / VIVA" required></div>
          <div><label>Display Label *</label><input name="codeLabel" placeholder="Written Exam" required></div>
          <div><label>Default Full</label><input name="defaultFull" type="number" value="50"></div>
          <div><label>Default Pass</label><input name="defaultPass" type="number" value="17"></div>
          <div><button class="btn btn-primary" type="submit">+ Add</button></div>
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
      ${this.banner(this.tr('Set Subject Marks Distribution','বিষয়ের পূর্ণ ও পাস নম্বর বিভাজন'), active ? `Total: ${totF} / Pass: ${totP}` : '')}
      <div class="ec-card">
        <label>${this.tr('Select Subject','বিষয় নির্বাচন করুন')}</label>
        <select onchange="EduCoreExamSuite.pickMarksStruct(this.value);window.EC.renderApp()">
          ${structs.map(s => `<option value="${s.id}" ${s.id===this.marksEditStructId?'selected':''}>${esc(s.class_name)} — ${esc(s.subject_name)} (${s.total_full_marks}/${s.total_pass_marks})</option>`).join('') || `<option value="">${this.tr('Setup subjects first','আগে বিষয় সেট করুন')}</option>`}
        </select>
      </div>
      ${active ? `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <b>${esc(active.class_name)} — ${esc(active.subject_name)}</b>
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
              <td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.marksDraftComps.splice(${i},1);window.EC.renderApp()">×</button></td>
            </tr>`).join('')}
          </tbody></table></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px">
            <span>${this.tr('Total Full','মোট পূর্ণ')}: <b>${totF}</b> • ${this.tr('Pass','পাস')}: <b>${totP}</b></span>
            <button class="btn btn-primary" onclick="EduCoreExamSuite.saveMarksConfig()">${this.tr('Save Marks Config','নম্বর বিভাজন সংরক্ষণ')}</button>
          </div>
        </div>` : ''}`;
  },

  // 5. SET 4TH SUBJECT PER STUDENT
  renderFourthSubject() {
    const { esc } = window.EC, fd = this.fourthData;
    const filteredStds = (fd?.students || []).filter(st =>
      (this.fourthFilterGroup === 'All' || (st.group_name || 'General').toLowerCase() === this.fourthFilterGroup.toLowerCase()) &&
      (this.fourthFilterSec === 'All' || (st.section || 'A').toLowerCase() === this.fourthFilterSec.toLowerCase())
    );
    const counts = {};
    if (fd) {
      for (const st of filteredStds) {
        const sub = fd.assignments[st.id] || this.tr('Unassigned','অনির্ধারিত');
        counts[sub] = (counts[sub] || 0) + 1;
      }
    }

    return `
      ${this.banner(this.tr('Student 4th / Optional Subject Assignment','শিক্ষার্থীভিত্তিক ৪র্থ বিষয় নির্ধারণ'), this.tr('Assign each student their own 4th/optional subject (supports 3–4 choices per class)','একই শ্রেণিতে একাধিক ৪র্থ বিষয় থাকলে প্রত্যেক শিক্ষার্থীর জন্য আলাদাভাবে নির্ধারণ করুন'))}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>${this.tr('Class','শ্রেণি')}</label><select onchange="EduCoreExamSuite.fourthClass=this.value">${this.classOpts(this.fourthClass)}</select></div>
        <div><label>${this.tr('Session','সেশন')}</label><select onchange="EduCoreExamSuite.fourthSession=this.value">${this.sessionOpts(this.fourthSession)}</select></div>
        <div><label>${this.tr('Group','বিভাগ')}</label><select onchange="EduCoreExamSuite.fourthFilterGroup=this.value;window.EC.renderApp()">${this.groupOpts(this.fourthFilterGroup, true)}</select></div>
        <div><label>${this.tr('Section','শাখা')}</label><select onchange="EduCoreExamSuite.fourthFilterSec=this.value;window.EC.renderApp()">${this.sectionOpts(this.fourthFilterSec, true)}</select></div>
        <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadFourthSubjects()">${this.tr('Load Students','শিক্ষার্থী আনুন')}</button>
      </div>
      ${fd ? `
        <div class="ec-card">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding:8px 10px;background:#FAF8FB;border:1px solid var(--ec-border);border-radius:4px;font-size:12px">
            <b>${this.tr('Summary','সারসংক্ষেপ')} (${filteredStds.length}):</b>
            ${Object.entries(counts).map(([k, v]) => `<span class="badge badge-ok" style="background:#FFF;color:var(--ec-plum-ink);border:1px solid var(--ec-border)">${esc(k)}: <b>${v}</b></span>`).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div style="display:flex;gap:8px;align-items:center">
              <select id="bulk4thSel" style="width:auto"><option value="">-- ${this.tr('Bulk Assign Filtered','ফিল্টারকৃত সবাইকে দিন')} --</option>${fd.subjects.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.applyBulk4th()">${this.tr('Apply','প্রয়োগ')}</button>
            </div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveFourthSubjects()">${this.tr('Save 4th Subjects','৪র্থ বিষয় সংরক্ষণ')}</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Sec / Group</th><th>Assigned 4th Subject</th></tr></thead><tbody>
            ${filteredStds.map((st) => `<tr>
              <td><b>${st.roll}</b></td><td>${esc(st.student_uid)}</td><td><b>${esc(st.name)}</b></td><td>${esc(st.section || 'A')} • ${esc(st.group_name)}</td>
              <td><select onchange="EduCoreExamSuite.fourthData.assignments['${st.id}']=this.value">
                <option value="">-- ${this.tr('None','প্রযোজ্য নয়')} --</option>
                ${fd.subjects.map(sb => `<option value="${esc(sb)}" ${fd.assignments[st.id]===sb?'selected':''}>${esc(sb)}</option>`).join('')}
              </select></td>
            </tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">${this.tr('No students found in this filter.','কোনো শিক্ষার্থী পাওয়া যায়নি।')}</td></tr>`}
          </tbody></table></div>
        </div>` : ''}`;
  },

  computeSheetStats() {
    const rows = this.sheet?.rows || [];
    let abs = 0, pass = 0, fail = 0, skipped = 0, sealed = 0;
    for (const r of rows) {
      if (r.isSealed) { sealed++; continue; }
      if (r.isExcluded) { skipped++; continue; }
      if (r.isAbsent) abs++;
      else if (r.grade === 'F') fail++;
      else if (r.grade && r.grade !== '-') pass++;
    }
    return { total: rows.length - skipped, skipped, sealed, abs, pass, fail };
  },

  onMarksClassOrGroupChange(cls, grp) {
    this.f.className = cls;
    this.f.groupName = grp;
    const subjs = this.getClassSubjects(cls, grp);
    this.f.subjectName = subjs[0]?.subject_name || '';
    this.sheet = null;
    window.EC.renderApp();
  },

  renderMarksInput() {
    const { esc } = window.EC, f = this.f, sh = this.sheet;
    const canSeeSealed = !!this.meta.canSeeSealed;
    const locked = sh && (sh.exam.is_published || sh.exam.is_locked);
    const classSubjs = this.getClassSubjects(f.className, f.groupName);
    if (classSubjs.length && !classSubjs.some(s => s.subject_name === f.subjectName)) {
      f.subjectName = classSubjs[0].subject_name;
    }

    const st = sh ? this.computeSheetStats() : null;
    const activeSubjLower = String(sh?.structure?.subject_name || f.subjectName || '').toLowerCase();
    const isFourthStruct = classSubjs.find(s => s.subject_name.toLowerCase() === activeSubjLower)?.subject_role === 'fourth';
    const visibleRows = sh ? sh.rows.map((r, i) => ({ r, i })).filter(({ r }) => !this.onlySubjectExaminees || !r.isExcluded) : [];
    const hasOpenToSave = sh && sh.rows.some(r => !r.isSealed && !r.isExcluded);

    return `
      ${this.banner(this.tr('Marks Input','নম্বর এন্ট্রি (Marks Input)'), this.tr(canSeeSealed ? 'Principal/Admin View: Full access to view & edit marks' : 'Blind Mark Entry: Saved marks are sealed and visible only to Principal until published', canSeeSealed ? 'প্রিন্সিপাল/অ্যাডমিন ভিউ: সব নম্বর দেখা ও সংশোধন করা যাবে' : 'সিল করা সিস্টেম: নম্বর সেভ করার পর আর দেখা বা বদলানো যাবে না (শুধু প্রিন্সিপাল স্যার দেখতে পারবেন)'), sh ? `${st.total} ${this.tr('examinees','পরীক্ষার্থী')}` : '')}

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div><b>${this.tr('Select Examination Sheet','পরীক্ষার শিট নির্বাচন')}</b></div>
          <button class="btn btn-primary" onclick="EduCoreExamSuite.loadMarksSheet()">${this.tr('Load Sheet','শিট আনুন')}</button>
        </div>
        <div class="ec-grid">
          <div><label>${this.tr('Class','শ্রেণি')} *</label><select onchange="EduCoreExamSuite.onMarksClassOrGroupChange(this.value, EduCoreExamSuite.f.groupName)">${this.classOpts(f.className)}</select></div>
          <div><label>${this.tr('Group','বিভাগ')}</label><select onchange="EduCoreExamSuite.onMarksClassOrGroupChange(EduCoreExamSuite.f.className, this.value)">${this.groupOpts(f.groupName, true)}</select></div>
          <div><label>${this.tr('Section','শাখা')}</label><select onchange="EduCoreExamSuite.f.section=this.value">${this.sectionOpts(f.section, true)}</select></div>
          <div><label>${this.tr('Shift','শিফট')}</label><select onchange="EduCoreExamSuite.f.shift=this.value">${this.shiftOpts(f.shift, true)}</select></div>
          <div>
            <label>${this.tr('Subject','বিষয়')} *</label>
            ${classSubjs.length
              ? `<select onchange="EduCoreExamSuite.f.subjectName=this.value">${classSubjs.map(s => `<option value="${esc(s.subject_name)}" ${f.subjectName===s.subject_name?'selected':''}>${esc(s.subject_name)}${s.subject_role==='fourth'?' [4th]':s.subject_role==='selective'?' [Selective]':''}</option>`).join('')}</select>`
              : `<div style="padding:7px 10px;border:1px solid #FECDD3;background:#FFF1F2;color:var(--ec-danger);font-size:12px">${this.tr('No subjects set for this class.','এই শ্রেণির বিষয় সেট করা নেই।')} <a href="#" onclick="goTab('suite_subj_setup');return false" style="text-decoration:underline;font-weight:700">${this.tr('Setup now →','সেট করুন →')}</a></div>`}
          </div>
          <div><label>${this.tr('Exam','পরীক্ষা')} *</label><select onchange="EduCoreExamSuite.f.examName=this.value">${['Annual Examination','Half Yearly Examination','Pre-Test Examination','Test Examination','Model Test','Class Test'].map(x => `<option ${f.examName===x?'selected':''}>${x}</option>`).join('')}</select></div>
          <div><label>${this.tr('Session','শিক্ষাবর্ষ / সেশন')} *</label><select onchange="EduCoreExamSuite.f.year=this.value">${this.sessionOpts(f.year)}</select></div>
        </div>
      </div>

      ${sh ? `
        ${locked ? `<div class="ec-card" style="background:#FFFBEB;border-color:#FDE68A;color:#92400E;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><span>${this.tr('Exam is published & locked.','পরীক্ষাটি প্রকাশিত ও লক করা আছে।')}</span>${canSeeSealed ? `<button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',0)">${this.tr('Set Editable','Editable করুন')}</button>` : ''}</div>`
        : `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <label class="chk" style="margin:0"><input type="checkbox" ${this.onlySubjectExaminees?'checked':''} onchange="EduCoreExamSuite.onlySubjectExaminees=this.checked;window.EC.renderApp()"><span>${this.tr('Show only enrolled examinees (hide other 4th subjects)','শুধু এই বিষয়ের পরীক্ষার্থী দেখান (যাদের অন্য ৪র্থ বিষয় তাদের লুকিয়ে)')}</span></label>
            ${canSeeSealed ? `<button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',1)">${this.tr('Publish & Lock Exam','প্রকাশ ও লক করুন')}</button>` : ''}
          </div>`}

        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div>
              <b>${esc(sh.structure.subject_name)}</b> ${isFourthStruct ? '<span class="badge badge-warn">4th / Optional</span>' : ''}
              <div id="esStats" style="font-size:12px;color:var(--ec-muted);margin-top:3px">
                ${canSeeSealed
                  ? `${this.tr('Examinees','পরীক্ষার্থী')}: <b>${st.total}</b> • ${this.tr('Pass','পাস')}: <b style="color:var(--ec-success)">${st.pass}</b> • ${this.tr('Fail','ফেল')}: <b style="color:var(--ec-danger)">${st.fail}</b> • ${this.tr('Absent','অনুপস্থিত')}: <b style="color:var(--ec-warn)">${st.abs}</b>`
                  : `${this.tr('Examinees','পরীক্ষার্থী')}: <b>${st.total}</b> • ${this.tr('Sealed','সিলকৃত')}: <b>${st.sealed}</b> • ${this.tr('Pending Entry','বাকি')}: <b>${st.total - st.sealed}</b>`}
                ${st.skipped ? ` • Skip: <b>${st.skipped}</b>` : ''}
              </div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(true)">${this.tr('Blank Sheet','খালি শিট')}</button>
              ${canSeeSealed ? `<button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(false)">${this.tr('Print','প্রিন্ট')}</button>` : ''}
              ${(!locked && hasOpenToSave) ? `<button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveMarks()">${this.tr('Save Marks','নম্বর সংরক্ষণ করুন')}</button>` : ''}
            </div>
          </div>
          <div id="esErr" style="display:none;background:#FFF1F2;border:1px solid #FECDD3;color:var(--ec-danger);padding:8px 12px;border-radius:4px;margin-bottom:10px;font-weight:600"></div>
          <div class="ec-table-wrap"><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>4th Subject</th>${sh.components.map(c => `<th>${esc(c.component_label)} (${c.full_marks}/${c.pass_marks})</th>`).join('')}<th>Total (${sh.paper.full_marks})</th><th>Grade</th><th>GPA</th><th>Absent</th><th>Skip (N/A)</th></tr></thead><tbody>
            ${visibleRows.map(({ r, i }) => {
              const assigned4 = this.fourthMapForSheet[r.studentId] || '';
              const isOther4 = assigned4 && assigned4.toLowerCase() !== activeSubjLower && isFourthStruct;
              const rowDisabled = locked || r.isSealed || r.isAbsent || r.isExcluded;
              return `<tr id="es-row-${i}" style="${r.isExcluded ? 'opacity:0.48;background:#F8FAFC;' : r.isSealed ? 'background:#FAF8FB;' : ''}">
                <td><b>${r.roll}</b></td>
                <td>${esc(r.studentUid)}</td>
                <td><b>${esc(r.studentName)}</b></td>
                <td>${assigned4 ? `<span class="badge ${isOther4?'badge-warn':'badge-ok'}" style="font-size:10.5px">${isOther4 ? 'Other: ' : '4th: '}${esc(assigned4)}</span>` : '<small style="color:var(--ec-muted)">-</small>'}</td>
                ${sh.components.map(c => {
                  if (r.isSealed) return `<td><input class="sheet-input" value="***" disabled title="Sealed"></td>`;
                  const v = Number(r.marks?.[c.component_key] || 0);
                  return `<td><input class="sheet-input" data-es-i="${i}" data-es-k="${esc(c.component_key)}" type="number" min="0" max="${c.full_marks}" value="${(r.isAbsent || r.isExcluded) ? 0 : v}" ${rowDisabled ? 'disabled' : ''} oninput="EduCoreExamSuite.onCell(${i},'${esc(c.component_key)}',this.value,${c.full_marks},this)" onkeydown="EduCoreExamSuite.onCellKey(event,${i},'${esc(c.component_key)}')"></td>`;
                }).join('')}
                <td id="es-tot-${i}"><b>${r.isSealed ? 'SEALED' : ((r.isAbsent || r.isExcluded) ? '-' : r.total)}</b></td>
                <td id="es-grd-${i}">${r.isSealed ? '<span class="badge badge-warn">SEALED</span>' : (r.isExcluded ? '<span class="badge badge-warn">Skip</span>' : `<span class="badge ${r.isAbsent?'badge-warn':r.grade==='F'?'badge-err':'badge-ok'}">${r.isAbsent ? 'A' : esc(r.grade)}</span>`)}</td>
                <td id="es-gpa-${i}">${r.isSealed ? '***' : (r.isExcluded ? '-' : (r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1)))}</td>
                <td><input type="checkbox" style="width:auto" ${r.isAbsent ? 'checked' : ''} ${(locked || r.isSealed || r.isExcluded) ? 'disabled' : ''} onchange="EduCoreExamSuite.onAbs(${i},this.checked)"></td>
                <td><input type="checkbox" style="width:auto" ${r.isExcluded ? 'checked' : ''} ${(locked || r.isSealed) ? 'disabled' : ''} onchange="EduCoreExamSuite.onExclude(${i},this.checked)"></td>
              </tr>`;
            }).join('') || `<tr><td colspan="12" style="text-align:center;color:var(--ec-muted);padding:18px">${this.tr('No active students found for this class/session.','এই শ্রেণি ও সেশনে কোনো শিক্ষার্থী পাওয়া যায়নি।')}</td></tr>`}
          </tbody></table></div>
        </div>` : ''}`;
  },

  renderPermissions() {
    const { esc } = window.EC, allPerms = this.meta.permissions || [];
    const onCnt = allPerms.filter(p => p.is_allowed === 1).length, offCnt = allPerms.length - onCnt;
    const perms = this.permFilterOnly ? allPerms.filter(p => p.class_name === this.f.className) : allPerms;
    return `
      ${this.banner(this.tr('Exam Report Permissions','রিপোর্ট প্রকাশনা পারমিশন'), `${allPerms.length} configured`)}
      <div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Allowed (On)</div><div class="ec-kpi-val" style="color:var(--ec-success)">${onCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Blocked (Off)</div><div class="ec-kpi-val" style="color:var(--ec-warn)">${offCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${allPerms.length}</div></div></div>
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <b>${this.tr('Set Report Permission','পারমিশন সেট করুন')}</b>
          <div style="display:flex;gap:6px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.permFilterOnly=!EduCoreExamSuite.permFilterOnly;window.EC.renderApp()">${this.permFilterOnly?'Show All':'Current Class'}</button><button class="btn btn-primary btn-sm" onclick="document.getElementById('permForm').requestSubmit()">Save</button></div>
        </div>
        <form id="permForm" onsubmit="EduCoreExamSuite.savePerm(event)" class="ec-grid">
          <div><label>Class *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(this.f.className)}</select></div>
          <div><label>Exam *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
          <div><label>Session *</label><select name="year">${this.sessionOpts(this.f.year)}</select></div>
          <div><label>Status *</label><select name="isAllowed"><option value="1">On</option><option value="0">Off</option></select></div>
        </form>
      </div>
      <div class="ec-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>Permission List</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.reloadMeta()">Refresh</button></div>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>Class</th><th>Exam</th><th>Session</th><th>Status</th><th>Updated</th></tr></thead><tbody>
          ${perms.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.class_name)}</b></td><td>${esc(p.exam_name)}</td><td>${esc(p.session_year)}</td><td><span class="badge ${p.is_allowed ? 'badge-ok' : 'badge-warn'}">${p.is_allowed ? 'On' : 'Off'}</span></td><td>${esc(p.updated_at)}</td></tr>`).join('') || '<tr><td colspan="6">No records.</td></tr>'}
        </tbody></table></div>
      </div>`;
  },

  renderDeleteSubject() {
    const classSubjs = this.getClassSubjects(this.f.className, 'All');
    return `${this.banner(this.tr('Delete Subject Marks','বিষয়ভিত্তিক নম্বর মুছুন'), this.tr('Principal/Admin only — removes marks for a specific subject','শুধু প্রিন্সিপাল/অ্যাডমিনের জন্য'), '', 'var(--ec-danger)')}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.deleteSubjectMarks(event)" class="ec-grid">
        <div><label>Class *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value;window.EC.renderApp()">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>Session *</label><select name="year">${this.sessionOpts(this.f.year)}</select></div>
        <div><label>Subject *</label>${classSubjs.length ? `<select name="subjectName">${classSubjs.map(s => `<option value="${window.EC.esc(s.subject_name)}">${window.EC.esc(s.subject_name)}</option>`).join('')}</select>` : `<input name="subjectName" required>`}</div>
        <div style="display:flex;align-items:end"><button class="btn btn-danger" type="submit">${this.tr('Delete Marks','নম্বর মুছুন')}</button></div>
      </form></div>`;
  },

  renderExamSms(isGrand) {
    return `${this.banner(isGrand ? 'Grand Exam SMS' : 'Exam SMS', `SMS Balance: ${this.meta.tenant?.sms_balance || 0}`)}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.sendSms(event)"><div class="ec-grid">
        <div><label>Class</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>Exam</label><input name="examName" value="${isGrand ? 'Grand Final' : 'Annual Examination'}" required></div>
        <div><label>Audience</label><select name="audience"><option>All Students</option><option>Passed Only</option><option>Failed Only</option><option>Absent Only</option></select></div>
      </div><label>SMS Message</label><textarea name="customText" rows="3" required>Dear Guardian, Examination result has been published.</textarea><button class="btn btn-primary" style="margin-top:8px" type="submit">Send SMS</button></form></div>`;
  },

  renderGrand(tab) {
    const { esc } = window.EC, cfgs = this.meta.grandConfigs || [], gd = this.grandData;
    if (tab === 'suite_grand_setup') {
      return `${this.banner('Grand Final Setup', 'Combine multiple exams with weightage (%)')}
        <div class="ec-card"><div class="ec-grid"><div><label>Class</label><select id="gfCls">${this.classOpts(this.f.className)}</select></div><div><label>Session</label><select id="gfYear">${this.sessionOpts(this.f.year)}</select></div><div><label>Title</label><input id="gfTitle" value="Grand Final ${esc(this.f.year)}"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0"><b>Included Exams &amp; Weight (%)</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.grandWeights.push({examId:'',examName:'',weight:20});window.EC.renderApp()">+ Add Exam</button></div>
          ${this.grandWeights.map((w, i) => `<div class="ec-grid" style="margin-top:6px"><div><label>Exam</label><select onchange="EduCoreExamSuite.grandWeights[${i}].examId=this.value;EduCoreExamSuite.grandWeights[${i}].examName=this.options[this.selectedIndex].text"><option value="">-- Select --</option>${this.meta.exams.map(e => `<option value="${e.id}" ${w.examId===e.id?'selected':''}>${esc(e.exam_name)} (${esc(e.class_name)} - ${esc(e.session_year)})</option>`).join('')}</select></div><div><label>Weight (%)</label><input type="number" value="${w.weight}" onchange="EduCoreExamSuite.grandWeights[${i}].weight=Number(this.value)"></div></div>`).join('')}
          <button class="btn btn-primary" style="margin-top:8px" onclick="EduCoreExamSuite.saveGrandSetup()">Save Grand Setup</button></div>`;
    }
    if (tab === 'suite_grand_process') {
      return `${this.banner('Grand Final Process', 'Calculate combined GPA & merit positions')}
        <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>Title</th><th>Class</th><th>Session</th><th>Action</th></tr></thead><tbody>
          ${cfgs.map(c => `<tr><td><b>${esc(c.grand_name)}</b></td><td>${esc(c.class_name)}</td><td>${esc(c.session_year)}</td><td><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.processGrand('${c.id}')">Process Now</button></td></tr>`).join('') || '<tr><td colspan="4">Create Grand Setup first.</td></tr>'}
        </tbody></table></div></div>`;
    }
    return `${this.banner('Grand Final Reports', 'Merit, Fail, Pass % & Tabulation')}
      <div class="ec-card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="gfPick" style="width:auto">${cfgs.map(c => `<option value="${c.id}">${esc(c.grand_name)} (${esc(c.class_name)} - ${esc(c.session_year)})</option>`).join('') || '<option value="">No setup</option>'}</select><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadGrandResults()">Load Report</button>${gd ? `<button class="btn btn-outline btn-sm" onclick="window.print()">Print</button>` : ''}</div>
      ${gd ? this.renderGrandView(tab, gd) : ''}`;
  },

  renderGrandView(tab, gd) {
    const { esc } = window.EC;
    if (tab === 'suite_grand_pct') return `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Total</div><div class="ec-kpi-val">${gd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass</div><div class="ec-kpi-val" style="color:var(--ec-success)">${gd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Fail</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${gd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${gd.summary.passPct}%</div></div></div>`;
    let rows = gd.rows; if (tab === 'suite_grand_merit') rows = rows.filter(r => r.status === 'Pass'); if (tab === 'suite_grand_fail') rows = rows.filter(r => r.status === 'Fail');
    const subjIds = Object.keys(gd.rows[0]?.subjects || {});
    if (tab === 'suite_grand_progress') {
      return `<div class="ec-card" id="printZone">${rows.map(r => `<div style="border:1px solid var(--ec-border);padding:12px;margin-bottom:12px;page-break-inside:avoid"><b>Roll ${r.roll} | ${esc(r.student_name)}</b> — GPA: <b>${Number(r.final_gpa).toFixed(2)}</b> (${esc(r.letter_grade)}) | Merit: ${r.merit_position || '-'}<table style="margin-top:6px"><thead><tr><th>Subject</th><th>Exams</th><th>Weighted</th><th>Grade</th></tr></thead><tbody>${subjIds.map(id => { const s = r.subjects[id]; return `<tr><td>${esc(s.name)}</td><td><small>${Object.entries(s.examBreakdown || {}).map(([k, v]) => `${esc(k)}: ${v}`).join(' | ')}</small></td><td><b>${s.total}</b></td><td>${esc(s.grade)}</td></tr>`; }).join('')}</tbody></table></div>`).join('')}</div>`;
    }
    return `<div class="ec-card" id="printZone"><div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab === 'suite_grand_tab' ? subjIds.map(id => `<th>${esc(gd.rows[0].subjects[id].name)}</th>`).join('') : ''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.merit_position || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.student_name)}</b></td>${tab === 'suite_grand_tab' ? subjIds.map(id => `<td>${r.subjects[id]?.total ?? '-'} (${esc(r.subjects[id]?.grade || '-')})</td>`).join('') : ''}<td><b>${r.total_marks}</b></td><td><b>${Number(r.final_gpa).toFixed(2)}</b></td><td>${esc(r.letter_grade)}</td><td><span class="badge ${r.status === 'Pass' ? 'badge-ok' : 'badge-err'}">${esc(r.status)}</span></td></tr>`).join('')}
    </tbody></table></div></div>`;
  },

  renderReports(tab) {
    const { esc } = window.EC, f = this.f, rd = this.repData;
    const isSingle = tab === 'suite_rep_single';
    const titles = { suite_rep_single: this.tr('Single Mark Sheet (Academic Transcript)','একক মার্কশিট (একাডেমিক ট্রান্সক্রিপ্ট)'), suite_rep_tab1:'Tabulation [Format-1]', suite_rep_tab2:'Tabulation [Format-2] (Component Split)', suite_rep_tab3:'Tabulation [Format-3] (Detailed GPA)', suite_rep_tab4:'Tabulation [Format-4] (A4 Landscape)', suite_rep_merit:'Merit List', suite_rep_pf:'List of Pass-Fail', suite_rep_unassigned:'Unassigned Subjects', suite_rep_pct:'Pass/Fail Percentage', suite_rep_subj:'Subject Wise Pass/Fail', suite_rep_grade:'Grade Distribution' };

    return `${this.banner(titles[tab] || 'Exam Report', rd ? `${rd.rows.length} ${this.tr('student(s) shown','জন প্রদর্শিত')}` : this.tr('Select filters & generate report','শ্রেণি, পরীক্ষা ও সেশন বেছে নিন'))}
      <div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
        <div><label>${this.tr('Class','শ্রেণি')}</label><select onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(f.className)}</select></div>
        <div><label>${this.tr('Exam','পরীক্ষা')}</label><select onchange="EduCoreExamSuite.f.examName=this.value"><option ${f.examName==='Annual Examination'?'selected':''}>Annual Examination</option><option ${f.examName==='Half Yearly Examination'?'selected':''}>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>${this.tr('Session','সেশন')}</label><select onchange="EduCoreExamSuite.f.year=this.value">${this.sessionOpts(f.year)}</select></div>
        <div><label>${this.tr('Section','শাখা')}</label><select onchange="EduCoreExamSuite.f.section=this.value">${this.sectionOpts(f.section, true)}</select></div>
        ${isSingle ? `
          <div><label>${this.tr('Roll No (Optional)','রোল নম্বর')}</label><input style="width:95px" type="number" placeholder="e.g. 1" value="${esc(f.roll)}" oninput="EduCoreExamSuite.f.roll=this.value"></div>
          <div><label>${this.tr('Student ID (Optional)','স্টুডেন্ট ID')}</label><input style="width:120px" placeholder="e.g. 2027001" value="${esc(f.studentUid)}" oninput="EduCoreExamSuite.f.studentUid=this.value"></div>
        ` : ''}
        <button class="btn btn-primary" onclick="EduCoreExamSuite.loadReport()">${this.tr('Generate','রিপোর্ট আনুন')}</button>
        ${rd ? `<button class="btn btn-outline" onclick="window.print()">${this.tr('Print / PDF','প্রিন্ট / PDF')}</button>` : ''}
      </div>
      ${rd ? `<div class="ec-card" id="printZone">${this.renderReportBody(tab, rd)}</div>` : ''}`;
  },

  renderReportBody(tab, rd) {
    const { esc, S } = window.EC, t = rd.tenant;
    const logo = S.data?.branding?.logoData || (t.subdomain ? '/api/branding/logo/' + encodeURIComponent(t.subdomain) : '/logo.svg');
    const sigObj = (S.data?.branding?.signatures || []).find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || (S.data?.branding?.signatures || [])[0];
    const ecSigObj = (S.data?.branding?.signatures || []).find(x => x.role_key === 'exam_controller');
    const hdr = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #1E293B;padding-bottom:10px;margin-bottom:14px;gap:12px">
      <img src="${esc(logo)}" onerror="this.src='/logo.svg'" style="width:52px;height:52px;object-fit:contain">
      <div style="text-align:center;flex:1"><h2 style="margin:0;color:#0F172A;font-size:21px">${esc(t.name)}</h2><small style="color:#475569">${esc(t.address || '')} ${t.eiin ? '• EIIN: ' + esc(t.eiin) : ''}</small><div style="margin-top:4px;font-weight:700;font-size:12.5px;color:#68246D">${esc(rd.exam.exam_name)} — Class ${esc(rd.exam.class_name)} (${esc(rd.exam.session_year)})</div></div>
      <div style="width:52px"></div>
    </div>`;

    if (tab === 'suite_rep_unassigned') return hdr + `<table><thead><tr><th>Roll</th><th>Student</th><th>Missing Subject</th></tr></thead><tbody>${rd.unassigned.map(u => `<tr><td>${u.roll}</td><td>${esc(u.studentName)}</td><td>${esc(u.subject)}</td></tr>`).join('') || '<tr><td colspan="3">All subjects assigned!</td></tr>'}</tbody></table>`;
    if (tab === 'suite_rep_pct') return hdr + `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">Appeared</div><div class="ec-kpi-val">${rd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">Passed</div><div class="ec-kpi-val" style="color:var(--ec-success)">${rd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Failed</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${rd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">Pass %</div><div class="ec-kpi-val">${rd.summary.passPct}%</div></div></div>`;
    if (tab === 'suite_rep_subj') return hdr + `<table><thead><tr><th>Subject</th><th>Appeared</th><th>Passed</th><th>Failed</th><th>Absent</th><th>Highest</th><th>Lowest</th><th>Average</th><th>Pass %</th></tr></thead><tbody>${rd.subjectStats.map(s => `<tr><td><b>${esc(s.subject)}</b></td><td>${s.total}</td><td>${s.pass}</td><td>${s.fail}</td><td>${s.absent}</td><td>${s.highest}</td><td>${s.lowest}</td><td>${s.avg}</td><td><b>${s.passPct}%</b></td></tr>`).join('')}</tbody></table>`;
    if (tab === 'suite_rep_grade') return hdr + `<table><thead><tr><th>Letter Grade</th><th>A+</th><th>A</th><th>A-</th><th>B</th><th>C</th><th>D</th><th>F</th><th>Absent</th></tr></thead><tbody><tr><td><b>Student Count</b></td><td>${rd.gradeCounts['A+']}</td><td>${rd.gradeCounts.A}</td><td>${rd.gradeCounts['A-']}</td><td>${rd.gradeCounts.B}</td><td>${rd.gradeCounts.C}</td><td>${rd.gradeCounts.D}</td><td>${rd.gradeCounts.F}</td><td>${rd.gradeCounts.A_ABS}</td></tr></tbody></table>`;

    // BOARD-STANDARD SINGLE MARK SHEET
    if (tab === 'suite_rep_single') {
      return (rd.rows.map(r => {
        const pass = r.status === 'Pass';
        const takenSubjs = rd.subjects.filter(s => r.subjects[s.id]?.entered);
        return `<div style="border:3px double #1E293B;padding:22px;margin-bottom:22px;page-break-inside:avoid;background:#FFF">
          ${hdr}
          <div style="text-align:center;margin-bottom:12px"><span style="background:#1E293B;color:#FFF;padding:4px 18px;font-size:12.5px;font-weight:700;letter-spacing:.08em">ACADEMIC TRANSCRIPT / MARK SHEET</span></div>
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:14px"><tbody>
            <tr><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC;width:18%"><b>Student ID</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px;width:32%"><b>${esc(r.studentUid)}</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC;width:18%"><b>Class &amp; Sec</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px">${esc(rd.exam.class_name)} (${esc(r.section || 'A')})</td></tr>
            <tr><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Student Name</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${esc(r.name)}</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Class Roll</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${r.roll}</b></td></tr>
            <tr><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Father's Name</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px">${esc(r.fatherName || '-')}</td><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Group</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px">${esc(r.groupName || 'General')}</td></tr>
            <tr><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Mother's Name</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px">${esc(r.motherName || '-')}</td><td style="border:1px solid #CBD5E1;padding:6px 9px;background:#F8FAFC"><b>Merit Position</b></td><td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${r.meritPosition || '-'}</b></td></tr>
          </tbody></table>

          <table style="width:100%;border-collapse:collapse;font-size:12.5px">
            <thead><tr style="background:#1E293B;color:#FFF"><th style="padding:7px 9px;color:#FFF;background:#1E293B">Code</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">Subject Name</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">Breakdown</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">Marks</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">Full</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">Grade</th><th style="padding:7px 9px;color:#FFF;background:#1E293B">GPA</th></tr></thead>
            <tbody>
              ${takenSubjs.map(s => {
                const x = r.subjects[s.id];
                const compStr = Object.values(x.comps || {}).map(c => `${c.label}:${c.marks}`).join(', ');
                return `<tr>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px">${esc(s.subject_code || '-')}</td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${esc(s.subject_name)}</b>${x.isOptional ? ' <span class="badge badge-warn" style="font-size:10px">4th</span>' : ''}</td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px;font-size:11.5px;color:#475569">${esc(compStr || '-')}</td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${x.status === 'Absent' ? 'A' : x.total}</b></td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px">${x.full || s.total_full_marks}</td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px"><b>${esc(x.grade)}</b></td>
                  <td style="border:1px solid #CBD5E1;padding:6px 9px">${Number(x.gpa || 0).toFixed(2)}</td>
                </tr>`;
              }).join('')}
            </tbody>
            <tfoot>
              <tr style="background:#F8FAFC;font-weight:700">
                <td colspan="3" style="border:1px solid #CBD5E1;padding:7px 9px">Total Marks &amp; Final Result (${r.fourthBonus > 0 ? `+${r.fourthBonus} 4th Subj Bonus` : 'No 4th Bonus'})</td>
                <td style="border:1px solid #CBD5E1;padding:7px 9px">${r.totalMarks}</td>
                <td style="border:1px solid #CBD5E1;padding:7px 9px">-</td>
                <td style="border:1px solid #CBD5E1;padding:7px 9px"><span class="badge ${pass ? 'badge-ok' : 'badge-err'}">${esc(r.letterGrade)}</span></td>
                <td style="border:1px solid #CBD5E1;padding:7px 9px;color:${pass ? '#047857' : '#B91C1C'}">GPA ${r.finalGpa.toFixed(2)} (${esc(r.status)})</td>
              </tr>
            </tfoot>
          </table>

          <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;font-size:11.5px">
            <div style="color:#64748B">Scale: 80–100 A+ (5.0) | 70–79 A (4.0) | 60–69 A- (3.5) | 50–59 B (3.0) | 40–49 C (2.0) | 33–39 D (1.0)</div>
            <div style="display:flex;gap:28px;align-items:flex-end;text-align:center">
              <div>${ecSigObj?.sig_data ? `<img src="${esc(ecSigObj.sig_data)}" style="max-height:30px;display:block;margin:0 auto 2px">` : '<div style="height:26px"></div>'}<div style="border-top:1px solid #334155;padding:2px 10px 0">Exam Controller</div></div>
              <div>${sigObj?.sig_data ? `<img src="${esc(sigObj.sig_data)}" style="max-height:32px;display:block;margin:0 auto 2px">` : '<div style="height:26px"></div>'}<div style="border-top:1px solid #334155;padding:2px 12px 0;font-weight:700">${esc(t.principal_name || 'Principal / Headmaster')}</div></div>
            </div>
          </div>
        </div>`;
      }).join('') || `<div class="ec-card">${this.tr('No matching student found.','কোনো শিক্ষার্থী পাওয়া যায়নি।')}</div>`);
    }

    // ULTRA-MODERN TABULATION SHEET (Formats 1–4 + Merit / Pass-Fail)
    let rows = rd.rows; if (tab === 'suite_rep_merit') rows = rows.filter(r => r.status === 'Pass');
    const isSplit = tab === 'suite_rep_tab2', isGpa = tab === 'suite_rep_tab3', isLand = tab === 'suite_rep_tab4';
    const sm = rd.summary;
    const analyticsStrip = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:12px">
        <div style="padding:8px 10px;border:1px solid #E2E8F0;background:#F8FAFC"><b>Appeared:</b> ${sm.total}</div>
        <div style="padding:8px 10px;border:1px solid #A7F3D0;background:#ECFDF5;color:#065F46"><b>Pass:</b> ${sm.passCount} (${sm.passPct}%)</div>
        <div style="padding:8px 10px;border:1px solid #FECDD3;background:#FFF1F2;color:#9F1239"><b>Fail:</b> ${sm.failCount}</div>
        <div style="padding:8px 10px;border:1px solid #E2E8F0;background:#F8FAFC"><b>Highest:</b> ${sm.highestTotal}</div>
        <div style="padding:8px 10px;border:1px solid #E2E8F0;background:#F8FAFC"><b>Average:</b> ${sm.avgTotal}</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;font-size:11.5px">
        ${['A+','A','A-','B','C','D','F'].map(g => `<span class="badge ${g==='F'?'badge-err':'badge-ok'}" style="background:#FFF;border:1px solid #CBD5E1;color:#1E293B">${g}: <b>${rd.gradeCounts[g] || 0}</b></span>`).join('')}
      </div>`;

    return (isLand ? `<style>@page{size:A4 landscape;margin:8mm}</style>` : '') + hdr + analyticsStrip + `<div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>ID &amp; Name</th>${tab !== 'suite_rep_merit' && tab !== 'suite_rep_pf' ? rd.subjects.map(s => `<th style="font-size:10px">${esc(s.subject_name)}${s.subject_role==='fourth'?' (4th)':''}</th>`).join('') : ''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => {
        const posBadge = r.meritPosition === 1 ? 'background:#FEF3C7;color:#92400E' : (r.meritPosition === 2 || r.meritPosition === 3 ? 'background:#EFF6FF;color:#1E40AF' : '');
        return `<tr>
          <td><span class="badge" style="${posBadge}">${r.meritPosition || '-'}</span></td>
          <td><b>${r.roll}</b></td>
          <td><small style="color:var(--ec-muted)">${esc(r.studentUid)}</small><br><b>${esc(r.name)}</b></td>
          ${tab !== 'suite_rep_merit' && tab !== 'suite_rep_pf' ? rd.subjects.map(s => {
            const x = r.subjects[s.id];
            if (!x || !x.entered) return '<td style="color:#94A3B8">-</td>';
            if (x.status === 'Absent') return '<td style="color:var(--ec-warn);font-weight:700">A</td>';
            const sp = isSplit ? `<br><small>${Object.values(x.comps || {}).map(c => `${c.label}:${c.marks}`).join(' ')}</small>` : isGpa ? `<br><small>GPA:${Number(x.gpa).toFixed(1)}</small>` : '';
            const optMark = x.isOptional ? ' <small>(4th)</small>' : '';
            return `<td style="${x.status === 'Fail' ? 'color:var(--ec-danger);background:#FFF1F2' : ''}"><b>${x.total}</b> (${esc(x.grade)})${optMark}${sp}</td>`;
          }).join('') : ''}
          <td><b>${r.totalMarks}</b></td>
          <td><b>${r.finalGpa.toFixed(2)}</b></td>
          <td><span class="badge ${r.status === 'Pass' ? 'badge-ok' : 'badge-err'}">${esc(r.letterGrade)}</span></td>
          <td>${esc(r.status)}</td>
        </tr>`;
      }).join('')}
    </tbody></table></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;font-size:12px">
      <div style="border-top:1px solid #334155;padding:3px 14px 0">Tabulator / Office</div>
      <div style="border-top:1px solid #334155;padding:3px 14px 0">Exam Controller</div>
      <div style="text-align:center">${sigObj?.sig_data ? `<img src="${esc(sigObj.sig_data)}" style="max-height:32px;display:block;margin:0 auto 2px">` : ''}<div style="border-top:1px solid #334155;padding:3px 14px 0;font-weight:700">${esc(t.principal_name || 'Principal / Headmaster')}</div></div>
    </div>`;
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
    this.toast(this.tr('Class 6–8 preset added!','৬ষ্ঠ–৮ম শ্রেণির বিষয় যোগ হয়েছে'));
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
      this.toast(this.tr('Subject added!','বিষয় যুক্ত হয়েছে'));
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async saveSubjectSetup() {
    try {
      const r = await window.EC.api('/api/exam-suite/subject-setup/save', {
        method: 'POST',
        body: JSON.stringify({ className: this.setupClass, groupName: this.setupGroup, items: this.draftSubjects })
      });
      this.toast(`${this.setupClass}: ${r.count} ${this.tr('subjects saved!','টি বিষয় সংরক্ষিত')}`);
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async deleteStruct(id) {
    if (!confirm(this.tr('Remove this subject?','বিষয়টি মুছে ফেলবেন?'))) return;
    try {
      await window.EC.api('/api/exam-suite/subject-setup/' + id, { method: 'DELETE' });
      this.toast(this.tr('Removed','মুছে ফেলা হয়েছে'));
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async addShortCode(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/exam-suite/short-codes', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('Short code added');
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
      this.toast(`Saved! Full ${r.totalFull} / Pass ${r.totalPass}`);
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
    for (const st of this.fourthData.students) {
      const okG = this.fourthFilterGroup === 'All' || (st.group_name || 'General').toLowerCase() === this.fourthFilterGroup.toLowerCase();
      const okS = this.fourthFilterSec === 'All' || (st.section || 'A').toLowerCase() === this.fourthFilterSec.toLowerCase();
      if (okG && okS) this.fourthData.assignments[st.id] = val;
    }
    window.EC.renderApp();
  },
  async saveFourthSubjects() {
    try {
      const rows = (this.fourthData?.students || []).map(st => ({ studentId: st.id, subjectName: this.fourthData.assignments[st.id] || '' }));
      await window.EC.api('/api/exam-suite/fourth-subjects/save', { method: 'POST', body: JSON.stringify({ className: this.fourthClass, session: this.fourthSession, rows }) });
      this.toast(this.tr('4th subjects saved!','৪র্থ বিষয় সংরক্ষিত হয়েছে'));
    } catch (err) { this.toast(err.message, true); }
  },

  async reloadMeta() { try { this.meta = null; await this.ensureMeta(); this.toast('Refreshed'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async loadMarksSheet() {
    if (!this.f.subjectName) return this.toast(this.tr('Please setup & select a subject first','আগে বিষয় সিলেক্ট করুন'), true);
    try {
      const shRes = await window.EC.api('/api/exam-suite/marks-sheet', { method: 'POST', body: JSON.stringify(this.f) });
      this.fourthMapForSheet = shRes?.fourthMap || {};
      const activeSubjLower = String(shRes?.structure?.subject_name || this.f.subjectName || '').toLowerCase();
      const isFourthStruct = (this.meta?.structures || []).find(
        s => s.class_name === this.f.className && s.subject_name.toLowerCase() === activeSubjLower
      )?.subject_role === 'fourth';

      for (const r of shRes.rows || []) {
        if (r.isSealed) { r.isExcluded = false; continue; }
        const assigned = this.fourthMapForSheet[r.studentId] || '';
        const hasAnyMark = Object.values(r.marks || {}).some(v => Number(v) > 0) || r.status !== '-';
        r.isExcluded = !!(isFourthStruct && assigned && assigned.toLowerCase() !== activeSubjLower && !hasAnyMark);
      }
      this.sheet = shRes;
      this.toast(`${this.sheet.rows.length} ${this.tr('students loaded','জন শিক্ষার্থী লোড হয়েছে')}`);
      window.EC.renderApp();
    } catch (e) { this.toast(e.message, true); }
  },

  onCellKey(e, i, key) {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const step = e.key === 'ArrowUp' ? -1 : 1;
    let targetIdx = i + step;
    while (targetIdx >= 0 && targetIdx < this.sheet.rows.length) {
      const nxt = document.querySelector(`[data-es-i="${targetIdx}"][data-es-k="${key}"]:not(:disabled)`);
      if (nxt) { nxt.focus(); nxt.select?.(); break; }
      targetIdx += step;
    }
  },

  updateSheetStatsDom() {
    const stBox = document.getElementById('esStats');
    if (!stBox) return;
    const st = this.computeSheetStats(), canSee = !!this.meta.canSeeSealed;
    stBox.innerHTML = canSee
      ? `${this.tr('Examinees','পরীক্ষার্থী')}: <b>${st.total}</b> • ${this.tr('Pass','পাস')}: <b style="color:var(--ec-success)">${st.pass}</b> • ${this.tr('Fail','ফেল')}: <b style="color:var(--ec-danger)">${st.fail}</b> • ${this.tr('Absent','অনুপস্থিত')}: <b style="color:var(--ec-warn)">${st.abs}</b>${st.skipped ? ` • Skip: <b>${st.skipped}</b>` : ''}`
      : `${this.tr('Examinees','পরীক্ষার্থী')}: <b>${st.total}</b> • ${this.tr('Sealed','সিলকৃত')}: <b>${st.sealed}</b> • ${this.tr('Pending Entry','বাকি')}: <b>${st.total - st.sealed}</b>`;
  },

  onCell(i, key, val, max, el) {
    const r = this.sheet.rows[i]; if (r.isSealed) return;
    if (!r.marks) r.marks = {}; r.marks[key] = Number(val);
    const errBox = document.getElementById('esErr');
    if (Number(val) > max || Number(val) < 0) { el.classList.add('invalid'); errBox.style.display = 'block'; errBox.textContent = `Roll ${r.roll}: ${key} must be 0 to ${max}`; return; }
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
    this.updateSheetStatsDom();
  },

  refreshRowDom(i) {
    const r = this.sheet.rows[i]; if (r.isSealed) return;
    const rowEl = document.getElementById('es-row-' + i);
    if (rowEl) { rowEl.style.opacity = r.isExcluded ? '0.48' : '1'; rowEl.style.background = r.isExcluded ? '#F8FAFC' : ''; }
    const disabled = r.isAbsent || r.isExcluded;
    document.querySelectorAll(`[data-es-i="${i}"]`).forEach(inp => { inp.disabled = disabled; if (disabled) inp.value = 0; });
    document.getElementById('es-tot-' + i).innerHTML = `<b>${disabled ? '-' : r.total}</b>`;
    document.getElementById('es-grd-' + i).innerHTML = r.isExcluded ? '<span class="badge badge-warn">Skip</span>' : `<span class="badge ${r.isAbsent ? 'badge-warn' : r.grade === 'F' ? 'badge-err' : 'badge-ok'}">${r.isAbsent ? 'A' : r.grade}</span>`;
    document.getElementById('es-gpa-' + i).textContent = r.isExcluded ? '-' : (r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1));
    this.updateSheetStatsDom();
  },

  onAbs(i, ck) { this.sheet.rows[i].isAbsent = ck; this.refreshRowDom(i); },
  onExclude(i, ck) { this.sheet.rows[i].isExcluded = ck; if (ck) this.sheet.rows[i].isAbsent = false; this.refreshRowDom(i); },

  async saveMarks() {
    try {
      const invalid = document.querySelector('#esErr')?.style.display === 'block';
      if (invalid) return this.toast(this.tr('Fix highlighted invalid marks before saving!','লাল চিহ্নিত ভুল নম্বর ঠিক করুন'), true);
      if (!this.meta.canSeeSealed) {
        const ok = confirm(this.tr(
          'Warning: Once saved, these marks will be SEALED and you will NOT be able to view or edit them until Principal publishes the result. Proceed?',
          'সতর্কতা: সেভ করার পর এই নম্বরগুলো সিল (Lock) হয়ে যাবে—প্রকাশিত হওয়ার আগে শুধু প্রিন্সিপাল স্যার এগুলো দেখতে ও পরিবর্তন করতে পারবেন। সেভ করতে চান?'
        ));
        if (!ok) return;
      }
      const activeRows = this.sheet.rows.filter(r => !r.isExcluded && !r.isSealed);
      const r = await window.EC.api('/api/exam-suite/save-marks', {
        method: 'POST',
        body: JSON.stringify({ examId: this.sheet.exam.id, structureId: this.sheet.structure.id, paperId: this.sheet.paper.id, year: this.f.year, rows: activeRows })
      });
      this.toast(`${r.saved} ${this.tr('entries saved & sealed!','জনের নম্বর সংরক্ষিত ও সিল হয়েছে')}`);
      await this.loadMarksSheet();
    } catch (e) { this.toast(e.message, true); }
  },

  async toggleLock(id, isPublished) { try { await window.EC.api('/api/exam-suite/exam-status/' + id, { method: 'PATCH', body: JSON.stringify({ isPublished }) }); this.toast(isPublished ? 'Published & Locked' : 'Now Editable'); await this.loadMarksSheet(); } catch (e) { this.toast(e.message, true); } },
  printSheet(blank) {
    const { esc, S } = window.EC, sh = this.sheet;
    const rows = sh.rows.filter(r => !r.isExcluded);
    S.printHtml = `<div id="printZone"><h3>${esc(sh.structure.subject_name)} — ${esc(sh.exam.exam_name)} (${esc(sh.exam.class_name)} • ${esc(sh.exam.session_year)})</h3><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th>${sh.components.map(c => `<th>${esc(c.component_label)}</th>`).join('')}<th>Total</th><th>Grade</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.roll}</td><td>${esc(r.studentUid)}</td><td>${esc(r.studentName)}</td>${sh.components.map(c => `<td>${blank ? '' : (r.isSealed ? '***' : (r.isAbsent ? 'A' : (r.marks[c.component_key] || 0)))}</td>`).join('')}<td>${blank ? '' : (r.isSealed ? '***' : r.total)}</td><td>${blank ? '' : (r.isSealed ? 'SEALED' : (r.isAbsent ? 'A' : r.grade))}</td></tr>`).join('')}</tbody></table></div>`;
    window.EC.renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  async savePerm(e) { e.preventDefault(); try { const fd = Object.fromEntries(new FormData(e.target)); await window.EC.api('/api/exam-suite/permissions', { method: 'POST', body: JSON.stringify({ ...fd, isAllowed: Number(fd.isAllowed) }) }); this.meta = null; await this.ensureMeta(); this.toast('Saved'); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async deleteSubjectMarks(e) { e.preventDefault(); try { if (!confirm('Delete all marks for this subject?')) return; const r = await window.EC.api('/api/exam-suite/delete-subject-marks', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.toast(`Deleted ${r.deletedEntries} entries`); } catch (err) { this.toast(err.message, true); } },
  async sendSms(e) { e.preventDefault(); try { const r = await window.EC.api('/api/exam-suite/send-sms', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.meta = null; await this.ensureMeta(); this.toast(`Sent to ${r.sent} recipients`); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async loadReport() { try { this.repData = await window.EC.api('/api/exam-suite/report', { method: 'POST', body: JSON.stringify(this.f) }); this.toast(this.tr('Report Generated','রিপোর্ট তৈরি হয়েছে')); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async saveGrandSetup() { try { await window.EC.api('/api/exam-suite/grand/setup', { method: 'POST', body: JSON.stringify({ className: document.getElementById('gfCls').value, year: document.getElementById('gfYear').value, grandName: document.getElementById('gfTitle').value, examWeights: this.grandWeights.filter(w => w.examId) }) }); this.meta = null; await this.ensureMeta(); this.toast('Saved'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async processGrand(configId) { try { const r = await window.EC.api('/api/exam-suite/grand/process', { method: 'POST', body: JSON.stringify({ configId }) }); this.toast(`Processed ${r.processed} students`); } catch (e) { this.toast(e.message, true); } },
  async loadGrandResults() { try { const id = document.getElementById('gfPick').value; if (!id) return this.toast('Create Grand Setup first', true); this.grandData = await window.EC.api(`/api/exam-suite/grand/${id}/results`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } }
};
