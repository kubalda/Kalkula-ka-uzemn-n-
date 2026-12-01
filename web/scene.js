/*
 * scene.js – pixel-art krajina na pozadí (nebe, mraky, kopce, pole, vedení vn).
 * Kreslí se v nízkém rozlišení (šířka 320 px) a CSS ji zvětší bez vyhlazení.
 * Mraky se pomalu posouvají; při prefers-reduced-motion je obraz statický.
 */
(function () {
  'use strict';
  const cv = document.getElementById('scene-bg');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = 320;
  let H = 200, t0 = performance.now(), raf = 0, last = 0;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const C = {
    sky: ['#7ec8f2', '#8fd0f4', '#a3d9f6', '#b8e2f8', '#cdeafa'],
    sun: '#ffe27a', sunR: '#ffd04a',
    cloud: '#ffffff', cloudS: '#dceefb',
    hillFar: '#8ccf8a', hillFarD: '#7bbf79', hillNear: '#6dbb55', hillNearD: '#5ea94a',
    grass: '#5fb34a', grassD: '#52a03f', grassL: '#74c45c', dirt: '#8a5a2e',
    pole: '#b9bec3', poleD: '#868c92', wire: '#3a4651', ins: '#f4f8ff',
    flowers: ['#ffd84a', '#ff8fb1', '#ffffff', '#c58bff'], fence: '#a0682f', fenceD: '#6e4520'
  };
  const hash = (x, y) => (((x * 73856093) ^ (y * 19349663) ^ 0x2f6b3c1d) >>> 0);
  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, 1, 1); };
  const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); };

  function resize() {
    const vw = window.innerWidth || 800, vh = window.innerHeight || 600;
    H = Math.max(150, Math.round(W * vh / vw));
    cv.width = W; cv.height = H;
  }

  function cloud(x, y, s) {
    x = Math.round(x); y = Math.round(y);
    rect(x + 3 * s, y, 6 * s, 2 * s, C.cloud);
    rect(x + s, y + 2 * s, 12 * s, 2 * s, C.cloud);
    rect(x, y + 4 * s, 15 * s, 2 * s, C.cloud);
    rect(x + s, y + 6 * s, 13 * s, s, C.cloudS);
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    const horizon = Math.round(H * 0.58);
    // nebe – pásy s ditheringem
    const bands = C.sky.length, bh = horizon / bands;
    for (let i = 0; i < bands; i++) {
      rect(0, i * bh, W, bh + 1, C.sky[i]);
      if (i < bands - 1) for (let x = (i % 2); x < W; x += 2) px(x, Math.round((i + 1) * bh) - 1, C.sky[i + 1]);
    }
    // slunce
    const sx = W - 46, sy = Math.round(H * 0.12);
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const d = x * x + y * y; if (d <= 81) px(sx + x, sy + y, d > 60 ? C.sunR : C.sun); }
    // mraky (pomalý posun)
    const drift = reduce ? 0 : t * 2.2;
    [[20, 0.08, 2], [130, 0.16, 1], [215, 0.06, 1], [280, 0.2, 2]].forEach(([x0, yf, s], i) => {
      const span = W + 40 * s;
      const x = ((x0 + drift * (1 + i * 0.25)) % span) - 20 * s;
      cloud(x, Math.round(H * yf), s);
    });
    // vzdálené kopce
    for (let x = 0; x < W; x++) {
      const h = Math.round(horizon - 18 - 10 * Math.sin(x / 37) - 6 * Math.sin(x / 13 + 1));
      rect(x, h, 1, horizon - h + 1, (hash(x, 1) % 9 === 0) ? C.hillFarD : C.hillFar);
    }
    // bližší kopce
    for (let x = 0; x < W; x++) {
      const h = Math.round(horizon - 6 - 7 * Math.sin(x / 51 + 2) - 3 * Math.sin(x / 9));
      rect(x, h, 1, horizon - h + 2, (hash(x, 2) % 7 === 0) ? C.hillNearD : C.hillNear);
    }
    // pole (louka) s texturou a kytkami
    for (let y = horizon; y < H; y++) for (let x = 0; x < W; x++) {
      const n = hash(x, y) % 23;
      let c = n === 0 ? C.grassD : n === 1 ? C.grassL : C.grass;
      if (n === 2 && y > horizon + 6 && hash(y, x) % 5 === 0) c = C.flowers[hash(x + y, 7) % 4];
      px(x, y, c);
    }
    // vedení vn – betonové sloupy a dráty
    const poles = [];
    for (let i = 0; i < 4; i++) {
      const x = Math.round(30 + i * 88), base = horizon + 6 + i * 2, top = base - 34 - i;
      poles.push([x, top]);
      rect(x - 1, top, 2, base - top, C.pole); rect(x, top, 1, base - top, C.poleD);
      rect(x - 7, top + 2, 15, 1, C.poleD);
      [-7, 0, 7].forEach((dx) => { px(x + dx, top + 1, C.ins); px(x + dx, top, C.ins); });
    }
    for (let i = 0; i < poles.length - 1; i++) {
      const [x0, y0] = poles[i], [x1, y1] = poles[i + 1];
      [-7, 0, 7].forEach((dx) => {
        for (let k = 0; k <= 240; k++) {
          const u = k / 240;
          px(x0 + dx + (x1 - x0) * u, y0 + (y1 - y0) * u + 5 * 4 * u * (1 - u), C.wire);
        }
      });
    }
    // plot vpředu
    const fy = H - 14;
    for (let x = 4; x < W; x += 14) { rect(x, fy, 3, 12, C.fence); rect(x + 2, fy, 1, 12, C.fenceD); }
    rect(0, fy + 3, W, 2, C.fence); rect(0, fy + 8, W, 2, C.fence); rect(0, fy + 5, W, 1, C.fenceD); rect(0, fy + 10, W, 1, C.fenceD);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 100) return; // ~10 fps stačí
    last = now;
    frame(now);
  }
  resize();
  frame(performance.now());
  window.addEventListener('resize', () => { resize(); frame(performance.now()); });
  if (!reduce) {
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop);
    });
  }
})();
