import { Hono } from 'hono';

type CampusEnv = {
  Bindings: { DB: D1Database };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const campusApp = new Hono<CampusEnv>();

const canManageCampus = (role: string) =>
  ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal', 'teacher', 'accountant', 'librarian', 'staff'].includes(role);

async function ensureCampusTables(db: D1Database) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS library_books (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, isbn TEXT DEFAULT '', title TEXT NOT NULL, author TEXT DEFAULT '', category TEXT DEFAULT 'Academic', shelf TEXT DEFAULT '', total_copies INTEGER DEFAULT 1, available_copies INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS library_issues (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, book_id TEXT NOT NULL, book_title TEXT NOT NULL, student_id TEXT DEFAULT '', student_uid TEXT NOT NULL, student_name TEXT NOT NULL, issue_date TEXT NOT NULL, due_date TEXT NOT NULL, return_date TEXT DEFAULT '', fine_amount REAL DEFAULT 0, status TEXT DEFAULT 'Issued', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS transport_routes (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, route_name TEXT NOT NULL, vehicle_no TEXT NOT NULL, driver_name TEXT DEFAULT '', driver_phone TEXT DEFAULT '', stops_text TEXT DEFAULT '', monthly_fee REAL DEFAULT 0, capacity INTEGER DEFAULT 40, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS transport_allocations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, route_id TEXT NOT NULL, route_name TEXT NOT NULL, student_id TEXT DEFAULT '', student_uid TEXT NOT NULL, student_name TEXT NOT NULL, class_name TEXT DEFAULT '', pickup_stop TEXT DEFAULT '', monthly_fee REAL DEFAULT 0, status TEXT DEFAULT 'Active', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS hostel_buildings (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, hostel_name TEXT NOT NULL, hostel_type TEXT DEFAULT 'Boys', warden_name TEXT DEFAULT '', warden_phone TEXT DEFAULT '', address TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS hostel_rooms (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, hostel_id TEXT NOT NULL, hostel_name TEXT NOT NULL, room_no TEXT NOT NULL, capacity INTEGER DEFAULT 4, occupied_beds INTEGER DEFAULT 0, monthly_fee REAL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS hostel_allocations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, hostel_id TEXT NOT NULL, room_id TEXT NOT NULL, hostel_name TEXT NOT NULL, room_no TEXT NOT NULL, student_id TEXT DEFAULT '', student_uid TEXT NOT NULL, student_name TEXT NOT NULL, class_name TEXT DEFAULT '', bed_no TEXT DEFAULT '', monthly_fee REAL DEFAULT 0, check_in_date TEXT NOT NULL, status TEXT DEFAULT 'Active', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ];
  await db.batch(stmts.map(s => db.prepare(s)));
}

async function fetchCampusHub(db: D1Database, tid: string) {
  const [books, issues, routes, transportAllocs, hostels, rooms, hostelAllocs] = await Promise.all([
    db.prepare('SELECT * FROM library_books WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM library_issues WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 200').bind(tid).all(),
    db.prepare('SELECT * FROM transport_routes WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM transport_allocations WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM hostel_buildings WHERE tenant_id = ? ORDER BY rowid DESC').bind(tid).all(),
    db.prepare('SELECT * FROM hostel_rooms WHERE tenant_id = ? ORDER BY hostel_name, room_no').bind(tid).all(),
    db.prepare('SELECT * FROM hostel_allocations WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 200').bind(tid).all()
  ]);
  return {
    books: books.results,
    issues: issues.results,
    routes: routes.results,
    transportAllocs: transportAllocs.results,
    hostels: hostels.results,
    rooms: rooms.results,
    hostelAllocs: hostelAllocs.results
  };
}

campusApp.get('/hub', async (c) => {
  const tid = c.get('user').tenantId;
  if (!tid) return c.json({ error: 'Tenant required' }, 400);
  try {
    return c.json(await fetchCampusHub(c.env.DB, tid));
  } catch {
    await ensureCampusTables(c.env.DB);
    return c.json(await fetchCampusHub(c.env.DB, tid));
  }
});

// ---------- LIBRARY ----------
campusApp.post('/books', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const copies = Math.max(1, Number(b.totalCopies || 1));
  await c.env.DB.prepare(
    'INSERT INTO library_books (id, tenant_id, isbn, title, author, category, shelf, total_copies, available_copies) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), u.tenantId, b.isbn || '', String(b.title || '').trim(), b.author || '', b.category || 'Academic', b.shelf || '', copies, copies).run();
  return c.json({ success: true });
});

campusApp.delete('/books/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('DELETE FROM library_books WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});

campusApp.post('/library/issue', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const book = await c.env.DB.prepare('SELECT * FROM library_books WHERE id = ? AND tenant_id = ?').bind(b.bookId, u.tenantId).first<any>();
  if (!book) return c.json({ error: 'Book not found' }, 404);
  if (Number(book.available_copies) <= 0) return c.json({ error: 'No available copies left' }, 400);
  const today = new Date().toISOString().slice(0, 10);
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO library_issues (id, tenant_id, book_id, book_title, student_id, student_uid, student_name, issue_date, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), u.tenantId, book.id, book.title, b.studentId || '', b.studentUid || 'N/A', b.studentName, b.issueDate || today, b.dueDate, 'Issued'),
    c.env.DB.prepare('UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ? AND tenant_id = ?').bind(book.id, u.tenantId)
  ]);
  return c.json({ success: true });
});

