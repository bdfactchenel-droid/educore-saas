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
  if (s.startsWith('/') || s.startsWith('https://') || s.startsWith('http://')) return s;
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

export async function renderSchoolWebsite(c: any, sub: string) {
  const t = await c.env.DB.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) {
    return c.html(
      `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>প্রতিষ্ঠান পাওয়া যায়নি</title></head>
      <body style="font-family:system-ui,sans-serif;background:#F6F7F9;color:#0F172A;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;text-align:center">
        <div style="background:#FFF;border:1px solid #DDE2E8;border-radius:6px;padding:32px;max-width:420px">
          <h2 style="margin:0 0 8px;font-size:20px">প্রতিষ্ঠানটি পাওয়া যায়নি</h2>
          <p style="margin:0 0 18px;color:#64748B;font-size:14px">অনুগ্রহ করে সঠিক ঠিকানা যাচাই করুন অথবা মূল পোর্টালে ফিরে যান।</p>
          <a href="/" style="display:inline-block;background:#0B1F3A;color:#FFF;text-decoration:none;padding:9px 18px;border-radius:5px;font-weight:600;font-size:14px">মূল পাতায় ফিরুন</a>
        </div>
      </body></html>`,
      404
    );
  }

  const [notices, routines, staff, webBlocks, stdCount] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 15')
      .bind(t.id)
      .all<any>()
      .catch(() => ({ results: [] })),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 60')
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
  ]);

  const brand = safeHex(t.brand_color, '#0B1F3A');
  const origin = new URL(c.req.url).origin;
  const pageUrl = `${origin}/s/${encodeURIComponent(sub)}`;
  const logoSrc = safeUrl(t.logo_url, '/logo.svg');
  const ogLogo = logoSrc.startsWith('http') ? logoSrc : `${origin}${logoSrc}`;
  const desc = `${t.name} — EIIN: ${t.eiin || 'N/A'}. ${
    t.motto || 'অফিশিয়াল শিক্ষা পোর্টাল, নোটিশ বোর্ড, ক্লাস রুটিন, অনলাইন ভর্তি ও ফলাফল।'
  }`;
  const gVerify = c.env.GOOGLE_VERIFY
    ? `<meta name="google-site-verification" content="${esc(c.env.GOOGLE_VERIFY)}">`
    : '';
  const latestNotice = notices.results[0]?.title || `${t.name}-এর অফিশিয়াল ওয়েব পোর্টালে স্বাগতম।`;

  const defaultClasses = [
    'Class 6',
    'Class 7',
    'Class 8',
    'Class 9',
    'Class 10',
    'Class 11',
    'Class 12',
  ];
  const routineClasses = Array.from(
    new Set(routines.results.map((r: any) => String(r.class_name || '').trim()).filter(Boolean))
  );
  const routineDays = Array.from(
    new Set(routines.results.map((r: any) => String(r.day_name || '').trim()).filter(Boolean))
  );
  const allClasses = Array.from(new Set([...defaultClasses, ...routineClasses]));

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
  <link rel="icon" href="${esc(logoSrc)}" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet">
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root{
      --brand:${brand};
      --brand-dark:color-mix(in srgb, ${brand} 84%, #000);
      --brand-soft:color-mix(in srgb, ${brand} 7%, #FFF);
      --accent:#C89B3C;
      --bg:#F5F6F8;
      --surface:#FFFFFF;
      --ink:#111827;
      --muted:#5B6472;
      --line:#DDE2E8;
      --radius:6px;
    }
    *{box-sizing:border-box;margin:0;padding:0}
    html{scroll-behavior:smooth}
    body{
      font-family:'Hind Siliguri','Plus Jakarta Sans',system-ui,sans-serif;
      background:var(--bg);
      color:var(--ink);
      font-size:15px;
      line-height:1.62;
      -webkit-font-smoothing:antialiased;
    }
    a{color:inherit}
    .container{max-width:1160px;margin:auto;padding:0 18px}

    /* Top Info Strip */
    .gov-strip{background:#09182E;color:#CBD5E1;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)}
    .gov-inner{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
    .gov-meta{display:flex;align-items:center;gap:14px;flex-wrap:wrap}

    /* Authoritative Masthead */
    .inst-header{
      background:var(--brand);
      color:#FFFFFF;
      padding:24px 0;
      border-bottom:3px solid var(--accent);
    }
    .inst-inner{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
    .inst-brand{display:flex;align-items:center;gap:16px;min-width:0}
    .inst-logo{
      width:66px;height:66px;object-fit:contain;background:#FFF;padding:6px;
      border-radius:6px;border:1px solid rgba(255,255,255,.25);flex-shrink:0;
    }
    .inst-title{font-size:clamp(20px,2.8vw,27px);font-weight:700;line-height:1.22;letter-spacing:-.01em}
    .inst-meta{font-size:13.5px;color:rgba(255,255,255,.84);margin-top:3px}
    .hero-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    .portal-btn{
      background:var(--accent);color:#09182E !important;
      padding:8px 16px;border-radius:5px;text-decoration:none;
      font-weight:700;font-size:13.5px;white-space:nowrap;
      display:inline-flex;align-items:center;gap:6px;transition:filter .15s;
    }
    .portal-btn:hover{filter:brightness(1.06)}
    .hero-ghost{
      color:#FFFFFF !important;border:1px solid rgba(255,255,255,.35);
      padding:7px 14px;border-radius:5px;text-decoration:none;
      font-weight:600;font-size:13.5px;transition:background .15s;
    }
    .hero-ghost:hover{background:rgba(255,255,255,.1)}

    /* Sticky Navbar */
    .navbar{background:#FFFFFF;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:40}
    .nav-inner{display:flex;align-items:center;justify-content:space-between;min-height:46px}
    .nav-links{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
    .nav-links::-webkit-scrollbar{display:none}
    .nav-links a{
      padding:11px 14px;text-decoration:none;font-size:13.5px;font-weight:600;
      color:#374151;border-bottom:2px solid transparent;white-space:nowrap;transition:color .15s, border-color .15s;
    }
    .nav-links a:hover{color:var(--brand);border-bottom-color:var(--brand)}
    .nav-toggle{
      display:none;align-items:center;gap:6px;background:#FFF;color:var(--ink);
      border:1px solid var(--line);width:auto;padding:6px 11px;margin:0;
      border-radius:5px;font-size:13px;font-weight:600;cursor:pointer;
    }

    /* Announcement Strip */
    .ticker-bar{background:#FAF7F0;border-bottom:1px solid #EAE2D0;padding:8px 0;font-size:13.5px}
    .ticker-inner{display:flex;align-items:center;gap:12px;overflow:hidden}
    .ticker-tag{
      border-left:3px solid #B45309;padding-left:8px;color:#92400E;
      font-size:12px;font-weight:700;white-space:nowrap;flex-shrink:0;text-transform:uppercase;
    }
    .ticker-text{font-weight:600;color:#1F2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
    .ticker-text:hover{color:var(--brand);text-decoration:underline}

    /* Architectural Fact Bar (No Emojis) */
    .fact-bar{
      margin:20px auto 0;background:var(--surface);border:1px solid var(--line);
      border-radius:var(--radius);display:grid;grid-template-columns:repeat(4,1fr);
    }
    .fact-item{padding:14px 18px;border-right:1px solid var(--line)}
    .fact-item:last-child{border-right:none}
    .fact-label{font-size:12px;color:var(--muted);font-weight:600}
    .fact-val{font-size:19px;font-weight:700;color:var(--ink);margin-top:2px;font-variant-numeric:tabular-nums}

    /* Main Grid */
    .wrap{margin:20px auto 40px;display:grid;grid-template-columns:1.6fr 1fr;gap:20px;align-items:start}
    .panel{
      background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);
      margin-bottom:20px;overflow:hidden;scroll-margin-top:60px;
    }
    .panel-head{
      background:#FAFBFD;border-bottom:1px solid var(--line);padding:12px 18px;
      font-size:15.5px;font-weight:700;color:var(--ink);
      display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;
    }
    .panel-sub{font-size:12px;color:var(--muted);font-weight:500}
    .panel-body{padding:18px}

    /* Notices */
    .notice-tools{margin-bottom:12px}
    .notice-row{
      padding:11px 6px;border-bottom:1px solid #EEF1F4;display:flex;
      gap:12px;align-items:flex-start;justify-content:space-between;
      cursor:pointer;transition:background .12s;
    }
    .notice-row:hover{background:#F8FAFC}
    .notice-row:last-child{border-bottom:none}
    .notice-left{display:flex;gap:12px;align-items:flex-start;min-width:0}
    .date-tag{
      background:#F3F5F8;border:1px solid #DCE1E8;color:#334155;
      font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:4px;
      white-space:nowrap;flex-shrink:0;font-variant-numeric:tabular-nums;
    }
    .notice-title{font-weight:600;color:var(--ink);font-size:14.5px}
    .notice-arrow{color:var(--muted);font-size:12px;white-space:nowrap;padding-top:2px}

    /* Forms & Controls */
    label.flabel{display:block;font-size:12.5px;font-weight:600;color:#374151;margin-bottom:4px}
    input,select,button{
      width:100%;padding:9px 11px;margin:0 0 12px;
      border:1px solid #CBD5E1;border-radius:5px;font-family:inherit;font-size:14px;
      background:#FFF;color:var(--ink);transition:border-color .15s;
    }
    input:focus,select:focus{outline:none;border-color:var(--brand)}
    button{
      background:var(--brand);color:#FFF;font-weight:600;border:none;
      cursor:pointer;padding:10px 16px;border-radius:5px;transition:background .15s;
    }
    button:hover{background:var(--brand-dark)}
    button:disabled{opacity:.6;cursor:not-allowed}

    /* Tables */
    .filter-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .filter-bar select{width:auto;min-width:140px;margin:0;padding:7px 10px;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:13.5px}
    th{background:#F8FAFC;color:#374151;font-weight:700;padding:9px 11px;border-bottom:1px solid var(--line);border-top:1px solid var(--line);text-align:left;white-space:nowrap}
    td{padding:9px 11px;border-bottom:1px solid #EEF1F4}
    tbody tr:hover{background:#FAFBFD}
    .badge-cls{display:inline-block;background:var(--brand-soft);color:var(--brand);font-weight:700;font-size:12px;padding:1px 7px;border-radius:4px;white-space:nowrap}

    /* Result Card */
    .res-grid{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:end}
    .res-card{background:#FAFBFD;border:1px solid var(--line);border-radius:6px;padding:14px;margin-top:12px}
    .res-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid var(--line)}
    .grade-pill{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;padding:1px 8px;border-radius:4px;font-weight:700;font-size:12px}
    .btn-sm{width:auto;padding:6px 12px;margin:0;font-size:12.5px;background:#374151}
    .btn-sm:hover{background:#1F2937}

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
      position:fixed;inset:0;background:rgba(15,23,42,.5);
      display:none;align-items:center;justify-content:center;padding:16px;z-index:80;
    }
    .modal-backdrop.open{display:flex}
    .modal{background:#FFF;border:1px solid var(--line);border-radius:8px;max-width:560px;width:100%;box-shadow:0 20px 40px rgba(15,23,42,.2);overflow:hidden}
    .modal-head{padding:14px 18px;background:#FAFBFD;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
    .modal-body{padding:18px;max-height:70vh;overflow-y:auto}
    .modal-close{width:auto;margin:0;padding:4px 9px;background:#E5E7EB;color:#111827;border-radius:4px;font-size:13px}
    .modal-close:hover{background:#D1D5DB}

    .alert{padding:10px 12px;border-radius:5px;font-size:13.5px;font-weight:600;margin-top:8px}
    .alert-ok{background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0}
    .alert-err{background:#FEF2F2;color:#991B1B;border:1px solid #FECACA}
    .alert-warn{background:#FFFBEB;color:#92400E;border:1px solid #FDE68A}

    footer{background:#09182E;color:#CBD5E1;padding:28px 0;font-size:13.5px;border-top:3px solid var(--accent)}
    .foot-inner{display:flex;justify-content:space-between;flex-wrap:wrap;gap:18px;align-items:center}

    @media(max-width:920px){
      .fact-bar{grid-template-columns:repeat(2,1fr)}
      .fact-item:nth-child(2){border-right:none}
      .fact-item:nth-child(1),.fact-item:nth-child(2){border-bottom:1px solid var(--line)}
      .wrap{grid-template-columns:1fr}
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
      .gov-strip,.navbar,.ticker-bar,.hero-actions,.notice-tools,.filter-bar,.btn-sm,aside,footer{display:none !important}
      .wrap{display:block;margin:0}
      .panel{border:1px solid #CBD5E1}
    }
  </style>
</head>
<body>
  <div class="gov-strip">
    <div class="container gov-inner">
      <div class="gov-meta">
        <span>EIIN: <b>${esc(t.eiin || 'N/A')}</b></span>
        <span>ফোন: <b>${esc(t.phone || 'সংযুক্ত হচ্ছে')}</b></span>
      </div>
      <span>${esc(t.address || 'বাংলাদেশ')}</span>
    </div>
  </div>

  <header class="inst-header">
    <div class="container inst-inner">
      <div class="inst-brand">
        <img src="${esc(logoSrc)}" alt="${esc(t.name)}" class="inst-logo">
        <div>
          <h1 class="inst-title">${esc(t.name)}</h1>
          <div class="inst-meta">${esc(t.motto || 'জ্ঞানই শক্তি — আদর্শ ও মানসম্মত শিক্ষার অঙ্গীকার')}</div>
        </div>
      </div>
      <div class="hero-actions">
        <a href="#admission" class="hero-ghost">অনলাইন ভর্তি</a>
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
        <a href="#notices" onclick="closeNav()">নোটিশ বোর্ড</a>
        <a href="#results" onclick="closeNav()">পরীক্ষার ফলাফল</a>
        <a href="#routine" onclick="closeNav()">ক্লাস রুটিন</a>
        <a href="#admission" onclick="closeNav()">অনলাইন ভর্তি</a>
        <a href="#verify" onclick="closeNav()">সার্টিফিকেট যাচাই</a>
        <a href="#teachers" onclick="closeNav()">শিক্ষকমণ্ডলী</a>
      </div>
    </div>
  </nav>

  <div class="ticker-bar">
    <div class="container ticker-inner">
      <span class="ticker-tag">সর্বশেষ বিজ্ঞপ্তি</span>
      <span class="ticker-text" onclick="openFirstNotice()" title="বিস্তারিত দেখতে ক্লিক করুন">${esc(latestNotice)}</span>
    </div>
  </div>

  <div class="container">
    <div class="fact-bar">
      <div class="fact-item"><div class="fact-label">প্রতিষ্ঠানের EIIN</div><div class="fact-val">${esc(t.eiin || 'N/A')}</div></div>
      <div class="fact-item"><div class="fact-label">নিয়মিত শিক্ষার্থী</div><div class="fact-val">${stdCount?.cnt || 0}+ জন</div></div>
      <div class="fact-item"><div class="fact-label">শিক্ষক ও কর্মকর্তা</div><div class="fact-val">${staff.results.length} জন</div></div>
      <div class="fact-item"><div class="fact-label">সার্টিফিকেট যাচাই</div><div class="fact-val" style="font-size:15.5px;margin-top:5px">ডিজিটাল ও QR ভেরিফাইড</div></div>
    </div>
  </div>

  <main class="container wrap">
    <div>
      <section class="panel" id="notices">
        <div class="panel-head">
          <span>অফিশিয়াল নোটিশ বোর্ড</span>
          <span class="panel-sub">বিস্তারিত দেখতে নোটিশে ক্লিক করুন</span>
        </div>
        <div class="panel-body">
          ${
            notices.results.length
              ? `<div class="notice-tools"><input type="search" id="noticeSearch" placeholder="নোটিশ খুঁজুন..." oninput="filterNotices()" style="margin:0"></div>`
              : ''
          }
          <div id="noticeList">
            ${
              notices.results
                .map((n: any, idx: number) => {
                  const detail = n.description || n.content || n.body || '';
                  return `<div class="notice-row" data-title="${esc(String(n.title || '').toLowerCase())}" onclick="openNotice(${idx})">
                    <div class="notice-left">
                      <span class="date-tag">${esc(n.published_date || 'সাম্প্রতিক')}</span>
                      <div>
                        <div class="notice-title">${esc(n.title)}</div>
                        ${detail ? `<div style="font-size:12.5px;color:#5B6472;margin-top:2px">${esc(String(detail).slice(0, 90))}${String(detail).length > 90 ? '...' : ''}</div>` : ''}
                      </div>
                    </div>
                    <span class="notice-arrow">দেখুন →</span>
                  </div>`;
                })
                .join('') || '<p style="color:#5B6472">এই মুহূর্তে কোনো নোটিশ প্রকাশিত হয়নি।</p>'
            }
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

      <section class="panel" id="results">
        <div class="panel-head">
          <span>অনলাইন ফলাফল অনুসন্ধান</span>
          <span class="panel-sub">রোল নম্বর দিয়ে মার্কশিট দেখুন</span>
        </div>
        <div class="panel-body">
          <form onsubmit="checkRes(event)" class="res-grid">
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
          <div id="rbox"></div>
        </div>
      </section>

      <section class="panel" id="routine">
        <div class="panel-head">
          <span>ক্লাস রুটিন</span>
          <span class="panel-sub">শ্রেণি ও বার অনুযায়ী দেখুন</span>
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
          <span>অনলাইন ভর্তি আবেদন</span>
          <span class="panel-sub">নতুন শিক্ষার্থী</span>
        </div>
        <div class="panel-body">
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
      </section>

      <section class="panel" id="verify">
        <div class="panel-head"><span>সার্টিফিকেট যাচাই</span></div>
        <div class="panel-body">
          <form onsubmit="verifyCert(event)" style="display:flex;gap:8px;align-items:center">
            <input id="vcode" placeholder="সার্টিফিকেট কোড লিখুন..." required style="margin:0">
            <button type="submit" style="width:auto;margin:0;white-space:nowrap">যাচাই</button>
          </form>
          <small style="display:block;color:var(--muted);margin-top:7px">প্রতিষ্ঠান প্রদত্ত ডিজিটাল সার্টিফিকেটের সত্যতা যাচাই করুন।</small>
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
          <span class="date-tag" id="mDate"></span>
          <h3 id="mTitle" style="font-size:16px;margin-top:6px"></h3>
        </div>
        <button type="button" class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body">
        <p id="mBody" style="white-space:pre-line;color:#374151"></p>
      </div>
    </div>
  </div>

  <script>
    const SUB = ${safeJs(sub)};
    const NOTICES = ${safeJs(
      notices.results.map((n: any) => ({
        title: n.title || '',
        date: n.published_date || 'সাম্প্রতিক',
        body: n.description || n.content || n.body || '',
      }))
    )};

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
      document.getElementById('mDate').textContent = n.date;
      document.getElementById('mTitle').textContent = n.title;
      document.getElementById('mBody').textContent = n.body || n.title + '\\n\\n(বিস্তারিত তথ্যের জন্য প্রতিষ্ঠান অফিসের সাথে যোগাযোগ করুন।)';
      document.getElementById('noticeModal').classList.add('open');
    }
    function openFirstNotice(){ if(NOTICES.length) openNotice(0); }
    function closeModal(){ document.getElementById('noticeModal').classList.remove('open'); }
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape') closeModal(); });

    function filterNotices(){
      const q = (document.getElementById('noticeSearch').value || '').trim().toLowerCase();
      document.querySelectorAll('#noticeList .notice-row').forEach(function(el){
        const title = el.getAttribute('data-title') || '';
        el.style.display = !q || title.indexOf(q) !== -1 ? 'flex' : 'none';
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
          msg.innerHTML = '<div class="alert alert-ok">আবেদন সফলভাবে জমা হয়েছে! কর্তৃপক্ষ শীঘ্রই যোগাযোগ করবে।</div>';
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

    async function checkRes(e){
      e.preventDefault();
      const btn = document.getElementById('rbtn');
      const box = document.getElementById('rbox');
      const cls = document.getElementById('rcls').value;
      const roll = document.getElementById('rroll').value.trim();

      btn.disabled = true;
      btn.textContent = 'খোঁজা হচ্ছে...';
      box.innerHTML = '';

      try{
        const r = await fetch('/api/public/' + encodeURIComponent(SUB) + '/result?class=' + encodeURIComponent(cls) + '&roll=' + encodeURIComponent(roll));
        const d = await r.json().catch(function(){ return { error: 'তথ্য পড়া সম্ভব হয়নি।' }; });
        if(!r.ok){
          box.innerHTML = '<div class="alert alert-err">' + escHtml(d.error || 'ফলাফল পাওয়া যায়নি।') + '</div>';
          return;
        }
        const rows = Array.isArray(d.results) ? d.results : [];
        if(!rows.length){
          box.innerHTML = '<div class="alert alert-warn">এই শ্রেণি ও রোলের কোনো ফলাফল প্রকাশিত হয়নি।</div>';
          return;
        }
        let total = 0;
        const trs = rows.map(function(x){
          const mk = Number(x.obtained_marks);
          if(!isNaN(mk)) total += mk;
          return '<tr><td><b>' + escHtml(x.subject) + '</b></td><td>' + escHtml(x.obtained_marks) + '</td><td><span class="grade-pill">' + escHtml(x.grade) + '</span></td></tr>';
        }).join('');

        box.innerHTML =
          '<div class="res-card">' +
            '<div class="res-head">' +
              '<div><b style="font-size:15.5px">' + escHtml(rows[0].student_name) + '</b><br><small style="color:#5B6472">শ্রেণি: ' + escHtml(cls) + ' • রোল: ' + escHtml(roll) + '</small></div>' +
              '<button type="button" class="btn-sm" onclick="window.print()">প্রিন্ট করুন</button>' +
            '</div>' +
            '<table><thead><tr><th>বিষয়</th><th>প্রাপ্ত নম্বর</th><th>গ্রেড</th></tr></thead><tbody>' + trs + '</tbody></table>' +
            '<div style="margin-top:10px;text-align:right;font-size:13.5px;color:#111827">মোট নম্বর: <b>' + escHtml(total) + '</b></div>' +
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
    .top{background:#09182E;color:#CBD5E1;font-size:12.5px;padding:6px 16px}
    .top-in{max-width:1140px;margin:auto;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}
    header{background:#FFFFFF;border-bottom:1px solid #DDE2E8;padding:12px 16px;position:sticky;top:0;z-index:20}
    .hd-in{max-width:1140px;margin:auto;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#0B1F3A}
    .btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border-radius:5px;text-decoration:none;font-weight:700;font-size:13.5px}
    .btn-primary{background:#0B1F3A;color:#FFFFFF}
    .btn-gold{background:#C89B3C;color:#09182E}
    .hero{background:#0B1F3A;color:#FFFFFF;padding:48px 16px;border-bottom:3px solid #C89B3C}
    .hero-in{max-width:1140px;margin:auto}
    .hero h1{font-size:clamp(24px,3.2vw,32px);line-height:1.28;margin-bottom:10px;max-width:760px}
    .hero p{max-width:660px;color:#CBD5E1;font-size:15px;margin-bottom:20px}
    .wrap{max-width:1140px;margin:30px auto;padding:0 16px}
    .dir-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px}
    .search-box{padding:8px 12px;border:1px solid #CBD5E1;border-radius:5px;font-family:inherit;font-size:14px;width:270px;max-width:100%}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
    .card{background:#FFF;border:1px solid #DDE2E8;border-radius:6px;padding:18px;display:flex;flex-direction:column;justify-content:space-between}
    .card h3{color:#0B1F3A;font-size:16.5px;margin-bottom:6px}
    footer{background:#09182E;color:#94A3B8;padding:24px 16px;font-size:13px;margin-top:44px;text-align:center;border-top:3px solid #C89B3C}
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
