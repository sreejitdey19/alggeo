"use strict";

/* ---------- Core Math & Canvas Helpers ---------- */
const $ = id => document.getElementById(id);
const PI = Math.PI, TAU = 2 * PI, SQ3 = Math.sqrt(3) / 2;
const CS = getComputedStyle(document.documentElement);
const V = name => CS.getPropertyValue("--" + name).trim();
const DPR = Math.min(2, window.devicePixelRatio || 1);

function cx(id, W, H) {
  const c = $(id);
  c.width = Math.round(W * DPR);
  c.height = Math.round(H * DPR);
  const g = c.getContext("2d");
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.W = W; g.H = H; g.cv = c;
  return g;
}

function drag(g, fn) {
  const c = g.cv;
  const handle = e => {
    const r = c.getBoundingClientRect();
    fn((e.clientX - r.left) / r.width * g.W, (e.clientY - r.top) / r.height * g.H, e.type);
  };
  c.addEventListener("pointerdown", e => {
    try { c.setPointerCapture(e.pointerId); } catch (_) {}
    handle(e);
  });
  c.addEventListener("pointermove", e => { if (e.buttons) handle(e); });
}

const mi = s => s.replace(/-/g, "\u2212");
/* integer -> Unicode superscript, e.g. -3 -> "\u207b\u00b3" (works in HTML and plain-text contexts) */
const sup2 = n => String(n).replace(/-/g, "\u207b").replace(/\d/g, d => "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079"[d]);
const fn = (v, d = 6) => {
  const a = Math.abs(v);
  if (a < 1e-12) return "0";
  return mi((a >= 1e7 || a < 1e-4) ? v.toExponential(d - 2) : String(+v.toPrecision(d)));
};
const fc = (z, d = 6) => {
  const m = Math.max(Math.abs(z[0]), Math.abs(z[1]));
  if (m < 1e-9) return "0";
  if (Math.abs(z[1]) < 1e-9 * m) return fn(z[0], d);
  if (Math.abs(z[0]) < 1e-9 * m) return fn(z[1], d) + "i";
  return fn(z[0], d) + (z[1] < 0 ? " \u2212 " : " + ") + fn(Math.abs(z[1]), d) + "i";
};

const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
const tbl = r => `<table class="v">${r.join("")}</table>`;

/* Complex arithmetic */
const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cd = (a, b) => {
  const q = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / q, (a[1] * b[0] - a[0] * b[1]) / q];
};
const ca = (a, b) => [a[0] + b[0], a[1] + b[1]];
const cs = (a, b) => [a[0] - b[0], a[1] - b[1]];
const ck = (k, a) => [k * a[0], k * a[1]];
const cabs = a => Math.hypot(a[0], a[1]);
const cpow = (a, n) => { let r = [1, 0]; for (let i = 0; i < n; i++) r = cm(r, a); return r; };
const qOf = t => { const r = Math.exp(-TAU * t[1]); return [r * Math.cos(TAU * t[0]), r * Math.sin(TAU * t[0])]; };

/* SL2(Z) operations */
const mob = (M, z) => {
  const [a, b, c, d] = M, nr = a * z[0] + b, ni = a * z[1], dr = c * z[0] + d, di = c * z[1], q = dr * dr + di * di;
  return [(nr * dr + ni * di) / q, (ni * dr - nr * di) / q];
};
const mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
const inv = M => [M[3], -M[1], -M[2], M[0]];
const Tm = n => [1, n, 0, 1], Sm = [0, -1, 1, 0];
const mat = M => mi(`(${M[0]} ${M[1]}; ${M[2]} ${M[3]})`);

function reduce(z) {
  let w = z.slice(), R = [1, 0, 0, 1], ops = [], g = 0;
  while (g++ < 200) {
    const n = Math.round(w[0]);
    if (n) {
      w = [w[0] - n, w[1]];
      R = mul(Tm(-n), R);
      ops.push({ t: "T", n: -n, msg: `Translate by $T^{${-n}}$ so $|\\operatorname{Re} z| \\le \\tfrac{1}{2}$.` });
      continue;
    }
    const q = w[0] * w[0] + w[1] * w[1];
    if (q < 1 - 1e-12) {
      const y0 = w[1];
      w = [-w[0] / q, w[1] / q];
      R = mul(Sm, R);
      ops.push({ t: "S", msg: `$|z| < 1$, apply $S$: $\\operatorname{Im} z$ grows from ${fn(y0, 3)} to ${fn(w[1], 3)}.` });
      continue;
    }
    break;
  }
  return { w, R, ops };
}

/* Colouring & Drawing Primitives */
const hsl = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  const f = n => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
};
const dcol = v => {
  const h = (Math.atan2(v[1], v[0]) / TAU + 1) % 1;
  const lg = Math.log2(Math.hypot(v[0], v[1]) + 1e-300);
  return hsl(h, 0.56, 0.40 + 0.24 * (lg - Math.floor(lg)));
};

function dot(g, x, y, r, col, ring) {
  g.fillStyle = col;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  if (ring) { g.strokeStyle = ring; g.lineWidth = 1.6; g.stroke(); }
}

function lab(g, t, x, y, col, sz, halo) {
  g.font = `${sz || 14}px Georgia, "Times New Roman", serif`;
  if (halo) {
    g.lineWidth = 3.2;
    g.strokeStyle = halo;
    g.lineJoin = "round";
    g.strokeText(t, x, y);
  }
  g.fillStyle = col;
  g.fillText(t, x, y);
}

function mk(W, H, x0, x1, y0) {
  const s = W / (x1 - x0);
  return { s, X: x => (x - x0) * s, Y: y => H - (y - y0) * s, ix: p => p / s + x0, iy: p => (H - p) / s + y0 };
}

function bitmap(w, h, fn) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d"), im = g.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const col = fn(i, j);
      if (!col) continue;
      const o = 4 * (j * w + i);
      im.data[o] = col[0] * 255;
      im.data[o + 1] = col[1] * 255;
      im.data[o + 2] = col[2] * 255;
      im.data[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}

/* ---------- q-Series & Weierstrass Functions ---------- */
const S3 = [], S5 = [];
for (let n = 1; n <= 80; n++) {
  let a = 0, b = 0;
  for (let d = 1; d <= n; d++) if (n % d === 0) { a += d ** 3; b += d ** 5; }
  S3[n] = a; S5[n] = b;
}

function Eis(w, t, N) {
  const q = qOf(t), k = w === 4 ? 240 : -504, Sg = w === 4 ? S3 : S5;
  let qn = [1, 0], s = [1, 0];
  for (let n = 1; n <= N; n++) { qn = cm(qn, q); s = ca(s, ck(k * Sg[n], qn)); }
  return s;
}

const G2 = (t, N = 14) => ck(4 * PI ** 4 / 3, Eis(4, t, N));
const G3 = (t, N = 14) => ck(8 * PI ** 6 / 27, Eis(6, t, N));
const DEL = (t, N = 14) => { const a = G2(t, N), b = G3(t, N); return cs(cpow(a, 3), ck(27, cm(b, b))); };

function J(t) {
  const q = qOf(t), e = Eis(4, t, 14);
  let pr = [1, 0], qn = [1, 0];
  for (let n = 1; n <= 14; n++) {
    qn = cm(qn, q);
    const p = [1 - qn[0], -qn[1]], p2 = cm(p, p), p4 = cm(p2, p2), p8 = cm(p4, p4);
    pr = cm(pr, cm(cm(p8, p8), p8));
  }
  return cd(cpow(e, 3), cm(q, pr));
}

function latsum(w, t, N) {
  let s = [0, 0];
  for (let m = -N; m <= N; m++) {
    for (let n = -N; n <= N; n++) {
      if (!m && !n) continue;
      s = ca(s, cd([1, 0], cpow([m * t[0] + n, m * t[1]], w)));
    }
  }
  return s;
}

const f1 = x => { const d = cs([1, 0], x); return cd(x, cm(d, d)); };
const g1f = x => { const d = cs([1, 0], x); return cd(cm(x, ca([1, 0], x)), cpow(d, 3)); };

