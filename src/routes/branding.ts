import { Hono } from 'hono';

type BrandEnv = {
  Bindings: { DB: D1Database; ASSETS: Fetcher };
  Variables: { user: { userId: string; email: string; name: string; role: string; tenantId: string | null } };
};

export const brandingApp = new Hono<BrandEnv>();

const isAdmin = (r: string) => ['super_admin', 'institution_admin', 'school_admin', 'principal', 'vice_principal'].includes(r);
const isBrandManager = (r: string) => isAdmin(r) || r === 'exam_controller';

async function ensureBrandingTables(db: D1Database) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS tenant_branding (tenant_id TEXT PRIMARY KEY, logo_data TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS brand_signatures (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_key TEXT NOT NULL, signer_name TEXT DEFAULT '', sig_data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_brand_sig_unique ON brand_signatures(tenant_id, role_key)`.length
      ? db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_brand_sig_unique ON brand_signatures(tenant_id, role_key)`)
      : db.prepare(`SELECT 1`)
  ]);
}

const SAFE_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SERVE_IMAGE_RE = /^data:(image\/(?:png|jpe?g|webp|gif|svg\+xml));base64,(.+)$/i;

// Public Logo Endpoint (serves uploaded custom logo or falls back to /logo.svg)
brandingApp.get('/logo/:key', async (c) => {
  const key = String(c.req.param('key') || '').trim();
  try {
    await ensureBrandingTables(c.env.DB);
    const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE subdomain = ? OR id = ?').bind(key, key).first<any>();
    if (t) {
      const row = await c.env.DB.prepare('SELECT logo_data FROM tenant_branding WHERE tenant_id = ?').bind(t.id).first<any>();
      if (row?.logo_data) {
        const m = SERVE_IMAGE_RE.exec(row.logo_data);
        if (m) {
          const bin = atob(m[2]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return new Response(bytes, {
            headers: {
              'Content-Type': m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase(),
              'Cache-Control': 'no-cache',
              'X-Content-Type-Options': 'nosniff',
              'Content-Security-Policy': "sandbox; default-src 'none'"
            }
          });
        }
      }
    }
  } catch {}
  return c.redirect('/logo.svg');
});

// Protected Endpoints (requires auth)
brandingApp.get('/all', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId) return c.json({ error: 'Tenant required' }, 400);
  await ensureBrandingTables(c.env.DB);
  const [brand, sigs] = await Promise.all([
    c.env.DB.prepare('SELECT logo_data, updated_at FROM tenant_branding WHERE tenant_id = ?').bind(u.tenantId).first<any>(),
    c.env.DB.prepare('SELECT role_key, signer_name, sig_data, updated_at FROM brand_signatures WHERE tenant_id = ?').bind(u.tenantId).all<any>()
  ]);
  return c.json({
    logoData: brand?.logo_data || '',
    signatures: sigs.results || []
  });
});

brandingApp.post('/logo', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isAdmin(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureBrandingTables(c.env.DB);
  const b: any = await c.req.json();
  const logoData = String(b.logoData || '').trim();
  if (logoData && !SAFE_IMAGE_RE.test(logoData)) return c.json({ error: 'Only PNG, JPEG, WebP or GIF images are allowed' }, 400);
  if (logoData.length > 350000) return c.json({ error: 'Logo image too large (max ~250KB)' }, 400);

  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO tenant_branding (tenant_id, logo_data, updated_at) VALUES (?, ?, ?)'
  ).bind(u.tenantId, logoData, new Date().toISOString()).run();
  return c.json({ success: true });
});

brandingApp.post('/signature', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isBrandManager(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureBrandingTables(c.env.DB);
  const b: any = await c.req.json();
  const roleKey = String(b.roleKey || 'principal').trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(roleKey)) return c.json({ error: 'Invalid role key' }, 400);
  const signerName = String(b.signerName || '').trim();
  const sigData = String(b.sigData || '').trim();
  if (!SAFE_IMAGE_RE.test(sigData)) return c.json({ error: 'Only PNG, JPEG, WebP or GIF signature images are allowed' }, 400);
  if (sigData.length > 300000) return c.json({ error: 'Signature image too large' }, 400);

  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO brand_signatures (id, tenant_id, role_key, signer_name, sig_data, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(`${u.tenantId}::${roleKey}`, u.tenantId, roleKey, signerName, sigData, new Date().toISOString()).run();
  return c.json({ success: true });
});

brandingApp.delete('/signature/:roleKey', async (c) => {
  const u = c.get('user');
  if (!u?.tenantId || !isBrandManager(u.role)) return c.json({ error: 'Forbidden' }, 403);
  await ensureBrandingTables(c.env.DB);
  await c.env.DB.prepare('DELETE FROM brand_signatures WHERE tenant_id = ? AND role_key = ?')
    .bind(u.tenantId, c.req.param('roleKey')).run();
  return c.json({ success: true });
});
