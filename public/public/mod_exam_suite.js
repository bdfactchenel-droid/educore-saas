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
  fourthSession: '2026',
  fourthFilterGroup: 'All',
  fourthFilterSec: 'All',
  onlySubjectExaminees: false,
  fourthMapForSheet: {},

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
      const curSes = (this.meta.sessions || []).find(s => Number(s.is_current) === 1)?.session_name || (this.meta.sessions || [])[0]?.session_name || '2026';
      this.f.year = curSes;
      this.fourthSession = curSes;
      const clsSubj = (this.meta.structures || []).find(s => s.class_name === this.f.className)?.subject_name;
      if (!this.f.subjectName) this.f.subjectName = clsSubj || 'Bangla 1st Paper (Charupath / Saptabarna / Sahitya Konika)';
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
    return `<div class="ec-card" style="border-left:4px solid ${accent};display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:14px 18px">
      <div><h3 style="margin:0;font-size:17px;color:var(--ec-plum-ink)">${esc(title)}</h3><small style="color:var(--ec-muted)">${esc(sub)}</small></div>
      ${pill ? `<span class="badge badge-ok" style="background:#FFF;border:1px solid var(--ec-border);color:var(--ec-plum-ink);padding:4px 11px">${esc(pill)}</span>` : ''}
    </div>`;
  },

  classOpts(sel) {
    const cls = Array.from(new Set([...(this.meta.masterClasses || []), ...(this.meta.classes || []).map(c => c.class_name), 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'].filter(Boolean)));
    return cls.map(c => `<option value="${window.EC.esc(c)}" ${c === sel ? 'selected' : ''}>${window.EC.esc(c)}</option>`).join('');
  },

  groupOpts(sel, includeAll = true) {
    const grps = Array.from(new Set([...(includeAll ? ['All'] : []), ...(this.meta.masterGroups || []), 'GENERAL', 'General', 'Science', 'Business', 'Humanities'].filter(Boolean)));
    return grps.map(g => `<option value="${window.EC.esc(g)}" ${g === sel ? 'selected' : ''}>${window.EC.esc(g)}</option>`).join('');
  },

  sessionOpts(sel) {
    const list = Array.from(new Set([...(this.meta.sessions || []).map(x => x.session_name), '2025-2026', '2026', '2026-2027', '2027'].filter(Boolean)));
    return list.map(y => `<option value="${window.EC.esc(y)}" ${y === sel ? 'selected' : ''}>${window.EC.esc(y)}</option>`).join('');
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
    }).join('') || '<small style="color:var(--ec-muted)">কোনো বিষয় পাওয়া যায়নি।</small>';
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
    const levels = [['All', 'সকল বিষয়'], ['MPO68', 'ষষ্ঠ–অষ্টম (MPO)'], ['SSC', 'নবম–দশম (SSC)'], ['HSC', 'একাদশ–দ্বাদশ (HSC)']];

    return `
      ${this.banner('শ্রেণিভিত্তিক বিষয় নির্ধারণ (Subject Setup)', `নির্বাচিত: ${this.draftSubjects.length}টি • মোট তালিকা: ${master.length}টি`)}

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
          <div><b>বিষয়ের তালিকা</b><br><small style="color:var(--ec-muted)">এই শ্রেণি ও বিভাগের বিষয়গুলোতে টিক দিন</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.selectMpo68Preset()">+ ৬ষ্ঠ–৮ম শ্রেণির বিষয়</button>
            <input style="width:200px" placeholder="বিষয় বা কোড খুঁজুন..." value="${esc(this.subjSearch)}" oninput="EduCoreExamSuite.filterCatalogDom(this.value)">
            <form onsubmit="EduCoreExamSuite.addMasterSubject(event)" style="display:flex;gap:6px">
              <input name="subjectName" placeholder="নতুন বিষয়..." required style="width:140px">
              <input name="subjectCode" placeholder="Code" style="width:65px">
              <button class="btn btn-outline btn-sm" type="submit">+ যোগ</button>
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
          <div><b>শ্রেণি ও বিভাগ অনুযায়ী সাজানো</b><br><small style="color:var(--ec-muted)">বিষয়ের ধরন (Compulsory / 4th Subject), সিরিয়াল ও মার্জ কোড সেট করুন</small></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <div><label>শ্রেণি</label><select style="width:auto;min-width:130px" onchange="EduCoreExamSuite.setupClass=this.value">${this.classOpts(this.setupClass)}</select></div>
            <div><label>বিভাগ (Group)</label><select style="width:auto;min-width:120px" onchange="EduCoreExamSuite.setupGroup=this.value">${this.groupOpts(this.setupGroup, true)}</select></div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadDraftFromMeta();window.EC.renderApp()">তথ্য আনুন</button>
          </div>
        </div>

        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>বিষয়ের নাম</th><th>ধরন (Type)</th><th>সিরিয়াল</th><th>মার্জ কোড</th><th>অপসারণ</th></tr></thead>
            <tbody>
              ${this.draftSubjects.map((d, i) => `<tr>
                <td>${i + 1}</td>
                <td><b>${esc(d.subjectName)}</b> ${d.subjectCode ? `<small style="color:var(--ec-muted)">(${esc(d.subjectCode)})</small>` : ''}</td>
                <td>
                  <select style="width:auto;min-width:140px" onchange="EduCoreExamSuite.draftSubjects[${i}].subjectRole=this.value">
                    <option value="compulsory" ${d.subjectRole==='compulsory'?'selected':''}>Compulsory (আবশ্যিক)</option>
                    <option value="fourth" ${d.subjectRole==='fourth'?'selected':''}>4th / Optional (ঐচ্ছিক)</option>
                    <option value="selective" ${d.subjectRole==='selective'?'selected':''}>Selective (নৈর্বাচনিক)</option>
                  </select>
                </td>
                <td><input type="number" style="width:72px" value="${d.serialNo}" onchange="EduCoreExamSuite.draftSubjects[${i}].serialNo=Number(this.value)"></td>
                <td><input style="width:95px" placeholder="e.g. 101" value="${esc(d.mergeCode)}" onchange="EduCoreExamSuite.draftSubjects[${i}].mergeCode=this.value"></td>
                <td><button type="button" class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.removeDraftSubj(${i})">বাদ দিন</button></td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--ec-muted);padding:24px">উপরে বিষয় সিলেক্ট করুন অথবা "তথ্য আনুন" বাটনে ক্লিক করুন।</td></tr>'}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:8px">
          <small style="color:var(--ec-muted)">মোট <b>${this.draftSubjects.length}</b>টি বিষয়</small>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.draftSubjects=[];window.EC.renderApp()">খালি করুন</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveSubjectSetup()">সেটআপ সংরক্ষণ করুন</button>
          </div>
        </div>
      </div>`;
  },

  // 2. SUBJECT SETUP VIEW
  renderSubjectView() {
    const { esc } = window.EC, all = this.meta.structures || [];
    const list = this.viewClassFilter === 'All' ? all : all.filter(s => s.class_name === this.viewClassFilter);
    return `
      ${this.banner('সেটকৃত বিষয়ের তালিকা', `মোট ${list.length}টি বিষয় সেট করা আছে`)}
      <div class="ec-card" style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
        <div><label>শ্রেণি অনুযায়ী দেখুন</label><select style="width:auto" onchange="EduCoreExamSuite.viewClassFilter=this.value;window.EC.renderApp()"><option value="All">সকল শ্রেণি</option>${this.classOpts(this.viewClassFilter)}</select></div>
        <button class="btn btn-primary btn-sm" onclick="goTab('suite_subj_setup')">+ বিষয় যোগ/সংশোধন</button>
      </div>
      <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>শ্রেণি</th><th>বিভাগ</th><th>বিষয়</th><th>কোড</th><th>ধরন</th><th>সিরিয়াল</th><th>মার্জ</th><th>পূর্ণ/পাস</th><th>Del</th></tr></thead><tbody>
        ${list.map((s, i) => `<tr>
          <td>${i + 1}</td><td><b>${esc(s.class_name)}</b></td><td>${esc(s.group_name||'All')}</td>
          <td><b>${esc(s.subject_name)}</b></td><td>${esc(s.subject_code||'-')}</td>
          <td><span class="badge ${s.subject_role==='fourth'?'badge-warn':'badge-ok'}">${esc(s.subject_role||'compulsory')}</span></td>
          <td>${s.serial_no||1}</td><td>${esc(s.merge_code||'-')}</td>
          <td>${s.total_full_marks} / ${s.total_pass_marks}</td>
          <td><button class="btn btn-danger btn-sm" onclick="EduCoreExamSuite.deleteStruct('${s.id}')">Del</button></td>
        </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--ec-muted)">এখনো কোনো বিষয় সেট করা হয়নি।</td></tr>'}
      </tbody></table></div></div>`;
  },

  // 3. SHORT CODE SETUP
  renderShortCodes() {
    const { esc } = window.EC, codes = this.meta.shortCodes || [];
    return `
      ${this.banner('শর্ট কোড সেটআপ (CQ / MCQ / Practical)', `মোট ${codes.length}টি কোড`)}
      <div class="ec-card">
        <form onsubmit="EduCoreExamSuite.addShortCode(event)" class="ec-grid" style="align-items:end">
          <div><label>কোড (Key) *</label><input name="codeKey" placeholder="WRITTEN / VIVA" required></div>
          <div><label>নাম (Label) *</label><input name="codeLabel" placeholder="Written Exam" required></div>
          <div><label>ডিফল্ট পূর্ণ নম্বর</label><input name="defaultFull" type="number" value="50"></div>
          <div><label>ডিফল্ট পাস নম্বর</label><input name="defaultPass" type="number" value="17"></div>
          <div><button class="btn btn-primary" type="submit">+ যোগ করুন</button></div>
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
      ${this.banner('বিষয়ের পূর্ণ ও পাস নম্বর বিভাজন', active ? `মোট: ${totF} / পাস: ${totP}` : '')}
      <div class="ec-card">
        <label>বিষয় নির্বাচন করুন</label>
        <select onchange="EduCoreExamSuite.pickMarksStruct(this.value);window.EC.renderApp()">
          ${structs.map(s => `<option value="${s.id}" ${s.id===this.marksEditStructId?'selected':''}>${esc(s.class_name)} — ${esc(s.subject_name)} (${s.total_full_marks}/${s.total_pass_marks})</option>`).join('') || '<option value="">আগে বিষয় সেট করুন</option>'}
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
          <div class="ec-table-wrap"><table><thead><tr><th>Key</th><th>Label</th><th>Full Marks</th><th>Pass Marks</th><th>আলাদা পাস আবশ্যক</th><th>Del</th></tr></thead><tbody>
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
            <span>মোট পূর্ণ নম্বর: <b>${totF}</b> • পাস: <b>${totP}</b></span>
            <button class="btn btn-primary" onclick="EduCoreExamSuite.saveMarksConfig()">নম্বর বিভাজন সংরক্ষণ</button>
          </div>
        </div>` : ''}`;
  },

  // 5. SET 4TH SUBJECT PER STUDENT (With Group/Section Filter + Counts)
  renderFourthSubject() {
    const { esc } = window.EC, fd = this.fourthData;
    const filteredStds = (fd?.students || []).filter(st =>
      (this.fourthFilterGroup === 'All' || (st.group_name || 'General').toLowerCase() === this.fourthFilterGroup.toLowerCase()) &&
      (this.fourthFilterSec === 'All' || (st.section || 'A').toLowerCase() === this.fourthFilterSec.toLowerCase())
    );

    const counts = {};
    if (fd) {
      for (const st of filteredStds) {
        const sub = fd.assignments[st.id] || 'অনির্ধারিত';
        counts[sub] = (counts[sub] || 0) + 1;
      }
    }

    return `
      ${this.banner('শিক্ষার্থীভিত্তিক ৪র্থ বিষয় (4th Subject Setup)', 'প্রত্যেক শিক্ষার্থীর জন্য আলাদা আলাদা ঐচ্ছিক বিষয় নির্ধারণ করুন — মার্কস এন্ট্রি এর সাথে স্বয়ংক্রিয়ভাবে যুক্ত হবে')}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>শ্রেণি</label><select onchange="EduCoreExamSuite.fourthClass=this.value">${this.classOpts(this.fourthClass)}</select></div>
        <div><label>শিক্ষাবর্ষ / সেশন</label><select onchange="EduCoreExamSuite.fourthSession=this.value">${this.sessionOpts(this.fourthSession)}</select></div>
        <div><label>বিভাগ</label><select onchange="EduCoreExamSuite.fourthFilterGroup=this.value;window.EC.renderApp()">${this.groupOpts(this.fourthFilterGroup, true)}</select></div>
        <div><label>শাখা</label><select onchange="EduCoreExamSuite.fourthFilterSec=this.value;window.EC.renderApp()"><option value="All">All</option><option ${this.fourthFilterSec==='A'?'selected':''}>A</option><option ${this.fourthFilterSec==='B'?'selected':''}>B</option><option ${this.fourthFilterSec==='C'?'selected':''}>C</option></select></div>
        <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadFourthSubjects()">শিক্ষার্থী আনুন</button>
      </div>
      ${fd ? `
        <div class="ec-card">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding:8px 10px;background:#FAF8FB;border:1px solid var(--ec-border);border-radius:4px;font-size:12px">
            <b>সারসংক্ষেপ (${filteredStds.length} জন):</b>
            ${Object.entries(counts).map(([k, v]) => `<span class="badge badge-ok" style="background:#FFF;color:var(--ec-plum-ink);border:1px solid var(--ec-border)">${esc(k)}: <b>${v}</b></span>`).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div style="display:flex;gap:8px;align-items:center">
              <select id="bulk4thSel" style="width:auto"><option value="">-- ফিল্টারকৃত সবাইকে একসাথে দিন --</option>${fd.subjects.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
              <button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.applyBulk4th()">সবার জন্য বসান</button>
            </div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveFourthSubjects()">৪র্থ বিষয় সংরক্ষণ করুন</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>রোল</th><th>ID</th><th>নাম</th><th>শাখা / বিভাগ</th><th>নির্ধারিত ৪র্থ বিষয়</th></tr></thead><tbody>
            ${filteredStds.map((st) => `<tr>
              <td><b>${st.roll}</b></td><td>${esc(st.student_uid)}</td><td><b>${esc(st.name)}</b></td><td>${esc(st.section || 'A')} • ${esc(st.group_name)}</td>
              <td><select onchange="EduCoreExamSuite.fourthData.assignments['${st.id}']=this.value">
                <option value="">-- প্রযোজ্য নয় --</option>
                ${fd.subjects.map(sb => `<option value="${esc(sb)}" ${fd.assignments[st.id]===sb?'selected':''}>${esc(sb)}</option>`).join('')}
              </select></td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted)">এই ফিল্টারে কোনো শিক্ষার্থী নেই।</td></tr>'}
          </tbody></table></div>
        </div>` : ''}`;
  },

  computeSheetStats() {
    const rows = this.sheet?.rows || [];
    let abs = 0, pass = 0, fail = 0, skipped = 0;
    for (const r of rows) {
      if (r.isExcluded) { skipped++; continue; }
      if (r.isAbsent) abs++;
      else if (r.grade === 'F') fail++;
      else if (r.grade && r.grade !== '-') pass++;
    }
    return { total: rows.length - skipped, skipped, abs, pass, fail };
  },

  onMarksClassChange(cls) {
    this.f.className = cls;
    const firstSubj = (this.meta.structures || []).find(s => s.class_name === cls)?.subject_name;
    if (firstSubj) this.f.subjectName = firstSubj;
    window.EC.renderApp();
  },

  renderMarksInput() {
    const { esc } = window.EC, f = this.f, sh = this.sheet;
    const locked = sh && (sh.exam.is_published || sh.exam.is_locked);
    const classStructs = (this.meta.structures || []).filter(s => s.class_name === f.className);
    const classSubjs = classStructs.map(s => s.subject_name);
    const subjList = Array.from(new Set([...classSubjs, 'Bangla 1st Paper (Charupath / Saptabarna / Sahitya Konika)', 'Bangla 2nd Paper (Bangla Grammar & Composition)', 'English 1st Paper (English For Today)', 'English 2nd Paper (English Grammar & Composition)', 'Mathematics (গণিত)', 'Science (বিজ্ঞান)', 'Information and Communication Technology (ICT)']));
    const st = sh ? this.computeSheetStats() : null;
    const activeSubjLower = String(sh?.structure?.subject_name || f.subjectName || '').toLowerCase();
    const isFourthStruct = classStructs.find(s => s.subject_name.toLowerCase() === activeSubjLower)?.subject_role === 'fourth';

    const visibleRows = sh ? sh.rows.map((r, i) => ({ r, i })).filter(({ r }) => !this.onlySubjectExaminees || !r.isExcluded) : [];

    return `
      ${this.banner('নম্বর এন্ট্রি (Marks Input)', 'শ্রেণি, সেশন, পরীক্ষা ও বিষয় বেছে নিয়ে নম্বর তুলুন (ভিন্ন ৪র্থ বিষয় অটো-ডিটেক্টসহ)', sh ? `${st.total} জন পরীক্ষার্থী${st.skipped ? ` • ${st.skipped} জন অন্য বিষয়` : ''}` : '')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div><b>পরীক্ষার শিট খুঁজুন</b><br><small style="color:var(--ec-muted)">সঠিক শিক্ষাবর্ষ/সেশন ও বিষয় নির্বাচন করে "শিট আনুন" চাপুন</small></div>
          <button class="btn btn-primary" onclick="EduCoreExamSuite.loadMarksSheet()">শিট আনুন</button>
        </div>
        <div class="ec-grid">
          <div><label>শ্রেণি *</label><select onchange="EduCoreExamSuite.onMarksClassChange(this.value)">${this.classOpts(f.className)}</select></div>
          <div><label>বিভাগ</label><select onchange="EduCoreExamSuite.f.groupName=this.value">${this.groupOpts(f.groupName, true)}</select></div>
          <div><label>শাখা</label><select onchange="EduCoreExamSuite.f.section=this.value"><option value="All">All</option><option ${f.section==='A'?'selected':''}>A</option><option ${f.section==='B'?'selected':''}>B</option><option ${f.section==='C'?'selected':''}>C</option></select></div>
          <div><label>শিফট</label><select onchange="EduCoreExamSuite.f.shift=this.value"><option>All Shifts</option><option>Morning</option><option>Day</option></select></div>
          <div><label>বিষয় *</label><input list="esSubjList" value="${esc(f.subjectName)}" onchange="EduCoreExamSuite.f.subjectName=this.value"><datalist id="esSubjList">${subjList.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
          <div><label>পরীক্ষা *</label><select onchange="EduCoreExamSuite.f.examName=this.value">${['Annual Examination','Half Yearly Examination','Pre-Test Examination','Test Examination','Model Test','Class Test'].map(x=>`<option ${f.examName===x?'selected':''}>${x}</option>`).join('')}</select></div>
          <div><label>শিক্ষাবর্ষ / সেশন *</label><select onchange="EduCoreExamSuite.f.year=this.value">${this.sessionOpts(f.year)}</select></div>
        </div>
      </div>
      ${sh ? `
        ${locked ? `<div class="ec-card" style="background:#FFFBEB;border-color:#FDE68A;color:#92400E;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><span>এই পরীক্ষাটি লক ও প্রকাশিত অবস্থায় আছে। পরিবর্তন করতে "Editable করুন" বাটনে চাপুন।</span><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',0)">Editable করুন</button></div>` : `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px"><label class="chk" style="margin:0"><input type="checkbox" ${this.onlySubjectExaminees?'checked':''} onchange="EduCoreExamSuite.onlySubjectExaminees=this.checked;window.EC.renderApp()"><span>শুধু এই বিষয়ের পরীক্ষার্থী দেখান (যাদের অন্য ৪র্থ বিষয় তাদের বাদ দিয়ে)</span></label><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.toggleLock('${sh.exam.id}',1)">Publish &amp; Lock Marks</button></div>`}
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div>
              <b>${esc(sh.structure.subject_name)}</b> ${isFourthStruct ? '<span class="badge badge-warn">4th / Optional Subject</span>' : ''}
              <div id="esStats" style="font-size:12px;color:var(--ec-muted);margin-top:3px">পরীক্ষার্থী: <b>${st.total}</b> • পাস: <b style="color:var(--ec-success)">${st.pass}</b> • ফেল: <b style="color:var(--ec-danger)">${st.fail}</b> • অনুপস্থিত: <b style="color:var(--ec-warn)">${st.abs}</b>${st.skipped ? ` • Skip: <b>${st.skipped}</b>` : ''}</div>
            </div>
            <div style="display:flex;gap:6px"><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(true)">খালি শিট</button><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.printSheet(false)">প্রিন্ট</button>${!locked ? `<button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.saveMarks()">নম্বর সংরক্ষণ করুন</button>` : ''}</div>
          </div>
          <div id="esErr" style="display:none;background:#FFF1F2;border:1px solid #FECDD3;color:var(--ec-danger);padding:8px 12px;border-radius:4px;margin-bottom:10px;font-weight:600"></div>
          <div class="ec-table-wrap"><table><thead><tr><th>রোল</th><th>ID</th><th>শিক্ষার্থীর নাম</th><th>৪র্থ বিষয় তথ্য</th>${sh.components.map(c=>`<th>${esc(c.component_label)} (${c.full_marks}/${c.pass_marks})</th>`).join('')}<th>মোট (${sh.paper.full_marks})</th><th>গ্রেড</th><th>GPA</th><th>অনুপস্থিত</th><th>Skip (N/A)</th></tr></thead><tbody>
            ${visibleRows.map(({ r, i }) => {
              const assigned4 = this.fourthMapForSheet[r.studentId] || '';
              const isOther4 = assigned4 && assigned4.toLowerCase() !== activeSubjLower && isFourthStruct;
              const rowDisabled = locked || r.isAbsent || r.isExcluded;
              return `<tr id="es-row-${i}" style="${r.isExcluded ? 'opacity:0.5;background:#F8FAFC;' : ''}">
                <td><b>${r.roll}</b></td>
                <td>${esc(r.studentUid)}</td>
                <td><b>${esc(r.studentName)}</b></td>
                <td>${assigned4 ? `<span class="badge ${isOther4?'badge-warn':'badge-ok'}" style="font-size:10.5px">${isOther4 ? 'অন্য: ' : '৪র্থ: '}${esc(assigned4)}</span>` : '<small style="color:var(--ec-muted)">-</small>'}</td>
                ${sh.components.map(c => {
                  const v = Number(r.marks?.[c.component_key] || 0);
                  return `<td><input class="sheet-input" data-es-i="${i}" data-es-k="${esc(c.component_key)}" type="number" min="0" max="${c.full_marks}" value="${(r.isAbsent || r.isExcluded) ? 0 : v}" ${rowDisabled ? 'disabled' : ''} oninput="EduCoreExamSuite.onCell(${i},'${esc(c.component_key)}',this.value,${c.full_marks},this)" onkeydown="EduCoreExamSuite.onCellKey(event,${i},'${esc(c.component_key)}')"></td>`;
                }).join('')}
                <td id="es-tot-${i}"><b>${(r.isAbsent || r.isExcluded) ? '-' : r.total}</b></td>
                <td id="es-grd-${i}">${r.isExcluded ? '<span class="badge badge-warn">Skip</span>' : `<span class="badge ${r.isAbsent?'badge-warn':r.grade==='F'?'badge-err':'badge-ok'}">${r.isAbsent ? 'A' : esc(r.grade)}</span>`}</td>
                <td id="es-gpa-${i}">${r.isExcluded ? '-' : (r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1))}</td>
                <td><input type="checkbox" style="width:auto" ${r.isAbsent ? 'checked' : ''} ${(locked || r.isExcluded) ? 'disabled' : ''} onchange="EduCoreExamSuite.onAbs(${i},this.checked)"></td>
                <td><input type="checkbox" style="width:auto" ${r.isExcluded ? 'checked' : ''} ${locked ? 'disabled' : ''} onchange="EduCoreExamSuite.onExclude(${i},this.checked)"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="12" style="text-align:center;color:var(--ec-muted);padding:18px">এই শ্রেণি/শাখায় কোনো সক্রিয় শিক্ষার্থী নেই।</td></tr>'}
          </tbody></table></div>
        </div>` : ''}`;
  },

  renderPermissions() {
    const { esc } = window.EC, allPerms = this.meta.permissions || [];
    const onCnt = allPerms.filter(p => p.is_allowed === 1).length, offCnt = allPerms.length - onCnt;
    const perms = this.permFilterOnly ? allPerms.filter(p => p.class_name === this.f.className) : allPerms;
    return `
      ${this.banner('রেজাল্ট প্রকাশ ও রিপোর্ট পারমিশন', `মোট ${allPerms.length}টি অনুমোদন সেট করা হয়েছে`)}
      <div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">চালু (On)</div><div class="ec-kpi-val" style="color:var(--ec-success)">${onCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">বন্ধ (Off)</div><div class="ec-kpi-val" style="color:var(--ec-warn)">${offCnt}</div></div><div class="ec-card"><div class="ec-kpi-label">মোট</div><div class="ec-kpi-val">${allPerms.length}</div></div></div>
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div><b>নতুন পারমিশন সেট করুন</b></div>
          <div style="display:flex;gap:6px"><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.permFilterOnly=!EduCoreExamSuite.permFilterOnly;window.EC.renderApp()">${this.permFilterOnly?'সব দেখুন':'শুধু বর্তমান শ্রেণি'}</button><button class="btn btn-primary btn-sm" onclick="document.getElementById('permForm').requestSubmit()">সেভ করুন</button></div>
        </div>
        <form id="permForm" onsubmit="EduCoreExamSuite.savePerm(event)" class="ec-grid">
          <div><label>শ্রেণি *</label><select name="className" onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(this.f.className)}</select></div>
          <div><label>পরীক্ষা *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
          <div><label>শিক্ষাবর্ষ / সেশন *</label><select name="year">${this.sessionOpts(this.f.year)}</select></div>
          <div><label>অবস্থা *</label><select name="isAllowed"><option value="1">On (চালু)</option><option value="0">Off (বন্ধ)</option></select></div>
        </form>
      </div>
      <div class="ec-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>পারমিশন তালিকা</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.reloadMeta()">রিফ্রেশ</button></div>
        <div class="ec-table-wrap"><table><thead><tr><th>SL</th><th>শ্রেণি</th><th>পরীক্ষা</th><th>সেশন</th><th>অবস্থা</th><th>আপডেট</th></tr></thead><tbody>
          ${perms.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.class_name)}</b></td><td>${esc(p.exam_name)}</td><td>${esc(p.session_year)}</td><td><span class="badge ${p.is_allowed ? 'badge-ok' : 'badge-warn'}">${p.is_allowed ? 'On' : 'Off'}</span></td><td>${esc(p.updated_at)}</td></tr>`).join('') || '<tr><td colspan="6">কোনো তথ্য নেই।</td></tr>'}
        </tbody></table></div>
      </div>`;
  },

  renderDeleteSubject() {
    return `${this.banner('বিষয়ভিত্তিক নম্বর মুছুন', 'ভুল এন্ট্রি হলে নির্দিষ্ট বিষয়ের নম্বর অডিট লগসহ নিরাপদে মুছুন', '', 'var(--ec-danger)')}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.deleteSubjectMarks(event)" class="ec-grid">
        <div><label>শ্রেণি *</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>পরীক্ষা *</label><select name="examName"><option>Annual Examination</option><option>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>সেশন *</label><select name="year">${this.sessionOpts(this.f.year)}</select></div>
        <div><label>বিষয়ের নাম *</label><input name="subjectName" required placeholder="Bangla 1st Paper"></div>
        <div style="display:flex;align-items:end"><button class="btn btn-danger" type="submit">নম্বর মুছুন</button></div>
      </form></div>`;
  },

  renderExamSms(isGrand) {
    return `${this.banner(isGrand ? 'গ্র্যান্ড ফাইনাল SMS' : 'পরীক্ষা সংক্রান্ত SMS', `SMS ব্যালেন্স: ${this.meta.tenant?.sms_balance || 0}`)}
      <div class="ec-card"><form onsubmit="EduCoreExamSuite.sendSms(event)"><div class="ec-grid">
        <div><label>শ্রেণি</label><select name="className">${this.classOpts(this.f.className)}</select></div>
        <div><label>পরীক্ষা</label><input name="examName" value="${isGrand ? 'Grand Final' : 'Annual Examination'}" required></div>
        <div><label>প্রাপক</label><select name="audience"><option>All Students</option><option>Passed Only</option><option>Failed Only</option><option>Absent Only</option></select></div>
      </div><label>SMS বার্তা</label><textarea name="customText" rows="3" required>প্রিয় অভিভাবক, আপনার সন্তানের পরীক্ষার ফলাফল প্রকাশিত হয়েছে।</textarea><button class="btn btn-primary" style="margin-top:8px" type="submit">SMS পাঠান</button></form></div>`;
  },

  renderGrand(tab) {
    const { esc } = window.EC, cfgs = this.meta.grandConfigs || [], gd = this.grandData;
    if (tab === 'suite_grand_setup') {
      return `${this.banner('গ্র্যান্ড ফাইনাল সেটআপ', 'একাধিক পরীক্ষার নম্বরের শতাংশ (%) সমন্বয়ে চূড়ান্ত ফলাফল')}
        <div class="ec-card"><div class="ec-grid"><div><label>শ্রেণি</label><select id="gfCls">${this.classOpts(this.f.className)}</select></div><div><label>সেশন</label><select id="gfYear">${this.sessionOpts(this.f.year)}</select></div><div><label>নাম</label><input id="gfTitle" value="Grand Final ${esc(this.f.year)}"></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0"><b>অন্তর্ভুক্ত পরীক্ষা ও ওয়েট (%)</b><button class="btn btn-outline btn-sm" onclick="EduCoreExamSuite.grandWeights.push({examId:'',examName:'',weight:20});window.EC.renderApp()">+ পরীক্ষা যোগ</button></div>
          ${this.grandWeights.map((w, i) => `<div class="ec-grid" style="margin-top:6px"><div><label>পরীক্ষা</label><select onchange="EduCoreExamSuite.grandWeights[${i}].examId=this.value;EduCoreExamSuite.grandWeights[${i}].examName=this.options[this.selectedIndex].text"><option value="">-- নির্বাচন করুন --</option>${this.meta.exams.map(e=>`<option value="${e.id}" ${w.examId===e.id?'selected':''}>${esc(e.exam_name)} (${esc(e.class_name)} - ${esc(e.session_year)})</option>`).join('')}</select></div><div><label>ওয়েট (%)</label><input type="number" value="${w.weight}" onchange="EduCoreExamSuite.grandWeights[${i}].weight=Number(this.value)"></div></div>`).join('')}
          <button class="btn btn-primary" style="margin-top:8px" onclick="EduCoreExamSuite.saveGrandSetup()">সেটআপ সংরক্ষণ করুন</button></div>`;
    }
    if (tab === 'suite_grand_process') {
      return `${this.banner('গ্র্যান্ড ফাইনাল প্রসেস', 'এক ক্লিকে সম্মিলিত GPA ও মেধা তালিকা তৈরি করুন')}
        <div class="ec-card"><div class="ec-table-wrap"><table><thead><tr><th>নাম</th><th>শ্রেণি</th><th>সেশন</th><th>অ্যাকশন</th></tr></thead><tbody>
          ${cfgs.map(c => `<tr><td><b>${esc(c.grand_name)}</b></td><td>${esc(c.class_name)}</td><td>${esc(c.session_year)}</td><td><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.processGrand('${c.id}')">প্রসেস করুন</button></td></tr>`).join('') || '<tr><td colspan="4">প্রথমে Setup Grand তৈরি করুন।</td></tr>'}
        </tbody></table></div></div>`;
    }
    return `${this.banner('গ্র্যান্ড ফাইনাল রিপোর্ট', 'মেধা তালিকা, ফেল তালিকা, পাশের হার ও ট্যাবুলেশন')}
      <div class="ec-card" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="gfPick" style="width:auto">${cfgs.map(c=>`<option value="${c.id}">${esc(c.grand_name)} (${esc(c.class_name)} - ${esc(c.session_year)})</option>`).join('') || '<option value="">কোনো সেটআপ নেই</option>'}</select><button class="btn btn-primary btn-sm" onclick="EduCoreExamSuite.loadGrandResults()">রিপোর্ট আনুন</button>${gd ? `<button class="btn btn-outline btn-sm" onclick="window.print()">প্রিন্ট</button>` : ''}</div>
      ${gd ? this.renderGrandView(tab, gd) : ''}`;
  },

  renderGrandView(tab, gd) {
    const { esc } = window.EC;
    if (tab === 'suite_grand_pct') return `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">মোট</div><div class="ec-kpi-val">${gd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">পাস</div><div class="ec-kpi-val" style="color:var(--ec-success)">${gd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">ফেল</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${gd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">পাশের হার</div><div class="ec-kpi-val">${gd.summary.passPct}%</div></div></div>`;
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
    const titles = { suite_rep_single:'Single Mark Sheet (একাডেমিক ট্রান্সক্রিপ্ট)', suite_rep_tab1:'Tabulation [Format-1]', suite_rep_tab2:'Tabulation [Format-2] (CQ/MCQ Split)', suite_rep_tab3:'Tabulation [Format-3] (Detailed GPA)', suite_rep_tab4:'Tabulation [Format-4] (A4 Landscape)', suite_rep_merit:'Merit List', suite_rep_pf:'List of Pass-Fail', suite_rep_unassigned:'List of Unassigned Subjects', suite_rep_pct:'Pass/Fail Percentage', suite_rep_subj:'Subject Wise Pass/Fail', suite_rep_grade:'Grade Distribution' };
    return `${this.banner(titles[tab] || 'Exam Report', rd ? `মোট ${rd.rows.length} জন শিক্ষার্থী` : 'শ্রেণি, পরীক্ষা ও সেশন বেছে নিন')}
      <div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
        <div><label>শ্রেণি</label><select onchange="EduCoreExamSuite.f.className=this.value">${this.classOpts(f.className)}</select></div>
        <div><label>পরীক্ষা</label><select onchange="EduCoreExamSuite.f.examName=this.value"><option ${f.examName==='Annual Examination'?'selected':''}>Annual Examination</option><option ${f.examName==='Half Yearly Examination'?'selected':''}>Half Yearly Examination</option><option>Pre-Test Examination</option><option>Test Examination</option></select></div>
        <div><label>সেশন</label><select onchange="EduCoreExamSuite.f.year=this.value">${this.sessionOpts(f.year)}</select></div>
        <div><label>শাখা</label><input style="width:75px" value="${esc(f.section)}" onchange="EduCoreExamSuite.f.section=this.value"></div>
        <button class="btn btn-primary" onclick="EduCoreExamSuite.loadReport()">রিপোর্ট তৈরি করুন</button>${rd ? `<button class="btn btn-outline" onclick="window.print()">প্রিন্ট / PDF</button>` : ''}
      </div>
      ${rd ? `<div class="ec-card" id="printZone">${this.renderReportBody(tab, rd)}</div>` : ''}`;
  },

  renderReportBody(tab, rd) {
    const { esc, S } = window.EC, t = rd.tenant;
    const sigObj = (S.data?.branding?.signatures || []).find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || (S.data?.branding?.signatures || [])[0];
    const hdr = `<div style="text-align:center;border-bottom:2px solid var(--ec-navy);padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin || 'N/A')} • ${esc(rd.exam.exam_name)} (${esc(rd.exam.class_name)} - ${esc(rd.exam.session_year)})</small></div>`;
    if (tab === 'suite_rep_unassigned') return hdr + `<table><thead><tr><th>Roll</th><th>Student</th><th>Unassigned Subject</th></tr></thead><tbody>${rd.unassigned.map(u=>`<tr><td>${u.roll}</td><td>${esc(u.studentName)}</td><td>${esc(u.subject)}</td></tr>`).join('') || '<tr><td colspan="3">সব বিষয়ের নম্বর এন্ট্রি হয়েছে!</td></tr>'}</tbody></table>`;
    if (tab === 'suite_rep_pct') return hdr + `<div class="ec-kpi-grid"><div class="ec-card"><div class="ec-kpi-label">মোট</div><div class="ec-kpi-val">${rd.summary.total}</div></div><div class="ec-card"><div class="ec-kpi-label">পাস</div><div class="ec-kpi-val" style="color:var(--ec-success)">${rd.summary.passCount}</div></div><div class="ec-card"><div class="ec-kpi-label">ফেল</div><div class="ec-kpi-val" style="color:var(--ec-danger)">${rd.summary.failCount}</div></div><div class="ec-card"><div class="ec-kpi-label">অনুপস্থিত</div><div class="ec-kpi-val">${rd.summary.absCount}</div></div><div class="ec-card"><div class="ec-kpi-label">পাশের হার</div><div class="ec-kpi-val">${rd.summary.passPct}%</div></div></div>`;
    if (tab === 'suite_rep_subj') return hdr + `<table><thead><tr><th>Subject</th><th>Appeared</th><th>Passed</th><th>Failed</th><th>Absent</th><th>Highest</th><th>Average</th><th>Pass %</th></tr></thead><tbody>${rd.subjectStats.map(s=>`<tr><td><b>${esc(s.subject)}</b></td><td>${s.total}</td><td>${s.pass}</td><td>${s.fail}</td><td>${s.absent}</td><td>${s.highest}</td><td>${s.avg}</td><td><b>${s.passPct}%</b></td></tr>`).join('')}</tbody></table>`;
    if (tab === 'suite_rep_grade') return hdr + `<table><thead><tr><th>Letter Grade</th><th>A+</th><th>A</th><th>A-</th><th>B</th><th>C</th><th>D</th><th>F</th><th>Absent (A)</th></tr></thead><tbody><tr><td><b>Student Count</b></td><td>${rd.gradeCounts['A+']}</td><td>${rd.gradeCounts.A}</td><td>${rd.gradeCounts['A-']}</td><td>${rd.gradeCounts.B}</td><td>${rd.gradeCounts.C}</td><td>${rd.gradeCounts.D}</td><td>${rd.gradeCounts.F}</td><td>${rd.gradeCounts.A_ABS}</td></tr></tbody></table>`;
    if (tab === 'suite_rep_single') {
      return rd.rows.map(r => `<div style="border:2px solid var(--ec-navy);padding:18px;margin-bottom:18px;page-break-inside:avoid;background:#FFF">
        ${hdr}
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;font-size:13px">
          <span><b>নাম:</b> ${esc(r.name)}</span>
          <span><b>ID:</b> ${esc(r.studentUid)}</span>
          <span><b>রোল:</b> ${r.roll} (${esc(r.section || 'A')})</span>
          <span><b>মেধাক্রম:</b> ${r.meritPosition || '-'}</span>
        </div>
        <table><thead><tr><th>বিষয়</th><th>নম্বর</th><th>গ্রেড</th><th>GPA</th><th>অবস্থা</th></tr></thead><tbody>
          ${rd.subjects.map(s => {
            const x = r.subjects[s.id];
            if (!x || !x.entered) return '';
            const tag = (s.subject_role === 'fourth' || x.isOptional) ? ' <small>(4th)</small>' : '';
            return `<tr><td>${esc(s.subject_name)}${tag}</td><td><b>${x.status === 'Absent' ? 'A' : x.total}</b></td><td>${esc(x.grade || '-')}</td><td>${Number(x.gpa || 0).toFixed(2)}</td><td>${esc(x.failReason || x.status || '-')}</td></tr>`;
          }).join('')}
        </tbody></table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px">
          <div><b>মোট নম্বর:</b> ${r.totalMarks} &nbsp;|&nbsp; <b>GPA:</b> ${r.finalGpa.toFixed(2)} &nbsp;|&nbsp; <b>গ্রেড:</b> ${esc(r.letterGrade)} (${esc(r.status)})</div>
          <div style="text-align:center;min-width:160px">${sigObj?.sig_data ? `<img src="${esc(sigObj.sig_data)}" style="max-height:34px;display:block;margin:0 auto 2px">` : ''}<div style="border-top:1px solid #334155;font-size:11.5px;padding-top:2px">Principal / Headmaster</div></div>
        </div>
      </div>`).join('');
    }
    let rows = rd.rows; if (tab === 'suite_rep_merit') rows = rows.filter(r => r.status === 'Pass');
    const isSplit = tab === 'suite_rep_tab2', isGpa = tab === 'suite_rep_tab3', isLand = tab === 'suite_rep_tab4';
    return (isLand ? `<style>@page{size:A4 landscape;margin:8mm}</style>` : '') + hdr + `<div class="ec-table-wrap"><table><thead><tr><th>Pos</th><th>Roll</th><th>Name</th>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>`<th>${esc(s.subject_name)}</th>`).join(''):''}<th>Total</th><th>GPA</th><th>Grade</th><th>Status</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${r.meritPosition || '-'}</b></td><td>${r.roll}</td><td><b>${esc(r.name)}</b></td>${tab!=='suite_rep_merit'&&tab!=='suite_rep_pf'?rd.subjects.map(s=>{const x=r.subjects[s.id];if(!x||!x.entered)return '<td>-</td>';if(x.status==='Absent')return '<td style="color:var(--ec-warn);font-weight:700">A</td>';const sp=isSplit?`<br><small>${Object.values(x.comps||{}).map(c=>`${c.label}:${c.marks}`).join(' ')}</small>`:isGpa?`<br><small>GPA:${Number(x.gpa).toFixed(1)}</small>`:'';return `<td style="${x.status==='Fail'?'color:var(--ec-danger);background:#FFF1F2':''}"><b>${x.total}</b> (${esc(x.grade)})${sp}</td>`;}).join(''):''}<td><b>${r.totalMarks}</b></td><td><b>${r.finalGpa.toFixed(2)}</b></td><td><span class="badge ${r.status==='Pass'?'badge-ok':'badge-err'}">${esc(r.letterGrade)}</span></td><td>${esc(r.status)}</td></tr>`).join('')}
    </tbody></table></div>`;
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
    this.toast('৬ষ্ঠ–৮ম শ্রেণির বিষয়গুলো যোগ হয়েছে');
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
      this.toast('নতুন বিষয় যুক্ত হয়েছে');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async saveSubjectSetup() {
    try {
      const r = await window.EC.api('/api/exam-suite/subject-setup/save', {
        method: 'POST',
        body: JSON.stringify({ className: this.setupClass, groupName: this.setupGroup, items: this.draftSubjects })
      });
      this.toast(`${this.setupClass} শ্রেণির ${r.count}টি বিষয় সংরক্ষিত হয়েছে`);
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async deleteStruct(id) {
    if (!confirm('বিষয়টি মুছে ফেলবেন?')) return;
    try {
      await window.EC.api('/api/exam-suite/subject-setup/' + id, { method: 'DELETE' });
      this.toast('বিষয় বাদ দেওয়া হয়েছে');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async addShortCode(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/exam-suite/short-codes', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      this.toast('শর্ট কোড যুক্ত হয়েছে');
      this.meta = null; await this.ensureMeta(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, true); }
  },
  async delShortCode(id) {
    try {
      await window.EC.api('/api/exam-suite/short-codes/' + id, { method: 'DELETE' });
      this.toast('মুছে ফেলা হয়েছে');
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
      this.toast(`সংরক্ষিত! পূর্ণ ${r.totalFull} / পাস ${r.totalPass}`);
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
      this.toast('শিক্ষার্থীদের ৪র্থ বিষয় সংরক্ষিত হয়েছে');
    } catch (err) { this.toast(err.message, true); }
  },

  async reloadMeta() { try { this.meta = null; await this.ensureMeta(); this.toast('রিফ্রেশ সম্পন্ন'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async loadMarksSheet() {
    try {
      const [shRes, fRes] = await Promise.all([
        window.EC.api('/api/exam-suite/marks-sheet', { method: 'POST', body: JSON.stringify(this.f) }),
        window.EC.api(`/api/exam-suite/fourth-subjects?className=${encodeURIComponent(this.f.className)}&session=${encodeURIComponent(this.f.year)}`).catch(() => ({ assignments: {} }))
      ]);
      this.fourthMapForSheet = fRes?.assignments || {};
      const activeSubjLower = String(shRes?.structure?.subject_name || this.f.subjectName || '').toLowerCase();
      const isFourthStruct = (this.meta?.structures || []).find(
        s => s.class_name === this.f.className && s.subject_name.toLowerCase() === activeSubjLower
      )?.subject_role === 'fourth';

      // Auto-skip students who explicitly chose a DIFFERENT 4th subject and have no marks yet
      for (const r of shRes.rows || []) {
        const assigned = this.fourthMapForSheet[r.studentId] || '';
        const hasAnyMark = Object.values(r.marks || {}).some(v => Number(v) > 0) || r.status !== '-';
        r.isExcluded = !!(isFourthStruct && assigned && assigned.toLowerCase() !== activeSubjLower && !hasAnyMark);
      }
      this.sheet = shRes;
      this.toast(`${this.sheet.rows.length} জন শিক্ষার্থী লোড হয়েছে`);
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
    const st = this.computeSheetStats();
    stBox.innerHTML = `পরীক্ষার্থী: <b>${st.total}</b> • পাস: <b style="color:var(--ec-success)">${st.pass}</b> • ফেল: <b style="color:var(--ec-danger)">${st.fail}</b> • অনুপস্থিত: <b style="color:var(--ec-warn)">${st.abs}</b>${st.skipped ? ` • Skip: <b>${st.skipped}</b>` : ''}`;
  },

  onCell(i, key, val, max, el) {
    const r = this.sheet.rows[i]; if (!r.marks) r.marks = {}; r.marks[key] = Number(val);
    const errBox = document.getElementById('esErr');
    if (Number(val) > max || Number(val) < 0) { el.classList.add('invalid'); errBox.style.display = 'block'; errBox.textContent = `Roll ${r.roll}: ${key} নম্বর অবশ্যই 0 থেকে ${max}-এর মধ্যে হতে হবে`; return; }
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
    const r = this.sheet.rows[i];
    const rowEl = document.getElementById('es-row-' + i);
    if (rowEl) {
      rowEl.style.opacity = r.isExcluded ? '0.5' : '1';
      rowEl.style.background = r.isExcluded ? '#F8FAFC' : '';
    }
    const disabled = r.isAbsent || r.isExcluded;
    document.querySelectorAll(`[data-es-i="${i}"]`).forEach(inp => {
      inp.disabled = disabled;
      if (disabled) inp.value = 0;
    });
    document.getElementById('es-tot-' + i).innerHTML = `<b>${disabled ? '-' : r.total}</b>`;
    document.getElementById('es-grd-' + i).innerHTML = r.isExcluded
      ? '<span class="badge badge-warn">Skip</span>'
      : `<span class="badge ${r.isAbsent ? 'badge-warn' : r.grade === 'F' ? 'badge-err' : 'badge-ok'}">${r.isAbsent ? 'A' : r.grade}</span>`;
    document.getElementById('es-gpa-' + i).textContent = r.isExcluded ? '-' : (r.isAbsent ? '0.0' : Number(r.gpa).toFixed(1));
    this.updateSheetStatsDom();
  },

  onAbs(i, ck) {
    this.sheet.rows[i].isAbsent = ck;
    this.refreshRowDom(i);
  },

  onExclude(i, ck) {
    this.sheet.rows[i].isExcluded = ck;
    if (ck) this.sheet.rows[i].isAbsent = false;
    this.refreshRowDom(i);
  },

  async saveMarks() {
    try {
      const invalid = document.querySelector('#esErr')?.style.display === 'block';
      if (invalid) return this.toast('সঠিক নম্বর দিয়ে তারপর সেভ করুন', true);
      const activeRows = this.sheet.rows.filter(r => !r.isExcluded);
      const r = await window.EC.api('/api/exam-suite/save-marks', {
        method: 'POST',
        body: JSON.stringify({ examId: this.sheet.exam.id, structureId: this.sheet.structure.id, paperId: this.sheet.paper.id, year: this.f.year, rows: activeRows })
      });
      this.toast(`${r.saved} জন পরীক্ষার্থীর নম্বর সংরক্ষিত হয়েছে`);
      await this.loadMarksSheet();
    } catch (e) { this.toast(e.message, true); }
  },

  async toggleLock(id, isPublished) { try { await window.EC.api('/api/exam-suite/exam-status/' + id, { method: 'PATCH', body: JSON.stringify({ isPublished }) }); this.toast(isPublished ? 'প্রকাশিত ও লক করা হয়েছে' : 'এখন এডিট করা যাবে'); await this.loadMarksSheet(); } catch (e) { this.toast(e.message, true); } },
  printSheet(blank) {
    const { esc, S } = window.EC, sh = this.sheet;
    const rows = sh.rows.filter(r => !r.isExcluded);
    S.printHtml = `<div id="printZone"><h3>${esc(sh.structure.subject_name)} — ${esc(sh.exam.exam_name)} (${esc(sh.exam.class_name)} • ${esc(sh.exam.session_year)})</h3><table><thead><tr><th>Roll</th><th>ID</th><th>Name</th>${sh.components.map(c=>`<th>${esc(c.component_label)}</th>`).join('')}<th>Total</th><th>Grade</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.roll}</td><td>${esc(r.studentUid)}</td><td>${esc(r.studentName)}</td>${sh.components.map(c=>`<td>${blank?'':(r.isAbsent?'A':(r.marks[c.component_key]||0))}</td>`).join('')}<td>${blank?'':r.total}</td><td>${blank?'':(r.isAbsent?'A':r.grade)}</td></tr>`).join('')}</tbody></table></div>`;
    window.EC.renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  async savePerm(e) { e.preventDefault(); try { const fd = Object.fromEntries(new FormData(e.target)); await window.EC.api('/api/exam-suite/permissions', { method: 'POST', body: JSON.stringify({ ...fd, isAllowed: Number(fd.isAllowed) }) }); this.meta = null; await this.ensureMeta(); this.toast('পারমিশন সেভ হয়েছে'); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async deleteSubjectMarks(e) { e.preventDefault(); try { if (!confirm('এই বিষয়ের সকল নম্বর মুছে ফেলবেন?')) return; const r = await window.EC.api('/api/exam-suite/delete-subject-marks', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.toast(`${r.deletedEntries}টি এন্ট্রি মুছে ফেলা হয়েছে`); } catch (err) { this.toast(err.message, true); } },
  async sendSms(e) { e.preventDefault(); try { const r = await window.EC.api('/api/exam-suite/send-sms', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); this.meta = null; await this.ensureMeta(); this.toast(`${r.sent} জনকে SMS পাঠানো হয়েছে`); window.EC.renderApp(); } catch (err) { this.toast(err.message, true); } },
  async loadReport() { try { this.repData = await window.EC.api('/api/exam-suite/report', { method: 'POST', body: JSON.stringify(this.f) }); this.toast('রিপোর্ট তৈরি হয়েছে'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async saveGrandSetup() { try { await window.EC.api('/api/exam-suite/grand/setup', { method: 'POST', body: JSON.stringify({ className: document.getElementById('gfCls').value, year: document.getElementById('gfYear').value, grandName: document.getElementById('gfTitle').value, examWeights: this.grandWeights.filter(w => w.examId) }) }); this.meta = null; await this.ensureMeta(); this.toast('গ্র্যান্ড সেটআপ সেভ হয়েছে'); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } },
  async processGrand(configId) { try { const r = await window.EC.api('/api/exam-suite/grand/process', { method: 'POST', body: JSON.stringify({ configId }) }); this.toast(`${r.processed} জন শিক্ষার্থীর ফলাফল প্রসেস হয়েছে`); } catch (e) { this.toast(e.message, true); } },
  async loadGrandResults() { try { const id = document.getElementById('gfPick').value; if (!id) return this.toast('আগে গ্র্যান্ড সেটআপ তৈরি করুন', true); this.grandData = await window.EC.api(`/api/exam-suite/grand/${id}/results`); window.EC.renderApp(); } catch (e) { this.toast(e.message, true); } }
};