function wp(z, t, wantD) {
  const t0 = z[1] / t[1], s0 = z[0] - t0 * t[0];
  const tt = t0 - Math.round(t0), ss = s0 - Math.round(s0);
  const zr = [ss + tt * t[0], tt * t[1]], q = qOf(t);
  const a = TAU * zr[0], r = Math.exp(-TAU * zr[1]);
  const u = [r * Math.cos(a), r * Math.sin(a)], ui = [Math.cos(a) / r, -Math.sin(a) / r];
  let P = ca([1 / 12, 0], f1(u)), D = wantD ? g1f(u) : null, qn = [1, 0];
  for (let n = 1; n <= 7; n++) {
    qn = cm(qn, q);
    const a1 = cm(qn, u), a2 = cm(qn, ui);
    P = ca(P, cs(ca(f1(a1), f1(a2)), ck(2, f1(qn))));
    if (wantD) D = ca(D, cs(g1f(a1), g1f(a2)));
  }
  return { p: ck(-4 * PI * PI, P), dp: wantD ? cm([0, -8 * PI ** 3], D) : null };
}

/* ---------- Tessellation of H ---------- */
const TT = 3, PF = [[-0.5, TT]];
for (let i = 0; i <= 16; i++) {
  const t = 2 * PI / 3 - PI / 3 * i / 16;
  PF.push([Math.cos(t), Math.sin(t)]);
}
PF.push([0.5, TT]);

function path(g, m, M) {
  g.beginPath();
  PF.forEach((p, i) => {
    const w = mob(M, p);
    g[i ? "lineTo" : "moveTo"](m.X(w[0]), m.Y(w[1]));
  });
  g.closePath();
}

const ODDK = new Set([6, 13, 11]);
const odd = M => ODDK.has(((M[0] & 1) << 3) | ((M[1] & 1) << 2) | ((M[2] & 1) << 1) | (M[3] & 1));
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const ec = {};

function elems(R, xl) {
  const k = R + "_" + xl;
  if (ec[k]) return ec[k];
  const L = [], nx = Math.ceil(xl) + 1;
  for (let n = -nx; n <= nx; n++) L.push([1, n, 0, 1]);
  for (let c = 1; c * c <= R; c++) {
    for (let d = -Math.floor(Math.sqrt(R - c * c)); d * d + c * c <= R; d++) {
      if (gcd(c, Math.abs(d)) !== 1) continue;
      let a = 0;
      while (((a * d) % c + c) % c !== 1 % c) a++;
      const b = (a * d - 1) / c, x0 = (a * c + b * d) / (c * c + d * d);
      for (let n = Math.ceil(-xl - x0) - 1; n <= xl - x0 + 1; n++) {
        L.push([a + n * c, b + n * d, c, d]);
      }
    }
  }
  return ec[k] = L;
}

function tiles(g, m, L) {
  L.forEach(M => {
    path(g, m, M);
    const id = M[0] === 1 && M[1] === 0 && M[2] === 0 && M[3] === 1;
    g.fillStyle = id ? V("tile-id") : (odd(M) ? V("tile-a") : V("tile-b"));
    g.fill();
    g.strokeStyle = V("rule");
    g.lineWidth = 1;
    g.stroke();
  });
}

/* =====================================================================
   Figure 1: Chord and Tangent on a Real Curve
   ===================================================================== */
const g1 = cx("c1", 560, 480), X1 = x => 280 + x * 56, Y1 = y => 240 - y * 56;
const PRE1 = [
  { n: "y² = x³ − x", A: -1, B: 0, P: [-0.5, 1], Q: [1.5, 1], note: "j = 1728. E(ℚ) has four points: O, (0, 0), (1, 0), and (−1, 0) (Example 9.3)." },
  { n: "y² = x³ + 1", A: 0, B: 1, P: [0, 1], Q: [2, 1], note: "j = 0. The tangent at (0, 1) is horizontal with a triple intersection, so 3P = O." },
  { n: "y² = x³ − 2", A: 0, B: -2, P: [3, 1], Q: [3, 1], note: "(3, 5) generates E(ℚ) ≅ ℤ. Here Q = P, giving 2P = (1.29, −0.383)." },
  { n: "y² = x³ − 4x", A: -4, B: 0, P: [-1, 1], Q: [3, 1], note: "Same j = 1728 as y² = x³ − x. Isomorphic over ℝ via u = √2, but distinct over ℚ." },
  { n: "y² = x³ + x + 1", A: 1, B: 1, P: [0, 1], Q: [1, 1], note: "Δ < 0: single connected real component." },
  { n: "y² = x³ − 3x + 2 (singular)", A: -3, B: 2, P: [-1, 1], Q: [2, 1], note: "x³ − 3x + 2 = (x − 1)²(x + 2) has a node at (1, 0). Since Δ = 0, this is singular." }
];

const F1 = { A: -1, B: 0, u: 1, P: { x: -0.5, s: 1 }, Q: { x: 1.5, s: 1 }, note: PRE1[0].note, drag: null };
const ab = () => [F1.A * F1.u ** 4, F1.B * F1.u ** 6];
const sing1 = () => Math.abs(4 * F1.A ** 3 + 27 * F1.B ** 2) < 1e-9;

function realRoots(A, B) {
  const D = 4 * A ** 3 + 27 * B * B;
  if (Math.abs(A) < 1e-12 && Math.abs(B) < 1e-12) return [0];
  if (Math.abs(D) < 1e-9 * (1 + Math.abs(A) ** 3 + B * B)) {
    const d = -3 * B / (2 * A);
    return [d, -2 * d].sort((a, b) => a - b);
  }
  if (D < 0) {
    const m = 2 * Math.sqrt(-A / 3);
    const th = Math.acos(Math.max(-1, Math.min(1, (3 * B / (2 * A)) * Math.sqrt(-3 / A)))) / 3;
    return [0, 1, 2].map(k => m * Math.cos(th - TAU * k / 3)).sort((a, b) => a - b);
  }
  const w = Math.sqrt(D / 108);
  return [Math.cbrt(-B / 2 + w) + Math.cbrt(-B / 2 - w)];
}

function branches(A, B, xa, xb) {
  const f = x => x * x * x + A * x + B;
  const r = realRoots(A, B).filter(x => x > xa && x < xb);
  const p = [xa, ...r, xb], out = [];
  for (let i = 0; i < p.length - 1; i++) {
    if (f((p[i] + p[i + 1]) / 2) > 1e-12) out.push([p[i], p[i + 1]]);
  }
  return out;
}

const pt1 = p => {
  const [A, B] = ab();
  return [p.x, p.s * Math.sqrt(Math.max(0, p.x ** 3 + A * p.x + B))];
};

function fix1(p) {
  const [A, B] = ab(), f = x => x * x * x + A * x + B;
  if (f(p.x) >= 0) return;
  for (let d = 0.005; d < 15; d += 0.005) {
    for (const x of [p.x + d, p.x - d]) {
      if (f(x) >= 0) { p.x = x; return; }
    }
  }
}

function snap1(px, py) {
  const [A, B] = ab(), f = x => x * x * x + A * x + B;
  let best = null, bd = 1e18;
  branches(A, B, -5, 5).forEach(([a, b]) => {
    for (let k = 0; k <= 300; k++) {
      const x = a + (b - a) * (1 - Math.cos(PI * k / 300)) / 2;
      const y = Math.sqrt(Math.max(0, f(x)));
      for (const s of [1, -1]) {
        const dx = X1(x) - px, dy = Y1(s * y) - py, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = { x, s }; }
      }
    }
  });
  return best;
}

function addPts(A, P, Q) {
  let m;
  if (Math.abs(P[0] - Q[0]) > 1e-7) {
    m = (Q[1] - P[1]) / (Q[0] - P[0]);
  } else if (Math.abs(P[1] + Q[1]) < 1e-7 || Math.abs(P[1]) < 1e-7) {
    return { O: true };
  } else {
    m = (3 * P[0] ** 2 + A) / (2 * P[1]);
  }
  const x3 = m * m - P[0] - Q[0], yR = m * (x3 - P[0]) + P[1];
  return { m, R: [x3, yR], S: [x3, -yR] };
}

