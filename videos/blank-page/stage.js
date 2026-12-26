// The stage: colours, a small 3D camera for rooms, the logbook page, globe, captions and the lens finish.
const { createCanvas, GlobalFonts, Path2D } = require('@napi-rs/canvas');
const path = require('path'), fs = require('fs');
const K = require('./cast.js'); const { clamp, lerp, INK } = K;
const nm = p => path.join(__dirname, 'node_modules', p);
for (const [f, n] of [['@fontsource/nunito/files/nunito-latin-900-normal.woff2', 'Cap'], ['@fontsource/caveat/files/caveat-latin-700-normal.woff2', 'Hand'], ['@fontsource/oswald/files/oswald-latin-600-normal.woff2', 'Stamp'], ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2', 'Type']]) if (!GlobalFonts.registerFromPath(nm(f), n)) throw new Error('font ' + n);
const S = { W: 1920, H: 1080, P: false, c: null, T: 0 };
const RED = '#c8213a', PAPER = '#f5f0e2', NAVY = '#0f1a2b';
const ease = x => 1 - Math.pow(1 - clamp(x), 3), io = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = x => { x = clamp(x); const q = x - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; };
const seg = (t, a, d) => clamp((t - a) / d);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
let sd = 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const seed = n => { sd = n * 7919 + 13; };

// ---- 3D
const cam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, f: 1 };
function v3(p) { const x = p[0] - cam.x, y = p[1] - cam.y, z = p[2] - cam.z, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); const X = x * cy - z * sy, Z = x * sy + z * cy; return [X, y * cp - Z * sp, y * sp + Z * cp]; }
const scr = v => [S.W / 2 + v[0] / v[2] * cam.f * S.H, S.H / 2 - v[1] / v[2] * cam.f * S.H];
const pr = p => { const v = v3(p); return [...scr(v), cam.f * S.H / v[2], v[2]]; };
function poly(pts, fill, edge, lw = 2) {
  const V = pts.map(v3), o = [], n = .12;
  V.forEach((a, i) => { const b = V[(i + 1) % V.length]; if (a[2] > n) o.push(a); if ((a[2] > n) !== (b[2] > n)) { const q = (n - a[2]) / (b[2] - a[2]); o.push([lerp(a[0], b[0], q), lerp(a[1], b[1], q), n]); } });
  if (o.length < 3) return; const c = S.c; c.beginPath(); o.forEach((v, i) => { const s = scr(v); i ? c.lineTo(...s) : c.moveTo(...s); }); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.lineWidth = lw; c.strokeStyle = edge; c.lineJoin = 'round'; c.stroke(); }
}
function vgrad(yt, yb, a, b) { const g = S.c.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function box(x, y, z, w, h, d, top, front, side, edge) { // x,z centre; y base
  const X = x - w / 2, Z = z - d / 2, a = [X, y, Z];
  if (cam.y > y + h) poly([[X, y + h, Z], [X + w, y + h, Z], [X + w, y + h, Z + d], [X, y + h, Z + d]], top, edge);
  if (cam.x < X) poly([[X, y, Z], [X, y + h, Z], [X, y + h, Z + d], [X, y, Z + d]], side, edge); if (cam.x > X + w) poly([[X + w, y, Z], [X + w, y + h, Z], [X + w, y + h, Z + d], [X + w, y, Z + d]], side, edge);
  if (cam.z < Z) poly([[X, y, Z], [X + w, y, Z], [X + w, y + h, Z], [X, y + h, Z]], front, edge); else if (cam.z > Z + d) poly([[X, y, Z + d], [X + w, y, Z + d], [X + w, y + h, Z + d], [X, y + h, Z + d]], front, edge);
}
// image on a wall facing the camera (affine is close enough at small yaw)
function wallImg(img, x0, y0, x1, y1, z) { const a = pr([x0, y1, z]), b = pr([x1, y1, z]), d = pr([x0, y0, z]), c = S.c; if (a[3] < .2) return; c.save(); c.transform((b[0] - a[0]) / img.width, (b[1] - a[1]) / img.width, (d[0] - a[0]) / img.height, (d[1] - a[1]) / img.height, a[0], a[1]); c.drawImage(img, 0, 0); c.restore(); }

// ---- maps
const topo = require(nm('world-atlas/land-110m.json')), land = require(nm('topojson-client')).feature(topo, topo.objects.land);
const cty = require(nm('world-atlas/countries-110m.json')), feats = require(nm('topojson-client')).feature(cty, cty.objects.countries).features;
const USA = feats.find(f => f.id === '840'), SOV = { type: 'FeatureCollection', features: feats.filter(f => ['643', '804', '112', '398', '860', '795', '762', '417', '268', '031', '051', '440', '428', '233', '498'].includes(f.id)) };
let geo; const d3 = () => geo;
const init = async () => { const F = p => { const m = { exports: {} }; new Function('exports', 'module', 'require', 'define', fs.readFileSync(nm(p), 'utf8'))(m.exports, m, () => F('d3-array/dist/d3-array.js')); return m.exports; }; geo = F('d3-geo/dist/d3-geo.js'); };
const wallMap = {};
function screenImg(a, word, n = 0) { // the big wall screen, a = alarm 0/1
  const k = `${a}${word}${n}`; if (wallMap[k]) return wallMap[k];
  const C = createCanvas(1200, 380), x = C.getContext('2d'); x.fillStyle = a ? '#7d0d20' : '#16343a'; x.fillRect(0, 0, 1200, 380);
  const p = geo.geoEquirectangular().rotate([-10, 0]).scale(191).translate([600, 236]), g = geo.geoPath(p, x);
  x.beginPath(); g(land); x.fillStyle = a ? '#b8182f' : '#2f6d6c'; x.fill(); x.lineWidth = 2; x.strokeStyle = a ? '#ff6d6d' : '#7fd0bd'; x.stroke();
  x.strokeStyle = a ? 'rgba(255,150,140,.25)' : 'rgba(150,230,210,.22)'; x.lineWidth = 1.5; for (let i = 0; i < 13; i++) { x.beginPath(); x.moveTo(i * 100, 0); x.lineTo(i * 100, 380); x.stroke(); } for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, i * 95); x.lineTo(1200, i * 95); x.stroke(); }
  if (word) { x.fillStyle = 'rgba(90,0,15,.72)'; x.fillRect(0, 0, 1200, 380); x.font = '250px Stamp'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#ff4040'; x.shadowBlur = 50; x.fillStyle = '#fff2ea'; x.fillText(word, 600, 200); }
  return wallMap[k] = C;
}
const BASE = [-110.8, 47.5], AIMS = [[37, 55], [44, 56], [30, 60], [60, 56], [50, 53]], STARTS = [[-110, 47], [-101, 48], [-104, 41], [-93, 39], [-107, 44]];
function globe(cx, cy, r, o = {}) { // o: rot, dark, arcs:[0..1]*5, usa glow
  const c = S.c, p = geo.geoOrthographic().rotate(o.rot || [42, -66, 0]).translate([cx, cy]).scale(r).clipAngle(90), g = geo.geoPath(p, c), dk = o.dark ?? 0;
  c.save(); c.shadowColor = dk ? 'rgba(255,60,70,.7)' : 'rgba(170,240,240,.8)'; c.shadowBlur = 60; c.beginPath(); c.arc(cx, cy, r, 0, 7); const G = c.createRadialGradient(cx - r * .4, cy - r * .5, r * .1, cx, cy, r); G.addColorStop(0, mix('#cfe9ea', '#7a1026', dk)); G.addColorStop(1, mix('#7fb6c0', '#25060f', dk)); c.fillStyle = G; c.fill(); c.restore();
  c.beginPath(); g(land); c.fillStyle = mix('#f3f2e4', '#b0273c', dk); c.fill(); c.lineWidth = r / 220; c.strokeStyle = mix('#4b7f84', '#ff8d86', dk); c.stroke();
  c.beginPath(); g(geo.geoGraticule10()); c.lineWidth = 1.2; c.strokeStyle = mix('#5d96a0', '#ff8080', dk) + '40'; c.stroke();
  for (const [F, col] of [[USA, o.usa], [SOV, o.sov]]) if (col) { c.beginPath(); g(F); c.fillStyle = col; c.fill(); }
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); c.globalAlpha = .45; c.fillStyle = c.createRadialGradient(cx - r * .35, cy - r * .4, r * .5, cx, cy, r * 1.15); c.fillStyle.addColorStop?.(0, 'rgba(0,0,0,0)'); const q = c.createRadialGradient(cx - r * .35, cy - r * .4, r * .5, cx, cy, r * 1.15); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(10,20,50,.8)'); c.fillStyle = q; c.fillRect(cx - r, cy - r, 2 * r, 2 * r); c.restore();
  (o.arcs || []).forEach((v, i) => { if (v <= 0) return; const it = geo.geoInterpolate(STARTS[i], AIMS[i]), N = 50, pts = []; for (let j = 0; j <= N * clamp(v); j++) { const u = j / N, s = p(it(u)), h = 1 + .34 * Math.sin(Math.PI * u) * (1 + i * .07); pts.push([cx + (s[0] - cx) * h, cy + (s[1] - cy) * h]); }
    const a = p(STARTS[i]), pu = (S.T * 1.4 + i * .3) % 1; c.lineWidth = r / 130; c.strokeStyle = `rgba(255,240,220,${1 - pu})`; c.beginPath(); c.arc(...a, r * .02 + pu * r * .09, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(...a, r * .014, 0, 7); c.fill();
    if (pts.length > 1) { for (const [w, col] of [[r * .032, 'rgba(255,60,60,.35)'], [r * .012, '#fff4ec']]) { c.beginPath(); pts.forEach((q, j) => j ? c.lineTo(...q) : c.moveTo(...q)); c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.stroke(); }
      const e = pts[pts.length - 1], f = pts[pts.length - 2]; missile(e[0], e[1], Math.atan2(e[1] - f[1], e[0] - f[0]), r * .0011); } });
}
function missile(x, y, a, s, o = {}) { const c = S.c; c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.scale(s, s); c.lineJoin = 'round';
  if (o.fire !== 0) { const f = 1 + .25 * Math.sin(S.T * 60); K.shape(c, `M -14 60 C -26 ${90 * f} -6 ${120 * f} 0 ${165 * f} C 6 ${120 * f} 26 ${90 * f} 14 60Z`, '#ffb648', 0); K.shape(c, `M -7 60 C -12 80 -3 100 0 ${120 * f} C 3 100 12 80 7 60Z`, '#fff6d8', 0); }
  if (o.edge !== 0) { c.lineWidth = 26; c.strokeStyle = '#fff'; c.stroke(new Path2D('M 0 -88 C 18 -62 20 -30 19 0 L 19 40 L 34 64 L -34 64 L -19 40 L -19 0 C -20 -30 -18 -62 0 -88Z')); }
  K.shape(c, 'M -19 24 L -36 66 L -14 58Z M 19 24 L 36 66 L 14 58Z', '#8c2030', 5); K.shape(c, 'M 0 -88 C 18 -62 20 -30 19 0 L 19 58 L -19 58 L -19 0 C -20 -30 -18 -62 0 -88Z', K.lin(c, -20, 0, 20, 0, '#aeb9bd', '#f7f8f4', '#cfd6d6'), 5); K.shape(c, 'M 0 -88 C 13 -68 17 -48 18.5 -30 L -18.5 -30 C -17 -48 -13 -68 0 -88Z', RED, 4); c.restore(); }

