window.EduCorePortals = {
  data: null,
  linksData: null,
  loadedKey: '',
  loading: false,
  subTab: 'overview',
  previewStudentId: '',

  currentKey() {
    const { S } = window.EC;
    return `${S.data?.tenant?.id || ''}::${S.user?.id || S.user?.userId || ''}::${this.previewStudentId}`;
  },

  async ensureData(force = false) {
    const key = this.currentKey();
    if (!force && this.data && this.loadedKey === key) return;
    if (this.loading) return;
    this.loading = true;
    try {
      const q = this.previewStudentId ? `?studentId=${encodeURIComponent(this.previewStudentId)}` : '';
      const role = window.EC.S.user?.role || '';
      if (role === 'student' && !this.previewStudentId) {
        this.data = await window.EC.api('/api/portals/student/dashboard');
        this.loadedKey = key;
        return;
      }
      const isAdm = ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(role);
      const reqs = [window.EC.api('/api/portals/me' + q)];
      if (isAdm) reqs.push(window.EC.api('/api/portals/links'));
      const [me, links] = await Promise.all(reqs);
      this.data = me;
      if (links) this.linksData = links;
      this.loadedKey = key;
    } finally {
      this.loading = false;
    }
  },

  render() {
    const { S } = window.EC;
    const role = S.user?.role || '';
    const isAdm = ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(role);
    if (!this.data || this.loadedKey !== this.currentKey()) {
      this.ensureData().then(() => window.EC.renderApp());
      return '<div class="ec-card">Loading Portal...</div>';
    }
    if (isAdm) return this.renderAdminPortalManager();
    if (role === 'student' && !this.previewStudentId) return this.renderStudentSelfPortal(this.data);
    if (role === 'student' || role === 'parent') return this.renderStudentParentPortal(this.data);
  },

  async saveStudentProfile(e) {
    e.preventDefault();
    const f = e.target;
    try {
      await window.EC.api('/api/portals/student/profile', {
        method: 'POST',
        body: JSON.stringify({
          father_name: f.father_name.value,
          mother_name: f.mother_name.value,
          blood_group: f.blood_group.value,
          present_address: f.present_address.value
        })
      });
      window.EC.toast('Profile saved and locked!');
      await this.ensureData(true);
      window.EC.renderApp();
    } catch (err) {
      window.EC.toast(err.message, 'err');
    }
  },

  renderStudentSelfPortal(d) {
    const { esc, tr } = window.EC;
    const s = d?.student || {}, notices = d?.notices || [], exams = d?.exams || [], results = d?.results || [];
    const locked = Number(s.profile_locked) === 1;
    return `
      <div class="ec-card" style="border-top:3px solid var(--ec-navy)">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h3>${esc(s.name || 'Student')}</h3>
            <small style="color:var(--ec-muted)">ID: <b>${esc(s.student_uid || '-')}</b> • Class: <b>${esc(s.class_name || '-')}</b> • Roll: <b>${esc(s.roll || '-')}</b> • Session: <b>${esc(s.session_year || '-')}</b></small>
          </div>
          <span class="badge ${locked ? 'badge-warn' : 'badge-ok'}">${locked ? tr('Profile Locked', 'প্রোফাইল লক করা') : tr('Editable Once', '১-বার এডিটযোগ্য')}</span>
        </div>
      </div>

      <div class="ec-card">
        <h3>${tr('My Profile', 'আমার প্রোফাইল')}</h3>
        ${locked ? `
          <div class="ec-grid" style="margin-top:10px">
            <div><label>Father's Name</label><b>${esc(s.father_name || '-')}</b></div>
            <div><label>Mother's Name</label><b>${esc(s.mother_name || '-')}</b></div>
            <div><label>Blood Group</label><b>${esc(s.blood_group || '-')}</b></div>
            <div><label>Mobile</label><b>${esc(s.guardian_phone || '-')}</b></div>
            <div><label>Address</label><b>${esc(s.present_address || '-')}</b></div>
          </div>
          <p style="margin-top:10px;font-size:12px;color:var(--ec-muted)">${tr('Your profile is locked. Contact the Principal to unlock if changes are needed.', 'আপনার প্রোফাইল লক করা আছে। পরিবর্তনের প্রয়োজন হলে প্রিন্সিপালের সাথে যোগাযোগ করুন।')}</p>
        ` : `
          <form onsubmit="EduCorePortals.saveStudentProfile(event)" style="margin-top:10px">
            <div class="ec-grid">
              <div><label>Father's Name</label><input name="father_name" value="${esc(s.father_name || '')}" required></div>
              <div><label>Mother's Name</label><input name="mother_name" value="${esc(s.mother_name || '')}" required></div>
              <div><label>Blood Group</label><input name="blood_group" value="${esc(s.blood_group || '')}" placeholder="O+"></div>
              <div><label>Address</label><input name="present_address" value="${esc(s.present_address || '')}" required></div>
            </div>
            <button class="btn btn-primary btn-sm">${tr('Save & Lock Profile', 'সেভ ও লক করুন')}</button>
          </form>
        `}
      </div>

      <div class="ec-card">
        <h3>${tr('Published Exam Results', 'প্রকাশিত পরীক্ষার ফলাফল')}</h3>
        ${results.length ? `
          <div class="ec-table-wrap" style="margin-top:10px">
            <table>
              <thead><tr><th>Exam</th><th>Subject</th><th>Marks</th><th>Grade / GPA</th></tr></thead>
              <tbody>
                ${results.map(r => {
                  const ex = exams.find(e => e.id === r.exam_id);
                  return `<tr><td><b>${esc(ex?.exam_name || 'Exam')}</b></td><td>${esc(r.subject_name || r.subject || '-')}</td><td><b>${esc(r.obtained_marks ?? r.total_marks ?? '-')}</b></td><td>${esc(r.grade || '-')} ${r.gpa ? '(' + esc(r.gpa) + ')' : ''}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `<p style="margin-top:8px;color:var(--ec-muted)">${tr('No published results available yet.', 'এখনও কোনো ফলাফল প্রকাশিত হয়নি।')}</p>`}
      </div>

      <div class="ec-card">
        <h3>${tr('Notices & News', 'নোটিশ ও নিউজ')}</h3>
        ${notices.length ? `
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
            ${notices.map(n => `
              <div style="padding:10px 12px;border:1px solid var(--ec-border);border-radius:6px;background:#FAF8FB">
                <div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(n.title)}</b><small style="color:var(--ec-muted)">${esc(n.published_date || '')}</small></div>
                ${n.image_data && String(n.image_data).startsWith('data:image/') ? `<img src="${esc(n.image_data)}" loading="lazy" style="max-width:360px;width:100%;max-height:180px;object-fit:cover;border-radius:6px;margin-top:8px">` : ''}
              </div>
            `).join('')}
          </div>
        ` : `<p style="margin-top:8px;color:var(--ec-muted)">${tr('No notices published yet.', 'এখনও কোনো নোটিশ প্রকাশিত হয়নি।')}</p>`}
      </div>
    `;
    if (role === 'student' || role === 'parent') return this.renderStudentParentPortal(this.data);
    return this.renderTeacherPortal(this.data);
  },

  renderStudentParentPortal(p) {
    const { esc, S } = window.EC;
    const tName = S.data?.tenant?.name || 'School Portal';
    if (!p.linked || !p.student) {
      return `
        <div class="ec-card" style="max-width:480px;margin:20px auto">
          <h3>Link Student Profile</h3>
          <p style="color:var(--ec-muted);margin:6px 0 12px">Enter the Student ID and Guardian Mobile Number registered at <b>${esc(tName)}</b> to access attendance, results, homework & fees.</p>
          <form onsubmit="EduCorePortals.selfLink(event)">
            <label>Student ID (e.g. STD-12345)</label>
            <input name="studentUid" required placeholder="STD-...">
            <label style="margin-top:8px">Guardian Mobile Number</label>
            <input name="guardianPhone" required placeholder="017...">
            <button class="btn btn-primary" style="margin-top:12px;width:100%">Verify & Link Profile</button>
          </form>
        </div>`;
    }

    const st = p.student;
    const presentCnt = p.attendance.filter(a => a.status === 'Present').length;
    const attPct = p.attendance.length ? Math.round((presentCnt / p.attendance.length) * 100) : 0;
    const totalPaid = p.fees.reduce((a, b) => a + Number(b.amount || 0), 0);
    const activeBooks = p.libraryIssues.filter(i => i.status === 'Issued').length;

    const tabs = [
      ['overview', 'Overview & Notices'],
      ['academics', 'Routine, Diary & LMS'],
      ['results', 'Exam Results & Certificates'],
      ['campus', 'Fees, Library, Transport & Hostel']
    ];

    return `
      <div class="ec-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;background:#EFF6FF;border-color:#BFDBFE">
        <div>
          <h3 style="color:var(--ec-navy)">${esc(st.name)} <span class="badge badge-ok">${esc(st.student_uid)}</span></h3>
          <div style="font-size:12.5px;color:var(--ec-muted)">${esc(st.class_name)} (${esc(st.section)}) • Roll #${st.roll} • Group: ${esc(st.group_name || 'General')}</div>
        </div>
        <div style="font-size:12px;text-align:right">
          <div>Guardian: <b>${esc(st.guardian_phone)}</b></div>
          <div>${p.transport ? `<span class="badge badge-ok">Bus: ${esc(p.transport.route_name)}</span>` : ''} ${p.hostel ? `<span class="badge badge-ok">Hostel: ${esc(p.hostel.hostel_name)} #${esc(p.hostel.room_no)}</span>` : ''}</div>
        </div>
      </div>

      <div class="tabs-bar">
        ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.subTab === k ? 'btn-primary' : 'btn-outline'}" onclick="EduCorePortals.subTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
      </div>

      ${this.subTab === 'overview' ? `
        <div class="ec-kpi-grid">
          <div class="ec-card"><div class="ec-kpi-label">Attendance Rate</div><div class="ec-kpi-val">${attPct}%</div><div class="ec-kpi-sub">${presentCnt} Present / ${p.attendance.length} Days</div></div>
          <div class="ec-card"><div class="ec-kpi-label">Published Results</div><div class="ec-kpi-val">${p.results.length}</div><div class="ec-kpi-sub">Subjects Evaluated</div></div>
          <div class="ec-card"><div class="ec-kpi-label">Fees Paid</div><div class="ec-kpi-val">৳${totalPaid.toLocaleString()}</div><div class="ec-kpi-sub">${p.fees.length} Receipts</div></div>
          <div class="ec-card"><div class="ec-kpi-label">Library Books</div><div class="ec-kpi-val">${activeBooks}</div><div class="ec-kpi-sub">Currently Borrowed</div></div>
        </div>
        <div class="ec-grid">
          <div class="ec-card">
            <h4>School Notices</h4>
            <div style="margin-top:8px">${p.notices.map(n => `<div style="padding:6px 0;border-bottom:1px solid #F1F5F9"><small>[${esc(n.published_date)}]</small> <b>${esc(n.title)}</b></div>`).join('') || '<p>No notices.</p>'}</div>
          </div>
          <div class="ec-card">
            <h4>Recent Attendance</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table>
              <thead><tr><th>Date</th><th>Status</th></tr></thead>
              <tbody>${p.attendance.slice(0, 12).map(a => `<tr><td>${esc(a.att_date)}</td><td><span class="badge ${a.status === 'Present' ? 'badge-ok' : 'badge-err'}">${esc(a.status)}</span></td></tr>`).join('') || '<tr><td colspan="2">No records yet.</td></tr>'}</tbody>
            </table></div>
          </div>
        </div>
      ` : ''}

      ${this.subTab === 'academics' ? `
        <div class="ec-grid">
          <div class="ec-card">
            <h4>Class Routine (${esc(st.class_name)})</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table>
              <thead><tr><th>Day</th><th>Time</th><th>Subject</th><th>Teacher</th></tr></thead>
              <tbody>${p.routines.map(r => `<tr><td>${esc(r.day_name)}</td><td>${esc(r.time_slot)}</td><td><b>${esc(r.subject)}</b></td><td>${esc(r.teacher_name)}</td></tr>`).join('') || '<tr><td colspan="4">No routine set.</td></tr>'}</tbody>
            </table></div>
          </div>
          <div class="ec-card">
            <h4>Digital Diary / Homework</h4>
            <div style="margin-top:8px">${p.diaries.map(d => `<div style="padding:7px 0;border-bottom:1px solid #F1F5F9"><small>[${esc(d.diary_date)}]</small> <b>${esc(d.subject)}:</b> ${esc(d.homework)}</div>`).join('') || '<p>No homework posted.</p>'}</div>
          </div>
        </div>
        <div class="ec-card">
          <h4>LMS Assignments</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Title</th><th>Due Date</th><th>Max Marks</th><th>Submission</th></tr></thead>
            <tbody>${p.assignments.map(a => {
              const sub = p.submissions.find(s => s.assignment_id === a.id);
              return `<tr>
                <td><b>${esc(a.title)}</b><br><small>${esc(a.description || '')}</small></td>
                <td>${esc(a.due_date || '-')}</td>
                <td>${a.max_marks}</td>
                <td>${sub ? `<span class="badge badge-ok">${esc(sub.status)} (${sub.obtained_marks}/${a.max_marks})</span>` : `<button class="btn btn-primary btn-sm" onclick="EduCorePortals.submitAssign('${a.id}')">Submit Answer</button>`}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="4">No assignments for your class.</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}

      ${this.subTab === 'results' ? `
        <div class="ec-card">
          <h4>Published Examination Results</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Exam</th><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th><th>Status</th></tr></thead>
            <tbody>${p.results.map(r => `<tr>
              <td><b>${esc(r.exam_name)}</b></td>
              <td>${esc(r.subject_name)}</td>
              <td><b>${r.total_obtained}</b> / ${r.total_full}</td>
              <td><span class="badge ${r.result_status === 'Pass' ? 'badge-ok' : 'badge-err'}">${esc(r.grade)}</span></td>
              <td>${Number(r.gpa || 0).toFixed(2)}</td>
              <td>${esc(r.fail_reason || r.result_status)}</td>
            </tr>`).join('') || '<tr><td colspan="6">No published exam results yet.</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="ec-card">
          <h4>My Verified Certificates</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Code</th><th>Type</th><th>Issue Date</th><th>Verify</th></tr></thead>
            <tbody>${p.certificates.map(c => `<tr><td><b>${esc(c.cert_code)}</b></td><td>${esc(c.cert_type)}</td><td>${esc(c.issue_date)}</td><td><a class="btn btn-outline btn-sm" target="_blank" href="/verify/${esc(c.cert_code)}">Open ↗</a></td></tr>`).join('') || '<tr><td colspan="4">No certificates issued.</td></tr>'}</tbody>
          </table></div>
        </div>
      ` : ''}

      ${this.subTab === 'campus' ? `
        <div class="ec-card">
          <h4>Fee Payment History</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Receipt</th><th>Purpose</th><th>Method</th><th>Amount</th></tr></thead>
            <tbody>${p.fees.map(f => `<tr><td><b>${esc(f.receipt_no)}</b></td><td>${esc(f.fee_month)}</td><td>${esc(f.payment_method)}</td><td><b>৳${f.amount}</b></td></tr>`).join('') || '<tr><td colspan="4">No fee receipts found.</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="ec-grid">
          <div class="ec-card">
            <h4>Library Borrowed Books</h4>
            <div class="ec-table-wrap" style="margin-top:8px"><table>
              <thead><tr><th>Book</th><th>Due</th><th>Status</th><th>Fine</th></tr></thead>
              <tbody>${p.libraryIssues.map(i => `<tr><td><b>${esc(i.book_title)}</b></td><td>${esc(i.due_date)}</td><td><span class="badge ${i.status === 'Returned' ? 'badge-ok' : 'badge-warn'}">${esc(i.status)}</span></td><td>৳${i.fine_amount || 0}</td></tr>`).join('') || '<tr><td colspan="4">No books borrowed.</td></tr>'}</tbody>
            </table></div>
          </div>
          <div class="ec-card">
            <h4>Transport & Hostel Allocation</h4>
            <p style="margin-top:8px"><b>Transport:</b> ${p.transport ? `${esc(p.transport.route_name)} • Stop: ${esc(p.transport.pickup_stop)} (৳${p.transport.monthly_fee}/mo)` : 'Not Assigned'}</p>
            <p style="margin-top:8px"><b>Hostel:</b> ${p.hostel ? `${esc(p.hostel.hostel_name)} • Room ${esc(p.hostel.room_no)} Bed ${esc(p.hostel.bed_no || '-')} (৳${p.hostel.monthly_fee}/mo)` : 'Not Assigned'}</p>
          </div>
        </div>
      ` : ''}
    `;
  },

  renderTeacherPortal(p) {
    const { S, esc } = window.EC;
    const d = S.data;
    const routines = p.myRoutines?.length ? p.myRoutines : p.routines;
    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Welcome Teacher</div><div class="ec-kpi-val" style="font-size:17px">${esc(p.teacherName || S.user.name)}</div><div class="ec-kpi-sub">${esc(d.tenant.name)}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Total Students</div><div class="ec-kpi-val">${d.students.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Scheduled Classes</div><div class="ec-kpi-val">${routines.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Active Exams</div><div class="ec-kpi-val">${p.exams.length}</div></div>
      </div>

      <div class="ec-card">
        <h3>Quick Teacher Actions</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn-primary btn-sm" onclick="window.EC.S.tab='attendance';window.EC.renderApp()">Take Daily Attendance</button>
          <button class="btn btn-outline btn-sm" onclick="window.EC.S.tab='diary';window.EC.renderApp()">Post Digital Diary / Homework</button>
          <button class="btn btn-outline btn-sm" onclick="window.EC.S.tab='exams';window.EC.renderApp()">Enter Exam Marks</button>
          <button class="btn btn-outline btn-sm" onclick="window.EC.S.tab='qbank';window.EC.renderApp()">Question Bank & Papers</button>
          <button class="btn btn-outline btn-sm" onclick="window.EC.S.tab='lms';window.EC.renderApp()">Digital LMS & Grading</button>
        </div>
      </div>

      <div class="ec-grid">
        <div class="ec-card">
          <h4>Class Routine</h4>
          <div class="ec-table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>Class</th><th>Day</th><th>Time</th><th>Subject</th><th>Teacher</th></tr></thead>
            <tbody>${routines.map(r => `<tr><td>${esc(r.class_name)}</td><td>${esc(r.day_name)}</td><td>${esc(r.time_slot)}</td><td><b>${esc(r.subject)}</b></td><td>${esc(r.teacher_name)}</td></tr>`).join('') || '<tr><td colspan="5">No routine assigned.</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="ec-card">
          <h4>Latest Notices & Homework</h4>
          <div style="margin-top:8px">${p.notices.slice(0, 5).map(n => `<div style="padding:5px 0;border-bottom:1px solid #F1F5F9"><small>[${esc(n.published_date)}]</small> <b>${esc(n.title)}</b></div>`).join('') || '<p>No notices.</p>'}</div>
          <h4 style="margin-top:12px">Recent Homework</h4>
          <div style="margin-top:6px">${p.diaries.slice(0, 5).map(x => `<div style="padding:5px 0;border-bottom:1px solid #F1F5F9"><b>${esc(x.class_name)} (${esc(x.subject)}):</b> ${esc(x.homework)}</div>`).join('') || '<p>None.</p>'}</div>
        </div>
      </div>
    `;
  },

  renderAdminPortalManager() {
    const { S, esc } = window.EC;
    const stds = S.data?.students || [];
    const users = this.linksData?.users || [];
    const links = this.linksData?.links || [];
    const stdOpts = stds.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.student_uid)} • ${esc(s.class_name)} #${s.roll})</option>`).join('');

    return `
      <div class="ec-grid">
        <div class="ec-card">
          <h3>Create Student / Parent / Teacher Login</h3>
          <form onsubmit="EduCorePortals.createLogin(event)" style="margin-top:8px">
            <label>Portal Role</label>
            <select name="role" onchange="document.getElementById('epStdWrap').style.display=this.value==='teacher'?'none':'block'">
              <option value="student">Student</option>
              <option value="parent">Parent / Guardian</option>
              <option value="teacher">Teacher</option>
            </select>
            <div id="epStdWrap" style="margin-top:6px">
              <label>Link to Student</label>
              <select name="studentId"><option value="">-- Select Student --</option>${stdOpts}</select>
            </div>
            <label style="margin-top:6px">Full Name (optional for Student/Parent)</label>
            <input name="name" placeholder="Auto-filled if student selected">
            <label style="margin-top:6px">Login Email</label>
            <input name="email" type="email" required placeholder="student1@school.com">
            <label style="margin-top:6px">Password (6+ chars)</label>
            <input name="password" type="password" required minlength="6">
            <button class="btn btn-primary" style="margin-top:10px;width:100%">Create & Link Portal Account</button>
          </form>
        </div>

        <div class="ec-card">
          <h3>Link Existing User to Student</h3>
          <form onsubmit="EduCorePortals.linkUser(event)" style="margin-top:8px">
            <label>User Account</label>
            <select name="userId" required>
              ${users.filter(u => ['student', 'parent', 'teacher'].includes(u.role)).map(u => `<option value="${u.id}">${esc(u.name)} (${esc(u.role)} • ${esc(u.email)})</option>`).join('') || '<option value="">No portal users yet</option>'}
            </select>
            <label style="margin-top:6px">Student Record</label>
            <select name="studentId" required><option value="">-- Select Student --</option>${stdOpts}</select>
            <button class="btn btn-outline" style="margin-top:10px;width:100%">Save Link</button>
          </form>

          <hr style="margin:14px 0;border:none;border-top:1px solid var(--ec-border)">
          <h4>Preview Student / Parent Portal</h4>
          <div style="display:flex;gap:8px;margin-top:8px">
            <select id="epPreviewSel"><option value="">-- Pick Student to Preview --</option>${stdOpts}</select>
            <button class="btn btn-primary btn-sm" onclick="EduCorePortals.previewStudentId=document.getElementById('epPreviewSel').value;EduCorePortals.ensureData(true).then(()=>window.EC.renderApp())">Preview</button>
          </div>
        </div>
      </div>

      ${this.previewStudentId && this.data ? `<div class="ec-card" style="border:2px solid var(--ec-teal)"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><b>Live Student Portal Preview</b><button class="btn btn-danger btn-sm" onclick="EduCorePortals.previewStudentId='';EduCorePortals.ensureData(true).then(()=>window.EC.renderApp())">Close Preview</button></div>${this.renderStudentParentPortal(this.data)}</div>` : ''}

      <div class="ec-card">
        <h3>Portal Accounts & Linked Profiles</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Linked Student / Class</th></tr></thead>
          <tbody>${users.map(u => {
            const lk = links.find(l => l.user_id === u.id);
            return `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td><span class="badge badge-ok">${esc(u.role)}</span></td><td>${lk?.student_uid ? `${esc(lk.student_uid)} (${esc(lk.class_name)})` : (lk?.class_name || '-')}</td></tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>
    `;
  },

  async createLogin(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/portals/create-login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      alert('Portal login created & linked!');
      await this.ensureData(true);
      await window.EC.refreshData();
    } catch (err) { alert(err.message); }
  },

  async linkUser(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const uid = fd.get('userId');
    const usr = (this.linksData?.users || []).find(u => u.id === uid);
    await window.EC.api('/api/portals/link', { method: 'POST', body: JSON.stringify({ userId: uid, role: usr?.role || 'student', studentId: fd.get('studentId') }) });
    alert('Linked!');
    await this.ensureData(true);
    window.EC.renderApp();
  },

  async selfLink(e) {
    e.preventDefault();
    try {
      await window.EC.api('/api/portals/link', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      await this.ensureData(true);
      window.EC.renderApp();
    } catch (err) { alert(err.message); }
  },

  async submitAssign(assignmentId) {
    const answerText = prompt('Write your answer or paste Google Drive / document link:');
    if (!answerText) return;
    await window.EC.api('/api/academics/lms/submit', { method: 'POST', body: JSON.stringify({ assignmentId, answerText }) });
    alert('Assignment submitted!');
    await this.ensureData(true);
    window.EC.renderApp();
  }
};
