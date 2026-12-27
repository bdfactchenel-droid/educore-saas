import { Hono } from 'hono';

type PublicEnv = {
  Bindings: { DB: D1Database; GOOGLE_VERIFY?: string };
};

export const publicSiteApp = new Hono<PublicEnv>();

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!));

publicSiteApp.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  return c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`);
});

publicSiteApp.get('/sitemap.xml', async (c) => {
  const origin = new URL(c.req.url).origin;
  const { results: tenants } = await c.env.DB.prepare("SELECT subdomain FROM tenants WHERE subscription_status = 'active'").all<any>().catch(() => ({ results: [] }));
  const urls = [`${origin}/`, ...tenants.map((t: any) => `${origin}/s/${t.subdomain}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${esc(u)}</loc><changefreq>daily</changefreq></url>`)
    .join('\n')}\n</urlset>`;
  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});

export async function renderSchoolWebsite(c: any, sub: string) {
  const t = await c.env.DB.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) return c.html('<h2 style="font-family:system-ui;text-align:center;margin-top:60px">প্রতিষ্ঠানটি পাওয়া যায়নি।</h2>', 404);

  const [notices, routines, staff, webBlocks, stdCount] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 10').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM routines WHERE tenant_id = ? LIMIT 15').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? LIMIT 16').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT * FROM custom_web_blocks WHERE tenant_id = ? ORDER BY rowid DESC').bind(t.id).all<any>(),
    c.env.DB.prepare('SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0').bind(t.id).first<any>().catch(() => ({ cnt: 0 }))
  ]);

  const brand = esc(t.brand_color || '#0B1F3A');
  const origin = new URL(c.req.url).origin;
  const pageUrl = `${origin}/s/${esc(sub)}`;
  const logoSrc = `/api/branding/logo/${esc(sub)}`;
  const desc = `${t.name} — EIIN: ${t.eiin || 'N/A'}. ${t.motto || 'অফিশিয়াল শিক্ষা পোর্টাল, নোটিশ বোর্ড, অনলাইন ভর্তি ও ফলাফল।'}`;
  const gVerify = c.env.GOOGLE_VERIFY ? `<meta name="google-site-verification" content="${esc(c.env.GOOGLE_VERIFY)}">` : '';
  const latestNotice = notices.results[0]?.title || `${t.name}-এর অফিশিয়াল ওয়েব পোর্টালে স্বাগতম।`;

  return c.html(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(t.name)} | অফিশিয়াল ওয়েব পোর্টাল</title>
  <meta name="description" content="${esc(desc)}">
  <meta property="og:title" content="${esc(t.name)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${pageUrl}">
  <link rel="canonical" href="${pageUrl}">
  ${gVerify}
  <link rel="icon" href="${logoSrc}">
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Hind Siliguri',system-ui,sans-serif;background:#F3F5F8;color:#1E293B;font-size:14.5px;line-height:1.65}
    a{color:inherit}
    .gov-strip{background:#09182E;color:#CBD5E1;font-size:12.5px;padding:6px 16px}
    .gov-inner{max-width:1140px;margin:auto;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
    .inst-header{background:${brand};color:#FFFFFF;padding:24px 16px;border-bottom:4px solid #C89B3C}
    .inst-inner{max-width:1140px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
    .inst-brand{display:flex;align-items:center;gap:14px}
    .inst-logo{width:62px;height:62px;object-fit:contain;background:#FFF;padding:5px;border-radius:4px;border:2px solid #C89B3C;flex-shrink:0}
    .inst-title{font-size:24px;font-weight:700;line-height:1.25}
    .inst-meta{font-size:13px;color:#E2E8F0;margin-top:3px}
    .navbar{background:#FFFFFF;border-bottom:1px solid #CBD5E1;position:sticky;top:0;z-index:30}
    .nav-inner{max-width:1140px;margin:auto;padding:0 16px;display:flex;align-items:center;justify-content:space-between;overflow-x:auto;gap:4px}
    .nav-links{display:flex;gap:2px;white-space:nowrap}
    .nav-links a{padding:11px 13px;text-decoration:none;font-size:13.5px;font-weight:600;color:#1E293B;border-bottom:2px solid transparent}
    .nav-links a:hover{color:${brand};border-bottom-color:${brand};background:#F8FAFC}
    .ticker-bar{background:#FFFBEB;border-bottom:1px solid #FDE68A;padding:7px 16px;font-size:13.5px}
    .ticker-inner{max-width:1140px;margin:auto;display:flex;align-items:center;gap:10px}
    .ticker-tag{background:#B45309;color:#FFF;padding:2px 9px;font-size:11.5px;font-weight:700;border-radius:3px;white-space:nowrap}
    .stats-bar{max-width:1140px;margin:18px auto 0;padding:0 16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
    .stat-box{background:#FFF;border:1px solid #CBD5E1;border-left:4px solid ${brand};padding:12px 15px;border-radius:3px}
    .stat-label{font-size:12px;color:#64748B;font-weight:600}
    .stat-val{font-size:19px;font-weight:700;color:#0F172A}
    .wrap{max-width:1140px;margin:18px auto 34px;padding:0 16px;display:grid;grid-template-columns:1.55fr 1fr;gap:20px;align-items:start}
    .panel{background:#FFFFFF;border:1px solid #CBD5E1;border-radius:3px;margin-bottom:18px;overflow:hidden}
    .panel-head{background:#F1F5F9;border-bottom:1px solid #CBD5E1;padding:10px 16px;font-size:15.5px;font-weight:700;color:#0F172A;display:flex;justify-content:space-between;align-items:center}
    .panel-body{padding:16px}
    .notice-row{padding:9px 0;border-bottom:1px solid #E2E8F0;display:flex;gap:10px;align-items:flex-start}
    .notice-row:last-child{border-bottom:none}
    .date-tag{background:#EFF6FF;border:1px solid #BFDBFE;color:#1E3A8A;font-size:11.5px;font-weight:700;padding:2px 7px;border-radius:3px;white-space:nowrap}
    input,select,button{width:100%;padding:9px 10px;margin:5px 0 11px;border:1px solid #CBD5E1;border-radius:3px;font-family:inherit;font-size:13.5px}
    input:focus,select:focus{outline:none;border-color:${brand}}
    button{background:${brand};color:#FFF;font-weight:600;border:none;cursor:pointer;padding:10px 14px}
    button:hover{opacity:.93}
    table{width:100%;border-collapse:collapse;font-size:13.5px}
    th{background:#F8FAFC;color:#334155;font-weight:700;padding:8px 10px;border:1px solid #E2E8F0;text-align:left}
    td{padding:8px 10px;border:1px solid #E2E8F0}
    .portal-btn{background:#C89B3C;color:#09182E !important;padding:6px 13px;border-radius:3px;text-decoration:none;font-weight:700;font-size:12.5px;white-space:nowrap}
    footer{background:#09182E;color:#CBD5E1;padding:26px 16px;font-size:13px;border-top:4px solid #C89B3C}
    .foot-inner{max-width:1140px;margin:auto;display:flex;justify-content:space-between;flex-wrap:wrap;gap:16px}
    @media(max-width:840px){.wrap{grid-template-columns:1fr}.inst-title{font-size:20px}}
  </style>
</head>
<body>
  <div class="gov-strip">
    <div class="gov-inner">
      <span>EIIN: <b>${esc(t.eiin || 'N/A')}</b> &nbsp;|&nbsp; ফোন: <b>${esc(t.phone || 'সংযুক্ত হচ্ছে')}</b></span>
      <span>${esc(t.address || 'বাংলাদেশ')}</span>
    </div>
  </div>

  <header class="inst-header">
    <div class="inst-inner">
      <div class="inst-brand">
        <img src="${logoSrc}" alt="${esc(t.name)}" class="inst-logo">
        <div>
          <h1 class="inst-title">${esc(t.name)}</h1>
          <div class="inst-meta">${esc(t.motto || 'জ্ঞানই শক্তি — আদর্শ শিক্ষার অঙ্গীকার')}</div>
        </div>
      </div>
      <a href="/app.html?school=${esc(sub)}" class="portal-btn">অ্যাডমিন / শিক্ষার্থী পোর্টাল →</a>
    </div>
  </header>

  <nav class="navbar">
    <div class="nav-inner">
      <div class="nav-links">
        <a href="#notices">নোটিশ বোর্ড</a>
        <a href="#results">পরীক্ষার ফলাফল</a>
        <a href="#routine">ক্লাস রুটিন</a>
        <a href="#admission">অনলাইন ভর্তি</a>
        <a href="#teachers">শিক্ষকমণ্ডলী</a>
      </div>
    </div>
  </nav>

  <div class="ticker-bar">
    <div class="ticker-inner">
      <span class="ticker-tag">সর্বশেষ বিজ্ঞপ্তি</span>
      <span style="font-weight:600;color:#78350F">${esc(latestNotice)}</span>
    </div>
  </div>

  <div class="stats-bar">
    <div class="stat-box"><div class="stat-label">প্রতিষ্ঠানের EIIN</div><div class="stat-val">${esc(t.eiin || 'N/A')}</div></div>
    <div class="stat-box"><div class="stat-label">নিয়মিত শিক্ষার্থী</div><div class="stat-val">${stdCount?.cnt || 0}+ জন</div></div>
    <div class="stat-box"><div class="stat-label">শিক্ষক ও কর্মকর্তা</div><div class="stat-val">${staff.results.length} জন</div></div>
    <div class="stat-box"><div class="stat-label">সার্টিফিকেট যাচাই</div><div class="stat-val" style="font-size:14.5px;margin-top:4px">QR ভেরিফাইড সিস্টেম</div></div>
  </div>

  <main class="wrap">
    <div>
      <section class="panel" id="notices">
        <div class="panel-head"><span>অফিশিয়াল নোটিশ বোর্ড</span><small style="color:#64748B;font-weight:500">সর্বশেষ বিজ্ঞপ্তিসমূহ</small></div>
        <div class="panel-body">
          ${notices.results.map((n: any) => `<div class="notice-row"><span class="date-tag">${esc(n.published_date)}</span><div><b>${esc(n.title)}</b></div></div>`).join('') || '<p>এই মুহূর্তে কোনো নোটিশ নেই।</p>'}
        </div>
      </section>

      ${webBlocks.results.map((wb: any) => `<section class="panel"><div class="panel-head">${esc(wb.title)}</div><div class="panel-body" style="white-space:pre-line">${esc(wb.content)}</div></section>`).join('')}

      <section class="panel" id="results">
        <div class="panel-head">অনলাইন ফলাফল অনুসন্ধান</div>
        <div class="panel-body">
          <form onsubmit="checkRes(event)" style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end">
            <div><label style="font-size:12px;font-weight:600">শ্রেণি</label><select id="rcls" style="margin:0"><option>SIX</option><option>SEVEN</option><option>EIGHT</option><option>NINE</option><option>TEN</option><option>INTER 1ST YEAR</option><option>INTER 2ND YEAR</option><option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option></select></div>
            <div><label style="font-size:12px;font-weight:600">রোল নম্বর</label><input id="rroll" type="number" placeholder="যেমন: ১০১" required style="margin:0"></div>
            <button style="margin:0;width:auto;padding:10px 18px">ফলাফল দেখুন</button>
          </form>
          <div id="rbox" style="margin-top:12px"></div>
        </div>
      </section>

      <section class="panel" id="routine">
        <div class="panel-head">ক্লাস রুটিন</div>
        <div class="panel-body" style="overflow-x:auto">
          <table>
            <thead><tr><th>শ্রেণি</th><th>বার</th><th>সময়</th><th>বিষয়</th><th>শিক্ষক</th></tr></thead>
            <tbody>${routines.results.map((r: any) => `<tr><td>${esc(r.class_name)}</td><td>${esc(r.day_name)}</td><td>${esc(r.time_slot)}</td><td><b>${esc(r.subject)}</b></td><td>${esc(r.teacher_name || '-')}</td></tr>`).join('') || '<tr><td colspan="5">রুটিন হালনাগাদ করা হচ্ছে।</td></tr>'}</tbody>
          </table>
        </div>
      </section>
    </div>

    <aside>
      <section class="panel">
        <div class="panel-head">অধ্যক্ষ / প্রধান শিক্ষকের বাণী</div>
        <div class="panel-body">
          <p style="color:#334155;text-align:justify">${esc(t.principal_msg || 'আমাদের প্রতিষ্ঠানের মূল লক্ষ্য হলো শিক্ষার্থীদের নৈতিক, আধুনিক ও মানসম্মত শিক্ষায় গড়ে তোলা।')}</p>
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid #E2E8F0">
            <b>${esc(t.principal_name || 'প্রধান শিক্ষক / অধ্যক্ষ')}</b><br>
            <small style="color:#64748B">${esc(t.name)}</small>
          </div>
        </div>
      </section>

      <section class="panel" id="admission">
        <div class="panel-head">অনলাইন ভর্তি আবেদন ফরম</div>
        <div class="panel-body">
          <form onsubmit="applyOnline(event)">
            <label style="font-size:12px;font-weight:600">শিক্ষার্থীর পূর্ণ নাম</label>
            <input id="aname" placeholder="শিক্ষার্থীর নাম লিখুন" required>
            <label style="font-size:12px;font-weight:600">আবেদনকৃত শ্রেণি</label>
            <select id="acls"><option>SIX</option><option>SEVEN</option><option>EIGHT</option><option>NINE</option><option>INTER 1ST YEAR</option><option>Class 6</option><option>Class 9</option></select>
            <label style="font-size:12px;font-weight:600">অভিভাবকের মোবাইল নম্বর</label>
            <input id="aphone" placeholder="017..." required>
            <label style="font-size:12px;font-weight:600">পূর্ববর্তী প্রতিষ্ঠানের নাম</label>
            <input id="aprev" placeholder="ঐচ্ছিক">
            <button style="margin-bottom:4px">আবেদন জমা দিন</button>
          </form>
          <div id="amsg" style="margin-top:6px"></div>
        </div>
      </section>

      <section class="panel" id="teachers">
        <div class="panel-head">শিক্ষকমণ্ডলী ও স্টাফ</div>
        <div class="panel-body">
          ${staff.results.map((s: any) => `<div style="padding:7px 0;border-bottom:1px solid #E2E8F0"><b>${esc(s.name)}</b><br><small style="color:#64748B">${esc(s.designation)}</small></div>`).join('') || '<p>তালিকা হালনাগাদ হচ্ছে।</p>'}
        </div>
      </section>
    </aside>
  </main>

  <footer>
    <div class="foot-inner">
      <div>
        <b style="color:#FFF;font-size:15px">${esc(t.name)}</b><br>
        <span>${esc(t.address || '')} ${t.eiin ? `• EIIN: ${esc(t.eiin)}` : ''}</span>
      </div>
      <div>
        <a href="/app.html?school=${esc(sub)}" style="color:#F3D283;text-decoration:none;font-weight:600">স্টাফ / শিক্ষার্থী পোর্টাল লগইন</a><br>
        <small>© ${new Date().getFullYear()} ${esc(t.name)}</small>
      </div>
    </div>
  </footer>

  <script>
    async function applyOnline(e){
      e.preventDefault();
      const r=await fetch('/api/public/${esc(sub)}/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({applicantName:aname.value,targetClass:acls.value,guardianPhone:aphone.value,previousSchool:aprev.value})});
      amsg.innerHTML=r.ok?'<b style="color:#047857">আবেদন সফলভাবে জমা হয়েছে!</b>':'<b style="color:#B91C1C">জমা দিতে সমস্যা হয়েছে।</b>';
      if(r.ok)e.target.reset();
    }
    async function checkRes(e){
      e.preventDefault();
      const r=await fetch('/api/public/${esc(sub)}/result?class='+encodeURIComponent(rcls.value)+'&roll='+rroll.value);
      const d=await r.json();
      if(!r.ok){rbox.innerHTML='<p style="color:#B91C1C;font-weight:600">'+d.error+'</p>';return;}
      rbox.innerHTML=d.results.length?'<div style="background:#ECFDF5;border:1px solid #A7F3D0;padding:12px;border-radius:3px"><b>'+d.results[0].student_name+'</b><hr style="margin:6px 0;border:none;border-top:1px solid #A7F3D0">'+d.results.map(x=>x.subject+': <b>'+x.obtained_marks+'</b> ('+x.grade+')').join('<br>')+'</div>':'<p style="color:#B45309">এই রোলের কোনো ফলাফল পাওয়া যায়নি।</p>';
    }
  </script>
</body>
</html>`);
}

publicSiteApp.get('/s/:sub', (c) => renderSchoolWebsite(c, c.req.param('sub')));

publicSiteApp.get('/', async (c) => {
  const h = c.req.header('host') || '', sub = h.split('.')[0];
  if (sub && sub !== 'www' && sub !== 'app' && !h.includes('workers.dev') && !h.includes('localhost')) {
    if (await c.env.DB.prepare('SELECT subdomain FROM tenants WHERE subdomain = ?').bind(sub).first()) {
      return renderSchoolWebsite(c, sub);
    }
  }

  const origin = new URL(c.req.url).origin;
  const gVerify = c.env.GOOGLE_VERIFY ? `<meta name="google-site-verification" content="${esc(c.env.GOOGLE_VERIFY)}">` : '';
  const { results: schools } = await c.env.DB.prepare("SELECT name, subdomain, eiin, address FROM tenants WHERE subscription_status = 'active' ORDER BY rowid DESC LIMIT 20").all<any>().catch(() => ({ results: [] }));

  return c.html(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>EduCore Bangladesh — সমন্বিত স্কুল ও কলেজ ব্যবস্থাপনা পোর্টাল</title>
  <meta name="description" content="বাংলাদেশের স্কুল ও কলেজের জন্য সমন্বিত শিক্ষার্থী ব্যবস্থাপনা, বোর্ড পরীক্ষার ফলাফল, হাজিরা, হিসাব, লাইব্রেরি ও অনলাইন পোর্টাল সিস্টেম।">
  <meta property="og:title" content="EduCore Bangladesh — Education Management Portal">
  <meta property="og:description" content="স্কুল ও কলেজের অফিশিয়াল ওয়েবসাইট, রেজাল্ট, ভর্তি এবং অ্যাডমিনিস্ট্রেশন পোর্টাল।">
  <link rel="canonical" href="${origin}/">
  ${gVerify}
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Hind Siliguri',system-ui,sans-serif;background:#F3F5F8;color:#0F172A;line-height:1.65}
    .top{background:#09182E;color:#CBD5E1;font-size:12.5px;padding:7px 16px}
    .top-in{max-width:1100px;margin:auto;display:flex;justify-content:space-between;align-items:center}
    header{background:#FFFFFF;border-bottom:1px solid #CBD5E1;padding:14px 16px}
    .hd-in{max-width:1100px;margin:auto;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#0B1F3A}
    .btn{display:inline-block;padding:9px 18px;border-radius:4px;text-decoration:none;font-weight:700;font-size:13.5px}
    .btn-primary{background:#0B1F3A;color:#FFFFFF}
    .btn-gold{background:#C89B3C;color:#09182E}
    .hero{background:#0B1F3A;color:#FFFFFF;padding:46px 16px;border-bottom:4px solid #C89B3C}
    .hero-in{max-width:1100px;margin:auto}
    .hero h1{font-size:29px;line-height:1.3;margin-bottom:10px}
    .hero p{max-width:700px;color:#CBD5E1;font-size:15px;margin-bottom:20px}
    .wrap{max-width:1100px;margin:28px auto;padding:0 16px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:14px}
    .card{background:#FFF;border:1px solid #CBD5E1;border-radius:4px;padding:18px}
    .card h3{color:#0B1F3A;font-size:16.5px;margin-bottom:6px}
    footer{background:#09182E;color:#94A3B8;padding:20px 16px;font-size:13px;margin-top:36px;text-align:center}
  </style>
</head>
<body>
  <div class="top"><div class="top-in"><span>বাংলাদেশের শিক্ষাপ্রতিষ্ঠানের ডিজিটাল ব্যবস্থাপনা সিস্টেম</span><span>সার্টিফাইড একাডেমিক পোর্টাল</span></div></div>
  <header>
    <div class="hd-in">
      <a href="/" class="brand">
        <img src="/logo.svg" alt="EduCore" style="width:38px;height:38px">
        <div><b style="font-size:18px;display:block;line-height:1.1">EduCore</b><small style="color:#475569">Education Management System</small></div>
      </a>
      <div style="display:flex;gap:8px">
        <a href="#schools" class="btn" style="border:1px solid #CBD5E1;color:#0F172A">প্রতিষ্ঠানের তালিকা</a>
        <a href="/app.html" class="btn btn-primary">পোর্টাল লগইন →</a>
      </div>
    </div>
  </header>

  <section class="hero">
    <div class="hero-in">
      <h1>স্কুল, কলেজ ও মাদ্রাসার সম্পূর্ণ একাডেমিক ও প্রশাসনিক প্ল্যাটফর্ম</h1>
      <p>শিক্ষার্থী নিবন্ধন, দৈনিক হাজিরা, বাংলাদেশ বোর্ড মানদণ্ডে পরীক্ষার ফলাফল, ফি ও হিসাবরক্ষণ, লাইব্রেরি, পরিবহন, হোস্টেল এবং শিক্ষার্থী-অভিভাবক-শিক্ষক পোর্টাল—একই ঠিকানায়।</p>
      <a href="/app.html" class="btn btn-gold">অ্যাডমিন / শিক্ষক / শিক্ষার্থী লগইন</a>
    </div>
  </section>

  <main class="wrap">
    <h2 style="color:#0B1F3A;font-size:20px" id="schools">নিবন্ধিত শিক্ষাপ্রতিষ্ঠানের ওয়েবসাইটসমূহ</h2>
    <div class="grid">
      ${schools.map((s: any) => `
        <div class="card">
          <h3>${esc(s.name)}</h3>
          <p style="font-size:13px;color:#475569;margin-bottom:12px">EIIN: ${esc(s.eiin || 'N/A')}<br>${esc(s.address || 'বাংলাদেশ')}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a href="/s/${esc(s.subdomain)}" class="btn btn-primary" style="padding:6px 12px;font-size:12.5px">ওয়েবসাইট দেখুন</a>
            <a href="/app.html?school=${esc(s.subdomain)}" class="btn" style="padding:6px 12px;font-size:12.5px;border:1px solid #CBD5E1;color:#0F172A">পোর্টাল</a>
          </div>
        </div>
      `).join('') || '<div class="card"><p>নতুন প্রতিষ্ঠান যুক্ত করতে অ্যাডমিন প্যানেলে লগইন করুন।</p></div>'}
    </div>
  </main>

  <footer>© ${new Date().getFullYear()} EduCore Bangladesh • Education Management Ecosystem</footer>
</body>
</html>`);
});