// ---- the control room. a = alarm 0..1, o.screen image, o.rev = looking back at the door
function room(a, o = {}) {
  const c = S.c, m = (x, y) => mix(x, y, a), pulse = a * (.75 + .25 * Math.sin(S.T * 5.2)), e = m('#8fb3a9', '#3a0813');
  c.fillStyle = m('#dcece5', '#2a0610'); c.fillRect(0, 0, S.W, S.H);
  const L = -6.5, R = 6.5, Z1 = 14, T = 4.4, h = pr([0, 0, Z1])[1];
  poly([[L, 0, .1], [R, 0, .1], [R, 0, Z1], [L, 0, Z1]], vgrad(h, S.H, m('#c5ddd4', '#4a0b18'), m('#eef5f0', '#8a1428')));
  for (let i = 0; i <= 13; i++) { poly([[L + i, 0, .1], [L + i + .02, 0, .1], [L + i + .02, 0, Z1], [L + i, 0, Z1]], rgba(e, .5)); poly([[L, 0, i + 1], [R, 0, i + 1], [R, 0, i + 1.02], [L, 0, i + 1.02]], rgba(e, .5)); }
  poly([[L, T, .1], [R, T, .1], [R, T, Z1], [L, T, Z1]], m('#f4faf7', '#3a0812'));
  for (let i = 0; i < 6; i++) for (const x of [-3.4, 0, 3.4]) poly([[x - .9, T - .01, 1 + i * 2.2], [x + .9, T - .01, 1 + i * 2.2], [x + .9, T - .01, 1.5 + i * 2.2], [x - .9, T - .01, 1.5 + i * 2.2]], m('#ffffff', mix('#7a1020', '#ff4a55', pulse)));
  for (const s of [L, R]) { poly([[s, 0, .1], [s, T, .1], [s, T, Z1], [s, 0, Z1]], m(s < 0 ? '#cfe3db' : '#dfeee8', s < 0 ? '#3b0914' : '#4d0d1b')); poly([[s, .0, .1], [s, 1.0, .1], [s, 1.0, Z1], [s, 0, Z1]], m('#9cc4b9', '#5e1021'));
    const q = s - Math.sign(s) * .05; for (let i = 0; i < 6; i++) { const z = 1.6 + i * 2; poly([[q, .1, z], [q, 3.2, z], [q, 3.2, z + 1.7], [q, .1, z + 1.7]], m('#eaf3ee', '#6b1424'), e, 2.5); for (let j = 0; j < 4; j++) poly([[q, 2.7 - j * .35, z + .2], [q, 2.86 - j * .35, z + .2], [q, 2.86 - j * .35, z + 1.5], [q, 2.7 - j * .35, z + 1.5]], ((Math.floor(S.T * 3 + i * 1.7 + j * 2.3)) % 4 === 0) ? m('#4fb39d', '#ffb3a0') : m('#a9cdc2', '#8b1b2e')); } }
  poly([[L, 0, Z1], [R, 0, Z1], [R, T, Z1], [L, T, Z1]], m('#d3e6de', '#4a0c1a')); poly([[L, 0, Z1], [R, 0, Z1], [R, 1, Z1], [L, 1, Z1]], m('#9cc4b9', '#5e1021'));
  if (o.rev) { box(0, 0, Z1 - .06, 1.7, 2.7, .1, '#fff', m('#8fb9ad', '#7a1527'), '#888', e); box(-.0, 1.5, Z1 - .15, .7, .6, .05, '#fff', m('#e9fbf5', '#ff8d86'), '#888', e); box(3.7, 1.7, Z1 - .1, 2.6, 1.4, .1, '#fff', m('#f7f5ea', '#8b1b2e'), '#888', e); box(-3.7, 1.7, Z1 - .1, 2.6, 1.4, .1, '#fff', m('#f7f5ea', '#8b1b2e'), '#888', e); }
  else { poly([[-4.95, 1.25, Z1 - .02], [4.95, 1.25, Z1 - .02], [4.95, 4.28, Z1 - .02], [-4.95, 4.28, Z1 - .02]], m('#5e8d82', '#1c030a')); if (a > .5) { const q = pr([0, 2.7, Z1]), g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[2] * 6); g.addColorStop(0, `rgba(255,70,70,${.55 * pulse})`); g.addColorStop(1, 'rgba(255,40,40,0)'); wallImg(o.screen || screenImg(1, ''), -4.75, 1.4, 4.75, 4.14, Z1 - .04); c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = g; c.fillRect(0, 0, S.W, S.H); c.restore(); } else wallImg(o.screen || screenImg(0, ''), -4.75, 1.4, 4.75, 4.14, Z1 - .04); }
}
function desk(x, z, a, o = {}) { const m = (p, q) => mix(p, q, a), e = m('#5f8a80', '#24040c');
  box(x, 0, z, 1.75, .74, .75, m('#f3faf6', '#a82338'), m('#a9cec3', '#5c1020'), m('#8bb8ab', '#42091a'), e); poly([[x - .8, .1, z - .376], [x + .8, .1, z - .376], [x + .8, .6, z - .376], [x - .8, .6, z - .376]], m('#bcdad1', '#6d1427'), e, 1.5);
  box(x - .3, .74, z + .12, .62, .46, .4, m('#e4efe9', '#8b1b2e'), m('#d7e7e0', '#7a1527'), m('#b3d0c6', '#54101f'), e); if (o.front) { poly([[x - .55, .8, z - .09], [x - .05, .8, z - .09], [x - .05, 1.15, z - .09], [x - .55, 1.15, z - .09]], m('#1d4a4c', '#ff6a62'), e, 2); }
  box(x + .5, .74, z - .1, .26, .09, .22, RED, '#8c1628', '#6d0f1e', e); }
