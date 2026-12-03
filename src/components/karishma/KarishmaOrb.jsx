import React, { useEffect, useLayoutEffect, useRef } from "react";
import "./morph-orb.css";

/* ───────────────────────────── geometry ───────────────────────────── */
export const PILL_H = 60;
export const BALL_SMALL = 60;
export const ORB_D = 132;
export const ORB_R = 66;
export const CANVAS = 220;
export const CARD_H = 260;
export const FLY_D = 138;

export const pillW = () => Math.min(560, window.innerWidth - 32);
export const cardW = () =>
  Math.min(
    760,
    Math.max(340, window.innerWidth - (window.innerWidth > 768 ? 320 : 32))
  );
export const homeDy = () =>
  Math.min(190, Math.max(140, window.innerHeight * 0.22));

/* ───────────────────────── math + easing ───────────────────────── */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const fmt = (v) => String(Math.round(v * 1e4) / 1e4);
export const TAU = Math.PI * 2;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1,
    bx = 3 * (x2 - x1) - cx,
    ax = 1 - cx - bx;
  const cy = 3 * y1,
    by = 3 * (y2 - y1) - cy,
    ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-6) return t;
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0,
      hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const e = sx(t);
      if (Math.abs(e - x) < 1e-6) break;
      if (x > e) lo = t;
      else hi = t;
      t = (hi - lo) / 2 + lo;
    }
    return t;
  };
  const raw = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : sy(solve(x)));

  // 1024-entry LUT for O(1) evaluation with linear interpolation
  const LUT_SIZE = 1024;
  const lut = new Float32Array(LUT_SIZE + 1);
  for (let i = 0; i <= LUT_SIZE; i++) {
    lut[i] = raw(i / LUT_SIZE);
  }

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const pos = x * LUT_SIZE;
    const idx = pos | 0;
    const frac = pos - idx;
    return lut[idx] + (lut[idx + 1] - lut[idx]) * frac;
  };
}

export const E = {
  out: cubicBezier(0.22, 1, 0.36, 1),
  io: cubicBezier(0.65, 0, 0.35, 1),
  in: cubicBezier(0.4, 0, 1, 1),
  fly: cubicBezier(0.5, 0, 0.1, 1),
  grow: cubicBezier(0.3, 0, 0.2, 1),
  vortex: cubicBezier(0.6, 0, 0.2, 1),
  spring: cubicBezier(0.34, 1.4, 0.64, 1),
  card: cubicBezier(0.65, 0, 0.2, 1),
  lin: (t) => t,
};

