import { Hono } from 'hono';

type Env = { Bindings: { DB: D1Database }; Variables: { user: any } };
export const settingsProApp = new Hono<Env>();

const isAdmin = (r: string) =>
  ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);

async function ensureTables(db: D1Database) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS master_classes (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, numeric_code TEXT DEFAULT '', sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_sections (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, section_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_shifts (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, shift_name TEXT NOT NULL, start_time TEXT DEFAULT '', end_time TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_groups (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, group_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_categories (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, category_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_designations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL, department TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_departments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS master_periods (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, period_name TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, is_break INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS class_teachers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, section_name TEXT DEFAULT 'A', teacher_name TEXT NOT NULL, phone TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS academic_calendar (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL, event_type TEXT DEFAULT 'Academic', start_date TEXT NOT NULL, end_date TEXT DEFAULT '', description TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS report_signatures (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_title TEXT NOT NULL, signer_name TEXT NOT NULL, sig_label TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS fee_structures (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, fee_head TEXT NOT NULL, amount INTEGER NOT NULL, frequency TEXT DEFAULT 'Monthly', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS role_permissions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_name TEXT NOT NULL, permissions_json TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS sms_logs (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, target_group TEXT NOT NULL, message TEXT NOT NULL, recipient_count INTEGER DEFAULT 0, sent_by TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
  ];
  await db.batch(stmts.map((s) => db.prepare(s)));
}

async function fetchAllSettings(db: D1Database, tid: string) {
  const safeAll = (sql: string) => db.prepare(sql).bind(tid).all().catch(() => ({ results: [] }));
  const [
    tenant, classes, sections, shifts, groups, categories,
    designations, departments, periods, classTeachers,
    calendar, signatures, feeStructures, rolePermissions,
    smsLogs, sessions, staff, gradeProfiles, structures
  ] = await Promise.all([
    db.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first().catch(() => null),
    safeAll('SELECT * FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC'),
    safeAll('SELECT * FROM master_sections WHERE tenant_id = ? ORDER BY section_name ASC'),
    safeAll('SELECT * FROM master_shifts WHERE tenant_id = ?'),
    safeAll('SELECT * FROM master_groups WHERE tenant_id = ?'),
    safeAll('SELECT * FROM master_categories WHERE tenant_id = ?'),
    safeAll('SELECT * FROM master_designations WHERE tenant_id = ?'),
    safeAll('SELECT * FROM master_departments WHERE tenant_id = ?'),
    safeAll('SELECT * FROM master_periods WHERE tenant_id = ? ORDER BY start_time ASC'),
    safeAll('SELECT * FROM class_teachers WHERE tenant_id = ? ORDER BY class_name ASC'),
    safeAll('SELECT * FROM academic_calendar WHERE tenant_id = ? ORDER BY start_date ASC'),
    safeAll('SELECT * FROM report_signatures WHERE tenant_id = ?'),
    safeAll('SELECT * FROM fee_structures WHERE tenant_id = ? ORDER BY class_name ASC'),
    safeAll('SELECT * FROM role_permissions WHERE tenant_id = ?'),
    safeAll('SELECT * FROM sms_logs WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 40'),
    safeAll('SELECT * FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, rowid DESC'),
    safeAll('SELECT id, name, designation, phone FROM staff WHERE tenant_id = ?'),
    safeAll('SELECT * FROM subject_grade_profiles WHERE tenant_id = ? ORDER BY rowid DESC'),
    safeAll('SELECT * FROM exam_mark_structures WHERE tenant_id = ? ORDER BY class_name, subject_name')
  ]);
  return {
    tenant,
    classes: classes.results,
    sections: sections.results,
    shifts: shifts.results,
    groups: groups.results,
    categories: categories.results,
    designations: designations.results,
    departments: departments.results,
    periods: periods.results,
    classTeachers: classTeachers.results,
    calendar: calendar.results,
    signatures: signatures.results,
    feeStructures: feeStructures.results,
    rolePermissions: rolePermissions.results,
    smsLogs: smsLogs.results,
    sessions: sessions.results,
    staff: staff.results,
    gradeProfiles: gradeProfiles.results,
    structures: structures.results,
  };
}

settingsProApp.get('/all', async (c) => {
  const tid = c.get('user').tenantId;
  await ensureTables(c.env.DB);
  return c.json(await fetchAllSettings(c.env.DB, tid));
});

settingsProApp.patch('/institution', async (c) => {
  const u = c.get('user');
  if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const b = await c.req.json();
  await c.env.DB.prepare(
    `UPDATE tenants SET
      name = COALESCE(?, name),
      eiin = COALESCE(?, eiin),
      phone = COALESCE(?, phone),
      address = COALESCE(?, address),
      motto = COALESCE(?, motto),
      principal_name = COALESCE(?, principal_name),
      principal_msg = COALESCE(?, principal_msg),
      brand_color = COALESCE(?, brand_color)
     WHERE id = ?`
  )
    .bind(
      b.name ?? null,
      b.eiin ?? null,
      b.phone ?? null,
      b.address ?? null,
      b.motto ?? null,
      b.principalName ?? null,
      b.principalMsg ?? null,
      b.brandColor ?? null,
      u.tenantId
    )
    .run();
  return c.json({ success: true });
});

settingsProApp.post('/item/:kind', async (c) => {
  const u = c.get('user');
  if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureTables(c.env.DB);
  const kind = c.req.param('kind'), tid = u.tenantId, b = await c.req.json(), id = crypto.randomUUID();

  if (kind === 'classes') {
    await c.env.DB.prepare('INSERT INTO master_classes (id, tenant_id, class_name, numeric_code, sort_order) VALUES (?, ?, ?, ?, ?)')
      .bind(id, tid, String(b.className || '').trim(), String(b.numericCode || ''), Number(b.sortOrder || 0)).run();
  } else if (kind === 'sections') {
    await c.env.DB.prepare('INSERT INTO master_sections (id, tenant_id, section_name) VALUES (?, ?, ?)')
      .bind(id, tid, String(b.sectionName || '').trim()).run();
  } else if (kind === 'shifts') {
    await c.env.DB.prepare('INSERT INTO master_shifts (id, tenant_id, shift_name, start_time, end_time) VALUES (?, ?, ?, ?, ?)')
      .bind(id, tid, String(b.shiftName || '').trim(), b.startTime || '', b.endTime || '').run();
  } else if (kind === 'groups') {
    await c.env.DB.prepare('INSERT INTO master_groups (id, tenant_id, group_name) VALUES (?, ?, ?)')
      .bind(id, tid, String(b.groupName || '').trim()).run();
  } else if (kind === 'categories') {
    await c.env.DB.prepare('INSERT INTO master_categories (id, tenant_id, category_name) VALUES (?, ?, ?)')
      .bind(id, tid, String(b.categoryName || '').trim()).run();
  } else if (kind === 'designations') {
    await c.env.DB.prepare('INSERT INTO master_designations (id, tenant_id, title, department) VALUES (?, ?, ?, ?)')
      .bind(id, tid, String(b.title || '').trim(), b.department || '').run();
  } else if (kind === 'departments') {
    await c.env.DB.prepare('INSERT INTO master_departments (id, tenant_id, name) VALUES (?, ?, ?)')
      .bind(id, tid, String(b.name || '').trim()).run();
  } else if (kind === 'periods') {
    await c.env.DB.prepare('INSERT INTO master_periods (id, tenant_id, period_name, start_time, end_time, is_break) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, tid, String(b.periodName || '').trim(), b.startTime || '', b.endTime || '', b.isBreak ? 1 : 0).run();
  } else if (kind === 'class_teachers') {
    await c.env.DB.prepare('INSERT INTO class_teachers (id, tenant_id, class_name, section_name, teacher_name, phone) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, tid, b.className, b.sectionName || 'A', b.teacherName, b.phone || '').run();
  } else if (kind === 'calendar') {
    await c.env.DB.prepare('INSERT INTO academic_calendar (id, tenant_id, title, event_type, start_date, end_date, description) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, tid, b.title, b.eventType || 'Academic', b.startDate, b.endDate || b.startDate, b.description || '').run();
  } else if (kind === 'signatures') {
    await c.env.DB.prepare('INSERT INTO report_signatures (id, tenant_id, role_title, signer_name, sig_label) VALUES (?, ?, ?, ?, ?)')
      .bind(id, tid, b.roleTitle, b.signerName, b.sigLabel || '').run();
  } else if (kind === 'fee_structures') {
    await c.env.DB.prepare('INSERT INTO fee_structures (id, tenant_id, class_name, fee_head, amount, frequency) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, tid, b.className, b.feeHead, Number(b.amount || 0), b.frequency || 'Monthly').run();
  } else {
    return c.json({ error: 'Unknown setting type' }, 400);
  }
  return c.json({ success: true, id });
});

const TABLE_MAP: Record<string, string> = {
  classes: 'master_classes',
  sections: 'master_sections',
  shifts: 'master_shifts',
  groups: 'master_groups',
  categories: 'master_categories',
  designations: 'master_designations',
  departments: 'master_departments',
  periods: 'master_periods',
  class_teachers: 'class_teachers',
  calendar: 'academic_calendar',
  signatures: 'report_signatures',
  fee_structures: 'fee_structures',
};

settingsProApp.delete('/item/:kind/:id', async (c) => {
  const u = c.get('user');
  if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const table = TABLE_MAP[c.req.param('kind')];
  if (!table) return c.json({ error: 'Invalid kind' }, 400);
  await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ? AND tenant_id = ?`)
    .bind(c.req.param('id'), u.tenantId)
    .run();
  return c.json({ success: true });
});

settingsProApp.post('/permissions', async (c) => {
  const u = c.get('user');
  if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureTables(c.env.DB);
  const { roleName, permissions } = await c.req.json();
  await c.env.DB.prepare('DELETE FROM role_permissions WHERE tenant_id = ? AND role_name = ?')
    .bind(u.tenantId, roleName)
    .run();
  await c.env.DB.prepare('INSERT INTO role_permissions (id, tenant_id, role_name, permissions_json) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, roleName, JSON.stringify(permissions || {}))
    .run();
  return c.json({ success: true });
});

settingsProApp.post('/messaging/send', async (c) => {
  const u = c.get('user');
  if (!isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureTables(c.env.DB);
  const { targetGroup, message } = await c.req.json();
  if (!String(message || '').trim()) return c.json({ error: 'Message required' }, 400);
  let cnt = 0;
  if (targetGroup === 'All Staff') {
    const r = await c.env.DB.prepare('SELECT COUNT(*) as c FROM staff WHERE tenant_id = ?').bind(u.tenantId).first<any>();
    cnt = r?.c || 0;
  } else {
    const r = await c.env.DB.prepare('SELECT COUNT(*) as c FROM students WHERE tenant_id = ? AND is_deleted = 0').bind(u.tenantId).first<any>();
    cnt = r?.c || 0;
  }
  await c.env.DB.prepare('INSERT INTO sms_logs (id, tenant_id, target_group, message, recipient_count, sent_by) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, targetGroup, String(message).trim(), cnt, u.email)
    .run();
  return c.json({ success: true, recipientCount: cnt });
});