function person(name, x, z, o = {}) { // full figure standing in the room
  const q = pr([x, o.y || 0, z]); if (q[3] < .4) return; const s = q[2] * 1.78 / 1240; if (s < .02) return; const c = S.c; c.save(); c.translate(q[0], q[1]);
  c.fillStyle = 'rgba(20,10,30,.22)'; c.beginPath(); c.ellipse(0, 0, 230 * s, 42 * s, 0, 0, 7); c.fill(); if (o.sit) { c.beginPath(); c.rect(-900 * s, -1700 * s, 1800 * s, 1700 * s + (-(.56 - o.y)) * q[2]); c.clip(); } c.translate(0, -1050 * s);
  K.sticker(c, 560 * s, 1420 * s, 280 * s, 260 * s, s, y => K.figure(y, K.CAST[name], { t: S.T + x * 3, ...o }), { edge: clamp(11 * s * 2.2, 1.6, 7), tint: o.tint, shadow: 0 }); c.restore(); }
const RL = [['#ff3044', 'multiply', .42]]; // red light on a cut-out
function bust(name, x, y, s, o = {}) { const c = S.c, F = K.CAST[name]; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); const w = 640 * s, h = Math.min(900 * s, S.H - y + 300 * s + 40);
  K.sticker(c, w, h, w / 2, 260 * s, s, q => { if (o.back) { K.torso(q, F, { t: S.T }); K.headBack(q, F, o); } else { K.torso(q, F, { t: S.T }); q.save(); q.translate(0, Math.sin(S.T * 1.6) * 1.6 + (o.dy || 0)); K.head(q, F, { t: S.T, ...o }); q.restore(); } }, { edge: o.edge ?? clamp(6.5 * s, 4, 13), shadow: o.shadow ?? .22, tint: o.tint, sx: 30, sy: 24 }); c.restore(); }