campusApp.post('/library/return/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json().catch(() => ({}));
  const issue = await c.env.DB.prepare('SELECT * FROM library_issues WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).first<any>();
  if (!issue || issue.status === 'Returned') return c.json({ error: 'Invalid or already returned' }, 400);
  const fine = Math.max(0, Number(b.fineAmount || 0));
  const today = new Date().toISOString().slice(0, 10);
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare("UPDATE library_issues SET status = 'Returned', return_date = ?, fine_amount = ? WHERE id = ? AND tenant_id = ?").bind(today, fine, issue.id, u.tenantId),
    c.env.DB.prepare('UPDATE library_books SET available_copies = CASE WHEN available_copies + 1 > total_copies THEN total_copies ELSE available_copies + 1 END WHERE id = ? AND tenant_id = ?').bind(issue.book_id, u.tenantId)
  ];
  if (fine > 0) {
    stmts.push(
      c.env.DB.prepare("INSERT INTO ledger_entries (id, tenant_id, entry_type, category, description, amount, entry_date) VALUES (?, ?, 'Income', 'Library Fine', ?, ?, ?)")
        .bind(crypto.randomUUID(), u.tenantId, `Book Fine: ${issue.student_name} (${issue.book_title})`, fine, today)
    );
  }
  await c.env.DB.batch(stmts);
  return c.json({ success: true });
});

// ---------- TRANSPORT ----------
campusApp.post('/transport/routes', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  await c.env.DB.prepare(
    'INSERT INTO transport_routes (id, tenant_id, route_name, vehicle_no, driver_name, driver_phone, stops_text, monthly_fee, capacity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), u.tenantId, b.routeName, b.vehicleNo, b.driverName || '', b.driverPhone || '', b.stopsText || '', Number(b.monthlyFee || 0), Number(b.capacity || 40)).run();
  return c.json({ success: true });
});

campusApp.delete('/transport/routes/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM transport_allocations WHERE route_id = ? AND tenant_id = ?').bind(id, u.tenantId),
    c.env.DB.prepare('DELETE FROM transport_routes WHERE id = ? AND tenant_id = ?').bind(id, u.tenantId)
  ]);
  return c.json({ success: true });
});