const eqn = (A, B) => {
  const t = (v, s) => Math.abs(v) < 1e-12 ? "" : (v < 0 ? " \u2212 " : " + ") + (Math.abs(Math.abs(v) - 1) < 1e-12 && s ? "" : fn(Math.abs(v), 4)) + s;
  return "y² = x³" + t(A, "x") + t(B, "");
};

function syncPointInputs() {
  $("in1Px").value = +F1.P.x.toFixed(4);
  $("in1Qx").value = +F1.Q.x.toFixed(4);
  document.querySelectorAll("#sg1P button").forEach(b => b.classList.toggle("on", +b.dataset.s === F1.P.s));
  document.querySelectorAll("#sg1Q button").forEach(b => b.classList.toggle("on", +b.dataset.s === F1.Q.s));
}

function draw1() {
  const g = g1, [A, B] = ab(), f = x => x * x * x + A * x + B, D0 = 4 * F1.A ** 3 + 27 * F1.B ** 2, sing = sing1();
  syncPointInputs();

  g.fillStyle = V("surface");
  g.fillRect(0, 0, 560, 480);
  g.lineWidth = 1;
  g.strokeStyle = V("rule");
  g.fillStyle = V("muted");
  g.font = "11px system-ui, sans-serif";

  for (let k = -4; k <= 4; k++) {
    g.beginPath();
    g.moveTo(X1(k), 0); g.lineTo(X1(k), 480);
    g.moveTo(0, Y1(k)); g.lineTo(560, Y1(k));
    g.stroke();
    if (k !== 0) {
      g.fillText(mi(String(k)), X1(k) - 4, Y1(0) + 14);
      g.fillText(mi(String(k)), X1(0) + 6, Y1(k) + 4);
    }
  }

  g.strokeStyle = V("muted");
  g.beginPath();
  g.moveTo(0, Y1(0)); g.lineTo(560, Y1(0));
  g.moveTo(X1(0), 0); g.lineTo(X1(0), 480);
  g.stroke();

  g.save();
  g.beginPath();
  g.rect(0, 0, 560, 480);
  g.clip();
  g.strokeStyle = V("blue");
  g.lineWidth = 2.6;

  branches(A, B, -5, 5).forEach(([a, b]) => {
    for (const sg of [1, -1]) {
      g.beginPath();
      for (let k = 0; k <= 240; k++) {
        const x = a + (b - a) * (1 - Math.cos(PI * k / 240)) / 2;
        g[k ? "lineTo" : "moveTo"](X1(x), Y1(sg * Math.sqrt(Math.max(0, f(x)))));
      }
      g.stroke();
    }
  });

  let info = [];
  if (sing) {
    const d = Math.abs(F1.A) < 1e-12 ? 0 : -3 * F1.B / (2 * F1.A) * F1.u ** 2;
    g.restore();
    dot(g, X1(d), Y1(0), 5.5, V("red"), V("surface"));
    lab(g, "singular point", X1(d) + 10, Y1(0) - 10, V("red"), 14, V("surface"));
    info = [row("Curve", eqn(A, B)), row("Δ", "0 (singular)"), row("j(E)", "undefined")];
    $("b1Step").disabled = true;
  } else {
    const P = pt1(F1.P), Q = pt1(F1.Q), r = addPts(A, P, Q);
    $("b1Step").disabled = !!r.O;

    g.strokeStyle = V("ink");
    g.lineWidth = 1.7;
    g.beginPath();
    if (r.O) {
      g.moveTo(X1(P[0]), 0);
      g.lineTo(X1(P[0]), 480);
    } else {
      const L = x => r.m * (x - P[0]) + P[1];
      g.moveTo(-10, Y1(L((-10 - 280) / 56)));
      g.lineTo(570, Y1(L((570 - 280) / 56)));
    }
    g.stroke();
    g.restore();

    if (!r.O) {
      g.strokeStyle = V("gold");
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(X1(r.R[0]), Y1(r.R[1]));
      g.lineTo(X1(r.S[0]), Y1(r.S[1]));
      g.stroke();
      g.setLineDash([]);
    }

    const same = Math.abs(P[0] - Q[0]) < 1e-7 && Math.abs(P[1] - Q[1]) < 1e-7;
    if (!r.O) {
      dot(g, X1(r.R[0]), Y1(r.R[1]), 5, V("red"), V("surface"));
      lab(g, "R", X1(r.R[0]) - 18, Y1(r.R[1]) + 16, V("red"), 15, V("surface"));
      dot(g, X1(r.S[0]), Y1(r.S[1]), 6.5, V("gold"), V("surface"));
      lab(g, "P + Q", X1(r.S[0]) + 10, Y1(r.S[1]) + 17, V("gold"), 15, V("surface"));
    } else {
      lab(g, "P + Q = O (vertical line)", X1(P[0]) + 10, 26, V("gold"), 15, V("surface"));
    }

    dot(g, X1(P[0]), Y1(P[1]), 6.5, V("blue"), V("surface"));
    dot(g, X1(Q[0]), Y1(Q[1]), 6.5, V("teal"), V("surface"));
    lab(g, same ? "P = Q" : "P", X1(P[0]) - (same ? 46 : 20), Y1(P[1]) - 11, V("blue"), 15, V("surface"));
    if (!same) lab(g, "Q", X1(Q[0]) + 9, Y1(Q[1]) - 11, V("teal"), 15, V("surface"));

    const j = 1728 * 4 * F1.A ** 3 / D0, co = D0 < 0 ? 2 : 1;
    const pc = p => `(${fn(p[0], 4)}, ${fn(p[1], 4)})`;
    info = [
      row("Curve", eqn(A, B)),
      row("Δ", `${fn(-16 * D0 * F1.u ** 12, 5)} (${D0 < 0 ? "> 0" : "< 0"})`),
      row("j(E)", fn(j, 6)),
      row("Components", co),
      row("P", pc(P)),
      row("Q", pc(Q)),
      row("Line slope", r.O ? "∞ (vertical)" : fn(r.m, 5)),
      row("Third root R", r.O ? "O" : pc(r.R)),
      row("Sum P + Q", r.O ? "O" : pc(r.S))
    ];
    if (F1.u !== 1) info.splice(1, 0, row("Scaling u", `${fn(F1.u, 3)}`));
  }

  lab(g, "O at infinity ↑", 288, 16, V("muted"), 12);
  $("o1").innerHTML = tbl(info) + (F1.note ? `<div class="note">${F1.note}</div>` : "");
}

$("p1").innerHTML = PRE1.map((p, i) => `<option value="${i}">${p.n}</option>`).join("");

function setPre1(i) {
  const p = PRE1[i];
  Object.assign(F1, { A: p.A, B: p.B, u: 1, P: { x: p.P[0], s: p.P[1] }, Q: { x: p.Q[0], s: p.Q[1] }, note: p.note });
  $("s1A").value = Math.round(F1.A * 10);
  $("s1B").value = Math.round(F1.B * 10);
  $("s1U").value = Math.round(F1.u * 100);
  $("v1A").textContent = fn(F1.A, 3);
  $("v1B").textContent = fn(F1.B, 3);
  $("v1U").textContent = F1.u.toFixed(2);
  fix1(F1.P); fix1(F1.Q);
  draw1();
}

["s1A", "s1B", "s1U"].forEach(id => $(id).oninput = () => {
  F1.A = +$("s1A").value / 10;
  F1.B = +$("s1B").value / 10;
  F1.u = +$("s1U").value / 100;
  F1.note = "";
  $("v1A").textContent = fn(F1.A, 3);
  $("v1B").textContent = fn(F1.B, 3);
  $("v1U").textContent = F1.u.toFixed(2);
  fix1(F1.P); fix1(F1.Q);
  draw1();
});

