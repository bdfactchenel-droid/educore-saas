import { Hono } from 'hono';

type PublicEnv = {
  Bindings: { DB: D1Database; GOOGLE_VERIFY?: string };
};

export const publicSiteApp = new Hono<PublicEnv>();

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!)
  );

const safeHex = (color: unknown, fallback = '#0B1F3A') => {
  const val = String(color ?? '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val) ? val : fallback;
};

const safeJs = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

const getInitials = (name: unknown) => {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'T';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const safeUrl = (url: unknown, fallback = '/logo.svg') => {
  const s = String(url ?? '').trim();
  if (!s) return fallback;
  if (s.startsWith('/') || s.startsWith('https://') || s.startsWith('http://') || s.startsWith('data:image/')) return s;
  return fallback;
};

publicSiteApp.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  return c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`);
});

publicSiteApp.get('/sitemap.xml', async (c) => {
  const origin = new URL(c.req.url).origin;
  const { results: tenants } = await c.env.DB.prepare(
    "SELECT subdomain FROM tenants WHERE subscription_status = 'active'"
  )
    .all<any>()
    .catch(() => ({ results: [] }));
  const urls = [`${origin}/`, ...tenants.map((t: any) => `${origin}/s/${t.subdomain}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${esc(u)}</loc><changefreq>daily</changefreq></url>`)
    .join('\n')}\n</urlset>`;
  return c.body(xml, 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=300',
  });
});

