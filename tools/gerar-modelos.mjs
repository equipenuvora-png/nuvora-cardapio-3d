// Gera os modelos 3D ILUSTRATIVOS da demonstração (GLB), sem dependências.
// Roda sozinho no build da Vercel (ver vercel.json) ou com:  node tools/gerar-modelos.mjs
// No projeto do cliente, troque pelos GLB escaneados (Polycam / KIRI Engine).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'models');
const TAU = Math.PI * 2;
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = rng(7);
const uni = (r, a, b) => a + r() * (b - a);

// ---------- geometria: { p: number[] (xyz), i: number[] } ----------
function lathe(profile, seg = 40, jitter = null) {
  const p = [], i = [], n = profile.length;
  for (let s = 0; s <= seg; s++) {
    const a = TAU * s / seg;
    for (const [r, y] of profile) {
      const k = jitter && r > 1e-6 ? jitter(a) : 1;
      p.push(Math.cos(a) * r * k, y, Math.sin(a) * r * k);
    }
  }
  for (let s = 0; s < seg; s++) for (let j = 0; j < n - 1; j++) {
    const a = s * n + j, b = (s + 1) * n + j;
    i.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return { p, i };
}
const cyl = (rb, rt, h, y0 = 0, seg = 40, jit = null) => lathe([[0, y0], [rb, y0], [rb, y0], [rt, y0 + h], [rt, y0 + h], [0, y0 + h]], seg, jit);
function dome(r, h, y0 = 0, seg = 40, rings = 12) {
  const prof = [[0, y0]];
  for (let k = 0; k < rings; k++) { const t = (Math.PI / 2) * k / (rings - 1); prof.push([r * Math.cos(t), y0 + h * Math.sin(t)]); }
  return lathe(prof, seg);
}
function rotY(p, a) { const c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < p.length; k += 3) { const x = p[k], z = p[k + 2]; p[k] = x * c + z * s; p[k + 2] = -x * s + z * c; } return p; }
function rotZ(p, a) { const c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < p.length; k += 3) { const x = p[k], y = p[k + 1]; p[k] = x * c - y * s; p[k + 1] = x * s + y * c; } return p; }
function move(g, x, y, z) { for (let k = 0; k < g.p.length; k += 3) { g.p[k] += x; g.p[k + 1] += y; g.p[k + 2] += z; } return g; }
function box(sx, sy, sz, cx = 0, cy = 0, cz = 0, ry = 0) {
  const v = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x * sx / 2, y * sy / 2, z * sz / 2]);
  const faces = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const p = [], i = [];
  for (const f of faces) { const b = p.length / 3; f.forEach((k) => p.push(...v[k])); i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  rotY(p, ry); return move({ p, i }, cx, cy, cz);
}
function elipsoide(rx, ry, rz, cx = 0, cy = 0, cz = 0, ry_ = 0, rz_ = 0, seg = 32, rings = 16) {
  const p = [], i = [];
  for (let a = 0; a <= rings; a++) { const t = Math.PI * a / rings; for (let b = 0; b <= seg; b++) { const f = TAU * b / seg; p.push(rx * Math.sin(t) * Math.cos(f), ry * Math.cos(t), rz * Math.sin(t) * Math.sin(f)); } }
  for (let a = 0; a < rings; a++) for (let b = 0; b < seg; b++) { const q = a * (seg + 1) + b, w = q + seg + 1; i.push(q, w, q + 1, q + 1, w, w + 1); }
  rotZ(p, rz_); rotY(p, ry_); return move({ p, i }, cx, cy, cz);
}
function merge(gs) { const p = [], i = []; for (const g of gs) { const off = p.length / 3; p.push(...g.p); g.i.forEach((k) => i.push(k + off)); } return { p, i }; }
const wobble = (seed, amp = 0.06) => { const r = rng(seed + 11); const ph = [r() * 6.28, r() * 6.28, r() * 6.28]; return (a) => 1 + amp * Math.sin(5 * a + ph[0]) + amp * 0.6 * Math.sin(11 * a + ph[1]) + amp * 0.4 * Math.sin(17 * a + ph[2]); };
const hex = (h) => [0, 2, 4].map((k) => (parseInt(h.slice(1 + k, 3 + k), 16) / 255) ** 2.2);