$("in1Px").onchange = () => {
  const v = parseFloat($("in1Px").value);
  if (!isNaN(v)) { F1.P.x = v; fix1(F1.P); F1.note = ""; draw1(); }
};
$("in1Qx").onchange = () => {
  const v = parseFloat($("in1Qx").value);
  if (!isNaN(v)) { F1.Q.x = v; fix1(F1.Q); F1.note = ""; draw1(); }
};
$("sg1P").onclick = e => {
  const b = e.target.closest("button");
  if (b) { F1.P.s = +b.dataset.s; F1.note = ""; draw1(); }
};
$("sg1Q").onclick = e => {
  const b = e.target.closest("button");
  if (b) { F1.Q.s = +b.dataset.s; F1.note = ""; draw1(); }
};

$("p1").onchange = () => setPre1(+$("p1").value);
$("b1Q").onclick = () => { F1.Q = { x: F1.P.x, s: F1.P.s }; F1.note = ""; draw1(); };
$("b1N").onclick = () => { F1.Q = { x: F1.P.x, s: -F1.P.s }; F1.note = ""; draw1(); };
$("b1Step").onclick = () => {
  if (sing1()) return;
  const [A] = ab(), r = addPts(A, pt1(F1.P), pt1(F1.Q));
  if (!r.O) {
    F1.P = { x: r.S[0], s: r.S[1] >= 0 ? 1 : -1 };
    F1.note = "Stepped: P replaced by P + Q.";
    draw1();
  }
};

drag(g1, (px, py, type) => {
  if (sing1()) return;
  const p = pt1(F1.P), q = pt1(F1.Q);
  if (type === "pointerdown") {
    const dp = Math.hypot(X1(p[0]) - px, Y1(p[1]) - py);
    const dq = Math.hypot(X1(q[0]) - px, Y1(q[1]) - py);
    F1.drag = dp <= dq ? "P" : "Q";
  }
  const s = snap1(px, py);
  if (s && F1.drag) { F1[F1.drag] = s; F1.note = ""; draw1(); }
});

/* =====================================================================
   Figure 2: Lattice, Weierstrass p, and Torus
   ===================================================================== */
const g2c = cx("c2", 900, 440), gT = cx("c2t", 420, 320),
F2 = { t: [0, 1], z: [0.3, 0.35], A: -1, B: 0, scale: [1, 0], curveMode: true },
S2 = 175;
let off2 = null;
const X2 = x => 450 + x * S2, Y2 = y => 220 - y * S2;

function paint2() {
  off2 = bitmap(450, 220, (i, j) => dcol(wp([((2 * i + 1) - 450) / S2, (220 - (2 * j + 1)) / S2], F2.t, false).p));
}

function arrows(g, p0, p1, n, col) {
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  g.fillStyle = col;
  for (let k = 0; k < n; k++) {
    const o = (k - (n - 1) / 2) * 9, cx_ = mx + Math.cos(a) * o, cy = my + Math.sin(a) * o;
    g.beginPath();
    g.moveTo(cx_ + Math.cos(a) * 6, cy + Math.sin(a) * 6);
    g.lineTo(cx_ + Math.cos(a + 2.5) * 7, cy + Math.sin(a + 2.5) * 7);
    g.lineTo(cx_ + Math.cos(a - 2.5) * 7, cy + Math.sin(a - 2.5) * 7);
    g.closePath();
    g.fill();
  }
}

function draw2() {
  const g = g2c, t = F2.t;
  g.drawImage(off2, 0, 0, 900, 440);
  const hl = (pts, w) => {
    g.beginPath();
    pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](X2(p[0]), Y2(p[1])));
    g.closePath();
    g.lineJoin = "round";
    g.strokeStyle = "rgba(0,0,0,.75)";
    g.lineWidth = w + 2.5;
    g.stroke();
    g.strokeStyle = "#fff";
    g.lineWidth = w;
    g.stroke();
  };
  hl([[0, 0], [1, 0], [1 + t[0], t[1]], [t[0], t[1]]], 1.8);

  for (let m = -8; m <= 8; m++) {
    for (let n = -8; n <= 8; n++) {
      const p = [n + m * t[0], m * t[1]];
      if (Math.abs(X2(p[0]) - 450) < 470 && Math.abs(Y2(p[1]) - 220) < 240) {
        dot(g, X2(p[0]), Y2(p[1]), 3.2, "#111", "#fff");
      }
    }
  }
  const H = "rgba(255,255,255,.92)";
  lab(g, "0", X2(0) - 14, Y2(0) + 16, "#111", 14, H);
  lab(g, "1", X2(1) + 6, Y2(0) + 16, "#111", 14, H);
  lab(g, "τ", X2(t[0]) - 14, Y2(t[1]) - 6, "#111", 15, H);
  dot(g, X2(F2.z[0]), Y2(F2.z[1]), 6, "#fff", "#000");
  lab(g, "z", X2(F2.z[0]) + 9, Y2(F2.z[1]) - 8, "#111", 16, H);
}

function drawT() {
  const g = gT, t = F2.t, W = 1 + Math.abs(t[0]), s = Math.min(300 / W, 230 / t[1]);
  const x0 = (420 - W * s) / 2 - Math.min(0, t[0]) * s, y0 = (320 + t[1] * s) / 2;
  const P = (a, b) => [x0 + (a + b * t[0]) * s, y0 - b * t[1] * s];

  g.fillStyle = V("surface");
  g.fillRect(0, 0, 420, 320);
  const c = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
  g.beginPath();
  c.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0], p[1]));
  g.closePath();
  g.fillStyle = V("tile-a");
  g.fill();

  g.lineWidth = 2;
  g.strokeStyle = V("blue");
  g.beginPath(); g.moveTo(...c[0]); g.lineTo(...c[1]); g.moveTo(...c[3]); g.lineTo(...c[2]); g.stroke();
  g.strokeStyle = V("gold");
  g.beginPath(); g.moveTo(...c[0]); g.lineTo(...c[3]); g.moveTo(...c[1]); g.lineTo(...c[2]); g.stroke();

  arrows(g, c[0], c[1], 1, V("blue")); arrows(g, c[3], c[2], 1, V("blue"));
  arrows(g, c[0], c[3], 2, V("gold")); arrows(g, c[1], c[2], 2, V("gold"));
  c.forEach(p => dot(g, p[0], p[1], 3.5, V("ink")));

  const t0 = F2.z[1] / t[1], s0 = F2.z[0] - t0 * t[0];
  const tt = t0 - Math.floor(t0), ss = s0 - Math.floor(s0), zp = P(ss, tt);
  dot(g, zp[0], zp[1], 6, V("red"), V("surface"));
  lab(g, "z mod Λ", zp[0] + 9, zp[1] - 8, V("red"), 14, V("surface"));
  lab(g, "ℂ/Λ", 12, 24, V("muted"), 16);
}

function latticeScaleForCurve(A, B, tau) {
  const target2 = [-4 * A, 0], target3 = [-4 * B, 0];
  const base2 = G2(tau), base3 = G3(tau);

  const roots = (z, n) => {
    const r = Math.pow(cabs(z), 1 / n);
    const a = Math.atan2(z[1], z[0]);
    return Array.from({ length: n }, (_, k) => [
      r * Math.cos((a + 2 * PI * k) / n),
      r * Math.sin((a + 2 * PI * k) / n)
    ]);
  };

  let candidates;
  if (Math.abs(A) > 1e-12)
    candidates = roots(cd(base2, target2), 4);
  else if (Math.abs(B) > 1e-12)
    candidates = roots(cd(base3, target3), 6);
  else return null;

  return candidates.sort((u, v) => {
    const err = w =>
      cabs(cs(cd(base3, cpow(w, 6)), target3)) /
      (1 + cabs(target3));
    return err(u) - err(v);
  })[0];
}

