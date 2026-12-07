/*
 * model-editor.js – interaktivní model zemniče (pohled shora, pixel-art styl).
 * Tahá se jen to, co se mění (pata / půdorys, délka pásku); kruhy a obvody drží
 * vzdálenosti podle normy (TST 0017: 1 / 3 / 5 m od neživých částí, kiosk 1 a 2 m od půdorysu).
 *
 * ModelEditor.create(canvas, {
 *   get():  { shape:'pole'|'kiosk', tower:bool, system, Dbase, lockBase, pole:{typ,d2,h}|null, a0, b0, Lp, nStrips, nRods, result:{R, ok, max}|null },
 *   set(patch, final),   // např. { Dbase: 0.55 } – final=true po puštění myši
 *   pick(field)          // klik na kótu → zaměřit přesné pole (Dbase | a0 | b0 | Lp)
 * }) → { render(), refit(), handles() }
 */
(function (root) {
  'use strict';
  const P = 3; // velikost „pixelu“ v CSS px
  const COL = {
    grass: ['#3f7d31', '#447f34', '#3a7430', '#4a8a39'], grid: 'rgba(255,255,255,0.10)', grid5: 'rgba(255,255,255,0.22)',
    trench: '#3a2717', zn: '#e6ebf0', znBack: '#b8c3cc', conc: '#b9bec3', concL: '#dadde0', concD: '#7d8388',
    steel: '#8193a5', steelD: '#4d5b69', roof: '#5a616b', roofL: '#7b838d', door: '#c9a227',
    rod: '#f0b44a', rodD: '#7a4a12', dim: '#ffe28a', dimLine: 'rgba(255,226,138,0.85)', text: '#f4f6f8',
    pill: 'rgba(13,17,23,0.82)', handle: '#58a6ff', ok: '#2ea043', fail: '#f85149'
  };
  const fmt = (x, d = 2) => (isFinite(x) ? x.toFixed(d).replace('.', ',') : '–');

  function geometry(m) {
    const g = { shape: m.shape, system: m.system };
    if (m.shape === 'pole') {
      const r0 = m.Dbase / 2;
      g.r0 = r0;
      g.rings = [r0 + 1, r0 + 3]; if (m.system === 'KKK') g.rings.push(r0 + 5);
      g.rOut = g.rings[g.rings.length - 1];
      g.rodRing = g.rings[1];
      g.stripStart = g.rings[1];
    } else {
      g.a0 = m.a0; g.b0 = m.b0;
      g.o = [[m.a0 + 2, m.b0 + 2], [m.a0 + 4, m.b0 + 4]];
      g.stripStart = g.o[1][0] / 2;
    }
    if (m.custom && m.custom.rings) {
      g.custom = m.custom.rings;
      const outerIdx = m.shape === 'pole' ? 1 : 1;
      g.stripStart = rayDir(g.custom[outerIdx], 1, 0) || 1;
      g.stripStartNeg = -(rayDir(g.custom[outerIdx], -1, 0) || 1);
      g.rOut = Math.max(...g.custom[g.custom.length - 1].map((p) => Math.hypot(p[0], p[1])));
    }
    g.strips = m.system === 'KKP' ? (m.shape === 'kiosk' ? (m.nStrips > 1 ? 2 : 1) : 1) : 0;
    g.Lp = m.Lp;
    // dlouhý pásek se kreslí zkráceně (značka přerušení), kóta ukazuje skutečnou délku
    const ext = g.custom ? g.rOut : g.shape === 'pole' ? g.rOut : g.o[1][0] / 2;
    g.cut = Math.max(2.5, ext * 0.9);
    g.vis = (L) => (L <= g.cut ? L : g.cut + (L - g.cut) * 0.18);
    g.inv = (v) => (v <= g.cut ? v : g.cut + (v - g.cut) / 0.18);
    g.Lv = g.vis(m.Lp);
    g.nRods = m.system === 'KKT' ? m.nRods : 0;
    return g;
  }

  // průsečík paprsku z počátku podél osy x (dir = ±1) s polygonem → x
  function rayX(pts, dir) {
    let best = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] > 0) === (b[1] > 0) && a[1] !== 0 && b[1] !== 0) continue;
      if (a[1] === b[1]) continue;
      const x = a[0] + (0 - a[1]) * (b[0] - a[0]) / (b[1] - a[1]);
      if (x * dir > best * dir || best === 0) if (x * dir > 0) best = x;
    }
    return best || dir * 1;
  }
  // body rovnoměrně po obvodu polygonu
  function alongPoly(pts, n) {
    const segs = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]; });
    const per = segs.reduce((a, s) => a + s[2], 0), out = [];
    for (let k = 0; k < n; k++) {
      let d = per * k / n;
      for (const [p, q, l] of segs) { if (d <= l) { out.push([p[0] + (q[0] - p[0]) * d / l, p[1] + (q[1] - p[1]) * d / l]); break; } d -= l; }
    }
    return out;
  }
  // výchozí polygony podle normy (při odemčení)
  function toPolygons(m) {
    const g = geometry(Object.assign({}, m, { custom: null }));
    if (g.shape === 'pole') {
      return g.rings.map((r) => Array.from({ length: 16 }, (_, i) => {
        const a = 2 * Math.PI * i / 16; return [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
      }));
    }
    return g.o.map(([a, b]) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]]);
  }
  function polyArea(pts) {
    let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], n = pts[(i + 1) % pts.length]; a += p[0] * n[1] - n[0] * p[1]; }
    return Math.abs(a) / 2;
  }
  // nejbližší bod polygonu ke stavbě (patě / půdorysu) → [bod polygonu, bod na stavbě, vzdálenost]
  function nearest(pts, g) {
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      for (let k = 0; k <= 30; k++) {
        const x = a[0] + (b[0] - a[0]) * k / 30, y = a[1] + (b[1] - a[1]) * k / 30;
        let bx, by, d;
        if (g.shape === 'pole') { const r = Math.hypot(x, y) || 1; bx = x / r * g.r0; by = y / r * g.r0; d = Math.hypot(x, y) - g.r0; }
        else { bx = Math.max(-g.a0 / 2, Math.min(g.a0 / 2, x)); by = Math.max(-g.b0 / 2, Math.min(g.b0 / 2, y)); d = Math.hypot(x - bx, y - by); }
        if (!best || d < best[2]) best = [[x, y], [bx, by], d];
      }
    }
    return best;
  }

  function rodPositions(g) {
    const n = g.nRods; if (!n) return [];
    if (g.custom) return alongPoly(g.custom[1], n);
    if (g.shape === 'pole') {
      const off = n === 4 ? Math.PI / 4 : 0;
      return Array.from({ length: n }, (_, k) => [g.rodRing * Math.cos(off + 2 * Math.PI * k / n), g.rodRing * Math.sin(off + 2 * Math.PI * k / n)]);
    }
    const [a, b] = g.o[1];
    const pts = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
    if (n <= 4) return pts.slice(0, n);
    const sides = [[pts[0], pts[1], a], [pts[1], pts[2], b], [pts[2], pts[3], a], [pts[3], pts[0], b]];
    const m = n - 4, per = 2 * (a + b), raw = sides.map((s) => m * s[2] / per), cnt = raw.map(Math.floor);
    let left = m - cnt.reduce((x, y) => x + y, 0);
    raw.map((v, i) => [v - cnt[i], i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
    const out = pts.slice();
    sides.forEach(([p, q], i) => { for (let k = 1; k <= cnt[i]; k++) { const t = k / (cnt[i] + 1); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
    return out;
  }

  function create(canvas, api) {
    const ctx = canvas.getContext('2d');
    let view = { k: 30, ox: 0, oy: 0 }, cssW = 0, cssH = 0, dpr = 1;
    let bg = null, drag = null, labels = [], handleList = [], hoverHandle = null, selected = null;

    const sx = (x) => view.ox + x * view.k;
    const sy = (y) => view.oy - y * view.k;
    const toWorld = (px, py) => [(px - view.ox) / view.k, (view.oy - py) / view.k];

    function bounds(g) {
      if (g.custom) {
        const all = g.custom.flat();
        const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const L = g.strips ? g.Lv : 0;
        return { x0: Math.min(x0 - 1.2, g.strips > 1 ? g.stripStartNeg - L - 1 : Infinity), x1: Math.max(x1 + 1.2, g.stripStart + L + 1.2),
          y0: y0 - 1.6, y1: y1 + 1.4 };
      }
      if (g.shape === 'pole') {
        const R = g.rOut, n = g.rings.length;
        return { x0: -R - 1.2, x1: R + (g.strips ? g.Lv : 0) + 1.2, y0: -R - 0.9 - n * 0.75, y1: R + 1.3 };
      }
      const hx = g.o[1][0] / 2, hy = g.o[1][1] / 2, L = g.strips ? g.Lv : 0;
      return { x0: -hx - 1.3 - (g.strips > 1 ? L : 0), x1: hx + 1.3 + L, y0: -hy - 2.2, y1: hy + 1.4 };
    }

    function resize() {
      dpr = root.devicePixelRatio || 1;
      const w = Math.max(280, Math.round(canvas.clientWidth || canvas.parentNode.clientWidth || 600));
      const h = Math.round(Math.min(620, Math.max(320, w * 0.66)));
      if (w !== cssW || h !== cssH || canvas.width !== Math.round(w * dpr)) {
        cssW = w; cssH = h;
        canvas.style.height = h + 'px';
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        bg = null;
        return true;
      }
      return false;
    }

    function refit() {
      resize();
      const g = geometry(api.get());
      const b = bounds(g);
      const k = Math.min(cssW / (b.x1 - b.x0), (cssH - 30) / (b.y1 - b.y0));
      view = { k, ox: cssW / 2 - k * (b.x0 + b.x1) / 2, oy: 30 + (cssH - 30) / 2 + k * (b.y0 + b.y1) / 2 };
      render();
    }

    function background() {
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      const b = c.getContext('2d');
      b.fillStyle = COL.grass[0]; b.fillRect(0, 0, c.width, c.height);
      b.scale(dpr, dpr);
      for (let y = 0; y < cssH; y += P) for (let x = 0; x < cssW; x += P) {
        const n = (((x / P) * 73856093) ^ ((y / P) * 19349663)) >>> 0;
        b.fillStyle = COL.grass[n % 13 < 9 ? 0 : (n % 3) + 1];
        b.fillRect(x, y, P, P);
      }
      return c;
    }

    // pixelová čára / bod
    function cells(points, color, dy = 0) {
      const seen = new Set();
      ctx.fillStyle = color;
      for (const [x, y] of points) {
        const cx = Math.floor(sx(x) / P), cy = Math.floor(sy(y) / P) + dy;
        const key = cx + ':' + cy;
        if (seen.has(key)) continue;
        seen.add(key);
        ctx.fillRect(cx * P, cy * P, P, P);
      }
    }
    function sampleSeg(a, b) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * view.k;
      const n = Math.max(2, Math.ceil(len / (P * 0.6)));
      return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    }
    function sampleCircle(r) {
      const n = Math.max(24, Math.ceil(2 * Math.PI * r * view.k / (P * 0.6)));
      return Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
    }
    function sampleRect(a, b) {
      const c = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
      return [0, 1, 2, 3].flatMap((i) => sampleSeg(c[i], c[(i + 1) % 4]));
    }
    function strip(points) { cells(points, COL.trench, 1); cells(points, COL.zn); }

    function pill(x, y, text, opts = {}) {
      ctx.font = `${opts.bold ? 700 : 600} ${opts.size || 12}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(text).width + 12, h = (opts.size || 12) + 8;
      const X = Math.round(Math.min(Math.max(x - w / 2, 2), cssW - w - 2)), Y = Math.round(Math.min(Math.max(y - h / 2, 2), cssH - h - 2));
      ctx.fillStyle = opts.bg || COL.pill;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X, Y, w, h, 5) : ctx.rect(X, Y, w, h); ctx.fill();
      if (opts.field) { ctx.strokeStyle = COL.dim; ctx.lineWidth = 1; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = opts.color || (opts.field ? COL.dim : COL.text);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(text, X + 6, Y + h / 2 + 0.5);
      if (opts.field) labels.push({ field: opts.field, x: X, y: Y, w, h });
    }

    // kóta mezi dvěma body (world), text uprostřed
    function dim(a, b, text, field) {
      const x1 = sx(a[0]), y1 = sy(a[1]), x2 = sx(b[0]), y2 = sy(b[1]);
      const ang = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(ang) * 4, ny = Math.cos(ang) * 4;
      ctx.strokeStyle = COL.dimLine; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.moveTo(x1 - nx, y1 - ny); ctx.lineTo(x1 + nx, y1 + ny);
      ctx.moveTo(x2 - nx, y2 - ny); ctx.lineTo(x2 + nx, y2 + ny);
      ctx.stroke();
      // šipky
      const ar = (x, y, dir) => {
        ctx.beginPath(); ctx.moveTo(x, y);
        ctx.lineTo(x - dir * 6 * Math.cos(ang) + 3 * Math.sin(ang), y - dir * 6 * Math.sin(ang) - 3 * Math.cos(ang));
        ctx.lineTo(x - dir * 6 * Math.cos(ang) - 3 * Math.sin(ang), y - dir * 6 * Math.sin(ang) + 3 * Math.cos(ang));
        ctx.closePath(); ctx.fillStyle = COL.dimLine; ctx.fill();
      };
      if (Math.hypot(x2 - x1, y2 - y1) > 18) { ar(x2, y2, 1); ar(x1, y1, -1); }
      pill((x1 + x2) / 2, (y1 + y2) / 2, text, { field });
    }
    function ext(a, b) { // pomocná (vynášecí) čára
      ctx.strokeStyle = 'rgba(255,226,138,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(sx(a[0]), sy(a[1])); ctx.lineTo(sx(b[0]), sy(b[1])); ctx.stroke(); ctx.setLineDash([]);
    }

    function render() {
      if (resize()) { refit(); return; }
      const m = api.get();
      const g = geometry(m);
      labels = []; handleList = [];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!bg) bg = background();
      // nejdřív plná barva – při neceločíselném dpr mají dlaždice trávy poloprůhledné spoje a prosvítal by předchozí snímek
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'copy'; ctx.fillStyle = COL.grass[0];
      ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(bg, 0, 0); ctx.restore();

      // mřížka 1 m / 5 m
      const [wx0, wy1] = toWorld(0, 0), [wx1, wy0] = toWorld(cssW, cssH);
      for (let x = Math.ceil(wx0); x <= wx1; x++) {
        ctx.fillStyle = x % 5 === 0 ? COL.grid5 : COL.grid; ctx.fillRect(Math.round(sx(x)), 0, 1, cssH);
      }
      for (let y = Math.ceil(wy0); y <= wy1; y++) {
        ctx.fillStyle = y % 5 === 0 ? COL.grid5 : COL.grid; ctx.fillRect(0, Math.round(sy(y)), cssW, 1);
      }

      // zemniče
      if (g.custom) {
        g.custom.forEach((pts) => strip(pts.flatMap((p, i) => sampleSeg(p, pts[(i + 1) % pts.length]))));
        const outer = g.custom[g.custom.length - 1];
        const isPole = g.shape === 'pole';
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => {
          // sloup: vlevo/vpravo celé od paty, nahoře/dole jen od 1. obvodu
          const r1 = isPole && dy ? rayDir(g.custom[0], dx, dy) : 0;
          const start = isPole ? [dx * r1, dy * r1] : [dx * g.a0 / 2, dy * g.b0 / 2];
          const far = rayDir(outer, dx, dy);
          strip(sampleSeg(start, [dx * far, dy * far]));
        });
        if (g.strips) strip(sampleSeg([g.stripStart, 0], [g.stripStart + g.Lv, 0]));
        if (g.strips > 1) strip(sampleSeg([g.stripStartNeg, 0], [g.stripStartNeg - g.Lv, 0]));
      } else if (g.shape === 'pole') {
        g.rings.forEach((r) => strip(sampleCircle(r)));
        // vlevo/vpravo celé od paty, nahoře/dole jen mezi kruhy
        const rIn = g.rings[0];
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => { const a = dx ? 0 : rIn; strip(sampleSeg([dx * a, dy * a], [dx * g.rOut, dy * g.rOut])); });
        if (g.strips) strip(sampleSeg([g.stripStart, 0], [g.stripStart + g.Lv, 0]));
      } else {
        g.o.forEach(([a, b]) => strip(sampleRect(a, b)));
        const [a2, b2] = g.o[1];
        strip(sampleSeg([g.a0 / 2, 0], [a2 / 2, 0])); strip(sampleSeg([-g.a0 / 2, 0], [-a2 / 2, 0]));
        strip(sampleSeg([0, g.b0 / 2], [0, b2 / 2])); strip(sampleSeg([0, -g.b0 / 2], [0, -b2 / 2]));
        if (g.strips) strip(sampleSeg([g.stripStart, 0], [g.stripStart + g.Lv, 0]));
        if (g.strips > 1) strip(sampleSeg([-g.stripStart, 0], [-g.stripStart - g.Lv, 0]));
      }

      // stavba
      if (g.shape === 'pole') {
        // zvolený sloup: jen čtverec o velikosti paty sloupu d₂ (výpočet dál s patou 0,5 m)
        const r = m.pole ? m.pole.d2 / 2000 : g.r0, cx = sx(0), cy = sy(0), rp = Math.max(r * view.k, P * 2);
        for (let y = -rp; y <= rp; y += P) for (let x = -rp; x <= rp; x += P) {
          const d = Math.hypot(x + P / 2, y + P / 2);
          const sqr = m.pole && !m.tower;
          const inside = m.tower ? (Math.abs(x) <= rp * 0.75 && Math.abs(y) <= rp * 0.75) : sqr ? (Math.abs(x + P / 2) <= rp && Math.abs(y + P / 2) <= rp) : d <= rp;
          if (!inside) continue;
          const rim = sqr ? Math.max(Math.abs(x + P / 2), Math.abs(y + P / 2)) > rp - P * 1.2 : d > rp - P * 1.2;
          ctx.fillStyle = m.tower ? COL.steelD : (rim ? COL.concD : (x + y < -rp * 0.4 ? COL.concL : COL.conc));
          ctx.fillRect(Math.floor((cx + x) / P) * P, Math.floor((cy + y) / P) * P, P, P);
        }
        if (m.tower) { // příhradová konstrukce shora
          ctx.strokeStyle = COL.steel; ctx.lineWidth = P;
          const q = rp * 0.75;
          ctx.strokeRect(cx - q, cy - q, 2 * q, 2 * q);
          ctx.beginPath(); ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q); ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q); ctx.stroke();
        }
      } else {
        const x0 = sx(-g.a0 / 2), y0 = sy(g.b0 / 2), w = g.a0 * view.k, h = g.b0 * view.k;
        for (let y = 0; y < h; y += P) for (let x = 0; x < w; x += P) {
          const edge = x < P || y < P || x >= w - P || y >= h - P;
          ctx.fillStyle = edge ? COL.roofL : ((Math.floor(x / P) + Math.floor(y / P)) % 7 === 0 ? COL.roofL : COL.roof);
          ctx.fillRect(Math.floor((x0 + x) / P) * P, Math.floor((y0 + y) / P) * P, P, P);
        }
        ctx.fillStyle = COL.door; ctx.fillRect(Math.floor((x0 + w - P) / P) * P, Math.floor((y0 + h * 0.4) / P) * P, P, Math.max(P * 2, Math.round(h * 0.2 / P) * P));
      }

      // zvolený sloup (DTS jednosloupová): popisek (čtverec paty d₂ kreslí blok „stavba“)
      if (g.shape === 'pole' && m.pole) {
        pill(sx(0) + 70, sy(0) - Math.max(g.r0 * view.k, 6) - 14, `sloup ${m.pole.typ} · d₂ ${fmt(m.pole.d2 / 1000, 3)} m · h ${fmt(m.pole.h, 1)} m`);
      }
      // tyče
      rodPositions(g).forEach(([x, y]) => {
        const X = Math.floor(sx(x) / P) * P, Y = Math.floor(sy(y) / P) * P;
        ctx.fillStyle = COL.rodD; ctx.fillRect(X - P, Y - P, P * 3, P * 3);
        ctx.fillStyle = COL.rod; ctx.fillRect(X - P + 1, Y - P + 1, P * 3 - 2, P * 3 - 2);
        ctx.fillStyle = '#ffe6a8'; ctx.fillRect(X - P + 1, Y - P + 1, P, P);
      });

      // kóty
      const legend = [];
      if (g.custom) {
        g.custom.forEach((pts, i) => {
          const S = polyArea(pts), D = Math.sqrt(4 * S / Math.PI);
          const nb = nearest(pts, g);
          ext(nb[1], nb[0]);
          dim(nb[1], nb[0], `${fmt(nb[2])} m`);
          legend.push(`${i + 1}. obvod: S ${fmt(S)} m² · D ekv ${fmt(D)} m · min. ${fmt(nb[2])} m od ${g.shape === 'pole' ? 'paty' : 'půdorysu'} · z ${['0,6', '0,8', '1,0'][i]}`);
        });
        if (g.shape === 'pole') pill(sx(0), sy(0) + Math.max(g.r0 * view.k, 6) + 14, `pata Ø ${fmt(m.Dbase)} m`, m.lockBase ? {} : { field: 'Dbase' });
        else pill(sx(0), sy(0), `půdorys ${fmt(g.a0)} × ${fmt(g.b0)} m`, { field: 'a0' });
      } else if (g.shape === 'pole') {
        g.rings.forEach((r, i) => {
          const y = -g.rOut - 0.75 - i * 0.75;
          ext([g.r0, 0], [g.r0, y]); ext([r, 0], [r, y]);
          dim([g.r0, y], [r, y], `${i + 1}. kruh ${fmt(r - g.r0)} m od paty`);
        });
        g.rings.forEach((r, i) => pill(sx(-r * 0.7071) - 30, sy(r * 0.7071) - 12, `D${'₁₂₃'[i]} ${fmt(2 * r)} m · z ${['0,6', '0,8', '1,0'][i]}`));
        pill(sx(0) - 52, sy(0) + Math.max(g.r0 * view.k, 6) + 12, `pata Ø ${fmt(m.Dbase)} m${m.lockBase ? ' (pevně)' : ''}`, m.lockBase ? {} : { field: 'Dbase' });
      } else {
        const [a1, b1] = g.o[0], [a2, b2] = g.o[1];
        const y1 = -b2 / 2 - 0.8, y2 = -b2 / 2 - 1.6;
        ext([g.a0 / 2, -g.b0 / 2], [g.a0 / 2, y2]); ext([a1 / 2, -b1 / 2], [a1 / 2, y1]); ext([a2 / 2, -b2 / 2], [a2 / 2, y2]);
        dim([g.a0 / 2, y1], [a1 / 2, y1], '1. obvod 1,00 m');
        dim([g.a0 / 2, y2], [a2 / 2, y2], '2. obvod 2,00 m');
        pill(sx(0), sy(0), `půdorys ${fmt(g.a0)} × ${fmt(g.b0)} m`, { field: 'a0' });
        pill(sx(0), sy(b1 / 2) + 1, `1. obvod ${fmt(a1)} × ${fmt(b1)} m · z 0,6`);
        pill(sx(0), sy(b2 / 2) - 12, `2. obvod ${fmt(a2)} × ${fmt(b2)} m · z 0,8`);
      }
      if (g.strips) {
        dim([g.stripStart, 0.55], [g.stripStart + g.Lv, 0.55], `pásek L ${fmt(g.Lp)} m${g.strips > 1 ? ' (2×)' : ''}`, 'Lp');
        if (g.Lp > g.cut) { // značka přerušení (zkrácené zobrazení)
          const bx = sx(g.stripStart + g.cut * 0.75), by = sy(0);
          ctx.fillStyle = '#2f5f27'; ctx.fillRect(bx - 5, by - 6, 10, 12);
          ctx.strokeStyle = COL.zn; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(bx - 7, by + 5); ctx.lineTo(bx - 1, by - 5); ctx.moveTo(bx + 1, by + 5); ctx.lineTo(bx + 7, by - 5); ctx.stroke();
        }
      }
      if (g.nRods) {
        const pts = rodPositions(g);
        let a = null;
        if (g.shape === 'pole') a = g.rodRing * Math.sqrt(2 - 2 * Math.cos(2 * Math.PI / g.nRods));
        const lx = g.shape === 'pole' ? sx(g.rOut * 0.7071) + 10 : sx(g.o[1][0] / 2) - 20;
        const ly = g.shape === 'pole' ? sy(g.rOut * 0.7071) - 14 : sy(g.o[1][1] / 2) - 14;
        pill(lx, ly, `${pts.length} tyčí SR02 1,5 m${a ? ` · a = ${fmt(a)} m` : ''}`);
      }

      legend.forEach((t, i) => pill(cssW - 10 - 170, cssH - 18 - (legend.length - 1 - i) * 24, t, { size: 11 }));
      // úchyty
      const H = [];
      if (g.shape === 'pole' && !m.lockBase) H.push({ id: 'Dbase', x: g.r0 * 0.7071, y: -g.r0 * 0.7071, tip: 'Velikost paty' });
      else H.push({ id: 'corner', x: g.a0 / 2, y: -g.b0 / 2, tip: 'Rozměr půdorysu' });
      if (g.strips) H.push({ id: 'Lp', x: g.stripStart + g.Lv, y: 0, tip: 'Délka pásku' });
      if (g.custom) {
        g.custom.forEach((pts, i) => pts.forEach((p, j) => {
          const q = pts[(j + 1) % pts.length];
          const mx = sx((p[0] + q[0]) / 2), my = sy((p[1] + q[1]) / 2);
          ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, 2 * Math.PI); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
          ctx.fillStyle = '#0d1117'; ctx.fillRect(mx - 2.5, my - 0.5, 5, 1); ctx.fillRect(mx - 0.5, my - 2.5, 1, 5);
          handleList.push({ id: `m:${i}:${j}`, x: mx, y: my, small: true });
        }));
        g.custom.forEach((pts, i) => pts.forEach((p, j) => {
          const X = sx(p[0]), Y = sy(p[1]), sel = selected && selected[0] === i && selected[1] === j;
          ctx.fillStyle = sel ? COL.dim : '#ffffff'; ctx.fillRect(X - 5, Y - 5, 10, 10);
          ctx.strokeStyle = sel ? '#0d1117' : COL.handle; ctx.lineWidth = 2; ctx.strokeRect(X - 5, Y - 5, 10, 10);
          handleList.push({ id: `v:${i}:${j}`, x: X, y: Y });
        }));
      }
      H.forEach((h) => {
        const X = sx(h.x), Y = sy(h.y), act = (drag && drag.id === h.id) || hoverHandle === h.id;
        ctx.beginPath(); ctx.arc(X, Y, act ? 11 : 9, 0, 2 * Math.PI);
        ctx.fillStyle = COL.handle; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.strokeStyle = '#0d1117'; ctx.lineWidth = 1.6; ctx.beginPath();
        ctx.moveTo(X - 4, Y); ctx.lineTo(X + 4, Y); ctx.moveTo(X, Y - 4); ctx.lineTo(X, Y + 4); ctx.stroke();
        handleList.push({ id: h.id, x: X, y: Y });
      });

      // výsledek – „skóre“ minihry
      const res = m.result;
      if (res) {
        pill(12 + 95, 18, `R = ${fmt(res.R)} Ω  ${res.ok ? '✓ VYHOVUJE' : '✗ NEVYHOVUJE'}`, { bold: true, size: 14, bg: res.ok ? COL.ok : COL.fail, color: '#fff' });
        pill(cssW - 75, 18, `limit ${fmt(res.max)} Ω`, { size: 12 });
      }
      // měřítko
      const len = [1, 2, 5, 10].find((v) => v * view.k >= 50) || 10;
      const bx = 12, by = cssH - 14;
      ctx.fillStyle = '#fff'; ctx.fillRect(bx, by, len * view.k, 3);
      ctx.fillRect(bx, by - 4, 2, 10); ctx.fillRect(bx + len * view.k - 2, by - 4, 2, 10);
      ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(`${len} m`, bx + len * view.k + 6, by + 6);
    }

    // ── ovládání myší / prstem
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const hitHandle = (x, y) => {
      const near = handleList.filter((h) => Math.hypot(h.x - x, h.y - y) <= (h.small ? 9 : 14));
      near.sort((a, b) => (a.small - b.small) || (Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)));
      return near[0];
    };
    const hitLabel = (x, y) => labels.find((l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h);
    const snap = (v, s) => Math.round(v / s) * s;
    const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

    function apply(id, wx, wy, final) {
      const m = api.get(), g = geometry(m);
      if (id === 'Dbase') api.set({ Dbase: clamp(snap(2 * Math.hypot(wx, wy), 0.05), 0.2, 4) }, final);
      else if (id === 'corner') api.set({ a0: clamp(snap(2 * Math.abs(wx), 0.05), 1, 20), b0: clamp(snap(2 * Math.abs(wy), 0.05), 1, 20) }, final);
      else if (id === 'Lp') api.set({ Lp: clamp(snap(g.inv(Math.max(wx - g.stripStart, 0)), 0.1), 1, 60) }, final);
      else if (id.startsWith('v:') && m.custom) {
        const [, i, j] = id.split(':').map(Number);
        const rings = m.custom.rings.map((r) => r.map((p) => p.slice()));
        rings[i][j] = [+snap(wx, 0.05).toFixed(2), +snap(wy, 0.05).toFixed(2)];
        api.set({ custom: { rings } }, final);
      }
    }
    function deleteSelected() {
      const m = api.get();
      if (!selected || !m.custom) return false;
      const [i, j] = selected;
      if (m.custom.rings[i].length <= 3) return false;
      const rings = m.custom.rings.map((r) => r.map((p) => p.slice()));
      rings[i].splice(j, 1);
      selected = null;
      api.set({ custom: { rings } }, true);
      refit();
      return true;
    }

    canvas.addEventListener('pointerdown', (e) => {
      const [x, y] = pos(e);
      let h = hitHandle(x, y);
      if (h && h.id.startsWith('m:')) { // střed hrany → vložit nový bod a táhnout ho
        const [, i, j] = h.id.split(':').map(Number);
        const m = api.get();
        const rings = m.custom.rings.map((r) => r.map((p) => p.slice()));
        const [wx, wy] = toWorld(x, y);
        rings[i].splice(j + 1, 0, [+snap(wx, 0.05).toFixed(2), +snap(wy, 0.05).toFixed(2)]);
        api.set({ custom: { rings } }, false);
        h = { id: `v:${i}:${j + 1}` };
      }
      if (h) {
        if (h.id.startsWith('v:')) { const [, i, j] = h.id.split(':').map(Number); selected = [i, j]; } else selected = null;
        drag = { id: h.id }; canvas.setPointerCapture(e.pointerId); e.preventDefault(); render(); return;
      }
      selected = null;
      const l = hitLabel(x, y);
      if (l) { api.pick(l.field); e.preventDefault(); }
    });
    canvas.addEventListener('pointermove', (e) => {
      const [x, y] = pos(e);
      if (drag) { const [wx, wy] = toWorld(x, y); apply(drag.id, wx, wy, false); return; }
      const h = hitHandle(x, y);
      const nh = h ? h.id : null;
      canvas.style.cursor = h ? 'grab' : hitLabel(x, y) ? 'pointer' : 'default';
      if (nh !== hoverHandle) { hoverHandle = nh; render(); }
    });
    const end = (e) => {
      if (!drag) return;
      const [x, y] = pos(e); const [wx, wy] = toWorld(x, y);
      const id = drag.id; drag = null;
      apply(id, wx, wy, true);
      refit();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', () => { drag = null; refit(); });
    // klávesnice: ←/→ velikost paty / půdorysu, ↑/↓ délka pásku (Shift = větší krok)
    canvas.addEventListener('dblclick', (e) => {
      const [x, y] = pos(e); const h = hitHandle(x, y);
      if (h && h.id.startsWith('v:')) { const [, i, j] = h.id.split(':').map(Number); selected = [i, j]; deleteSelected(); }
    });
    canvas.addEventListener('keydown', (e) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); deleteSelected(); return; }
      const m = api.get(), st = e.shiftKey ? 0.5 : 0.05;
      const k = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!k) return;
      e.preventDefault();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (m.system === 'KKP') api.set({ Lp: clamp(snap(m.Lp + k * (e.shiftKey ? 1 : 0.1), 0.1), 1, 60) }, true);
      } else if (m.shape === 'pole' && !m.lockBase) api.set({ Dbase: clamp(snap(m.Dbase + k * st, 0.05), 0.2, 4) }, true);
      else api.set({ a0: clamp(snap(m.a0 + k * st, 0.05), 1, 20), b0: clamp(snap(m.b0 + k * st, 0.05), 1, 20) }, true);
      refit();
    });
    if (root.ResizeObserver) new ResizeObserver(() => { if (canvas.offsetParent) refit(); }).observe(canvas.parentNode);

    const ed = { origin: () => ({ x: sx(0), y: sy(0) }), render, refit, deleteSelected, hasSelection: () => !!selected, handles: () => handleList.map((h) => Object.assign({}, h)) };
    canvas._editor = ed;
    return ed;
  }

  function rayDir(pts, dx, dy) { // vzdálenost od počátku k polygonu podél osy (dx,dy)
    let best = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = (a[0] * ey - a[1] * ex) / den, u = (a[0] * dy - a[1] * dx) / den;
      if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
    }
    return best;
  }

  root.ModelEditor = { create, geometry, rodPositions, toPolygons, rayDir };
})(typeof self !== 'undefined' ? self : this);