// ---------- GLB ----------
function prepare({ p, i }) {
  const n = p.length / 3, cx = [0, 0, 0];
  for (let k = 0; k < n; k++) for (let d = 0; d < 3; d++) cx[d] += p[k * 3 + d] / n;
  const idx = i.slice(), nrm = new Float32Array(p.length);
  for (let t = 0; t < idx.length; t += 3) {
    let [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const A = p.slice(a * 3, a * 3 + 3), B = p.slice(b * 3, b * 3 + 3), C = p.slice(c * 3, c * 3 + 3);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [(A[0] + B[0] + C[0]) / 3 - cx[0], (A[1] + B[1] + C[1]) / 3 - cx[1], (A[2] + B[2] + C[2]) / 3 - cx[2]];
    if (fn[0] * m[0] + fn[1] * m[1] + fn[2] * m[2] < 0) { idx[t + 1] = c; idx[t + 2] = b; [b, c] = [c, b]; fn = fn.map((x) => -x); }
    for (const k of [a, b, c]) for (let d = 0; d < 3; d++) nrm[k * 3 + d] += fn[d];
  }
  for (let k = 0; k < n; k++) { const l = Math.hypot(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]) || 1; for (let d = 0; d < 3; d++) nrm[k * 3 + d] /= l; }
  return { pos: new Float32Array(p), nrm, idx: new Uint32Array(idx) };
}
function writeGlb(file, meshes) {
  const chunks = [], views = [], accs = [], gm = [], mats = [], nodes = []; let len = 0;
  const view = (arr, target) => { const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; } const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); views.push({ buffer: 0, byteOffset: len, byteLength: b.length, target }); chunks.push(b); len += b.length; return views.length - 1; };
  for (const [name, geo, color, rough] of meshes) {
    const { pos, nrm, idx } = prepare(geo);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < pos.length; k++) { mn[k % 3] = Math.min(mn[k % 3], pos[k]); mx[k % 3] = Math.max(mx[k % 3], pos[k]); }
    accs.push({ bufferView: view(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx });
    accs.push({ bufferView: view(nrm, 34962), componentType: 5126, count: nrm.length / 3, type: 'VEC3' });
    accs.push({ bufferView: view(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
    mats.push({ name, pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: rough }, doubleSided: true });
    gm.push({ name, primitives: [{ attributes: { POSITION: accs.length - 3, NORMAL: accs.length - 2 }, indices: accs.length - 1, material: mats.length - 1 }] });
    nodes.push({ name, mesh: gm.length - 1 });
  }
  const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); len += pad; }
  const json = { asset: { version: '2.0', generator: 'Nuvora demo generator' }, scene: 0, scenes: [{ nodes: nodes.map((_, k) => k) }], nodes, meshes: gm, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: len }] };
  let js = Buffer.from(JSON.stringify(json)); while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + len, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(len, 0); bh.writeUInt32LE(0x004e4942, 4);
  writeFileSync(file, Buffer.concat([head, js, bh, ...chunks.map((c) => Buffer.from(c))]));
  console.log(`ok  ${file.split(/[\\/]/).pop()}  ${Math.round((32 + js.length + len) / 1024)} KB`);
}