function setCurve2(A, B) {
  const D = 4 * A ** 3 + 27 * B * B;

  if (!Number.isFinite(A) || !Number.isFinite(B) || Math.abs(D) < 1e-10) {
    $("status2").textContent =
      "Singular curve: 4A³ + 27B² = 0. Choose nonsingular A, B.";
    return;
  }

  const tau = tauOfCurve(A, B);
  if (!tau) {
    $("status2").textContent =
      "Could not determine a period ratio for these coefficients.";
    return;
  }

  const scale = latticeScaleForCurve(A, B, tau);
  if (!scale || !Number.isFinite(scale[0]) || !Number.isFinite(scale[1])) {
    $("status2").textContent = "Could not determine a finite lattice scale.";
    return;
  }

  F2.A = A;
  F2.B = B;
  F2.t = tau;
  F2.scale = scale;
  F2.curveMode = true;

  $("s2a").value = Math.max(-100, Math.min(100, Math.round(tau[0] * 100)));
  $("s2b").value = Math.max(50, Math.min(250, Math.round(tau[1] * 100)));

  $("v2a").textContent = fn(tau[0], 3);
  $("v2b").textContent = fn(tau[1], 3);

  $("status2").textContent =
    `E: y² = x³ ${A < 0 ? "−" : "+"} ${fn(Math.abs(A), 4)}x ${B < 0 ? "−" : "+"} ${fn(Math.abs(B), 4)} · lattice computed`;

  paint2();
  draw2();
  drawT();
  out2();
}


function out2() {
  const t = F2.t;
  const r = wp(F2.z, t, true);
  const w = F2.scale;
  const p = cd(r.p, cpow(w, 2));
  const dp = cd(r.dp, cpow(w, 3));

  const g2 = cd(G2(t), cpow(w, 4));
  const g3 = cd(G3(t), cpow(w, 6));

  const l2 = cd(ck(60, latsum(4, t, 100)), cpow(w, 4));
  const l3 = cd(ck(140, latsum(6, t, 100)), cpow(w, 6));

  const lhs = cm(dp, dp);
  const rhs = cs(cs(ck(4, cpow(p, 3)), cm(g2, p)), g3);

  const t0 = F2.z[1] / t[1];
  const s0 = F2.z[0] - t0 * t[0];
  const tt = t0 - Math.floor(t0);
  const ss = s0 - Math.floor(s0);

  $("o2").innerHTML = tbl([
    row("Curve", `y² = x³ ${F2.A < 0 ? "−" : "+"} ${fn(Math.abs(F2.A), 5)}x ${F2.B < 0 ? "−" : "+"} ${fn(Math.abs(F2.B), 5)}`),
    row("τ", fc(t, 5)),
    row("ω₁ (scale)", fc(w, 5)),
    row("ω₂ = ω₁τ", fc(cm(w, t), 5)),
    row("Λ", "ω₁ℤ + ω₂ℤ"),
    row("ζ = z/ω₁", fc(F2.z, 5)),
    row("z mod Λ", `(${fn(ss, 4)}, ${fn(tt, 4)})`),
    row("℘(z)", fc(p)),
    row("℘′(z)", fc(dp)),
    row("℘′(z)²", fc(lhs)),
    row("4℘³ − g₂℘ − g₃", fc(rhs)),
    row("g₂ target = −4A", fc([-4 * F2.A, 0])),
    row("g₂ lattice sum", fc(l2)),
    row("g₃ target = −4B", fc([-4 * F2.B, 0])),
    row("g₃ lattice sum", fc(l3)),
    row("Δ = g₂³ − 27g₃²", fc(cs(cpow(g2, 3), ck(27, cm(g3, g3))))),
    row("j(τ)", fc(J(t)))
  ]);
}


function upd2() {
  F2.t = [+$("s2a").value / 100, +$("s2b").value / 100];
  F2.scale = [1, 0];
  F2.curveMode = false;

  $("status2").textContent =
    "Free lattice mode: choose τ directly; enter A and B and press Compute lattice to return to curve mode.";

  $("v2a").textContent = fn(F2.t[0], 3);
  $("v2b").textContent = fn(F2.t[1], 3);

  paint2();
  draw2();
  drawT();
  out2();
}

["s2a", "s2b"].forEach(id => $(id).oninput = upd2);
$("b2Curve").onclick = () =>
  setCurve2(+$("in2A").value, +$("in2B").value);
$("bar2").onclick = e => {
  const b = e.target.closest("button");
  if (!b) return;
  const [a, c] = b.dataset.t.split(",").map(Number);
  $("s2a").value = Math.round(a * 100);
  $("s2b").value = Math.round(c * 100);
  upd2();
};
drag(g2c, (px, py) => { F2.z = [(px - 450) / S2, (220 - py) / S2]; draw2(); drawT(); out2(); });

/* =====================================================================
   Figure 3: SL2(Z) Action & Reduction into F
   ===================================================================== */
const g3c = cx("c3", 900, 520), gL = cx("c3l", 480, 250), m3 = mk(900, 520, -2.5, 2.5, 0);
const F3 = { z0: [0.2, 1.3], G: [1, 0, 0, 1], zc: [0.2, 1.3], hist: [], trail: [], busy: false };

function rotI(z, th) {
  const w = cd([z[0], z[1] - 1], [z[0], z[1] + 1]);
  const u = cm(w, [Math.cos(th), Math.sin(th)]);
  const r = cd([1 + u[0], u[1]], [1 - u[0], -u[1]]);
  return [-r[1], r[0]];
}

function draw3() {
  const g = g3c, m = m3, L = elems(+$("r3").value, 2.6);
  g.fillStyle = V("surface");
  g.fillRect(0, 0, 900, 520);
  if ($("k3t").checked) tiles(g, m, L);

  const rd = reduce(F3.zc), T = inv(rd.R);
  path(g, m, T);
  g.globalAlpha = 0.28; g.fillStyle = V("gold"); g.fill();
  g.globalAlpha = 1; g.strokeStyle = V("gold"); g.lineWidth = 2.4; g.stroke();

  g.strokeStyle = V("muted"); g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, m.Y(0)); g.lineTo(900, m.Y(0)); g.stroke();

  if ($("k3o").checked) {
    L.forEach(M => {
      const w = mob(M, rd.w);
      if (w[1] < 3.05 && Math.abs(w[0]) < 2.55) dot(g, m.X(w[0]), m.Y(w[1]), 3, V("ink"));
    });
  }

  if (F3.trail.length) {
    g.strokeStyle = V("blue"); g.lineWidth = 2;
    g.beginPath();
    F3.trail.forEach((p, i) => g[i ? "lineTo" : "moveTo"](m.X(p[0]), m.Y(p[1])));
    g.stroke();
  }

  dot(g, m.X(rd.w[0]), m.Y(rd.w[1]), 6, V("red"), V("surface"));
  lab(g, "z_ℱ", m.X(rd.w[0]) + 9, m.Y(rd.w[1]) - 9, V("red"), 15, V("surface"));
  dot(g, m.X(F3.zc[0]), m.Y(F3.zc[1]), 7, V("blue"), V("surface"));
  lab(g, "z", m.X(F3.zc[0]) + 11, m.Y(F3.zc[1]) + 17, V("blue"), 16, V("surface"));
  dot(g, m.X(0), m.Y(1), 3.2, V("teal"));
  lab(g, "i", m.X(0) + 6, m.Y(1) + 16, V("teal"), 14, V("surface"));
  lab(g, "ℱ", m.X(-0.06), m.Y(2.5), V("blue"), 22, V("surface"));

  $("o3").innerHTML = tbl([
    row("Initial z₀", fc(F3.z0, 4)),
    row("Word γ", mat(F3.G) + (F3.hist.length ? ` = ${F3.hist.slice().reverse().join(" ")}` : "")),
    row("Current z = γz₀", fc(F3.zc, 4)),
    row("Representative z<sub>ℱ</sub>", fc(rd.w, 4)),
    row("Active tile", `γ′ℱ with γ′ = ${mat(T)}`),
    row("Invariant j(z)", fc(J(rd.w), 6))
  ]);
  drawL();
}

function setZ3(z) {
  if (F3.busy) return;
  F3.z0 = z; F3.G = [1, 0, 0, 1]; F3.zc = z.slice(); F3.hist = []; F3.trail = [];
  draw3();
}

