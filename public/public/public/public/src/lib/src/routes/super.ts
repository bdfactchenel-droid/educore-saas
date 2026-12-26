import { Hono } from 'hono';
import {
  Bindings, AuthUser, DEFAULT_FEATURES, hashPassword, signJWT,
  requireAuth, logAudit, runNightlyMasterBackup
} from '../lib/core';

const superRoutes = new Hono<{ Bindings: Bindings; Variables: { user: AuthUser } }>();
superRoutes.use('*', requireAuth);

superRoutes.get('/overview', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const [tenants, deleted, backups, tickets, customModules, customWebBlocks] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT s.*, t.name as tenant_name FROM students s LEFT JOIN tenants t ON s.tenant_id = t.id WHERE s.is_deleted = 1 ORDER BY s.deleted_at DESC').all(),
    c.env.DB.prepare('SELECT b.id, b.tenant_id, b.record_count, b.created_at, t.name as tenant_name FROM master_backups b LEFT JOIN tenants t ON b.tenant_id = t.id ORDER BY b.created_at DESC LIMIT 30').all(),
    c.env.DB.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT m.*, t.name as tenant_name FROM custom_modules m LEFT JOIN tenants t ON m.tenant_id = t.id ORDER BY m.created_at DESC').all(),
    c.env.DB.prepare('SELECT w.*, t.name as tenant_name FROM custom_web_blocks w LEFT JOIN tenants t ON w.tenant_id = t.id ORDER BY w.created_at DESC').all()
  ]);
  return c.json({
    tenants: tenants.results, deletedStudents: deleted.results, backups: backups.results,
    tickets: tickets.results, customModules: customModules.results, customWebBlocks: customWebBlocks.results
  });
});

superRoutes.post('/tenants', async (c) => {
  const su = c.get('user');
  if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { name, subdomain, eiin, phone, address, planName, monthlyFee, adminName, adminEmail, adminPassword } = await c.req.json();
  const cleanSub = String(subdomain).toLowerCase().replace(/[^a-z0-9-]/g, '');
  const tenantId = crypto.randomUUID();
  const hash = await hashPassword(adminPassword, c.env.JWT_SECRET);
  const expires = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO tenants (id, name, subdomain, eiin, phone, address, plan_name, monthly_fee, expires_at, features_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(tenantId, name, cleanSub, eiin || '', phone || '', address || '', planName || 'Pro Monthly', Number(monthlyFee || 2500), expires, JSON.stringify(DEFAULT_FEATURES)),
    c.env.DB.prepare("INSERT INTO users (id, tenant_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, 'institution_admin')")
      .bind(crypto.randomUUID(), tenantId, adminName, adminEmail.trim().toLowerCase(), hash),
    c.env.DB.prepare('INSERT INTO branches (id, tenant_id, name, code, is_main) VALUES (?, ?, ?, ?, 1)')
      .bind('main', tenantId, 'Main Campus', 'MAIN'),
    c.env.DB.prepare("INSERT INTO academic_sessions (id, tenant_id, session_name, is_current) VALUES (?, ?, '2026', 1)")
      .bind(crypto.randomUUID(), tenantId),
    c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), tenantId, `${name} — Online Portal & Admission Open`, new Date().toISOString().slice(0, 10))
  ]);
  await logAudit(c.env.DB, tenantId, su.email, 'CREATE_TENANT', `Provisioned ${name} (${cleanSub})`);
  return c.json({ success: true, tenantId, subdomain: cleanSub });
});

superRoutes.patch('/tenants/:id', async (c) => {
  const su = c.get('user');
  if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { status, smsAdd, extendDays, features } = await c.req.json();
  const id = c.req.param('id');
  if (status) await c.env.DB.prepare('UPDATE tenants SET subscription_status = ? WHERE id = ?').bind(status, id).run();
  if (smsAdd) await c.env.DB.prepare('UPDATE tenants SET sms_balance = sms_balance + ? WHERE id = ?').bind(Number(smsAdd), id).run();
  if (extendDays) {
    const newExp = new Date(Date.now() + Number(extendDays) * 86400000).toISOString().slice(0, 10);
    await c.env.DB.prepare("UPDATE tenants SET expires_at = ?, subscription_status = 'active' WHERE id = ?").bind(newExp, id).run();
  }
  if (features) await c.env.DB.prepare('UPDATE tenants SET features_json = ? WHERE id = ?').bind(JSON.stringify(features), id).run();
  await logAudit(c.env.DB, id, su.email, 'UPDATE_TENANT', JSON.stringify({ status, smsAdd, extendDays, hasFeatures: !!features }));
  return c.json({ success: true });
});

superRoutes.post('/impersonate/:tenantId', async (c) => {
  const su = c.get('user');
  if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const t = await c.env.DB.prepare('SELECT id, name FROM tenants WHERE id = ?').bind(c.req.param('tenantId')).first<any>();
  if (!t) return c.json({ error: 'Institution not found' }, 404);
  const user = { userId: su.userId, email: su.email, name: `${su.name} (Super Admin)`, role: 'institution_admin', tenantId: t.id };
  const token = await signJWT(user, c.env.JWT_SECRET);
  return c.json({ token, user });
});

superRoutes.post('/custom-modules', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { tenantId, moduleName, fieldsCsv } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_modules (id, tenant_id, module_name, fields_csv) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tenantId, moduleName.trim(), fieldsCsv.trim()).run();
  return c.json({ success: true });
});

superRoutes.delete('/custom-modules/:id', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM custom_records WHERE module_id = ?').bind(c.req.param('id')),
    c.env.DB.prepare('DELETE FROM custom_modules WHERE id = ?').bind(c.req.param('id'))
  ]);
  return c.json({ success: true });
});

superRoutes.post('/custom-web-blocks', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { tenantId, title, content } = await c.req.json();
  await c.env.DB.prepare('INSERT INTO custom_web_blocks (id, tenant_id, title, content) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), tenantId, title.trim(), content.trim()).run();
  return c.json({ success: true });
});

superRoutes.delete('/custom-web-blocks/:id', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('DELETE FROM custom_web_blocks WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

superRoutes.post('/vault/restore-student/:id', async (c) => {
  const su = c.get('user');
  if (su.role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await c.env.DB.prepare('UPDATE students SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL WHERE id = ?').bind(c.req.param('id')).run();
  await logAudit(c.env.DB, null, su.email, 'VAULT_RESTORE', `Restored student ${c.req.param('id')}`);
  return c.json({ success: true });
});

superRoutes.post('/vault/snapshot-now', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  await runNightlyMasterBackup(c.env);
  return c.json({ success: true });
});

superRoutes.get('/vault/download-snapshot/:id', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const row = await c.env.DB.prepare('SELECT snapshot_json FROM master_backups WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return new Response(row.snapshot_json, { headers: { 'Content-Type': 'application/json' } });
});

superRoutes.patch('/tickets/:id', async (c) => {
  if (c.get('user').role !== 'super_admin') return c.json({ error: 'Forbidden' }, 403);
  const { reply } = await c.req.json();
  await c.env.DB.prepare("UPDATE tickets SET reply = ?, status = 'Resolved' WHERE id = ?").bind(reply, c.req.param('id')).run();
  return c.json({ success: true });
});

export default superRoutes;