publicSiteApp.get('/api/public/:sub/admission-status', async (c) => {
  const t = await c.env.DB.prepare('SELECT id FROM tenants WHERE subdomain = ?')
    .bind(c.req.param('sub'))
    .first<any>();
  if (!t) return c.json({ error: 'প্রতিষ্ঠান পাওয়া যায়নি।' }, 404);

  const rawPhone = String(c.req.query('phone') || '').replace(/[^\d]/g, '');
  const phone11 = rawPhone.length > 11 ? rawPhone.slice(-11) : rawPhone;
  if (phone11.length < 10) {
    return c.json({ error: 'কমপক্ষে ১০ সংখ্যার সঠিক মোবাইল নম্বর লিখুন।' }, 400);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT applicant_name, target_class, status, created_at
     FROM admissions
     WHERE tenant_id = ?
       AND REPLACE(REPLACE(REPLACE(guardian_phone, '+88', ''), '-', ''), ' ', '') LIKE ?
     ORDER BY created_at DESC LIMIT 5`
  )
    .bind(t.id, `%${phone11}`)
    .all<any>()
    .catch(() => ({ results: [] }));

  return c.json({ applications: results });
});

export async function renderSchoolWebsite(c: any, sub: string) {
  const t = await c.env.DB.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) {
    return c.html(
      `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>প্রতিষ্ঠান পাওয়া যায়নি</title></head>
      <body style="font-family:system-ui,sans-serif;background:#F6F7FA;color:#111827;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;text-align:center">
        <div style="background:#FFF;border:1px solid #DDE2E8;border-radius:4px;padding:32px;max-width:420px">
          <h2 style="margin:0 0 8px;font-size:20px">প্রতিষ্ঠানটি পাওয়া যায়নি</h2>
          <p style="margin:0 0 18px;color:#5B6472;font-size:14px">অনুগ্রহ করে সঠিক ঠিকানা যাচাই করুন অথবা মূল পোর্টালে ফিরে যান।</p>
          <a href="/" style="display:inline-block;background:#0B1F3A;color:#FFF;text-decoration:none;padding:9px 18px;border-radius:4px;font-weight:600;font-size:14px">মূল পাতায় ফিরুন</a>
        </div>
      </body></html>`,
      404
    );
  }

  const [notices, routines, staff, webBlocks, stdCount, sessions, branches, studentClasses, examsRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 20')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 100')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? LIMIT 24')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT * FROM custom_web_blocks WHERE tenant_id = ? ORDER BY rowid DESC')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0')
      .bind(t.id)
      .first<any>()
      .catch(() => ({ cnt: 0 })),
    c.env.DB.prepare('SELECT session_name, is_current FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, rowid DESC LIMIT 10')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT name, code, is_main FROM branches WHERE tenant_id = ? ORDER BY is_main DESC LIMIT 8')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT DISTINCT class_name FROM students WHERE tenant_id = ? AND is_deleted = 0')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT DISTINCT exam_name FROM exams WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 12')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
  ]);

  const brand = safeHex(t.brand_color, '#0B1F3A');
  const origin = new URL(c.req.url).origin;
  const pageUrl = `${origin}/s/${encodeURIComponent(sub)}`;
  const logoSrc = t.logo_url ? safeUrl(t.logo_url, '/logo.svg') : `/api/branding/logo/${encodeURIComponent(sub)}`;
  const ogLogo = logoSrc.startsWith('http') ? logoSrc : `${origin}/logo.svg`;
  const desc = `${t.name} — EIIN: ${t.eiin || 'N/A'}. ${
    t.motto || 'অফিশিয়াল শিক্ষা পোর্টাল, সংবাদ ও নোটিশ বোর্ড, ক্লাস রুটিন, অনলাইন ভর্তি ও ফলাফল।'
  }`;
  const gVerify = c.env.GOOGLE_VERIFY
    ? `<meta name="google-site-verification" content="${esc(c.env.GOOGLE_VERIFY)}">`
    : '';
  const latestNotice = notices.results[0]?.title || `${t.name}-এর অফিশিয়াল ওয়েব পোর্টালে স্বাগতম।`;

  const activeSessions = sessions.results.filter((s: any) => Number(s.is_current) === 1).map((s: any) => s.session_name);
  const currentSessionText = activeSessions.length
    ? activeSessions.join(' · ')
    : (sessions.results[0]?.session_name || String(new Date().getFullYear()));

  const defaultClasses = ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'];
  const routineClasses = Array.from(
    new Set(routines.results.map((r: any) => String(r.class_name || '').trim()).filter(Boolean))
  );
  const stdClsList = studentClasses.results
    .map((s: any) => String(s.class_name || '').trim())
    .filter(Boolean);
  const routineDays = Array.from(
    new Set(routines.results.map((r: any) => String(r.day_name || '').trim()).filter(Boolean))
  );
  const allClasses = Array.from(new Set([...stdClsList, ...routineClasses, ...defaultClasses]));

  const examNames = Array.from(
    new Set([
      ...examsRes.results.map((e: any) => String(e.exam_name || '').trim()).filter(Boolean),
      'Annual Examination',
      'Half Yearly Examination',
      'Pre-Test Examination',
      'Test Examination',
    ])
  );

  const newsCategories = Array.from(
    new Set(notices.results.map((n: any) => String(n.category || 'বিজ্ঞপ্তি').trim()).filter(Boolean))
  );

  const jsonLd = safeJs({
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: t.name,
    url: pageUrl,
    logo: ogLogo,
    telephone: t.phone || undefined,
    address: t.address
      ? { '@type': 'PostalAddress', streetAddress: t.address, addressCountry: 'BD' }
      : undefined,
  });

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(t.name)} | অফিশিয়াল ওয়েব পোর্টাল</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="theme-color" content="${brand}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(t.name)}">
  <meta property="og:title" content="${esc(t.name)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(pageUrl)}">
  <meta property="og:image" content="${esc(ogLogo)}">
  <meta name="twitter:card" content="summary">
  <link rel="canonical" href="${esc(pageUrl)}">
  ${gVerify}
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet">
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root{
      --brand:${brand};
      --brand-dark:color-mix(in srgb, ${brand} 82%, #000);
      --brand-soft:color-mix(in srgb, ${brand} 8%, #FFF);
      --accent:#C89B3C;
      --bg:#F6F7FA;
      --surface:#FFFFFF;
      --ink:#111827;
      --muted:#525C6A;
      --line:#DDE2EA;
      --radius:5px;
    }
    *{box-sizing:border-box;margin:0;padding:0}
    html{scroll-behavior:smooth}
    body{
      font-family:'Hind Siliguri','Plus Jakarta Sans',system-ui,sans-serif;
      background:var(--bg);
      color:var(--ink);
      font-size:15px;
      line-height:1.65;
      -webkit-font-smoothing:antialiased;
    }
    a{color:inherit}
    .container{max-width:1180px;margin:auto;padding:0 18px}

    /* Top Strip */
    .gov-strip{background:#091426;color:#CBD5E1;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)}
    .gov-inner{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
    .gov-meta{display:flex;align-items:center;gap:14px;flex-wrap:wrap}

    /* Institutional Masthead */
    .inst-header{
      background:linear-gradient(135deg, var(--brand) 0%, var(--brand-dark) 100%);
      color:#FFFFFF;
      padding:26px 0;
      border-bottom:3px solid var(--accent);
    }
    .inst-inner{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
    .inst-brand{display:flex;align-items:center;gap:16px;min-width:0}
    .inst-logo{
      width:70px;height:70px;object-fit:contain;background:#FFF;padding:6px;
      border-radius:6px;border:2px solid rgba(255,255,255,.35);flex-shrink:0;
    }
    .inst-title{font-family:'Noto Serif Bengali','Hind Siliguri',serif;font-size:clamp(21px,2.8vw,28px);font-weight:700;line-height:1.25}
    .inst-meta{font-size:13.8px;color:rgba(255,255,255,.88);margin-top:3px}
    .hero-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    .portal-btn{
      background:var(--accent);color:#091426 !important;
      padding:9px 17px;border-radius:4px;text-decoration:none;
      font-weight:700;font-size:13.5px;white-space:nowrap;
      display:inline-flex;align-items:center;gap:6px;transition:filter .15s;
    }
    .portal-btn:hover{filter:brightness(1.06)}
    .hero-ghost{
      color:#FFFFFF !important;border:1px solid rgba(255,255,255,.38);
      padding:8px 15px;border-radius:4px;text-decoration:none;
      font-weight:600;font-size:13.5px;transition:background .15s;
    }
    .hero-ghost:hover{background:rgba(255,255,255,.12)}

    /* Sticky Navbar */
    .navbar{background:#FFFFFF;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:40}
    .nav-inner{display:flex;align-items:center;justify-content:space-between;min-height:46px}
    .nav-links{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
    .nav-links::-webkit-scrollbar{display:none}
    .nav-links a{
      padding:11px 13px;text-decoration:none;font-size:13.5px;font-weight:600;
      color:#334155;border-bottom:2px solid transparent;white-space:nowrap;transition:color .15s, border-color .15s;
    }
    .nav-links a:hover{color:var(--brand);border-bottom-color:var(--brand)}
    .nav-toggle{
      display:none;align-items:center;gap:6px;background:#FFF;color:var(--ink);
      border:1px solid var(--line);width:auto;padding:6px 11px;margin:0;
      border-radius:4px;font-size:13px;font-weight:600;cursor:pointer;
    }

    /* Announcement Strip */
    .ticker-bar{background:#FAF7F0;border-bottom:1px solid #EAE2D0;padding:8px 0;font-size:13.5px}
    .ticker-inner{display:flex;align-items:center;gap:12px;overflow:hidden}
    .ticker-tag{
      border-left:3px solid #B45309;padding-left:8px;color:#92400E;
      font-size:12px;font-weight:700;white-space:nowrap;flex-shrink:0;
    }
    .ticker-text{font-weight:600;color:#1F2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
    .ticker-text:hover{color:var(--brand);text-decoration:underline}

    /* Fact Bar */
    .fact-bar{
      margin:20px auto 0;background:var(--surface);border:1px solid var(--line);
      border-radius:var(--radius);display:grid;grid-template-columns:repeat(4,1fr);
    }
    .fact-item{padding:14px 18px;border-right:1px solid var(--line)}
    .fact-item:last-child{border-right:none}
    .fact-label{font-size:12px;color:var(--muted);font-weight:600}
    .fact-val{font-size:18px;font-weight:700;color:var(--ink);margin-top:2px;font-variant-numeric:tabular-nums}

    /* Main Grid */
    .wrap{margin:20px auto 40px;display:grid;grid-template-columns:1.62fr 1fr;gap:20px;align-items:start}
    .panel{
      background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);
      margin-bottom:20px;overflow:hidden;scroll-margin-top:60px;
    }
    .panel-head{
      background:#FAFBFD;border-bottom:1px solid var(--line);padding:12px 18px;
      font-size:16px;font-weight:700;color:var(--ink);
      display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;
    }
    .panel-sub{font-size:12px;color:var(--muted);font-weight:500}
    .panel-body{padding:18px}

    /* News & Notices */
    .news-filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
    .cat-pill{
      width:auto;margin:0;padding:4px 11px;font-size:12px;font-weight:600;border-radius:4px;
      background:#F3F5F8;color:#334155;border:1px solid var(--line);cursor:pointer;
    }
    .cat-pill.active{background:var(--brand);color:#FFF;border-color:var(--brand)}
    .notice-row{
      padding:12px 10px;border-bottom:1px solid #EEF1F4;display:flex;
      gap:12px;align-items:flex-start;justify-content:space-between;
      cursor:pointer;transition:background .12s;border-radius:4px;
    }
    .notice-row:hover{background:#F8FAFC}
    .notice-row:last-child{border-bottom:none}
    .notice-left{display:flex;gap:12px;align-items:flex-start;min-width:0}
    .date-tag{
      background:var(--brand-soft);border:1px solid color-mix(in srgb, var(--brand) 22%, transparent);
      color:var(--brand);font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:4px;
      white-space:nowrap;flex-shrink:0;font-variant-numeric:tabular-nums;
    }
    .cat-badge{
      display:inline-block;background:#F1F5F9;color:#334155;border:1px solid #CBD5E1;
      font-size:11px;font-weight:700;padding:1px 7px;border-radius:3px;margin-right:6px;
    }
    .notice-title{font-weight:700;color:var(--ink);font-size:14.8px;line-height:1.4}
    .notice-excerpt{font-size:13px;color:var(--muted);margin-top:3px}
    .notice-arrow{color:var(--brand);font-size:12.5px;font-weight:600;white-space:nowrap;padding-top:2px}

    /* About & Sessions */
    .info-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
    .info-box{border:1px solid #EEF1F4;background:#FAFBFD;border-radius:4px;padding:12px 14px}
    .info-box h4{font-size:13px;color:var(--muted);margin-bottom:6px;font-weight:600}
    .chip-wrap{display:flex;flex-wrap:wrap;gap:6px}
    .chip{font-size:12px;font-weight:600;padding:2px 8px;border-radius:4px;background:#FFF;border:1px solid var(--line);color:#374151}
    .chip.active{background:var(--brand-soft);border-color:color-mix(in srgb, var(--brand) 30%, transparent);color:var(--brand)}

    /* Tabs */
    .tabs{display:flex;border-bottom:1px solid var(--line);margin-bottom:14px;gap:4px}
    .tab-btn{
      width:auto;margin:0;background:transparent;color:var(--muted);border:none;
      border-bottom:2px solid transparent;border-radius:0;padding:8px 12px;font-size:13.5px;
    }
    .tab-btn:hover{background:transparent;color:var(--brand)}
    .tab-btn.active{color:var(--brand);border-bottom-color:var(--brand);font-weight:700}

    /* Forms */
    label.flabel{display:block;font-size:12.5px;font-weight:600;color:#374151;margin-bottom:4px}
    input,select,button{
      width:100%;padding:9px 11px;margin:0 0 12px;
      border:1px solid #CBD5E1;border-radius:4px;font-family:inherit;font-size:14px;
      background:#FFF;color:var(--ink);transition:border-color .15s;
    }
    input:focus,select:focus{outline:none;border-color:var(--brand)}
    button{
      background:var(--brand);color:#FFF;font-weight:600;border:none;
      cursor:pointer;padding:10px 16px;border-radius:4px;transition:background .15s;
    }
    button:hover{background:var(--brand-dark)}
    button:disabled{opacity:.6;cursor:not-allowed}

    /* Tables */
    .filter-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
    .filter-bar select{width:auto;min-width:135px;margin:0;padding:7px 10px;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:13.5px}
    th{background:#F8FAFC;color:#374151;font-weight:700;padding:9px 11px;border-bottom:1px solid var(--line);border-top:1px solid var(--line);text-align:left;white-space:nowrap}
    td{padding:9px 11px;border-bottom:1px solid #EEF1F4}
    tbody tr:hover{background:#FAFBFD}
    .badge-cls{display:inline-block;background:var(--brand-soft);color:var(--brand);font-weight:700;font-size:12px;padding:1px 7px;border-radius:4px;white-space:nowrap}

    /* Board-Standard Online Result Sheet */
    .res-grid{display:grid;grid-template-columns:1.1fr 1.1fr 0.8fr auto;gap:10px;align-items:end}
    .marksheet-box{
      margin-top:14px;border:2px solid var(--brand);border-radius:4px;background:#FFFFFF;padding:18px;
    }
    .ms-top{
      display:flex;justify-content:space-between;align-items:center;gap:12px;
      border-bottom:2px solid var(--brand);padding-bottom:12px;margin-bottom:14px;
    }
    .ms-info-grid{
      display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;
      background:#FAFBFD;border:1px solid var(--line);padding:10px 12px;border-radius:4px;
      margin-bottom:14px;font-size:13.5px;
    }
    .ms-summary{
      margin-top:14px;padding:12px 14px;background:#FAFBFD;border:1px solid var(--line);
      border-radius:4px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;
    }
    .ms-status-pill{padding:3px 12px;border-radius:4px;font-weight:700;font-size:13px}
    .ms-pass{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0}
    .ms-fail{background:#FEF2F2;color:#991B1B;border:1px solid #FECACA}
    .grade-pill{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;padding:1px 8px;border-radius:4px;font-weight:700;font-size:12px}
    .grade-pill.fail{background:#FEF2F2;color:#991B1B;border-color:#FECACA}
    .btn-sm{width:auto;padding:6px 12px;margin:0;font-size:12.5px;background:#374151}
    .btn-outline{width:auto;padding:6px 12px;margin:0;font-size:12.5px;background:#FFF;color:#374151;border:1px solid var(--line)}
    .btn-outline:hover{background:#F8FAFC}

    /* Staff List */
    .staff-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #EEF1F4}
    .staff-row:last-child{border-bottom:none;padding-bottom:0}
    .staff-row:first-child{padding-top:0}
    .avatar{
      width:36px;height:36px;border-radius:50%;background:#F3F5F8;border:1px solid var(--line);
      color:var(--brand);display:grid;place-items:center;font-weight:700;font-size:12.5px;flex-shrink:0;
    }

    /* Principal */
    .quote-box{border-left:3px solid var(--accent);padding:2px 0 2px 14px;color:#374151;font-size:14.2px;text-align:justify}

    /* Modal */
    .modal-backdrop{
      position:fixed;inset:0;background:rgba(15,23,42,.55);
      display:none;align-items:center;justify-content:center;padding:16px;z-index:80;
    }
    .modal-backdrop.open{display:flex}
    .modal{background:#FFF;border:1px solid var(--line);border-radius:6px;max-width:640px;width:100%;box-shadow:0 20px 40px rgba(15,23,42,.22);overflow:hidden}
    .modal-head{padding:16px 20px;background:#FAFBFD;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
    .modal-body{padding:20px;max-height:72vh;overflow-y:auto}
    .modal-foot{padding:12px 20px;background:#FAFBFD;border-top:1px solid var(--line);display:flex;justify-content:flex-end;gap:8px}
    .modal-close{width:auto;margin:0;padding:4px 9px;background:#E5E7EB;color:#111827;border-radius:4px;font-size:13px}

    .alert{padding:10px 12px;border-radius:4px;font-size:13.5px;font-weight:600;margin-top:8px}
    .alert-ok{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0}
    .alert-err{background:#FEF2F2;color:#991B1B;border:1px solid #FECACA}
    .alert-warn{background:#FFFBEB;color:#92400E;border:1px solid #FDE68A}

    footer{background:#091426;color:#CBD5E1;padding:28px 0;font-size:13.5px;border-top:3px solid var(--accent)}
    .foot-inner{display:flex;justify-content:space-between;flex-wrap:wrap;gap:18px;align-items:center}

    @media(max-width:920px){
      .fact-bar{grid-template-columns:repeat(2,1fr)}
      .fact-item:nth-child(2){border-right:none}
      .fact-item:nth-child(1),.fact-item:nth-child(2){border-bottom:1px solid var(--line)}
      .wrap{grid-template-columns:1fr}
      .res-grid{grid-template-columns:1fr 1fr}
    }
    @media(max-width:640px){
      .res-grid{grid-template-columns:1fr}
      .nav-toggle{display:inline-flex}
      .nav-links{display:none;flex-direction:column;width:100%;padding-bottom:8px}
      .nav-links.open{display:flex}
      .nav-inner{flex-wrap:wrap;padding-top:6px;padding-bottom:6px}
      .fact-val{font-size:16px}
    }
    @media print{
      .gov-strip,.navbar,.ticker-bar,.hero-actions,.news-filters,.filter-bar,.btn-sm,.btn-outline,aside,footer,.res-grid,.modal-foot,.modal-close{display:none !important}
      .wrap{display:block;margin:0}
      .panel{border:none}
    }
  </style>
</head>
<body>
  <div class="gov-strip">
    <div class="container gov-inner">
      <div class="gov-meta">
        <span>EIIN: <b>${esc(t.eiin || 'N/A')}</b></span>
        <span>শিক্ষাবর্ষ: <b>${esc(currentSessionText)}</b></span>
        <span>ফোন: <b>${esc(t.phone || 'সংযুক্ত হচ্ছে')}</b></span>
      </div>
      <span>${esc(t.address || 'বাংলাদেশ')}</span>
    </div>
  </div>

  <header class="inst-header">
    <div class="container inst-inner">
      <div class="inst-brand">
        <img src="${esc(logoSrc)}" onerror="this.onerror=null;this.src='/logo.svg'" alt="${esc(t.name)}" class="inst-logo">
        <div>
          <h1 class="inst-title">${esc(t.name)}</h1>
          <div class="inst-meta">${esc(t.motto || 'জ্ঞানই শক্তি — আদর্শ ও মানসম্মত শিক্ষার অঙ্গীকার')}</div>
        </div>
      </div>
      <div class="hero-actions">
        <a href="#results" class="hero-ghost">ফলাফল দেখুন</a>
        <a href="#admission" class="hero-ghost">ভর্তি ও ট্র্যাকিং</a>
        <a href="/app.html?school=${encodeURIComponent(sub)}" class="portal-btn">পোর্টাল লগইন →</a>
      </div>
    </div>
  </header>

  <nav class="navbar">
    <div class="container nav-inner">
      <button type="button" class="nav-toggle" onclick="toggleNav()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        মেনু
      </button>
      <div class="nav-links" id="navLinks">
        <a href="#notices" onclick="closeNav()">সংবাদ ও নোটিশ</a>
        <a href="#results" onclick="closeNav()">ফলাফল</a>
        <a href="#about" onclick="closeNav()">পরিচিতি ও সেশন</a>
        <a href="#routine" onclick="closeNav()">ক্লাস রুটিন</a>
        <a href="#admission" onclick="closeNav()">অনলাইন ভর্তি</a>
        <a href="#verify" onclick="closeNav()">সনদ যাচাই</a>
        <a href="#teachers" onclick="closeNav()">শিক্ষকমণ্ডলী</a>
      </div>
    </div>
  </nav>

  <div class="ticker-bar">
    <div class="container ticker-inner">
      <span class="ticker-tag">সর্বশেষ সংবাদ</span>
      <span class="ticker-text" onclick="openFirstNotice()" title="বিস্তারিত পড়তে ক্লিক করুন">${esc(latestNotice)}</span>
    </div>
  </div>

  <div class="container">
    <div class="fact-bar">
      <div class="fact-item"><div class="fact-label">প্রতিষ্ঠানের EIIN</div><div class="fact-val">${esc(t.eiin || 'N/A')}</div></div>
      <div class="fact-item"><div class="fact-label">নিয়মিত শিক্ষার্থী</div><div class="fact-val">${stdCount?.cnt || 0}+ জন</div></div>
      <div class="fact-item"><div class="fact-label">শিক্ষক ও কর্মকর্তা</div><div class="fact-val">${staff.results.length} জন</div></div>
      <div class="fact-item"><div class="fact-label">চলমান শিক্ষাবর্ষসমূহ</div><div class="fact-val" style="font-size:15px;margin-top:4px">${esc(currentSessionText)}</div></div>
    </div>
  </div>

  <main class="container wrap">
    <div>
      <section class="panel" id="notices">
        <div class="panel-head">
          <span>সংবাদ, প্রেস বিজ্ঞপ্তি ও নোটিশ বোর্ড</span>
          <span class="panel-sub">বিস্তারিত পড়তে যেকোনো সংবাদে ক্লিক করুন</span>
        </div>
        <div class="panel-body">
          ${
            notices.results.length
              ? `<div class="news-filters">
                  <button type="button" class="cat-pill active" onclick="filterNewsCat('',this)">সকল</button>
                  ${newsCategories.map((cat) => `<button type="button" class="cat-pill" onclick="filterNewsCat('${esc(cat)}',this)">${esc(cat)}</button>`).join('')}
                  <input type="search" id="noticeSearch" placeholder="সংবাদ খুঁজুন..." oninput="filterNotices()" style="margin:0 0 0 auto;width:210px;padding:5px 10px;font-size:13px">
                </div>`
              : ''
          }
          <div id="noticeList">
            ${
              notices.results
                .map((n: any, idx: number) => {
                  const detail = n.body || n.description || n.content || '';
                  const cat = n.category || 'বিজ্ঞপ্তি';
                  return `<div class="notice-row" data-cat="${esc(cat)}" data-title="${esc((String(n.title || '') + ' ' + String(detail)).toLowerCase())}" onclick="openNotice(${idx})">
                    <div class="notice-left">
                      <span class="date-tag">${esc(n.published_date || 'সাম্প্রতিক')}</span>
                      <div>
                        <div class="notice-title"><span class="cat-badge">${esc(cat)}</span>${esc(n.title)}</div>
                        ${detail ? `<div class="notice-excerpt">${esc(String(detail).slice(0, 120))}${String(detail).length > 120 ? '...' : ''}</div>` : ''}
                      </div>
                    </div>
                    <span class="notice-arrow">পড়ুন →</span>
                  </div>`;
                })
                .join('') || '<p style="color:#5B6472">এই মুহূর্তে কোনো সংবাদ বা নোটিশ প্রকাশিত হয়নি।</p>'
            }
          </div>
        </div>
      </section>

      <section class="panel" id="results">
        <div class="panel-head">
          <span>অনলাইন ফলাফল ও মার্কশিট অনুসন্ধান</span>
          <span class="panel-sub">${Number(t.result_published) === 0 ? 'ফলাফল প্রক্রিয়াধীন' : 'পরীক্ষা, শ্রেণি ও রোল দিয়ে দেখুন'}</span>
        </div>
        <div class="panel-body">
          ${
            Number(t.result_published) === 0
              ? '<div class="alert alert-warn" style="margin-top:0">বর্তমানে পরীক্ষার ফলাফল প্রক্রিয়াধীন রয়েছে। প্রকাশিত হলে এখান থেকে দেখতে পারবেন।</div>'
              : `<form onsubmit="checkRes(event)" class="res-grid">
                  <div>
                    <label class="flabel" for="rexam">পরীক্ষার নাম</label>
                    <select id="rexam" style="margin:0">
                      <option value="">সর্বশেষ / সকল পরীক্ষা</option>
                      ${examNames.map((ex) => `<option value="${esc(ex)}">${esc(ex)}</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="flabel" for="rcls">শ্রেণি</label>
                    <select id="rcls" style="margin:0">
                      ${allClasses.map((cl) => `<option value="${esc(cl)}">${esc(cl)}</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="flabel" for="rroll">রোল নম্বর</label>
                    <input id="rroll" type="number" min="1" placeholder="যেমন: 101" required style="margin:0">
                  </div>
                  <button id="rbtn" type="submit" style="margin:0;width:auto;padding:10px 20px">ফলাফল দেখুন</button>
                </form>
                <div id="rbox"></div>`
          }
        </div>
      </section>

      <section class="panel" id="about">
        <div class="panel-head">
          <span>প্রতিষ্ঠান পরিচিতি, শিক্ষাবর্ষ ও ক্যাম্পাস</span>
          <span class="panel-sub">একাডেমিক কাঠামো</span>
        </div>
        <div class="panel-body">
          <div class="info-grid">
            <div class="info-box">
              <h4>চলমান শিক্ষাবর্ষ ও সেশনসমূহ</h4>
              <div class="chip-wrap">
                ${
                  sessions.results.length
                    ? sessions.results
                        .map(
                          (s: any) =>
                            `<span class="chip ${Number(s.is_current) === 1 ? 'active' : ''}">${esc(s.session_name)}${Number(s.is_current) === 1 ? ' (চলমান)' : ''}</span>`
                        )
                        .join('')
                    : `<span class="chip active">${esc(currentSessionText)} (চলমান)</span>`
                }
              </div>
            </div>
            <div class="info-box">
              <h4>ক্যাম্পাস ও শাখা</h4>
              <div class="chip-wrap">
                ${
                  branches.results.length
                    ? branches.results
                        .map(
                          (b: any) =>
                            `<span class="chip ${Number(b.is_main) === 1 ? 'active' : ''}">${esc(b.name)}</span>`
                        )
                        .join('')
                    : '<span class="chip active">মূল ক্যাম্পাস</span>'
                }
              </div>
            </div>
            <div class="info-box">
              <h4>পাঠদানকৃত শ্রেণিসমূহ</h4>
              <div class="chip-wrap">
                ${allClasses.map((cl) => `<span class="chip">${esc(cl)}</span>`).join('')}
              </div>
            </div>
          </div>
        </div>
      </section>

      ${webBlocks.results
        .map(
          (wb: any) => `<section class="panel">
            <div class="panel-head"><span>${esc(wb.title)}</span></div>
            <div class="panel-body" style="white-space:pre-line;color:#374151">${esc(wb.content)}</div>
          </section>`
        )
        .join('')}

      <section class="panel" id="routine">
        <div class="panel-head">
          <span>ক্লাস রুটিন</span>
          <button type="button" class="btn-outline" onclick="window.print()">রুটিন প্রিন্ট</button>
        </div>
        <div class="panel-body">
          ${
            routines.results.length
              ? `<div class="filter-bar">
                  <select id="rtClass" onchange="filterRoutine()">
                    <option value="">সকল শ্রেণি</option>
                    ${routineClasses.map((cl) => `<option value="${esc(cl)}">${esc(cl)}</option>`).join('')}
                  </select>
                  <select id="rtDay" onchange="filterRoutine()">
                    <option value="">সকল বার</option>
                    ${routineDays.map((dy) => `<option value="${esc(dy)}">${esc(dy)}</option>`).join('')}
                  </select>
                  <button type="button" class="btn-outline" onclick="filterToday()">আজকের ক্লাস</button>
                </div>`
              : ''
          }
          <div style="overflow-x:auto">
            <table>
              <thead><tr><th>শ্রেণি</th><th>বার</th><th>সময়</th><th>বিষয়</th><th>শিক্ষক</th></tr></thead>
              <tbody id="routineBody">
                ${
                  routines.results
                    .map(
                      (r: any) =>
                        `<tr data-class="${esc(r.class_name)}" data-day="${esc(r.day_name)}">
                          <td><span class="badge-cls">${esc(r.class_name)}</span></td>
                          <td>${esc(r.day_name)}</td>
                          <td style="white-space:nowrap">${esc(r.time_slot)}</td>
                          <td><b>${esc(r.subject)}</b></td>
                          <td>${esc(r.teacher_name || '-')}</td>
                        </tr>`
                    )
                    .join('') || '<tr><td colspan="5" style="color:#5B6472;text-align:center;padding:18px">রুটিন হালনাগাদ করা হচ্ছে।</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>

    <aside>
      <section class="panel">
        <div class="panel-head"><span>অধ্যক্ষ / প্রধান শিক্ষকের বাণী</span></div>
        <div class="panel-body">
          <div class="quote-box">${esc(
            t.principal_msg ||
              'আমাদের প্রতিষ্ঠানের মূল লক্ষ্য হলো শিক্ষার্থীদের নৈতিক, আধুনিক ও মানসম্মত শিক্ষায় গড়ে তোলা যাতে তারা ভবিষ্যতের চ্যালেঞ্জ মোকাবিলা করতে পারে।'
          )}</div>
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line)">
            <b style="color:var(--ink)">${esc(t.principal_name || 'প্রধান শিক্ষক / অধ্যক্ষ')}</b><br>
            <small style="color:var(--muted)">${esc(t.name)}</small>
          </div>
        </div>
      </section>

      <section class="panel" id="admission">
        <div class="panel-head">
          <span>অনলাইন ভর্তি কেন্দ্র</span>
          <span class="panel-sub">চলমান সেশন</span>
        </div>
        <div class="panel-body">
          <div class="tabs">
            <button type="button" id="tabApplyBtn" class="tab-btn active" onclick="switchAdmTab('apply')">নতুন আবেদন</button>
            <button type="button" id="tabTrackBtn" class="tab-btn" onclick="switchAdmTab('track')">আবেদন যাচাই</button>
          </div>

          <div id="tabApply">
            <form onsubmit="applyOnline(event)">
              <label class="flabel" for="aname">শিক্ষার্থীর পূর্ণ নাম</label>
              <input id="aname" placeholder="শিক্ষার্থীর নাম লিখুন" required>
              <label class="flabel" for="acls">আবেদনকৃত শ্রেণি</label>
              <select id="acls">
                ${allClasses.map((cl) => `<option value="${esc(cl)}">${esc(cl)}</option>`).join('')}
              </select>
              <label class="flabel" for="aphone">অভিভাবকের মোবাইল নম্বর</label>
              <input id="aphone" type="tel" placeholder="017XXXXXXXX" required>
              <label class="flabel" for="aprev">পূর্ববর্তী প্রতিষ্ঠানের নাম</label>
              <input id="aprev" placeholder="ঐচ্ছিক">
              <button id="abtn" type="submit" style="margin-bottom:2px">আবেদন জমা দিন</button>
            </form>
            <div id="amsg"></div>
          </div>

          <div id="tabTrack" style="display:none">
            <form onsubmit="trackAdmission(event)">
              <label class="flabel" for="tphone">আবেদনে ব্যবহৃত মোবাইল নম্বর</label>
              <input id="tphone" type="tel" placeholder="017XXXXXXXX" required>
              <button id="tbtn" type="submit" style="margin-bottom:2px">অবস্থা দেখুন</button>
            </form>
            <div id="tmsg"></div>
          </div>
        </div>
      </section>

      <section class="panel" id="verify">
        <div class="panel-head"><span>সার্টিফিকেট ও প্রশংসাপত্র যাচাই</span></div>
        <div class="panel-body">
          <form onsubmit="verifyCert(event)" style="display:flex;gap:8px;align-items:center">
            <input id="vcode" placeholder="সার্টিফিকেট কোড লিখুন..." required style="margin:0">
            <button type="submit" style="width:auto;margin:0;white-space:nowrap">যাচাই</button>
          </form>
          <small style="display:block;color:var(--muted);margin-top:7px">প্রতিষ্ঠান প্রদত্ত ডিজিটাল সনদের সত্যতা যাচাই করুন।</small>
        </div>
      </section>

      <section class="panel" id="teachers">
        <div class="panel-head">
          <span>শিক্ষকমণ্ডলী ও স্টাফ</span>
          <span class="panel-sub">${staff.results.length} জন</span>
        </div>
        <div class="panel-body">
          ${
            staff.results
              .map(
                (s: any) => `<div class="staff-row">
                  <div class="avatar">${esc(getInitials(s.name))}</div>
                  <div style="min-width:0">
                    <b style="display:block;font-size:14px;color:var(--ink)">${esc(s.name)}</b>
                    <small style="color:var(--muted)">${esc(s.designation || 'শিক্ষক')}</small>
                  </div>
                </div>`
              )
              .join('') || '<p style="color:#5B6472">তালিকা হালনাগাদ হচ্ছে।</p>'
          }
        </div>
      </section>

      <section class="panel" id="contact">
        <div class="panel-head"><span>যোগাযোগ ও অফিস সময়</span></div>
        <div class="panel-body" style="font-size:13.8px;color:#374151">
          <p style="margin-bottom:6px"><b>ঠিকানা:</b> ${esc(t.address || 'বাংলাদেশ')}</p>
          <p style="margin-bottom:6px"><b>ফোন:</b> ${esc(t.phone || 'সংযুক্ত হচ্ছে')}</p>
          <p style="margin-bottom:10px"><b>অফিস সময়:</b> রবি – বৃহস্পতি (সকাল ৯:০০ – বিকাল ৪:০০)</p>
          <a href="/app.html?school=${encodeURIComponent(sub)}" style="color:var(--brand);font-weight:700;text-decoration:none">শিক্ষার্থী ও অভিভাবক পোর্টালে যান →</a>
        </div>
      </section>
    </aside>
  </main>

  <footer>
    <div class="container foot-inner">
      <div>
        <b style="color:#FFF;font-size:15.5px">${esc(t.name)}</b><br>
        <span>${esc(t.address || '')}${t.eiin ? ` • EIIN: ${esc(t.eiin)}` : ''}${t.phone ? ` • ফোন: ${esc(t.phone)}` : ''}</span>
      </div>
      <div style="text-align:right">
        <a href="/app.html?school=${encodeURIComponent(sub)}" style="color:#F3D283;text-decoration:none;font-weight:700">স্টাফ / শিক্ষার্থী পোর্টাল লগইন →</a><br>
        <small style="color:#94A3B8">© ${new Date().getFullYear()} ${esc(t.name)} • EduCore</small>
      </div>
    </div>
  </footer>

  <div class="modal-backdrop" id="noticeModal" onclick="if(event.target===this)closeModal()">
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head">
        <div>
          <span class="cat-badge" id="mCat"></span>
          <span class="date-tag" id="mDate"></span>
          <h3 id="mTitle" style="font-size:18px;margin-top:8px;line-height:1.35"></h3>
        </div>
        <button type="button" class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body">
        <div id="mBody" style="white-space:pre-line;color:#1F2937;font-size:15px;line-height:1.8"></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn-outline" onclick="window.print()">সংবাদ প্রিন্ট করুন</button>
        <button type="button" class="btn-sm" onclick="closeModal()">বন্ধ করুন</button>
      </div>
    </div>
  </div>

  <script>
    const SUB = ${safeJs(sub)};
    const SCHOOL_NAME = ${safeJs(t.name)};
    const SCHOOL_EIIN = ${safeJs(t.eiin || 'N/A')};
    const SCHOOL_LOGO = ${safeJs(logoSrc)};
    const NOTICES = ${safeJs(
      notices.results.map((n: any) => ({
        title: n.title || '',
        date: n.published_date || 'সাম্প্রতিক',
        category: n.category || 'বিজ্ঞপ্তি',
        body: n.body || n.description || n.content || '',
      }))
    )};
    let activeNewsCat = '';

    function escHtml(s){
      return String(s ?? '').replace(/[&<>"']/g, function(m){
        return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];
      });
    }

    function toggleNav(){ document.getElementById('navLinks').classList.toggle('open'); }
    function closeNav(){ document.getElementById('navLinks').classList.remove('open'); }

    function openNotice(idx){
      const n = NOTICES[idx];
      if(!n) return;
      document.getElementById('mCat').textContent = n.category || 'বিজ্ঞপ্তি';
      document.getElementById('mDate').textContent = n.date;
      document.getElementById('mTitle').textContent = n.title;
      document.getElementById('mBody').textContent = n.body || n.title + '\\n\\n(বিস্তারিত তথ্যের জন্য প্রতিষ্ঠান অফিসের সাথে যোগাযোগ করুন।)';
      document.getElementById('noticeModal').classList.add('open');
    }
    function openFirstNotice(){ if(NOTICES.length) openNotice(0); }
    function closeModal(){ document.getElementById('noticeModal').classList.remove('open'); }
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape') closeModal(); });

    function filterNewsCat(cat, btn){
      activeNewsCat = cat;
      document.querySelectorAll('.news-filters .cat-pill').forEach(function(b){ b.classList.remove('active'); });
      if(btn) btn.classList.add('active');
      filterNotices();
    }

    function filterNotices(){
      const q = (document.getElementById('noticeSearch')?.value || '').trim().toLowerCase();
      document.querySelectorAll('#noticeList .notice-row').forEach(function(el){
        const title = el.getAttribute('data-title') || '';
        const cat = el.getAttribute('data-cat') || '';
        const matchQ = !q || title.indexOf(q) !== -1;
        const matchC = !activeNewsCat || cat === activeNewsCat;
        el.style.display = (matchQ && matchC) ? 'flex' : 'none';
      });
    }

    function filterRoutine(){
      const cls = document.getElementById('rtClass').value;
      const day = document.getElementById('rtDay').value;
      document.querySelectorAll('#routineBody tr[data-class]').forEach(function(tr){
        const matchCls = !cls || tr.getAttribute('data-class') === cls;
        const matchDay = !day || tr.getAttribute('data-day') === day;
        tr.style.display = (matchCls && matchDay) ? '' : 'none';
      });
    }

    function filterToday(){
      const daySel = document.getElementById('rtDay');
      if(!daySel) return;
      const enDays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      const bnDays = ['রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার','শনিবার'];
      const idx = new Date().getDay();
      const targets = [enDays[idx].toLowerCase(), enDays[idx].slice(0,3).toLowerCase(), bnDays[idx]];
      let matched = '';
      for(let i = 0; i < daySel.options.length; i++){
        const val = daySel.options[i].value.trim().toLowerCase();
        if(val && targets.some(function(t){ return val.indexOf(t) !== -1; })){
          matched = daySel.options[i].value;
          break;
        }
      }
      daySel.value = matched;
      filterRoutine();
    }

    function switchAdmTab(tab){
      const isApply = tab === 'apply';
      document.getElementById('tabApply').style.display = isApply ? 'block' : 'none';
      document.getElementById('tabTrack').style.display = isApply ? 'none' : 'block';
      document.getElementById('tabApplyBtn').classList.toggle('active', isApply);
      document.getElementById('tabTrackBtn').classList.toggle('active', !isApply);
    }

    function verifyCert(e){
      e.preventDefault();
      const code = document.getElementById('vcode').value.trim();
      if(code) window.location.href = '/verify/' + encodeURIComponent(code);
    }

    async function applyOnline(e){
      e.preventDefault();
      const btn = document.getElementById('abtn');
      const msg = document.getElementById('amsg');
      const applicantName = document.getElementById('aname').value.trim();
      const targetClass = document.getElementById('acls').value;
      const guardianPhone = document.getElementById('aphone').value.trim();
      const previousSchool = document.getElementById('aprev').value.trim();

      if(guardianPhone.replace(/\\D/g,'').length < 10){
        msg.innerHTML = '<div class="alert alert-warn">অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন।</div>';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'জমা হচ্ছে...';
      msg.innerHTML = '';

      try{
        const r = await fetch('/api/public/' + encodeURIComponent(SUB) + '/apply', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ applicantName, targetClass, guardianPhone, previousSchool })
        });
        if(r.ok){
          msg.innerHTML = '<div class="alert alert-ok">আবেদন সফলভাবে জমা হয়েছে! "আবেদন যাচাই" ট্যাব থেকে অবস্থা দেখতে পারবেন।</div>';
          e.target.reset();
        }else{
          const err = await r.json().catch(function(){ return {}; });
          msg.innerHTML = '<div class="alert alert-err">' + escHtml(err.error || 'আবেদন জমা দিতে সমস্যা হয়েছে।') + '</div>';
        }
      }catch(_){
        msg.innerHTML = '<div class="alert alert-err">নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।</div>';
      }finally{
        btn.disabled = false;
        btn.textContent = 'আবেদন জমা দিন';
      }
    }

    async function trackAdmission(e){
      e.preventDefault();
      const btn = document.getElementById('tbtn');
      const msg = document.getElementById('tmsg');
      const phone = document.getElementById('tphone').value.trim();

      btn.disabled = true;
      btn.textContent = 'যাচাই হচ্ছে...';
      msg.innerHTML = '';

      try{
        const r = await fetch('/api/public/' + encodeURIComponent(SUB) + '/admission-status?phone=' + encodeURIComponent(phone));
        const d = await r.json().catch(function(){ return {}; });
        if(!r.ok){
          msg.innerHTML = '<div class="alert alert-err">' + escHtml(d.error || 'তথ্য পাওয়া যায়নি।') + '</div>';
          return;
        }
        const apps = Array.isArray(d.applications) ? d.applications : [];
        if(!apps.length){
          msg.innerHTML = '<div class="alert alert-warn">এই মোবাইল নম্বরে কোনো আবেদন পাওয়া যায়নি।</div>';
          return;
        }
        msg.innerHTML = apps.map(function(a){
          const st = String(a.status || 'pending').toLowerCase();
          const label = st === 'approved' ? 'অনুমোদিত (Approved)' : (st === 'rejected' ? 'বাতিল (Rejected)' : 'পর্যালোচনাধীন (Pending)');
          const cls = st === 'approved' ? 'alert-ok' : (st === 'rejected' ? 'alert-err' : 'alert-warn');
          return '<div class="alert ' + cls + '" style="margin-top:8px">' +
            '<div><b>' + escHtml(a.applicant_name) + '</b> (' + escHtml(a.target_class) + ')</div>' +
            '<div style="font-size:12.5px;margin-top:2px">অবস্থা: ' + escHtml(label) + '</div>' +
          '</div>';
        }).join('');
      }catch(_){
        msg.innerHTML = '<div class="alert alert-err">সার্ভারের সাথে সংযোগ করা যায়নি।</div>';
      }finally{
        btn.disabled = false;
        btn.textContent = 'অবস্থা দেখুন';
      }
    }

    async function checkRes(e){
      e.preventDefault();
      const btn = document.getElementById('rbtn');
      const box = document.getElementById('rbox');
      const exam = document.getElementById('rexam').value;
      const cls = document.getElementById('rcls').value;
      const roll = document.getElementById('rroll').value.trim();

      btn.disabled = true;
      btn.textContent = 'খোঁজা হচ্ছে...';
      box.innerHTML = '';

      try{
        const qs = '?class=' + encodeURIComponent(cls) + '&roll=' + encodeURIComponent(roll) + (exam ? '&exam=' + encodeURIComponent(exam) : '');
        const r = await fetch('/api/public/' + encodeURIComponent(SUB) + '/result' + qs);
        const d = await r.json().catch(function(){ return { error: 'তথ্য পড়া সম্ভব হয়নি।' }; });
        if(!r.ok){
          box.innerHTML = '<div class="alert alert-err">' + escHtml(d.error || 'ফলাফল পাওয়া যায়নি।') + '</div>';
          return;
        }
        const rows = Array.isArray(d.results) ? d.results : [];
        if(!rows.length){
          box.innerHTML = '<div class="alert alert-warn">এই শ্রেণি, পরীক্ষা ও রোলের কোনো ফলাফল পাওয়া যায়নি।</div>';
          return;
        }
        let total = 0, fullSum = 0, gpaSum = 0, gpaCnt = 0, hasFail = false;
        const trs = rows.map(function(x, i){
          const mk = Number(x.obtained_marks);
          const fm = Number(x.full_marks || 100);
          if(!isNaN(mk)) total += mk;
          if(!isNaN(fm)) fullSum += fm;
          const gp = Number(x.gpa);
          if(!isNaN(gp)){ gpaSum += gp; gpaCnt++; }
          const gr = String(x.grade || '').trim().toUpperCase();
          if(gr === 'F' || gp === 0) hasFail = true;
          const gCell = x.gpa !== undefined && x.gpa !== null ? Number(x.gpa).toFixed(2) : '-';
          return '<tr><td>' + (i + 1) + '</td><td><b>' + escHtml(x.subject) + '</b></td><td>' + escHtml(fm) + '</td><td><b>' + escHtml(x.obtained_marks) + '</b></td><td><span class="grade-pill ' + (gr === 'F' ? 'fail' : '') + '">' + escHtml(x.grade) + '</span></td><td>' + escHtml(gCell) + '</td></tr>';
        }).join('');

        const avgGpa = hasFail ? '0.00' : (gpaCnt ? (gpaSum / gpaCnt).toFixed(2) : '-');
        const statusText = hasFail ? 'অকৃতকার্য (FAILED)' : 'উত্তীর্ণ (PASSED)';
        const examTitle = rows[0].exam_name || exam || 'একাডেমিক পরীক্ষা';
        const stUid = rows[0].student_uid || '';

        box.innerHTML =
          '<div class="marksheet-box">' +
            '<div class="ms-top">' +
              '<div style="display:flex;align-items:center;gap:12px">' +
                '<img src="' + escHtml(SCHOOL_LOGO) + '" onerror="this.src=\\'/logo.svg\\'" style="width:48px;height:48px;object-fit:contain;border:1px solid #E2E8F0;padding:3px;border-radius:4px">' +
                '<div><b style="font-size:16px">' + escHtml(SCHOOL_NAME) + '</b><div style="font-size:12.5px;color:#525C6A">EIIN: ' + escHtml(SCHOOL_EIIN) + ' • <b>' + escHtml(examTitle) + '</b></div></div>' +
              '</div>' +
              '<button type="button" class="btn-sm" onclick="window.print()">মার্কশিট প্রিন্ট</button>' +
            '</div>' +
            '<div class="ms-info-grid">' +
              '<div>শিক্ষার্থী: <b>' + escHtml(rows[0].student_name) + '</b></div>' +
              (stUid ? '<div>আইডি: <b>' + escHtml(stUid) + '</b></div>' : '') +
              '<div>শ্রেণি: <b>' + escHtml(cls) + '</b></div>' +
              '<div>রোল নম্বর: <b>' + escHtml(roll) + '</b></div>' +
            '</div>' +
            '<table><thead><tr><th>ক্রম</th><th>বিষয়</th><th>পূর্ণ নম্বর</th><th>প্রাপ্ত নম্বর</th><th>গ্রেড</th><th>GP</th></tr></thead><tbody>' + trs + '</tbody></table>' +
            '<div class="ms-summary">' +
              '<div>ফলাফল: <span class="ms-status-pill ' + (hasFail ? 'ms-fail' : 'ms-pass') + '">' + statusText + '</span></div>' +
              '<div>মোট নম্বর: <b>' + escHtml(total) + ' / ' + escHtml(fullSum) + '</b> &nbsp;|&nbsp; চূড়ান্ত GPA: <b style="font-size:16px">' + escHtml(avgGpa) + '</b></div>' +
            '</div>' +
          '</div>';
      }catch(_){
        box.innerHTML = '<div class="alert alert-err">সার্ভারের সাথে সংযোগ করা যায়নি।</div>';
      }finally{
        btn.disabled = false;
        btn.textContent = 'ফলাফল দেখুন';
      }
    }
  </script>
</body>
</html>`;

  return c.html(html, 200, {
    'Cache-Control': 'public, max-age=15, stale-while-revalidate=120',
  });
}

publicSiteApp.get('/s/:sub', (c) => renderSchoolWebsite(c, c.req.param('sub')));

publicSiteApp.get('/', async (c) => {
  const h = c.req.header('host') || '';
  const sub = h.split('.')[0];
  if (sub && sub !== 'www' && sub !== 'app' && !h.includes('workers.dev') && !h.includes('localhost')) {
    if (await c.env.DB.prepare('SELECT subdomain FROM tenants WHERE subdomain = ?').bind(sub).first()) {
      return renderSchoolWebsite(c, sub);
    }
  }

  const origin = new URL(c.req.url).origin;
  const gVerify = c.env.GOOGLE_VERIFY
    ? `<meta name="google-site-verification" content="${esc(c.env.GOOGLE_VERIFY)}">`
    : '';
  const { results: schools } = await c.env.DB.prepare(
    "SELECT name, subdomain, eiin, address FROM tenants WHERE subscription_status = 'active' ORDER BY rowid DESC LIMIT 30"
  )
    .all<any>()
    .catch(() => ({ results: [] }));

  return c.html(
    `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>EduCore Bangladesh — সমন্বিত স্কুল ও কলেজ ব্যবস্থাপনা পোর্টাল</title>
  <meta name="description" content="বাংলাদেশের স্কুল ও কলেজের জন্য সমন্বিত শিক্ষার্থী ব্যবস্থাপনা, বোর্ড পরীক্ষার ফলাফল, হাজিরা, হিসাব, লাইব্রেরি ও অনলাইন পোর্টাল সিস্টেম।">
  <meta property="og:title" content="EduCore Bangladesh — Education Management Portal">
  <meta property="og:description" content="স্কুল ও কলেজের অফিশিয়াল ওয়েবসাইট, রেজাল্ট, ভর্তি এবং অ্যাডমিনিস্ট্রেশন পোর্টাল।">
  <meta property="og:image" content="${esc(origin)}/logo.svg">
  <link rel="canonical" href="${esc(origin)}/">
  ${gVerify}
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Hind Siliguri',system-ui,sans-serif;background:#F5F6F8;color:#111827;line-height:1.62}
    .top{background:#091426;color:#CBD5E1;font-size:12.5px;padding:6px 16px}
    .top-in{max-width:1140px;margin:auto;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}
    header{background:#FFFFFF;border-bottom:1px solid #DDE2E8;padding:12px 16px;position:sticky;top:0;z-index:20}
    .hd-in{max-width:1140px;margin:auto;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#0B1F3A}
    .btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border-radius:4px;text-decoration:none;font-weight:700;font-size:13.5px}
    .btn-primary{background:#0B1F3A;color:#FFFFFF}
    .btn-gold{background:#C89B3C;color:#091426}
    .hero{background:#0B1F3A;color:#FFFFFF;padding:48px 16px;border-bottom:3px solid #C89B3C}
    .hero-in{max-width:1140px;margin:auto}
    .hero h1{font-size:clamp(24px,3.2vw,32px);line-height:1.28;margin-bottom:10px;max-width:760px}
    .hero p{max-width:660px;color:#CBD5E1;font-size:15px;margin-bottom:20px}
    .wrap{max-width:1140px;margin:30px auto;padding:0 16px}
    .dir-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px}
    .search-box{padding:8px 12px;border:1px solid #CBD5E1;border-radius:4px;font-family:inherit;font-size:14px;width:270px;max-width:100%}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
    .card{background:#FFF;border:1px solid #DDE2E8;border-radius:5px;padding:18px;display:flex;flex-direction:column;justify-content:space-between}
    .card h3{color:#0B1F3A;font-size:16.5px;margin-bottom:6px}
    footer{background:#091426;color:#94A3B8;padding:24px 16px;font-size:13px;margin-top:44px;text-align:center;border-top:3px solid #C89B3C}
  </style>
</head>
<body>
  <div class="top"><div class="top-in"><span>বাংলাদেশের শিক্ষাপ্রতিষ্ঠানের ডিজিটাল ব্যবস্থাপনা সিস্টেম</span><span>সার্টিফাইড একাডেমিক পোর্টাল</span></div></div>
  <header>
    <div class="hd-in">
      <a href="/" class="brand">
        <img src="/logo.svg" alt="EduCore" style="width:38px;height:38px">
        <div><b style="font-size:18px;display:block;line-height:1.1">EduCore</b><small style="color:#5B6472">Education Management System</small></div>
      </a>
      <div style="display:flex;gap:8px">
        <a href="#schools" class="btn" style="border:1px solid #DDE2E8;color:#111827">প্রতিষ্ঠানের তালিকা</a>
        <a href="/app.html" class="btn btn-primary">পোর্টাল লগইন →</a>
      </div>
    </div>
  </header>

  <section class="hero">
    <div class="hero-in">
      <h1>স্কুল, কলেজ ও মাদ্রাসার সম্পূর্ণ একাডেমিক ও প্রশাসনিক প্ল্যাটফর্ম</h1>
      <p>শিক্ষার্থী নিবন্ধন, দৈনিক হাজিরা, বাংলাদেশ বোর্ড মানদণ্ডে পরীক্ষার ফলাফল, ফি ও হিসাবরক্ষণ, লাইব্রেরি, পরিবহন, হোস্টেল এবং শিক্ষার্থী-অভিভাবক-শিক্ষক পোর্টাল—একই ঠিকানায়।</p>
      <a href="/app.html" class="btn btn-gold">অ্যাডমিন / শিক্ষক / শিক্ষার্থী লগইন →</a>
    </div>
  </section>

  <main class="wrap">
    <div class="dir-head">
      <h2 style="color:#0B1F3A;font-size:20px" id="schools">নিবন্ধিত শিক্ষাপ্রতিষ্ঠানের ওয়েবসাইটসমূহ</h2>
      <input type="search" id="schoolSearch" class="search-box" placeholder="প্রতিষ্ঠানের নাম বা EIIN খুঁজুন..." oninput="filterSchools()">
    </div>
    <div class="grid" id="schoolGrid">
      ${
        schools
          .map(
            (s: any) => `
        <div class="card" data-q="${esc(`${s.name} ${s.eiin || ''} ${s.address || ''}`.toLowerCase())}">
          <div>
            <h3>${esc(s.name)}</h3>
            <p style="font-size:13px;color:#5B6472;margin-bottom:14px">EIIN: <b>${esc(s.eiin || 'N/A')}</b><br>${esc(s.address || 'বাংলাদেশ')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a href="/s/${encodeURIComponent(s.subdomain)}" class="btn btn-primary" style="padding:7px 13px;font-size:12.5px">ওয়েবসাইট দেখুন</a>
            <a href="/app.html?school=${encodeURIComponent(s.subdomain)}" class="btn" style="padding:7px 13px;font-size:12.5px;border:1px solid #DDE2E8;color:#111827">পোর্টাল</a>
          </div>
        </div>
      `
          )
          .join('') || '<div class="card"><p>নতুন প্রতিষ্ঠান যুক্ত করতে অ্যাডমিন প্যানেলে লগইন করুন।</p></div>'
      }
    </div>
  </main>

  <footer>© ${new Date().getFullYear()} EduCore Bangladesh • Education Management Ecosystem</footer>
  <script>
    function filterSchools(){
      const q = (document.getElementById('schoolSearch').value || '').trim().toLowerCase();
      document.querySelectorAll('#schoolGrid .card[data-q]').forEach(function(el){
        const text = el.getAttribute('data-q') || '';
        el.style.display = !q || text.indexOf(q) !== -1 ? 'flex' : 'none';
      });
    }
  </script>
</body>
</html>`,
    200,
    { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' }
  );
});