function anim3(op, done) {
  const st = F3.zc.slice(), t0 = performance.now(), N = op.n || 1;
  const D = op.t === "S" ? 950 : 450 + Math.min(Math.abs(N) * 110, 650);
  F3.busy = true; F3.trail = [st];
  (function step(now) {
    const u = Math.min(1, (now - t0) / D), e = u * u * (3 - 2 * u);
    F3.zc = op.t === "S" ? rotI(st, PI * e) : [st[0] + N * e, st[1]];
    F3.trail.push(F3.zc);
    if (u < 1) { draw3(); requestAnimationFrame(step); }
    else {
      F3.G = mul(op.t === "S" ? Sm : Tm(N), F3.G);
      F3.hist.push(op.t === "S" ? "S" : N === 1 ? "T" : N === -1 ? "T⁻¹" : `T${sup2(N)}`);
      F3.zc = mob(F3.G, F3.z0);
      F3.busy = false;
      draw3();
      done && done();
    }
  })(t0);
}

function runOps(o, i) {
  if (i >= o.length) {
    $("m3").innerHTML = "<b>Reduced.</b> $z_{\\mathcal{F}}$ now lies in $\\mathcal{F}$ ($|\\operatorname{Re} z| \\le \\tfrac{1}{2}$ and $|z| \\ge 1$).";
    return;
  }
  $("m3").innerHTML = `<b>Step ${i + 1} of ${o.length}:</b> ${o[i].msg}`;
  anim3(o[i], () => setTimeout(() => runOps(o, i + 1), 220));
}

const op1 = o => () => { if (!F3.busy) anim3(o, () => { $("m3").textContent = `Applied ${F3.hist[F3.hist.length - 1]}.`; }); };
$("b3S").onclick = op1({ t: "S" });
$("b3T").onclick = op1({ t: "T", n: 1 });
$("b3Ti").onclick = op1({ t: "T", n: -1 });
$("b3A").onclick = () => {
  if (F3.busy) return;
  F3.trail = [];
  const o = reduce(F3.zc).ops;
  if (!o.length) { $("m3").textContent = "z is already inside ℱ. Click elsewhere or apply S or T first."; return; }
  runOps(o, 0);
};
$("b3R").onclick = () => setZ3(F3.z0);
$("b3E").onclick = () => { setZ3([0, 2]); $("m3").textContent = "Example 10.3: z₀ = 2i. Apply S to map 2i ↦ i/2."; };
["k3t", "k3o", "r3"].forEach(i => $(i).oninput = draw3);
drag(g3c, (px, py) => setZ3([m3.ix(px), Math.max(0.06, m3.iy(py))]));

function latPts(g, ox, oy, s, t, hw, hh) {
  g.fillStyle = V("ink");
  for (let m = -16; m <= 16; m++) {
    for (let n = -16; n <= 16; n++) {
      const x = ox + (n + m * t[0]) * s, y = oy - m * t[1] * s;
      if (Math.abs(x - ox) < hw && Math.abs(y - oy) < hh) {
        g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill();
      }
    }
  }
}

function par(g, ox, oy, s, v1, v2, col) {
  g.beginPath();
  [[0, 0], v1, [v1[0] + v2[0], v1[1] + v2[1]], v2].forEach((p, i) => g[i ? "lineTo" : "moveTo"](ox + p[0] * s, oy - p[1] * s));
  g.closePath();
  g.globalAlpha = 0.22; g.fillStyle = col; g.fill();
  g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 2; g.stroke();
}

function drawL() {
  const g = gL, z0 = F3.z0, G = F3.G;
  g.fillStyle = V("surface"); g.fillRect(0, 0, 480, 250);
  g.strokeStyle = V("rule"); g.lineWidth = 1;
  g.beginPath(); g.moveTo(240, 0); g.lineTo(240, 250); g.stroke();

  const w1 = [G[2] * z0[0] + G[3], G[2] * z0[1]], w2 = [G[0] * z0[0] + G[1], G[0] * z0[1]];
  latPts(g, 120, 125, 24, z0, 116, 120);
  par(g, 120, 125, 24, [1, 0], z0, V("blue"));
  par(g, 120, 125, 24, w1, w2, V("gold"));
  latPts(g, 360, 125, 24, F3.zc, 116, 120);
  par(g, 360, 125, 24, [1, 0], F3.zc, V("gold"));
  lab(g, "Λ(z₀)", 10, 20, V("ink"), 14);
  lab(g, "Λ(γz₀)", 250, 20, V("ink"), 14);
}

/* =====================================================================
   Figure 4: Modular Forms
   ===================================================================== */
const g4 = cx("c4", 900, 440), m4 = mk(900, 440, -1.5, 1.5, 0.4);
const FM = {
  E4: { w: 4, n: "E₄", f: (t, N) => Eis(4, t, N) },
  E6: { w: 6, n: "E₆", f: (t, N) => Eis(6, t, N) },
  g2: { w: 4, n: "g₂", f: (t, N) => G2(t, N) },
  g3: { w: 6, n: "g₃", f: (t, N) => G3(t, N) },
  D:  { w: 12, n: "Δ", f: (t, N) => DEL(t, N) }
};
let f4 = "E4", z4 = [0.15, 1.1], off4 = null;

function paint4() {
  const F = FM[f4];
  off4 = bitmap(450, 220, (i, j) => dcol(F.f([-1.5 + (i + 0.5) * 3 / 450, 0.4 + (220 - j - 0.5) * 1.5 / 220], 16)));
}

function draw4() {
  const g = g4, m = m4;
  g.drawImage(off4, 0, 0, 900, 440);
  g.strokeStyle = "#fff"; g.globalAlpha = 0.48; g.lineWidth = 1;
  elems(40, 1.6).forEach(M => { path(g, m, M); g.stroke(); });
  g.globalAlpha = 1; g.lineWidth = 2.8;
  path(g, m, [1, 0, 0, 1]); g.stroke();

  const H = "rgba(255,255,255,.92)";
  [[0, 1, "i"], [-0.5, SQ3, "ρ"], [0.5, SQ3, "ρ + 1"]].forEach(p => {
    dot(g, m.X(p[0]), m.Y(p[1]), 3.5, "#111", "#fff");
    lab(g, p[2], m.X(p[0]) + 7, m.Y(p[1]) + 16, "#111", 14, H);
  });
  dot(g, m.X(z4[0]), m.Y(z4[1]), 6, "#fff", "#000");

  const F = FM[f4], M = $("s4").value.split(",").map(Number), w = mob(M, z4), k = F.w;
  const cz = [M[2] * z4[0] + M[3], M[2] * z4[1]], pw = cpow(cz, k);
  if (w[1] < 0.12) {
    $("o4").innerHTML = `<div class="note">γz is too close to the real axis for rapid $q$-series convergence. Pick another $z$ or $\\gamma$.</div>`;
    return;
  }
  const a = F.f(w, 60), b = cm(pw, F.f(z4, 60)), rel = cabs(cs(a, b)) / cabs(a);
  $("o4").innerHTML = tbl([
    row("Weight w", k),
    row("Point z", fc(z4, 5)),
    row(`Image γz for ${mat(M)}`, fc(w, 5)),
    row(`${F.n}(γz)`, fc(a)),
    row(`(cz + d)${sup2(k)} ${F.n}(z)`, fc(b)),
    row("Relative error", fn(rel, 2))
  ]);
}

$("bar4").onclick = e => {
  const b = e.target.closest("button");
  if (b) { f4 = b.dataset.f; syncBtn("bar4", "f", f4); paint4(); draw4(); }
};
$("s4").onchange = draw4;
drag(g4, (px, py) => { z4 = [Math.max(-1.5, Math.min(1.5, m4.ix(px))), Math.max(0.5, m4.iy(py))]; draw4(); });
function syncBtn(id, k, v) { document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle("on", b.dataset[k] === v)); }

/* =====================================================================
   Figure 5: The j-Invariant
   ===================================================================== */
const g5 = cx("c5", 900, 440), gW = cx("c5w", 420, 420), m5 = mk(900, 440, -1.5, 1.5, 0.15);
const F5 = { z: [0.2, 1.2], curve: null };
let off5 = null, offW = null;