function hand(f, x, y, s, o = {}) { const c = S.c; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.flip) c.scale(-1, 1); K.sticker(c, (f === K.handPhone ? 1700 : 1300) * s, (f === K.handPhone ? 1500 : 1100) * s, 330 * s, 380 * s, s, q => f(q, K.CAST[o.who || 'petrov'], o), { edge: clamp(9 * s, 4, 12), shadow: o.shadow ?? .22, tint: o.tint }); c.restore(); }
const blink = (t, ph = 0) => { const q = (t + ph) % 3.1; return q < .07 ? .45 : q < .15 ? 0 : q < .22 ? .5 : 1; };

// soft background: any painter, drawn small and blurred
const small = createCanvas(480, 480);
function soft(paint, blur = 5, zoom = 1.04, dx = 0) { const C = S.c, W = S.W, H = S.H, k = W > H ? 4 : 3; const w = Math.round(W / k), h = Math.round(H / k); if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  const x = small.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); S.c = x; S.W = w; S.H = h; paint(); S.c = C; S.W = W; S.H = H; C.save(); C.imageSmoothingQuality = 'high'; C.filter = `blur(${blur}px)`; C.translate(W / 2 + dx, H / 2); C.scale(zoom, zoom); C.drawImage(small, -W / 2, -H / 2, W, H); C.filter = 'none'; C.restore(); }

