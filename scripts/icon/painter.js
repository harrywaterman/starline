// The app icon, drawn: white pixel art on true black. A row of eight-point sparkle stars shrinking toward a
// vanishing point, a broken line of city lights on the horizon, and dashed road lines running out of the same
// point. White pixel stars over a runway, kin to the Horizon theme.
//
// Everything is drawn into a grid of art pixels and only then put on the tile, so there are no soft edges inside
// the art. The big sizes share one drawing (103 art pixels across the tile: 8 screen pixels each at 1024, one each
// at 128). The small sizes (64, 32, 16) are drawn again by hand on their own grids, one art pixel per screen
// pixel, with less in them, so the Dock and Finder list never show a blurred reduction.
//
// It runs in a browser page (scripts/icon/bake.mjs opens one and writes build/icon.png and build/icon.icns).
// The seed is fixed, so the same picture comes out every time.
(function () {
  'use strict';
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // What each drawing holds. Lengths and places are in art pixels of that drawing's own grid.
  //   stars    [x, y, arm length] along the line to the vanishing point
  //   vp       the vanishing point; the horizon sits one row under it
  //   roads    dashed lines out of the vanishing point: [end x, end y, first dash, growth, thick from, start]
  //   dotted   fine dotted lines: [end x, end y, first gap, gap growth]
  //   lights   how the horizon is filled: margin at each side, the gap round the road, and how dense
  const DRAWINGS = {
    103: {
      stars: [[26, 26, 18], [45, 40, 10], [57, 48, 5], [64, 53, 3], [68, 56, 1.5], [70, 58, 0.5], [72, 59, 0.5]],
      vp: [74, 61], roads: [[-6, 84, 2.2, 1.5, 2, 9], [8, 112, 2.2, 1.5, 0.62, 9]], dotted: [[56, 105, 0.04, 1.07], [112, 98, 0.05, 1.12]],
      lights: { margin: 5, gapL: 10, gapR: 7, blocks: true }, edge: 9,
    },
    51: {
      stars: [[13, 13, 9], [23, 20, 5], [29, 24, 2.5], [32, 26, 1.5], [34, 28, 0.5], [36, 29, 0.5]],
      vp: [37, 30], roads: [[-3, 42, 1.6, 1.5, 2, 5], [4, 56, 1.6, 1.5, 2, 5]], dotted: [[28, 52, 0.09, 1.07], [56, 49, 0.11, 1.1]],
      lights: { margin: 3, gapL: 5, gapR: 4, blocks: false }, edge: 4,
    },
    26: {
      stars: [[7, 7, 5], [14, 13, 1], [17, 15, 0.5]],
      vp: [19, 16], roads: [[-2, 21, 1.2, 1.6, 2, 3], [9, 26, 1.2, 1.6, 2, 3]], dotted: [[27, 24, 0.24, 1.1]],
      lights: { margin: 2, gapL: 3, gapR: 2, blocks: false }, edge: 2,
    },
    13: {
      stars: [[4, 4, 2.4], [7, 7, 1], [9, 8, 0.5]],
      vp: [10, 9], roads: [], dotted: [],
      lights: { margin: 1, gapL: 2, gapR: 1, blocks: false, sparse: true }, edge: 1,
    },
  };

  function draw(N) {
    const D = DRAWINGS[N], R = rng(1401);
    const g = new Uint8Array(N * N);
    const set = (x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) g[y * N + x] = 1; };
    const rect = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j); };
    const disc = (cx, cy, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * 0.8) set(cx + i, cy + j); };

    // one sparkle: a round core, four long tapering arms, four short diagonal ones
    function sparkle(cx, cy, len) {
      cx = Math.round(cx); cy = Math.round(cy);
      if (len < 0.8) { set(cx, cy); return; }
      if (len < 1.6) { set(cx, cy); set(cx - 1, cy); set(cx + 1, cy); set(cx, cy - 1); set(cx, cy + 1); return; }
      const hwMax = len / 7.5;
      const arm = (dx, dy, n) => {
        for (let d = 0; d <= n; d++) {
          const hw = Math.floor(Math.pow(1 - d / n, 2.2) * hwMax + 0.15);
          for (let k = -hw; k <= hw; k++) set(cx + dx * d + dy * k, cy + dy * d + dx * k);
        }
      };
      const h = Math.round(len), up = Math.round(len * 1.0), down = Math.round(len * 1.18);
      arm(1, 0, h); arm(-1, 0, h); arm(0, -1, up); arm(0, 1, down);
      disc(cx, cy, Math.max(0, Math.round(len * 0.13)));
      const dl = Math.round(len * 0.52);
      if (len >= 4) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        for (let d = 1; d <= dl; d++) {
          set(cx + sx * d, cy + sy * d);
          if (d < dl * 0.45 && len >= 9) { set(cx + sx * d + sx, cy + sy * d); set(cx + sx * d, cy + sy * d + sy); }
        }
      }
    }
    for (const [x, y, len] of D.stars) sparkle(x, y, len);

    // the horizon: a broken line of lights, with a gap where the road meets it
    const VP = D.vp, hy = VP[1] + 1, Lg = D.lights;
    for (let x = Lg.margin; x < N - Lg.margin; x++) {
      if (x > VP[0] - Lg.gapL && x < VP[0] + Lg.gapR) continue;
      if (Lg.sparse) { if ((x & 1) === 0 && R() < 0.7) set(x, hy); continue; }
      const city = x > VP[0] ? 0.62 : 0.42;
      if (R() < city) {
        set(x, hy);
        const r = R();
        if (r < 0.16) { set(x + 1, hy); x += 1; }
        else if (r < 0.30 && Lg.blocks) { rect(x, hy - 1, 2, 2); x += 1; }
        else if (r < 0.36) { set(x, hy - 1); }
        x += 1;
      } else if (R() < 0.3) x += 1;
    }

    // road lines out of the vanishing point: dashes that lengthen as they come toward us
    const RV = [VP[0], hy + 1];
    for (const [ex, ey, first, grow, thickFrom, t0] of D.roads) {
      const dx = ex - RV[0], dy = ey - RV[1], len = Math.hypot(dx, dy);
      let t = t0 / len, dash = first / len, on = true;
      while (t < 1) {
        if (on) {
          const n = Math.max(1, Math.round(dash * len));
          for (let i = 0; i <= n; i++) {
            const tt = t + (dash * i) / n; if (tt > 1) break;
            const x = RV[0] + dx * tt, y = RV[1] + dy * tt;
            if (x < D.edge) continue;                // no clipped stubs against the tile edge
            set(x, y); if (tt > thickFrom) set(x, Math.round(y) + 1);
          }
        }
        t += dash * (on ? 1 : 1.2); if (!on) dash *= grow; on = !on;
      }
    }
    for (const [ex, ey, g0, gk] of D.dotted) { const dx = ex - RV[0], dy = ey - RV[1]; let t = 0.16, gap = g0; while (t < 1) { set(RV[0] + dx * t, RV[1] + dy * t); t += gap; gap *= gk; } }
    return g;
  }

  // the macOS tile: an 824 square with superellipse corners, centred in a 1024 canvas, on a soft shadow
  function tilePath(ctx, s, inset) {
    const c = 512 * s, a = 412 * s - inset, n = 5;
    ctx.beginPath();
    for (let i = 0; i <= 360; i++) { const t = (i / 360) * Math.PI * 2, co = Math.cos(t), si = Math.sin(t); const px = c + a * Math.sign(co) * Math.pow(Math.abs(co), 2 / n), py = c + a * Math.sign(si) * Math.pow(Math.abs(si), 2 / n); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.closePath();
  }

  /** Paints the icon on a square canvas of one of the icon sizes (16, 32, 64, 128, 256, 512, 1024). */
  window.paintAstrolabeIcon = function (canvas) {
    const size = canvas.width, s = size / 1024, ctx = canvas.getContext('2d');
    const N = size >= 128 ? 103 : size >= 64 ? 51 : size >= 32 ? 26 : 13;
    const cell = size >= 128 ? size / 128 : 1;
    const g = draw(N);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.32)'; ctx.shadowBlur = 28 * s; ctx.shadowOffsetY = 12 * s; ctx.fillStyle = '#000'; tilePath(ctx, s, 0); ctx.fill(); ctx.restore();
    tilePath(ctx, s, 0); ctx.fillStyle = '#000'; ctx.fill();
    ctx.save(); tilePath(ctx, s, Math.min(1, s * 4)); ctx.clip();
    ctx.fillStyle = '#fff';
    const o = Math.round(100 * s + (size === 128 ? 0.5 : 0));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g[y * N + x]) ctx.fillRect(o + x * cell, o + y * cell, cell, cell);
    ctx.restore();
  };
})();
