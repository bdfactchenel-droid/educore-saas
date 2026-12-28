window.EduCoreStudentSuite = {
  data: null,
  rep: null,
  loading: false,
  err: '',
  addPhoto: '',
  editPhoto: '',
  removeEditPhoto: false,
  editId: '',
  profMode: 'list',
  profSearch: '',
  profLimit: 100,
  basicSearch: '',
  delTab: 'delete',
  trashIds: [],
  showYearBox: false,
  draftUid: '',
  selectedSession: '',
  csvPreview: [],
  importAutoSave: false,
  importUpdateExisting: true,
  importDefClass: 'SIX',
  importDefSession: '2026',
  importBusy: false,
  importSummary: '',
  importIsErr: false,
  scanBusy: false,
  scanStatus: '',
  scanIsErr: false,
  pickedIds: [],
  _libs: {},
  f: { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' },

  toast(msg, type = 'ok') {
    if (window.EC && window.EC.toast) window.EC.toast(msg, type);
    else alert(msg);
  },

  ico(name) {
    const p = {
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
      print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/>',
      refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'
    };
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px">${p[name] || ''}</svg>`;
  },

  enDateToBn(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-');
    const bnD = s => String(s).replace(/\d/g, x => '০১২৩৪৫৬৭৮৯'[x]);
    const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
    return `${bnD(Number(d))} ${months[Number(m) - 1] || ''} ${bnD(y)}`;
  },

  loadScriptOnce(key, url) {
    if (this._libs[key]) return this._libs[key];
    this._libs[key] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${key} library`));
      document.head.appendChild(s);
    });
    return this._libs[key];
  },

  async ensureXLSX() {
    if (window.XLSX) return window.XLSX;
    await this.loadScriptOnce('xlsx', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    return window.XLSX;
  },

  async ensurePDFJS() {
    if (window.pdfjsLib) return window.pdfjsLib;
    await this.loadScriptOnce('pdfjs', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    }
    return window.pdfjsLib;
  },

  isDashOrEmpty(v) {
    const s = String(v ?? '').trim();
    return !s || /^[-—–_.\s]+$/.test(s) || /^(n\/a|na|null|none|undefined)$/i.test(s);
  },

  normalizePhone(raw) {
    let s = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (s.startsWith('+88')) s = s.slice(3);
    else if (s.startsWith('880') && s.length >= 13) s = s.slice(2);
    if (/^1[3-9]\d{8}$/.test(s)) s = '0' + s;
    return s.length >= 10 && s.length <= 14 ? s : '';
  },

  normalizeDateStr(val) {
    const s = String(val || '').trim();
    if (!s || this.isDashOrEmpty(s)) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return '';
  },

  // Strict header mapper + Type-Sanitizer (prevents Name/ID swaps & dash IDs)
  mapExcelRow(raw) {
    const entries = Object.keys(raw || {}).map(k => ({
      norm: k.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, ''),
      val: String(raw[k] ?? '').trim()
    }));

    const pick = (exactKeys, partialKeys = []) => {
      for (const ek of exactKeys) {
        const hit = entries.find(e => e.norm === ek && !this.isDashOrEmpty(e.val));
        if (hit) return hit.val;
      }
      for (const pk of partialKeys) {
        const hit = entries.find(e => e.norm.includes(pk) && !this.isDashOrEmpty(e.val));
        if (hit) return hit.val;
      }
      return '';
    };

    let sid = pick(['sid', 'studentid', 'studentuid', 'uid', 'id', 'আইডি']);
    let name = pick(['name', 'studentname', 'nameen', 'fullname', 'শিক্ষার্থীরনাম', 'নাম']);
    let nameBn = pick(['namebn', 'banglaname', 'studentnamebn', 'শিক্ষার্থীরনামবাংলা']);

    // Type Guard 1: If SID contains "2026687 HOBIBUR RAHMAN", split ID and Name cleanly
    const mergedIdName = sid.match(/^(\d{4,12}|STD-?\d+)\s+([A-Za-z.\u0980-\u09ff][\w\s.\u0980-\u09ff]{1,})$/i);
    if (mergedIdName) {
      sid = mergedIdName[1].trim();
      name = (mergedIdName[2].trim() + ' ' + name).trim();
    }

    // Type Guard 2: If SID has NO digits (it's a person's name!) while Name is digits or empty
    if (sid && !/\d/.test(sid)) {
      if (/^[\d-]{4,}$/.test(name)) {
        const tmp = sid;
        sid = name;
        name = tmp;
      } else {
        name = (sid + ' ' + name).trim();
        sid = '';
      }
    }

    // Type Guard 3: If Name starts with a 6+ digit ID followed by name
    const nameWithId = name.match(/^(\d{6,12})\s+([A-Za-z.\u0980-\u09ff].+)$/);
    if (nameWithId && !sid) {
      sid = nameWithId[1].trim();
      name = nameWithId[2].trim();
    }

    const rawSec = pick(['section', 'sec', 'শাখা']);
    const cleanSec = !this.isDashOrEmpty(rawSec) && rawSec.length <= 12 && !/^\d{6,}$/.test(rawSec) ? rawSec : 'A';
    const rawPhone = pick(['mobile', 'phone', 'guardianphone', 'guardianmobile', 'contact', 'cell', 'মোবাইল'], ['guardianphone', 'mobile']);
    const rawFatherPhone = pick(['fatherphone', 'fathermobile', 'পিতারমোবাইল']);
    const rawMotherPhone = pick(['motherphone', 'mothermobile', 'মাতারমোবাইল']);

    return {
      studentUid: this.isDashOrEmpty(sid) ? '' : sid,
      regNo: pick(['regno', 'registrationno', 'registration', 'রেজিস্ট্রেশন']),
      name: this.isDashOrEmpty(name) ? '' : name,
      nameBn: this.isDashOrEmpty(nameBn) ? '' : nameBn,
      className: pick(['class', 'classname', 'শ্রেণি', 'ক্লাস']) || this.importDefClass,
      section: cleanSec,
      shift: pick(['shift', 'শিফট']) || 'Day',
      groupName: pick(['group', 'groupname', 'বিভাগ', 'গ্রুপ']) || 'General',
      roll: Number(pick(['roll', 'rollno', 'রোল']).replace(/[^\d]/g, '') || 1) || 1,
      sessionYear: pick(['session', 'sessionyear', 'academicyear', 'year', 'সেশন', 'সাল', 'বছর']) || this.importDefSession,
      gender: pick(['gender', 'sex', 'লিঙ্গ']) || 'Male',
      religion: pick(['religion', 'ধর্ম']) || 'Islam',
      category: pick(['category', 'quota', 'ক্যাটাগরি']) || 'General',
      guardianPhone: this.normalizePhone(rawPhone || rawFatherPhone),
      fatherPhone: this.normalizePhone(rawFatherPhone),
      motherPhone: this.normalizePhone(rawMotherPhone),
      fatherName: pick(['father', 'fathername', 'fathernameen', 'পিতারনাম']),
      fatherNameBn: pick(['fathernamebn', 'পিতারনামবাংলা']),
      fatherNid: pick(['fathernid', 'পিতারnid']),
      motherName: pick(['mother', 'mothername', 'mothernameen', 'মাতারনাম']),
      motherNameBn: pick(['mothernamebn', 'মাতারনামবাংলা']),
      motherNid: pick(['mothernid', 'মাতারnid']),
      dob: this.normalizeDateStr(pick(['dob', 'dateofbirth', 'birthdate', 'জন্মতারিখ'])),
      bloodGroup: pick(['blood', 'bloodgroup', 'রক্তেরগ্রুপ']) || 'N/A',
      birthRegNo: pick(['birthreg', 'birthregno', 'জন্মনিবন্ধন']),
      villageBn: pick(['village', 'villagebn', 'গ্রাম']),
      postOfficeBn: pick(['postoffice', 'postofficebn', 'ডাকঘর', 'পোস্টঅফিস']),
      upazila: pick(['upazila', 'thana', 'উপজেলা']),
      district: pick(['district', 'জেলা']),
      presentAddress: pick(['address', 'presentaddress', 'ঠিকানা']),
      photoUrl: raw.__photoUrl || ''
    };
  },

  // Pre-fill empty student IDs sequentially right in preview so user sees exact Auto IDs
  assignPreviewAutoIds(rows) {
    const existingSet = new Set((this.data?.students || []).map(s => String(s.student_uid || '').trim()).filter(Boolean));
    for (const r of rows) {
      if (r.studentUid) existingSet.add(r.studentUid);
    }
    for (const r of rows) {
      if (!r.studentUid) {
        const m = String(r.sessionYear || this.importDefSession || new Date().getFullYear()).match(/\d{4}/);
        const prefix = m ? m[0] : String(new Date().getFullYear());
        let maxSeq = 0;
        for (const uid of existingSet) {
          if (!uid.startsWith(prefix)) continue;
          const tail = uid.slice(prefix.length);
          if (/^\d{1,3}$/.test(tail)) {
            const n = Number(tail);
            if (n > maxSeq) maxSeq = n;
          }
        }
        let seq = maxSeq + 1;
        let cand = `${prefix}${String(seq).padStart(3, '0')}`;
        while (existingSet.has(cand)) {
          seq++;
          cand = `${prefix}${String(seq).padStart(3, '0')}`;
        }
        existingSet.add(cand);
        r.studentUid = cand;
        r.__autoId = true;
      }
    }
    return rows;
  },

  cropPhotoFromCanvas(srcCanvas, x1, y1, x2, y2) {
    const sx = Math.max(0, Math.floor(x1));
    const sy = Math.max(0, Math.floor(y1));
    const sw = Math.min(srcCanvas.width - sx, Math.floor(x2 - x1));
    const sh = Math.min(srcCanvas.height - sy, Math.floor(y2 - y1));
    if (sw < 14 || sh < 14) return '';

    const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(sx, sy, sw, sh);
    const data = imgData.data;

    let minX = sw, minY = sh, maxX = 0, maxY = 0, nonWhite = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r < 238 || g < 238 || b < 238) {
          nonWhite++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const ratio = nonWhite / (sw * sh);
    if (ratio < 0.06 || maxX - minX < 14 || maxY - minY < 14) return '';

    const cw = maxX - minX + 1, ch = maxY - minY + 1;
    const out = document.createElement('canvas');
    const scale = Math.min(150 / cw, 180 / ch, 1);
    out.width = Math.max(40, Math.round(cw * scale));
    out.height = Math.max(40, Math.round(ch * scale));
    out.getContext('2d').drawImage(srcCanvas, sx + minX, sy + minY, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.8);
  },

  // Find actual image bounding boxes drawn on a PDF page via pdf.js OperatorList
  async extractPageImageBoxes(page, vp, pdfjsLib) {
    const boxes = [];
    try {
      const ops = await page.getOperatorList();
      const OPS = pdfjsLib.OPS;
      const stack = [];
      let ctm = [1, 0, 0, 1, 0, 0];

      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i];
        const args = ops.argsArray[i];
        if (fn === OPS.save) {
          stack.push([...ctm]);
        } else if (fn === OPS.restore) {
          if (stack.length) ctm = stack.pop();
        } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
          ctm = pdfjsLib.Util.transform(ctm, args);
        } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageXObjectRepeat) {
          const full = pdfjsLib.Util.transform(vp.transform, ctm);
          const pts = [
            pdfjsLib.Util.applyTransform([0, 0], full),
            pdfjsLib.Util.applyTransform([1, 0], full),
            pdfjsLib.Util.applyTransform([0, 1], full),
            pdfjsLib.Util.applyTransform([1, 1], full)
          ];
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          const x1 = Math.min(...xs), x2 = Math.max(...xs);
          const y1 = Math.min(...ys), y2 = Math.max(...ys);
          const w = x2 - x1, h = y2 - y1;
          // Portrait / square / passport photo size range (at 2x canvas scale)
          if (w >= 20 && w <= 260 && h >= 20 && h <= 280) {
            boxes.push({ x1, y1, x2, y2, cy: (y1 + y2) / 2, cx: (x1 + x2) / 2 });
          }
        }
      }
    } catch {}
    return boxes;
  },

  // Find true vertical whitespace gap between columns from actual data text boxes
  computeSmartColumnBounds(hdrItems, dataRows, pageWidth) {
    const spans = [];
    for (const r of dataRows.slice(0, 30)) {
      for (const it of r.items) {
        spans.push({ x1: it.px, x2: it.px + it.pw });
      }
    }

    const bounds = [];
    for (let j = 0; j < hdrItems.length; j++) {
      const curr = hdrItems[j];
      const prev = hdrItems[j - 1];
      let minX = 0;
      if (j > 0) {
        const searchStart = prev.px + 6;
        const searchEnd = Math.max(searchStart + 4, curr.px + curr.pw - 2);
        let bestX = (prev.center + curr.center) / 2;
        let minHits = 99999;
        // Scan every 2px for the vertical gap where fewest data items cross
        for (let x = searchStart; x <= searchEnd; x += 2) {
          let hits = 0;
          for (const sp of spans) {
            if (x > sp.x1 + 1 && x < sp.x2 - 1) hits++;
          }
          if (hits < minHits) {
            minHits = hits;
            bestX = x;
          }
        }
        minX = bestX;
      }
      bounds.push({ name: curr.txt, left: curr.px, center: curr.center, minX, maxX: pageWidth });
    }
    for (let j = 0; j < bounds.length - 1; j++) {
      bounds[j].maxX = bounds[j + 1].minX;
    }
    return bounds;
  },

  async extractPdfStructured(file, renderPagesForTable = true) {
    const pdfjsLib = await this.ensurePDFJS();
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const allStudents = [];
    const plainLines = [];
    let learnedCols = null;
    let firstPageImg = '';
    const maxPages = Math.min(pdf.numPages, 15);
    const scale = 2.0;

    const hdrWords = ['sl', 'sid', 'student', 'name', 'roll', 'class', 'section', 'photo', 'picture', 'father', 'mother', 'mobile', 'phone', 'address', 'group', 'shift', 'blood', 'নাম', 'শ্রেণি', 'শাখা', 'রোল', 'ছবি', 'পিতা', 'মাতা', 'মোবাইল'];

    for (let p = 1; p <= maxPages; p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale });
      const tc = await page.getTextContent();

      let pageCanvas = null;
      let imageBoxes = [];
      if (renderPagesForTable) {
        pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.round(vp.width);
        pageCanvas.height = Math.round(vp.height);
        await page.render({ canvasContext: pageCanvas.getContext('2d', { willReadFrequently: true }), viewport: vp }).promise;
        if (p === 1) firstPageImg = pageCanvas.toDataURL('image/jpeg', 0.85);
        imageBoxes = await this.extractPageImageBoxes(page, vp, pdfjsLib);
      }

      const items = [];
      for (const it of tc.items) {
        const txt = String(it.str || '').trim();
        if (!txt) continue;
        const m = pdfjsLib.Util.transform(vp.transform, it.transform);
        const px = m[4];
        const py = m[5];
        const pw = Math.max(8, (it.width || 10) * scale);
        items.push({ px, py, pw, center: px + pw / 2, txt });
      }

      items.sort((a, b) => a.py - b.py || a.px - b.px);
      const rows = [];
      for (const it of items) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(last.py - it.py) <= 9) {
          last.items.push(it);
          last.py = (last.py * (last.items.length - 1) + it.py) / last.items.length;
        } else {
          rows.push({ py: it.py, items: [it] });
        }
      }
      rows.forEach(r => r.items.sort((a, b) => a.px - b.px));
      rows.forEach(r => plainLines.push(r.items.map(x => x.txt).join(' | ')));

      if (!renderPagesForTable) continue;

      let startRowIdx = 0;
      for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const rTxt = rows[i].items.map(x => x.txt).join(' ').toLowerCase();
        const hits = hdrWords.filter(w => rTxt.includes(w)).length;
        if (hits >= 3 && rows[i].items.length >= 3) {
          // Merge close multi-word headers (e.g. "Student" + "ID")
          const mergedHdr = [];
          for (const h of rows[i].items) {
            const prev = mergedHdr[mergedHdr.length - 1];
            const gap = prev ? (h.px - (prev.px + prev.pw)) : 999;
            if (prev && gap >= 0 && gap < 10 && /^(id|name|no|phone|mobile|group)$/i.test(h.txt)) {
              prev.txt = `${prev.txt} ${h.txt}`;
              prev.pw = (h.px + h.pw) - prev.px;
              prev.center = prev.px + prev.pw / 2;
            } else {
              mergedHdr.push({ ...h });
            }
          }
          learnedCols = this.computeSmartColumnBounds(mergedHdr, rows.slice(i + 1), vp.width);
          startRowIdx = i + 1;
          break;
        }
      }

      if (!learnedCols || !learnedCols.length) continue;

      const dataRows = rows.slice(startRowIdx);
      let gaps = [];
      for (let i = 1; i < dataRows.length; i++) {
        const g = dataRows[i].py - dataRows[i - 1].py;
        if (g > 18 && g < 180) gaps.push(g);
      }
      const avgRowH = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 48;
      const photoCol = learnedCols.find(c => /photo|picture|image|ছবি/i.test(c.name));

      for (let i = 0; i < dataRows.length; i++) {
        const r = dataRows[i];
        const rowCheckTxt = r.items.map(x => x.txt).join(' ').toLowerCase();
        if (hdrWords.filter(w => rowCheckTxt.includes(w)).length >= 4) continue;

        const rec = {};
        for (const col of learnedCols) rec[col.name] = [];
        for (const it of r.items) {
          // Use left edge + tiny offset so wide left-aligned names match their column reliably
          const anchor = it.px + Math.min(it.pw, 16) * 0.25;
          let target = learnedCols.find(c => anchor >= c.minX && anchor < c.maxX);
          if (!target) {
            target = learnedCols.reduce((best, c) => Math.abs(anchor - c.center) < Math.abs(anchor - best.center) ? c : best, learnedCols[0]);
          }
          rec[target.name].push(it.txt);
        }

        const flat = {};
        for (const col of learnedCols) flat[col.name] = rec[col.name].join(' ').trim();

        // Photo Extraction: 1) Exact OperatorList Image Box closest to row Y; 2) Column Box fallback
        if (pageCanvas) {
          let cropped = '';
          if (imageBoxes.length) {
            const tol = Math.max(26, avgRowH * 0.65);
            const matchedBox = imageBoxes.find(bx =>
              Math.abs(bx.cy - r.py) <= tol &&
              (!photoCol || (bx.cx >= photoCol.minX - 35 && bx.cx <= photoCol.maxX + 35))
            ) || imageBoxes.find(bx => Math.abs(bx.cy - r.py) <= tol);
            if (matchedBox) {
              cropped = this.cropPhotoFromCanvas(pageCanvas, matchedBox.x1, matchedBox.y1, matchedBox.x2, matchedBox.y2);
            }
          }
          if (!cropped && photoCol) {
            const prevY = i > 0 ? dataRows[i - 1].py : r.py - avgRowH;
            const nextY = i < dataRows.length - 1 ? dataRows[i + 1].py : r.py + avgRowH;
            const topY = Math.max(0, r.py - Math.min(avgRowH * 0.58, (r.py - prevY) * 0.52));
            const botY = Math.min(pageCanvas.height, r.py + Math.min(avgRowH * 0.48, (nextY - r.py) * 0.48));
            cropped = this.cropPhotoFromCanvas(pageCanvas, photoCol.minX + 1, topY, photoCol.maxX - 1, botY);
          }
          if (cropped) flat.__photoUrl = cropped;
        }

        const mapped = this.mapExcelRow(flat);
        if ((mapped.name || mapped.nameBn) && !/^(sl|total|page|printed)/i.test(mapped.name)) {
          allStudents.push(mapped);
        }
      }
    }

    let pdfBase64 = '';
    if (plainLines.join('\n').length < 40 && file.size <= 3 * 1024 * 1024) {
      pdfBase64 = await new Promise((resolve) => {
        const rd = new FileReader();
        rd.onload = () => resolve(String(rd.result || ''));
        rd.readAsDataURL(file);
      });
    }

    return {
      structuredRows: allStudents,
      rawText: plainLines.join('\n').trim(),
      imageDataUrl: firstPageImg,
      pdfBase64
    };
  },

  compressScanImage(file) {
    return new Promise((resolve) => {
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1250 / img.width, 1250 / img.height, 1);
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  },

  async loadList() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&group=${encodeURIComponent(f.groupName)}&shift=${encodeURIComponent(f.shift)}&session=${encodeURIComponent(f.session)}&status=${encodeURIComponent(f.status)}`;
    this.data = await window.EC.api('/api/student-suite/list?' + qs);
    if (!this.selectedSession) this.selectedSession = this.data.activeSession || String(new Date().getFullYear());
    if (!this.draftUid) this.draftUid = this.data.nextSuggestedId || '';
    if (this.data.activeSession) this.importDefSession = this.data.activeSession;
  },

  async loadReports() {
    const f = this.f;
    const qs = `class=${encodeURIComponent(f.className)}&section=${encodeURIComponent(f.section)}&session=${encodeURIComponent(f.session)}`;
    this.rep = await window.EC.api('/api/student-suite/reports?' + qs);
  },

  optList(arr, fallback) {
    return Array.from(new Set([...(arr || []), ...fallback].filter(Boolean)));
  },

  render(tab) {
    if (this.err) {
      return `<div class="ec-card" style="color:#B91C1C"><b>Error:</b> ${window.EC.esc(this.err)} <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.err='';EduCoreStudentSuite.data=null;window.EC.renderApp()">Retry</button></div>`;
    }
    if (tab.startsWith('ss_rep_') && !this.rep) {
      if (!this.loading) {
        this.loading = true;
        this.loadReports().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); });
      }
      return '<div class="ec-card">Loading Student Reports...</div>';
    }
    if (!tab.startsWith('ss_rep_') && !this.data) {
      if (!this.loading) {
        this.loading = true;
        this.loadList().catch(e => this.err = e.message).finally(() => { this.loading = false; window.EC.renderApp(); });
      }
      return '<div class="ec-card">Loading Student Management Suite...</div>';
    }
    if (tab === 'ss_add') return this.renderAdd();
    if (tab === 'ss_basic') return this.renderBasicUpdate();
    if (tab === 'ss_profile') return this.renderProfileUpdate();
    if (tab === 'ss_excel') return this.renderExcel();
    if (tab === 'ss_photo') return this.renderPhotos();
    if (tab === 'ss_migrate') return this.renderMigrate();
    if (tab === 'ss_delete') return this.renderDelete();
    if (tab.startsWith('ss_rep_')) return this.renderReportShell(tab);
    return '';
  },

  banner(title, sub, rightHtml = '') {
    const { esc } = window.EC;
    return `<div class="ec-card" style="background:linear-gradient(120deg,#F3F8FF 0%,#EAF7F3 100%);border:1px solid #D6E4F0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:15px 20px">
      <div>
        <h3 style="margin:0;font-size:17px;color:#0B1F3A;font-weight:700">${esc(title)}</h3>
        <small style="color:#475569">${esc(sub)}</small>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${rightHtml}</div>
    </div>`;
  },

  secHead(num, title, sub = '') {
    return `<div style="margin:20px 0 12px;padding-bottom:7px;border-bottom:2px solid #EEF2F6;display:flex;align-items:center;gap:9px">
      <span style="width:24px;height:24px;border-radius:6px;background:#0B1F3A;color:#FFF;display:inline-grid;place-items:center;font-size:11.5px;font-weight:700">${num}</span>
      <div><b style="color:#0B1F3A;font-size:14px">${title}</b> ${sub ? `<small style="color:#64748B;margin-left:6px">${sub}</small>` : ''}</div>
    </div>`;
  },

  aiScanBox(formId, dobBnId) {
    const { esc } = window.EC;
    return `<div style="background:#F8FAFC;border:1px solid #CBD5E1;border-left:4px solid #0B1F3A;border-radius:7px;padding:13px 16px;margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <b style="color:#0B1F3A;font-size:13.8px">Document Auto-Fill (জন্ম নিবন্ধন / NID / ভর্তি ফরম — ছবি বা PDF)</b>
          <div style="font-size:12px;color:#526075">স্ক্যান করা ছবি বা PDF আপলোড করলে তথ্যগুলো পড়ে প্রোফাইলের ঘর স্বয়ংক্রিয়ভাবে পূরণ হবে।</div>
        </div>
        <label class="btn btn-primary btn-sm" style="margin:0;cursor:pointer">
          ${this.ico('scan')} ${this.scanBusy ? 'প্রসেস হচ্ছে...' : 'Upload Scan / PDF'}
          <input type="file" accept="image/*,.pdf,application/pdf" style="display:none" ${this.scanBusy ? 'disabled' : ''} onchange="EduCoreStudentSuite.scanAndAutoFill(event,'${formId}','${dobBnId}')">
        </label>
      </div>
      ${this.scanStatus ? `<div style="margin-top:8px;font-size:12.5px;font-weight:600;color:${this.scanIsErr?'#B91C1C':'#065F46'}">${esc(this.scanStatus)}</div>` : ''}
    </div>`;
  },

  filterBar(onFind, showAllClass = true) {
    const f = this.f, d = this.data || this.rep || {}, { esc } = window.EC;
    const cls = [...(showAllClass ? ['All'] : []), ...this.optList(d.distinctClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR'])];
    const secs = ['All', ...this.optList(d.masterSections, ['A', 'B', 'C'])];
    const grps = ['All', ...this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities'])];
    const shfs = ['All', ...this.optList(d.masterShifts, ['Day', 'Morning'])];
    const sesList = ['All', ...this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027'])];

    return `<div class="ec-card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;padding:14px 16px">
      <div><label>Class</label><select onchange="EduCoreStudentSuite.f.className=this.value">${cls.map(c => `<option value="${esc(c)}" ${f.className===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
      <div><label>Group</label><select onchange="EduCoreStudentSuite.f.groupName=this.value">${grps.map(g => `<option value="${esc(g)}" ${f.groupName===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
      <div><label>Section</label><select onchange="EduCoreStudentSuite.f.section=this.value">${secs.map(s => `<option value="${esc(s)}" ${f.section===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Shift</label><select onchange="EduCoreStudentSuite.f.shift=this.value">${shfs.map(sh => `<option value="${esc(sh)}" ${f.shift===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
      <div><label>Session</label><select onchange="EduCoreStudentSuite.f.session=this.value">${sesList.map(y => `<option value="${esc(y)}" ${f.session===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
      <button class="btn btn-primary btn-sm" onclick="${onFind}">Find</button>
      <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.resetFilters('${onFind}')">Reset</button>
    </div>`;
  },

  resetFilters(cb) {
    this.f = { className: 'All', section: 'All', groupName: 'All', shift: 'All', session: 'All', status: 'Active' };
    this.profSearch = '';
    if (cb.includes('reloadReports')) this.reloadReports();
    else this.reloadList();
  },

  // 1. ADD NEW STUDENT
  renderAdd() {
    const { esc } = window.EC, d = this.data;
    const classes = this.optList(d.masterClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
    const sections = this.optList(d.masterSections, ['A', 'B', 'C']);
    const shifts = this.optList(d.masterShifts, ['Day', 'Morning']);
    const groups = this.optList(d.masterGroups, ['GENERAL', 'Science', 'Business', 'Humanities']);
    const categories = this.optList(d.masterCategories, ['General', 'Stipend', 'Freedom Fighter', 'Orphan', 'Tribal']);
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027']);
    const activeSes = this.selectedSession || d.activeSession || '2026';

    return `
      ${this.banner('Add New Student (নতুন শিক্ষার্থী ভর্তি)', 'স্ক্যান/PDF থেকে অটো-ফিল, অটো সালভিত্তিক ID (যেমন: 2027001) ও বাংলা+English প্রোফাইল', `<span class="badge badge-ok">${d.allCount} Active</span><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.showYearBox=!EduCoreStudentSuite.showYearBox;window.EC.renderApp()">${this.showYearBox ? 'Close' : '+ নতুন ইয়ার যোগ করুন'}</button>`)}
      <div class="ec-card">
        ${this.showYearBox ? `
          <form onsubmit="EduCoreStudentSuite.createNewYear(event)" style="background:#FAF7F1;border:1px solid #E5D9BF;border-radius:7px;padding:12px 14px;margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <div style="min-width:180px"><label>New Academic Year (নতুন সাল)</label><input name="sessionName" placeholder="e.g. 2027 or 2028" required></div>
            <div><label class="chk" style="margin-bottom:8px"><input type="checkbox" name="makeCurrent" checked> Set Active Year</label></div>
            <button type="submit" class="btn btn-primary btn-sm">Save New Year</button>
          </form>` : ''}

        ${this.aiScanBox('ssAddForm', 'addDobBn')}

        <form id="ssAddForm" onsubmit="EduCoreStudentSuite.saveNewStudent(event)">
          ${this.secHead('1', 'শিক্ষার্থীর ভর্তি বিবরণ (Student Admission Details)')}
          <div class="ec-grid">
            <div><label>শিক্ষার্থীর নাম * English</label><input name="name" required placeholder="Full Name in English"></div>
            <div><label>শিক্ষার্থীর নাম বাংলা</label><input name="nameBn" placeholder="বাংলায় পূর্ণ নাম"></div>
            <div>
              <label>STUDENT ID (অটো) *</label>
              <div style="display:flex;gap:6px">
                <input id="ssAddUid" name="studentUid" value="${esc(this.draftUid || d.nextSuggestedId)}" required style="font-weight:700;color:#0B1F3A">
                <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.refreshNextId()" title="নতুন অটো আইডি">${this.ico('refresh')}</button>
              </div>
            </div>
            <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" placeholder="Registration number"></div>
            <div><label>মোবাইল * Mobile</label><input name="guardianPhone" type="tel" required placeholder="017XXXXXXXX"></div>
            <div><label>ক্লাস * Class</label><select name="className">${classes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div><label>গ্রুপ * Group</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
            <div><label>শাখা Section</label><select name="section">${sections.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></div>
            <div><label>শিফট * Shift</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}">${esc(sh)}</option>`).join('')}</select></div>
            <div><label>রোল Roll *</label><input name="roll" type="number" min="1" required value="1"></div>
            <div><label>ক্যাটাগরি Category</label><select name="category">${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
            <div>
              <label>একাডেমিক বছর / Session *</label>
              <select id="ssAddSession" name="sessionYear" onchange="EduCoreStudentSuite.onSessionChange(this.value)">
                ${sessions.map(y => `<option value="${esc(y)}" ${activeSes===y?'selected':''}>${esc(y)}</option>`).join('')}
              </select>
            </div>
            <div><label>জন্ম তারিখ English</label><input name="dob" type="date" onchange="document.getElementById('addDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>জন্ম তারিখ বাংলা (অটো)</label><input id="addDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>ভর্তির তারিখ Admission date</label><input name="admissionDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
            <div><label>লিঙ্গ Gender</label><select name="gender"><option>Male</option><option>Female</option></select></div>
            <div><label>রক্তের গ্রুপ Blood group</label><select name="bloodGroup"><option>N/A</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>O+</option><option>O-</option><option>AB+</option><option>AB-</option></select></div>
            <div><label>ধর্ম Religion</label><select name="religion"><option>Islam</option><option>Hindu</option><option>Christian</option><option>Buddhist</option><option>Other</option></select></div>
            <div><label>জাতীয়তা Nationality</label><input name="nationality" value="Bangladeshi"></div>
            <div><label>জন্ম নিবন্ধন / NID</label><input name="birthRegNo" placeholder="Birth registration or NID"></div>
          </div>

          <div style="margin:12px 0;padding:12px;border:1.5px dashed #94A3B8;border-radius:8px;background:#F8FAFC;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
            <div style="position:relative">
              <img src="${this.addPhoto || '/logo.svg'}" style="width:92px;height:102px;object-fit:cover;border:1px solid #CBD5E1;border-radius:6px;background:#FFF">
              ${this.addPhoto ? `<button type="button" onclick="EduCoreStudentSuite.addPhoto='';window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#DC2626;color:#FFF;font-weight:700;cursor:pointer;font-size:12px">x</button>` : ''}
            </div>
            <div>
              <label>ছবি Student photo (অটো কম্প্রেসড)</label>
              <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickAddPhoto(event)">
            </div>
          </div>

          ${this.secHead('2', 'পিতা-মাতার বিবরণ (Father & Mother Details)')}
          <div class="ec-grid">
            <div><label>পিতার নাম English</label><input name="fatherName" placeholder="Father's Name"></div>
            <div><label>পিতার নাম বাংলা</label><input name="fatherNameBn" placeholder="পিতার নাম"></div>
            <div><label>পিতার মোবাইল</label><input name="fatherPhone" type="tel" placeholder="01XXXXXXXXX"></div>
            <div><label>পিতার NID</label><input name="fatherNid" placeholder="NID number"></div>
            <div><label>পিতার জন্ম তারিখ English</label><input name="fatherDob" type="date" onchange="document.getElementById('addFDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>পিতার জন্ম তারিখ বাংলা</label><input id="addFDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>পিতার পেশা English</label><input name="fatherOccupation" placeholder="Occupation"></div>
            <div><label>পিতার পেশা বাংলা</label><input name="fatherOccupationBn" placeholder="পেশা"></div>
            <div><label>পিতার আয় Monthly income</label><input name="fatherIncome" type="number" value="15000"></div>
            <div><label>মাতার নাম English</label><input name="motherName" placeholder="Mother's Name"></div>
            <div><label>মাতার নাম বাংলা</label><input name="motherNameBn" placeholder="মাতার নাম"></div>
            <div><label>মাতার মোবাইল</label><input name="motherPhone" type="tel" placeholder="01XXXXXXXXX"></div>
            <div><label>মাতার NID</label><input name="motherNid" placeholder="NID number"></div>
            <div><label>মাতার জন্ম তারিখ English</label><input name="motherDob" type="date" onchange="document.getElementById('addMDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
            <div><label>মাতার জন্ম তারিখ বাংলা</label><input id="addMDobBn" placeholder="জন্ম তারিখ"></div>
            <div><label>মাতার পেশা English</label><input name="motherOccupation" placeholder="Occupation"></div>
            <div><label>মাতার পেশা বাংলা</label><input name="motherOccupationBn" placeholder="পেশা"></div>
            <div><label>মাতার আয় Monthly income</label><input name="motherIncome" type="number" value="0"></div>
          </div>

          ${this.secHead('3', 'বর্তমান ও স্থায়ী ঠিকানা (Address Details)')}
          <div class="ec-grid">
            <div><label>গ্রাম বাংলা</label><input name="villageBn" placeholder="গ্রাম"></div>
            <div><label>পোস্ট অফিস বাংলা</label><input name="postOfficeBn" placeholder="পোস্ট অফিস"></div>
            <div><label>উপজেলা Upazila</label><input name="upazila" placeholder="Upazila"></div>
            <div><label>জেলা District</label><input name="district" placeholder="District"></div>
            <div><label>বর্তমান ঠিকানা Present address</label><input id="ssAddPres" name="presentAddress" placeholder="Current address"></div>
            <div><label>স্থায়ী ঠিকানা Permanent address</label><input id="ssAddPerm" name="permanentAddress" placeholder="Permanent address"></div>
            <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution" placeholder="Previous school (if any)"></div>
          </div>

          <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-primary" type="submit" style="padding:10px 22px">Save Student Admission</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('ssAddPerm').value=document.getElementById('ssAddPres').value">Same as Present Address</button>
            <button type="reset" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.addPhoto='';EduCoreStudentSuite.scanStatus='';setTimeout(()=>EduCoreStudentSuite.refreshNextId(),50)">Reset</button>
          </div>
        </form>
      </div>`;
  },

  // 2. UPDATE STUDENT BASIC INFO
  renderBasicUpdate() {
    const { esc } = window.EC;
    const q = this.basicSearch.trim().toLowerCase();
    const list = this.data.students.filter(s => !q || String(s.name).toLowerCase().includes(q) || String(s.student_uid).toLowerCase().includes(q) || String(s.roll).includes(q));
    return `
      ${this.banner('Update Student Basic Info', 'দ্রুত আইডি, নাম, রোল, শাখা, শিফট, বিভাগ ও মোবাইল নম্বর আপডেট করুন', `<span class="badge badge-ok">${list.length} loaded</span>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <input style="max-width:260px" placeholder="Search Name / ID / Roll..." value="${esc(this.basicSearch)}" oninput="EduCoreStudentSuite.basicSearch=this.value;window.EC.renderApp()">
          <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.saveBasicBulk()">Save All Changes</button>
        </div>
        <div class="ec-table-wrap"><table><thead><tr><th>Student ID</th><th>Name</th><th>Roll</th><th>Section</th><th>Shift</th><th>Group</th><th>Mobile</th><th>Status</th></tr></thead><tbody>
          ${this.data.students.map((s, i) => {
            if (q && !String(s.name).toLowerCase().includes(q) && !String(s.student_uid).toLowerCase().includes(q) && !String(s.roll).includes(q)) return '';
            return `<tr>
              <td><input style="width:105px;font-weight:700" value="${esc(s.student_uid)}" onchange="EduCoreStudentSuite.data.students[${i}].student_uid=this.value"></td>
              <td><input value="${esc(s.name)}" onchange="EduCoreStudentSuite.data.students[${i}].name=this.value"></td>
              <td><input type="number" style="width:65px" value="${s.roll}" onchange="EduCoreStudentSuite.data.students[${i}].roll=Number(this.value)"></td>
              <td><input style="width:58px" value="${esc(s.section)}" onchange="EduCoreStudentSuite.data.students[${i}].section=this.value"></td>
              <td><select style="width:88px" onchange="EduCoreStudentSuite.data.students[${i}].shift=this.value"><option ${s.shift==='Day'?'selected':''}>Day</option><option ${s.shift==='Morning'?'selected':''}>Morning</option></select></td>
              <td><input style="width:95px" value="${esc(s.group_name)}" onchange="EduCoreStudentSuite.data.students[${i}].group_name=this.value"></td>
              <td><input style="width:115px" value="${esc(s.guardian_phone)}" onchange="EduCoreStudentSuite.data.students[${i}].guardian_phone=this.value"></td>
              <td><select style="width:95px" onchange="EduCoreStudentSuite.data.students[${i}].status=this.value"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>`;
  },

  // 3. STUDENT PROFILE UPDATE
  renderProfileUpdate() {
    const { esc } = window.EC;
    const pq = this.profSearch.trim().toLowerCase();
    const allFiltered = this.data.students.filter(s => !pq || String(s.name).toLowerCase().includes(pq) || String(s.name_bn||'').toLowerCase().includes(pq) || String(s.student_uid).toLowerCase().includes(pq) || String(s.roll).includes(pq) || String(s.guardian_phone).includes(pq));

    if (this.profMode === 'edit') {
      const s = this.data.students.find(x => x.id === this.editId);
      if (!s) { this.profMode = 'list'; return this.renderProfileUpdate(); }
      const d = this.data;
      const classes = this.optList(d.masterClasses, [s.class_name, 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR']);
      const sections = this.optList(d.masterSections, [s.section, 'A', 'B', 'C']);
      const shifts = this.optList(d.masterShifts, [s.shift, 'Day', 'Morning']);
      const groups = this.optList(d.masterGroups, [s.group_name, 'GENERAL', 'Science', 'Business', 'Humanities']);
      const categories = this.optList(d.masterCategories, [s.category, 'General', 'Stipend', 'Freedom Fighter', 'Orphan']);
      const sessions = this.optList((d.sessions || []).map(x => x.session_name), [s.session_year, '2026', '2027']);
      const activePhoto = this.removeEditPhoto ? '' : (this.editPhoto || s.photo_url || '');

      return `
        ${this.banner('Edit Student', `স্টুডেন্ট ইনফরমেশন — ${s.name} (${s.student_uid})`, `<button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.profMode='list';EduCoreStudentSuite.scanStatus='';window.EC.renderApp()">Back to List</button><button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.editPhoto='';EduCoreStudentSuite.removeEditPhoto=false;EduCoreStudentSuite.scanStatus='';window.EC.renderApp()">Reset</button><button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('ssEditForm').requestSubmit()">Update Student</button>`)}
        <div class="ec-card">
          ${this.aiScanBox('ssEditForm', 'editDobBn')}

          <form id="ssEditForm" onsubmit="EduCoreStudentSuite.saveProfile(event,'${s.id}')">
            ${this.secHead('1', 'শিক্ষার্থীর ভর্তি বিবরণ (Student Admission Details)')}
            <div class="ec-grid">
              <div><label>শিক্ষার্থীর নাম * English</label><input name="name" value="${esc(s.name)}" required></div>
              <div><label>শিক্ষার্থীর নাম বাংলা</label><input name="nameBn" value="${esc(s.name_bn)}"></div>
              <div>
                <label>STUDENT ID *</label>
                <div style="display:flex;gap:6px">
                  <input id="ssEditUid" name="studentUid" value="${esc(s.student_uid)}" required style="font-weight:700">
                  <button type="button" class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.genEditUid('${esc(s.session_year||'2026')}')" title="নতুন অটো আইডি">${this.ico('refresh')}</button>
                </div>
              </div>
              <div><label>রেজিস্ট্রেশন নম্বর</label><input name="regNo" value="${esc(s.reg_no)}"></div>
              <div><label>মোবাইল * Mobile</label><input name="guardianPhone" value="${esc(s.guardian_phone)}" required></div>
              <div><label>ক্লাস * Class</label><select name="className">${classes.map(c => `<option value="${esc(c)}" ${s.class_name===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
              <div><label>গ্রুপ * Group</label><select name="groupName">${groups.map(g => `<option value="${esc(g)}" ${(s.group_name||'General')===g?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
              <div><label>শাখা Section</label><select name="section">${sections.map(sc => `<option value="${esc(sc)}" ${(s.section||'A')===sc?'selected':''}>${esc(sc)}</option>`).join('')}</select></div>
              <div><label>শিফট * Shift</label><select name="shift">${shifts.map(sh => `<option value="${esc(sh)}" ${(s.shift||'Day')===sh?'selected':''}>${esc(sh)}</option>`).join('')}</select></div>
              <div><label>রোল Roll *</label><input name="roll" type="number" value="${s.roll}" required></div>
              <div><label>ক্যাটাগরি Category</label><select name="category">${categories.map(ct => `<option value="${esc(ct)}" ${(s.category||'General')===ct?'selected':''}>${esc(ct)}</option>`).join('')}</select></div>
              <div><label>একাডেমিক বছর / Session</label><select name="sessionYear">${sessions.map(y => `<option value="${esc(y)}" ${(s.session_year||'2026')===y?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
              <div><label>জন্ম তারিখ English</label><input name="dob" type="date" value="${esc(s.dob)}" onchange="document.getElementById('editDobBn').value=EduCoreStudentSuite.enDateToBn(this.value)"></div>
              <div><label>জন্ম তারিখ বাংলা</label><input id="editDobBn" value="${esc(this.enDateToBn(s.dob))}" placeholder="জন্ম তারিখ"></div>
              <div><label>ভর্তির তারিখ Admission date</label><input name="admissionDate" type="date" value="${esc(s.admission_date)}"></div>
              <div><label>লিঙ্গ Gender</label><select name="gender"><option ${s.gender==='Male'?'selected':''}>Male</option><option ${s.gender==='Female'?'selected':''}>Female</option></select></div>
              <div><label>রক্তের গ্রুপ Blood group</label><input name="bloodGroup" value="${esc(s.blood_group||'N/A')}"></div>
              <div><label>ধর্ম Religion</label><input name="religion" value="${esc(s.religion||'Islam')}"></div>
              <div><label>জাতীয়তা Nationality</label><input name="nationality" value="${esc(s.nationality||'Bangladeshi')}"></div>
              <div><label>জন্ম নিবন্ধন / NID</label><input name="birthRegNo" value="${esc(s.birth_reg_no)}"></div>
              <div><label>Status</label><select name="status"><option ${s.status==='Active'?'selected':''}>Active</option><option ${s.status==='Transferred'?'selected':''}>Transferred</option><option ${s.status==='Withdrawn'?'selected':''}>Withdrawn</option></select></div>
            </div>

            <div style="margin:12px 0;padding:12px;border:1.5px dashed #94A3B8;border-radius:8px;background:#F8FAFC;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
              <div style="position:relative">
                <img src="${activePhoto || '/logo.svg'}" style="width:92px;height:102px;object-fit:cover;border:1px solid #CBD5E1;border-radius:6px;background:#FFF">
                ${activePhoto ? `<button type="button" onclick="EduCoreStudentSuite.editPhoto='';EduCoreStudentSuite.removeEditPhoto=true;window.EC.renderApp()" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#DC2626;color:#FFF;font-weight:700;cursor:pointer;font-size:12px">x</button>` : ''}
              </div>
              <div>
                <label>ছবি Student photo</label>
                <input type="file" accept="image/*" style="width:auto;background:#FFF" onchange="EduCoreStudentSuite.pickEditPhoto(event)">
              </div>
            </div>

            ${this.secHead('2', 'পিতা-মাতার বিবরণ (Father & Mother Details)')}
            <div class="ec-grid">
              <div><label>পিতার নাম * English</label><input name="fatherName" value="${esc(s.father_name)}"></div>
              <div><label>পিতার নাম বাংলা</label><input name="fatherNameBn" value="${esc(s.father_name_bn)}"></div>
              <div><label>পিতার মোবাইল</label><input name="fatherPhone" value="${esc(s.father_phone)}"></div>
              <div><label>পিতার NID</label><input name="fatherNid" value="${esc(s.father_nid)}"></div>
              <div><label>পিতার জন্ম তারিখ English</label><input name="fatherDob" type="date" value="${esc(s.father_dob)}"></div>
              <div><label>পিতার পেশা English</label><input name="fatherOccupation" value="${esc(s.father_occupation)}"></div>
              <div><label>পিতার পেশা বাংলা</label><input name="fatherOccupationBn" value="${esc(s.father_occupation_bn)}"></div>
              <div><label>পিতার আয় Monthly income</label><input name="fatherIncome" type="number" value="${s.father_income||0}"></div>
              <div><label>মাতার নাম * English</label><input name="motherName" value="${esc(s.mother_name)}"></div>
              <div><label>মাতার নাম বাংলা</label><input name="motherNameBn" value="${esc(s.mother_name_bn)}"></div>
              <div><label>মাতার মোবাইল</label><input name="motherPhone" value="${esc(s.mother_phone)}"></div>
              <div><label>মাতার NID</label><input name="motherNid" value="${esc(s.mother_nid)}"></div>
              <div><label>মাতার জন্ম তারিখ English</label><input name="motherDob" type="date" value="${esc(s.mother_dob)}"></div>
              <div><label>মাতার পেশা English</label><input name="motherOccupation" value="${esc(s.mother_occupation)}"></div>
              <div><label>মাতার পেশা বাংলা</label><input name="motherOccupationBn" value="${esc(s.mother_occupation_bn)}"></div>
              <div><label>মাতার আয় Monthly income</label><input name="motherIncome" type="number" value="${s.mother_income||0}"></div>
            </div>

            ${this.secHead('3', 'বর্তমান ও স্থায়ী ঠিকানা')}
            <div class="ec-grid">
              <div><label>গ্রাম বাংলা</label><input name="villageBn" value="${esc(s.village_bn)}"></div>
              <div><label>পোস্ট অফিস বাংলা</label><input name="postOfficeBn" value="${esc(s.post_office_bn)}"></div>
              <div><label>উপজেলা</label><input name="upazila" value="${esc(s.upazila)}"></div>
              <div><label>জেলা</label><input name="district" value="${esc(s.district)}"></div>
              <div><label>বর্তমান ঠিকানা</label><input name="presentAddress" value="${esc(s.present_address)}"></div>
              <div><label>স্থায়ী ঠিকানা</label><input name="permanentAddress" value="${esc(s.permanent_address)}"></div>
              <div><label>পূর্ববর্তী প্রতিষ্ঠান</label><input name="previousInstitution" value="${esc(s.previous_institution)}"></div>
            </div>
            <div style="margin-top:12px;display:flex;gap:10px">
              <button class="btn btn-primary" type="submit">Update Student</button>
              <button type="button" class="btn btn-outline" onclick="EduCoreStudentSuite.profMode='list';window.EC.renderApp()">Cancel</button>
            </div>
          </form>
        </div>`;
    }

    const shown = this.profLimit === 'All' ? allFiltered : allFiltered.slice(0, Number(this.profLimit || 100));
    return `
      ${this.banner('Student Profile Update', 'Find a student, then edit, view or print their profile', `<span class="badge badge-ok">${allFiltered.length} students loaded</span><button class="btn btn-primary btn-sm" onclick="goTab('ss_add')">+ Add New Student</button>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1">
            <select style="width:auto" onchange="EduCoreStudentSuite.profLimit=this.value;window.EC.renderApp()">
              <option value="50" ${this.profLimit==50?'selected':''}>50 rows</option>
              <option value="100" ${this.profLimit==100?'selected':''}>100 rows</option>
              <option value="200" ${this.profLimit==200?'selected':''}>200 rows</option>
              <option value="All" ${this.profLimit==='All'?'selected':''}>All rows</option>
            </select>
            <input style="max-width:300px" placeholder="Name, ID, roll, mobile..." value="${esc(this.profSearch)}" oninput="EduCoreStudentSuite.profSearch=this.value;window.EC.renderApp()">
          </div>
          <small style="color:var(--ec-muted)">Showing ${shown.length} of ${allFiltered.length}</small>
        </div>
        <div class="ec-table-wrap">
          <table>
            <thead><tr><th>SL</th><th>Student ID</th><th>Name</th><th>Class</th><th>Section</th><th>Group</th><th>Roll</th><th>Mobile</th><th>Blood</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${shown.map((s, idx) => `<tr>
                <td>${idx + 1}</td>
                <td><b>${esc(s.student_uid)}</b></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px">
                    <img src="${s.photo_url || '/logo.svg'}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid #CBD5E1;flex-shrink:0">
                    <div><b>${esc(s.name)}</b>${s.name_bn ? `<br><small style="color:var(--ec-muted)">${esc(s.name_bn)}</small>` : ''}</div>
                  </div>
                </td>
                <td>${esc(s.class_name)}</td>
                <td>${esc(s.section || '-')}</td>
                <td>${esc(s.group_name || '-')}</td>
                <td><b>${s.roll}</b></td>
                <td>${esc(s.guardian_phone)}</td>
                <td>${esc(s.blood_group || '-')}</td>
                <td><span class="badge ${s.status==='Active'?'badge-ok':'badge-warn'}">${esc(s.status || 'Active')}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button type="button" class="btn btn-outline btn-sm" title="Edit Student" onclick="EduCoreStudentSuite.openEdit('${s.id}')">${this.ico('edit')}</button>
                    <button type="button" class="btn btn-outline btn-sm" title="Print Profile" onclick="EduCoreStudentSuite.printSingleProfile('${s.id}')">${this.ico('print')}</button>
                    <button type="button" class="btn btn-danger btn-sm" title="Safe Delete / Archive" onclick="EduCoreStudentSuite.sendToSafeDelete('${s.id}')">${this.ico('ban')}</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--ec-muted);padding:20px">No students found matching your filter.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  // 4. EXCEL & PDF IMPORT (Exact Column Alignment + Auto Photo Crop + Preview)
  renderExcel() {
    const { esc } = window.EC, d = this.data;
    const classes = this.optList(d.masterClasses, ['SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'INTER 1ST YEAR', 'INTER 2ND YEAR']);
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027', '2028']);

    return `
      ${this.banner('Excel & PDF Student Import', 'Excel (.xlsx / .xls / .csv) বা ছবিসহ PDF তালিকা থেকে নির্ভুলভাবে প্রোফাইল ও ফটো ইম্পোর্ট', '<span class="badge badge-ok">Exact Column & Photo Sync</span>')}
      <div class="ec-card">
        <div class="ec-grid" style="align-items:end;margin-bottom:14px">
          <div>
            <label>Default Class (ফাইলে না থাকলে)</label>
            <select onchange="EduCoreStudentSuite.importDefClass=this.value">${classes.map(c => `<option value="${esc(c)}" ${this.importDefClass===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
          </div>
          <div>
            <label>Default Session (ফাইলে না থাকলে)</label>
            <select onchange="EduCoreStudentSuite.importDefSession=this.value">${sessions.map(y => `<option value="${esc(y)}" ${this.importDefSession===y?'selected':''}>${esc(y)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="chk" style="margin-bottom:8px">
              <input type="checkbox" ${this.importUpdateExisting?'checked':''} onchange="EduCoreStudentSuite.importUpdateExisting=this.checked">
              <span>বিদ্যমান SID থাকলে তথ্য ও ফটো আপডেট করুন</span>
            </label>
            <label class="chk" style="margin-bottom:4px">
              <input type="checkbox" ${this.importAutoSave?'checked':''} onchange="EduCoreStudentSuite.importAutoSave=this.checked">
              <span>প্রিভিউ ছাড়াই সরাসরি সেভ করুন</span>
            </label>
          </div>
          <div>
            <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadCsvTemplate()">Download Excel Template (.csv)</button>
          </div>
        </div>

        <div style="border:1.5px dashed #64748B;border-radius:8px;padding:22px;text-align:center;background:#F8FAFC;margin-bottom:14px">
          <div style="font-size:14.5px;font-weight:700;color:#0B1F3A;margin-bottom:6px">
            ${this.ico('upload')} &nbsp;${this.importBusy ? 'ফাইল পড়া ও ছবি ক্রপ হচ্ছে, অপেক্ষা করুন...' : 'Excel (.xlsx, .xls, .csv) অথবা PDF ফাইল নির্বাচন করুন'}
          </div>
          <div style="font-size:12.5px;color:#475569;margin-bottom:12px">SID, Name, Class, Section, Roll, Mobile, Father, Mother এবং PDF-এর Photo কলাম অটোমেটিক আলাদা হবে।</div>
          <input type="file" accept=".xlsx,.xls,.csv,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" style="width:auto;background:#FFF" ${this.importBusy?'disabled':''} onchange="EduCoreStudentSuite.handleSmartImportFile(event)">
        </div>

        ${this.importSummary ? `<div class="ec-card" style="background:${this.importIsErr?'#FEF2F2':'#ECFDF5'};border-color:${this.importIsErr?'#FECACA':'#A7F3D0'};color:${this.importIsErr?'#991B1B':'#065F46'};font-weight:600">${esc(this.importSummary)}</div>` : ''}

        ${this.csvPreview.length ? `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <b>Preview (${this.csvPreview.length} students • ${this.csvPreview.filter(x=>x.photoUrl).length} photos extracted)</b>
            <div style="display:flex;gap:8px">
              <button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.csvPreview=[];window.EC.renderApp()">Clear</button>
              <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.uploadParsedCsv('pdf')">Confirm & Save ${this.csvPreview.length} Students</button>
            </div>
          </div>
          <div class="ec-table-wrap" style="margin-bottom:10px"><table><thead><tr><th>SL</th><th>Photo</th><th>SID</th><th>Name</th><th>Class</th><th>Sec</th><th>Roll</th><th>Mobile</th><th>Father</th><th>Mother</th></tr></thead><tbody>
            ${this.csvPreview.slice(0, 120).map((r, i) => `<tr>
              <td>${i + 1}</td>
              <td><img src="${r.photoUrl || '/logo.svg'}" style="width:32px;height:36px;object-fit:cover;border-radius:4px;border:1px solid #CBD5E1"></td>
              <td><input style="width:100px;font-weight:700" value="${esc(r.studentUid)}" onchange="EduCoreStudentSuite.csvPreview[${i}].studentUid=this.value"></td>
              <td><input style="min-width:140px" value="${esc(r.name)}" onchange="EduCoreStudentSuite.csvPreview[${i}].name=this.value"></td>
              <td><input style="width:80px" value="${esc(r.className)}" onchange="EduCoreStudentSuite.csvPreview[${i}].className=this.value"></td>
              <td><input style="width:48px" value="${esc(r.section)}" onchange="EduCoreStudentSuite.csvPreview[${i}].section=this.value"></td>
              <td><input type="number" style="width:55px" value="${r.roll}" onchange="EduCoreStudentSuite.csvPreview[${i}].roll=Number(this.value)"></td>
              <td><input style="width:115px" value="${esc(r.guardianPhone)}" onchange="EduCoreStudentSuite.csvPreview[${i}].guardianPhone=this.value"></td>
              <td>${esc(r.fatherName)}</td>
              <td>${esc(r.motherName)}</td>
            </tr>`).join('')}
          </tbody></table></div>` : ''}
      </div>`;
  },

  // 5. UPLOAD PHOTO
  renderPhotos() {
    const { esc } = window.EC, list = this.data.students;
    return `
      ${this.banner('Upload Student Photo', 'Tap Choose File on any student to upload or snap a compressed photo')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-grid">
        ${list.map(s => `<div class="ec-card" style="text-align:center">
          <img src="${s.photo_url || '/logo.svg'}" style="width:82px;height:95px;object-fit:cover;border:1px solid #CBD5E1;border-radius:6px;margin-bottom:8px">
          <div><b>${esc(s.name)}</b></div>
          <small style="color:var(--ec-muted)">${esc(s.student_uid)} • ${esc(s.class_name)} • Roll ${s.roll}</small>
          <input type="file" accept="image/*" style="margin-top:8px;font-size:11px" onchange="EduCoreStudentSuite.uploadRowPhoto(event,'${s.id}')">
        </div>`).join('')}
      </div>`;
  },

  // 6. MIGRATE STUDENT
  renderMigrate() {
    const d = this.data, list = d.students, { esc } = window.EC;
    const sessions = this.optList((d.sessions || []).map(x => x.session_name), ['2026', '2027', '2028']);
    return `
      ${this.banner('Migrate / Promote Students', 'প্রমোশনের আগে অটো ব্যাকআপ সংরক্ষিত হয় যাতে কোনো তথ্য না হারায়')}
      ${this.filterBar('EduCoreStudentSuite.reloadList()')}
      <div class="ec-card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div><label>Target Class</label><input id="migCls" value="SEVEN"></div>
        <div><label>Target Section</label><input id="migSec" value="A"></div>
        <div><label>New Academic Year</label><select id="migSes">${sessions.map(y => `<option value="${esc(y)}" ${y==='2027'?'selected':''}>${esc(y)}</option>`).join('')}</select></div>
        <button class="btn btn-primary" onclick="EduCoreStudentSuite.runMigrate()">Migrate Selected (${this.pickedIds.length})</button>
      </div>
      ${this.pickTable(list)}`;
  },

  // 7. PROTECTED SAFE DELETE + SCHOOL TRASH + AUTO BACKUP VAULT
  renderDelete() {
    const d = this.data, list = d.students, delList = d.deletedStudents || [], backups = d.autoBackups || [], { esc } = window.EC;
    const tabs = [
      ['delete', `Protected Safe Delete (${list.length})`],
      ['trash', `Trash / Recovery Vault (${delList.length})`],
      ['backup', `Auto Backup History (${backups.length})`]
    ];

    let inner = '';
    if (this.delTab === 'delete') {
      inner = `
        ${this.filterBar('EduCoreStudentSuite.reloadList()')}
        <div class="ec-card" style="border-left:4px solid #B91C1C;background:#FFFDFD">
          <h4 style="color:#991B1B;margin-bottom:6px">নিরাপদ ডিলিট সিস্টেম (দুই ধাপ নিরাপত্তা)</h4>
          <p style="font-size:12.5px;color:#526075;margin-bottom:12px">ভুল করে কোনো শিক্ষার্থী যেন ডিলিট না হয়, সেজন্য কারণ লেখা এবং কনফার্মেশন বক্সে <b>DELETE</b> লেখা বাধ্যতামূলক। ডিলিট করার আগে অটো ব্যাকআপ নেওয়া হবে এবং তথ্য Trash ভল্টে সংরক্ষিত থাকবে।</p>
          <form onsubmit="EduCoreStudentSuite.runBulkDelete(event)" class="ec-grid" style="align-items:end;margin-bottom:0">
            <div><label>Delete Reason (কারণ) *</label><input id="delReason" required placeholder="যেমন: ভুল এন্ট্রি / ভর্তি বাতিল"></div>
            <div><label>Type "DELETE" to Confirm *</label><input id="delConfirm" required placeholder="DELETE"></div>
            <div><button type="submit" class="btn btn-danger" style="width:100%">Archive Selected (${this.pickedIds.length})</button></div>
          </form>
        </div>
        ${this.pickTable(list)}`;
    } else if (this.delTab === 'trash') {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>School Recovery Trash Vault</h3><small style="color:var(--ec-muted)">ডিলিটকৃত শিক্ষার্থীদের ১ ক্লিকে পুনরায় Active তালিকায় ফিরিয়ে আনুন।</small></div>
            <button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreBulk()">Restore Selected (${this.trashIds.length})</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAllTrash(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Roll</th><th>Reason</th><th>Deleted By</th><th>Action</th></tr></thead><tbody>
            ${delList.map(s => `<tr>
              <td><input type="checkbox" style="width:auto" ${this.trashIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOneTrash('${s.id}',this.checked)"></td>
              <td><b>${esc(s.student_uid)}</b></td>
              <td>${esc(s.name)}</td>
              <td>${esc(s.class_name)} (${esc(s.section)}) #${s.roll}</td>
              <td><span class="badge badge-warn">${esc(s.delete_reason || 'Archived')}</span></td>
              <td>${esc(s.deleted_by || '-')}<br><small style="color:var(--ec-muted)">${esc((s.deleted_at||'').slice(0,10))}</small></td>
              <td><button class="btn btn-success btn-sm" onclick="EduCoreStudentSuite.restoreOne('${s.id}')">Restore</button></td>
            </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:18px">Trash ভল্ট খালি — কোনো ডিলিটকৃত শিক্ষার্থী নেই।</td></tr>'}
          </tbody></table></div>
        </div>`;
    } else {
      inner = `
        <div class="ec-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div><h3>Automatic Student Backups</h3><small style="color:var(--ec-muted)">সিস্টেম প্রতিদিন স্বয়ংক্রিয়ভাবে এবং ডিলিট/মাইগ্রেশনের আগে ব্যাকআপ রাখে (সর্বশেষ ২০টি স্ন্যাপশট)।</small></div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreStudentSuite.takeBackupNow()">+ Take Backup Now</button>
          </div>
          <div class="ec-table-wrap"><table><thead><tr><th>Date</th><th>Trigger</th><th>Total Records</th><th>Created By</th><th>Download</th></tr></thead><tbody>
            ${backups.map(b => `<tr>
              <td><b>${esc(b.backup_date)}</b></td>
              <td><span class="badge badge-ok">${esc(b.trigger_type)}</span></td>
              <td>${b.student_count} students</td>
              <td>${esc(b.created_by || 'System')}</td>
              <td><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.downloadAutoBackup('${b.id}','${esc(b.backup_date)}')">Download JSON</button></td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ec-muted);padding:18px">No backup snapshots yet.</td></tr>'}
          </tbody></table></div>
        </div>`;
    }

    return `
      ${this.banner('Data Protection, Safe Delete & Auto Backup', 'কোনো ডেটা স্থায়ীভাবে নষ্ট হবে না — স্কুল থেকেই রিস্টোর ও অটো ব্যাকআপ ডাউনলোড করা যাবে', `<span class="badge badge-warn">${delList.length} in Trash • ${backups.length} Backups</span>`)}
      <div class="ec-card" style="padding:12px 16px">
        <div class="tabs-bar" style="margin-bottom:0;border-bottom:none;padding-bottom:0">
          ${tabs.map(([k, lbl]) => `<button class="btn btn-sm ${this.delTab===k?'btn-primary':'btn-outline'}" onclick="EduCoreStudentSuite.delTab='${k}';window.EC.renderApp()">${lbl}</button>`).join('')}
        </div>
      </div>
      ${inner}`;
  },

  pickTable(list) {
    const { esc } = window.EC;
    return `<div class="ec-table-wrap"><table><thead><tr><th><input type="checkbox" style="width:auto" onchange="EduCoreStudentSuite.toggleAll(this.checked)"></th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Roll</th><th>Session</th><th>Mobile</th></tr></thead><tbody>
      ${list.map(s => `<tr><td><input type="checkbox" style="width:auto" ${this.pickedIds.includes(s.id)?'checked':''} onchange="EduCoreStudentSuite.toggleOne('${s.id}',this.checked)"></td><td><b>${esc(s.student_uid)}</b></td><td>${esc(s.name)}</td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${s.roll}</td><td>${esc(s.session_year||'2026')}</td><td>${esc(s.guardian_phone)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ec-muted);padding:16px">No students match filter.</td></tr>'}
    </tbody></table></div>`;
  },

  // 8. ALL 16 STUDENT REPORTS
  renderReportShell(tab) {
    const { esc } = window.EC, r = this.rep, stds = r.students, t = r.tenant;
    const titles = {
      ss_rep_details:'Student Details Report', ss_rep_short:'Student Short List', ss_rep_photo:'Student List with Photo',
      ss_rep_esif:'e-SIF List (Education Board)', ss_rep_profile:'Student Profile Print', ss_rep_idcard:'Student ID Card Generator',
      ss_rep_religion:'Religion Wise Student Summary', ss_rep_adm:'Admission Summary', ss_rep_clstotal:'Class Section Student Total',
      ss_rep_category:'Category Wise Student Report', ss_rep_age:'Age Wise Student Report', ss_rep_income:'Monthly Income Wise Report',
      ss_rep_prottoyon:'প্রত্যয়নপত্র (Prottoyon Potro)', ss_rep_tc:'Transfer Certificate (TC)', ss_rep_testimonial:'Testimonial (প্রশংসাপত্র)', ss_rep_tclist:'Transfer Certificate List'
    };
    const hdr = `<div style="text-align:center;border-bottom:2px solid #0B1F3A;padding-bottom:8px;margin-bottom:12px"><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} | ${esc(t.address||'')} | ${titles[tab]}</small></div>`;

    let body = '';
    if (tab === 'ss_rep_details') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Father / Mother</th><th>Class/Sec</th><th>DOB / Blood</th><th>Mobile</th><th>Address</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b><br><small>${esc(s.name_bn)}</small></td><td>${esc(s.father_name)}<br><small>${esc(s.mother_name)}</small></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.dob)} / ${esc(s.blood_group)}</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.present_address)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_short') body = hdr + `<table><thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Class/Sec</th><th>Mobile</th><th>Blood</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${s.roll}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)} (${esc(s.section)})</td><td>${esc(s.guardian_phone)}</td><td>${esc(s.blood_group)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_photo') body = hdr + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${stds.map(s=>`<div style="border:1px solid #CBD5E1;padding:10px;text-align:center;border-radius:6px"><img src="${s.photo_url||'/logo.svg'}" style="width:70px;height:80px;object-fit:cover;border-radius:4px"><div style="margin-top:6px"><b>${esc(s.name)}</b></div><small>Roll: ${s.roll} | ${esc(s.class_name)}</small></div>`).join('')}</div>`;
    else if (tab === 'ss_rep_esif') body = hdr + `<div style="margin-bottom:8px"><button class="btn btn-outline btn-sm" onclick="EduCoreStudentSuite.exportEsifCsv()">Export e-SIF CSV</button></div><table><thead><tr><th>SL</th><th>Reg No</th><th>Student Name</th><th>Father</th><th>Mother</th><th>DOB</th><th>Gender</th><th>Religion</th><th>Group</th></tr></thead><tbody>${stds.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.reg_no||s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.father_name)}</td><td>${esc(s.mother_name)}</td><td>${esc(s.dob)}</td><td>${esc(s.gender)}</td><td>${esc(s.religion)}</td><td>${esc(s.group_name)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_profile') body = hdr + stds.slice(0, 30).map(s=>`<div style="border:1px solid #0B1F3A;padding:14px;margin-bottom:12px;page-break-inside:avoid;display:flex;justify-content:space-between;gap:12px"><div><h3>${esc(s.name)} (${esc(s.name_bn)})</h3><p><b>ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll}</p><p><b>Father:</b> ${esc(s.father_name)} | <b>Mother:</b> ${esc(s.mother_name)}</p><p><b>DOB:</b> ${esc(s.dob)} | <b>Religion:</b> ${esc(s.religion)} | <b>Mobile:</b> ${esc(s.guardian_phone)}</p><p><b>Address:</b> ${esc(s.present_address)}</p></div><img src="${s.photo_url||'/logo.svg'}" style="width:85px;height:100px;object-fit:cover;border:1px solid #CBD5E1"></div>`).join('');
    else if (tab === 'ss_rep_idcard') body = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px">${stds.slice(0, 40).map(s=>{const qr=`https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(t.name+'|'+s.student_uid)}`;return `<div style="border:2px solid #0B1F3A;border-radius:8px;padding:12px;text-align:center;page-break-inside:avoid"><div style="background:#0B1F3A;color:#fff;padding:6px;border-radius:4px;font-size:12px"><b>${esc(t.name)}</b></div><img src="${s.photo_url||'/logo.svg'}" style="width:65px;height:75px;object-fit:cover;margin:8px auto;border:1px solid #CBD5E1;display:block"><b>${esc(s.name)}</b><div style="font-size:12px">ID: ${esc(s.student_uid)} | Roll: ${s.roll}</div><div style="font-size:12px">${esc(s.class_name)} (${esc(s.section)}) • Blood: ${esc(s.blood_group)}</div><img src="${qr}" style="width:58px;margin-top:6px"></div>`;}).join('')}</div>`;
    else if (tab === 'ss_rep_religion') body = hdr + `<table><thead><tr><th>Religion</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.religionSummary.map(x=>`<tr><td><b>${esc(x.religion)}</b></td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_adm') body = hdr + `<table><thead><tr><th>Admission Date</th><th>ID</th><th>Student Name</th><th>Class</th><th>Previous School</th></tr></thead><tbody>${stds.map(s=>`<tr><td>${esc(s.admission_date||s.created_at?.slice(0,10))}</td><td>${esc(s.student_uid)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.class_name)}</td><td>${esc(s.previous_institution)}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_clstotal') body = hdr + `<table><thead><tr><th>Class</th><th>Section</th><th>Boys</th><th>Girls</th><th>Total</th></tr></thead><tbody>${r.classSectionTotal.map(x=>`<tr><td><b>${esc(x.cls)}</b></td><td>${esc(x.sec)}</td><td>${x.boys}</td><td>${x.girls}</td><td><b>${x.total}</b></td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_category') body = hdr + `<table><thead><tr><th>Category / Quota</th><th>Total Students</th></tr></thead><tbody>${r.categorySummary.map(x=>`<tr><td><b>${esc(x.category)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_age') body = hdr + `<table><thead><tr><th>Age Bracket</th><th>Total Students</th></tr></thead><tbody>${r.ageSummary.map(x=>`<tr><td><b>${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_income') body = hdr + `<table><thead><tr><th>Guardian Monthly Income (BDT)</th><th>Student Count</th></tr></thead><tbody>${r.incomeSummary.map(x=>`<tr><td><b>৳ ${esc(x.bracket)}</b></td><td>${x.count}</td></tr>`).join('')}</tbody></table>`;
    else if (tab === 'ss_rep_tclist') body = hdr + `<table><thead><tr><th>Cert Code</th><th>Student</th><th>Class</th><th>Roll</th><th>Issue Date</th><th>Verify</th></tr></thead><tbody>${r.tcList.map(x=>`<tr><td><b>${esc(x.cert_code)}</b></td><td>${esc(x.student_name)}</td><td>${esc(x.class_name)}</td><td>${x.roll}</td><td>${esc(x.issue_date)}</td><td><a target="_blank" href="/verify/${esc(x.cert_code)}">Verify</a></td></tr>`).join('') || '<tr><td colspan="6">No TCs issued yet.</td></tr>'}</tbody></table>`;
    else {
      const docType = tab === 'ss_rep_tc' ? 'Transfer Certificate' : tab === 'ss_rep_testimonial' ? 'Testimonial' : 'Prottoyon Potro';
      return `
        ${this.banner(titles[tab], 'Generate, Save to Registry & Print with QR Code')}
        <div class="ec-card"><form onsubmit="EduCoreStudentSuite.issueAndPrintDoc(event,'${docType}')"><div class="ec-grid">
          <div><label>Student</label><select name="studentId">${stds.map(s=>`<option value="${s.id}">#${s.roll} ${esc(s.name)} (${esc(s.class_name)})</option>`).join('')}</select></div>
          ${tab==='ss_rep_testimonial'?`<div><label>Board Roll</label><input name="boardRoll"></div><div><label>Board Reg</label><input name="boardReg"></div><div><label>GPA</label><input name="gpa" placeholder="5.00"></div>`:`<div><label>Reason / Remarks</label><input name="reason" value="অধ্যয়নরত নিয়মিত শিক্ষার্থী / Good Moral Character"></div>`}
        </div><button class="btn btn-primary" type="submit">Issue & Print ${docType}</button></form></div>`;
    }

    return `
      ${this.banner(titles[tab], 'Real-time Institutional Student Analytics & Reports', `<span class="badge badge-ok">${stds.length} students</span>`)}
      ${this.filterBar('EduCoreStudentSuite.reloadReports()')}
      <div class="ec-card">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn btn-primary btn-sm" onclick="window.print()">Print / Save PDF</button></div>
        <div id="printZone">${body}</div>
      </div>`;
  },

  // AI Scan & Auto-Fill Handler (Single Document)
  async scanAndAutoFill(e, formId, dobBnId) {
    const file = e.target.files?.[0];
    if (!file) return;
    this.scanBusy = true;
    this.scanIsErr = false;
    this.scanStatus = 'ডকুমেন্ট প্রসেস হচ্ছে...';
    window.EC.renderApp();

    try {
      let payload = { mode: 'single', fileName: file.name };
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pdfRes = await this.extractPdfStructured(file, false);
        payload = { ...payload, rawText: pdfRes.rawText, imageDataUrl: pdfRes.imageDataUrl, pdfBase64: pdfRes.pdfBase64 };
      } else {
        payload.imageDataUrl = await this.compressScanImage(file);
      }

      const res = await window.EC.api('/api/ai/extract-student', { method: 'POST', body: JSON.stringify(payload) });
      const st = res.student || {};
      this.scanBusy = false;
      this.scanStatus = `${res.engine || 'Extractor'} থেকে তথ্য পাওয়া গেছে — নিচের ঘরগুলো অটো-ফিল করা হয়েছে।`;
      window.EC.renderApp();

      setTimeout(() => {
        const form = document.getElementById(formId);
        if (!form) return;
        let filled = 0;
        for (const [k, rawVal] of Object.entries(st)) {
          const val = String(rawVal ?? '').trim();
          if (!val || this.isDashOrEmpty(val)) continue;
          const el = form.querySelector(`[name="${k}"]`);
          if (!el) continue;
          if (el.tagName === 'SELECT') {
            const match = Array.from(el.options).find(o => o.value.toLowerCase() === val.toLowerCase() || o.text.toLowerCase() === val.toLowerCase());
            if (match) { el.value = match.value; el.style.borderColor = '#10B981'; filled++; }
          } else if (el.type === 'date') {
            const norm = this.normalizeDateStr(val);
            if (norm) { el.value = norm; el.style.borderColor = '#10B981'; filled++; }
          } else {
            el.value = val;
            el.style.borderColor = '#10B981';
            filled++;
          }
        }
        const dobEl = form.querySelector('[name="dob"]');
        const dobBnEl = document.getElementById(dobBnId);
        if (dobEl && dobEl.value && dobBnEl) dobBnEl.value = this.enDateToBn(dobEl.value);
        if (st.sessionYear && formId === 'ssAddForm') this.onSessionChange(st.sessionYear);
        this.toast(`${filled}টি তথ্য অটো-ফিল হয়েছে!`);
      }, 60);
    } catch (err) {
      this.scanBusy = false;
      this.scanIsErr = true;
      this.scanStatus = err.message;
      this.toast(err.message, 'err');
      window.EC.renderApp();
    }
  },

  // Exact Excel & PDF Bulk Import Handler
  async handleSmartImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    this.importBusy = true;
    this.importIsErr = false;
    this.importSummary = '';
    window.EC.renderApp();

    try {
      const lower = file.name.toLowerCase();
      let rows = [];
      let source = 'excel';

      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        source = 'pdf';
        const pdfRes = await this.extractPdfStructured(file, true);
        rows = pdfRes.structuredRows || [];
        if (!rows.length) {
          const aiRes = await window.EC.api('/api/ai/extract-student', {
            method: 'POST',
            body: JSON.stringify({ mode: 'bulk', rawText: pdfRes.rawText, imageDataUrl: pdfRes.imageDataUrl, pdfBase64: pdfRes.pdfBase64, fileName: file.name })
          });
          rows = (aiRes.students || []).map(r => this.mapExcelRow(r));
        }
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const XLSX = await this.ensureXLSX();
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
        rows = jsonRows.map(r => this.mapExcelRow(r)).filter(r => r.name || r.nameBn);
      } else {
        const txt = await file.text();
        const lines = txt.trim().split(/\r?\n/).filter(Boolean);
        if (lines.length >= 2) {
          const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());
          rows = lines.slice(1).map(l => {
            const cells = l.split(',').map(c => c.replace(/^"|"$/g, '').trim());
            const obj = {};
            headers.forEach((h, i) => { obj[h] = cells[i] || ''; });
            return this.mapExcelRow(obj);
          }).filter(r => r.name || r.nameBn);
        }
      }

      if (!rows.length) {
        throw new Error('ফাইল থেকে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।');
      }

      // Generate exact Auto Student IDs for rows missing SID so user sees them in preview
      this.assignPreviewAutoIds(rows);

      if (this.importAutoSave) {
        const res = await window.EC.api('/api/student-suite/upload-excel', {
          method: 'POST',
          body: JSON.stringify({ rows, source, updateExisting: this.importUpdateExisting })
        });
        this.csvPreview = [];
        this.importSummary = `সফল: নতুন যুক্ত হয়েছে ${res.imported} জন, আপডেট হয়েছে ${res.updated || 0} জন${res.skipped ? `, বাদ গেছে ${res.skipped} জন` : ''}।`;
        this.toast(`সম্পন্ন! নতুন ${res.imported}, আপডেট ${res.updated || 0}`);
        await this.loadList();
      } else {
        this.csvPreview = rows;
        const photoCnt = rows.filter(x => x.photoUrl).length;
        this.importSummary = `${rows.length} জন শিক্ষার্থী এবং ${photoCnt}টি ছবি আলাদা করা হয়েছে। নিচে যাচাই করে "Confirm & Save" বাটনে ক্লিক করুন।`;
      }
    } catch (err) {
      this.importIsErr = true;
      this.toast(err.message, 'err');
      this.importSummary = err.message;
    } finally {
      this.importBusy = false;
      window.EC.renderApp();
    }
  },

  // Helpers & Actions
  openEdit(id) {
    this.editId = id;
    this.editPhoto = '';
    this.removeEditPhoto = false;
    this.scanStatus = '';
    this.profMode = 'edit';
    window.EC.renderApp();
  },
  printSingleProfile(id) {
    const s = this.data.students.find(x => x.id === id), t = this.data.tenant, { esc } = window.EC;
    if (!s) return;
    window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:720px;margin:auto;padding:24px">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0B1F3A;padding-bottom:10px;margin-bottom:14px">
        <div><h2 style="margin:0">${esc(t.name)}</h2><small>EIIN: ${esc(t.eiin)} | ${esc(t.address||'')}</small></div>
        <img src="${s.photo_url||'/logo.svg'}" style="width:76px;height:88px;object-fit:cover;border:1px solid #CBD5E1;border-radius:4px">
      </div>
      <h3 style="margin-bottom:10px">${esc(s.name)} ${s.name_bn ? `(${esc(s.name_bn)})` : ''}</h3>
      <p><b>Student ID:</b> ${esc(s.student_uid)} | <b>Class:</b> ${esc(s.class_name)} (${esc(s.section)}) | <b>Roll:</b> ${s.roll} | <b>Session:</b> ${esc(s.session_year)}</p>
      <p><b>DOB:</b> ${esc(s.dob||'-')} | <b>Gender:</b> ${esc(s.gender)} | <b>Blood:</b> ${esc(s.blood_group)} | <b>Religion:</b> ${esc(s.religion)}</p>
      <p><b>Father:</b> ${esc(s.father_name)} ${s.father_name_bn?`(${esc(s.father_name_bn)})`:''} | <b>Mother:</b> ${esc(s.mother_name)} ${s.mother_name_bn?`(${esc(s.mother_name_bn)})`:''}</p>
      <p><b>Guardian Mobile:</b> ${esc(s.guardian_phone)} | <b>Address:</b> ${esc(s.present_address)}</p>
    </div>`;
    window.EC.renderApp();
  },
  sendToSafeDelete(id) {
    this.pickedIds = [id];
    this.delTab = 'delete';
    window.EC.S.tab = 'ss_delete';
    window.EC.renderApp();
  },
  async genEditUid(ses) {
    try {
      const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses));
      const inp = document.getElementById('ssEditUid');
      if (inp) inp.value = r.nextId;
    } catch (e) { this.toast(e.message, 'err'); }
  },
  compressPhoto(file) {
    return new Promise((resolve) => {
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(200 / img.width, 230 / img.height, 1);
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.76));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  },
  async pickAddPhoto(e) { const f = e.target.files[0]; if (!f) return; this.addPhoto = await this.compressPhoto(f); window.EC.renderApp(); },
  async pickEditPhoto(e) { const f = e.target.files[0]; if (!f) return; this.editPhoto = await this.compressPhoto(f); this.removeEditPhoto = false; window.EC.renderApp(); },
  async uploadRowPhoto(e, id) { const f = e.target.files[0]; if (!f) return; const photoUrl = await this.compressPhoto(f); await window.EC.api('/api/student-suite/photo/' + id, { method: 'PATCH', body: JSON.stringify({ photoUrl }) }); this.toast('Photo updated!'); await this.loadList(); window.EC.renderApp(); },
  async reloadList() { await this.loadList(); window.EC.renderApp(); },
  async reloadReports() { await this.loadReports(); window.EC.renderApp(); },

  async onSessionChange(val) {
    this.selectedSession = val;
    await this.refreshNextId();
  },
  async refreshNextId() {
    try {
      const ses = this.selectedSession || document.getElementById('ssAddSession')?.value || String(new Date().getFullYear());
      const r = await window.EC.api('/api/student-suite/next-id?session=' + encodeURIComponent(ses));
      this.draftUid = r.nextId;
      const inp = document.getElementById('ssAddUid');
      if (inp) inp.value = r.nextId;
    } catch (e) { this.toast(e.message, 'err'); }
  },
  async createNewYear(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const r = await window.EC.api('/api/student-suite/sessions', {
        method: 'POST',
        body: JSON.stringify({ sessionName: fd.get('sessionName'), makeCurrent: fd.has('makeCurrent') })
      });
      this.selectedSession = r.sessionName;
      this.draftUid = r.nextId;
      this.showYearBox = false;
      this.toast(`নতুন সেশন ${r.sessionName} যুক্ত হয়েছে! ID: ${r.nextId}`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },

  async saveNewStudent(e) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.addPhoto };
    try {
      const r = await window.EC.api('/api/student-suite/add', { method: 'POST', body: JSON.stringify(body) });
      this.addPhoto = '';
      this.draftUid = '';
      this.scanStatus = '';
      this.toast(`শিক্ষার্থী যুক্ত হয়েছে! Student ID: ${r.uid}`);
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveBasicBulk() {
    try {
      await window.EC.api('/api/student-suite/bulk-basic-update', { method: 'POST', body: JSON.stringify({ rows: this.data.students }) });
      this.toast('সকল তথ্য আপডেট হয়েছে!');
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async saveProfile(e, id) {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.target)), photoUrl: this.editPhoto };
    try {
      await window.EC.api('/api/student-suite/profile/' + id, { method: 'PATCH', body: JSON.stringify(body) });
      this.editPhoto = '';
      this.removeEditPhoto = false;
      this.scanStatus = '';
      this.profMode = 'list';
      this.toast('শিক্ষার্থীর প্রোফাইল আপডেট হয়েছে!');
      await this.loadList();
      window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  downloadCsvTemplate() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFFSID,Name,Name_BN,Class,Section,Shift,Group,Roll,Session,Gender,Religion,Category,Mobile,Father,Mother,DOB,Blood,Birth_Reg,Address\n2027001,Md. Karim,মোঃ করিম,SIX,B,Day,GENERAL,1,2027,Male,Islam,General,01711000000,Abdul Awal,Salma Begum,2014-05-10,B+,20141234567890123,Dhaka'], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'student-import-template.csv'; a.click();
  },
  async uploadParsedCsv(source = 'excel') {
    try {
      const r = await window.EC.api('/api/student-suite/upload-excel', {
        method: 'POST',
        body: JSON.stringify({ rows: this.csvPreview, source, updateExisting: this.importUpdateExisting })
      });
      this.csvPreview = [];
      this.importIsErr = false;
      this.importSummary = `সম্পন্ন: নতুন যুক্ত ${r.imported} জন, আপডেট ${r.updated || 0} জন।`;
      this.toast(`সম্পন্ন! নতুন ${r.imported}, আপডেট ${r.updated || 0}`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  toggleAll(ck) { this.pickedIds = ck ? this.data.students.map(s => s.id) : []; window.EC.renderApp(); },
  toggleOne(id, ck) { if (ck && !this.pickedIds.includes(id)) this.pickedIds.push(id); if (!ck) this.pickedIds = this.pickedIds.filter(x => x !== id); window.EC.renderApp(); },
  toggleAllTrash(ck) { this.trashIds = ck ? (this.data.deletedStudents || []).map(s => s.id) : []; window.EC.renderApp(); },
  toggleOneTrash(id, ck) { if (ck && !this.trashIds.includes(id)) this.trashIds.push(id); if (!ck) this.trashIds = this.trashIds.filter(x => x !== id); window.EC.renderApp(); },

  async runMigrate() {
    try {
      await window.EC.api('/api/student-suite/migrate', { method: 'POST', body: JSON.stringify({ studentIds: this.pickedIds, toClass: document.getElementById('migCls').value, toSection: document.getElementById('migSec').value, toSession: document.getElementById('migSes').value }) });
      this.pickedIds = [];
      this.toast('সফলভাবে মাইগ্রেশন সম্পন্ন হয়েছে!');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async runBulkDelete(e) {
    e.preventDefault();
    const reason = document.getElementById('delReason').value.trim();
    const confirmText = document.getElementById('delConfirm').value.trim();
    try {
      const r = await window.EC.api('/api/student-suite/delete-bulk', {
        method: 'POST',
        body: JSON.stringify({ studentIds: this.pickedIds, reason, confirmText })
      });
      this.pickedIds = [];
      this.toast(`${r.deleted} জন শিক্ষার্থী নিরাপদে Trash ভল্টে সরানো হয়েছে!`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreOne(id) {
    try {
      await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: [id] }) });
      this.toast('শিক্ষার্থী পুনরায় ফিরিয়ে আনা হয়েছে!');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async restoreBulk() {
    if (!this.trashIds.length) return this.toast('পুনরুদ্ধারের জন্য শিক্ষার্থী নির্বাচন করুন', 'err');
    try {
      const r = await window.EC.api('/api/student-suite/restore', { method: 'POST', body: JSON.stringify({ studentIds: this.trashIds }) });
      this.trashIds = [];
      this.toast(`${r.restored} জন শিক্ষার্থী ফিরিয়ে আনা হয়েছে!`);
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async takeBackupNow() {
    try {
      await window.EC.api('/api/student-suite/backup-now', { method: 'POST' });
      this.toast('নতুন ব্যাকআপ স্ন্যাপশট সংরক্ষিত হয়েছে!');
      await this.loadList(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  },
  async downloadAutoBackup(id, dt) {
    try {
      const data = await window.EC.api('/api/student-suite/backup-download/' + id);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `educore-students-backup-${dt}.json`;
      a.click();
      this.toast('ব্যাকআপ ফাইল ডাউনলোড হয়েছে!');
    } catch (err) { this.toast(err.message, 'err'); }
  },

  exportEsifCsv() {
    const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const l = ['SL,RegNo,Name,Father,Mother,DOB,Gender,Religion,Group', ...this.rep.students.map((s, i) => [i + 1, s.reg_no || s.student_uid, s.name, s.father_name, s.mother_name, s.dob, s.gender, s.religion, s.group_name].map(csvCell).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + l.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'esif-board-export.csv'; a.click();
  },
  async issueAndPrintDoc(e, docType) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    const st = this.rep.students.find(x => x.id === f.studentId), t = this.rep.tenant;
    try {
      const res = await window.EC.api('/api/student-suite/issue-doc', { method: 'POST', body: JSON.stringify({ ...f, docType }) });
      const qr = `https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=${encodeURIComponent(location.origin + '/verify/' + res.certCode)}`;
      const isBn = docType === 'Prottoyon Potro';
      window.EC.S.printHtml = `<div id="printZone" class="print-sheet" style="max-width:740px;margin:auto;padding:34px;border:3px double #0B1F3A">
        <div style="display:flex;justify-content:space-between;align-items:center"><img src="/logo.svg" style="width:55px"><div style="text-align:center"><h2 style="margin:0">${window.EC.esc(t.name)}</h2><small>EIIN: ${window.EC.esc(t.eiin)} | ${window.EC.esc(t.address||'')}</small><h3 style="margin-top:8px;text-decoration:underline">${isBn ? 'প্রত্যয়নপত্র (Prottoyon Potro)' : docType.toUpperCase()}</h3></div><img src="${qr}" style="width:68px"></div>
        <p style="margin-top:24px;font-size:15px;line-height:2">${isBn
          ? `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <b>${window.EC.esc(st.name_bn||st.name)}</b>, পিতা: <b>${window.EC.esc(st.father_name_bn||st.father_name)}</b>, মাতা: <b>${window.EC.esc(st.mother_name_bn||st.mother_name)}</b>, শ্রেণি: <b>${window.EC.esc(st.class_name)}</b>, শাখা: <b>${window.EC.esc(st.section)}</b>, রোল: <b>${st.roll}</b> — অত্র প্রতিষ্ঠানের একজন নিয়মিত শিক্ষার্থী। ${window.EC.esc(f.reason||'')}`
          : `This is to certify that <b>${window.EC.esc(st.name)}</b> (ID: <b>${window.EC.esc(st.student_uid)}</b>), son/daughter of <b>${window.EC.esc(st.father_name)}</b> and <b>${window.EC.esc(st.mother_name)}</b>, Class: <b>${window.EC.esc(st.class_name)}</b>, Roll: <b>${st.roll}</b>${f.boardRoll ? `, Board Roll: <b>${window.EC.esc(f.boardRoll)}</b>, Reg: <b>${window.EC.esc(f.boardReg)}</b>, GPA: <b>${window.EC.esc(f.gpa)}</b>` : ''}. ${window.EC.esc(f.reason||'')}`
        }</p>
        <div style="margin-top:46px;display:flex;justify-content:space-between"><span>No: <b>${res.certCode}</b></span><span><b>Principal / Headmaster</b></span></div>
      </div>`;
      await this.loadReports(); window.EC.renderApp();
    } catch (err) { this.toast(err.message, 'err'); }
  }
};