// ---- paper things
let tex; function paperTex() { if (tex) return tex; tex = createCanvas(700, 700); const x = tex.getContext('2d'), d = x.createImageData(700, 700); seed(5); for (let i = 0; i < 700 * 700; i++) { const v = 128 + (rnd() - .5) * 60; d.data[i * 4] = v; d.data[i * 4 + 1] = v * .96; d.data[i * 4 + 2] = v * .86; d.data[i * 4 + 3] = 26; } x.putImageData(d, 0, 0); return tex; }
function sheet(x, y, w, h, o = {}) { const c = S.c; c.save(); c.translate(x, y); c.rotate(o.rot || 0); c.shadowColor = 'rgba(20,25,40,.4)'; c.shadowBlur = 50; c.shadowOffsetY = 18; c.fillStyle = o.col || PAPER; c.fillRect(-w / 2, -h / 2, w, h); c.shadowColor = 'transparent'; c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); c.fillStyle = c.createPattern(paperTex(), 'repeat'); c.fillRect(-w / 2, -h / 2, w, h); o.in && o.in(c, w, h); c.restore(); }
function text(s, x, y, size, o = {}) { const c = S.c; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.sc !== undefined) c.scale(o.sc, o.sc); c.font = `${size}px ${o.font || 'Stamp'}`; c.textAlign = o.align || 'center'; c.textBaseline = o.base || 'middle'; c.lineJoin = 'round'; if (o.ls) c.letterSpacing = o.ls + 'px'; c.globalAlpha *= o.a ?? 1; if (o.stroke) { c.lineWidth = o.lw || size * .2; c.strokeStyle = o.stroke; c.strokeText(s, 0, 0); } c.fillStyle = o.col || INK; c.fillText(s, 0, 0); c.restore(); }
function write(s, x, y, size, p, o = {}) { // handwriting that appears as it is written; returns pen position
  const c = S.c; c.save(); c.translate(x, y); c.rotate(o.rot || 0); c.font = `${size}px Hand`; const w = c.measureText(s).width; c.beginPath(); c.rect(-20, -size, (w + 24) * clamp(p) + 20 * (p > 0), size * 2); c.clip(); c.textBaseline = 'middle'; c.fillStyle = o.col || '#23407a'; c.fillText(s, 0, 0); c.restore(); return [x + w * clamp(p), y + Math.sin(p * s.length * 2.6) * size * .16]; }