campusApp.post('/transport/allocate', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const route = await c.env.DB.prepare('SELECT * FROM transport_routes WHERE id = ? AND tenant_id = ?').bind(b.routeId, u.tenantId).first<any>();
  if (!route) return c.json({ error: 'Route not found' }, 404);
  await c.env.DB.prepare(
    'INSERT INTO transport_allocations (id, tenant_id, route_id, route_name, student_id, student_uid, student_name, class_name, pickup_stop, monthly_fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), u.tenantId, route.id, route.route_name, b.studentId || '', b.studentUid || 'N/A', b.studentName, b.className || '', b.pickupStop || '', Number(b.monthlyFee ?? route.monthly_fee ?? 0)).run();
  return c.json({ success: true });
});

campusApp.delete('/transport/allocations/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('DELETE FROM transport_allocations WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).run();
  return c.json({ success: true });
});

// ---------- HOSTEL ----------
campusApp.post('/hostel/buildings', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  await c.env.DB.prepare(
    'INSERT INTO hostel_buildings (id, tenant_id, hostel_name, hostel_type, warden_name, warden_phone, address) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), u.tenantId, b.hostelName, b.hostelType || 'Boys', b.wardenName || '', b.wardenPhone || '', b.address || '').run();
  return c.json({ success: true });
});

campusApp.post('/hostel/rooms', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const hostel = await c.env.DB.prepare('SELECT * FROM hostel_buildings WHERE id = ? AND tenant_id = ?').bind(b.hostelId, u.tenantId).first<any>();
  if (!hostel) return c.json({ error: 'Hostel not found' }, 404);
  await c.env.DB.prepare(
    'INSERT INTO hostel_rooms (id, tenant_id, hostel_id, hostel_name, room_no, capacity, monthly_fee) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), u.tenantId, hostel.id, hostel.hostel_name, b.roomNo, Math.max(1, Number(b.capacity || 4)), Number(b.monthlyFee || 0)).run();
  return c.json({ success: true });
});

campusApp.post('/hostel/allocate', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b: any = await c.req.json();
  const room = await c.env.DB.prepare('SELECT * FROM hostel_rooms WHERE id = ? AND tenant_id = ?').bind(b.roomId, u.tenantId).first<any>();
  if (!room) return c.json({ error: 'Room not found' }, 404);
  if (Number(room.occupied_beds) >= Number(room.capacity)) return c.json({ error: 'Room is already full' }, 400);
  const today = new Date().toISOString().slice(0, 10);
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO hostel_allocations (id, tenant_id, hostel_id, room_id, hostel_name, room_no, student_id, student_uid, student_name, class_name, bed_no, monthly_fee, check_in_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(crypto.randomUUID(), u.tenantId, room.hostel_id, room.id, room.hostel_name, room.room_no, b.studentId || '', b.studentUid || 'N/A', b.studentName, b.className || '', b.bedNo || '', Number(b.monthlyFee ?? room.monthly_fee ?? 0), today),
    c.env.DB.prepare('UPDATE hostel_rooms SET occupied_beds = occupied_beds + 1 WHERE id = ? AND tenant_id = ?').bind(room.id, u.tenantId)
  ]);
  return c.json({ success: true });
});

campusApp.post('/hostel/checkout/:id', async (c) => {
  const u = c.get('user');
  if (!u.tenantId || !canManageCampus(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const alloc = await c.env.DB.prepare('SELECT * FROM hostel_allocations WHERE id = ? AND tenant_id = ?').bind(c.req.param('id'), u.tenantId).first<any>();
  if (!alloc || alloc.status !== 'Active') return c.json({ error: 'Invalid allocation' }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE hostel_allocations SET status = 'Checked Out' WHERE id = ? AND tenant_id = ?").bind(alloc.id, u.tenantId),
    c.env.DB.prepare('UPDATE hostel_rooms SET occupied_beds = CASE WHEN occupied_beds > 0 THEN occupied_beds - 1 ELSE 0 END WHERE id = ? AND tenant_id = ?').bind(alloc.room_id, u.tenantId)
  ]);
  return c.json({ success: true });
});
