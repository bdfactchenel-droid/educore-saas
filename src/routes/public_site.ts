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

const safeHex = (c: unknown, fb = '#002147') => {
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
  { code: '999', titleBn: 'জাতীয় জরুরি সেবা', titleEn: 'Police, Fire & Ambulance (24/7)', tag: 'সর্বোচ্চ জরুরি', color: '#991B1B' },
  { code: '333', titleBn: 'সরকারি তথ্য ও সেবা', titleEn: 'National Info & Citizen Services', tag: 'তথ্য বাতায়ন', color: '#002147' },
  { code: '109', titleBn: 'নারী ও শিশু নির্যাতন প্রতিরোধ', titleEn: 'Violence Prevention Helpline', tag: 'সুরক্ষা সেবা', color: '#7C2D12' },
  { code: '1098', titleBn: 'শিশু সহায়তা হেল্পলাইন', titleEn: 'National Child Helpline', tag: 'শিশু সুরক্ষা', color: '#0F766E' },
  { code: '102', titleBn: 'ফায়ার সার্ভিস ও সিভিল ডিফেন্স', titleEn: 'Fire & Rescue (Alt: 16163)', tag: 'অগ্নি নির্বাপণ', color: '#B91C1C' },
  { code: '16263', titleBn: 'স্বাস্থ্য বাতায়ন', titleEn: '24/7 Govt. Medical Advice', tag: 'স্বাস্থ্য সেবা', color: '#047857' },
  { code: '106', titleBn: 'দুদক হটলাইন', titleEn: 'Anti-Corruption Commission', tag: 'অভিযোগ কেন্দ্র', color: '#1E3A8A' },
  { code: '1090', titleBn: 'দুর্যোগের আগাম বার্তা', titleEn: 'Disaster & Weather Early Warning', tag: 'দুর্যোগ সতর্কতা', color: '#92400E' }
];

function oxfordCrestSvg(initial: string) {
  return `<svg class="ox-crest-fallback" viewBox="0 0 64 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M6 8C6 6.89543 6.89543 6 8 6H56C57.1046 6 58 6.89543 58 8V34C58 50.5 45.5 61.5 32 66C18.5 61.5 6 50.5 6 34V8Z" fill="#002147" stroke="#9A7B2C" stroke-width="2.5"/>
    <path d="M12 12H52V33.5C52 46.8 42.2 55.6 32 59.6C21.8 55.6 12 46.8 12 33.5V12Z" stroke="#E2D4B7" stroke-width="1" stroke-opacity="0.55"/>
    <text x="32" y="40" text-anchor="middle" fill="#F5E6C4" font-family="Georgia,serif" font-size="22" font-weight="700">${esc(initial)}</text>
  </svg>`;
}

