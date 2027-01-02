import { Hono } from 'hono';

type Bindings = { DB: D1Database; ASSETS: Fetcher; JWT_SECRET: string; AI?: any; GOOGLE_VERIFY?: string };
export const publicSiteApp = new Hono<{ Bindings: Bindings }>();

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]!));
const safeHex = (c: unknown, fb = '#68246D') => { const v = String(c ?? '').trim(); return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fb; };
const formatDateShort = (raw: string | null | undefined) => {
  if (!raw) return { day: '--', mon: '---' };
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return { day: raw.slice(8, 10) || '--', mon: raw.slice(5, 7) || '---' };
  return { day: String(d.getDate()).padStart(2, '0'), mon: ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()] };
};

const BD_EMERGENCY_HELPLINES = [
  { code: '999', titleBn: 'জাতীয় জরুরি সেবা', tag: 'জরুরি সেবা', color: '#9F1239' },
  { code: '333', titleBn: 'সরকারি তথ্য ও সেবা', tag: 'তথ্য বাতায়ন', color: '#68246D' },
  { code: '109', titleBn: 'নারী ও শিশু নির্যাতন প্রতিরোধ', tag: 'সুরক্ষা সেবা', color: '#7E22CE' },
  { code: '1098', titleBn: 'শিশু সহায়তা হেল্পলাইন', tag: 'শিশু সুরক্ষা', color: '#0F766E' },
  { code: '102', titleBn: 'ফায়ার সার্ভিস ও সিভিল ডিফেন্স', tag: 'অগ্নি নির্বাপণ', color: '#B91C1C' },
  { code: '16263', titleBn: 'স্বাস্থ্য বাতায়ন', tag: 'স্বাস্থ্য সেবা', color: '#047857' }
];

async function checkMaintenance(db: D1Database) {
  try {
    const { results } = await db.prepare('SELECT key, value FROM platform_settings').all<any>();
    const map: Record<string, string> = {};
    for (const r of results || []) map[r.key] = String(r.value ?? '');
    if (map.maintenance_mode === '1') {
      return { active: true, title: map.maintenance_title || 'System Maintenance', message: map.maintenance_msg || 'System update in progress. Please check back shortly.' };
    }
  } catch {}
  return { active: false, title: '', message: '' };
}

