(function () {
  const getEC = () => window.EC || {};
  const tr = (en, bn) => getEC().tr ? getEC().tr(en, bn) : en;

  function ensureStyles() {
    if (document.getElementById('ecStudiosCss')) return;
    const st = document.createElement('style');
    st.id = 'ecStudiosCss';
    st.textContent = `
      .st-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;border-bottom:1px solid #E5DFEA;padding-bottom:10px}
      .id-tpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin-bottom:14px}
      .id-tpl-btn{padding:8px 10px;border:1.5px solid #E5DFEA;background:#FFF;cursor:pointer;text-align:left;font:inherit;font-size:11.5px;font-weight:700;border-radius:4px;transition:all .14s;display:flex;justify-content:space-between;align-items:center;gap:6px}
      .id-tpl-btn.active{border-color:#68246D;background:#F6F1F7;color:#68246D;box-shadow:0 2px 8px rgba(104,36,109,.12)}
      .id-stage{display:flex;flex-wrap:wrap;gap:14px;padding:8px 0}
      .cr80-land{width:85.6mm;height:54mm;position:relative;overflow:hidden;background:#FFF;box-shadow:0 4px 14px rgba(0,0,0,.09);page-break-inside:avoid;flex-shrink:0;border-radius:3px}
      .cr80-port{width:54mm;height:85.6mm;position:relative;overflow:hidden;background:#FFF;box-shadow:0 4px 14px rgba(0,0,0,.09);page-break-inside:avoid;flex-shrink:0;border-radius:3px}
      .admit-sheet-card{width:206mm;height:142mm;background:#FFF;border:1.8px solid #240A27;padding:5.5mm 8mm;position:relative;page-break-inside:avoid;margin:0 auto 4mm;box-shadow:0 4px 16px rgba(36,10,39,.07);overflow:hidden;display:flex;flex-direction:column;justify-content:space-between}
      .admit-cut-line{width:206mm;margin:0 auto 4mm;border-top:1.5px dashed #94A3B8;text-align:center;font-size:9px;color:#64748B;line-height:0.1}
      .admit-rules{background:#FAF8FB;border:1px solid #E5DFEA;border-left:3px solid #68246D;padding:4px 8px;font-size:8.6px;line-height:1.38;color:#1E1921}
      .admit-rules ol{margin:2px 0 0 14px;padding:0}
      .seat-sticker-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4mm;width:100%;max-width:198mm;margin:0 auto;padding:4px 0}
      .seat-sticker{width:100%;min-height:43mm;background:#FFF;border:1px dashed #64748B;position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;page-break-inside:avoid;break-inside:avoid;box-shadow:0 2px 8px rgba(15,23,42,.06)}
      .seat-sticker.sz-med{min-height:64mm}
      .seat-sticker.sz-lg{min-height:126mm}
      .seat-door-sheet{width:200mm;margin:0 auto;background:#FFF;border:2px solid #1E1921;padding:8mm}
      .sig-checker{background-image:linear-gradient(45deg,#ECE8F0 25%,transparent 25%),linear-gradient(-45deg,#ECE8F0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ECE8F0 75%),linear-gradient(-45deg,transparent 75%,#ECE8F0 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;border:1px solid #E5DFEA;min-height:110px;display:flex;align-items:center;justify-content:center;padding:10px;border-radius:4px}
      .sig-pad-canvas{border:1.5px dashed #68246D;background:#FFF;border-radius:4px;touch-action:none;cursor:crosshair;width:100%;max-width:420px;height:130px;display:block}
      .adm-a4-form{width:210mm;min-height:282mm;background:#FFF;border:1.5px solid #1E1921;padding:12mm 14mm;margin:0 auto;box-shadow:0 8px 26px rgba(0,0,0,.08);color:#111}
      .adm-box-field{border:1px solid #334155;height:9.5mm;margin-top:2px;padding:1.5mm 2.5mm;font-size:12px;background:#FFF}
      .cam-box{position:relative;max-width:460px;background:#0F172A;border-radius:4px;overflow:hidden;margin-top:10px}
      .cam-guide{position:absolute;inset:12px;border:2px dashed rgba(255,255,255,.65);pointer-events:none}
      @media screen and (max-width:900px){.admit-sheet-card,.admit-cut-line,.adm-a4-form,.seat-door-sheet{width:100%;height:auto;padding:12px}}
      @media print{
        @page{size:A4 portrait;margin:6mm}
        .admit-sheet-card{box-shadow:none;margin:0 auto 2mm;border:1.5px solid #000}
        .admit-cut-line{margin:1mm auto 2mm}
        .cr80-land,.cr80-port{box-shadow:none;border:0.3mm solid #CBD5E1}
        .seat-sticker-grid{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:4mm !important;width:100% !important;max-width:100% !important;padding:0 !important}
        .seat-sticker{width:100% !important;box-shadow:none !important;border:0.4mm dashed #475569 !important}
        .seat-door-sheet,.adm-a4-form{box-shadow:none;border:none;padding:4mm}
      }
    `;
    document.head.appendChild(st);
  }

  const ID_TEMPLATES = [
    { id: 1, name: 'Collegiate Plum', orient: 'land', color: '#68246D' },
    { id: 2, name: 'Oxford Navy', orient: 'land', color: '#002147' },
    { id: 3, name: 'National Emerald', orient: 'land', color: '#065F46' },
    { id: 4, name: 'Heritage Gold', orient: 'land', color: '#78350F' },
    { id: 5, name: 'Swiss Minimal', orient: 'land', color: '#1E293B' },
    { id: 6, name: 'Scholar Plum (V)', orient: 'port', color: '#68246D' },
    { id: 7, name: 'Crimson Crest (V)', orient: 'port', color: '#881337' },
    { id: 8, name: 'Academic Teal (V)', orient: 'port', color: '#0F766E' },
    { id: 9, name: 'Slate & Brass (V)', orient: 'port', color: '#334155' },
    { id: 10, name: 'Executive Dark (V)', orient: 'port', color: '#111827' }
  ];

  const SEAT_STORE_KEY = 'ec_adm_seat_state_v1';
  const loadSavedSeat = () => {
    try { return JSON.parse(localStorage.getItem(SEAT_STORE_KEY) || 'null') || {}; } catch { return {}; }
  };
  const savedSeat = loadSavedSeat();
  const SEAT_STATE = {
    source: savedSeat.source || 'manual',
    examTitle: savedSeat.examTitle || ('Admission Test ' + new Date().getFullYear()),
    examDate: savedSeat.examDate || new Date().toISOString().slice(0, 10),
    roomName: savedSeat.roomName || 'Room-101',
    perBench: Number(savedSeat.perBench || 2),
    startSeat: Number(savedSeat.startSeat || 1),
    fromIdx: Number(savedSeat.fromIdx || 1),
    toIdx: Number(savedSeat.toIdx || 40),
    rollPrefix6: Number(savedSeat.rollPrefix6 || 6001),
    rollPrefix9: Number(savedSeat.rollPrefix9 || 9001),
    class6Label: savedSeat.class6Label || 'Class 6',
    class9Label: savedSeat.class9Label || 'Class 9',
    include6: savedSeat.include6 !== false,
    include9: savedSeat.include9 !== false,
    interleave: savedSeat.interleave !== false,
    format: savedSeat.format || 'stickers',
    cardSize: savedSeat.cardSize || 'compact',
    paste6: savedSeat.paste6 || '',
    paste9: savedSeat.paste9 || ''
  };
  const persistSeatState = () => {
    try { localStorage.setItem(SEAT_STORE_KEY, JSON.stringify(SEAT_STATE)); } catch {}
  };

  const getLogo = () => {
    const { S } = getEC();
    if (S?.data?.branding?.logoData) return S.data.branding.logoData;
    if (S?.data?.tenant?.subdomain) return '/api/branding/logo/' + encodeURIComponent(S.data.tenant.subdomain);
    return '/logo.svg';
  };

  const getSigByRole = (roleKey = 'principal') => {
    const g = getEC().S?.data?.branding?.signatures || [];
    if (roleKey === 'principal') return g.find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || g[0] || null;
    return g.find(x => x.role_key === roleKey) || null;
  };

  const getStudentPhotoUrl = (s) => {
    if (!s) return '';
    if (s.photo_url) return s.photo_url;
    if (s.has_photo) return '/api/student-suite/photo/' + encodeURIComponent(s.id);
    return '';
  };

  const getCurSess = () => (getEC().S?.data?.sessions || []).find(x => Number(x.is_current) === 1)?.session_name || String(new Date().getFullYear());
  const getSessions = (d) => Array.from(new Set((d?.sessions || []).map(x => x.session_name).filter(Boolean)));

  function studentQrUrl(t, s) {
    const { S } = getEC();
    const path = S?.isCustomHost
      ? `/student/${encodeURIComponent(s.student_uid)}`
      : `/s/${encodeURIComponent(t.subdomain)}/student/${encodeURIComponent(s.student_uid)}`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=90x90&data=${encodeURIComponent(location.origin + path)}`;
  }

  function idCardBackHtml(s, tplId) {
    const { S, esc } = getEC(), t = S.data.tenant, logo = getLogo(), sess = s.session_year || getCurSess();
    const tpl = ID_TEMPLATES.find(x => x.id === Number(tplId)) || ID_TEMPLATES[0], c = tpl.color;
    const qr = studentQrUrl(t, s);
    const isLand = tpl.orient === 'land';
    const cls = isLand ? 'cr80-land' : 'cr80-port';

    return `<div class="${cls}" style="border:1px solid ${c};font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;display:flex;flex-direction:column;justify-content:space-between;background:#FFF">
      <div style="background:${c};color:#FFF;padding:${isLand ? '1.8mm 3.5mm' : '2.2mm 3mm'};display:flex;align-items:center;justify-content:space-between">
        <span style="font-size:${isLand ? '7.5px' : '7px'};font-weight:800;letter-spacing:.05em">STUDENT INFORMATION &amp; VERIFICATION</span>
        <img src="${esc(logo)}" onerror="this.style.display='none'" style="width:5.5mm;height:5.5mm;background:#FFF;padding:1px;border-radius:1.5px;object-fit:contain">
      </div>
      <div style="padding:${isLand ? '2mm 3.5mm' : '2.5mm 3mm'};font-size:${isLand ? '7.1px' : '7px'};line-height:1.42;color:#1E293B;flex:1;display:flex;flex-direction:column;justify-content:center">
        <div><b>Father:</b> ${esc(s.father_name || '-')}</div>
        <div><b>Mother:</b> ${esc(s.mother_name || '-')}</div>
        <div><b>Address:</b> ${esc(s.present_address || t.address || 'Bangladesh')}</div>
        <div><b>Emergency Contact:</b> ${esc(s.guardian_phone || t.phone || '-')}</div>
        <div><b>Blood Group:</b> <span style="color:#9F1239;font-weight:700">${esc(s.blood_group || 'N/A')}</span> &nbsp;|&nbsp; <b>Session:</b> ${esc(sess)}</div>
        <div style="margin-top:4px;padding:3px 5px;background:#F8FAFC;border:1px dashed #CBD5E1;font-size:${isLand ? '6.3px' : '6.1px'}"><img src="${esc(logo)}" onerror="this.style.display='none'" alt="" style="position:absolute;left:50%;top:55%;transform:translate(-50%,-50%);width:26mm;height:26mm;object-fit:contain;opacity:.055;pointer-events:none;z-index:0">`;
  }