function stamp(s, x, y, size, t, o = {}) { if (t < 0) return; const c = S.c, k = t < .1 ? lerp(2.1, 1, ease(t / .1)) : 1 + .05 * Math.exp(-(t - .1) * 14) * Math.sin((t - .1) * 50); c.save(); c.translate(x, y); c.rotate(o.rot ?? -.09); c.scale(k, k); c.globalAlpha *= clamp(t / .07) * .93; c.font = `${size}px Stamp`; if (o.ls !== 0) c.letterSpacing = size * .06 + 'px'; const w = c.measureText(s).width, col = o.col || RED;
  if (o.fill) { c.fillStyle = o.fill; c.beginPath(); c.roundRect(-w / 2 - size * .4, -size * .78, w + size * .8, size * 1.5, size * .16); c.fill(); } c.lineWidth = size * .09; c.strokeStyle = col; c.beginPath(); c.roundRect(-w / 2 - size * .4, -size * .78, w + size * .8, size * 1.5, size * .16); c.stroke(); c.lineWidth = size * .03; c.beginPath(); c.roundRect(-w / 2 - size * .28, -size * .66, w + size * .56, size * 1.26, size * .1); c.stroke(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, size * .02); c.restore(); }
function ring(x, y, rx, ry, p, o = {}) { const c = S.c; if (p <= 0) return; c.save(); c.translate(x, y); c.rotate(o.rot ?? -.12); c.beginPath(); const N = 64; for (let i = 0; i <= N * clamp(p); i++) { const a = -2 + i / N * 6.9, q = 1 + .05 * Math.sin(a * 1.7) - i * .0009; c.lineTo(rx * q * Math.cos(a), ry * q * Math.sin(a)); } c.lineCap = 'round'; c.lineWidth = o.lw || 9; c.strokeStyle = o.col || RED; c.stroke(); c.restore(); }
function tag(s, x, y, size, t, o = {}) { if (t < 0) return; const c = S.c, k = back(t / .22); c.save(); c.translate(x, y); c.rotate(o.rot ?? -.04); c.scale(k, k); c.font = `${size}px ${o.font || 'Stamp'}`; const w = c.measureText(s).width, p = size * .42; c.shadowColor = 'rgba(20,10,30,.3)'; c.shadowBlur = 18; c.shadowOffsetY = 8; c.fillStyle = o.bg || '#fff'; c.beginPath(); c.roundRect(-w / 2 - p, -size * .74, w + 2 * p, size * 1.48, size * .2); c.fill(); c.shadowColor = 'transparent'; c.lineWidth = size * .08; c.strokeStyle = o.edge || RED; c.stroke(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.col || RED; c.fillText(s, 0, size * .03); c.restore(); }
function tally(x, y, n, size, p, col = RED) { const c = S.c; c.save(); c.lineCap = 'round'; c.lineWidth = size * .13; c.strokeStyle = col; for (let i = 0; i < n; i++) { const q = i === n - 1 ? ease(p) : 1; if (q <= 0) continue; const X = x + i * size * .5; c.beginPath(); c.moveTo(X + size * .06, y - size * .5); c.lineTo(X + size * .06 - size * .1 * q, y - size * .5 + size * q); c.stroke(); } c.restore(); }
// the log page. rows in o.rows, title ink printed
function logPage(cx, cy, w, h, o = {}) { sheet(cx, cy, w, h, { rot: o.rot, in: (c) => { const L = -w / 2, T = -h / 2, u = w / 1000; c.fillStyle = 'rgba(200,33,58,.55)'; c.fillRect(L + 205 * u, T, 3 * u, h); c.strokeStyle = 'rgba(60,110,140,.42)'; c.lineWidth = 2 * u; for (let y = T + 230 * u; y < h / 2; y += 86 * u) { c.beginPath(); c.moveTo(L, y); c.lineTo(-L, y); c.stroke(); }
    text('DUTY LOG', L + 60 * u, T + 78 * u, 62 * u, { align: 'left', col: '#3b3640', ls: 6 * u }); text(o.sub || 'EARLY WARNING COMMAND POST', L + 62 * u, T + 138 * u, 25 * u, { align: 'left', font: 'Type', col: '#7a7078' }); text('No. 26', -L - 60 * u, T + 88 * u, 40 * u, { align: 'right', font: 'Type', col: '#7a7078' }); text('TIME', L + 105 * u, T + 196 * u, 26 * u, { font: 'Type', col: '#7a7078' }); text('EVENT', L + 240 * u, T + 196 * u, 26 * u, { font: 'Type', col: '#7a7078', align: 'left' });
    c.fillStyle = 'rgba(40,30,50,.16)'; for (let y = T + 120 * u; y < h / 2; y += 300 * u) { c.beginPath(); c.arc(L + 22 * u, y, 9 * u, 0, 7); c.fill(); } o.in && o.in(c, L, T, u); } }); }
function clock(x, y, r, hh, mm, o = {}) { const c = S.c; c.save(); c.translate(x, y); c.shadowColor = 'rgba(20,20,40,.35)'; c.shadowBlur = 30; c.shadowOffsetY = 12; c.beginPath(); c.arc(0, 0, r * 1.09, 0, 7); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = o.face || '#f7f8f2'; c.fill(); c.lineWidth = r * .07; c.strokeStyle = INK; c.stroke(); for (let i = 0; i < 60; i++) { c.save(); c.rotate(i * Math.PI / 30); c.fillStyle = INK; c.fillRect(-r * .012, -r * .92, r * (i % 5 ? .015 : .04), r * (i % 5 ? .05 : .14)); c.restore(); }
  if (o.wedge) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * .74, -Math.PI / 2 + o.wedge[0] * Math.PI / 30, -Math.PI / 2 + o.wedge[1] * Math.PI / 30); c.closePath(); c.fillStyle = 'rgba(200,33,58,.28)'; c.fill(); }
  const H = (a, l, w, col) => { c.save(); c.rotate(a); c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(0, r * .12); c.lineTo(0, -l); c.stroke(); c.restore(); }; H((hh % 12 + mm / 60) * Math.PI / 6, r * .5, r * .08, INK); H(mm * Math.PI / 30, r * .76, r * .055, INK); if (o.sec !== undefined) H(o.sec * Math.PI / 30, r * .82, r * .022, RED); c.beginPath(); c.arc(0, 0, r * .07, 0, 7); c.fillStyle = RED; c.fill(); c.restore(); }