// ---------- itens ----------
function smash() {
  const r = 0.066, carne = [], queijo = []; let y = 0.022;
  for (let k = 0; k < 2; k++) {
    carne.push(cyl(r * 1.08, r * 1.06, 0.016, y, 40, wobble(k))); y += 0.016;
    queijo.push(box(r * 1.75, 0.003, r * 1.75, 0, y + 0.0015, 0, 0.4 + k));
    for (let d = 0; d < 6; d++) { const a = 0.4 + k + d * 1.05; queijo.push(move(cyl(0.004, 0.005, 0.012, y - 0.011, 10), Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05)); }
    y += 0.004;
  }
  return [['pao_base', cyl(r, r * 1.02, 0.022), hex('#b8601c'), 0.35], ['carne', merge(carne), hex('#5a3322'), 0.95],
    ['cheddar', merge(queijo), hex('#f5b21a'), 0.3], ['pao_topo', dome(r * 1.04, 0.045, y), hex('#b8601c'), 0.3]];
}
function batata() {
  const r = rng(3), fr = [];
  for (let k = 0; k < 46; k++) {
    const h = 0.07 + r() * 0.05, g = box(0.009, h, 0.009, 0, 0, 0, r() * 3);
    rotZ(g.p, uni(r, -0.25, 0.25)); fr.push(move(g, uni(r, -0.045, 0.045), 0.03 + h / 2, uni(r, -0.035, 0.035)));
  }
  const caixa = merge([box(0.11, 0.075, 0.006, 0, 0.0375, 0.045), box(0.11, 0.075, 0.006, 0, 0.0375, -0.045), box(0.006, 0.075, 0.09, 0.055, 0.0375, 0), box(0.006, 0.075, 0.09, -0.055, 0.0375, 0), box(0.11, 0.004, 0.09, 0, 0.002, 0)]);
  return [['caixa', caixa, hex('#39E6A5'), 0.6], ['batatas', merge(fr), hex('#f0c25a'), 0.55]];
}
function copo() {
  return [['copo', lathe([[0, 0], [0.035, 0], [0.036, 0.004], [0.045, 0.15], [0.042, 0.15], [0.033, 0.006], [0, 0.006]]), hex('#111715'), 0.4],
    ['tampa', cyl(0.047, 0.044, 0.012, 0.148), hex('#f2f2f2'), 0.5], ['canudo', cyl(0.003, 0.003, 0.09, 0.155, 12), hex('#39E6A5'), 0.4],
    ['faixa', cyl(0.0415, 0.0435, 0.03, 0.07), hex('#39E6A5'), 0.5]];
}
function brownie() {
  return [['prato', lathe([[0, 0], [0.06, 0], [0.065, 0.004], [0.09, 0.014], [0.088, 0.016], [0.064, 0.008], [0, 0.008]]), hex('#f4f4f2'), 0.25],
    ['brownie', box(0.08, 0.04, 0.08, 0, 0.028, 0, 0.3), hex('#3b2116'), 0.85], ['calda', box(0.082, 0.004, 0.082, 0, 0.05, 0, 0.3), hex('#24120a'), 0.2],
    ['sorvete', dome(0.028, 0.03, 0.052), hex('#f7efdc'), 0.6], ['morango', dome(0.01, 0.018, 0.08), hex('#d72535'), 0.35]];
}
function galeto() {
  const r = rng(5), pic = [];
  for (let k = 0; k < 14; k++) pic.push(box(0.007, 0.006, 0.007, 0.06 + uni(r, -0.014, 0.014), 0.032, -0.06 + uni(r, -0.014, 0.014), r() * 3));
  const sal = []; for (let k = 0; k < 16; k++) sal.push(box(0.004, 0.002, 0.004, uni(r, -0.06, 0.03), 0.062, uni(r, -0.03, 0.03)));
  return [
    ['prato', lathe([[0, 0], [0.09, 0], [0.095, 0.005], [0.13, 0.018], [0.128, 0.021], [0.093, 0.01], [0, 0.01]]), hex('#f4f4f2'), 0.25],
    ['galeto', merge([elipsoide(0.055, 0.032, 0.042, -0.015, 0.04, 0, 0.3), elipsoide(0.045, 0.018, 0.016, 0.045, 0.03, 0.03, -0.6, 0.25), elipsoide(0.035, 0.012, 0.02, -0.02, 0.028, -0.045, 0.9)]), hex('#b5651d'), 0.35],
    ['osso', elipsoide(0.008, 0.006, 0.006, 0.088, 0.02, 0.058, -0.6), hex('#f1e6cf'), 0.6],
    ['farofa', move(dome(0.04, 0.022, 0.01), -0.06, 0, 0.05), hex('#d9b46a'), 0.95],
    ['cumbuca', move(lathe([[0, 0.01], [0.022, 0.01], [0.028, 0.035], [0.026, 0.035], [0.02, 0.013], [0, 0.013]]), 0.06, 0, -0.06), hex('#111715'), 0.4],
    ['tomate', merge(pic.slice(0, 8)), hex('#d8352a'), 0.4], ['cebola', merge(pic.slice(8)), hex('#efe6d8'), 0.4],
    ['salsa', merge(sal), hex('#3e8a36'), 0.5]];
}

mkdirSync(OUT, { recursive: true });
for (const [n, f] of [['smash', smash], ['batata', batata], ['refrigerante', copo], ['brownie', brownie], ['galeto', galeto]]) writeGlb(join(OUT, `demo-${n}.glb`), f());
void R;
