(function () {
  const getEC = () => window.EC || {};

  function ensureStyles() {
    if (document.getElementById('ecStudiosCss')) return;
    const st = document.createElement('style');
    st.id = 'ecStudiosCss';
    st.textContent = `
      .st-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;border-bottom:1px solid #E5DFEA;padding-bottom:10px}
      .id-tpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:14px}
      .id-tpl-btn{padding:8px 10px;border:1.5px solid #E5DFEA;background:#FFF;cursor:pointer;text-align:left;font:inherit;font-size:11.5px;font-weight:700;border-radius:0 0 10px 0;transition:all .14s}
      .id-tpl-btn.active{border-color:#68246D;background:#F6F1F7;color:#68246D}
      .id-stage{display:flex;flex-wrap:wrap;gap:14px;padding:8px 0}
      .cr80-land{width:85.6mm;height:54mm;position:relative;overflow:hidden;background:#FFF;box-shadow:0 6px 18px rgba(0,0,0,.1);page-break-inside:avoid;flex-shrink:0}
      .cr80-port{width:54mm;height:85.6mm;position:relative;overflow:hidden;background:#FFF;box-shadow:0 6px 18px rgba(0,0,0,.1);page-break-inside:avoid;flex-shrink:0}
      .admit-sheet-card{width:206mm;height:142mm;background:#FFF;border:1.8px solid #240A27;padding:5.5mm 8mm;position:relative;page-break-inside:avoid;margin:0 auto 4mm;box-shadow:0 6px 20px rgba(36,10,39,.08);overflow:hidden;display:flex;flex-direction:column;justify-content:space-between}
      .admit-cut-line{width:206mm;margin:0 auto 4mm;border-top:1.5px dashed #94A3B8;text-align:center;font-size:9px;color:#64748B;line-height:0.1}
      .admit-rules{background:#FAF8FB;border:1px solid #E5DFEA;border-left:3px solid #68246D;padding:4px 8px;font-size:8.6px;line-height:1.38;color:#1E1921}
      .admit-rules ol{margin:2px 0 0 14px;padding:0}
      .sig-checker{background-image:linear-gradient(45deg,#ECE8F0 25%,transparent 25%),linear-gradient(-45deg,#ECE8F0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ECE8F0 75%),linear-gradient(-45deg,transparent 75%,#ECE8F0 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;border:1px solid #E5DFEA;min-height:110px;display:flex;align-items:center;justify-content:center;padding:10px}
      .adm-a4-form{width:210mm;min-height:282mm;background:#FFF;border:1.5px solid #1E1921;padding:12mm 14mm;margin:0 auto;box-shadow:0 8px 26px rgba(0,0,0,.08);color:#111}
      .adm-box-field{border:1px solid #334155;height:9.5mm;margin-top:2px;padding:1.5mm 2.5mm;font-size:12px;background:#FFF}
      .cam-box{position:relative;max-width:460px;background:#0F172A;border-radius:4px;overflow:hidden;margin-top:10px}
      .cam-guide{position:absolute;inset:12px;border:2px dashed rgba(255,255,255,.65);pointer-events:none}
      @media(max-width:900px){.admit-sheet-card,.admit-cut-line,.adm-a4-form{width:100%;height:auto;padding:12px}}
      @media print{
        @page{size:A4 portrait;margin:4mm}
        .admit-sheet-card{box-shadow:none;margin:0 auto 2mm;border:1.5px solid #000}
        .admit-cut-line{margin:1mm auto 2mm}
        .cr80-land,.cr80-port{box-shadow:none;border:0.3mm solid #CBD5E1}
        .adm-a4-form{box-shadow:none;border:none;padding:6mm 8mm}
      }
    `;
    document.head.appendChild(st);
  }

  const ID_TEMPLATES = [
    { id: 1, name: '1. Collegiate Plum', orient: 'land', color: '#68246D' },
    { id: 2, name: '2. Oxford Navy & Ivory', orient: 'land', color: '#002147' },
    { id: 3, name: '3. National Emerald', orient: 'land', color: '#065F46' },
    { id: 4, name: '4. Heritage Gold Seal', orient: 'land', color: '#78350F' },
    { id: 5, name: '5. Minimal Swiss White', orient: 'land', color: '#1E293B' },
    { id: 6, name: '6. Scholar Plum Vertical', orient: 'port', color: '#68246D' },
    { id: 7, name: '7. Crimson Crest Vertical', orient: 'port', color: '#881337' },
    { id: 8, name: '8. Academic Teal Vertical', orient: 'port', color: '#0F766E' },
    { id: 9, name: '9. Slate & Brass Vertical', orient: 'port', color: '#334155' },
    { id: 10, name: '10. Classic Dark VIP', orient: 'port', color: '#111827' }
  ];

  const getLogo = () => {
    const { S } = getEC();
    if (S?.data?.branding?.logoData) return S.data.branding.logoData;
    if (S?.data?.tenant?.subdomain) return '/api/branding/logo/' + encodeURIComponent(S.data.tenant.subdomain);
    return '/logo.svg';
  };
  const getSig = () => {
    const g = getEC().S?.data?.branding?.signatures || [];
    return g.find(x => ['principal', 'head', 'headmaster'].includes(x.role_key)) || g[0] || null;
  };
  const getCurSess = () => (getEC().S?.data?.sessions || []).find(x => Number(x.is_current) === 1)?.session_name || '2027';

  function idCardHtml(s, tplId) {
    const { S, esc } = getEC(), t = S.data.tenant, logo = getLogo(), sig = getSig(), sess = s.session_year || getCurSess();
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=72x72&data=${encodeURIComponent(t.subdomain + '|' + s.student_uid + '|' + s.name)}`;
    const photo = s.photo_url ? `<img src="${esc(s.photo_url)}" style="width:100%;height:100%;object-fit:cover">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#F3EEF6;color:#68246D;font-weight:800;font-size:18px">${esc((s.name||'S').charAt(0).toUpperCase())}</div>`;
    const sigImg = sig?.sig_data ? `<img src="${esc(sig.sig_data)}" style="max-height:17px;max-width:58px;object-fit:contain;display:block;margin:0 auto">` : `<div style="height:14px"></div>`;
    const tpl = ID_TEMPLATES.find(x => x.id === Number(tplId)) || ID_TEMPLATES[0], c = tpl.color;

    if (tpl.orient === 'land') {
      const isSwiss = tpl.id === 5, isGold = tpl.id === 4;
      const hdrBg = isSwiss ? '#FFFFFF' : (isGold ? 'linear-gradient(120deg,#451A03,#92400E)' : `linear-gradient(120deg,${c},#1C0A20)`);
      const hdrTxt = isSwiss ? '#0F172A' : '#FFFFFF';
      return `<div class="cr80-land" style="border:1px solid ${c};font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;display:flex;flex-direction:column;justify-content:space-between">
        <div style="background:${hdrBg};color:${hdrTxt};padding:2.2mm 3.5mm;display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:2px solid ${isGold?'#D97706':c}">
          <div style="display:flex;align-items:center;gap:6px;min-width:0">
            <img src="${esc(logo)}" onerror="this.style.display='none'" style="width:7.5mm;height:7.5mm;background:#FFF;padding:1.5px;border-radius:1.5px;object-fit:contain;flex-shrink:0">
            <div style="min-width:0"><div style="font-size:8.8px;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</div><div style="font-size:6.5px;opacity:.85">${t.eiin?'EIIN: '+esc(t.eiin)+' • ':''}Session: ${esc(sess)}</div></div>
          </div>
          <span style="font-size:6.3px;font-weight:800;background:${isSwiss?c:'rgba(255,255,255,.18)'};color:#FFF;padding:1.5px 5px;border-radius:0 0 6px 0;flex-shrink:0">STUDENT ID</span>
        </div>
        <div style="padding:2.2mm 3.5mm;display:grid;grid-template-columns:16.5mm 1fr 13.5mm;gap:2.5mm;align-items:center;flex:1">
          <div style="width:16.5mm;height:20mm;border:1.5px solid ${c};border-radius:2px;overflow:hidden">${photo}</div>
          <div style="font-size:7.6px;line-height:1.38;min-width:0">
            <div style="font-size:9.5px;font-weight:800;color:${c};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</div>
            <div><b>ID No:</b> <span style="color:${c};font-weight:800">${esc(s.student_uid)}</span></div>
            <div><b>Class:</b> ${esc(s.class_name)} (${esc(s.section||'A')}) • <b>Roll:</b> ${s.roll}</div>
            <div><b>Father:</b> ${esc(s.father_name||'-')}</div>
            <div><b>Blood:</b> <span style="color:#9F1239;font-weight:700">${esc(s.blood_group||'N/A')}</span> • <b>Mob:</b> ${esc(s.guardian_phone)}</div>
          </div>
          <div style="text-align:center"><img src="${qr}" style="width:13mm;height:13mm;border:1px solid #E5DFEA;padding:1px;display:block;margin:0 auto"><div style="font-size:5.4px;color:#64748B;margin-top:1px">VERIFY QR</div></div>
        </div>
        <div style="padding:1mm 3.5mm 1.8mm;background:#FAF8FB;border-top:1px solid #E5DFEA;display:flex;justify-content:space-between;align-items:flex-end;font-size:6.3px;color:#475569">
          <span style="max-width:48mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.address||t.phone||'Academic Session '+sess)}</span>
          <div style="text-align:center;min-width:20mm">${sigImg}<div style="border-top:1px solid #334155;padding-top:1px;font-weight:700;color:#0F172A">Principal</div></div>
        </div>
      </div>`;
    }

    const isSlate = tpl.id === 9, isDark = tpl.id === 10;
    const topBg = isSlate ? '#F8F7FA' : (isDark ? '#111827' : `linear-gradient(155deg,${c},#1E0A24)`), topTxt = isSlate ? '#1E1921' : '#FFFFFF';
    return `<div class="cr80-port" style="border:1px solid ${c};font-family:'Plus Jakarta Sans','Hind Siliguri',sans-serif;display:flex;flex-direction:column;justify-content:space-between;background:#FFF">
      <div style="background:${topBg};color:${topTxt};padding:3mm 2.5mm 4.5mm;text-align:center;border-bottom:2.5px solid ${isSlate?'#8C6D32':'#D4A13E'}">
        <img src="${esc(logo)}" onerror="this.style.display='none'" style="width:9mm;height:9mm;background:#FFF;padding:1.5px;border-radius:2px;object-fit:contain;margin:0 auto 2px;display:block">
        <div style="font-size:8.2px;font-weight:800;line-height:1.15">${esc(t.name)}</div>
        <div style="font-size:6.3px;opacity:.85;margin-top:1px">STUDENT ID • ${esc(sess)}</div>
      </div>
      <div style="text-align:center;margin-top:-3mm;padding:0 3mm">
        <div style="width:18mm;height:21mm;margin:0 auto;border:2px solid ${c};border-radius:${tpl.id===6?'0 0 10px 0':'2px'};overflow:hidden;background:#FFF">${photo}</div>
        <div style="font-size:9.5px;font-weight:800;color:${c};margin-top:3px;line-height:1.15">${esc(s.name)}</div>
        <div style="display:inline-block;background:${c};color:#FFF;font-size:7.2px;font-weight:700;padding:1px 7px;border-radius:0 0 6px 0;margin-top:2px">ID: ${esc(s.student_uid)}</div>
      </div>
      <div style="padding:1.5mm 3.5mm;font-size:7.3px;line-height:1.42;color:#1E293B">
        <div style="display:flex;justify-content:space-between;border-bottom:1px dashed #E2E8F0"><span>Class:</span><b>${esc(s.class_name)} (${esc(s.section||'A')})</b></div>
        <div style="display:flex;justify-content:space-between;border-bottom:1px dashed #E2E8F0"><span>Roll / Group:</span><b>${s.roll} / ${esc(s.group_name||'Gen')}</b></div>
        <div style="display:flex;justify-content:space-between;border-bottom:1px dashed #E2E8F0"><span>Blood:</span><b style="color:#9F1239">${esc(s.blood_group||'N/A')}</b></div>
        <div style="display:flex;justify-content:space-between"><span>Guardian:</span><b>${esc(s.guardian_phone)}</b></div>
      </div>
      <div style="padding:1.5mm 3mm 2.2mm;background:#F8F7FA;border-top:1px solid #E5DFEA;display:flex;justify-content:space-between;align-items:flex-end">
        <img src="${qr}" style="width:11mm;height:11mm;border:1px solid #CBD5E1;padding:1px;background:#FFF">
        <div style="text-align:center;min-width:19mm;font-size:6.2px">${sigImg}<div style="border-top:1px solid #334155;padding-top:1px;font-weight:700">Principal</div></div>
      </div>
    </div>`;
  }

  function admitHtml(s, title, date, center) {
    const { S, esc } = getEC(), t = S.data.tenant, logo = getLogo(), sig = getSig(), sess = s.session_year || getCurSess();
    const qr = `https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(t.subdomain + '|ADMIT|' + s.student_uid + '|' + title)}`;
    const photo = s.photo_url ? `<img src="${esc(s.photo_url)}" style="width:100%;height:100%;object-fit:cover">` : `<div style="font-size:8.5px;color:#64748B;text-align:center">CANDIDATE<br>PHOTO</div>`;
    const sigImg = sig?.sig_data ? `<img src="${esc(sig.sig_data)}" style="max-height:24px;max-width:105px;object-fit:contain;display:block;margin:0 auto">` : `<div style="height:20px"></div>`;
    const subs = (S.data.subjects || []).filter(x => x.class_name === s.class_name && (!x.group_name || x.group_name === 'All' || x.group_name === 'General' || x.group_name === s.group_name)).slice(0, 10);
    const rts = (S.data.routines || []).filter(x => x.class_name === s.class_name).slice(0, 4);
    return `<div class="admit-sheet-card">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #68246D;padding-bottom:4px">
        <div style="display:flex;align-items:center;gap:9px">
          <img src="${esc(logo)}" onerror="this.style.display='none'" style="width:38px;height:38px;object-fit:contain;border:1px solid #E5DFEA;padding:2px">
          <div>
            <div style="font-family:'Newsreader','Noto Serif Bengali',serif;font-size:16px;font-weight:700;color:#240A27;line-height:1.15">${esc(t.name)}</div>
            <div style="font-size:9.8px;color:#5C5561">${esc(t.address||'')} ${t.eiin?'• EIIN: '+esc(t.eiin):''} ${center?'• Center: '+esc(center):''}</div>
          </div>
        </div>
        <div style="text-align:right">
          <span style="background:#68246D;color:#FFF;padding:3px 11px;font-size:10.5px;font-weight:800;border-radius:0 0 10px 0;display:inline-block">ADMIT CARD • প্রবেশপত্র</span>
          <div style="font-size:10.5px;font-weight:700;margin-top:2px;color:#240A27">${esc(title)} • Session ${esc(sess)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 22mm 23mm;gap:8px;align-items:stretch;margin-top:4px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;font-size:10.5px;background:#FAF8FB;border:1px solid #E5DFEA;padding:5px 8px">
          <div><b>Candidate:</b> ${esc(s.name)}</div><div><b>Student ID:</b> <span style="color:#68246D;font-weight:800">${esc(s.student_uid)}</span></div>
          <div><b>Father:</b> ${esc(s.father_name||'-')}</div><div><b>Class / Sec:</b> ${esc(s.class_name)} (${esc(s.section||'A')})</div>
          <div><b>Mother:</b> ${esc(s.mother_name||'-')}</div><div><b>Group:</b> ${esc(s.group_name||'General')}</div>
          <div><b>Guardian Mob:</b> ${esc(s.guardian_phone||'-')}</div><div><b>Exam Starts:</b> ${esc(date)}</div>
        </div>
        <div style="border:1.5px solid #68246D;background:#F6F1F7;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:4px">
          <span style="font-size:8.5px;font-weight:800;color:#68246D;text-transform:uppercase">Roll No</span>
          <b style="font-size:21px;line-height:1.1;color:#240A27">${s.roll}</b>
        </div>
        <div style="width:23mm;height:25mm;border:1.5px solid #68246D;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#FFF">${photo}</div>
      </div>

      <div style="margin-top:4px;font-size:9.5px">
        ${rts.length ? `<table style="width:100%;border-collapse:collapse;font-size:9.2px"><thead><tr><th style="padding:2px 5px;background:#F6F1F7">Day</th><th style="padding:2px 5px;background:#F6F1F7">Time</th><th style="padding:2px 5px;background:#F6F1F7">Subject</th></tr></thead><tbody>${rts.map(r=>`<tr><td style="padding:1.5px 5px">${esc(r.day_name)}</td><td style="padding:1.5px 5px">${esc(r.time_slot)}</td><td style="padding:1.5px 5px"><b>${esc(r.subject)}</b></td></tr>`).join('')}</tbody></table>`
        : (subs.length ? `<div style="border:1px solid #E5DFEA;padding:3.5px 7px"><b>Examination Subjects:</b> ${subs.map(sb=>esc(sb.subject_name)).join(' &nbsp;|&nbsp; ')}</div>` : '')}
      </div>

      <div class="admit-rules">
        <b>পরীক্ষার্থীদের জন্য গুরুত্বপূর্ণ নির্দেশাবলী ও শর্তাবলী (Rules &amp; Instructions):</b>
        <ol>
          <li>পরীক্ষা শুরুর অন্তত <b>৩০ মিনিট পূর্বে</b> মূল প্রবেশপত্রসহ পরীক্ষাকেন্দ্রে উপস্থিত থাকতে হবে; প্রবেশপত্র ছাড়া হলে প্রবেশ করা যাবে না।</li>
          <li>পরীক্ষার হলে <b>মোবাইল ফোন, স্মার্টওয়াচ, প্রোগ্রামেবল ক্যালকুলেটর বা কোনো ইলেকট্রনিক ডিভাইস</b> বহন সম্পূর্ণ নিষিদ্ধ।</li>
          <li>উত্তরপত্রে আইডি/রোল নম্বর ও বিষয় কোড নির্ভুলভাবে লিখতে হবে; কোনো প্রকার অসদুপায় অবলম্বন করলে পরীক্ষা বাতিল হবে।</li>
          <li>পরীক্ষা চলাকালীন কক্ষ পরিদর্শকের নির্দেশনা মেনে চলতে হবে এবং পরীক্ষা শেষ হওয়ার পূর্বে অনুমতি ছাড়া আসন ত্যাগ করা যাবে না।</li>
        </ol>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:4px">
        <div style="display:flex;align-items:center;gap:7px">
          <img src="${qr}" style="width:12mm;height:12mm;border:1px solid #D1C9D5;padding:1px">
          <div style="font-size:8px;color:#5C5561">QR Verified Admit<br>Valid for ${esc(sess)}</div>
        </div>
        <div style="display:flex;gap:18px;align-items:flex-end;font-size:9.5px;text-align:center">
          <div><div style="height:18px"></div><div style="border-top:1px solid #334155;padding:1.5px 8px 0">Candidate Signature</div></div>
          <div><div style="height:18px"></div><div style="border-top:1px solid #334155;padding:1.5px 8px 0">Exam Controller</div></div>
          <div>${sigImg}<div style="border-top:1px solid #334155;padding:1.5px 10px 0;font-weight:700">Principal</div></div>
        </div>
      </div>
    </div>`;
  }

  function cleanSignature() {
    const { S, renderApp } = getEC(), st = S.sigTool;
    if (!st?.rawDataUrl) return;
    const img = new Image();
    img.onload = () => {
      const scale = img.width > 720 ? 720 / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h), d = id.data, thr = Number(st.threshold || 205), ink = st.inkMode || 'orig';
      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (a < 20) { d[i + 3] = 0; continue; }
        const lum = 0.299 * r + 0.587 * g + 0.114 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > thr && sat < 45) d[i + 3] = 0;
        else if (lum > thr - 35 && sat < 35) d[i + 3] = Math.min(a, Math.max(0, Math.round(((thr - lum) / 35) * 255)));
        else {
          if (ink === 'blue') { d[i] = 15; d[i + 1] = 45; d[i + 2] = 135; }
          else if (ink === 'black') { d[i] = 15; d[i + 1] = 15; d[i + 2] = 20; }
          else { d[i] = Math.round(r * 0.72); d[i + 1] = Math.round(g * 0.72); d[i + 2] = Math.round(b * 0.78); }
          d[i + 3] = 255;
        }
        if (d[i + 3] > 25) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      ctx.putImageData(id, 0, 0);
      if (maxX > minX && maxY > minY) {
        const p = 10, sx = Math.max(0, minX - p), sy = Math.max(0, minY - p), sw = Math.min(w - sx, maxX - minX + p * 2), sh = Math.min(h - sy, maxY - minY + p * 2);
        const out = document.createElement('canvas'); out.width = sw; out.height = sh;
        out.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
        st.cleanDataUrl = out.toDataURL('image/png');
      } else st.cleanDataUrl = c.toDataURL('image/png');
      renderApp();
    };
    img.src = st.rawDataUrl;
  }

  function loadScript(src, check) {
    return new Promise((res, rej) => {
      if (check()) return res(check());
      const sc = document.createElement('script');
      sc.src = src; sc.onload = () => res(check()); sc.onerror = () => rej(new Error('Failed: ' + src));
      document.head.appendChild(sc);
    });
  }

  async function pdfToDataUrl(file) {
    const pdfjs = await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', () => window.pdfjsLib);
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const page = await pdf.getPage(1), vp = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c.toDataURL('image/png');
  }

  function prepScanImg(url) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > 1600 ? 1600 / img.width : 1, w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
        const id = ctx.getImageData(0, 0, w, h), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const v = g > 175 ? 255 : (g < 85 ? 0 : Math.min(255, Math.max(0, (g - 85) * 2.8)));
          d[i] = d[i + 1] = d[i + 2] = v;
        }
        ctx.putImageData(id, 0, 0); res(c.toDataURL('image/png'));
      };
      img.src = url;
    });
  }

  function parseOcr(txt) {
    const full = String(txt || '');
    const pick = re => { const m = full.match(re); return m && m[1] ? m[1].replace(/[:|_\[\]]+/g, ' ').trim() : ''; };
    return {
      name: pick(/(?:Student(?:'s)?\s*(?:Full\s*)?Name|Applicant\s*Name|Name)\s*[:\-]\s*([^\n]+)/i),
      fatherName: pick(/(?:Father(?:'s)?\s*Name)\s*[:\-]\s*([^\n]+)/i),
      motherName: pick(/(?:Mother(?:'s)?\s*Name)\s*[:\-]\s*([^\n]+)/i),
      className: (full.match(/\b(Play|Nursery|KG|SIX|SEVEN|EIGHT|NINE|TEN|Class\s*\d{1,2})\b/i)?.[1] || 'SIX').toUpperCase(),
      section: pick(/Section\s*[:\-]\s*([A-Z])/i) || 'A',
      groupName: pick(/Group\s*[:\-]\s*(Science|Humanities|Business|General)/i) || 'General',
      roll: pick(/Roll(?:\s*No)?\s*[:\-]\s*(\d+)/i) || '1',
      sessionYear: full.match(/\b(202[4-9](?:-202[5-9])?)\b/)?.[1] || getCurSess(),
      gender: /\bFemale\b/i.test(full) ? 'Female' : 'Male',
      bloodGroup: (full.match(/\b(A\+|A-|B\+|B-|O\+|O-|AB\+|AB-)\b/i)?.[1] || 'O+').toUpperCase(),
      guardianPhone: full.match(/(01[3-9]\d{8})/)?.[1] || pick(/(?:Phone|Mobile)\s*[:\-]\s*([0-9+\-\s]+)/i),
      presentAddress: pick(/(?:Present\s*Address|Address)\s*[:\-]\s*([^\n]+)/i)
    };
  }

  async function processScannedDataUrl(raw) {
    const { S, api, renderApp } = getEC();
    S.scanner.imgUrl = raw; S.scanner.scanning = true; S.scanner.statusMsg = 'Scanning form (handwritten & printed)...'; renderApp();
    try {
      const resp = await api('/api/school/scan-admission-form', { method: 'POST', body: JSON.stringify({ imageDataUrl: raw }) });
      if (resp.aiAvailable && resp.extracted) {
        S.scanner.form = { ...S.scanner.form, ...resp.extracted };
        S.scanner.statusMsg = '✓ AI Vision extracted handwritten & printed fields.';
      } else {
        S.scanner.statusMsg = 'Running OCR engine on scanned document...'; renderApp();
        const Tess = await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', () => window.Tesseract);
        const clean = await prepScanImg(raw);
        const { data: { text } } = await Tess.recognize(clean, 'eng+ben');
        const parsed = parseOcr(text);
        S.scanner.form = { ...S.scanner.form, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v)) };
        S.scanner.statusMsg = '✓ Document scanned via OCR. Verify fields below and click Add Student.';
      }
    } catch (err) {
      S.scanner.statusMsg = 'Scan note: ' + err.message + ' — You can review/edit fields below.';
    } finally { S.scanner.scanning = false; renderApp(); }
  }

  function syncSignatures() {
    const sig = getSig();
    if (!sig?.sig_data) return;
    document.querySelectorAll('#printZone, .print-sheet, .ec-card').forEach(z => {
      z.querySelectorAll('div, td, p, span').forEach(el => {
        if (el.children.length > 2) return;
        const txt = (el.textContent || '').trim();
        if (!/^(Principal|Headmaster|Head\s*of\s*Institution|Principal\s*\/\s*Head|অধ্যক্ষ|প্রধান\s*শিক্ষক)$/i.test(txt)) return;
        const box = el.parentElement || el;
        if (box.querySelector('img')) return;
        const im = document.createElement('img');
        im.src = sig.sig_data;
        im.setAttribute('data-ec-sig', '1');
        im.style.cssText = 'max-height:36px;max-width:130px;object-fit:contain;display:block;margin:0 auto 2px;';
        el.parentNode.insertBefore(im, el);
      });
    });
  }

  let obsTimer = null, camStream = null;
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => { clearTimeout(obsTimer); obsTimer = setTimeout(syncSignatures, 90); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  window.addEventListener('paste', e => {
    const { S } = getEC();
    if (S?.tab !== 'form_scanner') return;
    const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'));
    if (!item) return;
    const r = new FileReader();
    r.onload = ev => processScannedDataUrl(String(ev.target.result || ''));
    r.readAsDataURL(item.getAsFile());
  });

  window.EduCoreStudios = {
    openIdFor(id) { const { S, goTab } = getEC(); S.idStudio.studentId = id; S.idStudio.classFilter = 'ALL'; goTab('id_studio'); },
    openAdmitFor(id) { const { S, goTab } = getEC(); S.admitStudio.studentId = id; S.admitStudio.classFilter = 'ALL'; goTab('admit_studio'); },
    uploadSig(inp) {
      const f = inp.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = e => { getEC().S.sigTool.rawDataUrl = String(e.target.result || ''); cleanSignature(); }; r.readAsDataURL(f);
    },
    recleanSig() { cleanSignature(); },
    async saveSig() {
      const { S, api, toast, refreshData } = getEC();
      if (!S.sigTool.cleanDataUrl) return toast('Upload a signature first', 'err');
      const signerName = (document.getElementById('sigSignerName')?.value || S.data?.tenant?.principal_name || 'Principal').trim();
      try {
        await api('/api/school/principal-signature', { method: 'POST', body: JSON.stringify({ signerName, sigData: S.sigTool.cleanDataUrl }) });
        if (window.EduCoreSettingsPro) EduCoreSettingsPro.data = null;
        toast('Signature saved across ID Cards, Admit Cards, Testimonials & All Reports!');
        await refreshData();
      } catch (e) { toast(e.message, 'err'); }
    },
    async scanFromFile(inp) {
      const f = inp.files?.[0]; if (!f) return;
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
        const { S, renderApp } = getEC();
        S.scanner.scanning = true; S.scanner.statusMsg = 'Converting scanned PDF to image...'; renderApp();
        try { return await processScannedDataUrl(await pdfToDataUrl(f)); }
        catch (err) { S.scanner.scanning = false; S.scanner.statusMsg = err.message; renderApp(); return; }
      }
      const r = new FileReader(); r.onload = e => processScannedDataUrl(String(e.target.result || '')); r.readAsDataURL(f);
    },
    async scanFromHardware() {
      const { S, toast, renderApp } = getEC();
      const url = (document.getElementById('scannerBridgeUrl')?.value || 'http://127.0.0.1:9753/scan').trim();
      S.scanner.scanning = true; S.scanner.statusMsg = 'Connecting to scanner machine (' + url + ')...'; renderApp();
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) throw new Error('Scanner returned error');
        const ct = resp.headers.get('content-type') || '';
        let dataUrl = '';
        if (ct.includes('application/json')) {
          const j = await resp.json(); dataUrl = j.imageDataUrl || ('data:image/png;base64,' + j.base64);
        } else {
          const blob = await resp.blob();
          dataUrl = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
        }
        await processScannedDataUrl(dataUrl);
      } catch (e) {
        S.scanner.scanning = false;
        S.scanner.statusMsg = 'Scanner bridge not running on PC. Start the Windows Scanner Helper or upload file.';
        toast('Start Local Scanner Helper or upload file', 'err');
        renderApp();
      }
    },
    dlScannerBridge() {
      const ps1 = '$l=New-Object System.Net.HttpListener;$l.Prefixes.Add("http://127.0.0.1:9753/");$l.Start();while($l.IsListening){$ctx=$l.GetContext();$res=$ctx.Response;$res.Headers.Add("Access-Control-Allow-Origin","*");try{$dlg=New-Object -ComObject WIA.CommonDialog;$img=$dlg.ShowAcquireImage(1,1,131072,"{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}",$false,$true,$false);$b64=[Convert]::ToBase64String($img.FileData.BinaryData);$buf=[Text.Encoding]::UTF8.GetBytes("{`"imageDataUrl`":`"data:image/png;base64,$b64`"}");$res.ContentType="application/json";$res.OutputStream.Write($buf,0,$buf.Length)}catch{$res.StatusCode=500}finally{$res.Close()}}';
      const bat = '@echo off\r\npowershell -ExecutionPolicy Bypass -Command "' + ps1.replace(/"/g, '\\"') + '"\r\npause';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bat], { type: 'text/plain' })); a.download = 'EduCore_Scanner_Bridge.bat'; a.click();
    },
    async startCamera() {
      try {
        camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1600 } } });
        const v = document.getElementById('ecCamVideo'); if (v) { v.srcObject = camStream; v.play(); }
      } catch (e) { getEC().toast('Camera error: ' + e.message, 'err'); }
    },
    captureCamera() {
      const v = document.getElementById('ecCamVideo'); if (!v || !v.videoWidth) return;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
      processScannedDataUrl(c.toDataURL('image/png'));
    },
    pickPhoto(inp) {
      const f = inp.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = e => { getEC().S.scanner.form.photoData = String(e.target.result || ''); getEC().renderApp(); }; r.readAsDataURL(f);
    },
    async saveScanned(e) {
      e.preventDefault();
      const { S, api, toast, refreshData } = getEC();
      const body = Object.fromEntries(new FormData(e.target));
      if (S.scanner.form.photoData) body.photoData = S.scanner.form.photoData;
      try {
        const res = await api('/api/school/students', { method: 'POST', body: JSON.stringify(body) });
        toast('Student added! Year-ID: ' + res.uid);
        S.scanner.imgUrl = ''; S.scanner.statusMsg = ''; S.scanner.form.photoData = '';
        await refreshData();
      } catch (err) { toast(err.message, 'err'); }
    },
    render(tab) {
      ensureStyles();
      const { S, esc } = getEC(), d = S.data;
      if (tab === 'id_studio') {
        const st = S.idStudio, classes = Array.from(new Set(d.students.map(s => s.class_name)));
        let list = d.students;
        if (st.classFilter !== 'ALL') list = list.filter(s => s.class_name === st.classFilter);
        if (st.studentId !== 'ALL') list = list.filter(s => s.id === st.studentId);
        const show = list.slice(0, 24);
        return `<div class="ec-card no-print">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>Student ID Card</h3><small style="color:var(--ec-muted)">10 CR80 Designs (85.6 × 54 mm) • Year-First ID, QR &amp; Principal Signature.</small></div>
            <div><button class="btn btn-outline btn-sm" onclick="EC.S.tab='sig_studio';EC.renderApp()">Signature Setup</button> <button class="btn btn-primary btn-sm" onclick="window.print()">Print Cards (${show.length}) →</button></div>
          </div>
          <div class="id-tpl-grid">${ID_TEMPLATES.map(tp=>`<button class="id-tpl-btn ${st.tpl===tp.id?'active':''}" onclick="EC.S.idStudio.tpl=${tp.id};EC.renderApp()"><span style="display:inline-block;width:10px;height:10px;background:${tp.color};margin-right:5px"></span>${esc(tp.name)}<div style="font-size:10px;color:var(--ec-muted)">${tp.orient==='land'?'Landscape':'Portrait'}</div></button>`).join('')}</div>
          <div class="ec-grid">
            <div><label>Class</label><select onchange="EC.S.idStudio.classFilter=this.value;EC.S.idStudio.studentId='ALL';EC.renderApp()"><option value="ALL">All (${d.students.length})</option>${classes.map(c=>`<option value="${esc(c)}" ${st.classFilter===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
            <div><label>Student</label><select onchange="EC.S.idStudio.studentId=this.value;EC.renderApp()"><option value="ALL">All Filtered (Max 24)</option>${d.students.filter(s=>st.classFilter==='ALL'||s.class_name===st.classFilter).map(s=>`<option value="${s.id}" ${st.studentId===s.id?'selected':''}>${esc(s.student_uid)} — ${esc(s.name)}</option>`).join('')}</select></div>
          </div>
        </div><div id="printZone" class="id-stage">${show.map(s=>idCardHtml(s,st.tpl)).join('')||'<div class="ec-card">No students found.</div>'}</div>`;
      }
      if (tab === 'admit_studio') {
        const st = S.admitStudio, classes = Array.from(new Set(d.students.map(s => s.class_name))), exams = d.exams || [];
        let list = d.students;
        if (st.classFilter !== 'ALL') list = list.filter(s => s.class_name === st.classFilter);
        if (st.studentId !== 'ALL') list = list.filter(s => s.id === st.studentId);
        const cards = list.slice(0, 20);
        return `<div class="ec-card no-print">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>Admit Card</h3><small style="color:var(--ec-muted)">Official examination admit cards with rules, roll box, QR verification &amp; 2-per-A4 print layout.</small></div>
            <button class="btn btn-primary btn-sm" onclick="window.print()">Print Admit Cards (${cards.length}) →</button>
          </div>
          <div class="ec-grid">
            ${exams.length?`<div><label>Select Exam</label><select onchange="if(this.value){EC.S.admitStudio.examTitle=this.value;EC.renderApp()}"><option value="">Custom Title</option>${exams.map(ex=>`<option value="${esc(ex.exam_name)}">${esc(ex.exam_name)} (${esc(ex.class_name)})</option>`).join('')}</select></div>`:''}
            <div><label>Exam Title</label><input value="${esc(st.examTitle)}" oninput="EC.S.admitStudio.examTitle=this.value"></div>
            <div><label>Start Date</label><input type="date" value="${esc(st.examDate)}" onchange="EC.S.admitStudio.examDate=this.value;EC.renderApp()"></div>
            <div><label>Exam Center (Optional)</label><input value="${esc(st.center||'')}" oninput="EC.S.admitStudio.center=this.value" placeholder="Main Campus"></div>
            <div><label>Class</label><select onchange="EC.S.admitStudio.classFilter=this.value;EC.S.admitStudio.studentId='ALL';EC.renderApp()"><option value="ALL">All</option>${classes.map(c=>`<option value="${esc(c)}" ${st.classFilter===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
            <div><label>Student</label><select onchange="EC.S.admitStudio.studentId=this.value;EC.renderApp()"><option value="ALL">All Filtered (Max 20)</option>${d.students.filter(s=>st.classFilter==='ALL'||s.class_name===st.classFilter).map(s=>`<option value="${s.id}" ${st.studentId===s.id?'selected':''}>${esc(s.student_uid)} — ${esc(s.name)}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-outline btn-sm" onclick="EC.renderApp()">Update Preview</button>
        </div><div id="printZone" style="overflow-x:auto">${cards.map((s, idx) => admitHtml(s, st.examTitle, st.examDate, st.center) + (idx % 2 === 0 && idx < cards.length - 1 ? '<div class="admit-cut-line">✂</div>' : '')).join('') || '<div class="ec-card">No students found.</div>'}</div>`;
      }
      if (tab === 'sig_studio') {
        const ex = getSig(), st = S.sigTool, defName = st.signerName || ex?.signer_name || d.tenant?.principal_name || '';
        return `<div class="ec-card">
          <h3>Principal Signature &amp; Auto Background Remover</h3>
          <p style="font-size:12.5px;color:var(--ec-muted);margin:4px 0 14px">Upload a scan/photo of signature. Paper background is removed automatically and applies to ID Cards, Admit Cards, Testimonials, Prottoyon Potro, TC, Mark Sheets &amp; Receipts.</p>
          <div class="ec-grid">
            <div><label>Principal Name</label><input id="sigSignerName" value="${esc(defName)}" oninput="EC.S.sigTool.signerName=this.value"></div>
            <div><label>Select Signature Image</label><input type="file" accept="image/*" onchange="EduCoreStudios.uploadSig(this)"></div>
            <div><label>Ink Color</label><select onchange="EC.S.sigTool.inkMode=this.value;EduCoreStudios.recleanSig()"><option value="orig" ${(!st.inkMode||st.inkMode==='orig')?'selected':''}>Original Ink</option><option value="blue" ${st.inkMode==='blue'?'selected':''}>Fountain Pen Blue</option><option value="black" ${st.inkMode==='black'?'selected':''}>Deep Black</option></select></div>
            <div><label>Clean Sensitivity (${st.threshold})</label><input type="range" min="140" max="245" value="${st.threshold}" oninput="EC.S.sigTool.threshold=Number(this.value)" onchange="EduCoreStudios.recleanSig()"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:10px">
            <div><label>Original Scan</label><div class="sig-checker" style="background:#FFF">${st.rawDataUrl?`<img src="${esc(st.rawDataUrl)}" style="max-height:105px;max-width:100%;object-fit:contain">`:'<span style="color:var(--ec-muted)">No file selected</span>'}</div></div>
            <div><label>Transparent Output</label><div class="sig-checker">${(st.cleanDataUrl||ex?.sig_data)?`<img src="${esc(st.cleanDataUrl||ex.sig_data)}" style="max-height:105px;max-width:100%;object-fit:contain">`:'<span style="color:var(--ec-muted)">Preview here</span>'}</div></div>
          </div>
          <div style="margin-top:14px"><button class="btn btn-primary" onclick="EduCoreStudios.saveSig()">Save Transparent Signature →</button></div>
        </div>`;
      }
      const sc = S.scanner, f = sc.form, tnt = d.tenant, logo = getLogo(), sig = getSig(), sessions = (d.sessions || []).map(x => x.session_name), srcMode = sc.srcMode || 'scanner';
      return `<div class="ec-card no-print">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <div><h3>Admission Form &amp; Direct Scanner</h3><small style="color:var(--ec-muted)">Scan directly from scanner machine, PDF/image file, camera or print blank admission forms.</small></div>
          <div><button class="btn ${sc.mode==='scan'?'btn-primary':'btn-outline'} btn-sm" onclick="EC.S.scanner.mode='scan';EC.renderApp()">Scan &amp; Auto-Add</button> <button class="btn ${sc.mode==='blank'?'btn-primary':'btn-outline'} btn-sm" onclick="EC.S.scanner.mode='blank';EC.renderApp()">Generate Blank Form</button></div>
        </div>
        ${sc.mode === 'scan' ? `
          <div class="st-tabs">
            <button class="btn ${srcMode==='scanner'?'btn-primary':'btn-outline'} btn-sm" onclick="EC.S.scanner.srcMode='scanner';EC.renderApp()">Scanner Machine</button>
            <button class="btn ${srcMode==='file'?'btn-primary':'btn-outline'} btn-sm" onclick="EC.S.scanner.srcMode='file';EC.renderApp()">Upload Image / PDF</button>
            <button class="btn ${srcMode==='camera'?'btn-primary':'btn-outline'} btn-sm" onclick="EC.S.scanner.srcMode='camera';EC.renderApp();setTimeout(()=>EduCoreStudios.startCamera(),120)">Live Camera</button>
            <span style="font-size:11.5px;color:var(--ec-muted);align-self:center;margin-left:auto">Tip: Press <b>Ctrl+V</b> to paste scanned image</span>
          </div>
          <div style="background:#F8F6FA;border:1px dashed #68246D;padding:14px;margin-bottom:14px">
            ${srcMode === 'scanner' ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
                <div style="flex:1;min-width:220px"><label>Scanner Bridge / eSCL URL</label><input id="scannerBridgeUrl" value="http://127.0.0.1:9753/scan"></div>
                <button type="button" class="btn btn-primary btn-sm" onclick="EduCoreStudios.scanFromHardware()">Scan Now from Machine →</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudios.dlScannerBridge()">Download Windows USB Scanner Helper</button>
              </div>
            ` : (srcMode === 'file' ? `
              <label>Select Scanned Form (JPG, PNG, or Scanned PDF)</label>
              <input type="file" accept="image/*,.pdf" onchange="EduCoreStudios.scanFromFile(this)">
            ` : `
              <div class="cam-box"><video id="ecCamVideo" autoplay playsinline style="width:100%;display:block"></video><div class="cam-guide"></div></div>
              <button type="button" class="btn btn-primary btn-sm" style="margin-top:8px" onclick="EduCoreStudios.captureCamera()">Capture &amp; Scan Form →</button>
            `)}
            ${sc.statusMsg?`<div style="margin-top:8px;font-weight:700;color:${sc.scanning?'#B45309':'#047857'}">${esc(sc.statusMsg)}</div>`:''}
          </div>
          <div style="display:grid;grid-template-columns:${sc.imgUrl?'270px 1fr':'1fr'};gap:16px;align-items:start">
            ${sc.imgUrl?`<div><label>Scanned Form Preview</label><img src="${esc(sc.imgUrl)}" style="width:100%;border:1px solid #E5DFEA"></div>`:''}
            <form onsubmit="EduCoreStudios.saveScanned(event)"><div class="ec-grid">
              <div><label>Session (Year-ID)</label><select name="sessionYear">${sessions.map(s=>`<option value="${esc(s)}" ${f.sessionYear===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
              <div><label>Name *</label><input name="name" required value="${esc(f.name)}"></div>
              <div><label>Class *</label><input name="className" required value="${esc(f.className)}"></div>
              <div><label>Section</label><input name="section" value="${esc(f.section)}"></div>
              <div><label>Group</label><select name="groupName"><option ${f.groupName==='General'?'selected':''}>General</option><option ${f.groupName==='Science'?'selected':''}>Science</option><option ${f.groupName==='Humanities'?'selected':''}>Humanities</option><option ${f.groupName==='Business'?'selected':''}>Business</option></select></div>
              <div><label>Roll</label><input name="roll" type="number" value="${esc(f.roll)}"></div>
              <div><label>Father</label><input name="fatherName" value="${esc(f.fatherName)}"></div>
              <div><label>Mother</label><input name="motherName" value="${esc(f.motherName)}"></div>
              <div><label>Gender</label><select name="gender"><option ${f.gender==='Male'?'selected':''}>Male</option><option ${f.gender==='Female'?'selected':''}>Female</option></select></div>
              <div><label>Blood</label><input name="bloodGroup" value="${esc(f.bloodGroup)}"></div>
              <div><label>Guardian Phone *</label><input name="guardianPhone" required value="${esc(f.guardianPhone)}"></div>
              <div><label>Address</label><input name="presentAddress" value="${esc(f.presentAddress)}"></div>
              <div><label>Student Photo (Optional)</label><input type="file" accept="image/*" onchange="EduCoreStudios.pickPhoto(this)"></div>
            </div><button class="btn btn-primary">Confirm &amp; Add Student (Year-ID) →</button></form>
          </div>
        ` : `<button class="btn btn-primary btn-sm" onclick="window.print()">Print Blank A4 Form →</button>`}
      </div>
      ${sc.mode === 'blank' ? `<div id="printZone"><div class="adm-a4-form">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #68246D;padding-bottom:8px;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:12px"><img src="${esc(logo)}" onerror="this.style.display='none'" style="width:54px;height:54px;object-fit:contain"><div><h2 style="font-size:21px;color:#240A27">${esc(tnt.name)}</h2><div style="font-size:11.5px;color:#5C5561">${esc(tnt.address||'')} ${tnt.eiin?'• EIIN: '+esc(tnt.eiin):''}</div></div></div>
          <div style="width:30mm;height:36mm;border:1.5px dashed #334155;display:flex;align-items:center;justify-content:center;font-size:10px;text-align:center">PHOTO</div>
        </div>
        <div style="text-align:center;margin-bottom:14px"><span style="background:#68246D;color:#FFF;padding:5px 20px;font-size:13px;font-weight:800;border-radius:0 0 14px 0;display:inline-block">ADMISSION FORM • ভর্তি ফরম</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;font-size:12px">
          <div style="grid-column:span 2"><b>Student's Full Name:</b><div class="adm-box-field"></div></div>
          <div><b>Father's Name:</b><div class="adm-box-field"></div></div><div><b>Mother's Name:</b><div class="adm-box-field"></div></div>
          <div><b>Session (e.g. 2027):</b><div class="adm-box-field"></div></div><div><b>Class (e.g. SIX / NINE):</b><div class="adm-box-field"></div></div>
          <div><b>Section:</b><div class="adm-box-field"></div></div><div><b>Group:</b><div class="adm-box-field"></div></div>
          <div><b>Class Roll:</b><div class="adm-box-field"></div></div><div><b>Gender (Male / Female):</b><div class="adm-box-field"></div></div>
          <div><b>Blood Group:</b><div class="adm-box-field"></div></div><div><b>Guardian Phone:</b><div class="adm-box-field"></div></div>
          <div style="grid-column:span 2"><b>Present Address:</b><div class="adm-box-field" style="height:16mm"></div></div>
        </div>
        <div style="margin-top:20mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:11.5px;text-align:center">
          <div><div style="height:26px"></div><div style="border-top:1px solid #1E1921;padding:3px 16px 0">Guardian Signature</div></div>
          <div>${sig?.sig_data?`<img src="${esc(sig.sig_data)}" style="max-height:30px;display:block;margin:0 auto">`:'<div style="height:26px"></div>'}<div style="border-top:1px solid #1E1921;padding:3px 16px 0;font-weight:700">Principal</div></div>
        </div>
      </div></div>` : ''}`;
    }
  };
})();