const jcol = w => {
  const h = (Math.atan2(w[1], w[0]) / TAU + 1) % 1;
  const lg = Math.log10(Math.hypot(w[0], w[1]) + 1e-300) * 2;
  return hsl(h, 0.56, 0.34 + 0.3 * (lg - Math.floor(lg)));
};

function paint5() {
  off5 = bitmap(450, 220, (i, j) => {
    const p = reduce([-1.5 + (i + 0.5) * 3 / 450, 1.65 - (j + 0.5) * 1.5 / 220]).w;
    return jcol(J(p));
  });
  offW = bitmap(420, 420, (i, j) => {
    const u = i - 210, v = 210 - j, h = Math.hypot(u, v), r = h / 200;
    if (r > 1) return null;
    const mg = Math.pow(10, 6 * r) - 1;
    return jcol([mg * u / (h || 1), mg * v / (h || 1)]);
  });
}

function tauOfCurve(A, B) {
  const D = 4 * A ** 3 + 27 * B * B;
  if (Math.abs(D) < 1e-9) return null;
  const j = 1728 * 4 * A ** 3 / D, jr = (x, y) => J([x, y])[0];
  let lo, hi;
  if (D < 0) {
    lo = 1; hi = 2;
    while (jr(0, hi) < j && hi < 40) hi *= 1.5;
    for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; jr(0, m) < j ? lo = m : hi = m; }
    return [0, (lo + hi) / 2];
  }
  if (A >= 0) {
    lo = PI / 3; hi = PI / 2;
    for (let i = 0; i < 70; i++) { const t = (lo + hi) / 2; jr(Math.cos(t), Math.sin(t)) < j ? lo = t : hi = t; }
    const t = (lo + hi) / 2;
    return [Math.cos(t), Math.sin(t)];
  }
  lo = SQ3; hi = 1.2;
  while (jr(0.5, hi) > j && hi < 40) hi *= 1.5;
  for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; jr(0.5, m) > j ? lo = m : hi = m; }
  return [0.5, (lo + hi) / 2];
}

function draw5() {
  const g = g5, m = m5, z = F5.z;
  g.drawImage(off5, 0, 0, 900, 440);
  g.strokeStyle = "#fff"; g.globalAlpha = 0.52; g.lineWidth = 1;
  elems(40, 1.6).forEach(M => { path(g, m, M); g.stroke(); });
  g.globalAlpha = 1; g.lineWidth = 2.8;
  path(g, m, [1, 0, 0, 1]); g.stroke();

  const seg = (pts, col) => {
    g.lineCap = "round";
    g.beginPath();
    pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](m.X(p[0]), m.Y(p[1])));
    g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 7; g.stroke();
    g.strokeStyle = col; g.lineWidth = 4; g.stroke();
  };
  seg([[0, 1], [0, 1.65]], "#7fd1c8");
  const arc = [];
  for (let k = 0; k <= 30; k++) { const t = PI / 3 + (PI / 6) * k / 30; arc.push([Math.cos(t), Math.sin(t)]); }
  seg(arc, "#f0c060");
  seg([[0.5, SQ3], [0.5, 1.65]], "#f09a8c");

  const H = "rgba(255,255,255,.92)";
  lab(g, "j > 1728", m.X(0) + 10, m.Y(1.58), "#111", 14, H);
  lab(g, "0 < j < 1728", m.X(0.02), m.Y(0.78), "#111", 14, H);
  lab(g, "j < 0", m.X(0.5) + 10, m.Y(1.58), "#111", 14, H);

  const rd = reduce(z).w;
  elems(60, 1.6).forEach(M => {
    const w = mob(M, rd);
    if (w[1] > 0.16 && w[1] < 1.65 && Math.abs(w[0]) < 1.5) dot(g, m.X(w[0]), m.Y(w[1]), 4.2, "#fff", "#000");
  });
  dot(g, m.X(z[0]), m.Y(Math.min(z[1], 1.65)), 7, "#fff", "#000");
  lab(g, "τ", m.X(z[0]) + 10, m.Y(Math.min(z[1], 1.65)) - 8, "#111", 17, H);

  const j = J(rd), g2 = G2(rd), g3 = G3(rd), Dl = DEL(rd);
  const A = ck(-0.25, g2), B = ck(-0.25, g3), a3 = cpow(A, 3), b2 = cm(B, B);
  const j2 = cd(ck(1728, cpow(g2, 3)), Dl), j3 = cd(ck(1728 * 4, a3), ca(ck(4, a3), ck(27, b2)));

  const d = gW;
  d.fillStyle = V("surface"); d.fillRect(0, 0, 420, 420);
  d.drawImage(offW, 0, 0, 420, 420);
  const pt = w => {
    const a = Math.hypot(w[0], w[1]), r = Math.min(1, Math.log10(1 + a) / 6) * 200, th = Math.atan2(w[1], w[0]);
    return [210 + r * Math.cos(th), 210 - r * Math.sin(th)];
  };
  const mk_ = (w, col, rr, t) => {
    const p = pt(w);
    dot(d, p[0], p[1], rr, col, "#000");
    if (t) lab(d, t, p[0] + 8, p[1] - 8, "#111", 13, H);
  };
  mk_([0, 0], "#000", 4.5, "j = 0 (τ = ρ)");
  mk_([1728, 0], "#000", 4.5, "j = 1728 (τ = i)");
  mk_(j, "#fff", 7, "");
  lab(d, "boundary: j = ∞ (cusp)", 130, 408, "#111", 13, H);

  let reg = "";
  if (F5.curve) {
    const { A: ca_, B: cb } = F5.curve, D = 4 * ca_ ** 3 + 27 * cb * cb;
    reg = Math.abs(D) < 1e-9
      ? "Δ = 0: singular cubic (cusp at i∞)."
      : `Δ = ${fn(-16 * D, 5)} (${D < 0 ? "> 0: two real components, τ on imaginary axis" : ca_ >= 0 ? "< 0, A ≥ 0: one component, τ on unit arc" : "< 0, A < 0: one component, τ on Re τ = ½"}).`;
  }

  $("o5").innerHTML = tbl([
    row("Point τ", fc(z, 5)),
    row("Reduced τ ∈ ℱ", fc(rd, 5)),
    row("g₂(τ)", fc(g2)),
    row("g₃(τ)", fc(g3)),
    row("Curve (A, B)", `(${fc(A, 4)}, ${fc(B, 4)})`),
    row("j(τ) via q-series", fc(j)),
    row("1728 g₂³ / Δ", fc(j2)),
    row("1728·4A³/(4A³+27B²)", fc(j3))
  ]) + (reg ? `<div class="note">${reg}</div>` : "");
}

function fromSliders() {
  const A = +$("s5A").value / 10, B = +$("s5B").value / 10;
  $("v5A").textContent = fn(A, 3);
  $("v5B").textContent = fn(B, 3);
  F5.curve = { A, B };
  const t = tauOfCurve(A, B);
  if (t) F5.z = t;
  draw5();
}

["s5A", "s5B"].forEach(id => $(id).oninput = fromSliders);
$("b5i").onclick = () => { F5.curve = null; F5.z = [0, 1]; draw5(); };
$("b5r").onclick = () => { F5.curve = null; F5.z = [-0.5, SQ3]; draw5(); };
drag(g5, (px, py) => { F5.curve = null; F5.z = [m5.ix(px), Math.max(0.17, m5.iy(py))]; draw5(); });

/* =====================================================================
   Figure 6: Point Counts and the Modularity Theorem
   ===================================================================== */
const g6 = cx("c6", 900, 340);
const CUR = [
  { n: "y² = x³ − x  (conductor 32)", A: -1, B: 0, ms: [4, 8], bad: [2], eta: "η(4z)²η(8z)²" },
  { n: "y² + y = x³ − x²  (conductor 11)", A: -432, B: 8208, ms: [1, 11], bad: [2, 3, 11], eta: "η(z)²η(11z)²" }
];

