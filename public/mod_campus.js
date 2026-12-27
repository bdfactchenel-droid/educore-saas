window.EduCoreCampus = {
  hub: null,
  loadedTenantId: null,
  loading: false,
  searchBook: '',

  async ensureHub() {
    const tid = window.EC.S.data?.tenant?.id || '';
    if (this.hub && this.loadedTenantId === tid) return;
    if (this.loading) return;
    this.loading = true;
    try {
      this.hub = await window.EC.api('/api/campus/hub');
      this.loadedTenantId = tid;
    } finally {
      this.loading = false;
    }
  },

  render(tab) {
    const tid = window.EC.S.data?.tenant?.id || '';
    if (!this.hub || this.loadedTenantId !== tid) {
      this.ensureHub().then(() => window.EC.renderApp());
      return '<div class="ec-card">Loading Campus Operations (Library, Transport, Hostel)...</div>';
    }
    if (tab === 'library') return this.renderLibrary();
    if (tab === 'transport') return this.renderTransport();
    if (tab === 'hostel') return this.renderHostel();
    return '';
  },

  studentOptions() {
    const stds = window.EC.S.data?.students || [];
    const { esc } = window.EC;
    return stds.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.student_uid)} • ${esc(s.class_name)} #${s.roll})</option>`).join('');
  },

  pickStudent(id) {
    const stds = window.EC.S.data?.students || [];
    return stds.find(s => s.id === id) || null;
  },

  // ---------- LIBRARY ----------
  renderLibrary() {
    const { esc } = window.EC;
    const h = this.hub;
    const today = new Date().toISOString().slice(0, 10);
    const totalCopies = h.books.reduce((a, b) => a + Number(b.total_copies || 0), 0);
    const availCopies = h.books.reduce((a, b) => a + Number(b.available_copies || 0), 0);
    const issuedList = h.issues.filter(i => i.status === 'Issued');
    const overdueCount = issuedList.filter(i => i.due_date < today).length;
    const q = this.searchBook.toLowerCase();
    const filteredBooks = h.books.filter(b => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || (b.isbn || '').toLowerCase().includes(q));
    const defaultDue = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Book Titles</div><div class="ec-kpi-val">${h.books.length}</div><div class="ec-kpi-sub">Total Copies: ${totalCopies}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Available on Shelf</div><div class="ec-kpi-val">${availCopies}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Currently Issued</div><div class="ec-kpi-val">${issuedList.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Overdue Books</div><div class="ec-kpi-val" style="color:${overdueCount ? 'var(--ec-danger)' : 'var(--ec-navy)'}">${overdueCount}</div></div>
      </div>

      <div class="ec-grid">
        <div class="ec-card">
          <h3>Issue Book to Student</h3>
          <form onsubmit="EduCoreCampus.issueBook(event)" style="margin-top:8px">
            <label>Book</label>
            <select name="bookId" required>
              ${h.books.filter(b => Number(b.available_copies) > 0).map(b => `<option value="${b.id}">${esc(b.title)} (Avail: ${b.available_copies})</option>`).join('') || '<option value="">No available books</option>'}
            </select>
            <label style="margin-top:6px">Select Student</label>
            <select name="studentId" required>
              <option value="">-- Choose Student --</option>
              ${this.studentOptions()}
            </select>
            <label style="margin-top:6px">Due Date</label>
            <input type="date" name="dueDate" value="${defaultDue}" required>
            <button class="btn btn-primary" style="margin-top:10px;width:100%">Issue Book</button>
          </form>
        </div>

        <div class="ec-card">
          <h3>Add New Book to Catalog</h3>
          <form onsubmit="EduCoreCampus.addBook(event)" style="margin-top:8px">
            <div class="ec-grid">
              <div><label>Book Title</label><input name="title" required placeholder="Physics 1st Paper"></div>
              <div><label>Author</label><input name="author" placeholder="Dr. Shahjahan Tapan"></div>
              <div><label>ISBN / Code</label><input name="isbn" placeholder="978-..."></div>
              <div><label>Category</label><select name="category"><option>Academic</option><option>Reference</option><option>Literature</option><option>Science</option><option>Magazine</option></select></div>
              <div><label>Shelf No</label><input name="shelf" placeholder="A-12"></div>
              <div><label>Copies</label><input name="totalCopies" type="number" min="1" value="5" required></div>
            </div>
            <button class="btn btn-outline" style="width:100%">+ Add Book</button>
          </form>
        </div>
      </div>

      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <h3>Library Book Catalog</h3>
          <input style="max-width:250px" placeholder="Search title, author, ISBN..." value="${esc(this.searchBook)}" oninput="EduCoreCampus.searchBook=this.value;window.EC.renderApp()">
        </div>
        <div class="ec-table-wrap"><table>
          <thead><tr><th>Title</th><th>Author</th><th>Category</th><th>Shelf</th><th>Available / Total</th><th>Action</th></tr></thead>
          <tbody>${filteredBooks.map(b => `<tr>
            <td><b>${esc(b.title)}</b><br><small>${esc(b.isbn || '-')}</small></td>
            <td>${esc(b.author || '-')}</td>
            <td>${esc(b.category)}</td>
            <td>${esc(b.shelf || '-')}</td>
            <td><span class="badge ${b.available_copies > 0 ? 'badge-ok' : 'badge-err'}">${b.available_copies} / ${b.total_copies}</span></td>
            <td><button class="btn btn-danger btn-sm" onclick="EduCoreCampus.delBook('${b.id}')">Del</button></td>
          </tr>`).join('') || '<tr><td colspan="6">No books added yet.</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="ec-card">
        <h3>Book Circulation & Returns</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Book</th><th>Student</th><th>Issued</th><th>Due Date</th><th>Status</th><th>Fine</th><th>Action</th></tr></thead>
          <tbody>${h.issues.map(i => {
            const overdue = i.status === 'Issued' && i.due_date < today;
            return `<tr>
              <td><b>${esc(i.book_title)}</b></td>
              <td>${esc(i.student_name)}<br><small>${esc(i.student_uid)}</small></td>
              <td>${esc(i.issue_date)}</td>
              <td style="${overdue ? 'color:var(--ec-danger);font-weight:700' : ''}">${esc(i.due_date)}</td>
              <td><span class="badge ${i.status === 'Returned' ? 'badge-ok' : overdue ? 'badge-err' : 'badge-warn'}">${overdue ? 'Overdue' : esc(i.status)}</span></td>
              <td>৳${Number(i.fine_amount || 0)}</td>
              <td>${i.status === 'Issued' ? `<button class="btn btn-success btn-sm" onclick="EduCoreCampus.returnBook('${i.id}','${i.due_date}')">Return</button>` : `<small>${esc(i.return_date)}</small>`}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="7">No book circulation records yet.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  async addBook(e) {
    e.preventDefault();
    await window.EC.api('/api/campus/books', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async delBook(id) {
    if (!confirm('Delete this book?')) return;
    await window.EC.api('/api/campus/books/' + id, { method: 'DELETE' });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async issueBook(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const st = this.pickStudent(fd.get('studentId'));
    if (!st) return alert('Select a valid student');
    try {
      await window.EC.api('/api/campus/library/issue', {
        method: 'POST',
        body: JSON.stringify({ bookId: fd.get('bookId'), studentId: st.id, studentUid: st.student_uid, studentName: st.name, dueDate: fd.get('dueDate') })
      });
      this.hub = null;
      await this.ensureHub();
      window.EC.renderApp();
    } catch (err) { alert(err.message); }
  },
  async returnBook(id, dueDate) {
    const today = new Date().toISOString().slice(0, 10);
    const lateDays = Math.max(0, Math.floor((Date.parse(today) - Date.parse(dueDate)) / 86400000));
    const fineStr = prompt(`Late Days: ${lateDays}. Enter fine amount (BDT):`, String(lateDays * 10));
    if (fineStr === null) return;
    await window.EC.api('/api/campus/library/return/' + id, { method: 'POST', body: JSON.stringify({ fineAmount: Number(fineStr || 0) }) });
    this.hub = null;
    await this.ensureHub();
    if (Number(fineStr || 0) > 0) await window.EC.refreshData();
    else window.EC.renderApp();
  },

  // ---------- TRANSPORT ----------
  renderTransport() {
    const { esc } = window.EC;
    const h = this.hub;
    const rev = h.transportAllocs.reduce((a, b) => a + Number(b.monthly_fee || 0), 0);

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Active Routes</div><div class="ec-kpi-val">${h.routes.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Assigned Students</div><div class="ec-kpi-val">${h.transportAllocs.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Monthly Transport Fee</div><div class="ec-kpi-val">৳${rev.toLocaleString()}</div></div>
      </div>

      <div class="ec-grid">
        <div class="ec-card">
          <h3>Add Transport Route & Vehicle</h3>
          <form onsubmit="EduCoreCampus.addRoute(event)" style="margin-top:8px">
            <div class="ec-grid">
              <div><label>Route Name</label><input name="routeName" required placeholder="Mirpur - Campus"></div>
              <div><label>Vehicle No</label><input name="vehicleNo" required placeholder="Dhaka Metro-Ga 11-2233"></div>
              <div><label>Driver Name</label><input name="driverName" placeholder="Md. Karim"></div>
              <div><label>Driver Phone</label><input name="driverPhone" placeholder="017..."></div>
              <div><label>Monthly Fee (৳)</label><input name="monthlyFee" type="number" value="1200"></div>
              <div><label>Capacity</label><input name="capacity" type="number" value="40"></div>
            </div>
            <label>Stops (comma separated)</label>
            <input name="stopsText" placeholder="Mirpur 10, Kazipara, Shewrapara, Farmgate">
            <button class="btn btn-primary" style="margin-top:10px;width:100%">+ Save Route</button>
          </form>
        </div>

        <div class="ec-card">
          <h3>Assign Student to Route</h3>
          <form onsubmit="EduCoreCampus.allocTransport(event)" style="margin-top:8px">
            <label>Route</label>
            <select name="routeId" required>
              ${h.routes.map(r => `<option value="${r.id}">${esc(r.route_name)} (${esc(r.vehicle_no)} • ৳${r.monthly_fee})</option>`).join('') || '<option value="">Create a route first</option>'}
            </select>
            <label style="margin-top:6px">Student</label>
            <select name="studentId" required>
              <option value="">-- Choose Student --</option>
              ${this.studentOptions()}
            </select>
            <label style="margin-top:6px">Pickup Stop</label>
            <input name="pickupStop" required placeholder="e.g. Mirpur 10">
            <button class="btn btn-outline" style="margin-top:10px;width:100%">Assign Bus Seat</button>
          </form>
        </div>
      </div>

      <div class="ec-card">
        <h3>Transport Routes</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Route</th><th>Vehicle</th><th>Driver</th><th>Stops</th><th>Fee</th><th>Action</th></tr></thead>
          <tbody>${h.routes.map(r => `<tr>
            <td><b>${esc(r.route_name)}</b></td>
            <td>${esc(r.vehicle_no)}<br><small>Cap: ${r.capacity}</small></td>
            <td>${esc(r.driver_name || '-')}<br><small>${esc(r.driver_phone || '')}</small></td>
            <td>${esc(r.stops_text || '-')}</td>
            <td>৳${r.monthly_fee}</td>
            <td><button class="btn btn-danger btn-sm" onclick="EduCoreCampus.delRoute('${r.id}')">Del</button></td>
          </tr>`).join('') || '<tr><td colspan="6">No routes created yet.</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="ec-card">
        <h3>Assigned Students</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Student</th><th>Class</th><th>Route</th><th>Pickup Stop</th><th>Fee</th><th>Pass / Del</th></tr></thead>
          <tbody>${h.transportAllocs.map(a => `<tr>
            <td><b>${esc(a.student_name)}</b><br><small>${esc(a.student_uid)}</small></td>
            <td>${esc(a.class_name)}</td>
            <td>${esc(a.route_name)}</td>
            <td>${esc(a.pickup_stop)}</td>
            <td>৳${a.monthly_fee}</td>
            <td style="display:flex;gap:4px">
              <button class="btn btn-outline btn-sm" onclick="EduCoreCampus.printPass('TRANSPORT','${esc(a.student_name)}','${esc(a.student_uid)}','${esc(a.route_name)} • Stop: ${esc(a.pickup_stop)}')">Pass</button>
              <button class="btn btn-danger btn-sm" onclick="EduCoreCampus.delTransportAlloc('${a.id}')">Remove</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="6">No students assigned yet.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  async addRoute(e) {
    e.preventDefault();
    await window.EC.api('/api/campus/transport/routes', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async delRoute(id) {
    if (!confirm('Delete route and its student assignments?')) return;
    await window.EC.api('/api/campus/transport/routes/' + id, { method: 'DELETE' });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async allocTransport(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const st = this.pickStudent(fd.get('studentId'));
    if (!st) return alert('Select a valid student');
    await window.EC.api('/api/campus/transport/allocate', {
      method: 'POST',
      body: JSON.stringify({ routeId: fd.get('routeId'), studentId: st.id, studentUid: st.student_uid, studentName: st.name, className: st.class_name, pickupStop: fd.get('pickupStop') })
    });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async delTransportAlloc(id) {
    await window.EC.api('/api/campus/transport/allocations/' + id, { method: 'DELETE' });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },

  // ---------- HOSTEL ----------
  renderHostel() {
    const { esc } = window.EC;
    const h = this.hub;
    const totalBeds = h.rooms.reduce((a, r) => a + Number(r.capacity || 0), 0);
    const occupiedBeds = h.rooms.reduce((a, r) => a + Number(r.occupied_beds || 0), 0);
    const activeAllocs = h.hostelAllocs.filter(a => a.status === 'Active');
    const rev = activeAllocs.reduce((a, b) => a + Number(b.monthly_fee || 0), 0);

    return `
      <div class="ec-kpi-grid">
        <div class="ec-card"><div class="ec-kpi-label">Hostels</div><div class="ec-kpi-val">${h.hostels.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Rooms</div><div class="ec-kpi-val">${h.rooms.length}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Bed Occupancy</div><div class="ec-kpi-val">${occupiedBeds} / ${totalBeds}</div></div>
        <div class="ec-card"><div class="ec-kpi-label">Monthly Hostel Fee</div><div class="ec-kpi-val">৳${rev.toLocaleString()}</div></div>
      </div>

      <div class="ec-grid">
        <div class="ec-card">
          <h3>Add Hostel Building</h3>
          <form onsubmit="EduCoreCampus.addHostel(event)" style="margin-top:8px">
            <label>Hostel Name</label><input name="hostelName" required placeholder="Main Boys Hostel">
            <div class="ec-grid" style="margin-top:6px">
              <div><label>Type</label><select name="hostelType"><option>Boys</option><option>Girls</option><option>Combined</option></select></div>
              <div><label>Warden</label><input name="wardenName" placeholder="Mr. Rahman"></div>
            </div>
            <label>Warden Phone</label><input name="wardenPhone" placeholder="017...">
            <button class="btn btn-primary" style="margin-top:10px;width:100%">+ Add Hostel</button>
          </form>
        </div>

        <div class="ec-card">
          <h3>Add Hostel Room</h3>
          <form onsubmit="EduCoreCampus.addRoom(event)" style="margin-top:8px">
            <label>Hostel</label>
            <select name="hostelId" required>${h.hostels.map(b => `<option value="${b.id}">${esc(b.hostel_name)} (${esc(b.hostel_type)})</option>`).join('') || '<option value="">Add hostel first</option>'}</select>
            <div class="ec-grid" style="margin-top:6px">
              <div><label>Room No</label><input name="roomNo" required placeholder="101"></div>
              <div><label>Beds (Capacity)</label><input name="capacity" type="number" min="1" value="4" required></div>
              <div><label>Monthly Fee (৳)</label><input name="monthlyFee" type="number" value="3500"></div>
            </div>
            <button class="btn btn-outline" style="margin-top:10px;width:100%">+ Add Room</button>
          </form>
        </div>

        <div class="ec-card">
          <h3>Allocate Student Bed</h3>
          <form onsubmit="EduCoreCampus.allocHostel(event)" style="margin-top:8px">
            <label>Room (Available Beds)</label>
            <select name="roomId" required>
              ${h.rooms.filter(r => Number(r.occupied_beds) < Number(r.capacity)).map(r => `<option value="${r.id}">${esc(r.hostel_name)} • Room ${esc(r.room_no)} (${r.capacity - r.occupied_beds} free • ৳${r.monthly_fee})</option>`).join('') || '<option value="">No free rooms</option>'}
            </select>
            <label style="margin-top:6px">Student</label>
            <select name="studentId" required>
              <option value="">-- Choose Student --</option>
              ${this.studentOptions()}
            </select>
            <label style="margin-top:6px">Bed No</label><input name="bedNo" placeholder="B-1">
            <button class="btn btn-primary" style="margin-top:10px;width:100%">Assign Room</button>
          </form>
        </div>
      </div>

      <div class="ec-card">
        <h3>Rooms Status</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Hostel</th><th>Room</th><th>Occupied / Capacity</th><th>Fee</th></tr></thead>
          <tbody>${h.rooms.map(r => `<tr>
            <td><b>${esc(r.hostel_name)}</b></td>
            <td>Room ${esc(r.room_no)}</td>
            <td><span class="badge ${r.occupied_beds >= r.capacity ? 'badge-err' : 'badge-ok'}">${r.occupied_beds} / ${r.capacity}</span></td>
            <td>৳${r.monthly_fee}</td>
          </tr>`).join('') || '<tr><td colspan="4">No rooms added yet.</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="ec-card">
        <h3>Hostel Residents</h3>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Student</th><th>Hostel & Room</th><th>Bed</th><th>Check-In</th><th>Fee</th><th>Status / Action</th></tr></thead>
          <tbody>${h.hostelAllocs.map(a => `<tr>
            <td><b>${esc(a.student_name)}</b><br><small>${esc(a.student_uid)}</small></td>
            <td>${esc(a.hostel_name)} • Room ${esc(a.room_no)}</td>
            <td>${esc(a.bed_no || '-')}</td>
            <td>${esc(a.check_in_date)}</td>
            <td>৳${a.monthly_fee}</td>
            <td>${a.status === 'Active' ? `<button class="btn btn-danger btn-sm" onclick="EduCoreCampus.checkout('${a.id}')">Check Out</button>` : '<span class="badge badge-warn">Checked Out</span>'}</td>
          </tr>`).join('') || '<tr><td colspan="6">No residents yet.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
  },

  async addHostel(e) {
    e.preventDefault();
    await window.EC.api('/api/campus/hostel/buildings', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async addRoom(e) {
    e.preventDefault();
    await window.EC.api('/api/campus/hostel/rooms', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },
  async allocHostel(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const st = this.pickStudent(fd.get('studentId'));
    if (!st) return alert('Select a valid student');
    try {
      await window.EC.api('/api/campus/hostel/allocate', {
        method: 'POST',
        body: JSON.stringify({ roomId: fd.get('roomId'), studentId: st.id, studentUid: st.student_uid, studentName: st.name, className: st.class_name, bedNo: fd.get('bedNo') })
      });
      this.hub = null;
      await this.ensureHub();
      window.EC.renderApp();
    } catch (err) { alert(err.message); }
  },
  async checkout(id) {
    if (!confirm('Check out student from hostel?')) return;
    await window.EC.api('/api/campus/hostel/checkout/' + id, { method: 'POST' });
    this.hub = null;
    await this.ensureHub();
    window.EC.renderApp();
  },

  printPass(kind, name, uid, details) {
    const { S, esc, renderApp } = window.EC;
    const t = S.data.tenant;
    S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:360px;text-align:center"><div style="background:${esc(t.brand_color || '#0F2942')};color:#fff;padding:10px;border-radius:4px"><b>${esc(t.name)}</b><div style="font-size:11px">${esc(kind)} PASS</div></div><div style="padding:14px"><h3>${esc(name)}</h3><p>ID: <b>${esc(uid)}</b></p><p>${esc(details)}</p></div></div>`;
    renderApp();
  }
};
