window.EduCoreBranding = {
  rawSigImg: null,
  rawLogoImg: null,
  sigPreview: '',
  logoPreview: '',
  sigThreshold: 185,
  logoCleanBg: false,
  sigRole: 'principal',
  sigName: '',
  showPass: false,
  authErr: '',
  observerStarted: false,

  initObserver() {
    if (this.observerStarted) return;
    this.observerStarted = true;
    const start = () => {
      const root = document.getElementById('root');
      if (!root) return;
      const obs = new MutationObserver(() => this.patchDom());
      obs.observe(root, { childList: true });
      this.patchDom();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  },

  getLogoSrc() {
    const { S } = window.EC || {};
    if (!S || !S.user || S.user.role === 'super_admin') return '/logo.svg';
    return S.data?.branding?.logoData || '/logo.svg';
  },

  getSig(roleKey) {
    const sigs = window.EC?.S?.data?.branding?.signatures || [];
    return sigs.find(x => x.role_key === roleKey) || null;
  },

  patchDom() {
    const { S } = window.EC || {};
    if (!S || !S.user || S.user.role === 'super_admin' || !S.data) return;

    const customLogo = S.data?.branding?.logoData;
    if (customLogo) {
      document.querySelectorAll('#root img').forEach(img => {
        const src = img.getAttribute('src') || '';
        if (src === '/logo.svg' || src.startsWith('/api/branding/logo/')) {
          img.src = customLogo;
          img.style.objectFit = 'contain';
        }
      });
    }

    // Automatically inject saved transparent pen signatures onto printed documents
    const pz = document.getElementById('printZone');
    if (pz && !pz.dataset.sigsApplied) {
      pz.dataset.sigsApplied = '1';
      const sigs = S.data?.branding?.signatures || [];
      if (sigs.length) {
        const pSig = this.getSig('principal');
        const cSig = this.getSig('exam_controller');
        const tSig = this.getSig('class_teacher');
        pz.querySelectorAll('span, div, b, p').forEach(el => {
          if (el.children.length > 1 || el.querySelector('img')) return;
          const txt = (el.textContent || '').trim().toLowerCase();
          if (!txt || txt.length > 45) return;
          let matched = null;
          if (pSig && (txt.includes('principal') || txt.includes('headmaster') || txt.includes('অধ্যক্ষ') || txt.includes('প্রধান শিক্ষক'))) matched = pSig;
          else if (cSig && txt.includes('controller')) matched = cSig;
          else if (tSig && txt.includes('class teacher')) matched = tSig;

          if (matched && matched.sig_data) {
            const img = document.createElement('img');
            img.src = matched.sig_data;
            img.alt = matched.signer_name || 'Signature';
            img.style.cssText = 'display:block;height:34px;max-width:130px;object-fit:contain;margin:0 auto 2px;mix-blend-mode:multiply';
            el.insertBefore(img, el.firstChild);
          }
        });
      }
    }
  },

  // World-class Clean Minimal Enterprise Login (Stripe / Linear / Workspace Style)
  renderAuth(init) {
    const { S, esc } = window.EC;
    const isSchool = !!S.schoolInfo;
    const title = isSchool ? esc(S.schoolInfo.name) : 'EduCore';
    const sub = isSchool
      ? `Sign in to ${esc(S.schoolInfo.name)} portal`
      : (init ? 'Sign in to your institution workspace' : 'Create your master administrator account');
    const logoUrl = isSchool && S.schoolInfo.logoUrl ? esc(S.schoolInfo.logoUrl) : '/logo.svg';

    document.getElementById('root').innerHTML = `
      <div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;background:#F7F9FC;background-image:radial-gradient(#DCE3EC 1px,transparent 1px);background-size:22px 22px">
        <div style="width:100%;max-width:400px">
          <div style="text-align:center;margin-bottom:22px">
            <img src="${logoUrl}" onerror="this.src='/logo.svg'" alt="${title}" style="width:52px;height:52px;object-fit:contain;border-radius:10px;background:#FFF;padding:5px;border:1px solid #E2E8F0;box-shadow:0 2px 6px rgba(15,23,42,.05);margin-bottom:10px">
            <h1 style="font-size:20px;font-weight:700;color:#0F172A;letter-spacing:-.02em;margin:0">${title}</h1>
            <p style="font-size:13px;color:#64748B;margin-top:4px">${sub}</p>
          </div>

          <div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;padding:26px 24px;box-shadow:0 8px 28px rgba(15,23,42,.06)">
            ${this.authErr ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:9px 11px;border-radius:6px;font-size:12.5px;font-weight:600;margin-bottom:14px">${esc(this.authErr)}</div>` : ''}
            <form onsubmit="EduCoreBranding.submitAuth(event,${!!init})">
              ${!init ? `<div style="margin-bottom:14px"><label style="font-size:12px;color:#334155">Full name</label><input name="name" required placeholder="Administrator Name" style="background:#FFF;border-color:#CBD5E1;padding:9px 11px"></div>` : ''}
              <div style="margin-bottom:14px">
                <label style="font-size:12px;color:#334155">Email address</label>
                <input name="email" type="email" required autocomplete="email" placeholder="you@institution.edu" style="background:#FFF;border-color:#CBD5E1;padding:9px 11px">
              </div>
              <div style="margin-bottom:18px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <label style="margin:0;font-size:12px;color:#334155">Password</label>
                  <button type="button" onclick="EduCoreBranding.showPass=!EduCoreBranding.showPass;EduCoreBranding.renderAuth(${!!init})" style="background:none;border:none;color:#475569;font-size:11.5px;font-weight:600;cursor:pointer;padding:0">${this.showPass ? 'Hide' : 'Show'}</button>
                </div>
                <input name="password" type="${this.showPass ? 'text' : 'password'}" required minlength="6" autocomplete="current-password" placeholder="••••••••" style="background:#FFF;border-color:#CBD5E1;padding:9px 11px">
              </div>
              <button class="btn btn-primary" type="submit" style="width:100%;padding:10px 14px;font-size:13.5px;border-radius:7px;background:#0F172A">${init ? 'Sign in' : 'Create Master Account'}</button>
            </form>
            ${S.user && S.user.role === 'super_admin' ? `<button class="btn btn-outline" style="width:100%;margin-top:10px" onclick="refreshData()">Return to Super Admin</button>` : ''}
          </div>

          <div style="text-align:center;margin-top:16px;font-size:12px;color:#64748B">
            ${isSchool ? `<a href="/s/${esc(S.schoolInfo.subdomain)}" style="color:#0F172A;text-decoration:none;font-weight:600">← Back to ${esc(S.schoolInfo.name)} Website</a>` : 'Protected by encrypted session authentication'}
          </div>
        </div>
      </div>`;
  },

  async submitAuth(e, isInit) {
    e.preventDefault();
    this.authErr = '';
    const f = e.target;
    try {
      if (!isInit) {
        await window.EC.api('/api/auth/setup', { method: 'POST', body: JSON.stringify({ name: f.name.value, email: f.email.value, password: f.password.value }) });
        window.EC.toast('Master account created! Sign in now.');
        window.boot();
      } else {
        const r = await window.EC.api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: f.email.value, password: f.password.value }) });
        const { S } = window.EC;
        S.token = r.token; S.user = r.user; S.superToken = '';
        S.tab = ['student', 'parent', 'teacher'].includes(r.user.role) ? 'portal' : 'dashboard';
        localStorage.setItem('ec_token', r.token);
        localStorage.setItem('ec_user', JSON.stringify(r.user));
        localStorage.removeItem('ec_super_token');
        await window.EC.refreshData();
      }
    } catch (err) {
      this.authErr = err.message || 'Invalid credentials';
      this.renderAuth(isInit);
    }
  },

  // ---------- LOGO & SIGNATURE STUDIO UI ----------
  render() {
    const { S, esc } = window.EC;
    const savedLogo = S.data?.branding?.logoData || '';
    const sigs = S.data?.branding?.signatures || [];
    const activeLogo = this.logoPreview || savedLogo || '/logo.svg';

    return `
      <div class="ec-card" style="border-left:4px solid var(--ec-navy)">
        <h3>Institution Logo & Digital Signatures (লোগো ও স্বাক্ষর স্টুডিও)</h3>
        <small style="color:var(--ec-muted)">একবার আপলোড করলে প্রতিষ্ঠানের ওয়েবসাইট, পোর্টাল, আইডি কার্ড, অ্যাডমিট কার্ড, মার্কশিট ও সার্টিফিকেটে অটোমেটিক যুক্ত হয়ে যাবে।</small>
      </div>

      <div class="ec-grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="ec-card">
          <h4>1. Custom Institution Logo (প্রতিষ্ঠানের নিজস্ব লোগো)</h4>
          <div style="display:flex;gap:14px;align-items:center;margin:12px 0;padding:12px;background:#F8FAFC;border:1px solid var(--ec-border);border-radius:8px">
            <img src="${activeLogo}" style="width:72px;height:72px;object-fit:contain;background:#FFF;padding:5px;border-radius:8px;border:1px solid #CBD5E1">
            <div style="flex:1">
              <label>Upload Logo (PNG / JPG / SVG)</label>
              <input type="file" accept="image/*" onchange="EduCoreBranding.onPickLogo(event)" style="background:#FFF">
              <label class="chk" style="margin-top:8px"><input type="checkbox" ${this.logoCleanBg ? 'checked' : ''} onchange="EduCoreBranding.logoCleanBg=this.checked;EduCoreBranding.processLogo()"> Auto-remove white background</label>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" onclick="EduCoreBranding.saveLogo()">Save Institution Logo</button>
            ${savedLogo ? `<button class="btn btn-danger btn-sm" onclick="EduCoreBranding.resetLogo()">Reset Default</button>` : ''}
          </div>
        </div>

        <div class="ec-card">
          <h4>2. Pen-Ink Signature (অটো ব্যাকগ্রাউন্ড রিমুভ স্বাক্ষর)</h4>
          <div class="ec-grid" style="margin-top:10px">
            <div>
              <label>Authority Role</label>
              <select onchange="EduCoreBranding.sigRole=this.value">
                <option value="principal" ${this.sigRole==='principal'?'selected':''}>Principal / Headmaster</option>
                <option value="exam_controller" ${this.sigRole==='exam_controller'?'selected':''}>Exam Controller</option>
                <option value="class_teacher" ${this.sigRole==='class_teacher'?'selected':''}>Class Teacher</option>
                <option value="accountant" ${this.sigRole==='accountant'?'selected':''}>Accountant</option>
              </select>
            </div>
            <div>
              <label>Signer Name (Optional)</label>
              <input value="${esc(this.sigName)}" placeholder="e.g. Md. Abdul Karim" onchange="EduCoreBranding.sigName=this.value">
            </div>
          </div>
          <label>Upload Photo of Signature on Paper (সাদা কাগজে সাইন করে ছবি দিন)</label>
          <input type="file" accept="image/*" onchange="EduCoreBranding.onPickSig(event)" style="margin-bottom:10px">

          <div style="margin-bottom:10px">
            <label>Background Cleanup Strength: <b>${this.sigThreshold}</b> (কাগজের দাগ পুরোপুরি না গেলে স্লাইডার বামে/ডানে নিন)</label>
            <input type="range" min="110" max="240" value="${this.sigThreshold}" oninput="EduCoreBranding.sigThreshold=Number(this.value);EduCoreBranding.processSig()" style="padding:0">
          </div>

          ${this.sigPreview ? `
            <div style="background:#FFFFFF;border:1px solid #CBD5E1;border-radius:6px;padding:14px;text-align:center;margin-bottom:10px">
              <div style="font-size:11px;color:#64748B;margin-bottom:6px">Paper Preview (Transparent Ink):</div>
              <img src="${this.sigPreview}" style="height:56px;max-width:240px;object-fit:contain;display:block;margin:0 auto">
              <div style="border-top:1px solid #475569;width:160px;margin:4px auto 0;padding-top:2px;font-size:11px;font-weight:700">${esc(this.sigName || this.sigRole.toUpperCase())}</div>
            </div>
            <button class="btn btn-primary btn-sm" onclick="EduCoreBranding.saveSignature()">Save Signature Permanently</button>
          ` : '<small style="color:var(--ec-muted)">সাদা কাগজে নীল বা কালো কলম দিয়ে স্বাক্ষর করে ছবি আপলোড করলে অটো ব্যাকগ্রাউন্ড মুছে যাবে।</small>'}
        </div>
      </div>

      <div class="ec-card">
        <h4>Saved Permanent Signatures (${sigs.length})</h4>
        <div class="ec-table-wrap" style="margin-top:8px"><table>
          <thead><tr><th>Role</th><th>Signer Name</th><th>Transparent Signature Preview</th><th>Action</th></tr></thead>
          <tbody>${sigs.map(sg => `<tr>
            <td><b>${esc(sg.role_key.toUpperCase())}</b></td>
            <td>${esc(sg.signer_name || '-')}</td>
            <td style="background:#FFF"><img src="${sg.sig_data}" style="height:36px;max-width:160px;object-fit:contain"></td>
            <td><button class="btn btn-danger btn-sm" onclick="EduCoreBranding.delSig('${esc(sg.role_key)}')">Delete</button></td>
          </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--ec-muted)">No signatures saved yet.</td></tr>'}</tbody>
        </table></div>
      </div>`;
  },

  onPickLogo(e) {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.rawLogoImg = img;
        this.processLogo();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  },

  processLogo() {
    if (!this.rawLogoImg) return;
    const img = this.rawLogoImg;
    const maxS = 220;
    const scale = Math.min(maxS / img.width, maxS / img.height, 1);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    if (this.logoCleanBg) {
      const idata = ctx.getImageData(0, 0, w, h);
      const d = idata.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        if (lum > 225 && sat < 28) d[i + 3] = 0;
      }
      ctx.putImageData(idata, 0, 0);
    }
    this.logoPreview = canvas.toDataURL('image/png');
    window.EC.renderApp();
  },

  onPickSig(e) {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.rawSigImg = img;
        this.processSig();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  },

  processSig() {
    if (!this.rawSigImg) return;
    const img = this.rawSigImg;
    const scale = Math.min(380 / img.width, 140 / img.height, 1);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const idata = ctx.getImageData(0, 0, w, h);
    const d = idata.data;
    const thr = this.sigThreshold;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);

      // Remove paper background while preserving colored/dark pen ink cleanly
      if (lum > thr && sat < 45) {
        d[i + 3] = 0;
      } else if (lum > thr - 35 && sat < 45) {
        const ratio = (thr - lum) / 35;
        d[i + 3] = Math.round(Math.max(0, Math.min(255, ratio * 255)));
      } else {
        // Deepen ink strokes slightly for crisp pen look
        d[i] = Math.max(0, Math.round(r * 0.78));
        d[i + 1] = Math.max(0, Math.round(g * 0.78));
        d[i + 2] = Math.max(0, Math.round(b * 0.85));
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(idata, 0, 0);
    this.sigPreview = canvas.toDataURL('image/png');
    window.EC.renderApp();
  },

  async saveLogo() {
    if (!this.logoPreview) return window.EC.toast('Select a logo file first', 'err');
    try {
      await window.EC.api('/api/branding/logo', { method: 'POST', body: JSON.stringify({ logoData: this.logoPreview }) });
      this.logoPreview = '';
      this.rawLogoImg = null;
      window.EC.toast('Institution logo updated!');
      await window.EC.refreshData();
    } catch (err) { window.EC.toast(err.message, 'err'); }
  },

  async resetLogo() {
    if (!confirm('Reset to default logo?')) return;
    await window.EC.api('/api/branding/logo', { method: 'POST', body: JSON.stringify({ logoData: '' }) });
    this.logoPreview = '';
    window.EC.toast('Logo reset to default');
    await window.EC.refreshData();
  },

  async saveSignature() {
    if (!this.sigPreview) return window.EC.toast('Upload signature photo first', 'err');
    try {
      await window.EC.api('/api/branding/signature', {
        method: 'POST',
        body: JSON.stringify({ roleKey: this.sigRole, signerName: this.sigName, sigData: this.sigPreview })
      });
      this.sigPreview = '';
      this.rawSigImg = null;
      window.EC.toast('Transparent signature saved permanently!');
      await window.EC.refreshData();
    } catch (err) { window.EC.toast(err.message, 'err'); }
  },

  async delSig(roleKey) {
    if (!confirm('Remove saved signature?')) return;
    await window.EC.api('/api/branding/signature/' + encodeURIComponent(roleKey), { method: 'DELETE' });
    window.EC.toast('Signature deleted');
    await window.EC.refreshData();
  }
};

window.EduCoreBranding.initObserver();