const PR = [];
{
  const sv = new Uint8Array(401);
  for (let i = 2; i <= 400; i++) {
    if (!sv[i]) { PR.push(i); for (let j = i * i; j <= 400; j += i) sv[j] = 1; }
  }
}

function cnt(A, B, p) {
  const sq = new Uint8Array(p), a = ((A % p) + p) % p, b = ((B % p) + p) % p;
  for (let x = 1; x < p; x++) sq[x * x % p] = 1;
  let c = 1;
  for (let x = 0; x < p; x++) {
    const v = ((x * x % p) * x + a * x + b) % p;
    c += v === 0 ? 1 : (sq[v] ? 2 : 0);
  }
  return c;
}

function cnt2(A, B, p) {
  const sq = new Set();
  for (let x = 1; x < p; x++) sq.add(x * x % p);
  let r = 2;
  while (sq.has(r)) r++;
  const mul_ = (u, v) => [(u[0] * v[0] + r * u[1] * v[1]) % p, (u[0] * v[1] + u[1] * v[0]) % p];
  const pw = (u, e) => { let q = [1, 0]; while (e) { if (e & 1) q = mul_(q, u); u = mul_(u, u); e >>= 1; } return q; };
  const a = ((A % p) + p) % p, b = ((B % p) + p) % p, e = (p * p - 1) / 2;
  let c = 1;
  for (let x0 = 0; x0 < p; x0++) {
    for (let x1 = 0; x1 < p; x1++) {
      const x = [x0, x1], x3 = mul_(mul_(x, x), x);
      const v = [(x3[0] + a * x0 + b) % p, (x3[1] + a * x1) % p];
      if (v[0] === 0 && v[1] === 0) c++;
      else { const w = pw(v, e); if (w[0] === 1 && w[1] === 0) c += 2; }
    }
  }
  return c;
}

function etaCoef(N, ms) {
  const c = new Array(N + 1).fill(0);
  c[0] = 1;
  for (const m of ms) {
    for (let n = 1; m * n <= N; n++) {
      for (let rep = 0; rep < 2; rep++) {
        for (let k = N; k >= m * n; k--) c[k] -= c[k - m * n];
      }
    }
  }
  return c;
}

const sup = n => String(n).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
let F6 = 0;
const C6 = CUR.map(cv => {
  const c = etaCoef(400, cv.ms);
  const good = PR.filter(p => p >= 5 && !cv.bad.includes(p));
  const data = good.map(p => ({ p, a: p + 1 - cnt(cv.A, cv.B, p), c: c[p - 1] }));
  return { c, data };
});

$("s6").innerHTML = CUR.map((cv, i) => `<option value="${i}">${cv.n}</option>`).join("");

function draw6() {
  const g = g6, cv = CUR[F6], { c, data } = C6[F6];
  const W = 900, H = 340, x0 = 50, x1 = W - 16, yc = H / 2, sy = (H / 2 - 22) / 40;
  const X = p => x0 + p / 400 * (x1 - x0), Y = a => yc - a * sy;

  g.fillStyle = V("surface"); g.fillRect(0, 0, W, H);
  g.strokeStyle = V("rule"); g.lineWidth = 1;
  g.fillStyle = V("muted"); g.font = "12px system-ui, sans-serif";

  for (const a of [-40, -20, 0, 20, 40]) {
    g.beginPath(); g.moveTo(x0, Y(a)); g.lineTo(x1, Y(a)); g.stroke();
    g.fillText(mi(String(a)), x0 - 30, Y(a) + 4);
  }
  for (const p of [100, 200, 300, 400]) {
    g.beginPath(); g.moveTo(X(p), 12); g.lineTo(X(p), H - 14); g.stroke();
    g.fillText(p, X(p) - 9, H - 2);
  }

  g.strokeStyle = V("muted"); g.lineWidth = 1.5;
  for (const sg of [1, -1]) {
    g.beginPath();
    for (let p = 0; p <= 400; p += 2) {
      const y = Y(sg * 2 * Math.sqrt(p));
      g[p ? "lineTo" : "moveTo"](X(p), y);
    }
    g.stroke();
  }

  lab(g, "2√p", X(330), Y(2 * Math.sqrt(330)) - 8, V("muted"), 14);
  lab(g, "a_p", x0 + 6, 18, V("ink"), 15);
  lab(g, "p", x1 - 12, yc - 6, V("ink"), 15);

  let ok = 0;
  data.forEach(d => {
    const good = d.a === d.c;
    if (good) ok++;
    dot(g, X(d.p), Y(d.a), good ? 3 : 4.2, good ? V("blue") : V("red"));
  });

  const terms = [];
  for (let n = 1; n <= 14 && terms.length < 10; n++) {
    const v = c[n - 1];
    if (v) terms.push((v < 0 ? " − " : terms.length ? " + " : "") + (Math.abs(v) === 1 ? "" : Math.abs(v)) + (n > 1 ? "q" + sup(n) : "q"));
  }

  const rows = data.slice(0, 9).map(d => {
    const n2 = cnt2(cv.A, cv.B, d.p);
    const pred = d.p * d.p + 1 - (d.a * d.a - 2 * d.p);
    return `<tr>
      <td class="r">${d.p}</td>
      <td class="r">${cnt(cv.A, cv.B, d.p)}</td>
      <td class="r">${mi(String(d.a))}</td>
      <td class="r">${mi(String(d.c))}</td>
      <td class="r">${(2 * Math.sqrt(d.p)).toFixed(2)}</td>
      <td class="r">${n2}</td>
      <td class="r">${pred}</td>
    </tr>`;
  });

  $("o6").innerHTML = `<div class="note" style="margin-bottom:10px">
      Modular form $f = ${cv.eta} = ${terms.join("")} \\cdots$ (weight 2). Verified $a_p = c_p(f)$ for <b>${ok}/${data.length}</b> primes $5 \\le p \\le 400$ of good reduction.
    </div>
    <table class="v">
      <tr>
        <th>p</th>
        <th>#E(𝔽<sub>p</sub>)</th>
        <th>a<sub>p</sub></th>
        <th>coeff. q<sup>p</sup></th>
        <th>2√p</th>
        <th>#E(𝔽<sub>p²</sub>)</th>
        <th>p² + 1 − (a<sub>p</sub>² − 2p)</th>
      </tr>
      ${rows.join("")}
    </table>`;
}

$("s6").onchange = () => { F6 = +$("s6").value; draw6(); };

/* ---------- Bootstrap ---------- */
function repaint() {
  setCurve2(-1, 0);
  draw1();
  draw3();
  paint4(); draw4();
  paint5(); draw5();
  draw6();
}

setPre1(0);
syncBtn("bar4", "f", f4);
$("v5A").textContent = "\u22121";
$("v5B").textContent = "0.5";
repaint();

/* ---------- Topic tabs ---------- */
const tabButtons = [...document.querySelectorAll(".tab-button")];
const tabSections = [...document.querySelectorAll("section[role='tabpanel']")];

function redrawVisibleTab(id) {
  // Repaint canvases after their panel becomes visible, so their layout is correct.
  switch (id) {
    case "sec1": draw1(); break;
    case "sec2": upd2(); break;
    case "sec3": draw3(); drawL(); break;
    case "sec4": paint4(); draw4(); break;
    case "sec5": paint5(); draw5(); break;
    case "sec6": draw6(); break;
  }
}

function activateTab(id, moveFocus = false) {
  tabButtons.forEach(button => {
    const selected = button.dataset.tab === id;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) button.focus();
  });
  tabSections.forEach(section => { section.hidden = section.id !== id; });
  history.replaceState(null, "", `#${id}`);
  redrawVisibleTab(id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

tabButtons.forEach((button, index) => {
  button.addEventListener("click", () => activateTab(button.dataset.tab));
  button.addEventListener("keydown", event => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabButtons.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabButtons.length - 1;
    else return;
    event.preventDefault();
    activateTab(tabButtons[next].dataset.tab, true);
  });
});

const initialTab = /^#sec[1-6]$/.test(location.hash) ? location.hash.slice(1) : "sec1";
activateTab(initialTab);

if (window.matchMedia) {
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
}