function renderMaintenanceHtml(title: string, message: string, schoolName = 'EduCore') {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — ${esc(schoolName)}</title>
  <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F8F7FA;font-family:system-ui,sans-serif;color:#1E1921}.box{max-width:520px;width:100%;background:#FFF;border:1px solid #E4DFE6;border-top:5px solid #68246D;padding:32px;text-align:center}h1{color:#240A27;font-size:22px;margin:0 0 10px}p{color:#5C5561;line-height:1.7;margin:0 0 20px}.btn{background:#68246D;color:#FFF;padding:10px 20px;border:none;font-weight:700;cursor:pointer}</style></head>
  <body><div class="box"><h1>${esc(title)}</h1><p>${esc(message)}</p><button class="btn" onclick="location.reload()">Refresh ↻</button></div></body></html>`;
}

async function resolveSubFromHost(db: D1Database, hostHeader: string | undefined) {
  const host = (hostHeader || '').split(':')[0].toLowerCase();
  const cleanHost = host.replace(/^www\./, '');
  if (!cleanHost || cleanHost === 'localhost' || cleanHost === '127.0.0.1') return null;
  if (!cleanHost.endsWith('.workers.dev')) {
    const customMatch = await db.prepare('SELECT subdomain FROM tenants WHERE LOWER(custom_domain) IN (?, ?) LIMIT 1').bind(host, cleanHost).first<any>().catch(() => null);
    if (customMatch?.subdomain) return { subdomain: String(customMatch.subdomain), isCustomHost: true };
  }
  const subPart = cleanHost.split('.')[0];
  if (subPart && !['www', 'localhost', '127', 'educore-saas', 'educore'].includes(subPart)) {
    const matched = await db.prepare('SELECT subdomain FROM tenants WHERE subdomain = ? LIMIT 1').bind(subPart).first<any>().catch(() => null);
    if (matched?.subdomain) return { subdomain: String(matched.subdomain), isCustomHost: true };
  }
  return null;
}

publicSiteApp.get('/api/public/resolve-host', async (c) => {
  const hit = await resolveSubFromHost(c.env.DB, c.req.header('host'));
  if (!hit) return c.json({ customHost: false });
  const t = await c.env.DB.prepare('SELECT id, name, subdomain, motto, eiin FROM tenants WHERE subdomain = ?').bind(hit.subdomain).first<any>();
  if (!t) return c.json({ customHost: false });
  return c.json({ customHost: true, school: { ...t, logoUrl: '/api/branding/logo/' + t.subdomain } });
});

async function renderSchoolShell(c: any, sub: string, page: 'home' | 'notices' | 'admission' | 'results' | 'about', isCustomHost = false) {
  const db = c.env.DB;
  const maint = await checkMaintenance(db);
  const t = await db.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (maint.active) return c.html(renderMaintenanceHtml(maint.title, maint.message, t?.name || sub), 503);
  if (!t) return c.html(renderNotFoundPage(sub), 404);
  if (t.subscription_status && t.subscription_status !== 'active') return c.html(renderSuspendedPage(t.name), 402);

  const [noticesRes, blocksRes, staffRes, stdCountRow, sessionsRes, classesRes, examsRes, brandRow, sigRow] = await Promise.all([
    db.prepare('SELECT id, title, published_date, image_data FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 25').bind(t.id).all<any>().catch(() => db.prepare('SELECT id, title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 25').bind(t.id).all<any>().catch(() => ({ results: [] }))),
    db.prepare('SELECT id, title, content FROM custom_web_blocks WHERE tenant_id = ? ORDER BY rowid ASC').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare("SELECT name, designation, subject, photo_data, phone FROM staff WHERE tenant_id = ? ORDER BY rowid ASC LIMIT 40").bind(t.id).all<any>().catch(() => db.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? ORDER BY rowid ASC LIMIT 40').bind(t.id).all<any>().catch(() => ({ results: [] }))),
    db.prepare("SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active'").bind(t.id).first<any>().catch(() => ({ cnt: 0 })),
    db.prepare('SELECT session_name, is_current, status FROM academic_sessions WHERE tenant_id = ? ORDER BY is_current DESC, session_name DESC').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare('SELECT class_name FROM master_classes WHERE tenant_id = ? ORDER BY sort_order ASC, class_name ASC').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare('SELECT DISTINCT exam_name, session_year FROM exams WHERE tenant_id = ? AND is_published = 1 ORDER BY session_year DESC, rowid DESC').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare('SELECT logo_data FROM tenant_branding WHERE tenant_id = ?').bind(t.id).first<any>().catch(() => null),
    db.prepare("SELECT signer_name, sig_data FROM brand_signatures WHERE tenant_id = ? AND role_key = 'principal' LIMIT 1").bind(t.id).first<any>().catch(() => null)
  ]);

  const base = isCustomHost ? '' : `/s/${encodeURIComponent(t.subdomain)}`;
  const link = (p: string) => p ? `${base}/${p}` : (base || '/');
  const notices = noticesRes.results || [], webBlocks = blocksRes.results || [], staffList = staffRes.results || [];
  const studentCount = Number(stdCountRow?.cnt || 0);
  const activeSessions = (sessionsRes.results || []).filter((s: any) => (s.status || 'active') !== 'archived').map((s: any) => s.session_name);
  const sessionList = activeSessions.length ? activeSessions : [String(new Date().getFullYear())];
  const classList = (classesRes.results || []).length ? classesRes.results.map((x: any) => x.class_name) : ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'HSC 1st Year', 'HSC 2nd Year'];
  const pubExams = Array.from(new Set((examsRes.results || []).map((e: any) => e.exam_name)));
  const rawBrand = safeHex(t.brand_color, '#68246D');
  const primaryBrand = ['#0B1F3A', '#0F2942', '#002147', '#0F766E'].includes(rawBrand.toUpperCase()) ? '#68246D' : rawBrand;
  const hasInlineLogo = brandRow?.logo_data && String(brandRow.logo_data).startsWith('data:image/');
  const logoSrc = hasInlineLogo ? brandRow.logo_data : `/api/branding/logo/${encodeURIComponent(t.subdomain)}`;
  const principalPhoto = (t.principal_photo && String(t.principal_photo).startsWith('data:image/')) ? t.principal_photo : logoSrc;
  const principalName = t.principal_name || 'Principal / Headmaster';
  const principalMsg = t.principal_msg || 'Committed to academic excellence, discipline, and moral integrity.';
  const motto = t.motto || 'Knowledge, Character & Academic Excellence';

  let mainHtml = '';
  if (page === 'home') {
    mainHtml = `
      <section class="hero"><div class="container">
        <div class="hero-kicker">${esc(sessionList[0])} Academic Session • ${esc(t.address || 'Bangladesh')}</div>
        <h1>${esc(t.name)}</h1>
        <p class="hero-sub">${esc(motto)}</p>
        <div class="hero-actions">
          <a href="${link('admission')}" class="btn btn-plum">Online Admission →</a>
          <a href="${link('results')}" class="btn btn-ghost">Exam Results →</a>
          <a href="${link('notices')}" class="btn btn-ghost">Notice Board</a>
        </div>
      </div></section>

      <div class="ticker"><div class="container ticker-inner"><span class="ticker-tag">NOTICE</span><div class="ticker-track"><div class="ticker-move">${esc(notices.length ? notices.slice(0, 5).map((n: any) => `[${n.published_date || ''}] ${n.title}`).join('   •   ') : `${t.name} — Academic Portal & Online Admissions Open`)}</div></div></div></div>

      <section class="section"><div class="container">
        <div class="cards-3">
          <a href="${link('admission')}" class="quick-card"><b>Online Admission</b><span>Apply online for ${esc(sessionList.join(' / '))} academic sessions.</span><u>Apply Now →</u></a>
          <a href="${link('results')}" class="quick-card"><b>Board-Standard Results</b><span>Search academic transcript by Student ID, Session &amp; Exam.</span><u>Check Result →</u></a>
          <a href="${link('notices')}" class="quick-card"><b>Official Notices (${notices.length})</b><span>View latest circulars, exam schedules and announcements.</span><u>View Notices →</u></a>
        </div>

        <div class="split-2" style="margin-top:34px">
          <div class="panel">
            <div class="panel-head"><h3>Latest Notices</h3><a href="${link('notices')}" class="text-link">View All →</a></div>
            <ul class="notice-list">${notices.slice(0, 5).map((n: any) => {
              const dt = formatDateShort(n.published_date);
              return `<li><div class="date-pill"><b>${esc(dt.day)}</b><span>${esc(dt.mon)}</span></div><div>${esc(n.title)}</div></li>`;
            }).join('') || '<li>No notices published yet.</li>'}</ul>
          </div>
          <div class="panel pad-24">
            <div class="principal-head">
              <img src="${esc(principalPhoto)}" onerror="this.src='/logo.svg'" alt="Principal" style="object-fit:cover">
              <div><small>PRINCIPAL'S DESK</small><h3>${esc(principalName)}</h3><div class="muted">${esc(t.name)}</div></div>
            </div>
            <p class="quote">“${esc(principalMsg)}”</p>
            <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:center">
              <a href="${link('about')}" class="text-link">About Institution &amp; Faculty →</a>
              ${sigRow?.sig_data ? `<img src="${esc(sigRow.sig_data)}" style="max-height:36px">` : ''}
            </div>
          </div>
        </div>

        <div class="stats-band">
          <div><b>${studentCount}+</b><span>Active Students</span></div>
          <div><b>${staffList.length}</b><span>Faculty &amp; Staff</span></div>
          <div><b>${notices.length}</b><span>Official Notices</span></div>
          <div><b>${pubExams.length}</b><span>Published Exams</span></div>
        </div>
      </div></section>
      ${webBlocks.length ? `<section class="section section-alt"><div class="container"><h2 class="sec-h">Campus Highlights</h2><div class="cards-3">${webBlocks.map((b: any) => `<div class="panel pad-24"><h3 style="margin-bottom:8px">${esc(b.title)}</h3><p class="muted" style="white-space:pre-line">${esc(b.content)}</p></div>`).join('')}</div></div></section>` : ''}`;
  } else if (page === 'notices') {
    mainHtml = `
      <section class="page-head"><div class="container"><h1>Official Notice Board</h1><p>Circulars, examination schedules &amp; institutional announcements</p></div></section>
      <section class="section"><div class="container">
        <div style="margin-bottom:18px;max-width:440px"><input id="pubNoticeSearch" placeholder="Search notices..." oninput="filterPubNotices(this.value)" class="inp"></div>
        <div class="panel"><ul class="notice-list" id="pubNoticeUl">${notices.map((n: any) => {
          const dt = formatDateShort(n.published_date);
          const imgHtml = n.image_data && String(n.image_data).startsWith('data:image/') ? `<img src="${esc(n.image_data)}" loading="lazy" alt="" style="width:100%;max-width:420px;max-height:220px;object-fit:cover;border-radius:6px;margin-top:8px;display:block;border:1px solid #E5DFEA">` : '';
          return `<li data-n="${esc(n.title.toLowerCase())}"><div class="date-pill"><b>${esc(dt.day)}</b><span>${esc(dt.mon)}</span></div><div style="flex:1"><div style="font-weight:600">${esc(n.title)}</div>${imgHtml}</div></li>`;
        }).join('') || '<li>No notices published yet.</li>'}</ul></div>
      </div></section>`;
  } else if (page === 'admission') {
    mainHtml = `
      <section class="page-head"><div class="container"><h1>Online Admission Application</h1><p>Apply directly to ${esc(t.name)}</p></div></section>
      <section class="section"><div class="container" style="max-width:660px">
        <div class="panel pad-24">
          <form onsubmit="submitAdmission(event)">
            <div class="field"><label>Student Full Name *</label><input name="applicantName" required class="inp"></div>
            <div class="grid-2">
              <div class="field"><label>Target Class *</label><select name="targetClass" required class="inp"><option value="">Select Class</option>${classList.map((cl: string) => `<option value="${esc(cl)}">${esc(cl)}</option>`).join('')}</select></div>
              <div class="field"><label>Session / Year *</label><select name="sessionYear" required class="inp">${sessionList.map((y: string) => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}</select></div>
            </div>
            <div class="field"><label>Guardian Mobile Number *</label><input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX" class="inp"></div>
            <div class="field"><label>Previous School / Institution (Optional)</label><input name="previousSchool" class="inp"></div>
            <button type="submit" class="btn btn-plum" style="width:100%">Submit Application →</button>
          </form>
          <div id="admMsg" class="alert"></div>
        </div>
      </div></section>`;
  } else if (page === 'results') {
    mainHtml = `
      <section class="page-head"><div class="container"><h1>Examination Results &amp; Transcripts</h1><p>Board-Standard Academic Transcript Lookup — ${esc(t.name)}</p></div></section>
      <section class="section"><div class="container">
        ${Number(t.result_published) === 0 ? `<div class="panel pad-24"><div class="alert alert-err" style="display:block">Public examination results are currently locked by the institution.</div></div>` : `
        <div class="panel pad-24 no-print" style="max-width:780px;margin:0 auto 24px">
          <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">
            <button type="button" id="modeUidBtn" class="btn btn-plum btn-sm" onclick="setResMode('uid')">Search by Student ID</button>
            <button type="button" id="modeRollBtn" class="btn btn-outline btn-sm" onclick="setResMode('roll')">Search by Class &amp; Roll</button>
          </div>
          <form onsubmit="lookupBoardResult(event)">
            <div class="grid-3">
              <div class="field" id="uidFieldBox"><label>Student ID *</label><input id="resUid" placeholder="e.g. 2027001" class="inp"></div>
              <div class="field" id="clsFieldBox" style="display:none"><label>Class *</label><select id="resClass" class="inp">${classList.map((cl: string) => `<option value="${esc(cl)}">${esc(cl)}</option>`).join('')}</select></div>
              <div class="field" id="rollFieldBox" style="display:none"><label>Roll Number *</label><input id="resRoll" type="number" class="inp"></div>
              <div class="field"><label>Session / Year *</label><select id="resSession" class="inp">${sessionList.map((y: string) => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}</select></div>
              <div class="field"><label>Examination</label><select id="resExam" class="inp"><option value="">Latest Published Exam</option>${pubExams.map((ex: string) => `<option value="${esc(ex)}">${esc(ex)}</option>`).join('')}</select></div>
            </div>
            <button type="submit" class="btn btn-plum">View Academic Transcript →</button>
          </form>
        </div>
        <div id="resOutput"></div>`}

        <div class="panel pad-24 no-print" style="max-width:780px;margin:24px auto 0">
          <h3 style="margin-bottom:8px">Verify Certificate or Student ID</h3>
          <form style="display:flex;gap:8px;flex-wrap:wrap" onsubmit="event.preventDefault();const c=this.code.value.trim();if(!c)return;if(/^CERT-/i.test(c))window.open('/verify/'+encodeURIComponent(c),'_blank');else location.href='${base}/student/'+encodeURIComponent(c);">
            <input name="code" required placeholder="Enter Certificate No (CERT-...) or Student ID" class="inp" style="flex:1;min-width:220px">
            <button type="submit" class="btn btn-outline">Verify →</button>
          </form>
        </div>
      </div></section>`;
  } else {
    mainHtml = `
      <section class="page-head"><div class="container"><h1>About ${esc(t.name)}</h1><p>${t.eiin ? 'EIIN: ' + esc(t.eiin) + ' • ' : ''}${esc(t.address || 'Bangladesh')}</p></div></section>
      <section class="section"><div class="container">
        <div class="split-2">
          <div class="panel pad-24" style="text-align:center">
            <img src="${esc(principalPhoto)}" onerror="this.src='/logo.svg'" alt="Principal" style="width:130px;height:130px;object-fit:cover;border:3px solid var(--plum);border-radius:50%;margin:0 auto 10px;display:block">
            <h3 style="margin-bottom:2px">${esc(principalName)}</h3>
            <div class="muted" style="margin-bottom:10px">${esc(t.name)}</div>
            <p class="quote">“${esc(principalMsg)}”</p>
            <div style="margin-top:14px">${sigRow?.sig_data ? `<img src="${esc(sigRow.sig_data)}" style="max-height:36px">` : ''}</div>
          </div>
          <div class="panel pad-24">
            <h3 style="margin-bottom:12px">Institution Overview</h3>
            <div class="stat-row"><span>Active Students</span><b>${studentCount}</b></div>
            <div class="stat-row"><span>Faculty &amp; Staff</span><b>${staffList.length}</b></div>
            <div class="stat-row"><span>Active Sessions</span><b>${esc(sessionList.join(', '))}</b></div>
            <div class="stat-row"><span>Phone</span><b>${esc(t.phone || '-')}</b></div>
          </div>
        </div>
        ${staffList.length ? (() => {
          const isLec = (d: string) => /lecturer|প্রভাষক/i.test(d || '');
          const isSen = (d: string) => /senior|সিনিয়র|সহযোগী|প্রধান/i.test(d || '');
          const isAsst = (d: string) => /assistant|সহকারী/i.test(d || '');
          const groups = [
            { title: 'প্রভাষক (Lecturers)', items: staffList.filter((s: any) => isLec(s.designation)) },
            { title: 'সিনিয়র শিক্ষক (Senior Teachers)', items: staffList.filter((s: any) => !isLec(s.designation) && isSen(s.designation)) },
            { title: 'সহকারী শিক্ষক (Assistant Teachers)', items: staffList.filter((s: any) => !isLec(s.designation) && !isSen(s.designation) && isAsst(s.designation)) },
            { title: 'অন্যান্য শিক্ষক ও স্টাফ (Other Faculty & Staff)', items: staffList.filter((s: any) => !isLec(s.designation) && !isSen(s.designation) && !isAsst(s.designation)) }
          ].filter(g => g.items.length);
          return groups.map(g => `<h2 class="sec-h" style="margin-top:28px">${g.title}</h2><div class="faculty-grid">${g.items.map((st: any) => {
            const photo = st.photo_data && String(st.photo_data).startsWith('data:image/') ? st.photo_data : '';
            const avatar = photo ? `<img class="staff-img" src="${esc(photo)}" alt="" loading="lazy">` : `<div class="avatar">${esc((st.name || 'T').charAt(0).toUpperCase())}</div>`;
            return `<div class="faculty-card">${avatar}<div><b>${esc(st.name)}</b><div class="muted" style="font-size:12.5px">${esc(st.designation || 'Teacher')}${st.subject ? ' • ' + esc(st.subject) : ''}</div>${st.phone ? `<div style="font-size:12px;margin-top:2px"><a href="tel:${esc(st.phone)}" style="color:var(--plum);text-decoration:none;font-weight:600">📞 ${esc(st.phone)}</a></div>` : ''}</div></div>`;
          }).join('')}</div>`).join('');
        })() : ''}
        <div class="panel pad-24" style="margin-top:34px;border-top-color:#065F46">
          <h3 style="margin-bottom:12px">জাতীয় জরুরি সেবা ও হেল্পলাইন (Bangladesh Govt.)</h3>
          <div class="hl-grid">${BD_EMERGENCY_HELPLINES.map(h => `<a class="hl-card" href="tel:${esc(h.code)}" style="--hl:${h.color}"><div><small style="color:${h.color};font-weight:700">${esc(h.tag)}</small><div style="font-weight:700;font-size:13.5px">${esc(h.titleBn)}</div></div><span class="hl-num">${esc(h.code)}</span></a>`).join('')}</div>
        </div>
      </div></section>`;
  }

  return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${esc(t.name)} — Official Website</title>
  <link rel="manifest" href="/manifest/${encodeURIComponent(t.subdomain)}.json">
  <meta name="theme-color" content="${primaryBrand}">
  <style>
    :root{--plum:${primaryBrand};--plum-deep:#3D1241;--plum-ink:#240A27;--plum-tint:#F6F1F7;--bg:#FFFFFF;--bg-soft:#F8F7FA;--ink:#1E1921;--muted:#5C5561;--line:#E4DFE6}
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Hind Siliguri',sans-serif;background:var(--bg);color:var(--ink);font-size:15px;line-height:1.6}
    a{color:inherit;text-decoration:none}
    .container{max-width:1140px;margin:0 auto;padding:0 20px}
    .topbar{background:#1B1420;border-bottom:1px solid rgba(255,255,255,.08);font-size:12.5px;color:#C9BFD1;padding:7px 0}
    .topbar a{color:#E9D5F0;font-weight:600}
    .topbar b{color:#FFF}
    .topbar-in{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .header{background:#FFF;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:50;box-shadow:0 1px 14px rgba(36,10,39,.06)}
    .header-in{display:flex;justify-content:space-between;align-items:center;min-height:78px;padding:8px 0;gap:14px}
    .brand{display:flex;align-items:center;gap:12px;min-width:0}
    .brand img{width:46px;height:46px;object-fit:contain;border:1px solid var(--line);padding:3px;background:#FFF;flex-shrink:0}
    .brand-name{font-size:clamp(16px,2vw,21px);font-weight:800;color:var(--plum-ink);line-height:1.2}
    .brand-sub{font-size:12px;color:var(--muted)}
    .nav{display:flex;align-items:center;gap:20px}
    .nav a{font-size:14px;font-weight:600;color:var(--ink);padding:6px 2px;position:relative}
    .nav a::after{content:'';position:absolute;left:0;bottom:0;width:0;height:2.5px;background:var(--plum);transition:width .22s ease}
    .nav a:hover::after,.nav a.active::after{width:100%}
    .nav a.active,.nav a:hover{color:var(--plum)}
    .menu-btn{display:none;background:#FFF;border:1px solid var(--line);padding:6px 10px;font-size:16px;cursor:pointer}
    .btn{display:inline-flex;align-items:center;justify-content:center;padding:11px 20px;font:inherit;font-size:13.5px;font-weight:700;border-radius:6px;border:1.5px solid transparent;cursor:pointer;white-space:nowrap;transition:transform .15s,box-shadow .15s}
    .btn:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(36,10,39,.14)}
    .btn-sm{padding:6px 12px;font-size:12.5px}
    .btn-plum{background:var(--plum);color:#FFF;border-color:var(--plum)}
    .btn-outline{background:#FFF;color:var(--ink);border-color:var(--plum)}
    .btn-ghost{background:rgba(255,255,255,.12);color:#FFF;border-color:rgba(255,255,255,.65)}
    .hero{background:radial-gradient(1100px 500px at 85% -10%,rgba(255,255,255,.14),transparent 60%),linear-gradient(125deg,#120A16 0%,#2D1233 55%,var(--plum) 100%);color:#FFF;padding:96px 0;position:relative;overflow:hidden}
    .hero::after{content:'';position:absolute;inset:auto -80px -140px auto;width:420px;height:420px;border:1px solid rgba(255,255,255,.12);border-radius:50%}
    .hero-kicker{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:#E9D5F0;margin-bottom:12px;display:inline-flex;align-items:center;gap:8px}
    .hero-kicker::before{content:'';width:26px;height:2px;background:#E9D5F0;display:inline-block}
    .hero h1{font-size:clamp(30px,4.4vw,50px);font-weight:800;line-height:1.12;margin-bottom:14px;letter-spacing:-.01em;animation:heroIn .6s ease both}
    @keyframes heroIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
    .hero-sub{font-size:17px;color:#ECE7EF;max-width:620px;margin-bottom:26px;line-height:1.7}
    .hero-actions{display:flex;gap:10px;flex-wrap:wrap}
    .page-head{background:linear-gradient(125deg,#190C1D,var(--plum));color:#FFF;padding:34px 0}
    .page-head h1{font-size:clamp(24px,3vw,34px);font-weight:800}
    .page-head p{color:#E9D5F0;margin-top:4px}
    .ticker{background:var(--plum-tint);border-bottom:1px solid var(--line);font-size:13px}
    .ticker-inner{display:flex;align-items:center;overflow:hidden}
    .ticker-tag{background:var(--plum);color:#FFF;font-size:11px;font-weight:800;padding:8px 14px;flex-shrink:0}
    .ticker-track{flex:1;overflow:hidden;white-space:nowrap;padding:6px 14px;color:var(--plum-ink);font-weight:600}
    .ticker-move{display:inline-block;padding-left:100%;animation:tkr 34s linear infinite}@keyframes tkr{0%{transform:translateX(0)}100%{transform:translateX(-100%)}}
    .section{padding:56px 0}.section-alt{background:var(--bg-soft);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
    .sec-h{font-size:24px;font-weight:800;color:var(--plum-ink);margin-bottom:22px;position:relative;padding-left:16px}
    .sec-h::before{content:'';position:absolute;left:0;top:6px;bottom:6px;width:5px;border-radius:3px;background:var(--plum)}
    .cards-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
    .quick-card{background:#FFF;border:1px solid var(--line);border-top:4px solid var(--plum);padding:24px;display:flex;flex-direction:column;gap:8px;transition:transform .18s,box-shadow .18s;border-radius:8px}
    .quick-card:hover{transform:translateY(-4px);box-shadow:0 14px 30px rgba(36,10,39,.1)}
    .quick-card b{font-size:17px;color:var(--plum-ink)}.quick-card span{font-size:13.5px;color:var(--muted)}.quick-card u{color:var(--plum);font-weight:700;font-size:13px}
    .split-2{display:grid;grid-template-columns:1fr 1fr;gap:24px}
    .panel{background:#FFF;border:1px solid var(--line);border-top:3px solid var(--plum);border-radius:8px;overflow:hidden}
    .stats-band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-top:34px}
    .stats-band>div{background:#1B1420;color:#FFF;padding:24px 18px;text-align:center}
    .stats-band b{display:block;font-size:30px;font-weight:800;color:#FFF;line-height:1.1}
    .stats-band span{font-size:12.5px;color:#C9BFD1;font-weight:600;text-transform:uppercase;letter-spacing:.06em}
    .pad-24{padding:22px}
    .panel-head{padding:14px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}
    .notice-list{list-style:none}
    .notice-list li{display:flex;gap:12px;padding:12px 18px;border-bottom:1px solid #F1EDF3;align-items:center}
    .date-pill{min-width:46px;text-align:center;padding:3px 6px;background:var(--plum-tint);border:1px solid #E5DFEA}
    .date-pill b{display:block;font-size:15px;color:var(--plum)}.date-pill span{display:block;font-size:10px;font-weight:700;color:var(--muted)}
    .principal-head{display:flex;flex-direction:column;gap:12px;padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid var(--line);text-align:center}
    .principal-head img{width:110px;height:110px;object-fit:cover;border:3px solid var(--plum);border-radius:50%;padding:0;margin:0 auto}
    .principal-head small{font-size:11px;font-weight:700;color:var(--plum)}
    .quote{font-size:15.5px;line-height:1.75;color:#2A2230;white-space:pre-line}
    .text-link{color:var(--plum);font-weight:700;font-size:13.5px;text-decoration:underline}
    .muted{color:var(--muted)}
    .field{margin-bottom:14px}.field label{display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;color:var(--muted)}
    .inp{width:100%;padding:10px 12px;border:1.5px solid #D1C9D5;font:inherit;font-size:14px;background:#FFF}
    .grid-2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .grid-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
    .alert{margin-top:14px;padding:12px 14px;font-size:13.5px;font-weight:600;display:none}
    .alert-ok{background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46}.alert-err{background:#FEF2F2;border:1px solid #FECACA;color:#991B1B}
    .stat-row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #F1EDF3}
    .faculty-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
    .faculty-card{background:#FFF;border:1px solid var(--line);padding:14px;display:flex;gap:12px;align-items:center}
    .faculty-card .staff-img{width:56px;height:56px;object-fit:cover;border-radius:50%;border:2px solid var(--plum);flex-shrink:0}
    .avatar{width:40px;height:40px;background:var(--plum);color:#FFF;font-weight:800;display:flex;align-items:center;justify-content:center;border-radius:3px;flex-shrink:0}
    .hl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
    .hl-card{display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--bg-soft);border:1px solid var(--line);border-left:4px solid var(--hl)}
    .hl-num{background:var(--hl);color:#FFF;font-weight:800;padding:4px 10px;border-radius:3px}
    .board-sheet{background:#FFF;border:2.5px solid #1E293B;padding:24px;max-width:920px;margin:0 auto}
    .board-meta{width:100%;border-collapse:collapse;margin:14px 0;font-size:13.5px}
    .board-meta td{border:1px solid #CBD5E1;padding:7px 10px}
    .board-marks{width:100%;border-collapse:collapse;margin-top:14px;font-size:13.5px}
    .board-marks th{background:#1E293B;color:#FFF;padding:8px 10px;text-align:left;border:1px solid #1E293B}
    .board-marks td{padding:7px 10px;border:1px solid #CBD5E1}
    .footer{background:#1B1420;border-top:1px solid var(--line);padding:36px 0;font-size:13px;color:#C9BFD1}
    .footer b{color:#FFF}.footer a{color:#E9D5F0;font-weight:600}
    .footer-in{display:flex;justify-content:space-between;flex-wrap:wrap;gap:14px;align-items:center}
    @media(max-width:860px){.split-2,.grid-2{grid-template-columns:1fr}.nav{display:none;position:absolute;top:100%;left:0;right:0;background:#FFF;flex-direction:column;align-items:flex-start;padding:14px 20px;border-bottom:2px solid var(--plum)}.nav.open{display:flex}.menu-btn{display:inline-block}}
    @media print{body *{visibility:hidden}#transcriptPrintZone,#transcriptPrintZone *{visibility:visible}#transcriptPrintZone{position:absolute;left:0;top:0;width:100%;background:#FFF}.no-print{display:none!important}}
  </style>
</head>
<body>
  <div class="topbar"><div class="container topbar-in">
    <div>${t.eiin ? `<span>EIIN: <b>${esc(t.eiin)}</b></span> • ` : ''}<span>Session: <b>${esc(sessionList[0])}</b></span>${t.phone ? ` • <span>Tel: <b><a href="tel:${esc(t.phone)}">${esc(t.phone)}</a></b></span>` : ''}</div>
    <div style="display:flex;gap:14px;align-items:center"><a href="${link('results')}">Results</a><a href="/app.html${isCustomHost ? '' : '?school=' + encodeURIComponent(t.subdomain)}"><b>Portal Login</b></a></div>
  </div></div>

  <header class="header"><div class="container header-in">
    <a href="${link('')}" class="brand"><img src="${esc(logoSrc)}" onerror="this.src='/logo.svg'" alt=""><div><div class="brand-name">${esc(t.name)}</div><div class="brand-sub">${esc(motto)}</div></div></a>
    <nav class="nav" id="pubNav">
      <a href="${link('')}" class="${page==='home'?'active':''}">Home</a>
      <a href="${link('notices')}" class="${page==='notices'?'active':''}">Notices</a>
      <a href="${link('admission')}" class="${page==='admission'?'active':''}">Admission</a>
      <a href="${link('results')}" class="${page==='results'?'active':''}">Results</a>
      <a href="${link('about')}" class="${page==='about'?'active':''}">About</a>
      <a class="btn btn-plum btn-sm" href="/app.html${isCustomHost ? '' : '?school=' + encodeURIComponent(t.subdomain)}">Login →</a>
    </nav>
    <button class="menu-btn" onclick="document.getElementById('pubNav').classList.toggle('open')">☰</button>
  </div></header>

  <main>${mainHtml}</main>

  <footer class="footer"><div class="container footer-in">
    <div><b style="color:#FFF">${esc(t.name)}</b> • ${esc(t.address || '')} ${t.eiin ? '• EIIN: ' + esc(t.eiin) : ''}</div>
    <div>© ${new Date().getFullYear()} ${esc(t.name)}</div>
  </div></footer>

  <script>
    const SUB=${JSON.stringify(t.subdomain)};
    let resMode='uid';
    function escJs(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
    function filterPubNotices(q){q=q.toLowerCase();document.querySelectorAll('#pubNoticeUl [data-n]').forEach(li=>{li.style.display=li.getAttribute('data-n').includes(q)?'flex':'none';});}
    function setResMode(m){
      resMode=m;
      document.getElementById('uidFieldBox').style.display=m==='uid'?'block':'none';
      document.getElementById('clsFieldBox').style.display=m==='roll'?'block':'none';
      document.getElementById('rollFieldBox').style.display=m==='roll'?'block':'none';
      document.getElementById('modeUidBtn').className='btn btn-sm '+(m==='uid'?'btn-plum':'btn-outline');
      document.getElementById('modeRollBtn').className='btn btn-sm '+(m==='roll'?'btn-plum':'btn-outline');
    }
    async function submitAdmission(e){
      e.preventDefault();const box=document.getElementById('admMsg'),form=e.target;box.style.display='none';
      try{
        const r=await fetch('/api/public/'+encodeURIComponent(SUB)+'/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
        const d=await r.json();if(!r.ok)throw new Error(d.error||'Failed');
        box.className='alert alert-ok';box.textContent='✓ Application submitted successfully! Institution office will contact you.';box.style.display='block';form.reset();
      }catch(err){box.className='alert alert-err';box.textContent=err.message;box.style.display='block';}
    }
    async function lookupBoardResult(e){
      e.preventDefault();const out=document.getElementById('resOutput');
      const ses=document.getElementById('resSession').value,ex=document.getElementById('resExam').value;
      const qs=new URLSearchParams({session:ses,examName:ex});
      if(resMode==='uid'){const uid=document.getElementById('resUid').value.trim();if(!uid)return;qs.set('studentUid',uid);}
      else{qs.set('class',document.getElementById('resClass').value);qs.set('roll',document.getElementById('resRoll').value.trim());}
      out.innerHTML='<div class="panel pad-24" style="text-align:center">Fetching official transcript...</div>';
      try{
        const r=await fetch('/api/public/'+encodeURIComponent(SUB)+'/result?'+qs.toString());
        const d=await r.json();if(!r.ok)throw new Error(d.error||'Result not found');
        const s=d.student,sc=d.school,exi=d.exam,sm=d.summary;
        const pass=sm.status==='Pass';
        out.innerHTML='<div id="transcriptPrintZone" class="board-sheet">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #1E293B;padding-bottom:12px;gap:12px">'+
            '<img src="'+escJs(sc.logoUrl)+'" onerror="this.src=\\'/logo.svg\\'" style="width:58px;height:58px;object-fit:contain">'+
            '<div style="text-align:center;flex:1"><h2 style="margin:0;font-size:22px;color:#0F172A">'+escJs(sc.name)+'</h2><div style="font-size:12.5px;color:#475569">'+escJs(sc.address||'')+(sc.eiin?' • EIIN: '+escJs(sc.eiin):'')+'</div><div style="display:inline-block;margin-top:6px;background:#1E293B;color:#FFF;padding:3px 16px;font-size:12.5px;font-weight:700;letter-spacing:.05em">ACADEMIC TRANSCRIPT — '+escJs(exi.examName)+' ('+escJs(exi.sessionYear)+')</div></div>'+
            '<div style="text-align:right;font-size:11.5px;color:#475569"><button type="button" class="btn btn-outline btn-sm no-print" onclick="window.print()">Print Sheet</button></div>'+
          '</div>'+
          '<table class="board-meta"><tbody>'+
            '<tr><td><b>Student ID</b></td><td><b>'+escJs(s.student_uid)+'</b></td><td><b>Class &amp; Section</b></td><td>'+escJs(s.class_name)+' ('+escJs(s.section||'A')+')</td></tr>'+
            '<tr><td><b>Name of Student</b></td><td><b>'+escJs(s.name)+'</b></td><td><b>Class Roll</b></td><td><b>'+escJs(s.roll)+'</b></td></tr>'+
            '<tr><td><b>Father\\'s Name</b></td><td>'+escJs(s.father_name||'-')+'</td><td><b>Group</b></td><td>'+escJs(s.group_name||'General')+'</td></tr>'+
            '<tr><td><b>Mother\\'s Name</b></td><td>'+escJs(s.mother_name||'-')+'</td><td><b>Result / GPA</b></td><td><b style="color:'+(pass?'#047857':'#B91C1C')+'">'+escJs(sm.status.toUpperCase())+' — GPA '+Number(sm.finalGpa).toFixed(2)+' ('+escJs(sm.letterGrade)+')</b></td></tr>'+
          '</tbody></table>'+
          '<table class="board-marks"><thead><tr><th>Code</th><th>Name of Subjects</th><th>Obtained</th><th>Full</th><th>Grade</th><th>GPA</th></tr></thead><tbody>'+
            d.subjects.map(x=>'<tr><td>'+escJs(x.code||'-')+'</td><td>'+escJs(x.subject)+(x.isFourth?' <small style="color:#68246D;font-weight:700">(4th / Optional)</small>':'')+'</td><td><b>'+(x.status==='Absent'?'ABS':x.obtained)+'</b></td><td>'+x.full+'</td><td><b>'+escJs(x.grade)+'</b></td><td>'+Number(x.gpa).toFixed(2)+'</td></tr>').join('')+
          '</tbody><tfoot><tr style="background:#F8FAFC;font-weight:700"><td colspan="2">Grand Total &amp; Result Summary</td><td>'+sm.totalMarks+'</td><td>-</td><td>'+escJs(sm.letterGrade)+'</td><td>GPA '+Number(sm.finalGpa).toFixed(2)+'</td></tr></tfoot></table>'+
          '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px;font-size:12px">'+
            '<div style="color:#64748B">Grading: 80–100 A+ (5.0) | 70–79 A (4.0) | 60–69 A- (3.5) | 50–59 B (3.0) | 40–49 C (2.0) | 33–39 D (1.0)</div>'+
            '<div style="text-align:center;min-width:170px">'+(sc.principalSig?'<img src="'+escJs(sc.principalSig)+'" style="max-height:36px;display:block;margin:0 auto 2px">':'<div style="height:24px"></div>')+'<div style="border-top:1px solid #334155;padding-top:3px;font-weight:700">'+(escJs(sc.principalName||'Principal / Head'))+'</div></div>'+
          '</div>'+
        '</div>';
      }catch(err){out.innerHTML='<div class="panel pad-24" style="max-width:780px;margin:0 auto"><div class="alert alert-err" style="display:block">'+escJs(err.message)+'</div></div>';}
    }
  </script>
</body>
</html>`);
}

