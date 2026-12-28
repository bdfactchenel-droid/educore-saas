import { Hono } from 'hono';

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  AI?: any;
  GOOGLE_VERIFY?: string;
};

export const publicSiteApp = new Hono<{ Bindings: Bindings }>();

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]!));

const safeHex = (c: unknown, fb = '#68246D') => {
  const v = String(c ?? '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fb;
};

const formatDateShort = (raw: string | null | undefined) => {
  if (!raw) return { day: '--', mon: '---', full: '' };
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return { day: raw.slice(8, 10) || '--', mon: raw.slice(5, 7) || '---', full: raw };
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return {
    day: String(d.getDate()).padStart(2, '0'),
    mon: months[d.getMonth()],
    full: raw.slice(0, 10)
  };
};

const BD_EMERGENCY_HELPLINES = [
  { code: '999', titleBn: 'জাতীয় জরুরি সেবা', titleEn: 'Police, Fire & Ambulance (24/7)', tag: 'জরুরি সেবা', color: '#9F1239' },
  { code: '333', titleBn: 'সরকারি তথ্য ও সেবা', titleEn: 'National Info & Citizen Services', tag: 'তথ্য বাতায়ন', color: '#68246D' },
  { code: '109', titleBn: 'নারী ও শিশু নির্যাতন প্রতিরোধ', titleEn: 'Violence Prevention Helpline', tag: 'সুরক্ষা সেবা', color: '#7E22CE' },
  { code: '1098', titleBn: 'শিশু সহায়তা হেল্পলাইন', titleEn: 'National Child Helpline', tag: 'শিশু সুরক্ষা', color: '#0F766E' },
  { code: '102', titleBn: 'ফায়ার সার্ভিস ও সিভিল ডিফেন্স', titleEn: 'Fire & Rescue (Alt: 16163)', tag: 'অগ্নি নির্বাপণ', color: '#B91C1C' },
  { code: '16263', titleBn: 'স্বাস্থ্য বাতায়ন', titleEn: '24/7 Govt. Medical Advice', tag: 'স্বাস্থ্য সেবা', color: '#047857' },
  { code: '106', titleBn: 'দুদক হটলাইন', titleEn: 'Anti-Corruption Commission', tag: 'অভিযোগ কেন্দ্র', color: '#3730A3' },
  { code: '1090', titleBn: 'দুর্যোগের আগাম বার্তা', titleEn: 'Disaster & Weather Warning', tag: 'আবহাওয়া সতর্কতা', color: '#92400E' }
];

function crestFallbackSvg(initial: string) {
  return `<svg class="du-crest-fallback" viewBox="0 0 64 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M8 7H56V35C56 50.5 44 60.5 32 65C20 60.5 8 50.5 8 35V7Z" fill="#68246D"/>
    <path d="M8 7H56V21H8V7Z" fill="#46154A"/>
    <path d="M14 13H50V34.5C50 46.5 41.2 54.4 32 58.2C22.8 54.4 14 46.5 14 34.5V13Z" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.5"/>
    <text x="32" y="42" text-anchor="middle" fill="#FFFFFF" font-family="Georgia,serif" font-size="22" font-weight="700">${esc(initial)}</text>
  </svg>`;
}

async function renderSchoolPage(c: any, sub: string) {
  const db = c.env.DB;
  const t = await db.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();

  if (!t) return c.html(renderNotFoundPage(sub), 404);
  if (t.subscription_status && t.subscription_status !== 'active') return c.html(renderSuspendedPage(t.name), 402);

  const [noticesRes, blocksRes, staffRes, stdCountRow, sessionRow, branchRow, brandRow, sigRow] = await Promise.all([
    db.prepare('SELECT id, title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 15').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare('SELECT id, title, content, created_at FROM custom_web_blocks WHERE tenant_id = ? ORDER BY rowid ASC').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare('SELECT name, designation FROM staff WHERE tenant_id = ? ORDER BY rowid ASC LIMIT 12').bind(t.id).all<any>().catch(() => ({ results: [] })),
    db.prepare("SELECT COUNT(*) as cnt FROM students WHERE tenant_id = ? AND is_deleted = 0 AND status = 'Active'").bind(t.id).first<any>().catch(() => ({ cnt: 0 })),
    db.prepare('SELECT session_name FROM academic_sessions WHERE tenant_id = ? AND is_current = 1 LIMIT 1').bind(t.id).first<any>().catch(() => null),
    db.prepare('SELECT COUNT(*) as cnt FROM branches WHERE tenant_id = ?').bind(t.id).first<any>().catch(() => ({ cnt: 1 })),
    db.prepare('SELECT logo_data FROM tenant_branding WHERE tenant_id = ?').bind(t.id).first<any>().catch(() => null),
    db.prepare("SELECT signer_name, sig_data FROM brand_signatures WHERE tenant_id = ? AND (role_key = 'principal' OR role_key = 'head') LIMIT 1").bind(t.id).first<any>().catch(() => null)
  ]);

  const notices = noticesRes.results || [];
  const webBlocks = blocksRes.results || [];
  const staffList = staffRes.results || [];
  const studentCount = Number(stdCountRow?.cnt || 0);
  const currentSession = sessionRow?.session_name || String(new Date().getFullYear());
  const branchCount = Math.max(1, Number(branchRow?.cnt || 1));

  // Elevated Imperial Plum theme (respects non-default custom brand_color from CMS)
  const rawBrand = safeHex(t.brand_color, '#68246D');
  const isLegacyDefault = ['#0B1F3A', '#0F2942', '#002147', '#0F766E'].includes(rawBrand.toUpperCase());
  const primaryBrand = isLegacyDefault ? '#68246D' : rawBrand;

  const hasInlineLogo = brandRow?.logo_data && String(brandRow.logo_data).startsWith('data:image/');
  const logoSrc = hasInlineLogo ? brandRow.logo_data : `/api/branding/logo/${encodeURIComponent(t.subdomain)}`;
  const initial = (t.name || 'E').trim().charAt(0).toUpperCase();

  const principalName = t.principal_name || 'অধ্যক্ষ / প্রধান শিক্ষক';
  const principalMsg = t.principal_msg ||
    'জ্ঞান, শৃঙ্খলা এবং নৈতিক উৎকর্ষের সমন্বয়ে আমরা প্রতিটি শিক্ষার্থীকে আগামী দিনের যোগ্য, মানবিক ও সৃজনশীল নাগরিক হিসেবে গড়ে তুলতে প্রতিশ্রুতিবদ্ধ।';
  const motto = t.motto || 'Knowledge, Character & Academic Excellence';

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(t.name)} — Official Portal</title>
  <meta name="description" content="${esc(t.name)} | ${esc(motto)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400&family=Noto+Serif+Bengali:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --plum: ${primaryBrand};
      --plum-deep: #3D1241;
      --plum-ink: #240A27;
      --plum-tint: #F6F1F7;
      --plum-tint-2: #EFE6F2;
      --bg: #FFFFFF;
      --bg-soft: #F8F7FA;
      --ink: #1E1921;
      --muted: #5C5561;
      --line: #E4DFE6;
      --line-dark: #D1C9D5;
      --font-sans: 'Plus Jakarta Sans', 'Hind Siliguri', system-ui, -apple-system, sans-serif;
      --font-serif: 'Newsreader', 'Noto Serif Bengali', Georgia, serif;
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: var(--font-sans);
      background: var(--bg);
      color: var(--ink);
      font-size: 15.5px;
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }
    .container { max-width: 1180px; margin: 0 auto; padding: 0 24px; }

    /* Durham-Style Signature Curved-Corner Buttons */
    .du-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 11px 22px;
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 700;
      border-radius: 0 0 18px 0;
      border: 1.5px solid transparent;
      cursor: pointer;
      transition: all .18s ease;
      white-space: nowrap;
    }
    .du-btn-plum { background: var(--plum); color: #FFFFFF; border-color: var(--plum); }
    .du-btn-plum:hover { background: var(--plum-deep); border-color: var(--plum-deep); transform: translateY(-1px); }
    .du-btn-outline { background: #FFFFFF; color: var(--ink); border-color: var(--plum); }
    .du-btn-outline:hover { background: var(--plum-tint); color: var(--plum); }
    .du-btn-ghost-white { background: rgba(255,255,255,0.06); color: #FFFFFF; border-color: rgba(255,255,255,0.75); }
    .du-btn-ghost-white:hover { background: #FFFFFF; color: var(--plum-ink); border-color: #FFFFFF; }

    /* Top Minimal Utility Bar */
    .du-topbar {
      background: var(--bg-soft);
      border-bottom: 1px solid var(--line);
      font-size: 12.5px;
      color: var(--muted);
    }
    .du-topbar-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 36px;
      padding: 5px 0;
      gap: 12px;
      flex-wrap: wrap;
    }
    .du-top-meta { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
    .du-top-meta strong { color: var(--ink); font-weight: 600; }
    .du-top-links { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
    .du-top-links a:hover { color: var(--plum); text-decoration: underline; }
    .du-sos-chip {
      background: #9F1239;
      color: #FFFFFF !important;
      padding: 2px 9px;
      border-radius: 0 0 8px 0;
      font-weight: 700;
      font-size: 11.5px;
      text-decoration: none !important;
    }

    /* Clean White Editorial Header (Matches Durham Screenshot 2) */
    .du-header {
      background: #FFFFFF;
      border-bottom: 1px solid var(--line);
      position: sticky;
      top: 0;
      z-index: 60;
    }
    .du-header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 76px;
      padding: 10px 0;
      gap: 20px;
    }
    .du-brand {
      display: flex;
      align-items: center;
      gap: 13px;
      min-width: 0;
    }
    .du-logo-box {
      width: 50px;
      height: 50px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: #FFFFFF;
      border: 1px solid var(--line);
      border-radius: 2px;
      padding: 3px;
    }
    .du-logo-box img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .du-crest-fallback { width: 100%; height: 100%; display: none; }
    .du-brand-text { min-width: 0; }
    .du-brand-name {
      font-family: var(--font-serif);
      font-size: clamp(18px, 2vw, 23px);
      font-weight: 700;
      color: var(--ink);
      line-height: 1.15;
    }
    .du-brand-sub {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 390px;
      margin-top: 2px;
    }
    .du-nav {
      display: flex;
      align-items: center;
      gap: 22px;
    }
    .du-nav a {
      font-size: 14px;
      font-weight: 600;
      color: var(--ink);
      transition: color .15s;
      white-space: nowrap;
    }
    .du-nav a:hover { color: var(--plum); }
    .du-icon-btn {
      background: transparent;
      border: 1px solid var(--line);
      width: 36px;
      height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      color: var(--ink);
      border-radius: 2px;
    }
    .du-icon-btn:hover { border-color: var(--plum); color: var(--plum); }
    .du-menu-btn { display: none; }

    /* Atmospheric Durham-Style Hero Banner */
    .du-hero {
      position: relative;
      background:
        radial-gradient(900px 420px at 82% 22%, rgba(168, 85, 247, 0.22), transparent 65%),
        radial-gradient(700px 460px at 18% 85%, rgba(104, 36, 109, 0.45), transparent 70%),
        linear-gradient(125deg, #190C1D 0%, #2D1233 48%, #471A4E 100%);
      color: #FFFFFF;
      padding: 68px 0 64px;
      overflow: hidden;
    }
    /* Subtle architectural Gothic/Collegiate arch motif in background */
    .du-hero-arch {
      position: absolute;
      right: -40px;
      top: -20px;
      width: 520px;
      height: 520px;
      opacity: 0.08;
      pointer-events: none;
    }
    .du-hero-content {
      position: relative;
      z-index: 2;
      max-width: 780px;
    }
    .du-hero-kicker {
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #E9D5F0;
      margin-bottom: 14px;
    }
    .du-hero h1 {
      font-family: var(--font-sans);
      font-size: clamp(30px, 4.4vw, 52px);
      font-weight: 800;
      line-height: 1.12;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      margin-bottom: 20px;
    }
    .du-hero-rule {
      width: 100%;
      max-width: 540px;
      height: 1px;
      background: rgba(255, 255, 255, 0.42);
      margin-bottom: 18px;
    }
    .du-hero p {
      font-size: 16px;
      color: #ECE7EF;
      max-width: 620px;
      margin-bottom: 28px;
      line-height: 1.65;
    }
    .du-hero-actions { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }

    /* Live Notice Strip directly beneath Hero */
    .du-ticker {
      background: var(--plum-tint);
      border-bottom: 1px solid var(--line);
      display: flex;
      align-items: center;
      font-size: 13.5px;
    }
    .du-ticker-inner { display: flex; align-items: center; width: 100%; overflow: hidden; }
    .du-ticker-badge {
      background: var(--plum);
      color: #FFFFFF;
      font-size: 11.5px;
      font-weight: 700;
      padding: 9px 16px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .du-ticker-track { flex: 1; overflow: hidden; white-space: nowrap; padding: 7px 16px; color: var(--plum-ink); font-weight: 600; }
    .du-ticker-move { display: inline-block; padding-left: 100%; animation: duTicker 36s linear infinite; }
    .du-ticker:hover .du-ticker-move { animation-play-state: paused; }
    @keyframes duTicker { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }

    /* Durham "Find / Quick Search" Band (Exact match to Screenshot 2) */
    .du-search-band {
      background: #FFFFFF;
      padding: 46px 0 42px;
      border-bottom: 1px solid var(--line);
    }
    .du-search-wrap { max-width: 760px; }
    .du-sec-title {
      font-size: clamp(23px, 2.6vw, 30px);
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.015em;
      line-height: 1.2;
      margin-bottom: 16px;
    }
    .du-search-box {
      display: flex;
      align-items: stretch;
      max-width: 680px;
      margin-bottom: 14px;
    }
    .du-search-box input {
      flex: 1;
      padding: 13px 16px;
      border: 1.5px solid #C8C0CC;
      border-right: none;
      font: inherit;
      font-size: 15px;
      color: var(--ink);
      background: #FFFFFF;
      outline: none;
    }
    .du-search-box input:focus { border-color: var(--plum); }
    .du-search-submit {
      background: var(--plum);
      color: #FFFFFF;
      border: none;
      padding: 0 22px;
      border-radius: 0 0 18px 0;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background .15s;
    }
    .du-search-submit:hover { background: var(--plum-deep); }
    .du-popular-links {
      font-size: 13.5px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-bottom: 20px;
    }
    .du-popular-links a {
      color: var(--plum);
      text-decoration: underline;
      text-underline-offset: 3px;
      font-weight: 600;
    }
    .du-popular-links a:hover { color: var(--plum-deep); }

    /* Discover & Editorial Sections */
    .du-section { padding: 56px 0; }
    .du-section-alt { background: var(--bg-soft); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }

    .du-discover-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 28px;
    }
    .du-story-card {
      background: #FFFFFF;
      border: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      transition: transform .16s, box-shadow .16s;
    }
    .du-story-card:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(36, 10, 39, 0.07); }
    .du-story-visual {
      height: 155px;
      padding: 20px 22px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      color: #FFFFFF;
      background: linear-gradient(135deg, var(--plum-ink) 0%, var(--plum) 100%);
    }
    .du-story-visual.alt { background: linear-gradient(135deg, #27272A 0%, #4C1D95 100%); }
    .du-story-visual.teal { background: linear-gradient(135deg, #134E4A 0%, #0F766E 100%); }
    .du-story-tag {
      display: inline-block;
      align-self: flex-start;
      background: rgba(255,255,255,0.16);
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .du-story-body { padding: 22px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
    .du-story-title {
      font-size: 18px;
      font-weight: 700;
      color: var(--plum);
      margin-bottom: 8px;
      line-height: 1.35;
    }
    .du-story-text { font-size: 14.5px; color: var(--muted); white-space: pre-line; margin-bottom: 14px; }
    .du-story-link { font-size: 13.5px; font-weight: 700; color: var(--plum); text-decoration: underline; text-underline-offset: 3px; }

    /* Hybrid Split: Notice Board + Principal's Desk */
    .du-hybrid-grid {
      display: grid;
      grid-template-columns: 1.05fr 0.95fr;
      gap: 32px;
      align-items: start;
    }
    .du-panel {
      background: #FFFFFF;
      border: 1px solid var(--line);
      border-top: 4px solid var(--plum);
    }
    .du-panel-head {
      padding: 18px 22px;
      border-bottom: 1px solid var(--line);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .du-panel-head h3 { font-size: 18px; font-weight: 800; color: var(--ink); }
    .du-notice-list { list-style: none; max-height: 350px; overflow-y: auto; }
    .du-notice-row {
      display: flex;
      gap: 14px;
      padding: 14px 22px;
      border-bottom: 1px solid #F1EDF3;
      align-items: flex-start;
    }
    .du-notice-row:hover { background: var(--plum-tint); }
    .du-date-pill {
      min-width: 48px;
      text-align: center;
      padding: 4px 6px;
      background: var(--plum-tint);
      border: 1px solid var(--plum-tint-2);
    }
    .du-date-pill b { display: block; font-size: 16px; line-height: 1.1; color: var(--plum); }
    .du-date-pill span { display: block; font-size: 10px; font-weight: 700; color: var(--muted); }

    .du-principal-box {
      background: #FFFFFF;
      border: 1px solid var(--line);
      padding: 28px;
    }
    .du-principal-top {
      display: flex;
      align-items: center;
      gap: 16px;
      padding-bottom: 18px;
      margin-bottom: 18px;
      border-bottom: 1px solid var(--line);
    }
    .du-seal-wrap {
      width: 68px;
      height: 68px;
      border: 1px solid var(--line);
      padding: 5px;
      background: #FFF;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .du-seal-wrap img { width: 100%; height: 100%; object-fit: contain; }
    .du-quote {
      font-family: var(--font-serif);
      font-size: 18px;
      line-height: 1.75;
      color: var(--ink);
      white-space: pre-line;
    }

    /* Durham 2x2 Mosaic Feature (Screenshot 1 Style) */
    .du-mosaic-wrap {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: center;
    }
    .du-mosaic-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      background: #FFFFFF;
      border: 1px solid var(--line);
    }
    .du-mosaic-tile {
      min-height: 165px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      color: #FFFFFF;
      position: relative;
    }
    .du-tile-1 { background: linear-gradient(155deg, #2E1035 0%, #581C61 100%); }
    .du-tile-2 { background: linear-gradient(155deg, #1E293B 0%, #334155 100%); }
    .du-tile-3 { background: linear-gradient(155deg, #5B1E63 0%, #832B8D 100%); }
    .du-tile-4 { background: linear-gradient(155deg, #0F3D3E 0%, #115E59 100%); }
    .du-tile-pill {
      display: inline-block;
      align-self: flex-start;
      background: rgba(255,255,255,0.95);
      color: var(--ink);
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      margin-bottom: 8px;
    }
    .du-tile-val { font-size: 28px; font-weight: 800; line-height: 1.1; }
    .du-tile-sub { font-size: 12.5px; color: rgba(255,255,255,0.85); margin-top: 4px; }

    /* Faculty Strip */
    .du-faculty-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 14px;
      margin-top: 22px;
    }
    .du-faculty-card {
      background: #FFFFFF;
      border: 1px solid var(--line);
      padding: 15px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .du-avatar {
      width: 42px;
      height: 42px;
      background: var(--plum);
      color: #FFFFFF;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 0 0 12px 0;
      flex-shrink: 0;
    }

    /* Interactive Forms: Admission & Results */
    .du-forms-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: start;
    }
    .du-form-box {
      background: #FFFFFF;
      border: 1px solid var(--line);
      border-top: 4px solid var(--plum);
      padding: 28px;
    }
    .du-field { margin-bottom: 14px; }
    .du-field label {
      display: block;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink);
      margin-bottom: 5px;
    }
    .du-field input, .du-field select {
      width: 100%;
      padding: 10px 12px;
      border: 1.5px solid #D1C9D5;
      font: inherit;
      font-size: 14.5px;
      background: #FFFFFF;
      color: var(--ink);
      outline: none;
    }
    .du-field input:focus, .du-field select:focus { border-color: var(--plum); box-shadow: 0 0 0 3px rgba(104, 36, 109, 0.1); }
    .du-alert { margin-top: 14px; padding: 12px 14px; font-size: 13.5px; font-weight: 600; display: none; }
    .du-alert-ok { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
    .du-alert-err { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; }

    .du-transcript { margin-top: 18px; border: 2px solid var(--plum); padding: 18px; background: #FCFBFC; }
    .du-transcript table { width: 100%; border-collapse: collapse; font-size: 13.5px; margin-top: 10px; }
    .du-transcript th { background: var(--plum); color: #FFFFFF; padding: 7px 10px; text-align: left; font-size: 12px; }
    .du-transcript td { padding: 7px 10px; border-bottom: 1px solid var(--line); }

    /* Bangladesh Govt National Emergency Helplines */
    .bd-gov-panel {
      background: #FFFFFF;
      border: 1px solid var(--line);
      padding: 28px;
    }
    .bd-gov-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 18px;
      margin-bottom: 20px;
      border-bottom: 1px solid var(--line);
    }
    .bd-gov-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #ECFDF5;
      color: #065F46;
      border: 1px solid #A7F3D0;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 700;
    }
    .bd-red-dot { width: 8px; height: 8px; border-radius: 50%; background: #E11D48; }
    .bd-hl-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
      gap: 12px;
    }
    .bd-hl-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 13px 15px;
      background: var(--bg-soft);
      border: 1px solid var(--line);
      border-left: 4px solid var(--hl);
      transition: transform .14s, background .14s;
    }
    .bd-hl-card:hover { background: #FFFFFF; transform: translateY(-1px); box-shadow: 0 6px 16px rgba(0,0,0,0.05); }
    .bd-hl-num {
      background: var(--hl);
      color: #FFFFFF;
      font-weight: 800;
      font-size: 18px;
      padding: 6px 12px;
      border-radius: 0 0 12px 0;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }

    /* Durham-Style Clean White 5-Column Footer (Matches Screenshot 1) */
    .du-footer {
      background: #FFFFFF;
      border-top: 1px solid var(--line);
      padding: 46px 0 36px;
      color: var(--ink);
      font-size: 13.5px;
    }
    .du-footer-cta-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 20px;
      padding-bottom: 36px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 34px;
    }
    .du-social-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .du-social-dot {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid #C8C0CC;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink);
      transition: all .15s;
    }
    .du-social-dot:hover { border-color: var(--plum); color: var(--plum); background: var(--plum-tint); }
    .du-footer-cols {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 24px;
      margin-bottom: 36px;
    }
    .du-footer-col::before {
      content: "";
      display: block;
      width: 24px;
      height: 2px;
      background: var(--ink);
      margin-bottom: 10px;
    }
    .du-footer-col h4 { font-size: 14px; font-weight: 700; color: var(--ink); margin-bottom: 12px; }
    .du-footer-col ul { list-style: none; }
    .du-footer-col li { margin-bottom: 7px; color: var(--muted); font-size: 13px; }
    .du-footer-col a:hover { color: var(--plum); text-decoration: underline; }
    .du-footer-brand {
      padding-top: 22px;
      border-top: 1px solid var(--line);
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: 20px;
    }
    .du-legal-links { display: flex; gap: 16px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); margin-top: 14px; }
    .du-legal-links a { text-decoration: underline; }

    @media (max-width: 920px) {
      .du-hybrid-grid, .du-mosaic-wrap, .du-forms-grid { grid-template-columns: 1fr; }
      .du-footer-cols { grid-template-columns: repeat(2, 1fr); }
      .du-nav {
        display: none;
        position: absolute;
        top: 100%;
        left: 0;
        right: 0;
        background: #FFFFFF;
        flex-direction: column;
        align-items: flex-start;
        padding: 16px 24px 22px;
        gap: 12px;
        border-bottom: 2px solid var(--plum);
        box-shadow: 0 12px 24px rgba(0,0,0,0.08);
      }
      .du-nav.open { display: flex; }
      .du-menu-btn { display: inline-flex; }
    }
    @media print {
      body * { visibility: hidden; }
      #transcriptPrintZone, #transcriptPrintZone * { visibility: visible; }
      #transcriptPrintZone { position: absolute; left: 0; top: 0; width: 100%; background: #FFF; }
    }
  </style>
</head>
<body>

  <!-- Top Utility Strip -->
  <div class="du-topbar">
    <div class="container du-topbar-inner">
      <div class="du-top-meta">
        ${t.eiin ? `<span>EIIN: <strong>${esc(t.eiin)}</strong></span>` : ''}
        <span>Session: <strong>${esc(currentSession)}</strong></span>
        ${t.phone ? `<span>Contact: <strong><a href="tel:${esc(t.phone)}">${esc(t.phone)}</a></strong></span>` : ''}
      </div>
      <div class="du-top-links">
        <a href="#verify-cert">Certificate Verify</a>
        <a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Staff &amp; Student Portal</a>
        <a href="#emergency-helpline" class="du-sos-chip">জরুরি সেবা ৯৯৯</a>
      </div>
    </div>
  </div>

  <!-- Clean White Editorial Header -->
  <header class="du-header">
    <div class="container du-header-inner">
      <a href="/s/${encodeURIComponent(t.subdomain)}" class="du-brand">
        <div class="du-logo-box">
          <img src="${esc(logoSrc)}" alt="${esc(t.name)} Logo" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
          ${crestFallbackSvg(initial)}
        </div>
        <div class="du-brand-text">
          <div class="du-brand-name">${esc(t.name)}</div>
          <div class="du-brand-sub">${esc(motto)}</div>
        </div>
      </a>

      <nav class="du-nav" id="duNav">
        <a href="#quick-search">Search</a>
        <a href="#discover">Discover</a>
        <a href="#notices">Notices</a>
        <a href="#admission">Admission</a>
        <a href="#results">Results</a>
        <a href="#emergency-helpline">জরুরি সেবা</a>
        <a class="du-btn du-btn-plum" style="padding:8px 18px;font-size:13px" href="/app.html?school=${encodeURIComponent(t.subdomain)}">Portal Login →</a>
      </nav>

      <div style="display:flex;gap:8px;align-items:center">
        <a href="#quick-search" class="du-icon-btn" title="Search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </a>
        <button class="du-icon-btn du-menu-btn" onclick="document.getElementById('duNav').classList.toggle('open')" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>
    </div>
  </header>

  <!-- Full-Bleed Durham-Inspired Hero -->
  <section class="du-hero">
    <svg class="du-hero-arch" viewBox="0 0 400 400" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M60 390V180C60 95 122 35 200 35C278 35 340 95 340 180V390" stroke="#FFFFFF" stroke-width="6"/>
      <path d="M105 390V190C105 125 148 80 200 80C252 80 295 125 295 190V390" stroke="#FFFFFF" stroke-width="3"/>
      <circle cx="200" cy="175" r="42" stroke="#FFFFFF" stroke-width="3"/>
    </svg>
    <div class="container">
      <div class="du-hero-content">
        <div class="du-hero-kicker">${esc(currentSession)} Academic Year • ${esc(t.address || 'Bangladesh')}</div>
        <h1>${esc(t.name)}</h1>
        <div class="du-hero-rule"></div>
        <p>${esc(motto)}। জ্ঞান, শৃঙ্খলা এবং আধুনিক শিক্ষাব্যবস্থার সমন্বয়ে একটি নির্ভরযোগ্য শিক্ষাপ্রতিষ্ঠান।</p>
        <div class="du-hero-actions">
          <a href="#admission" class="du-btn du-btn-ghost-white">অনলাইন ভর্তি আবেদন →</a>
          <a href="#results" class="du-btn du-btn-plum">পরীক্ষার ফলাফল দেখুন →</a>
        </div>
      </div>
    </div>
  </section>

  <!-- Live Notice Ticker -->
  <div class="du-ticker">
    <div class="container du-ticker-inner">
      <span class="du-ticker-badge">অফিশিয়াল বিজ্ঞপ্তি</span>
      <div class="du-ticker-track">
        <div class="du-ticker-move">${esc(notices.length ? notices.slice(0, 5).map((n: any) => `[${n.published_date || ''}] ${n.title}`).join('   •   ') : `${t.name} — অনলাইন ভর্তি ও একাডেমিক পোর্টাল চালু রয়েছে।`)}</div>
      </div>
    </div>
  </div>

  <!-- Quick Search Section (Durham "Find a course" Pattern) -->
  <section class="du-search-band" id="quick-search">
    <div class="container">
      <div class="du-search-wrap">
        <h2 class="du-sec-title">তথ্য, নোটিশ বা সার্টিফিকেট খুঁজুন</h2>
        <form class="du-search-box" onsubmit="handleQuickSearch(event)">
          <input id="quickSearchInput" placeholder="নোটিশের শিরোনাম, রোল অথবা সার্টিফিকেট কোড (CERT-...) লিখুন...">
          <button type="submit" class="du-search-submit" aria-label="Search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </button>
        </form>
        <div id="quickSearchFeedback" style="font-size:13.5px;color:var(--plum);font-weight:600;margin-bottom:10px"></div>

        <div class="du-popular-links">
          <span>জনপ্রিয় সেবা:</span>
          <a href="#admission">অনলাইন ভর্তি</a>
          <a href="#results">পরীক্ষার ফলাফল</a>
          <a href="#notices">নোটিশ বোর্ড</a>
          <a href="#verify-cert">সার্টিফিকেট যাচাই</a>
          <a href="#principal">অধ্যক্ষের বাণী</a>
          <a href="#emergency-helpline">জরুরি সেবা ৯৯৯</a>
        </div>

        <a href="#notices" class="du-btn du-btn-outline">সব বিজ্ঞপ্তি দেখুন →</a>
      </div>
    </div>
  </section>

  <!-- Discover Cards Section (Durham Screenshot 2 Style) -->
  <section class="du-section" id="discover">
    <div class="container">
      <h2 class="du-sec-title" style="margin-bottom:24px">Discover</h2>
      <div class="du-discover-grid">
        ${webBlocks.length ? webBlocks.map((b: any, i: number) => `
          <article class="du-story-card">
            <div class="du-story-visual ${i % 3 === 1 ? 'alt' : (i % 3 === 2 ? 'teal' : '')}">
              <span class="du-story-tag">Campus Highlight</span>
              <strong style="font-size:19px;line-height:1.25">${esc(b.title)}</strong>
            </div>
            <div class="du-story-body">
              <p class="du-story-text">${esc(b.content)}</p>
              <a href="#admission" class="du-story-link">আরও জানুন →</a>
            </div>
          </article>
        `).join('') : `
          <article class="du-story-card">
            <div class="du-story-visual">
              <span class="du-story-tag">Academic Standard</span>
              <strong style="font-size:19px">সৃজনশীল পাঠদান ও ল্যাব সুবিধা</strong>
            </div>
            <div class="du-story-body">
              <p class="du-story-text">জাতীয় শিক্ষাক্রম ও বোর্ডের নীতিমালা অনুসরণে নিয়মিত ক্লাস, প্র্যাকটিক্যাল ল্যাব ও সৃজনশীল মূল্যায়নের মাধ্যমে শিক্ষার্থীদের গড়ে তোলা হয়।</p>
              <a href="#admission" class="du-story-link">ভর্তি আবেদন করুন →</a>
            </div>
          </article>
          <article class="du-story-card">
            <div class="du-story-visual alt">
              <span class="du-story-tag">Digital Ecosystem</span>
              <strong style="font-size:19px">অভিভাবক ও শিক্ষার্থী পোর্টাল</strong>
            </div>
            <div class="du-story-body">
              <p class="du-story-text">ক্লাস রুটিন, ডিজিটাল ডায়েরি, উপস্থিতি এবং ফি রিসিপ্ট অভিভাবক ও শিক্ষার্থীরা যেকোনো সময় অনলাইনে দেখতে পারেন।</p>
              <a href="/app.html?school=${encodeURIComponent(t.subdomain)}" class="du-story-link">পোর্টালে লগইন করুন →</a>
            </div>
          </article>
          <article class="du-story-card">
            <div class="du-story-visual teal">
              <span class="du-story-tag">Examination &amp; Merit</span>
              <strong style="font-size:19px">বোর্ড মানের ফলাফল ও ট্রান্সক্রিপ্ট</strong>
            </div>
            <div class="du-story-body">
              <p class="du-story-text">CQ, MCQ ও প্র্যাকটিক্যাল অংশের আলাদা পাস নীতিমালা এবং তাৎক্ষণিক প্রিন্টযোগ্য একাডেমিক ট্রান্সক্রিপ্ট সিস্টেম।</p>
              <a href="#results" class="du-story-link">ফলাফল দেখুন →</a>
            </div>
          </article>
        `}
      </div>
    </div>
  </section>

  <!-- Hybrid Section: Notice Board + Principal's Desk -->
  <section class="du-section du-section-alt" id="notices">
    <div class="container">
      <div class="du-hybrid-grid">
        <!-- Notice Board -->
        <div class="du-panel">
          <div class="du-panel-head">
            <h3>অফিসিয়াল নোটিশ বোর্ড</h3>
            <span style="font-size:12px;font-weight:700;color:var(--plum)">${notices.length} টি বিজ্ঞপ্তি</span>
          </div>
          <ul class="du-notice-list" id="noticeList">
            ${notices.length ? notices.map((n: any) => {
              const dt = formatDateShort(n.published_date);
              return `<li class="du-notice-row" data-notice="${esc(n.title.toLowerCase())}">
                <div class="du-date-pill"><b>${esc(dt.day)}</b><span>${esc(dt.mon)}</span></div>
                <div style="font-size:14.5px;font-weight:600;color:var(--ink)">${esc(n.title)}</div>
              </li>`;
            }).join('') : `<li class="du-notice-row"><span style="color:var(--muted)">কোনো বিজ্ঞপ্তি প্রকাশিত হয়নি।</span></li>`}
          </ul>
        </div>

        <!-- Principal's Desk -->
        <div class="du-principal-box" id="principal">
          <div class="du-principal-top">
            <div class="du-seal-wrap">
              <img src="${esc(logoSrc)}" alt="${esc(t.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
              ${crestFallbackSvg(initial)}
            </div>
            <div>
              <div style="font-size:11.5px;font-weight:700;color:var(--plum);text-transform:uppercase;letter-spacing:0.06em">Message from the Principal</div>
              <h3 style="font-family:var(--font-serif);font-size:21px;color:var(--ink)">${esc(principalName)}</h3>
              <div style="font-size:13px;color:var(--muted)">${esc(t.name)}</div>
            </div>
          </div>
          <p class="du-quote">“${esc(principalMsg)}”</p>
          <div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px">
            <div>
              ${sigRow?.sig_data ? `<img src="${esc(sigRow.sig_data)}" alt="Signature" style="max-height:42px;display:block;margin-bottom:4px">` : ''}
              <strong style="font-size:13.5px;color:var(--ink)">${esc(sigRow?.signer_name || principalName)}</strong>
            </div>
            <a href="/app.html?school=${encodeURIComponent(t.subdomain)}" class="du-btn du-btn-outline" style="padding:7px 14px;font-size:12.5px">Admin Portal →</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 2x2 Institutional Mosaic & Faculty (Matches Durham Screenshot 1 Mosaic) -->
  <section class="du-section">
    <div class="container">
      <div class="du-mosaic-wrap">
        <div>
          <div style="font-size:12px;font-weight:700;color:var(--plum);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px">At a Glance • ${esc(currentSession)}</div>
          <h2 class="du-sec-title">প্রতিষ্ঠানের পরিসংখ্যান ও শিক্ষকমণ্ডলী</h2>
          <p style="color:var(--muted);margin-bottom:22px">দক্ষ শিক্ষকমণ্ডলী, সুশৃঙ্খল একাডেমিক পরিবেশ এবং আধুনিক প্রযুক্তি-নির্ভর শিক্ষা ব্যবস্থাপনায় আমরা অঙ্গীকারবদ্ধ।</p>
          <a href="#admission" class="du-btn du-btn-plum">ভর্তি নির্দেশিকা ও আবেদন →</a>

          ${staffList.length ? `
            <div class="du-faculty-grid">
              ${staffList.slice(0, 6).map((st: any) => `
                <div class="du-faculty-card">
                  <div class="du-avatar">${esc((st.name || 'T').trim().charAt(0).toUpperCase())}</div>
                  <div>
                    <div style="font-weight:700;font-size:14px;color:var(--ink)">${esc(st.name)}</div>
                    <div style="font-size:12px;color:var(--muted)">${esc(st.designation || 'Faculty')}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="du-mosaic-grid">
          <div class="du-mosaic-tile du-tile-1">
            <span class="du-tile-pill">Active Scholars</span>
            <div class="du-tile-val">${studentCount > 0 ? studentCount.toLocaleString() : 'Open'}</div>
            <div class="du-tile-sub">নিয়মিত শিক্ষার্থী</div>
          </div>
          <div class="du-mosaic-tile du-tile-2">
            <span class="du-tile-pill">Session ${esc(currentSession)}</span>
            <div class="du-tile-val">${branchCount}</div>
            <div class="du-tile-sub">${branchCount > 1 ? 'Academic Campuses' : 'Main Campus'}</div>
          </div>
          <div class="du-mosaic-tile du-tile-3">
            <span class="du-tile-pill">Faculty &amp; Staff</span>
            <div class="du-tile-val">${staffList.length > 0 ? staffList.length : 'Expert'}</div>
            <div class="du-tile-sub">অভিজ্ঞ শিক্ষকমণ্ডলী</div>
          </div>
          <div class="du-mosaic-tile du-tile-4">
            <span class="du-tile-pill">EIIN / Code</span>
            <div class="du-tile-val" style="font-size:22px">${esc(t.eiin || 'Verified')}</div>
            <div class="du-tile-sub">Board Registered</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Online Admission, Public Results & Certificate Verify -->
  <section class="du-section du-section-alt" id="admission">
    <div class="container">
      <div class="du-forms-grid">
        <div class="du-form-box">
          <h3 style="font-size:21px;font-weight:800;margin-bottom:4px">অনলাইন ভর্তি আবেদন</h3>
          <p style="font-size:13.5px;color:var(--muted);margin-bottom:18px">সঠিক তথ্য দিয়ে ফর্ম পূরণ করুন। অফিস থেকে যাচাই করে ভর্তি অনুমোদন করা হবে।</p>
          <form onsubmit="submitAdmission(event)">
            <div class="du-field"><label>শিক্ষার্থীর পূর্ণ নাম</label><input name="applicantName" required placeholder="যেমন: নুসরাত জাহান"></div>
            <div class="du-field">
              <label>ভর্তিচ্ছু শ্রেণি</label>
              <select name="targetClass" required>
                <option value="">শ্রেণি নির্বাচন করুন</option>
                <option value="Play">Play</option><option value="Nursery">Nursery</option><option value="KG">KG</option>
                <option value="Class 1">Class 1</option><option value="Class 2">Class 2</option><option value="Class 3">Class 3</option>
                <option value="Class 4">Class 4</option><option value="Class 5">Class 5</option>
                <option value="SIX">Class 6 (SIX)</option><option value="SEVEN">Class 7 (SEVEN)</option>
                <option value="EIGHT">Class 8 (EIGHT)</option><option value="NINE">Class 9 (NINE)</option><option value="TEN">Class 10 (TEN)</option>
                <option value="Class 11">HSC 1st Year</option><option value="Class 12">HSC 2nd Year</option>
              </select>
            </div>
            <div class="du-field"><label>অভিভাবকের মোবাইল নম্বর</label><input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX"></div>
            <div class="du-field"><label>পূর্ববর্তী প্রতিষ্ঠান (ঐচ্ছিক)</label><input name="previousSchool" placeholder="পূর্ববর্তী স্কুল/কলেজের নাম"></div>
            <button type="submit" class="du-btn du-btn-plum" style="width:100%">আবেদন জমা দিন →</button>
          </form>
          <div id="admMsg" class="du-alert"></div>
        </div>

        <div class="du-form-box" id="results">
          <h3 style="font-size:21px;font-weight:800;margin-bottom:4px">পরীক্ষার ফলাফল অনুসন্ধান</h3>
          <p style="font-size:13.5px;color:var(--muted);margin-bottom:18px">শ্রেণি ও রোল নম্বর দিয়ে একাডেমিক ট্রান্সক্রিপ্ট দেখুন ও প্রিন্ট করুন।</p>
          ${Number(t.result_published) === 0 ? `
            <div class="du-alert du-alert-err" style="display:block">পরীক্ষার ফলাফল বর্তমানে সংরক্ষিত রয়েছে। প্রকাশিত হলে এখানে দেখা যাবে।</div>
          ` : `
            <form onsubmit="lookupResult(event)">
              <div class="du-field"><label>শ্রেণি (Class)</label><input id="resClass" required placeholder="যেমন: SIX, NINE বা Class 9"></div>
              <div class="du-field"><label>রোল নম্বর (Roll No)</label><input id="resRoll" type="number" required placeholder="যেমন: 1"></div>
              <button type="submit" class="du-btn du-btn-outline" style="width:100%">ফলাফল দেখুন →</button>
            </form>
            <div id="resOutput"></div>
          `}

          <div id="verify-cert" style="margin-top:26px;padding-top:20px;border-top:1px solid var(--line)">
            <strong style="display:block;font-size:15px;margin-bottom:6px">সার্টিফিকেট যাচাই (Certificate Verify)</strong>
            <form style="display:flex;gap:8px;flex-wrap:wrap" onsubmit="event.preventDefault();const c=this.code.value.trim();if(c)window.open('/verify/'+encodeURIComponent(c),'_blank');">
              <input name="code" required placeholder="CERT-2026-123456" style="flex:1;min-width:180px;padding:9px 12px;border:1.5px solid #D1C9D5;font:inherit">
              <button type="submit" class="du-btn du-btn-plum" style="padding:9px 16px">Verify →</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Bangladesh Govt National Emergency Helplines -->
  <section class="du-section" id="emergency-helpline">
    <div class="container">
      <div class="bd-gov-panel">
        <div class="bd-gov-top">
          <div>
            <h2 class="du-sec-title" style="font-size:22px;margin-bottom:4px">জাতীয় জরুরি সেবা ও সরকারি হেল্পলাইন</h2>
            <p style="font-size:13.5px;color:var(--muted)">বাংলাদেশ সরকারের জরুরি হেল্পলাইন নম্বর — মোবাইল থেকে ট্যাপ করলেই সরাসরি কল হবে।</p>
          </div>
          <div class="bd-gov-pill"><span class="bd-red-dot"></span>গণপ্রজাতন্ত্রী বাংলাদেশ সরকার • ২৪/৭ সেবা</div>
        </div>
        <div class="bd-hl-grid">
          ${BD_EMERGENCY_HELPLINES.map(h => `
            <a class="bd-hl-card" href="tel:${esc(h.code)}" style="--hl:${h.color}">
              <div>
                <div style="font-size:10.5px;font-weight:700;color:${h.color}">${esc(h.tag)}</div>
                <div style="font-size:13.5px;font-weight:700;color:var(--ink)">${esc(h.titleBn)}</div>
                <div style="font-size:11px;color:var(--muted)">${esc(h.titleEn)}</div>
              </div>
              <span class="bd-hl-num">${esc(h.code)}</span>
            </a>
          `).join('')}
        </div>
      </div>
    </div>
  </section>

  <!-- Durham-Inspired Clean White 5-Column Footer (Matches Screenshot 1) -->
  <footer class="du-footer">
    <div class="container">
      <div class="du-footer-cta-bar">
        <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap">
          <a href="#admission" class="du-btn du-btn-plum">Contact ${esc(t.name)} →</a>
          <a href="#principal" style="font-weight:700;font-size:14px">About us →</a>
        </div>
        <div class="du-social-row">
          <a class="du-social-dot" href="tel:${esc(t.phone || '999')}" title="Phone">Tel</a>
          <a class="du-social-dot" href="#notices" title="Notices">NB</a>
          <a class="du-social-dot" href="#results" title="Results">Res</a>
          <a class="du-social-dot" href="/app.html?school=${encodeURIComponent(t.subdomain)}" title="Portal">ERP</a>
        </div>
      </div>

      <div class="du-footer-cols">
        <div class="du-footer-col">
          <h4>The Institution</h4>
          <ul>
            <li><a href="#principal">About us</a></li>
            <li><a href="#discover">Academic Wing</a></li>
            <li><a href="#notices">Official Notices</a></li>
            <li><a href="#admission">Online Admission</a></li>
          </ul>
        </div>
        <div class="du-footer-col">
          <h4>Policies &amp; Registry</h4>
          <ul>
            <li><a href="#verify-cert">Certificate Verification</a></li>
            <li><a href="#results">Examination Results</a></li>
            <li><a href="#quick-search">Academic Search</a></li>
            <li><a href="#emergency-helpline">Safeguarding &amp; 999</a></li>
          </ul>
        </div>
        <div class="du-footer-col">
          <h4>Campus Portals</h4>
          <ul>
            <li><a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Student Portal</a></li>
            <li><a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Guardian Access</a></li>
            <li><a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Teacher Workspace</a></li>
            <li><a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Admin Console</a></li>
          </ul>
        </div>
        <div class="du-footer-col">
          <h4>Govt. Education</h4>
          <ul>
            <li><a href="https://bangladesh.gov.bd" target="_blank" rel="noopener">Bangladesh Portal</a></li>
            <li><a href="https://moedu.gov.bd" target="_blank" rel="noopener">Ministry of Education</a></li>
            <li><a href="https://dshe.gov.bd" target="_blank" rel="noopener">DSHE Directorate</a></li>
            <li><a href="https://www.educationboardresults.gov.bd" target="_blank" rel="noopener">Education Board Results</a></li>
          </ul>
        </div>
        <div class="du-footer-col">
          <h4>Useful Links</h4>
          <ul>
            <li><a href="https://nctb.gov.bd" target="_blank" rel="noopener">NCTB Textbooks</a></li>
            <li><a href="tel:999">National Emergency (999)</a></li>
            <li><a href="tel:333">Govt Info Service (333)</a></li>
            <li><a href="tel:1098">Child Helpline (1098)</a></li>
          </ul>
        </div>
      </div>

      <div class="du-footer-brand">
        <div>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
            <div class="du-logo-box" style="width:42px;height:42px">
              <img src="${esc(logoSrc)}" alt="${esc(t.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
              ${crestFallbackSvg(initial)}
            </div>
            <strong style="font-family:var(--font-serif);font-size:18px;color:var(--ink)">${esc(t.name)}</strong>
          </div>
          <div style="font-size:12.5px;color:var(--muted);line-height:1.6">
            ${t.address ? `<div>${esc(t.address)}</div>` : ''}
            ${t.eiin ? `<div>EIIN: ${esc(t.eiin)}</div>` : ''}
            ${t.phone ? `<div>Phone: ${esc(t.phone)}</div>` : ''}
          </div>
          <div class="du-legal-links">
            <a href="#notices">Circulars</a>
            <a href="#verify-cert">Verification</a>
            <a href="#emergency-helpline">Emergency Directory</a>
            <span>© ${new Date().getFullYear()} ${esc(t.name)}</span>
          </div>
        </div>
      </div>
    </div>
  </footer>

  <script>
    const SUB = ${JSON.stringify(t.subdomain)};
    const SCHOOL_NAME = ${JSON.stringify(t.name)};

    function escJs(s) {
      return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    }

    function handleQuickSearch(e) {
      e.preventDefault();
      const q = document.getElementById('quickSearchInput').value.trim();
      const fb = document.getElementById('quickSearchFeedback');
      if (!q) { fb.textContent = ''; return; }
      if (/^CERT-/i.test(q)) {
        window.open('/verify/' + encodeURIComponent(q), '_blank');
        return;
      }
      if (/^\\d+$/.test(q)) {
        const resEl = document.getElementById('resRoll');
        if (resEl) {
          resEl.value = q;
          document.getElementById('results').scrollIntoView({ behavior: 'smooth' });
          fb.textContent = 'রোল নম্বর ' + q + ' ফলাফল বক্সে যুক্ত হয়েছে — শ্রেণি নির্বাচন করে দেখুন।';
          return;
        }
      }
      const rows = Array.from(document.querySelectorAll('#noticeList [data-notice]'));
      let matches = 0;
      rows.forEach(r => {
        const ok = r.getAttribute('data-notice').includes(q.toLowerCase());
        r.style.display = ok ? 'flex' : 'none';
        if (ok) matches++;
      });
      fb.textContent = matches
        ? matches + 'টি নোটিশ পাওয়া গেছে। নিচে দেখুন।'
        : 'কোনো নোটিশ মেলেনি। সার্টিফিকেট কোড (CERT-...) বা রোল লিখেও খুঁজতে পারেন।';
      document.getElementById('notices').scrollIntoView({ behavior: 'smooth' });
    }

    async function submitAdmission(e) {
      e.preventDefault();
      const box = document.getElementById('admMsg');
      const form = e.target;
      const body = Object.fromEntries(new FormData(form));
      box.style.display = 'none';
      try {
        const res = await fetch('/api/public/' + encodeURIComponent(SUB) + '/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'আবেদন জমা দেওয়া যায়নি।');
        box.className = 'du-alert du-alert-ok';
        box.innerHTML = '✓ আবেদন সফলভাবে গৃহীত হয়েছে। <b>আবেদনকারী:</b> ' + escJs(body.applicantName) + ' (' + escJs(body.targetClass) + ')';
        box.style.display = 'block';
        form.reset();
      } catch (err) {
        box.className = 'du-alert du-alert-err';
        box.textContent = err.message;
        box.style.display = 'block';
      }
    }

    async function lookupResult(e) {
      e.preventDefault();
      const out = document.getElementById('resOutput');
      const cls = document.getElementById('resClass').value.trim();
      const roll = document.getElementById('resRoll').value.trim();
      out.innerHTML = '<div style="margin-top:12px;color:#5C5561">অনুসন্ধান করা হচ্ছে...</div>';
      try {
        const res = await fetch('/api/public/' + encodeURIComponent(SUB) + '/result?class=' + encodeURIComponent(cls) + '&roll=' + encodeURIComponent(roll));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ফলাফল পাওয়া যায়নি।');
        const rows = data.results || [];
        if (!rows.length) {
          out.innerHTML = '<div class="du-alert du-alert-err" style="display:block">প্রদত্ত শ্রেণি ও রোল নম্বরের কোনো ফলাফল পাওয়া যায়নি।</div>';
          return;
        }
        const stdName = rows[0].student_name || 'Student';
        const hasFail = rows.some(r => String(r.grade).toUpperCase() === 'F' || Number(r.gpa) === 0);
        const avgGpa = hasFail ? '0.00' : (rows.reduce((a, b) => a + Number(b.gpa || 0), 0) / rows.length).toFixed(2);
        const total = rows.reduce((a, b) => a + Number(b.obtained_marks || 0), 0);

        out.innerHTML = \`
          <div id="transcriptPrintZone" class="du-transcript">
            <div style="text-align:center;border-bottom:1px solid #E4DFE6;padding-bottom:10px">
              <strong style="font-family:var(--font-serif);font-size:18px;color:var(--plum)">\${escJs(SCHOOL_NAME)}</strong>
              <div style="font-size:12px;color:var(--muted);text-transform:uppercase">Academic Transcript</div>
              <div style="margin-top:6px;font-size:13.5px"><b>Name:</b> \${escJs(stdName)} &nbsp;|&nbsp; <b>Class:</b> \${escJs(cls)} &nbsp;|&nbsp; <b>Roll:</b> \${escJs(roll)}</div>
            </div>
            <table>
              <thead><tr><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th></tr></thead>
              <tbody>
                \${rows.map(r => \`<tr><td>\${escJs(r.subject)}</td><td><b>\${escJs(r.obtained_marks)}</b></td><td>\${escJs(r.grade)}</td><td>\${Number(r.gpa || 0).toFixed(2)}</td></tr>\`).join('')}
              </tbody>
            </table>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid #E4DFE6;font-size:13.5px">
              <span><b>Total:</b> \${total} &nbsp;|&nbsp; <b>GPA:</b> \${avgGpa} (\${hasFail ? 'Fail' : 'Pass'})</span>
              <button type="button" class="du-btn du-btn-outline" style="padding:5px 12px;font-size:12px" onclick="window.print()">Print</button>
            </div>
          </div>\`;
      } catch (err) {
        out.innerHTML = '<div class="du-alert du-alert-err" style="display:block">' + escJs(err.message) + '</div>';
      }
    }
  </script>
</body>
</html>`;

  return c.html(html);
}

function renderDirectoryPage(tenants: any[]) {
  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>EduCore — Institutional Academic Network</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Newsreader:wght@600;700&family=Noto+Serif+Bengali:wght@600;700&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root{--plum:#68246D;--plum-deep:#3D1241;--ink:#1E1921;--muted:#5C5561;--line:#E4DFE6}
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;background:#FFFFFF;color:var(--ink);line-height:1.6}
    .wrap{max-width:1180px;margin:0 auto;padding:0 24px}
    header{background:#FFFFFF;border-bottom:1px solid var(--line);padding:16px 0}
    .head-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
    .brand{font-family:'Newsreader',serif;font-size:24px;font-weight:700;color:var(--ink)}
    .hero{background:linear-gradient(125deg,#190C1D 0%,#2D1233 50%,#471A4E 100%);color:#FFF;padding:58px 0}
    h1{font-size:clamp(28px,3.8vw,44px);font-weight:800;margin-bottom:14px}
    .btn{display:inline-block;padding:10px 18px;font-weight:700;font-size:13.5px;text-decoration:none;border-radius:0 0 16px 0;border:1.5px solid transparent}
    .btn-plum{background:var(--plum);color:#FFF;border-color:var(--plum)}
    .btn-out{background:#FFF;color:var(--ink);border-color:var(--plum)}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:22px;margin:38px 0}
    .card{background:#FFF;border:1px solid var(--line);border-top:4px solid var(--plum);padding:22px;display:flex;flex-direction:column;justify-content:space-between}
    .card-top{display:flex;gap:14px;align-items:center;margin-bottom:14px}
    .crest{width:50px;height:50px;border:1px solid var(--line);padding:4px;background:#FFF;flex-shrink:0;display:flex;align-items:center;justify-content:center}
    .crest img{width:100%;height:100%;object-fit:contain}
    .bd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:16px}
    .bd-item{background:#F8F7FA;border:1px solid var(--line);border-left:4px solid #065F46;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:var(--ink)}
    .bd-num{background:#065F46;color:#FFF;padding:4px 10px;font-weight:800;border-radius:0 0 10px 0;font-size:16px}
  </style>
</head>
<body>
  <header>
    <div class="wrap head-row">
      <div><div class="brand">EduCore Academic Network</div><small style="color:var(--muted)">Institutional Web Portals &amp; Digital Administration</small></div>
      <div><a class="btn btn-plum" href="/app.html">Portal Login →</a></div>
    </div>
  </header>
  <section class="hero">
    <div class="wrap">
      <h1>প্রাতিষ্ঠানিক শিক্ষা পোর্টাল ও ডিরেক্টরি</h1>
      <p style="color:#E9E2EC;max-width:650px">নিবন্ধিত স্কুল ও কলেজের অফিসিয়াল ওয়েবসাইট, অনলাইন ভর্তি আবেদন, পরীক্ষার ফলাফল এবং সার্টিফিকেট যাচাইকরণ।</p>
      <form onsubmit="event.preventDefault();const c=this.code.value.trim();if(c)location.href='/verify/'+encodeURIComponent(c);" style="display:flex;max-width:520px;margin-top:24px">
        <input name="code" required placeholder="Certificate Code (e.g. CERT-2026-...)" style="flex:1;padding:12px 14px;border:none;font:inherit">
        <button class="btn btn-plum" style="cursor:pointer">Verify →</button>
      </form>
    </div>
  </section>
  <main class="wrap" style="padding-bottom:52px">
    <div class="grid">
      ${tenants.map(t => `
        <div class="card">
          <div>
            <div class="card-top">
              <div class="crest"><img src="/api/branding/logo/${esc(t.subdomain)}" alt="" onerror="this.style.display='none';this.parentElement.innerHTML='<b style=color:#68246D>${esc((t.name||'E').charAt(0))}</b>'"></div>
              <div>
                <h3 style="color:var(--ink);font-size:18px;font-weight:700">${esc(t.name)}</h3>
                <small style="color:var(--muted)">${t.eiin ? 'EIIN: ' + esc(t.eiin) : esc(t.subdomain)}</small>
              </div>
            </div>
            <p style="font-size:13.5px;color:var(--muted);margin-bottom:16px">${esc(t.motto || t.address || 'Official Academic Portal')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-plum" href="/s/${esc(t.subdomain)}">Visit Website →</a>
            <a class="btn btn-out" href="/app.html?school=${esc(t.subdomain)}">Login</a>
          </div>
        </div>
      `).join('') || '<div class="card"><p>এখনো কোনো প্রতিষ্ঠান যুক্ত করা হয়নি। <a href="/app.html" style="color:var(--plum);font-weight:700">সুপার অ্যাডমিন লগইন করুন →</a></p></div>'}
    </div>

    <div style="background:#FFFFFF;border:1px solid var(--line);border-top:4px solid #065F46;padding:24px">
      <h2 style="font-size:21px;font-weight:800;color:var(--ink)">বাংলাদেশ জাতীয় জরুরি সেবা ও হেল্পলাইন</h2>
      <div class="bd-grid">
        ${BD_EMERGENCY_HELPLINES.map(h => `<a class="bd-hl-card bd-item" href="tel:${esc(h.code)}"><div><b style="font-size:13.5px;display:block">${esc(h.titleBn)}</b><small style="color:var(--muted)">${esc(h.tag)}</small></div><span class="bd-num">${esc(h.code)}</span></a>`).join('')}
      </div>
    </div>
  </main>
</body>
</html>`;
}

function renderNotFoundPage(sub: string) {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Institution Not Found</title></head><body style="font-family:system-ui,sans-serif;background:#F8F7FA;color:#1E1921;padding:48px 20px;text-align:center"><div style="max-width:520px;margin:auto;background:#FFF;border:1px solid #E4DFE6;border-top:4px solid #68246D;padding:34px"><h2>প্রতিষ্ঠানটি খুঁজে পাওয়া যায়নি</h2><p style="color:#5C5561;margin:12px 0 22px">"${esc(sub)}" কোডের কোনো সক্রিয় প্রতিষ্ঠান পাওয়া যায়নি।</p><a href="/" style="background:#68246D;color:#FFF;padding:10px 18px;text-decoration:none;font-weight:700;border-radius:0 0 14px 0;display:inline-block">মূল পোর্টালে ফিরে যান →</a></div></body></html>`;
}

function renderSuspendedPage(name: string) {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title></head><body style="font-family:system-ui,sans-serif;background:#F8F7FA;color:#1E1921;padding:48px 20px;text-align:center"><div style="max-width:520px;margin:auto;background:#FFF;border:1px solid #E4DFE6;border-top:4px solid #9F1239;padding:34px"><h2>${esc(name)}</h2><p style="color:#5C5561;margin-top:12px">প্রতিষ্ঠানের ওয়েবসাইটটি সাময়িকভাবে রক্ষণাবেক্ষণের আওতায় রয়েছে। অনুগ্রহ করে প্রশাসনিক দপ্তরে যোগাযোগ করুন।</p></div></body></html>`;
}

publicSiteApp.get('/', async (c) => {
  const host = (c.req.header('host') || '').split(':')[0].toLowerCase();
  const subPart = host.split('.')[0];
  if (subPart && !['www', 'localhost', '127'].includes(subPart)) {
    const matched = await c.env.DB.prepare('SELECT subdomain FROM tenants WHERE subdomain = ? LIMIT 1').bind(subPart).first<any>().catch(() => null);
    if (matched?.subdomain) {
      return renderSchoolPage(c, matched.subdomain);
    }
  }
  const { results } = await c.env.DB.prepare("SELECT name, subdomain, eiin, motto, address FROM tenants WHERE subscription_status = 'active' ORDER BY created_at DESC LIMIT 50").all<any>().catch(() => ({ results: [] }));
  return c.html(renderDirectoryPage(results || []));
});

publicSiteApp.get('/s/:sub', async (c) => renderSchoolPage(c, c.req.param('sub')));
publicSiteApp.get('/s/:sub/', async (c) => renderSchoolPage(c, c.req.param('sub')));
