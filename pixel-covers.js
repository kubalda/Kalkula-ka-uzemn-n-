/*
 * pixel-covers.js – pixel-art náhledy typů uzemnění (jako ve hrách), kreslené do <canvas>.
 * Izometrický „diorama“ blok země: nahoře stavba, kolem ní zemniče v rýhách.
 * PixelCovers.draw(canvas, building, system)
 *   building: dts_1sloup | dts_stozar | dts_kiosk | us_1sloup | us_stozar
 *   system:   KK | KKP | KKT | KKK | 'none' (jen stavba, bez zemniče)
 */
(function (root) {
  'use strict';
  const W = 128, H = 104;            // logické pixely
  const CX = 64, CY = 60;            // střed horní plochy bloku
  let L = 6.5;                       // polovina strany bloku [m] – podle velikosti zemniče
  let S = 29 / L;                    // px na metr (izometrie 2:1)
  const DEPTH = 11;                  // výška boční stěny bloku [px]

  const C = {
    sky1: '#6fb8e3', sky2: '#94cbeb', sky3: '#bfe3f6', cloud: '#ffffff', cloudSh: '#dcecf6',
    grass: '#5da844', grassD: '#4b9137', grassL: '#79c257', lip: '#3d7a2c', shadow: '#467f34',
    dirtL: '#8c5c2f', dirtR: '#6e4523', dirtTop: '#5b3a1d', stone: '#a39684', stoneD: '#7c705f', outline: '#2b221c',
    trench: '#4d3321', zn: '#e3e8ee', znD: '#98a4b0',
    rod: '#f0b44a', rodD: '#a8681f',
    conc: '#b6bbc0', concD: '#80868c', concL: '#d8dcdf',
    steel: '#73879a', steelL: '#a7b8c8', steelD: '#4b5a68',
    wire: '#2e3943', ins: '#eef5ff', insD: '#9fb8cf',
    trafo: '#5f806b', trafoD: '#47614f', trafoL: '#84a690',
    warn: '#f4c430', warnD: '#262626',
    wallL: '#ddcdb2', wallR: '#bba98d', wallD: '#9c8b70', roof: '#59606a', roofL: '#7b838d', door: '#7f888f', doorD: '#5b6268'
  };

  function draw(canvas, building, system) {
    canvas.width = W; canvas.height = H;
    // blok se přizpůsobí zemniči, aby kruhy vyplnily obrázek
    const showEarth = !!system && system !== 'none';
    const outer = building === 'dts_kiosk' ? 3.75 : system === 'KKK' ? 5.25 : 3.25;
    L = showEarth ? outer + (building === 'dts_kiosk' ? 1.5 : 1.45) : (building === 'dts_kiosk' ? 3.6 : 4); S = 29 / L;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1);
    };
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const line = (x0, y0, x1, y1, c) => {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) {
        px(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy; }
      }
    };
    const poly = (pts, colorFn) => {
      const ys = pts.map((p) => p[1]);
      const y0 = Math.ceil(Math.min(...ys)), y1 = Math.floor(Math.max(...ys));
      for (let y = y0; y <= y1; y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
          if ((y >= ay && y < by) || (y >= by && y < ay)) xs.push(ax + (y - ay) * (bx - ax) / (by - ay));
        }
        if (xs.length < 2) continue;
        const a = Math.ceil(Math.min(...xs)), b = Math.floor(Math.max(...xs));
        for (let x = a; x <= b; x++) px(x, y, typeof colorFn === 'function' ? colorFn(x, y) : colorFn);
      }
    };
    const noise = (x, y, n) => (((x * 73856093) ^ (y * 19349663) ^ 0x5bd1e995) >>> 0) % n;
    const iso = (gx, gy, h = 0) => [CX + (gx - gy) * S, CY + (gx + gy) * S / 2 - h];

    // ── obloha + mraky
    for (let y = 0; y < H; y++) {
      const c = y < 22 ? C.sky1 : y < 46 ? C.sky2 : C.sky3;
      rect(0, y, W, 1, (y === 22 || y === 46) && noise(0, y, 2) ? c : c);
    }
    for (let x = 0; x < W; x += 2) { px(x, 22, C.sky2); px(x + 1, 46, C.sky3); } // dithering přechodů
    const cloud = (x, y) => {
      rect(x + 2, y, 8, 1, C.cloud); rect(x, y + 1, 14, 2, C.cloud); rect(x + 4, y - 1, 4, 1, C.cloud);
      rect(x + 1, y + 3, 12, 1, C.cloudSh);
    };
    cloud(10, 10); cloud(92, 18); cloud(58, 4);

    // ── blok země
    const tB = iso(-L, -L), tR = iso(L, -L), tF = iso(L, L), tLf = iso(-L, L);
    const dn = (p) => [p[0], p[1] + DEPTH];
    poly([tLf, tF, dn(tF), dn(tLf)], (x, y) => {
      const d = y - (tLf[1] + (x - tLf[0]) * (tF[1] - tLf[1]) / (tF[0] - tLf[0]));
      if (d < 2) return C.dirtTop;
      const n = noise(x, y, 23);
      return n === 0 ? C.stone : n === 1 ? C.stoneD : C.dirtL;
    });
    poly([tF, tR, dn(tR), dn(tF)], (x, y) => {
      const d = y - (tF[1] + (x - tF[0]) * (tR[1] - tF[1]) / (tR[0] - tF[0]));
      if (d < 2) return C.dirtTop;
      const n = noise(x, y, 23);
      return n === 0 ? C.stoneD : C.dirtR;
    });
    poly([tB, tR, tF, tLf], (x, y) => {
      const n = noise(x, y, 11);
      return n === 0 ? C.grassD : n === 1 ? C.grassL : C.grass;
    });
    line(tLf[0], tLf[1], tF[0], tF[1], C.lip); line(tF[0], tF[1], tR[0], tR[1], C.lip);
    [[tB, tR], [tB, tLf], [dn(tLf), dn(tF)], [dn(tF), dn(tR)], [tLf, dn(tLf)], [tR, dn(tR)]].forEach(([a, b]) => line(a[0], a[1], b[0], b[1], C.outline));
    line(tF[0], tF[1] + 1, tF[0], tF[1] + DEPTH - 1, C.dirtTop);

    // ── zemniče (rýha + pásek FeZn)
    const segs = []; // body pásku [x, y, vzadu?]
    const addPath = (fn, n) => {
      for (let i = 0; i <= n; i++) {
        const [gx, gy] = fn(i / n);
        if (Math.abs(gx) > L || Math.abs(gy) > L) continue;
        const [x, y] = iso(gx, gy);
        segs.push([Math.round(x), Math.round(y), gx + gy < 0]);
      }
    };
    const ring = (r) => addPath((t) => [r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI)], Math.ceil(r * 40));
    const seg = (a, b) => addPath((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 12));
    const rectPath = (a, b) => {
      const c = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
      for (let i = 0; i < 4; i++) seg(c[i], c[(i + 1) % 4]);
    };

    const kiosk = building === 'dts_kiosk';
    let rodPts = [];
    if (!showEarth) {
      // jen stavba – výběr typu stavby
    } else if (!kiosk) {
      const R = [1.25, 3.25]; if (system === 'KKK') R.push(5.25);
      const Rout = R[R.length - 1];
      R.forEach(ring);
      // propojení: vlevo a vpravo celé od základu, nahoře a dole jen mezi kruhy (od 1. kruhu)
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => { const r0 = dx ? 0.35 : R[0]; seg([dx * r0, dy * r0], [dx * Rout, dy * Rout]); });
      if (system === 'KKP') seg([3.25, 0], [L, 0]);
      if (system === 'KKT') for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; rodPts.push([3.25 * Math.cos(a), 3.25 * Math.sin(a)]); }
    } else {
      rectPath(5.5, 5); rectPath(7.5, 7);
      [[1.75, 0, 3.75, 0], [-1.75, 0, -3.75, 0], [0, 1.5, 0, 3.5], [0, -1.5, 0, -3.5]].forEach(([a, b, c, d]) => seg([a, b], [c, d]));
      if (system === 'KKP') { seg([3.75, 0], [L, 0]); seg([-3.75, 0], [-L, 0]); }
      if (system === 'KKT') {
        const a = 7.5, b = 7, h = [-a / 2, a / 2], v = [-b / 2, b / 2];
        rodPts = [[h[0], v[0]], [h[1], v[0]], [h[1], v[1]], [h[0], v[1]],
          [-1.25, v[0]], [1.25, v[0]], [-1.25, v[1]], [1.25, v[1]], [h[0], 0], [h[1], 0]];
      }
    }
    segs.forEach(([x, y]) => { px(x, y + 1, C.trench); px(x + 1, y + 1, C.trench); });
    segs.forEach(([x, y, back]) => px(x, y, back ? C.znD : C.zn));
    // pásek vybíhá z bloku – průřez v boční stěně
    if (system === 'KKP') {
      const [ex, ey] = iso(L, 0); rect(ex - 1, ey + 3, 2, 2, C.zn); px(ex - 1, ey + 4, C.znD);
      if (kiosk) { const [wx, wy] = iso(-L, 0); px(wx, wy, C.znD); }
    }

    const drawRod = ([gx, gy]) => {
      const [x, y] = iso(gx, gy);
      px(x - 1, y + 1, C.trench); px(x, y + 1, C.rodD); px(x + 1, y + 1, C.rodD);
      for (let i = 0; i < 4; i++) { px(x, y - i, C.rod); px(x + 1, y - i, C.rodD); }
      px(x, y - 4, '#ffe6a8'); px(x + 1, y - 4, C.rod);
    };
    const backRods = rodPts.filter(([a, b]) => a + b < 0), frontRods = rodPts.filter(([a, b]) => a + b >= 0);
    backRods.forEach(drawRod);

    // ── stavba
    const [bx, by] = iso(0, 0);
    const wires = (y, xsL, xsR) => {
      const sag = (x0, y0, x1, y1) => {
        let p = [x0, y0];
        for (let i = 1; i <= 24; i++) {
          const t = i / 24, q = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 5 * 4 * t * (1 - t)];
          line(p[0], p[1], q[0], q[1], C.wire); p = q;
        }
      };
      xsL.forEach((x) => sag(x, y, 0, y + 6));
      xsR.forEach((x) => sag(x, y, W - 1, y + 6));
    };
    const warnSign = (x, y) => {
      rect(x + 2, y, 1, 1, C.warnD); rect(x + 1, y + 1, 3, 1, C.warn); rect(x, y + 2, 5, 1, C.warn); rect(x, y + 3, 5, 1, C.warnD);
      px(x + 2, y + 1, C.warnD); px(x + 2, y + 2, C.warnD);
    };
    const transformer = (x, y) => { // x,y = levý horní roh tělesa 12×9
      rect(x, y, 12, 9, C.trafo);
      for (let i = 1; i < 12; i += 2) rect(x + i, y + 2, 1, 6, C.trafoD);
      rect(x, y, 12, 1, C.trafoL); rect(x, y + 8, 12, 1, C.trafoD);
      [2, 6, 10].forEach((dx) => { rect(x + dx - 1, y - 3, 1, 3, C.ins); px(x + dx - 1, y - 2, C.insD); });
      return [x + 1, x + 5, x + 9];
    };
    const switchGear = (x0, x1, y, driveX, driveBottom) => { // úsekový spínač
      [x0, (x0 + x1) / 2, x1].forEach((x) => { rect(x - 1, y, 1, 2, C.ins); px(x - 1, y + 2, C.insD); rect(x - 1, y + 3, 4, 1, C.steelL); });
      line(driveX, y + 4, driveX, driveBottom, C.steelD);
      rect(driveX - 1, driveBottom, 3, 4, C.warn); rect(driveX - 1, driveBottom + 2, 3, 1, C.warnD);
    };

    const us = building.startsWith('us_');
    if (building === 'dts_1sloup' || building === 'us_1sloup') {
      const top = by - 52;
      // stín
      for (let i = -4; i <= 5; i++) px(bx + i, by + 1, C.shadow);
      for (let i = 0; i <= 52; i++) {
        const y = by - i, narrow = i > 34 ? 1 : 0;
        px(bx - 2 + narrow, y, C.concL); px(bx - 1 + narrow, y, C.conc); px(bx, y, C.concD); if (!narrow) px(bx + 1, y, C.concD);
        if (i % 9 === 4) px(bx - 1 + narrow, y, C.concD);
      }
      rect(bx - 13, top + 4, 27, 1, C.steelL); rect(bx - 13, top + 5, 27, 1, C.steelD);
      const ins = [bx - 11, bx, bx + 11];
      ins.forEach((x) => { rect(x, top + 1, 1, 3, C.ins); px(x, top + 2, C.insD); });
      px(bx, top - 1, C.ins);
      wires(top + 1, [bx - 11], [bx + 11]);
      line(bx, top + 1, 0, top + 4, C.wire);
      if (!us) {
        rect(bx - 9, by - 25, 17, 1, C.steelD); rect(bx - 9, by - 24, 17, 1, C.steel);
        line(bx - 8, by - 23, bx - 2, by - 17, C.steelD); line(bx + 7, by - 23, bx + 1, by - 17, C.steelD);
        const bush = transformer(bx - 7, by - 34);
        bush.forEach((x, i) => line(x, by - 37, ins[i], top + 4, C.wire));
        rect(bx + 2, by - 8, 5, 6, C.door); rect(bx + 2, by - 8, 5, 1, C.roofL); px(bx + 4, by - 5, C.doorD); // rozvaděč nn
        line(bx + 1, by - 24, bx + 3, by - 9, C.wire);
        warnSign(bx - 7, by - 15);
      } else {
        switchGear(bx - 8, bx + 8, top + 7, bx + 2, by - 10);
        warnSign(bx - 7, by - 16);
      }
    } else if (building === 'dts_stozar' || building === 'us_stozar') {
      const h = 54, top = by - h;
      for (let i = -9; i <= 10; i++) px(bx + i, by + 1, C.shadow);
      const leg = (side, t) => bx + side * (8 - 6 * t);
      rect(bx - 10, by - 1, 4, 2, C.conc); rect(bx + 7, by - 1, 4, 2, C.conc);
      line(leg(-1, 0), by, leg(-1, 1), top, C.steelD); line(leg(1, 0), by, leg(1, 1), top, C.steel);
      line(leg(-1, 0) + 3, by - 2, leg(-1, 1) + 1, top, C.steelD); // zadní noha
      for (let k = 0; k < h; k += 9) {
        const y0 = by - k, y1 = Math.max(by - k - 9, top);
        const t0 = k / h, t1 = Math.min((k + 9) / h, 1);
        line(leg(-1, t0), y0, leg(1, t1), y1, C.steelL); line(leg(1, t0), y0, leg(-1, t1), y1, C.steelD);
        line(leg(-1, t1), y1, leg(1, t1), y1, C.steel);
      }
      rect(bx - 16, top + 2, 33, 1, C.steelL); rect(bx - 16, top + 3, 33, 1, C.steelD);
      line(bx - 16, top + 3, bx - 4, top + 8, C.steelD); line(bx + 16, top + 3, bx + 4, top + 8, C.steelD);
      const ins = [bx - 14, bx, bx + 14];
      ins.forEach((x) => { rect(x, top + 4, 1, 3, C.ins); px(x, top + 5, C.insD); });
      wires(top + 7, [bx - 14], [bx + 14]);
      line(bx, top + 7, 0, top + 10, C.wire);
      if (!us) {
        rect(bx - 9, by - 22, 19, 1, C.steelL); rect(bx - 9, by - 21, 19, 1, C.steelD);
        const bush = transformer(bx - 6, by - 31);
        bush.forEach((x, i) => line(x, by - 34, ins[i], top + 7, C.wire));
        warnSign(bx - 2, by - 12);
      } else {
        switchGear(bx - 9, bx + 9, top + 10, bx + 3, by - 12);
        warnSign(bx - 4, by - 18);
      }
    } else if (kiosk) {
      const a = 1.75, b = 1.5, hh = 17;
      const g = (gx, gy, h) => iso(gx, gy, h);
      for (let i = 0; i < 3; i++) { const p0 = g(-a, b + 0.3), p1 = g(a + 0.3, b + 0.3), p2 = g(a + 0.3, -b); line(p0[0], p0[1] + i, p1[0], p1[1] + i, C.shadow); line(p1[0], p1[1] + i, p2[0], p2[1] + i, C.shadow); }
      const fl = [g(-a, b, 0), g(a, b, 0), g(a, b, hh), g(-a, b, hh)];
      const fr = [g(a, b, 0), g(a, -b, 0), g(a, -b, hh), g(a, b, hh)];
      const rf = [g(-a, -b, hh), g(a, -b, hh), g(a, b, hh), g(-a, b, hh)];
      poly(fl, (x, y) => (noise(x, y, 17) === 0 ? C.wallD : C.wallL));
      poly(fr, (x, y) => (noise(x, y, 17) === 0 ? C.wallD : C.wallR));
      poly(rf, C.roof);
      [[rf[0], rf[1]], [rf[0], rf[3]]].forEach(([p, q]) => line(p[0], p[1], q[0], q[1], C.roofL));
      [[rf[3], rf[2]], [rf[2], rf[1]]].forEach(([p, q]) => line(p[0], p[1] + 1, q[0], q[1] + 1, C.outline));
      line(fl[0][0], fl[0][1], fl[1][0], fl[1][1], C.wallD); line(fr[0][0], fr[0][1], fr[1][0], fr[1][1], C.outline);
      line(fl[1][0], fl[1][1], fl[2][0], fl[2][1], C.wallD);
      // dveře na pravé stěně
      const d0 = g(a, 0.6, 0), d1 = g(a, -0.6, 0), d2 = g(a, -0.6, hh - 5), d3 = g(a, 0.6, hh - 5);
      poly([d0, d1, d2, d3], (x, y) => ((y % 3 === 0) ? C.doorD : C.door));
      line(d3[0], d3[1], d2[0], d2[1], C.doorD);
      // větrací mřížka a výstražná značka na levé stěně
      const v = g(-0.9, b, 11); for (let i = 0; i < 3; i++) line(v[0], v[1] + i * 2, v[0] + 6, v[1] + 3 + i * 2, C.wallD);
      const ws = g(0.6, b, 9); warnSign(ws[0] - 2, ws[1] - 2);
      // přívodní kabel vn do terénu
      const k = g(-a, 0.4, 0); line(k[0] - 1, k[1], k[0] - 8, k[1] - 4, C.wire);
    }
    frontRods.forEach(drawRod);
  }

  // ── 16×16 pixel ikony (otázky, ukazatel postupu)
  function icon(canvas, name) {
    canvas.width = 16; canvas.height = 16;
    const c = canvas.getContext('2d');
    const px = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
    const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const disc = (cx, cy, r, col) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, col); };
    const K = '#3b2412';
    switch (name) {
      case 'sun':
        [[7, 0], [7, 1], [7, 14], [7, 15], [0, 7], [1, 7], [14, 7], [15, 7], [2, 2], [3, 3], [13, 2], [12, 3], [2, 13], [3, 12], [13, 13], [12, 12]].forEach(([x, y]) => px(x, y, '#f2a33a'));
        disc(7.5, 7.5, 5, '#e8952f'); disc(7.5, 7.5, 4, '#f7c948'); rect(5, 5, 2, 2, '#fff2b0'); break;
      case 'rain':
        disc(5, 6, 3, '#c9d3dc'); disc(9, 5, 4, '#dfe6ec'); disc(12, 7, 2, '#c9d3dc'); rect(3, 7, 11, 3, '#c9d3dc'); rect(3, 9, 11, 1, '#9aa8b5');
        [[4, 11], [4, 12], [8, 12], [8, 13], [12, 11], [12, 12], [6, 14], [10, 15]].forEach(([x, y]) => px(x, y, '#3f8fd6')); break;
      case 'probe':
        rect(0, 11, 16, 5, '#7a4a22'); rect(0, 10, 16, 1, '#5fb34a'); px(3, 14, '#a07a50'); px(11, 13, '#a07a50');
        [2, 6, 10, 14].forEach((x) => { rect(x, 5, 1, 9, '#c0c8d0'); px(x, 5, '#ffffff'); });
        rect(2, 4, 13, 1, '#d9534f'); rect(5, 1, 6, 3, '#3b4a57'); rect(6, 2, 4, 1, '#9be37a'); break;
      case 'pole':
        rect(7, 2, 2, 13, '#b6bbc0'); rect(8, 2, 1, 13, '#80868c'); rect(2, 3, 12, 1, '#73879a'); [2, 7, 13].forEach((x) => rect(x, 1, 1, 2, '#eef5ff'));
        rect(4, 7, 8, 5, '#5f806b'); for (let x = 5; x < 12; x += 2) rect(x, 8, 1, 4, '#47614f'); rect(4, 7, 8, 1, '#84a690'); rect(3, 12, 10, 1, '#4b5a68');
        rect(0, 15, 16, 1, '#5fb34a'); break;
      case 'ring':
        rect(0, 0, 16, 16, '#5fb34a'); for (let i = 0; i < 40; i++) px((i * 7) % 16, (i * 11) % 16, '#4b9137');
        for (let a = 0; a < 64; a++) { const t = a / 64 * 2 * Math.PI; px(Math.round(7.5 + 6.5 * Math.cos(t)), Math.round(7.5 + 6.5 * Math.sin(t)), '#e6ebf0'); px(Math.round(7.5 + 3 * Math.cos(t)), Math.round(7.5 + 3 * Math.sin(t)), '#e6ebf0'); }
        rect(7, 7, 2, 2, '#b6bbc0'); [[1, 7], [14, 8], [7, 1], [8, 14]].forEach(([x, y]) => px(x, y, '#f0b44a')); break;
      case 'bolt':
        disc(7.5, 7.5, 7, K); disc(7.5, 7.5, 6, '#3d4f8f');
        [[9, 2], [8, 3], [9, 3], [7, 4], [8, 4], [6, 5], [7, 5], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [8, 7], [9, 7], [7, 8], [8, 8], [6, 9], [7, 9], [6, 10], [5, 11], [6, 11], [5, 12]].forEach(([x, y]) => px(x, y, '#f7c948'));
        break;
      case 'map':
        rect(1, 2, 14, 12, '#f4e4bc'); rect(1, 2, 14, 1, '#c7924f'); rect(1, 13, 14, 1, '#c7924f'); rect(1, 2, 1, 12, '#c7924f'); rect(14, 2, 1, 12, '#c7924f');
        for (let x = 4; x < 14; x += 3) rect(x, 3, 1, 10, '#e6cf98'); for (let y = 5; y < 13; y += 3) rect(2, y, 12, 1, '#e6cf98');
        for (let a = 0; a < 40; a++) { const t = a / 40 * 2 * Math.PI; px(Math.round(8 + 4 * Math.cos(t)), Math.round(8 + 4 * Math.sin(t)), '#3f8fd6'); }
        rect(7, 7, 2, 2, '#d9534f'); break;
      case 'scroll':
        rect(3, 2, 10, 12, '#f4e4bc'); rect(2, 1, 12, 2, '#c7924f'); rect(2, 13, 12, 2, '#c7924f');
        [5, 7, 9].forEach((y) => rect(5, y, 6, 1, '#8a6a43')); rect(5, 11, 4, 1, '#8a6a43'); rect(10, 10, 2, 2, '#d9534f'); break;
      case 'check':
        [[3, 8], [4, 9], [5, 10], [6, 11], [7, 10], [8, 9], [9, 8], [10, 7], [11, 6], [12, 5]].forEach(([x, y]) => { rect(x, y, 2, 2, '#4caf50'); }); break;
      default: rect(4, 4, 8, 8, '#c7924f');
    }
  }
  function paintIcons(rootEl) {
    (rootEl || document).querySelectorAll('canvas[data-icon]').forEach((cv) => { if (!cv.dataset.drawn) { icon(cv, cv.dataset.icon); cv.dataset.drawn = '1'; } });
  }

  root.PixelCovers = { draw, icon, paintIcons, W, H };
})(typeof self !== 'undefined' ? self : this);
