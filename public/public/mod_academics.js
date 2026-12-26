window.EduCoreAcademics = {
  hub: null,
  selectedPaperQuestions: [],
  activeOnlineExam: null,
  timerInt: null,
  timeLeft: 0,
  qFilter: '',

  async ensureHub() {
    if (!this.hub) this.hub = await window.EC.api('/api/academics/hub');
  },

  render(tab) {
    if (!this.hub) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">Loading Academic Hub...</div>';
    }
    if (tab === 'qbank') return this.renderQBank();
    if (tab === 'online_exam') return this.renderOnlineExam();
    if (tab === 'lms') return this.renderLMS();
    if (tab === 'certificates') return this.renderCertificates();
    return '';
  },

  // 1. QUESTION BANK & PAPER GENERATOR
  renderQBank() {
    const { esc } = window.EC;
    const h = this.hub;
    const f = this.qFilter.toLowerCase();
    const qs = h.questions.filter(q => !f || q.subject_name.toLowerCase().includes(f) || q.question_text.toLowerCase().includes(f) || q.q_type.toLowerCase().includes(f));

    return `
      <div class="ec-card">
        <h3>Question Bank Builder</h3>
        <form onsubmit="EduCoreAcademics.addQuestion(event)" style="margin-top:10px">
          <div class="ec-grid">
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option></select></div>
            <div><label>Subject</label><input name="subjectName" required placeholder="Mathematics"></div>
            <div><label>Chapter</label><input name="chapter" placeholder="Chapter 1"></div>
            <div><label>Topic</label><input name="topic" placeholder="Algebra"></div>
            <div><label>Question Type</label><select name="qType"><option>MCQ</option><option>CQ</option><option>Short</option><option>Creative</option><option>FillBlank</option><option>TrueFalse</option></select></div>
            <div><label>Difficulty</label><select name="difficulty"><option>Easy</option><option>Medium</option><option>Hard</option></select></div>
            <div><label>Marks</label><input name="marks" type="number" step="0.5" value="1" required></div>
            <div><label>Tags</label><input name="tags" placeholder="board,2026"></div>
          </div>
          <label>Question Text</label><textarea name="questionText" required rows="2"></textarea>
          <div class="ec-grid" style="margin-top:8px">
            <div><label>Option A (MCQ)</label><input name="optA"></div>
            <div><label>Option B (MCQ)</label><input name="optB"></div>
            <div><label>Option C (MCQ)</label><input name="optC"></div>
            <div><label>Option D (MCQ)</label><input name="optD"></div>
            <div><label>Correct Answer</label><input name="correctAnswer" placeholder="Exact option text or True/False"></div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">+ Save Question</button>
        </form>
      </div>

      <div class="ec-card">
        <h3>Question Paper Generator (Auto or Custom Selection)</h3>
        <form onsubmit="EduCoreAcademics.createPaper(event)" style="margin-top:8px">
          <div class="ec-grid">
            <div><label>Paper Title</label><input name="title" required placeholder="Half Yearly Math Paper"></div>
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option></select></div>
            <div><label>Subject</label><input name="subjectName" required placeholder="Mathematics"></div>
            <div><label>Duration (Min)</label><input name="durationMin" type="number" value="60"></div>
            <div><label>Auto-Pick Count (0 = use checked)</label><input name="autoCount" type="number" value="5"></div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">Generate Question Paper</button>
        </form>
        <div class="ec-table-wrap" style="margin-top:12px">
          <table><thead><tr><th>Title</th><th>Class</th><th>Subject</th><th>Marks</th><th>Time</th><th>Print</th></tr></thead><tbody>
            ${h.papers.map(p => `<tr><td><b>${esc(p.title)}</b></td><td>${esc(p.class_name)}</td><td>${esc(p.subject_name)}</td><td>${p.total_marks}</td><td>${p.duration_min}m</td>
              <td style="display:flex;gap:4px"><button class="btn btn-outline btn-sm" onclick="EduCoreAcademics.printPaper('${p.id}',false)">Question Paper</button><button class="btn btn-outline btn-sm" onclick="EduCoreAcademics.printPaper('${p.id}',true)">Answer Key</button></td></tr>`).join('') || '<tr><td colspan="6">No papers generated yet.</td></tr>'}
          </tbody></table>
        </div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <h4>Question Repository (${qs.length})</h4>
          <input style="max-width:240px" placeholder="Filter subject, type, text..." value="${esc(this.qFilter)}" oninput="EduCoreAcademics.qFilter=this.value;window.EC.renderApp()">
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>Pick</th><th>Class/Sub</th><th>Type</th><th>Diff</th><th>Marks</th><th>Question</th><th>Answer</th></tr></thead><tbody>
          ${qs.map(q => `<tr>
            <td><input type="checkbox" style="width:auto" ${this.selectedPaperQuestions.includes(q.id)?'checked':''} onchange="EduCoreAcademics.toggleQ('${q.id}',this.checked)"></td>
            <td>${esc(q.class_name)}<br><small>${esc(q.subject_name)}</small></td>
            <td><span class="badge badge-ok">${esc(q.q_type)}</span></td><td>${esc(q.difficulty)}</td><td>${q.marks}</td>
            <td>${esc(q.question_text)}</td><td><small>${esc(q.correct_answer)}</small></td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>`;
  },

  // 2. ONLINE TIMED EXAMINATION SYSTEM
  renderOnlineExam() {
    const { esc } = window.EC;
    const h = this.hub;
    if (this.activeOnlineExam) {
      const oe = this.activeOnlineExam.exam;
      const qs = this.activeOnlineExam.questions;
      const mins = Math.floor(this.timeLeft / 60), secs = this.timeLeft % 60;
      return `
        <div class="ec-card" style="border-color:var(--ec-navy)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
            <div><h3>${esc(oe.title)}</h3><small>${esc(oe.class_name)} — ${esc(oe.subject_name)}</small></div>
            <div class="badge badge-err" style="font-size:14px;padding:6px 12px" id="oeTimer">${mins}:${String(secs).padStart(2,'0')}</div>
          </div>
          <form id="oeAttemptForm" onsubmit="EduCoreAcademics.submitOnlineExam(event)">
            ${qs.map((q, idx) => {
              const opts = JSON.parse(q.options_json || '[]').filter(Boolean);
              return `<div style="border:1px solid var(--ec-border);padding:12px;border-radius:6px;margin-bottom:10px">
                <div><b>Q${idx + 1}.</b> ${esc(q.question_text)} <small>(${q.marks} marks)</small></div>
                ${opts.length ? opts.map(o => `<label class="chk" style="display:block;margin-top:6px"><input type="radio" name="ans_${q.id}" value="${esc(o)}"> ${esc(o)}</label>`).join('') : `<input name="ans_${q.id}" placeholder="Write your answer..." style="margin-top:8px">`}
              </div>`;
            }).join('')}
            <div style="display:flex;gap:8px"><button class="btn btn-primary" type="submit">Submit Exam</button><button type="button" class="btn btn-outline" onclick="EduCoreAcademics.cancelOnlineExam()">Exit</button></div>
          </form>
        </div>`;
    }

    return `
      <div class="ec-card">
        <h3>Create Online Timed Exam</h3>
        <form onsubmit="EduCoreAcademics.createOnlineExam(event)" style="margin-top:8px">
          <div class="ec-grid">
            <div><label>Title</label><input name="title" required placeholder="Online Science Quiz 1"></div>
            <div><label>Class</label><select name="className"><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option><option>Class 11</option></select></div>
            <div><label>Subject</label><input name="subjectName" required placeholder="Mathematics"></div>
            <div><label>Duration (Min)</label><input name="durationMin" type="number" value="15"></div>
            <div><label>Question Paper</label><select name="paperId">${h.papers.map(p=>`<option value="${p.id}">${esc(p.title)} (${p.total_marks}m)</option>`).join('')||'<option value="">Create a paper in Question Bank first</option>'}</select></div>
          </div>
          <label class="chk"><input type="checkbox" name="randomize" checked> Randomize Question Order</label>
          <div style="margin-top:8px"><button class="btn btn-primary btn-sm" type="submit">Publish Online Exam</button></div>
        </form>
      </div>
      <div class="ec-card">
        <h4>Active Online Exams</h4>
        <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Title</th><th>Class/Sub</th><th>Time</th><th>Action</th></tr></thead><tbody>
          ${h.onlineExams.map(oe => `<tr><td><b>${esc(oe.title)}</b></td><td>${esc(oe.class_name)} • ${esc(oe.subject_name)}</td><td>${oe.duration_min} min</td>
            <td><button class="btn btn-primary btn-sm" onclick="EduCoreAcademics.startOnlineExam('${oe.id}')">Start / Test Exam</button></td></tr>`).join('') || '<tr><td colspan="4">No online exams yet.</td></tr>'}
        </tbody></table></div>
      </div>
      <div class="ec-card">
        <h4>Exam Submission History & Scores</h4>
        <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Student</th><th>Score</th><th>Submitted</th></tr></thead><tbody>
          ${h.attempts.map(a => `<tr><td><b>${esc(a.student_name)}</b></td><td><span class="badge badge-ok">${a.score} / ${a.total_marks}</span></td><td>${esc(a.submitted_at)}</td></tr>`).join('') || '<tr><td colspan="3">No submissions yet.</td></tr>'}
        </tbody></table></div>
      </div>`;
  },

  // 3. DIGITAL LMS
  renderLMS() {
    const { esc } = window.EC;
    const h = this.hub;
    return `
      <div class="ec-grid">
        <div class="ec-card"><h4>Create Course</h4>
          <form onsubmit="EduCoreAcademics.addCourse(event)" style="margin-top:8px">
            <label>Course Title</label><input name="title" required placeholder="SSC Physics Mastery">
            <div class="ec-grid" style="margin-top:6px">
              <div><label>Class</label><input name="className" value="Class 9" required></div>
              <div><label>Subject</label><input name="subjectName" required></div>
            </div>
            <label>Teacher Name</label><input name="teacherName" required>
            <button class="btn btn-primary btn-sm" style="margin-top:8px">Create Course</button>
          </form>
        </div>
        <div class="ec-card"><h4>Add Video / PDF / Live Class</h4>
          <form onsubmit="EduCoreAcademics.addMaterial(event)" style="margin-top:8px">
            <label>Course</label><select name="courseId">${h.courses.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join('')||'<option value="">Create course first</option>'}</select>
            <div class="ec-grid" style="margin-top:6px">
              <div><label>Type</label><select name="materialType"><option>Video Lesson</option><option>PDF Note</option><option>Digital Book</option><option>Live Class</option></select></div>
              <div><label>Chapter</label><input name="chapter" placeholder="Ch 1"></div>
            </div>
            <label>Title</label><input name="title" required>
            <label style="margin-top:6px">Video/PDF/Meet URL or Note</label><input name="urlOrContent" required>
            <button class="btn btn-outline btn-sm" style="margin-top:8px">Add Material</button>
          </form>
        </div>
      </div>

      <div class="ec-card"><h4>Create Assignment</h4>
        <form onsubmit="EduCoreAcademics.addAssignment(event)" class="ec-grid" style="margin-top:8px">
          <div><label>Course</label><select name="courseId">${h.courses.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select></div>
          <div><label>Class</label><input name="className" value="Class 9" required></div>
          <div><label>Title</label><input name="title" required></div>
          <div><label>Due Date</label><input name="dueDate" type="date"></div>
          <div><label>Max Marks</label><input name="maxMarks" type="number" value="10"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-primary btn-sm" type="submit">Publish Assignment</button></div>
        </form>
      </div>

      <div class="ec-grid">
        <div class="ec-card"><h4>Learning Materials (${h.materials.length})</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Type</th><th>Title</th><th>Content/Link</th></tr></thead><tbody>
            ${h.materials.map(m => `<tr><td><span class="badge badge-ok">${esc(m.material_type)}</span></td><td><b>${esc(m.title)}</b> (${esc(m.chapter)})</td><td>${m.url_or_content.startsWith('http')?`<a target="_blank" href="${esc(m.url_or_content)}">Open ↗</a>`:esc(m.url_or_content)}</td></tr>`).join('')}
          </tbody></table></div>
        </div>
        <div class="ec-card"><h4>Assignments & Evaluation (${h.assignments.length})</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table><thead><tr><th>Assignment</th><th>Class</th><th>Due</th><th>Quick Submit Test</th></tr></thead><tbody>
            ${h.assignments.map(a => `<tr><td><b>${esc(a.title)}</b></td><td>${esc(a.class_name)}</td><td>${esc(a.due_date)}</td><td><button class="btn btn-outline btn-sm" onclick="EduCoreAcademics.submitAssignment('${a.id}')">Submit Work</button></td></tr>`).join('')}
          </tbody></table></div>
          <div class="ec-table-wrap" style="margin-top:10px"><table><thead><tr><th>Student</th><th>Answer</th><th>Score</th><th>Grade</th></tr></thead><tbody>
            ${h.submissions.map(sb => `<tr><td>${esc(sb.student_name)}</td><td>${esc(sb.answer_text)}</td><td>${sb.obtained_marks} (${esc(sb.status)})</td><td><button class="btn btn-success btn-sm" onclick="EduCoreAcademics.gradeSub('${sb.id}')">Evaluate</button></td></tr>`).join('')}
          </tbody></table></div>
        </div>
      </div>`;
  },

  // 4. CERTIFICATES & QR VERIFICATION
  renderCertificates() {
    const { S, esc } = window.EC;
    const h = this.hub;
    return `
      <div class="ec-card">
        <h3>Issue Official QR-Verified Certificate</h3>
        <form onsubmit="EduCoreAcademics.issueCert(event)" class="ec-grid" style="margin-top:8px">
          <div><label>Student</label><select name="studentId">${S.data.students.map(s=>`<option value="${s.id}">${esc(s.name)} (${esc(s.class_name)} #${s.roll})</option>`).join('')}</select></div>
          <div><label>Certificate Type</label><select name="certType"><option>Testimonial</option><option>Transfer Certificate</option><option>Character Certificate</option><option>Study Certificate</option><option>Bonafide Certificate</option></select></div>
          <div><label>Remarks / Session</label><input name="remarks" value="Session 2026 • Good Moral Character"></div>
          <div style="display:flex;align-items:end"><button class="btn btn-primary" type="submit">Issue Certificate</button></div>
        </form>
      </div>
      <div class="ec-table-wrap"><table><thead><tr><th>Cert Code</th><th>Type</th><th>Student</th><th>Class/Roll</th><th>Date</th><th>Actions</th></tr></thead><tbody>
        ${h.certificates.map(c => `<tr><td><b>${esc(c.cert_code)}</b></td><td>${esc(c.cert_type)}</td><td>${esc(c.student_name)}</td><td>${esc(c.class_name)} #${c.roll}</td><td>${esc(c.issue_date)}</td>
          <td style="display:flex;gap:4px"><button class="btn btn-outline btn-sm" onclick="EduCoreAcademics.printCert('${c.id}')">Print QR Cert</button><a class="btn btn-success btn-sm" target="_blank" href="/verify/${esc(c.cert_code)}">Verify ↗</a></td></tr>`).join('') || '<tr><td colspan="6">No certificates issued yet.</td></tr>'}
      </tbody></table></div>`;
  },

  toggleQ(id, ck) {
    if (ck && !this.selectedPaperQuestions.includes(id)) this.selectedPaperQuestions.push(id);
    if (!ck) this.selectedPaperQuestions = this.selectedPaperQuestions.filter(x => x !== id);
  },
  async addQuestion(e) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    await window.EC.api('/api/academics/questions', { method: 'POST', body: JSON.stringify({ ...f, options: [f.optA, f.optB, f.optC, f.optD].filter(Boolean) }) });
    this.hub = null; await this.ensureHub(); alert('Question saved!'); window.EC.renderApp();
  },
  async createPaper(e) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    await window.EC.api('/api/academics/papers', { method: 'POST', body: JSON.stringify({ ...f, questionIds: Number(f.autoCount) > 0 ? [] : this.selectedPaperQuestions }) });
    this.hub = null; await this.ensureHub(); alert('Question paper generated!'); window.EC.renderApp();
  },
  printPaper(paperId, showAnswers) {
    const { esc, S } = window.EC;
    const p = this.hub.papers.find(x => x.id === paperId); if (!p) return;
    const ids = JSON.parse(p.question_ids_json || '[]');
    const qs = this.hub.questions.filter(q => ids.includes(q.id));
    S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:740px;margin:auto">
      <div style="text-align:center;border-bottom:2px solid #0F2942;padding-bottom:8px;margin-bottom:14px">
        <h2 style="margin:0">${esc(S.data.tenant.name)}</h2><div><b>${esc(p.title)}</b> (${esc(p.class_name)} — ${esc(p.subject_name)})</div>
        <small>Time: ${p.duration_min} Minutes | Full Marks: ${p.total_marks} ${showAnswers ? '| ANSWER KEY' : ''}</small>
      </div>
      ${qs.map((q, i) => {
        const opts = JSON.parse(q.options_json || '[]').filter(Boolean);
        return `<div style="margin-bottom:12px"><b>${i+1}. ${esc(q.question_text)}</b> [${q.marks}]
          ${opts.length ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-left:16px;margin-top:4px">${opts.map((o,j)=>`<span>(${String.fromCharCode(97+j)}) ${esc(o)}</span>`).join('')}</div>` : ''}
          ${showAnswers ? `<div style="color:#047857;margin-left:16px;margin-top:2px"><b>Ans:</b> ${esc(q.correct_answer)}</div>` : ''}
        </div>`;
      }).join('')}
    </div>`;
    window.EC.renderApp();
  },
  async createOnlineExam(e) {
    e.preventDefault(); const fd = new FormData(e.target); const p = this.hub.papers.find(x => x.id === fd.get('paperId'));
    await window.EC.api('/api/academics/online-exams', { method: 'POST', body: JSON.stringify({ title: fd.get('title'), className: fd.get('className'), subjectName: fd.get('subjectName'), durationMin: fd.get('durationMin'), randomize: fd.has('randomize'), questionIds: p ? JSON.parse(p.question_ids_json) : [] }) });
    this.hub = null; await this.ensureHub(); window.EC.renderApp();
  },
  startOnlineExam(id) {
    const oe = this.hub.onlineExams.find(x => x.id === id); if (!oe) return;
    const ids = JSON.parse(oe.question_ids_json || '[]');
    let qs = this.hub.questions.filter(q => ids.includes(q.id));
    if (oe.randomize) qs = [...qs].sort(() => Math.random() - 0.5);
    this.activeOnlineExam = { exam: oe, questions: qs };
    this.timeLeft = Number(oe.duration_min || 15) * 60;
    clearInterval(this.timerInt);
    this.timerInt = setInterval(() => {
      this.timeLeft--;
      const el = document.getElementById('oeTimer');
      if (el) el.textContent = `${Math.floor(this.timeLeft / 60)}:${String(this.timeLeft % 60).padStart(2, '0')}`;
      if (this.timeLeft <= 0) { clearInterval(this.timerInt); document.getElementById('oeAttemptForm')?.requestSubmit(); }
    }, 1000);
    window.EC.renderApp();
  },
  cancelOnlineExam() { clearInterval(this.timerInt); this.activeOnlineExam = null; window.EC.renderApp(); },
  async submitOnlineExam(e) {
    e.preventDefault(); clearInterval(this.timerInt);
    const fd = new FormData(e.target), answers = {};
    for (const q of this.activeOnlineExam.questions) answers[q.id] = fd.get('ans_' + q.id) || '';
    const res = await window.EC.api(`/api/academics/online-exams/${this.activeOnlineExam.exam.id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) });
    this.activeOnlineExam = null; this.hub = null; await this.ensureHub();
    alert(`Exam Submitted! Auto Score: ${res.score} / ${res.total}`); window.EC.renderApp();
  },
  async addCourse(e){e.preventDefault();await window.EC.api('/api/academics/lms/courses',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});this.hub=null;await this.ensureHub();window.EC.renderApp();},
  async addMaterial(e){e.preventDefault();await window.EC.api('/api/academics/lms/materials',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});this.hub=null;await this.ensureHub();window.EC.renderApp();},
  async addAssignment(e){e.preventDefault();await window.EC.api('/api/academics/lms/assignments',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});this.hub=null;await this.ensureHub();window.EC.renderApp();},
  async submitAssignment(id){const answerText=prompt('Enter your answer / submission link:');if(!answerText)return;await window.EC.api('/api/academics/lms/submit',{method:'POST',body:JSON.stringify({assignmentId:id,answerText})});this.hub=null;await this.ensureHub();window.EC.renderApp();},
  async gradeSub(id){const marks=prompt('Enter marks:');if(marks===null)return;await window.EC.api('/api/academics/lms/grade/'+id,{method:'PATCH',body:JSON.stringify({marks:Number(marks),feedback:'Checked'})});this.hub=null;await this.ensureHub();window.EC.renderApp();},
  async issueCert(e){e.preventDefault();const fd=new FormData(e.target),st=window.EC.S.data.students.find(x=>x.id===fd.get('studentId'));if(!st)return;await window.EC.api('/api/academics/certificates',{method:'POST',body:JSON.stringify({certType:fd.get('certType'),studentId:st.id,studentUid:st.student_uid,studentName:st.name,className:st.class_name,roll:st.roll,extra:{remarks:fd.get('remarks')}})});this.hub=null;await this.ensureHub();alert('Certificate Issued!');window.EC.renderApp();},
  printCert(id){const{S,esc}=window.EC,c=this.hub.certificates.find(x=>x.id===id);if(!c)return;const t=S.data.tenant,ex=JSON.parse(c.extra_json||'{}'),verifyUrl=location.origin+'/verify/'+c.cert_code,qr=`https://api.qrserver.com/v1/create-qr-code/?size=85x85&data=${encodeURIComponent(verifyUrl)}`;S.printHtml=`<div id="printZone" class="print-sheet" style="max-width:740px;margin:auto;padding:34px;border:3px double #0F2942"><div style="display:flex;justify-content:space-between;align-items:center"><img src="/logo.svg" style="width:58px"><div style="text-align:center"><h2 style="margin:0;color:#0F2942">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} | ${esc(t.address||'')}</small><h3 style="margin-top:8px;text-decoration:underline">${esc(c.cert_type.toUpperCase())}</h3></div><img src="${qr}" style="width:72px"></div><p style="margin-top:24px;font-size:15px;line-height:1.9">This is to certify that <b>${esc(c.student_name)}</b> (Student ID: <b>${esc(c.student_uid)}</b>), reading in <b>${esc(c.class_name)}</b>, Roll No: <b>${c.roll}</b>, is a bonafide student of this institution. ${esc(ex.remarks||'')}</p><div style="margin-top:46px;display:flex;justify-content:space-between"><span>Certificate No: <b>${esc(c.cert_code)}</b><br>Issue Date: ${esc(c.issue_date)}</span><span style="text-align:center">_______________________<br><b>Principal / Headmaster</b></span></div></div>`;window.EC.renderApp();}
};
