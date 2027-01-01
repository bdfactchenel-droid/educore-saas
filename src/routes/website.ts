import { Hono } from 'hono';

type Bindings = { DB: D1Database; ASSETS: Fetcher; JWT_SECRET: string };
export const webApp = new Hono<{ Bindings: Bindings }>();

let colsReady = false;
export async function ensureWebColumns(db: D1Database) {
  if (colsReady) return;
  for (const stmt of [
    "ALTER TABLE notices ADD COLUMN image_data TEXT DEFAULT ''",
    "ALTER TABLE staff ADD COLUMN photo_data TEXT DEFAULT ''",
    "ALTER TABLE staff ADD COLUMN subject TEXT DEFAULT ''",
    "ALTER TABLE tenants ADD COLUMN principal_photo TEXT DEFAULT ''"
  ]) {
    await db.prepare(stmt).run().catch(() => {});
  }
  colsReady = true;
}

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isNoticePublisher = (r: string) => isAdmin(r) || ['teacher', 'operator', 'hr_manager', 'staff'].includes(r);

const safeDataUrl = (v: unknown) => { const s = String(v || ''); return s.startsWith('data:image/') && s.length < 900_000 ? s : ''; };

webApp.post('/notices', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isNoticePublisher(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { title, imageData } = await c.req.json();
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return c.json({ error: 'Title required' }, 400);
  await ensureWebColumns(c.env.DB);
  await c.env.DB.prepare('INSERT INTO notices (id, tenant_id, title, published_date, image_data) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), u.tenantId, cleanTitle, new Date().toISOString().slice(0, 10), safeDataUrl(imageData)).run();
  return c.json({ success: true });
});

webApp.post('/principal-photo', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { photoData } = await c.req.json();
  const photo = safeDataUrl(photoData);
  if (!photo) return c.json({ error: 'Valid image required' }, 400);
  await ensureWebColumns(c.env.DB);
  await c.env.DB.prepare('UPDATE tenants SET principal_photo = ? WHERE id = ?').bind(photo, u.tenantId).run();
  return c.json({ success: true });
});

webApp.post('/staff-photo', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  const { staffId, photoData } = await c.req.json();
  const photo = safeDataUrl(photoData);
  if (!photo) return c.json({ error: 'Valid image required' }, 400);
  await ensureWebColumns(c.env.DB);
  const st = await c.env.DB.prepare('SELECT id FROM staff WHERE id = ? AND tenant_id = ?').bind(String(staffId || ''), u.tenantId).first();
  if (!st) return c.json({ error: 'Staff not found' }, 404);
  await c.env.DB.prepare('UPDATE staff SET photo_data = ? WHERE id = ? AND tenant_id = ?').bind(photo, st.id, u.tenantId).run();
  return c.json({ success: true });
});