function rays(cx, cy, n, col, a = 1, sp = .12) { const c = S.c, R = Math.hypot(S.W, S.H); c.save(); c.translate(cx, cy); c.rotate(S.T * sp); c.globalAlpha *= a; c.fillStyle = col; for (let i = 0; i < n; i++) { const q = i / n * 6.283; c.beginPath(); c.moveTo(0, 0); c.lineTo(R * Math.cos(q), R * Math.sin(q)); c.lineTo(R * Math.cos(q + 3.1 / n), R * Math.sin(q + 3.1 / n)); c.fill(); } c.restore(); }
function speed(col, a, n = 60) { const c = S.c, R = Math.hypot(S.W, S.H) / 2; seed(Math.floor(S.T * 15) + 3); c.save(); c.translate(S.W / 2, S.H / 2); c.globalAlpha *= a; c.fillStyle = col; for (let i = 0; i < n; i++) { const q = rnd() * 6.283, r0 = R * (.55 + rnd() * .35), w = .004 + rnd() * .012; c.beginPath(); c.moveTo(r0 * Math.cos(q), r0 * Math.sin(q)); c.lineTo(R * 1.1 * Math.cos(q - w), R * 1.1 * Math.sin(q - w)); c.lineTo(R * 1.1 * Math.cos(q + w), R * 1.1 * Math.sin(q + w)); c.fill(); } c.restore(); }
function fill(a, b) { S.c.fillStyle = b ? vgrad(0, S.H, a, b) : a; S.c.fillRect(0, 0, S.W, S.H); }
function stars(n = 160, a = 1) { const c = S.c; seed(11); for (let i = 0; i < n; i++) { const x = rnd() * S.W, y = rnd() * S.H, r = rnd() * 2.2 + .5; c.globalAlpha = a * (.35 + .6 * Math.abs(Math.sin(S.T * .8 + i))); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.globalAlpha = 1; }
function cloud(x, y, s, col = '#fff', a = 1, sh = '#c9dbe6') { const c = S.c; c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= a; for (const [dy, k] of [[16, sh], [0, col]]) { c.fillStyle = k; c.beginPath(); for (const [X, Y, r] of [[-150, 20, 60], [-80, -20, 80], [10, -46, 96], [100, -14, 78], [165, 22, 56], [0, 30, 90]]) { c.moveTo(X + r, Y + dy); c.arc(X, Y + dy, r, 0, 7); } c.fill(); } c.restore(); }
function flare(x, y, r, a = 1, col = '255,250,225') { const c = S.c; c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha *= a; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(.2, `rgba(${col},.6)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.translate(x, y); for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); const l = r * (i % 2 ? .7 : 1.3); c.beginPath(); c.moveTo(-r * .025, 0); c.lineTo(0, -l); c.lineTo(r * .025, 0); c.fillStyle = `rgba(${col},.75)`; c.fill(); } c.restore(); }

// ---- captions + finish
let caps = []; function setCaps(words) { caps = []; let cur = []; const push = () => { if (cur.length) { caps.push({ t: cur.map(w => w[0]).join(' '), a: cur[0][1], b: cur[cur.length - 1][2] }); cur = []; } };
  words.forEach((w, i) => { cur.push(w); const len = cur.map(q => q[0]).join(' ').length, nx = words[i + 1]; if (/[.!?,]$/.test(w[0]) || len > 17 || !nx || (len > 11 && nx[0].length > 6) || nx[1] - w[2] > .3) push(); });
  for (let i = caps.length - 1; i > 0; i--) { const A = caps[i - 1], B = caps[i]; if (!A.t.match(/[.!?]$/) && B.t.split(' ').length === 1 && (A.t + ' ' + B.t).length < 24 && B.a - A.b < .3) { A.t += ' ' + B.t; A.b = B.b; caps.splice(i, 1); } } caps.forEach((q, i) => { q.t = q.t.replace(/[.,]$/, ''); q.e = Math.min(q.b + .35, caps[i + 1] ? caps[i + 1].a : 1e9); }); return caps; }
function caption(T, y) { const q = caps.find(k => T >= k.a - .03 && T < k.e); if (!q) return; const s = S.P ? 84 : 74, k = lerp(.86, 1, back((T - q.a + .03) / .13)); text(q.t, S.W / 2, y ?? (S.P ? S.H * .735 : S.H * .885), s, { font: 'Cap', col: '#fff', stroke: '#1a1420', lw: s * .3, sc: k }); }
let noise = []; const aux = {}; const tmp = k => { const q = aux[k]; if (q && q.width === S.W && q.height === S.H) return q; return aux[k] = createCanvas(S.W, S.H); };
function finish(out, o = {}) { const W = S.W, H = S.H, src = S.cv, x = out.getContext('2d'); // channel split toward the edges, bloom, grain, vignette
  if (!noise.length) for (let k = 0; k < 4; k++) { const n = createCanvas(512, 512), y = n.getContext('2d'), d = y.createImageData(512, 512); seed(k + 40); for (let i = 0; i < 512 * 512; i++) { const v = 128 + (rnd() + rnd() - 1) * 120; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } y.putImageData(d, 0, 0); noise.push(n); }
  const A = tmp('a'), a = A.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const ca = o.ca ?? .0022; for (const [col, k] of [['#ff0000', 1 + ca], ['#00ff00', 1], ['#0000ff', 1 - ca * .0 + ca * -.0]]) { a.globalCompositeOperation = 'source-over'; a.drawImage(src, 0, 0); a.globalCompositeOperation = 'multiply'; a.fillStyle = col; a.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; const q = col === '#0000ff' ? 1 + ca * 2 : k; x.drawImage(A, W / 2 - W * q / 2, H / 2 - H * q / 2, W * q, H * q); }
  const w = W >> 3, h = H >> 3, B = aux.b && aux.b.width === w ? aux.b : (aux.b = createCanvas(w, h)), b = B.getContext('2d'); b.filter = 'blur(6px) brightness(.92) contrast(1.25)'; b.drawImage(src, 0, 0, w, h); b.filter = 'none'; x.globalCompositeOperation = 'screen'; x.globalAlpha = o.bloom ?? .2; x.imageSmoothingQuality = 'medium'; x.drawImage(B, 0, 0, W, H);
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .1; const N = noise[Math.floor(S.T * 12) % 4], ox = (Math.floor(S.T * 12) * 137) % 256; for (let X = -ox; X < W; X += 512) for (let Y = -ox; Y < H; Y += 512) x.drawImage(N, X, Y);
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = 1; const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .45, W / 2, H / 2, Math.hypot(W, H) * .56); g.addColorStop(0, '#ffffff'); g.addColorStop(1, o.vig || '#b9bccb'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
function size(W, H) { S.W = W; S.H = H; S.P = H > W; S.cv = createCanvas(W, H); S.c = S.cv.getContext('2d'); S.c.imageSmoothingQuality = 'high'; }
module.exports = { S, K, RED, PAPER, NAVY, INK, ease, io, back, seg, mix, rgba, rnd, seed, clamp, lerp, cam, pr, poly, box, init, screenImg, globe, missile, room, desk, person, bust, hand, blink, soft, sheet, text, write, stamp, ring, tag, tally, logPage, clock, rays, speed, fill, stars, cloud, flare, setCaps, caption, finish, size, RL, vgrad, d3, wallImg };