async function renderSchoolPage(c: any, sub: string) {
  const db = c.env.DB;
  const t = await db.prepare('SELECT * FROM tenants WHERE subdomain = ?').bind(sub).first<any>();

  if (!t) {
    return c.html(renderNotFoundPage(sub), 404);
  }

  if (t.subscription_status && t.subscription_status !== 'active') {
    return c.html(renderSuspendedPage(t.name), 402);
  }

  const [noticesRes, blocksRes, staffRes, stdCountRow, sessionRow, branchRow, brandRow, sigRow] = await Promise.all([
    db.prepare('SELECT id, title, published_date FROM notices WHERE tenant_id = ? ORDER BY rowid DESC LIMIT 12').bind(t.id).all<any>().catch(() => ({ results: [] })),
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

  // Brand accent respects school customization while keeping Oxford Blue authoritative
  const customColor = safeHex(t.brand_color, '#002147');
  const accentColor = ['#0B1F3A', '#0F2942', '#002147'].includes(customColor.toUpperCase()) ? '#9A7B2C' : customColor;

  // Prefer direct uploaded logo_data if present, else /api/branding/logo/:sub with graceful fallback to SVG crest
  const hasInlineLogo = brandRow?.logo_data && String(brandRow.logo_data).startsWith('data:image/');
  const logoSrc = hasInlineLogo ? brandRow.logo_data : `/api/branding/logo/${encodeURIComponent(t.subdomain)}`;
  const initial = (t.name || 'E').trim().charAt(0).toUpperCase();

  const principalName = t.principal_name || 'অধ্যক্ষ / প্রধান শিক্ষক';
  const principalMsg = t.principal_msg ||
    'জ্ঞান, শৃঙ্খলা এবং নৈতিক উৎকর্ষের সমন্বয়ে আমরা প্রতিটি শিক্ষার্থীকে আগামী দিনের যোগ্য, মানবিক ও সৃজনশীল নাগরিক হিসেবে গড়ে তুলতে প্রতিশ্রুতিবদ্ধ।';
  const motto = t.motto || 'Dominus Illuminatio Mea — Knowledge, Integrity & Academic Excellence';

  const tickerText = notices.length
    ? notices.slice(0, 5).map((n: any) => `[${n.published_date || ''}] ${n.title}`).join('   •   ')
    : `${t.name} — ২০২৬ শিক্ষাবর্ষের অনলাইন ভর্তি ও একাডেমিক পোর্টাল চালু রয়েছে।`;

  const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(t.name)} — Official Academic Portal</title>
  <meta name="description" content="${esc(t.name)} | ${esc(motto)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400;1,600&family=Source+Sans+3:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --ox-blue: #002147;
      --ox-blue-deep: #001630;
      --ox-blue-mid: #0C325E;
      --ox-gold: #9A7B2C;
      --ox-gold-soft: #E8DEC3;
      --ox-parchment: #F6F4EE;
      --ox-cream: #FBF9F5;
      --ox-white: #FFFFFF;
      --ox-ink: #171D26;
      --ox-muted: #525B69;
      --ox-border: #DDD7C9;
      --inst-accent: ${accentColor};
      --font-serif: 'Playfair Display', 'Noto Serif Bengali', Georgia, serif;
      --font-sans: 'Source Sans 3', 'Hind Siliguri', system-ui, -apple-system, sans-serif;
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: var(--font-sans);
      background: var(--ox-parchment);
      color: var(--ox-ink);
      font-size: 15.5px;
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }
    .container { max-width: 1240px; margin: 0 auto; padding: 0 24px; }

    /* Top Institutional Utility Bar */
    .ox-utility {
      background: var(--ox-blue-deep);
      color: #CBD5E1;
      font-size: 12.5px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .ox-utility-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 38px;
      gap: 12px;
      flex-wrap: wrap;
      padding: 6px 0;
    }
    .ox-util-meta { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .ox-util-meta span { display: inline-flex; align-items: center; gap: 6px; }
    .ox-util-meta strong { color: #F5E6C4; font-weight: 600; }
    .ox-util-links { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .ox-util-links a { color: #E2E8F0; transition: color .15s; font-weight: 500; }
    .ox-util-links a:hover { color: #F5E6C4; }
    .ox-sos-pill {
      background: #881337;
      color: #FFF !important;
      padding: 2px 9px;
      border-radius: 2px;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    /* Main Oxford Masthead */
    .ox-header {
      background: var(--ox-blue);
      color: #FFFFFF;
      border-bottom: 3px solid var(--ox-gold);
      position: sticky;
      top: 0;
      z-index: 60;
      box-shadow: 0 4px 18px rgba(0, 22, 48, 0.16);
    }
    .ox-header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      min-height: 82px;
      padding: 12px 0;
    }
    .ox-brand {
      display: flex;
      align-items: center;
      gap: 16px;
      min-width: 0;
    }
    .ox-crest-box {
      width: 60px;
      height: 60px;
      flex-shrink: 0;
      background: #FFFFFF;
      border: 2px solid var(--ox-gold);
      border-radius: 3px;
      padding: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    }
    .ox-crest-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .ox-crest-fallback {
      width: 100%;
      height: 100%;
      display: none;
    }
    .ox-title-wrap { min-width: 0; }
    .ox-school-name {
      font-family: var(--font-serif);
      font-size: clamp(19px, 2.2vw, 26px);
      font-weight: 700;
      color: #FFFFFF;
      line-height: 1.2;
      letter-spacing: -0.01em;
    }
    .ox-school-motto {
      font-family: var(--font-serif);
      font-style: italic;
      font-size: 12.5px;
      color: #E2D4B7;
      margin-top: 3px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 480px;
    }
    .ox-nav {
      display: flex;
      align-items: center;
      gap: 22px;
    }
    .ox-nav a {
      font-size: 14px;
      font-weight: 600;
      color: #E2E8F0;
      letter-spacing: 0.01em;
      padding: 6px 0;
      border-bottom: 2px solid transparent;
      transition: color .15s, border-color .15s;
      white-space: nowrap;
    }
    .ox-nav a:hover { color: #FFFFFF; border-bottom-color: var(--ox-gold); }
    .ox-login-btn {
      background: #FFFFFF;
      color: var(--ox-blue) !important;
      padding: 8px 16px !important;
      border-radius: 2px;
      border-bottom: none !important;
      font-weight: 700 !important;
      font-size: 13px !important;
      letter-spacing: 0.02em;
      transition: background .15s, transform .15s;
    }
    .ox-login-btn:hover { background: #F5E6C4; }
    .ox-menu-toggle {
      display: none;
      background: transparent;
      border: 1px solid rgba(255,255,255,0.35);
      color: #FFF;
      padding: 6px 12px;
      border-radius: 2px;
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    /* Notice Ticker Bar */
    .ox-ticker-bar {
      background: #EFECE3;
      border-bottom: 1px solid var(--ox-border);
      display: flex;
      align-items: stretch;
      font-size: 13.5px;
    }
    .ox-ticker-inner {
      display: flex;
      align-items: center;
      width: 100%;
      overflow: hidden;
    }
    .ox-ticker-label {
      background: var(--inst-accent);
      color: #FFFFFF;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 9px 16px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .ox-ticker-track {
      flex: 1;
      overflow: hidden;
      white-space: nowrap;
      padding: 7px 16px;
      color: var(--ox-blue);
      font-weight: 600;
    }
    .ox-ticker-move {
      display: inline-block;
      padding-left: 100%;
      animation: oxScroll 36s linear infinite;
    }
    .ox-ticker-bar:hover .ox-ticker-move { animation-play-state: paused; }
    @keyframes oxScroll { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }

    /* Oxford Collegiate Hero */
    .ox-hero {
      background: linear-gradient(180deg, var(--ox-blue) 0%, #062954 100%);
      color: #FFFFFF;
      padding: 54px 0 48px;
      border-bottom: 1px solid var(--ox-border);
      position: relative;
    }
    .ox-hero-grid {
      display: grid;
      grid-template-columns: 1.25fr 0.95fr;
      gap: 38px;
      align-items: start;
    }
    .ox-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.11em;
      color: #E8D5A7;
      margin-bottom: 14px;
    }
    .ox-eyebrow::before {
      content: "";
      width: 28px;
      height: 2px;
      background: var(--ox-gold);
    }
    .ox-hero h1 {
      font-family: var(--font-serif);
      font-size: clamp(28px, 3.8vw, 44px);
      font-weight: 700;
      line-height: 1.18;
      color: #FFFFFF;
      margin-bottom: 16px;
    }
    .ox-hero-lead {
      font-size: 16.5px;
      color: #D9E2EC;
      max-width: 600px;
      margin-bottom: 26px;
      line-height: 1.7;
    }
    .ox-cta-row {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 34px;
    }
    .btn-ox {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 22px;
      border-radius: 2px;
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all .15s ease;
    }
    .btn-ox-gold { background: var(--ox-gold); color: #FFFFFF; border-color: var(--ox-gold); }
    .btn-ox-gold:hover { background: #856822; }
    .btn-ox-ghost { background: transparent; color: #FFFFFF; border-color: rgba(255,255,255,0.45); }
    .btn-ox-ghost:hover { background: rgba(255,255,255,0.1); border-color: #FFFFFF; }
    .btn-ox-navy { background: var(--ox-blue); color: #FFFFFF; border-color: var(--ox-blue); }
    .btn-ox-navy:hover { background: var(--ox-blue-mid); }
    .btn-ox-outline { background: #FFFFFF; color: var(--ox-blue); border-color: var(--ox-border); }
    .btn-ox-outline:hover { border-color: var(--ox-blue); background: var(--ox-cream); }

    .ox-stats-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-top: 1px solid rgba(255,255,255,0.16);
      padding-top: 20px;
      gap: 16px;
    }
    .ox-stat-val {
      font-family: var(--font-serif);
      font-size: 24px;
      font-weight: 700;
      color: #F5E6C4;
      line-height: 1.1;
    }
    .ox-stat-lbl {
      font-size: 12px;
      color: #BCCCDC;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-top: 4px;
    }

    /* Hero Right: Official Notice Board Panel */
    .ox-notice-panel {
      background: #FFFFFF;
      color: var(--ox-ink);
      border-top: 4px solid var(--ox-gold);
      border-radius: 2px;
      box-shadow: 0 18px 40px rgba(0, 15, 35, 0.28);
      overflow: hidden;
    }
    .ox-panel-head {
      padding: 16px 20px;
      border-bottom: 1px solid var(--ox-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--ox-cream);
    }
    .ox-panel-head h2 {
      font-family: var(--font-serif);
      font-size: 18px;
      font-weight: 700;
      color: var(--ox-blue);
    }
    .ox-panel-tag {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--ox-gold);
    }
    .ox-notice-list { list-style: none; max-height: 310px; overflow-y: auto; }
    .ox-notice-item {
      display: flex;
      gap: 14px;
      padding: 13px 20px;
      border-bottom: 1px solid #EFECE4;
      align-items: flex-start;
      transition: background .12s;
    }
    .ox-notice-item:hover { background: var(--ox-cream); }
    .ox-date-badge {
      width: 48px;
      flex-shrink: 0;
      text-align: center;
      border: 1px solid var(--ox-border);
      background: var(--ox-parchment);
      padding: 4px 2px;
      border-radius: 2px;
    }
    .ox-date-badge b { display: block; font-size: 16px; line-height: 1.1; color: var(--ox-blue); font-family: var(--font-serif); }
    .ox-date-badge span { display: block; font-size: 10px; font-weight: 700; color: var(--ox-muted); letter-spacing: 0.05em; }
    .ox-notice-title { font-size: 14px; font-weight: 600; color: var(--ox-ink); line-height: 1.45; }
    .ox-panel-foot {
      padding: 12px 20px;
      background: var(--ox-cream);
      border-top: 1px solid var(--ox-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12.5px;
      color: var(--ox-muted);
    }

    /* Editorial Sections */
    .ox-section { padding: 56px 0; }
    .ox-section-white { background: #FFFFFF; border-top: 1px solid var(--ox-border); border-bottom: 1px solid var(--ox-border); }
    .ox-sec-head { margin-bottom: 30px; max-width: 720px; }
    .ox-sec-kicker {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--ox-gold);
      margin-bottom: 6px;
    }
    .ox-sec-title {
      font-family: var(--font-serif);
      font-size: clamp(23px, 2.8vw, 31px);
      font-weight: 700;
      color: var(--ox-blue);
      line-height: 1.25;
    }
    .ox-rule { width: 52px; height: 3px; background: var(--ox-gold); margin-top: 12px; }

    /* Principal's Editorial Desk */
    .ox-principal-grid {
      display: grid;
      grid-template-columns: 320px 1fr;
      gap: 36px;
      align-items: stretch;
    }
    .ox-principal-card {
      background: var(--ox-cream);
      border: 1px solid var(--ox-border);
      border-top: 4px solid var(--ox-blue);
      padding: 26px 22px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
    }
    .ox-seal-ring {
      width: 96px;
      height: 96px;
      margin: 0 auto 14px;
      border-radius: 50%;
      border: 2px solid var(--ox-gold);
      background: #FFFFFF;
      padding: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .ox-seal-ring img { width: 100%; height: 100%; object-fit: contain; }
    .ox-principal-name {
      font-family: var(--font-serif);
      font-size: 19px;
      font-weight: 700;
      color: var(--ox-blue);
    }
    .ox-principal-role {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ox-gold);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 4px;
    }
    .ox-contact-mini {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--ox-border);
      font-size: 13px;
      color: var(--ox-muted);
      text-align: left;
    }
    .ox-quote-box {
      background: #FFFFFF;
      border: 1px solid var(--ox-border);
      padding: 32px 34px;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .ox-quote-mark {
      font-family: var(--font-serif);
      font-size: 62px;
      line-height: 0.8;
      color: var(--ox-gold-soft);
      margin-bottom: 10px;
      user-select: none;
    }
    .ox-quote-text {
      font-family: var(--font-serif);
      font-size: 18.5px;
      line-height: 1.75;
      color: #243040;
      white-space: pre-line;
    }
    .ox-sig-row {
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px solid #EFECE4;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    .ox-sig-img { max-height: 46px; max-width: 180px; object-fit: contain; display: block; margin-bottom: 4px; }

    /* Academic Cards & Custom Blocks */
    .ox-cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 22px;
    }
    .ox-card {
      background: #FFFFFF;
      border: 1px solid var(--ox-border);
      border-top: 3px solid var(--ox-blue);
      padding: 24px;
      transition: transform .15s, box-shadow .15s;
    }
    .ox-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0, 33, 71, 0.08); }
    .ox-card h3 {
      font-family: var(--font-serif);
      font-size: 19px;
      color: var(--ox-blue);
      margin-bottom: 10px;
    }
    .ox-card p { font-size: 14.5px; color: var(--ox-muted); white-space: pre-line; }

    /* Faculty Grid */
    .ox-faculty-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 16px;
    }
    .ox-faculty-card {
      background: var(--ox-cream);
      border: 1px solid var(--ox-border);
      padding: 18px;
      display: flex;
      align-items: center;
      gap: 13px;
    }
    .ox-avatar {
      width: 44px;
      height: 44px;
      border-radius: 2px;
      background: var(--ox-blue);
      color: #F5E6C4;
      font-family: var(--font-serif);
      font-weight: 700;
      font-size: 17px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    /* Interactive Academic Portals (Admission, Result, Certificate) */
    .ox-services-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: start;
    }
    .ox-form-panel {
      background: #FFFFFF;
      border: 1px solid var(--ox-border);
      border-top: 4px solid var(--ox-blue);
      padding: 28px;
    }
    .ox-form-panel h3 {
      font-family: var(--font-serif);
      font-size: 21px;
      color: var(--ox-blue);
      margin-bottom: 4px;
    }
    .ox-form-sub { font-size: 13.5px; color: var(--ox-muted); margin-bottom: 20px; }
    .ox-field { margin-bottom: 14px; }
    .ox-field label {
      display: block;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ox-blue);
      margin-bottom: 5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .ox-field input, .ox-field select {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #C9C3B5;
      border-radius: 2px;
      font: inherit;
      font-size: 14.5px;
      background: #FCFBF8;
      color: var(--ox-ink);
    }
    .ox-field input:focus, .ox-field select:focus {
      outline: none;
      border-color: var(--ox-blue);
      background: #FFFFFF;
      box-shadow: 0 0 0 3px rgba(0, 33, 71, 0.09);
    }
    .ox-alert {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 2px;
      font-size: 13.5px;
      font-weight: 600;
      display: none;
    }
    .ox-alert-ok { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
    .ox-alert-err { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; }

    /* Transcript Result Card */
    .ox-transcript {
      margin-top: 18px;
      border: 2px solid var(--ox-blue);
      background: #FCFBF8;
      padding: 18px;
    }
    .ox-transcript-head {
      text-align: center;
      border-bottom: 1px solid var(--ox-border);
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .ox-transcript table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .ox-transcript th {
      background: var(--ox-blue);
      color: #FFFFFF;
      padding: 7px 10px;
      text-align: left;
      font-size: 12px;
      text-transform: uppercase;
    }
    .ox-transcript td { padding: 7px 10px; border-bottom: 1px solid #E5E0D4; }

    /* Certificate Bar */
    .ox-verify-strip {
      margin-top: 26px;
      background: var(--ox-cream);
      border: 1px solid var(--ox-border);
      border-left: 4px solid var(--ox-gold);
      padding: 20px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      flex-wrap: wrap;
    }
    .ox-verify-form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .ox-verify-form input {
      padding: 9px 12px;
      border: 1px solid #C9C3B5;
      border-radius: 2px;
      min-width: 240px;
      font: inherit;
      background: #FFF;
    }

    /* Bangladesh Govt National Emergency Helplines Section */
    .bd-gov-box {
      background: #FFFFFF;
      border: 1px solid var(--ox-border);
      border-top: 4px solid #006A4E;
      padding: 28px;
    }
    .bd-gov-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--ox-border);
      padding-bottom: 16px;
      margin-bottom: 22px;
    }
    .bd-gov-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #ECFDF5;
      color: #006A4E;
      border: 1px solid #A7F3D0;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 700;
      border-radius: 2px;
    }
    .bd-dot-red { width: 9px; height: 9px; border-radius: 50%; background: #F42A41; display: inline-block; }
    .bd-hotline-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
      gap: 14px;
    }
    .bd-hotline-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 16px;
      background: var(--ox-cream);
      border: 1px solid var(--ox-border);
      border-left: 4px solid var(--hl-color, #002147);
      transition: transform .14s, background .14s;
    }
    .bd-hotline-card:hover { background: #FFFFFF; transform: translateY(-1px); box-shadow: 0 6px 16px rgba(0,0,0,0.06); }
    .bd-hl-tag { font-size: 10.5px; font-weight: 700; color: var(--hl-color, #002147); text-transform: uppercase; letter-spacing: 0.04em; }
    .bd-hl-title { font-size: 14px; font-weight: 700; color: var(--ox-ink); line-height: 1.3; margin-top: 2px; }
    .bd-hl-sub { font-size: 11.5px; color: var(--ox-muted); margin-top: 2px; }
    .bd-hl-num {
      font-family: var(--font-serif);
      font-size: 21px;
      font-weight: 700;
      color: #FFFFFF;
      background: var(--hl-color, #002147);
      padding: 6px 12px;
      border-radius: 2px;
      flex-shrink: 0;
      letter-spacing: 0.03em;
      font-variant-numeric: tabular-nums;
    }

    /* Footer */
    .ox-footer {
      background: var(--ox-blue-deep);
      color: #CBD5E1;
      border-top: 4px solid var(--ox-gold);
      padding: 48px 0 24px;
      font-size: 13.5px;
    }
    .ox-footer-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr 1fr 1fr;
      gap: 28px;
      padding-bottom: 30px;
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    .ox-footer h4 {
      font-family: var(--font-serif);
      color: #F5E6C4;
      font-size: 15.5px;
      margin-bottom: 12px;
    }
    .ox-footer ul { list-style: none; }
    .ox-footer li { margin-bottom: 7px; }
    .ox-footer a:hover { color: #FFFFFF; text-decoration: underline; }
    .ox-footer-bottom {
      padding-top: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 12.5px;
      color: #94A3B8;
    }

    @media (max-width: 960px) {
      .ox-hero-grid, .ox-principal-grid, .ox-services-grid, .ox-footer-grid { grid-template-columns: 1fr; }
      .ox-stats-bar { grid-template-columns: repeat(2, 1fr); }
      .ox-nav {
        display: none;
        position: absolute;
        top: 100%;
        left: 0;
        right: 0;
        background: var(--ox-blue-deep);
        flex-direction: column;
        align-items: flex-start;
        padding: 16px 24px 20px;
        gap: 12px;
        border-bottom: 2px solid var(--ox-gold);
      }
      .ox-nav.open { display: flex; }
      .ox-menu-toggle { display: inline-block; }
    }
    @media print {
      body * { visibility: hidden; }
      #transcriptPrintZone, #transcriptPrintZone * { visibility: visible; }
      #transcriptPrintZone { position: absolute; left: 0; top: 0; width: 100%; border: 2px solid #002147; background: #FFF; }
    }
  </style>
</head>
<body>

  <!-- Top Institutional Utility Strip -->
  <div class="ox-utility">
    <div class="container ox-utility-inner">
      <div class="ox-util-meta">
        ${t.eiin ? `<span>EIIN: <strong>${esc(t.eiin)}</strong></span>` : ''}
        <span>Session: <strong>${esc(currentSession)}</strong></span>
        ${t.phone ? `<span>Office: <strong><a href="tel:${esc(t.phone)}">${esc(t.phone)}</a></strong></span>` : ''}
      </div>
      <div class="ox-util-links">
        <a href="#verify-cert">Certificate Verify</a>
        <a href="/app.html?school=${encodeURIComponent(t.subdomain)}">Student &amp; Teacher Portal</a>
        <a href="#emergency-helpline" class="ox-sos-pill">জাতীয় জরুরি সেবা ৯৯৯</a>
      </div>
    </div>
  </div>

  <!-- Oxford Masthead & Navigation -->
  <header class="ox-header">
    <div class="container ox-header-inner">
      <a href="/s/${encodeURIComponent(t.subdomain)}" class="ox-brand">
        <div class="ox-crest-box">
          <img src="${esc(logoSrc)}" alt="${esc(t.name)} Logo" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
          ${oxfordCrestSvg(initial)}
        </div>
        <div class="ox-title-wrap">
          <div class="ox-school-name">${esc(t.name)}</div>
          <div class="ox-school-motto">${esc(motto)}</div>
        </div>
      </a>

      <button class="ox-menu-toggle" onclick="document.getElementById('oxNav').classList.toggle('open')">☰ Menu</button>

      <nav class="ox-nav" id="oxNav">
        <a href="#principal">Administration</a>
        <a href="#academics">Academics</a>
        <a href="#admission">Admission</a>
        <a href="#results">Results</a>
        <a href="#emergency-helpline">জরুরি সেবা</a>
        <a class="ox-login-btn" href="/app.html?school=${encodeURIComponent(t.subdomain)}">Portal Login</a>
      </nav>
    </div>
  </header>

  <!-- Official Notice Ticker -->
  <div class="ox-ticker-bar">
    <div class="container ox-ticker-inner">
      <span class="ox-ticker-label">অফিসিয়াল বিজ্ঞপ্তি</span>
      <div class="ox-ticker-track">
        <div class="ox-ticker-move">${esc(tickerText)}</div>
      </div>
    </div>
  </div>

  <!-- Oxford-Inspired Collegiate Hero & Notice Board -->
  <section class="ox-hero">
    <div class="container ox-hero-grid">
      <div>
        <div class="ox-eyebrow">Official Institutional Portal • ${esc(currentSession)}</div>
        <h1>${esc(t.name)}</h1>
        <p class="ox-hero-lead">
          ${esc(motto)}${t.address ? ` — ${esc(t.address)}` : ''}। ঐতিহ্য, শৃঙ্খলা ও আধুনিক শিক্ষাব্যবস্থার সমন্বয়ে পরিচালিত একটি আদর্শ বিদ্যাপীঠ।
        </p>
        <div class="ox-cta-row">
          <a href="#admission" class="btn-ox btn-ox-gold">অনলাইন ভর্তি আবেদন</a>
          <a href="#results" class="btn-ox btn-ox-ghost">পরীক্ষার ফলাফল দেখুন</a>
          <a href="/app.html?school=${encodeURIComponent(t.subdomain)}" class="btn-ox btn-ox-ghost">Student / Teacher Login →</a>
        </div>

        <div class="ox-stats-bar">
          <div>
            <div class="ox-stat-val">${studentCount > 0 ? studentCount.toLocaleString() : 'Active'}</div>
            <div class="ox-stat-lbl">Active Students</div>
          </div>
          <div>
            <div class="ox-stat-val">${staffList.length > 0 ? staffList.length : 'Qualified'}</div>
            <div class="ox-stat-lbl">Faculty &amp; Staff</div>
          </div>
          <div>
            <div class="ox-stat-val">${esc(t.eiin || 'Verified')}</div>
            <div class="ox-stat-lbl">EIIN / Code</div>
          </div>
          <div>
            <div class="ox-stat-val">${branchCount}</div>
            <div class="ox-stat-lbl">${branchCount > 1 ? 'Campuses' : 'Main Campus'}</div>
          </div>
        </div>
      </div>

      <!-- Notice Board Box -->
      <aside class="ox-notice-panel" id="notices">
        <div class="ox-panel-head">
          <h2>নোটিশ বোর্ড / Notice Board</h2>
          <span class="ox-panel-tag">Official Circulars</span>
        </div>
        <ul class="ox-notice-list">
          ${notices.length ? notices.map((n: any) => {
            const dt = formatDateShort(n.published_date);
            return `<li class="ox-notice-item">
              <div class="ox-date-badge"><b>${esc(dt.day)}</b><span>${esc(dt.mon)}</span></div>
              <div class="ox-notice-title">${esc(n.title)}</div>
            </li>`;
          }).join('') : `<li class="ox-notice-item"><div class="ox-notice-title" style="color:var(--ox-muted)">বর্তমানে কোনো নতুন বিজ্ঞপ্তি প্রকাশিত হয়নি।</div></li>`}
        </ul>
        <div class="ox-panel-foot">
          <span>মোট বিজ্ঞপ্তি: ${notices.length}টি</span>
          <a href="#admission" style="color:var(--ox-blue);font-weight:700">ভর্তি তথ্য →</a>
        </div>
      </aside>
    </div>
  </section>

  <!-- Principal's Office Editorial Section -->
  <section class="ox-section ox-section-white" id="principal">
    <div class="container">
      <div class="ox-sec-head">
        <div class="ox-sec-kicker">Office of the Head of Institution</div>
        <h2 class="ox-sec-title">অধ্যক্ষ / প্রধান শিক্ষকের বাণী</h2>
        <div class="ox-rule"></div>
      </div>

      <div class="ox-principal-grid">
        <div class="ox-principal-card">
          <div>
            <div class="ox-seal-ring">
              <img src="${esc(logoSrc)}" alt="${esc(t.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
              ${oxfordCrestSvg(initial)}
            </div>
            <div class="ox-principal-name">${esc(principalName)}</div>
            <div class="ox-principal-role">Principal / Head of Institution</div>
          </div>
          <div class="ox-contact-mini">
            ${t.address ? `<div style="margin-bottom:6px"><strong>ঠিকানা:</strong> ${esc(t.address)}</div>` : ''}
            ${t.phone ? `<div style="margin-bottom:6px"><strong>দপ্তর:</strong> ${esc(t.phone)}</div>` : ''}
            ${t.eiin ? `<div><strong>EIIN:</strong> ${esc(t.eiin)}</div>` : ''}
          </div>
        </div>

        <div class="ox-quote-box">
          <div>
            <div class="ox-quote-mark">“</div>
            <p class="ox-quote-text">${esc(principalMsg)}</p>
          </div>
          <div class="ox-sig-row">
            <div>
              ${sigRow?.sig_data ? `<img class="ox-sig-img" src="${esc(sigRow.sig_data)}" alt="Principal Signature">` : ''}
              <strong style="color:var(--ox-blue);font-family:var(--font-serif);display:block">${esc(sigRow?.signer_name || principalName)}</strong>
              <span style="font-size:12.5px;color:var(--ox-muted)">${esc(t.name)}</span>
            </div>
            <a href="/app.html?school=${encodeURIComponent(t.subdomain)}" class="btn-ox btn-ox-outline" style="padding:8px 15px;font-size:13px">Administration Login</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Academic Highlights & Custom Institution Blocks -->
  <section class="ox-section" id="academics">
    <div class="container">
      <div class="ox-sec-head">
        <div class="ox-sec-kicker">Academic Divisions &amp; Campus Information</div>
        <h2 class="ox-sec-title">একাডেমিক কার্যক্রম ও তথ্যাবলি</h2>
        <div class="ox-rule"></div>
      </div>

      <div class="ox-cards-grid">
        ${webBlocks.length ? webBlocks.map((b: any) => `
          <article class="ox-card">
            <h3>${esc(b.title)}</h3>
            <p>${esc(b.content)}</p>
          </article>
        `).join('') : `
          <article class="ox-card">
            <h3>শিক্ষা ও পাঠদান পদ্ধতি</h3>
            <p>জাতীয় শিক্ষাক্রম ও বোর্ডের নীতিমালা অনুসরণ করে নিয়মিত ক্লাস, প্র্যাকটিক্যাল ল্যাব এবং সৃজনশীল মূল্যায়নের মাধ্যমে শিক্ষার্থীদের মেধা বিকাশে গুরুত্ব দেওয়া হয়।</p>
          </article>
          <article class="ox-card">
            <h3>ডিজিটাল উপস্থিতি ও ডায়েরি</h3>
            <p>অভিভাবক ও শিক্ষার্থীরা পোর্টাল লগইনের মাধ্যমে প্রতিদিনের ক্লাস রুটিন, হোমওয়ার্ক ডায়েরি এবং উপস্থিতির বিবরণ সরাসরি পর্যবেক্ষণ করতে পারেন।</p>
          </article>
          <article class="ox-card">
            <h3>পরীক্ষা ও বোর্ড মানের ফলাফল</h3>
            <p>সৃজনশীল (CQ), বহুনির্বাচনি (MCQ) ও ব্যবহারিক অংশের স্বচ্ছ মূল্যায়ন এবং অনলাইনে তাৎক্ষণিক একাডেমিক ট্রান্সক্রিপ্ট প্রকাশের ব্যবস্থা রয়েছে।</p>
          </article>
        `}
      </div>

      ${staffList.length ? `
        <div style="margin-top:46px">
          <div class="ox-sec-kicker">Faculty &amp; Academic Staff</div>
          <h3 style="font-family:var(--font-serif);font-size:22px;color:var(--ox-blue);margin-bottom:16px">শিক্ষকমণ্ডলী ও কর্মকর্তা</h3>
          <div class="ox-faculty-grid">
            ${staffList.map((st: any) => `
              <div class="ox-faculty-card">
                <div class="ox-avatar">${esc((st.name || 'T').trim().charAt(0).toUpperCase())}</div>
                <div>
                  <div style="font-weight:700;color:var(--ox-blue);font-size:14.5px">${esc(st.name)}</div>
                  <div style="font-size:12.5px;color:var(--ox-muted)">${esc(st.designation || 'Faculty Member')}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  </section>

  <!-- Online Admission & Public Result Desk -->
  <section class="ox-section ox-section-white" id="admission">
    <div class="container">
      <div class="ox-sec-head">
        <div class="ox-sec-kicker">Admissions &amp; Examination Registry</div>
        <h2 class="ox-sec-title">অনলাইন ভর্তি আবেদন ও ফলাফল অনুসন্ধান</h2>
        <div class="ox-rule"></div>
      </div>

      <div class="ox-services-grid">
        <!-- Admission Form -->
        <div class="ox-form-panel">
          <h3>অনলাইন ভর্তি আবেদন ফর্ম</h3>
          <p class="ox-form-sub">সঠিক তথ্য প্রদান করে আবেদন জমা দিন। ভর্তি অনুমোদনের পর অফিস থেকে যোগাযোগ করা হবে।</p>
          <form id="oxAdmissionForm" onsubmit="submitAdmission(event)">
            <div class="ox-field">
              <label>শিক্ষার্থীর পূর্ণ নাম (Applicant Name)</label>
              <input name="applicantName" required placeholder="যেমন: তানভীর আহমেদ">
            </div>
            <div class="ox-field">
              <label>ভর্তিচ্ছু শ্রেণি (Target Class)</label>
              <select name="targetClass" required>
                <option value="">শ্রেণি নির্বাচন করুন</option>
                <option value="Play">Play</option>
                <option value="Nursery">Nursery</option>
                <option value="KG">KG</option>
                <option value="Class 1">Class 1</option>
                <option value="Class 2">Class 2</option>
                <option value="Class 3">Class 3</option>
                <option value="Class 4">Class 4</option>
                <option value="Class 5">Class 5</option>
                <option value="SIX">Class 6 (SIX)</option>
                <option value="SEVEN">Class 7 (SEVEN)</option>
                <option value="EIGHT">Class 8 (EIGHT)</option>
                <option value="NINE">Class 9 (NINE)</option>
                <option value="TEN">Class 10 (TEN)</option>
                <option value="Class 11">HSC 1st Year (XI)</option>
                <option value="Class 12">HSC 2nd Year (XII)</option>
              </select>
            </div>
            <div class="ox-field">
              <label>অভিভাবকের মোবাইল নম্বর (Guardian Phone)</label>
              <input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX">
            </div>
            <div class="ox-field">
              <label>পূর্ববর্তী প্রতিষ্ঠানের নাম (ঐচ্ছিক)</label>
              <input name="previousSchool" placeholder="পূর্ববর্তী স্কুল/কলেজের নাম">
            </div>
            <button type="submit" class="btn-ox btn-ox-navy" style="width:100%">আবেদন জমা দিন</button>
          </form>
          <div id="admMsg" class="ox-alert"></div>
        </div>

        <!-- Result Lookup -->
        <div class="ox-form-panel" id="results">
          <h3>পরীক্ষার ফলাফল (Examination Results)</h3>
          <p class="ox-form-sub">রোল নম্বর ও শ্রেণি দিয়ে অফিশিয়াল একাডেমিক মার্কশিট দেখুন ও প্রিন্ট করুন।</p>
          ${Number(t.result_published) === 0 ? `
            <div class="ox-alert ox-alert-err" style="display:block">
              পরীক্ষার ফলাফল বর্তমানে পরীক্ষা নিয়ন্ত্রক দপ্তর কর্তৃক সংরক্ষিত রয়েছে। প্রকাশিত হলে এখানে দেখা যাবে।
            </div>
          ` : `
            <form onsubmit="lookupResult(event)">
              <div class="ox-field">
                <label>শ্রেণি (Class)</label>
                <input id="resClass" required placeholder="যেমন: SIX, NINE বা Class 9">
              </div>
              <div class="ox-field">
                <label>রোল নম্বর (Roll No)</label>
                <input id="resRoll" type="number" required placeholder="যেমন: 1">
              </div>
              <button type="submit" class="btn-ox btn-ox-gold" style="width:100%">ফলাফল অনুসন্ধান করুন</button>
            </form>
            <div id="resOutput"></div>
          `}
        </div>
      </div>

      <!-- Certificate Verification Bar -->
      <div class="ox-verify-strip" id="verify-cert">
        <div>
          <strong style="font-family:var(--font-serif);font-size:18px;color:var(--ox-blue);display:block">সার্টিফিকেট ও প্রশংসাপত্র যাচাইকরণ (Certificate Verification)</strong>
          <span style="font-size:13.5px;color:var(--ox-muted)">প্রতিষ্ঠান কর্তৃক ইস্যুকৃত সার্টিফিকেটের সত্যতা যাচাই করতে কোডটি লিখুন।</span>
        </div>
        <form class="ox-verify-form" onsubmit="event.preventDefault();const c=this.code.value.trim();if(c)window.open('/verify/'+encodeURIComponent(c),'_blank');">
          <input name="code" required placeholder="যেমন: CERT-2026-123456">
          <button type="submit" class="btn-ox btn-ox-navy">যাচাই করুন</button>
        </form>
      </div>
    </div>
  </section>

  <!-- Bangladesh Government-Style National Emergency Helplines -->
  <section class="ox-section" id="emergency-helpline">
    <div class="container">
      <div class="bd-gov-box">
        <div class="bd-gov-head">
          <div>
            <div class="ox-sec-kicker" style="color:#006A4E">National Public Safety &amp; Citizen Services</div>
            <h2 class="ox-sec-title" style="font-size:24px">জাতীয় জরুরি সেবা ও সরকারি হেল্পলাইন নম্বরসমূহ</h2>
            <p style="font-size:13.5px;color:var(--ox-muted);margin-top:4px">বাংলাদেশ সরকারের স্বীকৃত জরুরি সেবা — মোবাইল থেকে যেকোনো নম্বরে চাপলেই সরাসরি কল হবে।</p>
          </div>
          <div class="bd-gov-badge">
            <span class="bd-dot-red"></span>
            গণপ্রজাতন্ত্রী বাংলাদেশ সরকার • ২৪/৭ জরুরি সেবা
          </div>
        </div>

        <div class="bd-hotline-grid">
          ${BD_EMERGENCY_HELPLINES.map(h => `
            <a class="bd-hotline-card" href="tel:${esc(h.code)}" style="--hl-color:${h.color}">
              <div>
                <div class="bd-hl-tag">${esc(h.tag)}</div>
                <div class="bd-hl-title">${esc(h.titleBn)}</div>
                <div class="bd-hl-sub">${esc(h.titleEn)}</div>
              </div>
              <div class="bd-hl-num">${esc(h.code)}</div>
            </a>
          `).join('')}
        </div>
      </div>
    </div>
  </section>

  <!-- Oxford-Inspired Institutional Footer -->
  <footer class="ox-footer">
    <div class="container">
      <div class="ox-footer-grid">
        <div>
          <h4>${esc(t.name)}</h4>
          <p style="color:#CBD5E1;margin-bottom:10px">${esc(motto)}</p>
          ${t.address ? `<p>ঠিকানা: ${esc(t.address)}</p>` : ''}
          ${t.phone ? `<p>ফোন: ${esc(t.phone)}</p>` : ''}
          ${t.eiin ? `<p>EIIN: ${esc(t.eiin)}</p>` : ''}
        </div>
        <div>
          <h4>প্রাতিষ্ঠানিক পোর্টাল</h4>
          <ul>
            <li><a href="#notices">নোটিশ বোর্ড</a></li>
            <li><a href="#admission">অনলাইন ভর্তি আবেদন</a></li>
            <li><a href="#results">পরীক্ষার ফলাফল</a></li>
            <li><a href="#verify-cert">সার্টিফিকেট যাচাই</a></li>
            <li><a href="/app.html?school=${encodeURIComponent(t.subdomain)}">অ্যাডমিন ও টিচার লগইন</a></li>
          </ul>
        </div>
        <div>
          <h4>গুরুত্বপূর্ণ সরকারি লিংক</h4>
          <ul>
            <li><a href="https://bangladesh.gov.bd" target="_blank" rel="noopener">বাংলাদেশ জাতীয় তথ্য বাতায়ন</a></li>
            <li><a href="https://moedu.gov.bd" target="_blank" rel="noopener">শিক্ষা মন্ত্রণালয়</a></li>
            <li><a href="https://dshe.gov.bd" target="_blank" rel="noopener">মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর</a></li>
            <li><a href="https://www.educationboardresults.gov.bd" target="_blank" rel="noopener">শিক্ষা বোর্ড ফলাফল</a></li>
            <li><a href="https://nctb.gov.bd" target="_blank" rel="noopener">জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড</a></li>
          </ul>
        </div>
        <div>
          <h4>দাপ্তরিক সময়সূচি</h4>
          <p>রবিবার – বৃহস্পতিবার</p>
          <p style="color:#F5E6C4;font-weight:600;margin-bottom:10px">সকাল ৯:০০ – বিকাল ৪:০০</p>
          <p style="font-size:12.5px;color:#94A3B8">জরুরি প্রয়োজনে জাতীয় জরুরি সেবা ৯৯৯ অথবা প্রতিষ্ঠানের দাপ্তরিক নম্বরে যোগাযোগ করুন।</p>
        </div>
      </div>

      <div class="ox-footer-bottom">
        <span>© ${new Date().getFullYear()} ${esc(t.name)} — All Rights Reserved.</span>
        <span>Academic Portal Infrastructure</span>
      </div>
    </div>
  </footer>

  <script>
    const SUB = ${JSON.stringify(t.subdomain)};
    const SCHOOL_NAME = ${JSON.stringify(t.name)};

    function escJs(s) {
      return String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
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
        box.className = 'ox-alert ox-alert-ok';
        box.innerHTML = '✓ আপনার ভর্তি আবেদনটি সফলভাবে গ্রহণ করা হয়েছে। <b>আবেদনকারী:</b> ' + escJs(body.applicantName) + ' (' + escJs(body.targetClass) + ')';
        box.style.display = 'block';
        form.reset();
      } catch (err) {
        box.className = 'ox-alert ox-alert-err';
        box.textContent = err.message;
        box.style.display = 'block';
      }
    }

    async function lookupResult(e) {
      e.preventDefault();
      const out = document.getElementById('resOutput');
      const cls = document.getElementById('resClass').value.trim();
      const roll = document.getElementById('resRoll').value.trim();
      out.innerHTML = '<div style="margin-top:12px;color:#525B69">অনুসন্ধান করা হচ্ছে...</div>';
      try {
        const res = await fetch('/api/public/' + encodeURIComponent(SUB) + '/result?class=' + encodeURIComponent(cls) + '&roll=' + encodeURIComponent(roll));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'ফলাফল পাওয়া যায়নি।');
        const rows = data.results || [];
        if (!rows.length) {
          out.innerHTML = '<div class="ox-alert ox-alert-err" style="display:block">প্রদত্ত শ্রেণি ও রোল নম্বরের কোনো ফলাফল পাওয়া যায়নি।</div>';
          return;
        }
        const stdName = rows[0].student_name || 'Student';
        const hasFail = rows.some(r => String(r.grade).toUpperCase() === 'F' || Number(r.gpa) === 0);
        const avgGpa = hasFail ? '0.00' : (rows.reduce((a, b) => a + Number(b.gpa || 0), 0) / rows.length).toFixed(2);
        const total = rows.reduce((a, b) => a + Number(b.obtained_marks || 0), 0);

        out.innerHTML = \`
          <div id="transcriptPrintZone" class="ox-transcript">
            <div class="ox-transcript-head">
              <strong style="font-family:var(--font-serif);font-size:17px;color:var(--ox-blue)">\${escJs(SCHOOL_NAME)}</strong>
              <div style="font-size:12px;color:var(--ox-muted);text-transform:uppercase;letter-spacing:0.05em">Academic Transcript / Mark Sheet</div>
              <div style="margin-top:6px;font-size:13.5px"><b>Name:</b> \${escJs(stdName)} &nbsp;|&nbsp; <b>Class:</b> \${escJs(cls)} &nbsp;|&nbsp; <b>Roll:</b> \${escJs(roll)}</div>
            </div>
            <table>
              <thead><tr><th>Subject</th><th>Marks</th><th>Grade</th><th>GPA</th></tr></thead>
              <tbody>
                \${rows.map(r => \`<tr><td>\${escJs(r.subject)}</td><td><b>\${escJs(r.obtained_marks)}</b></td><td>\${escJs(r.grade)}</td><td>\${Number(r.gpa || 0).toFixed(2)}</td></tr>\`).join('')}
              </tbody>
            </table>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid #DDD7C9;font-size:13.5px">
              <span><b>Total Marks:</b> \${total} &nbsp;|&nbsp; <b>GPA:</b> \${avgGpa} (\${hasFail ? 'Fail' : 'Pass'})</span>
              <button type="button" class="btn-ox btn-ox-outline" style="padding:5px 12px;font-size:12px" onclick="window.print()">Print Transcript</button>
            </div>
          </div>\`;
      } catch (err) {
        out.innerHTML = '<div class="ox-alert ox-alert-err" style="display:block">' + escJs(err.message) + '</div>';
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
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,400&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    :root{--ox-blue:#002147;--ox-gold:#9A7B2C;--ox-parchment:#F6F4EE;--ox-border:#DDD7C9}
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Source Sans 3','Hind Siliguri',sans-serif;background:var(--ox-parchment);color:#171D26;line-height:1.6}
    .wrap{max-width:1180px;margin:0 auto;padding:0 24px}
    header{background:var(--ox-blue);color:#FFF;border-bottom:3px solid var(--ox-gold);padding:18px 0}
    .head-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
    .brand{font-family:'Playfair Display',serif;font-size:24px;font-weight:700}
    .hero{background:linear-gradient(180deg,#002147 0%,#092D58 100%);color:#FFF;padding:56px 0}
    h1{font-family:'Playfair Display','Noto Serif Bengali',serif;font-size:clamp(28px,3.6vw,42px);margin-bottom:12px}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px;margin:36px 0}
    .card{background:#FFF;border:1px solid var(--ox-border);border-top:4px solid var(--ox-blue);padding:22px;display:flex;flex-direction:column;justify-content:space-between}
    .card-top{display:flex;gap:14px;align-items:center;margin-bottom:14px}
    .crest{width:52px;height:52px;border:1px solid var(--ox-gold);padding:4px;background:#FFF;flex-shrink:0;display:flex;align-items:center;justify-content:center}
    .crest img{width:100%;height:100%;object-fit:contain}
    .btn{display:inline-block;padding:8px 14px;font-weight:700;font-size:13px;text-decoration:none;border-radius:2px;border:1px solid transparent}
    .btn-primary{background:var(--ox-blue);color:#FFF}
    .btn-gold{background:var(--ox-gold);color:#FFF}
    .btn-out{background:#FFF;color:var(--ox-blue);border-color:var(--ox-border)}
    .bd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:16px}
    .bd-item{background:#FFF;border:1px solid var(--ox-border);border-left:4px solid #006A4E;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:#171D26}
    .bd-num{background:#006A4E;color:#FFF;padding:4px 10px;font-weight:700;font-family:'Playfair Display',serif;font-size:17px}
  </style>
</head>
<body>
  <header>
    <div class="wrap head-row">
      <div><div class="brand">EduCore Collegiate Network</div><small style="color:#E2D4B7">Academic Administration &amp; Institutional Web Portals</small></div>
      <div style="display:flex;gap:10px"><a class="btn btn-gold" href="/app.html">Institution &amp; Admin Login</a></div>
    </div>
  </header>
  <section class="hero">
    <div class="wrap">
      <h1>প্রাতিষ্ঠানিক শিক্ষা পোর্টাল ও ডিরেক্টরি</h1>
      <p style="color:#CBD5E1;max-width:680px">নিবন্ধিত স্কুল ও কলেজের অফিসিয়াল ওয়েবসাইট, অনলাইন ভর্তি, ফলাফল এবং সার্টিফিকেট যাচাইকরণ।</p>
      <form onsubmit="event.preventDefault();const c=this.code.value.trim();if(c)location.href='/verify/'+encodeURIComponent(c);" style="display:flex;gap:8px;margin-top:22px;flex-wrap:wrap">
        <input name="code" required placeholder="Certificate Code (e.g. CERT-2026-...)" style="padding:10px 14px;min-width:260px;border:none;border-radius:2px">
        <button class="btn btn-gold" style="border:none;cursor:pointer">Verify Certificate</button>
      </form>
    </div>
  </section>
  <main class="wrap" style="padding-bottom:48px">
    <div class="grid">
      ${tenants.map(t => `
        <div class="card">
          <div>
            <div class="card-top">
              <div class="crest"><img src="/api/branding/logo/${esc(t.subdomain)}" alt="" onerror="this.style.display='none';this.parentElement.innerHTML='<b style=color:#002147>${esc((t.name||'E').charAt(0))}</b>'"></div>
              <div>
                <h3 style="font-family:'Playfair Display','Noto Serif Bengali',serif;color:#002147;font-size:18px">${esc(t.name)}</h3>
                <small style="color:#525B69">${t.eiin ? 'EIIN: ' + esc(t.eiin) : esc(t.subdomain)}</small>
              </div>
            </div>
            <p style="font-size:13.5px;color:#525B69;margin-bottom:16px">${esc(t.motto || t.address || 'Official Academic Portal')}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary" href="/s/${esc(t.subdomain)}">Visit Website</a>
            <a class="btn btn-out" href="/app.html?school=${esc(t.subdomain)}">Portal Login</a>
          </div>
        </div>
      `).join('') || '<div class="card"><p>এখনো কোনো প্রতিষ্ঠান যুক্ত করা হয়নি। <a href="/app.html" style="color:#002147;font-weight:700">সুপার অ্যাডমিন লগইন করুন →</a></p></div>'}
    </div>

    <div style="background:#FAF8F3;border:1px solid var(--ox-border);border-top:4px solid #006A4E;padding:24px">
      <h2 style="font-family:'Playfair Display','Noto Serif Bengali',serif;color:#002147;font-size:21px">বাংলাদেশ জাতীয় জরুরি সেবা ও হেল্পলাইন</h2>
      <div class="bd-grid">
        ${BD_EMERGENCY_HELPLINES.map(h => `<a class="bd-item" href="tel:${esc(h.code)}"><div><b style="font-size:13.5px;display:block">${esc(h.titleBn)}</b><small style="color:#525B69">${esc(h.tag)}</small></div><span class="bd-num">${esc(h.code)}</span></a>`).join('')}
      </div>
    </div>
  </main>
</body>
</html>`;
}

function renderNotFoundPage(sub: string) {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Institution Not Found</title></head><body style="font-family:Georgia,serif;background:#F6F4EE;color:#002147;padding:48px 20px;text-align:center"><div style="max-width:520px;margin:auto;background:#FFF;border:1px solid #DDD7C9;border-top:4px solid #002147;padding:34px"><h2>প্রতিষ্ঠানটি খুঁজে পাওয়া যায়নি</h2><p style="color:#525B69;margin:12px 0 22px">"${esc(sub)}" কোডের কোনো সক্রিয় প্রতিষ্ঠান পাওয়া যায়নি।</p><a href="/" style="background:#002147;color:#FFF;padding:10px 18px;text-decoration:none;font-weight:700">মূল পোর্টালে ফিরে যান</a></div></body></html>`;
}

function renderSuspendedPage(name: string) {
  return `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title></head><body style="font-family:Georgia,serif;background:#F6F4EE;color:#002147;padding:48px 20px;text-align:center"><div style="max-width:520px;margin:auto;background:#FFF;border:1px solid #DDD7C9;border-top:4px solid #991B1B;padding:34px"><h2>${esc(name)}</h2><p style="color:#525B69;margin-top:12px">প্রতিষ্ঠানের ওয়েবসাইটটি সাময়িকভাবে রক্ষণাবেক্ষণের আওতায় রয়েছে। অনুগ্রহ করে প্রশাসনিক দপ্তরে যোগাযোগ করুন।</p></div></body></html>`;
}

// Root route: supports custom subdomain mapping or shows the Collegiate Directory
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

// Dedicated Institution Website Route
publicSiteApp.get('/s/:sub', async (c) => renderSchoolPage(c, c.req.param('sub')));
publicSiteApp.get('/s/:sub/', async (c) => renderSchoolPage(c, c.req.param('sub')));