async function renderStudentVerifyPage(c: any, sub: string, uid: string, isCustomHost = false) {
  const db = c.env.DB;
  const maint = await checkMaintenance(db);
  if (maint.active) return c.html(renderMaintenanceHtml(maint.title, maint.message), 503);
  const t = await db.prepare('SELECT id, name, subdomain, eiin, phone, address, brand_color, subscription_status FROM tenants WHERE subdomain = ?').bind(sub).first<any>();
  if (!t) return c.html(renderNotFoundPage(sub), 404);
  if (t.subscription_status !== 'active') return c.html(renderSuspendedPage(t.name), 402);

  const st = await db.prepare("SELECT id, student_uid, name, name_bn, class_name, section, group_name, roll, session_year, blood_group, status, (CASE WHEN photo_url != '' AND photo_url IS NOT NULL THEN 1 ELSE 0 END) as has_photo FROM students WHERE tenant_id = ? AND UPPER(student_uid) = ? AND is_deleted = 0").bind(t.id, uid.toUpperCase()).first<any>();
  if (!st) return c.html(`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invalid Student ID</title></head><body style="font-family:system-ui;background:#F8F7FA;padding:40px;text-align:center"><div style="max-width:440px;margin:auto;background:#FFF;border-top:4px solid #9F1239;padding:28px"><h2>Invalid or Inactive Student ID</h2><p style="color:#5C5561;margin:10px 0 18px">No student record matched ID "${esc(uid)}" at ${esc(t.name)}.</p><a href="${isCustomHost ? '/' : '/s/' + esc(t.subdomain)}" style="color:#68246D;font-weight:700">Visit Institution Website →</a></div></body></html>`, 404);

  const brand = safeHex(t.brand_color, '#68246D');
  const homeUrl = isCustomHost ? '/' : `/s/${encodeURIComponent(t.subdomain)}`;
  const photoUrl = st.has_photo ? `/api/student-suite/photo/${encodeURIComponent(st.id)}` : '/logo.svg';
  const active = (st.status || 'Active') === 'Active';

  return c.html(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verified ID: ${esc(st.student_uid)} — ${esc(t.name)}</title>
  <style>body{margin:0;min-height:100vh;background:#F4F2F7;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;padding:20px;color:#1E1921}.card{max-width:440px;width:100%;background:#FFF;border:1px solid #E4DFE6;border-top:5px solid ${brand};box-shadow:0 16px 40px rgba(36,10,39,.1);overflow:hidden}.hdr{padding:16px 20px;display:flex;align-items:center;gap:12px;border-bottom:1px solid #E4DFE6}.hdr img{width:44px;height:44px;object-fit:contain}.vbar{background:${active ? '#ECFDF5' : '#FEF2F2'};color:${active ? '#065F46' : '#991B1B'};padding:8px 20px;font-size:12.5px;font-weight:800;border-bottom:1px solid #E4DFE6}.body{padding:20px}.top{display:flex;gap:14px;align-items:center;margin-bottom:16px}.photo{width:82px;height:96px;object-fit:cover;border:2px solid ${brand};border-radius:4px}.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #F1EDF3;font-size:13.5px}.foot{padding:14px 20px;background:#FAF8FB;border-top:1px solid #E4DFE6;display:flex;justify-content:space-between;align-items:center;font-size:12.5px}</style></head>
  <body><div class="card">
    <div class="hdr"><img src="/api/branding/logo/${esc(t.subdomain)}" onerror="this.src='/logo.svg'"><div><b style="font-size:15px;display:block">${esc(t.name)}</b><small style="color:#5C5561">${t.eiin ? 'EIIN: ' + esc(t.eiin) : esc(t.address || '')}</small></div></div>
    <div class="vbar">${active ? '✓ VERIFIED OFFICIAL STUDENT IDENTITY' : '⚠ STUDENT STATUS: ' + esc(st.status).toUpperCase()}</div>
    <div class="body">
      <div class="top"><img class="photo" src="${esc(photoUrl)}" onerror="this.src='/logo.svg'"><div><h2 style="margin:0 0 4px;font-size:19px">${esc(st.name)}</h2>${st.name_bn ? `<div style="color:#5C5561;margin-bottom:4px">${esc(st.name_bn)}</div>` : ''}<span style="background:${brand};color:#FFF;padding:2px 8px;font-size:12px;font-weight:700;border-radius:3px">ID: ${esc(st.student_uid)}</span></div></div>
      <div class="row"><span>Class &amp; Section</span><b>${esc(st.class_name)} (${esc(st.section || 'A')})</b></div>
      <div class="row"><span>Class Roll</span><b>${st.roll}</b></div>
      <div class="row"><span>Group</span><b>${esc(st.group_name || 'General')}</b></div>
      <div class="row"><span>Academic Session</span><b>${esc(st.session_year || '-')}</b></div>
      <div class="row"><span>Blood Group</span><b style="color:#9F1239">${esc(st.blood_group || 'N/A')}</b></div>
      <div class="row" style="border:none"><span>Office Contact</span><b>${esc(t.phone || '-')}</b></div>
    </div>
    <div class="foot"><span>${esc(t.address || '')}</span><a href="${homeUrl}" style="color:${brand};font-weight:700">Visit Website →</a></div>
  </div></body></html>`);
}

function renderDirectoryPage(tenants: any[]) {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EduCore — Institutional Academic Network</title><link rel="manifest" href="/manifest.json"><style>:root{--plum:#68246D;--ink:#1E1921;--muted:#5C5561;--line:#E4DFE6}*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,sans-serif;background:#FFF;color:var(--ink);line-height:1.6}.wrap{max-width:1140px;margin:0 auto;padding:0 20px}header{background:#FFF;border-bottom:1px solid var(--line);padding:14px 0}.head-row{display:flex;justify-content:space-between;align-items:center;gap:14px}.brand{font-size:22px;font-weight:800}.hero{background:linear-gradient(125deg,#190C1D,#471A4E);color:#FFF;padding:48px 0}h1{font-size:clamp(26px,3.5vw,38px);font-weight:800;margin-bottom:10px}.btn{display:inline-block;padding:9px 16px;font-weight:700;font-size:13.5px;text-decoration:none;border-radius:3px;border:1.5px solid transparent;cursor:pointer}.btn-plum{background:var(--plum);color:#FFF}.btn-out{background:#FFF;color:var(--ink);border-color:var(--plum)}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:20px;margin:34px 0}.card{background:#FFF;border:1px solid var(--line);border-top:4px solid var(--plum);padding:20px;display:flex;flex-direction:column;justify-content:space-between}.card-top{display:flex;gap:12px;align-items:center;margin-bottom:12px}.crest{width:46px;height:46px;border:1px solid var(--line);padding:3px;background:#FFF;flex-shrink:0}.crest img{width:100%;height:100%;object-fit:contain}</style></head>
  <body><header><div class="wrap head-row"><div><div class="brand">EduCore Academic Network</div><small style="color:var(--muted)">Institutional Portals</small></div><a class="btn btn-plum" href="/app.html">Portal Login →</a></div></header>
  <section class="hero"><div class="wrap"><h1>প্রাতিষ্ঠানিক শিক্ষা পোর্টাল</h1><p style="color:#E9E2EC">নিবন্ধিত স্কুল ও কলেজের অফিসিয়াল ওয়েবসাইট, পোর্টাল ও সার্টিফিকেট যাচাইকরণ।</p><form onsubmit="event.preventDefault();const c=this.code.value.trim();if(c)location.href='/verify/'+encodeURIComponent(c);" style="display:flex;max-width:480px;margin-top:18px"><input name="code" required placeholder="Certificate Code (CERT-...)" style="flex:1;padding:10px 12px;border:none;font:inherit"><button class="btn btn-plum">Verify →</button></form></div></section>
  <main class="wrap"><div class="grid">${tenants.map(t => `<div class="card"><div><div class="card-top"><div class="crest"><img src="/api/branding/logo/${esc(t.subdomain)}" onerror="this.src='/logo.svg'"></div><div><h3>${esc(t.name)}</h3><small style="color:var(--muted)">${t.eiin ? 'EIIN: ' + esc(t.eiin) : esc(t.subdomain)}</small></div></div><p style="font-size:13px;color:var(--muted);margin-bottom:14px">${esc(t.motto || t.address || 'Official Academic Portal')}</p></div><div style="display:flex;gap:8px"><a class="btn btn-plum" href="/s/${esc(t.subdomain)}">Visit Website →</a><a class="btn btn-out" href="/app.html?school=${esc(t.subdomain)}">Login</a></div></div>`).join('') || '<div class="card"><p>No institutions yet. <a href="/app.html">Super Admin Login →</a></p></div>'}</div></main></body></html>`;
}

function renderNotFoundPage(sub: string) { return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not Found</title></head><body style="font-family:system-ui;background:#F8F7FA;padding:48px 20px;text-align:center"><div style="max-width:480px;margin:auto;background:#FFF;border-top:4px solid #68246D;padding:28px"><h2>Institution Not Found</h2><p style="color:#5C5561;margin:10px 0 18px">"${esc(sub)}" does not exist.</p><a href="/" style="background:#68246D;color:#FFF;padding:9px 16px;text-decoration:none;font-weight:700">Go Home →</a></div></body></html>`; }
function renderSuspendedPage(name: string) { return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title></head><body style="font-family:system-ui;background:#F8F7FA;padding:48px 20px;text-align:center"><div style="max-width:480px;margin:auto;background:#FFF;border-top:4px solid #9F1239;padding:28px"><h2>${esc(name)}</h2><p style="color:#5C5561;margin-top:10px">This website is temporarily offline.</p></div></body></html>`; }

publicSiteApp.get('/', async (c) => {
  const maint = await checkMaintenance(c.env.DB);
  if (maint.active) return c.html(renderMaintenanceHtml(maint.title, maint.message), 503);
  const hit = await resolveSubFromHost(c.env.DB, c.req.header('host'));
  if (hit) return renderSchoolShell(c, hit.subdomain, 'home', true);
  const { results } = await c.env.DB.prepare("SELECT name, subdomain, eiin, motto, address FROM tenants WHERE subscription_status = 'active' ORDER BY created_at DESC LIMIT 50").all<any>().catch(() => ({ results: [] }));
  return c.html(renderDirectoryPage(results || []));
});

for (const pg of ['notices', 'admission', 'results', 'about'] as const) {
  publicSiteApp.get(`/${pg}`, async (c) => {
    const hit = await resolveSubFromHost(c.env.DB, c.req.header('host'));
    return hit ? renderSchoolShell(c, hit.subdomain, pg, true) : c.redirect('/');
  });
}
publicSiteApp.get('/student/:uid', async (c) => {
  const hit = await resolveSubFromHost(c.env.DB, c.req.header('host'));
  return hit ? renderStudentVerifyPage(c, hit.subdomain, c.req.param('uid'), true) : c.redirect('/');
});

publicSiteApp.get('/s/:sub', async (c) => renderSchoolShell(c, c.req.param('sub'), 'home', false));
publicSiteApp.get('/s/:sub/', async (c) => renderSchoolShell(c, c.req.param('sub'), 'home', false));
publicSiteApp.get('/s/:sub/notices', async (c) => renderSchoolShell(c, c.req.param('sub'), 'notices', false));
publicSiteApp.get('/s/:sub/admission', async (c) => renderSchoolShell(c, c.req.param('sub'), 'admission', false));
publicSiteApp.get('/s/:sub/results', async (c) => renderSchoolShell(c, c.req.param('sub'), 'results', false));
publicSiteApp.get('/s/:sub/about', async (c) => renderSchoolShell(c, c.req.param('sub'), 'about', false));
publicSiteApp.get('/s/:sub/student/:uid', async (c) => renderStudentVerifyPage(c, c.req.param('sub'), c.req.param('uid'), false));