export const bez = (t, p0, c, p2) =>
  (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2;

/* ───────────────────────── timeline data ───────────────────────── */
export const T = (ch, from, to, t0, t1, ease = E.io) => ({ ch, from, to, t0, t1, ease });

export const launchTracks = (g) => [
  T("w", g.pw, g.pw - 12, 0, 100, E.out),
  T("oInput", 1, 0, 0, 160, E.in),
  T("inScale", 1, 0.6, 0, 160, E.in),
  T("oGlow", 1, 0, 0, 300, E.out),
  T("oAur", 1, 0, 0, 300, E.out),
  T("w", g.pw - 12, BALL_SMALL, 100, 560, E.io),
  T("h", PILL_H, PILL_H + 6, 380, 500, E.out),
  T("h", PILL_H + 6, BALL_SMALL, 500, 620, E.out),
  T("oPill", 1, 0, 300, 560, E.out),
  T("oBall", 0, 1, 300, 560, E.out),
  T("u", 0, 1, 620, 1500, E.fly),
  T("w", BALL_SMALL, FLY_D, 620, 1300, E.grow),
  T("h", BALL_SMALL, FLY_D, 620, 1300, E.grow),
  T("w", FLY_D, ORB_D, 1300, 1500, E.out),
  T("h", FLY_D, ORB_D, 1300, 1500, E.out),
  T("cHalo", 0, 0.95, 620, 1500, E.out),
  T("trail", 0, 1, 700, 800, E.out),
  T("trail", 1, 0, 1300, 1500, E.in),
];

export const ASSEMBLE = [
  T("oRing", 1, 0, 0, 300, E.out),
  T("oBall", 1, 0, 0, 260, E.out),
  T("orb.k", 0, 1, 0, 800, E.out),
  T("orb.alpha", 0, 1, 0, 800, E.out),
  T("orb.spin", 0, 0.9, 0, 800, E.out),
  T("orb.pop", 1, 1.05, 0, 420, E.out),
  T("orb.pop", 1.05, 1, 420, 800, E.io),
  T("sOp", 0, 1, 300, 620, E.out),
  T("sTy", 6, 0, 300, 620, E.out),
];

export const RESOLVE = [
  T("orb.sweep", 0, 1, 0, 700, E.io),
  T("orb.spin", 0.9, 0.3, 0, 700, E.out),
  T("orb.gain", 1, 0, 0, 700, E.out),
  T("orb.floor", 0, 0.95, 400, 900, E.out),
  T("orb.rad", 0, 0.15, 400, 900, E.out),
  T("orb.pop", 1, 1.04, 600, 800, E.out),
  T("orb.pop", 1.04, 1, 800, 900, E.out),
];

export const CONDENSE = [
  T("orb.pop", 1, 1.06, 0, 120, E.out),
  T("sOp", 1, 0, 0, 160, E.in),
  T("sTy", 0, -6, 0, 160, E.in),
  T("orb.k", 1, 0, 120, 640, E.vortex),
  T("orb.vortex", 0, 1.6, 120, 640, E.vortex),
  T("oGreen", 0, 1, 260, 700, E.spring),
  T("gs", 0.55, 1, 260, 700, E.spring),
  T("pulse", 0, 1, 320, 760, E.out),
  T("oHalo", 0, 0.35, 380, 700, E.out),
  T("orb.alpha", 1, 0, 500, 800, E.out),
];

export const unfoldTracks = (g, tw) => [
  T("w", ORB_D, 124, 0, 90, E.in),
  T("h", ORB_D, 124, 0, 90, E.in),
  T("w", 124, g.cw, 90, 700, E.card),
  T("h", 124, CARD_H, 90, 700, E.out),
  T("r", ORB_D / 2, 20, 90, 700, E.io),
  T("oGreen", 1, 0, 200, 560, E.out),
  T("oCard", 0, 1, 200, 560, E.out),
  T("oHalo", 0.35, 0, 300, 700, E.out),
  T("cHalo", 0.95, 0.22, 300, 700, E.out),
  T("hOp", 0, 1, 520, 840, E.out),
  T("dotS", 0, 1, 520, 840, E.spring),
  T("wp", 0, 1, 600, 600 + tw, E.lin),
  T("bloom", 1, 0.625, 700, 1200, E.io),
];

export const condenseToPillTracks = (g) => [
  T("u", 1, 0, 0, 440, E.out),
  T("w", ORB_D, g.pw, 40, 460, E.out),
  T("h", ORB_D, PILL_H, 40, 460, E.out),
  T("r", ORB_D / 2, 999, 40, 400, E.out),
  T("oGreen", 1, 0, 0, 260, E.out),
  T("gs", 1, 0.7, 0, 260, E.out),
  T("oHalo", 0.35, 0, 0, 300, E.out),
  T("cHalo", 0.95, 0, 0, 380, E.out),
  T("oPill", 0, 1, 140, 440, E.out),
  T("oGlow", 0, 1, 160, 460, E.out),
  T("oAur", 0, 1, 160, 460, E.out),
  T("oRing", 0, 1, 160, 440, E.out),
  T("oInput", 0, 1, 220, 480, E.out),
  T("inScale", 0.92, 1, 220, 480, E.out),
];

export const R_OUT = [
  T("oInput", 1, 0, 0, 140, E.out),
  T("oPill", 1, 0, 0, 200, E.out),
  T("oGlow", 1, 0, 0, 200, E.out),
  T("oAur", 1, 0, 0, 200, E.out),
  T("oRing", 1, 0, 0, 200, E.out),
];
export const R_IN = [
  T("orb.alpha", 0, 1, 0, 200, E.out),
  T("sOp", 0, 1, 0, 200, E.out),
  T("cHalo", 0, 0.6, 0, 200, E.out),
];
export const R_RESOLVE = [
  T("orb.sweep", 0, 1, 0, 250, E.io),
  T("orb.floor", 0, 0.95, 0, 250, E.out),
];
export const R_CONDENSE = [
  T("oGreen", 0, 1, 0, 250, E.out),
  T("orb.alpha", 1, 0, 0, 250, E.out),
  T("sOp", 1, 0, 0, 250, E.out),
];
export const R_GREEN_OUT = [T("oGreen", 1, 0, 0, 120, E.out)];
export const rCardIn = (tw) => [
  T("oCard", 0, 1, 0, 250, E.out),
  T("hOp", 0, 1, 0, 250, E.out),
  T("wp", 0, 1, 0, tw, E.lin),
  T("bloom", 1, 0.625, 0, 250, E.out),
];

export const FADE = [
  "oGlow",
  "oAur",
  "oPill",
  "oBall",
  "oGreen",
  "oCard",
  "oRing",
  "oInput",
  "oHalo",
  "sOp",
  "orb.alpha",
  "trail",
];

export const INIT = {
  h: PILL_H,
  r: 999,
  oGlow: 1,
  oHalo: 0,
  oPill: 1,
  oBall: 0,
  oGreen: 0,
  oCard: 0,
  oRing: 1,
  oInput: 1,
  inScale: 1,
  oAur: 1,
  gs: 0.55,
  cs: 1,
  hOp: 0,
  dotS: 0,
  bloom: 1,
  u: 0,
  yOff: 0,
  trail: 0,
  pulse: -1,
  sOp: 0,
  sTy: 6,
  cHalo: 0,
  wp: 0,
  "orb.k": 0,
  "orb.alpha": 0,
  "orb.spin": 0,
  "orb.pop": 1,
  "orb.sweep": 0,
  "orb.vortex": 0,
  "orb.gain": 1,
  "orb.floor": 0,
  "orb.rad": 0,
};

/* ───────────────────────────── dotted orb ───────────────────────────── */
export const RINGS = 16;
export const DOT_LIST = (() => {
  const rand = mulberry32(7);
  const out = [];
  for (let k = 0; k < RINGS; k++) {
    const y = 1 - ((k + 0.5) / RINGS) * 2;
    const r = Math.sqrt(1 - y * y);
    const m = Math.max(4, Math.round(30 * r));
    for (let j = 0; j < m; j++) {
      const a = (j / m) * TAU + k * 0.35;
      out.push({
        x: Math.cos(a) * r,
        y,
        z: Math.sin(a) * r,
        u: (1 - y) / 2,
        seed: rand() * 6.283,
      });
    }
  }
  return out;
})();
export const N = DOT_LIST.length;
export const DX = Float32Array.from(DOT_LIST, (d) => d.x);
export const DY = Float32Array.from(DOT_LIST, (d) => d.y);
export const DZ = Float32Array.from(DOT_LIST, (d) => d.z);
export const DU = Float32Array.from(DOT_LIST, (d) => d.u);
export const DS = Float32Array.from(DOT_LIST, (d) => d.seed);

export const G_STEPS = 24,
  A_STEPS = 48;
export const COLORS = (() => {
  const out = [];
  for (let gi = 0; gi <= G_STEPS; gi++) {
    const g = gi / G_STEPS;
    const r = Math.round(lerp(255, 110, g)),
      gg = Math.round(lerp(255, 245, g)),
      b = Math.round(lerp(255, 190, g));
    for (let ai = 0; ai <= A_STEPS; ai++)
      out.push(`rgba(${r},${gg},${b},${(ai / A_STEPS).toFixed(3)})`);
  }
  return out;
})();

export const ORB_KEYS = [
  "k",
  "alpha",
  "spin",
  "sweep",
  "pop",
  "vortex",
  "gain",
  "floor",
  "rad",
];

export function createOrb(canvas, getSpeed = () => 1, isReduced = () => false) {
  const P = {
    k: 0,
    alpha: 0,
    spin: 0,
    rot: 0,
    sweep: 0,
    pop: 1,
    vortex: 0,
    gain: 1,
    floor: 0,
    rad: 0,
    prog: 0,
  };
  const ctx = canvas.getContext("2d");
  const lit = new Float32Array(N);
  const SX = new Float32Array(N),
    SY = new Float32Array(N),
    SR = new Float32Array(N),
    SD = new Float32Array(N);
  const SC = new Int16Array(N);
  const pw = [1, 0, 0, 0];
  let time = 0,
    raf = 0,
    last = 0,
    dead = false;

  // Zero-allocation batching buckets for Canvas 2D draw calls
  const COLOR_COUNT = COLORS.length;
  const head = new Int16Array(COLOR_COUNT);
  head.fill(-1);
  const next = new Int16Array(N);
  const activeColors = new Int16Array(N);

  const reset = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (ctx) ctx.clearRect(0, 0, CANVAS, CANVAS);
    P.k = 0;
    P.alpha = 0;
    P.spin = 0;
    P.rot = 0;
    P.sweep = 0;
    P.pop = 1;
    P.vortex = 0;
    P.gain = 1;
    P.floor = 0;
    P.rad = 0;
    P.prog = 0;
    lit.fill(0);
    pw[0] = 1;
    pw[1] = 0;
    pw[2] = 0;
    pw[3] = 0;
    time = isReduced() ? 1.2 : 0;
  };
  reset();

  if (!ctx) return { P, ensure() {}, reset, destroy() {} };

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(CANVAS * dpr);
  canvas.height = Math.round(CANVAS * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const S = 0.6,
    CP = Math.cos(0.35),
    SP = Math.sin(0.35),
    C0 = CANVAS / 2;

  const draw = (dt) => {
    ctx.clearRect(0, 0, CANVAS, CANVAS);
    time += dt;
    P.rot += P.spin * dt;
    const yaw = P.rot + P.vortex,
      cyw = Math.cos(yaw),
      syw = Math.sin(yaw);
    const stepW = dt / 0.35;
    for (let q = 0; q < 4; q++) {
      const d = (q === P.prog ? 1 : 0) - pw[q];
      pw[q] += Math.abs(d) <= stepW ? d : d > 0 ? stepW : -stepW;
    }
    const decay = Math.exp(-dt / 0.5);
    const h0 = (time * 300) % N,
      h3 = (time * 480) % N;
    const a1 = time * 0.8,
      b1 = Math.sin(time * 0.5) * 0.9;
    const f1x = Math.cos(b1) * Math.cos(a1),
      f1y = Math.sin(b1),
      f1z = Math.cos(b1) * Math.sin(a1);
    const a2 = time * 0.55 + 2.1,
      b2 = Math.cos(time * 0.42) * 0.9;
    const f2x = Math.cos(b2) * Math.cos(a2),
      f2y = Math.sin(b2),
      f2z = Math.cos(b2) * Math.sin(a2);
    const lat = Math.sin(time * 2.2);
    const swirlK = P.vortex * 1.5;

    for (let n = 0; n < N; n++) {
      const dx = DX[n],
        dy = DY[n],
        dz = DZ[n],
        u = DU[n];

      /* light programs: dots are lit in turn */
      let pulse = 0;
      if (pw[0] > 0.001) {
        let dd = Math.abs(n - h0);
        if (dd > N - dd) dd = N - dd;
        const v = Math.max(0, 1 - dd / 16);
        pulse = Math.max(pulse, v * v * pw[0]);
      }
      if (pw[1] > 0.001) {
        const v1 = Math.max(0, (dx * f1x + dy * f1y + dz * f1z - 0.72) / 0.28);
        const v2 = Math.max(0, (dx * f2x + dy * f2y + dz * f2z - 0.72) / 0.28);
        const v = Math.max(v1, v2);
        pulse = Math.max(pulse, v * v * pw[1]);
      }
      if (pw[2] > 0.001) {
        const e = dy - lat;
        const v = Math.max(0, 1 - (e * e) / 0.02);
        pulse = Math.max(pulse, v * v * pw[2]);
      }
      if (pw[3] > 0.001) {
        let dd = Math.abs(n - h3);
        if (dd > N - dd) dd = N - dd;
        const v = Math.max(0, 1 - dd / 22);
        pulse = Math.max(pulse, v * v * pw[3]);
      }
      const l = Math.max(lit[n] * decay, pulse * P.gain);
      lit[n] = l;

      /* per-dot appearance: top dots first, bottom collapse first */
      const ki = clamp01(P.k * (1 + S) - S * u);
      if (ki <= 0.001) {
        SC[n] = -1;
        continue;
      }
      const eo = E.out(ki),
        kk = eo * P.pop;

      const x1 = dx * cyw + dz * syw,
        z1 = -dx * syw + dz * cyw;
      const y2 = dy * CP - z1 * SP,
        z2 = dy * SP + z1 * CP;
      const f = 2.8 / (2.8 - z2),
        depth = (z2 + 1) / 2;
      let ox = x1 * ORB_R * kk * f,
        oy = -y2 * ORB_R * kk * f;
      if (swirlK > 0.001) {
        const sw = (1 - ki) * swirlK,
          cc = Math.cos(sw),
          ss = Math.sin(sw);
        const tx = ox * cc - oy * ss;
        oy = ox * ss + oy * cc;
        ox = tx;
      }

      const g = clamp01((P.sweep * 1.4 - u) / 0.4);
      let a =
        0.26 +
        0.05 * Math.sin(DS[n] + time * 1.6) * (1 - g) +
        0.44 * depth * depth +
        0.85 * l * (1 - g) +
        g * (0.65 + 0.35 * depth) +
        2.1 * g * (1 - g);
      a = Math.max(a, P.floor * (0.78 + 0.22 * depth));
      if (a > 1) a = 1;
      a *= eo * P.alpha;

      SX[n] = C0 + ox;
      SY[n] = C0 + oy;
      SD[n] = depth;
      SR[n] =
        (1.45 * (0.55 + 0.8 * depth) * f + 1.05 * l + g * 0.3) *
        (1 + P.rad) *
        (0.45 + 0.55 * eo);
      const ai = Math.round(a * A_STEPS),
        gi = Math.round(g * G_STEPS);
      SC[n] = ai <= 0 ? -1 : gi * (A_STEPS + 1) + ai;
    }

    /* two passes: back half first, then front half, batched by color */
    for (let pass = 0; pass < 2; pass++) {
      let numActive = 0;
      const isFront = pass === 1;
      for (let n = 0; n < N; n++) {
        const c = SC[n];
        if (c < 0 || (SD[n] >= 0.5) !== isFront) continue;
        if (head[c] === -1) {
          activeColors[numActive++] = c;
        }
        next[n] = head[c];
        head[c] = n;
      }
      for (let i = 0; i < numActive; i++) {
        const c = activeColors[i];
        ctx.fillStyle = COLORS[c];
        ctx.beginPath();
        let n = head[c];
        while (n !== -1) {
          const x = SX[n],
            y = SY[n],
            r = SR[n];
          if (r > 0) {
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, TAU);
          }
          n = next[n];
        }
        ctx.fill();
        head[c] = -1; // reset head cleanly for next pass
      }
    }
  };

  const frame = (now) => {
    raf = 0;
    if (dead) return;
    const dt = isReduced()
      ? 0
      : Math.max(0, Math.min(0.05, (now - last) / 1000)) * getSpeed();
    last = now;
    draw(dt);
    if (P.alpha > 0.002) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, CANVAS, CANVAS);
  };

  const ensure = () => {
    if (raf || dead || P.alpha <= 0.002) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const destroy = () => {
    dead = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  return { P, ensure, reset, destroy };
}

/* ───────────────────────────── Standalone Canvas Component ───────────────────────────── */
/**
 * KarishmaOrb: Authentic 21st.dev 3D Dotted Sphere Canvas Component
 * Matches the point-cloud renderer from the authoritative 21st.dev MorphOrb.
 */
export default function KarishmaOrb({
  phase = "idle",
  size = CANVAS,
  className = "",
}) {
  const canvasRef = useRef(null);
  const orbRef = useRef(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const orb = createOrb(canvas, () => 1, () => false);
    orbRef.current = orb;

    return () => {
      orb.destroy();
      orbRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const orb = orbRef.current;
    if (!orb) return;

    // Apply phase parameters directly to the 3D particle orb
    if (phase === "idle") {
      orb.P.k = 1;
      orb.P.alpha = 0.85;
      orb.P.spin = 0.25;
      orb.P.sweep = 0;
      orb.P.vortex = 0;
      orb.P.gain = 1;
      orb.P.floor = 0.1;
      orb.ensure();
    } else if (phase === "launch") {
      orb.P.k = 1;
      orb.P.alpha = 0.95;
      orb.P.spin = 0.7;
      orb.P.sweep = 0;
      orb.ensure();
    } else if (phase === "assemble") {
      orb.P.k = 1;
      orb.P.alpha = 1;
      orb.P.spin = 0.9;
      orb.P.sweep = 0;
      orb.ensure();
    } else if (phase === "think") {
      orb.P.k = 1;
      orb.P.alpha = 1;
      orb.P.spin = 0.9;
      orb.P.sweep = 0;
      orb.P.floor = 0.15;
      orb.ensure();
    } else if (phase === "resolve") {
      orb.P.k = 1;
      orb.P.alpha = 1;
      orb.P.sweep = 1;
      orb.P.spin = 0.3;
      orb.P.floor = 0.95;
      orb.ensure();
    } else if (phase === "condense") {
      orb.P.k = 0;
      orb.P.vortex = 1.6;
      orb.P.alpha = 0;
      orb.ensure();
    } else if (phase === "unfold" || phase === "answered") {
      orb.P.alpha = 0;
      orb.ensure();
    } else if (phase === "reset") {
      orb.reset();
    }
  }, [phase]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS}
      height={CANVAS}
      className={`mo-orb ${className}`}
      style={{
        width: size,
        height: size,
        display: "block",
        pointerEvents: "none",
      }}
      aria-hidden="true"
    />
  );
}
