// The cast. Everyone is drawn from vector paths: head units are roughly 200 wide,
// origin between the eyes. Bust and full figure share the same head.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const INK = '#231a22';
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function shape(c, d, fill, lw = 4, stroke = INK) {
  const p = new Path2D(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(p); }
  return p;
}
function line(c, d, lw = 4, stroke = INK) { shape(c, d, null, lw, stroke); }
function lin(c, x0, y0, x1, y1, ...stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

const CAST = {
  petrov: { skin: '#f0c7a4', skin2: '#c98f76', hair: '#2b2730', hair2: '#5b5669', iris: ['#1d3c4d', '#8fe0ea'], jaw: 1, brow: 1.1, coat: '#7d8262', coat2: '#565b45', tab: '#4f9fc4', hairdo: 'swept', lines: 1, stars: 2 },
  boss: { skin: '#dfa987', skin2: '#a9675a', hair: '#6b6470', hair2: '#8f8794', iris: ['#3a1d16', '#d98b3d'], jaw: 1.16, brow: 1.7, coat: '#6d7054', coat2: '#474a38', tab: '#b8243a', hairdo: 'cap', lines: 2, stars: 3, tache: '#57505b' },
  blond: { skin: '#f5d2b3', skin2: '#d09a80', hair: '#c79a54', hair2: '#f0cf8b', iris: ['#23424a', '#9bd6c4'], jaw: .93, brow: .8, coat: '#8a8f70', coat2: '#616650', tab: '#4f9fc4', hairdo: 'crop', lines: 0, stars: 1 },
  specs: { skin: '#edc3a0', skin2: '#c0866c', hair: '#4a2f28', hair2: '#8a5c49', iris: ['#33201a', '#b98550'], jaw: .9, brow: .8, coat: '#8a8f70', coat2: '#616650', tab: '#4f9fc4', hairdo: 'fringe', glasses: 1, lines: 0, stars: 1 },
  tall: { skin: '#d9a883', skin2: '#a56f5a', hair: '#1f1c26', hair2: '#4a4558', iris: ['#2a1c18', '#a4744a'], jaw: 1.03, brow: 1.2, coat: '#8a8f70', coat2: '#616650', tab: '#4f9fc4', hairdo: 'side', lines: 0, stars: 1 },
  old: { skin: '#eac3a5', skin2: '#bd8a78', hair: '#b9b6bd', hair2: '#eeeaf0', iris: ['#27485a', '#9fdbe6'], jaw: 1, brow: 1.1, coat: '#6e4f49', coat2: '#4c3532', hairdo: 'swept', lines: 3, civ: 1 },
  kid: { skin: '#f7d3b6', skin2: '#d89c84', hair: '#a8653a', hair2: '#dc9a62', iris: ['#26384a', '#7fc4e6'], jaw: .86, brow: .7, coat: '#d9a441', coat2: '#a97726', hairdo: 'fringe', lines: 0, civ: 1 },
  aide: { skin: '#e6b895', skin2: '#b57a66', hair: '#4a4550', hair2: '#7d7585', iris: ['#2a2a30', '#8d99a6'], jaw: 1, brow: 1.3, coat: '#6d7054', coat2: '#474a38', tab: '#b8243a', hairdo: 'cap', lines: 1, stars: 3 },
  wife: { skin: '#f3cdb2', skin2: '#cf9680', hair: '#7a4a37', hair2: '#b87c5a', iris: ['#2f3d22', '#a9c878'], jaw: .84, brow: .6, coat: '#a65a5f', coat2: '#7c3d45', hairdo: 'waves', lines: 1, civ: 1, lash: 1 },
};

function eye(c, s, dir, o) {
  const open = clamp(o.open ?? 1, 0, 1.25), look = o.look || [0, 0];
  c.save(); c.scale(dir, 1);
  if (open < .18) {
    shape(c, 'M -26 6 C -12 15 12 16 33 4 C 30 13 10 21 -6 18 C -16 16 -23 11 -26 6Z', INK, 0);
    if (s.lines) line(c, 'M -14 24 C 0 28 14 26 24 20', 2, s.skin2);
    c.restore(); return;
  }
  const y = v => 8 + (v - 8) * open;
  const sc = `M -24 ${y(4)} C -16 ${y(-14)} 10 ${y(-19)} 28 ${y(-6)} C 27 ${y(8)} 12 ${y(18)} -4 ${y(17)} C -14 ${y(16)} -20 ${y(11)} -24 ${y(4)}Z`;
  shape(c, sc, '#fbfaf5', 0);
  c.save(); c.clip(new Path2D(sc));
  const ix = 2 + look[0] * dir * 9, iy = 0 + look[1] * 7, r = 15 * (o.pupil ?? 1);
  c.beginPath(); c.ellipse(ix, iy, 14.5, 17.5, 0, 0, 7);
  c.fillStyle = lin(c, 0, iy - 16, 0, iy + 17, s.iris[0], s.iris[0], s.iris[1]); c.fill();
  c.lineWidth = 2.6; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.ellipse(ix, iy - 1, 5.6 * r / 15, 8 * r / 15, 0, 0, 7); c.fillStyle = '#120d14'; c.fill();
  c.fillStyle = 'rgba(30,20,40,.35)'; c.fillRect(-30, y(-20), 64, 10);
  c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ix * 1 - 5 * dir, iy - 7, 4.2, 5.2, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(ix + 6 * dir, iy + 8, 2.1, 0, 7); c.fill();
  const L = s.lash ? 5 : 0;
  shape(c, `M -28 ${y(6)} C -17 ${y(-18)} 10 ${y(-24)} 33 ${y(-10)} L ${38 + L} ${y(-7 - L)} C ${36 + L} ${y(-1)} 34 ${y(2)} 31 ${y(4)} C 27 ${y(-8)} 9 ${y(-14)} -4 ${y(-11)} C -14 ${y(-9)} -21 ${y(-1)} -24 ${y(7)}Z`, INK, 1);
  line(c, `M 25 ${y(8)} C 18 ${y(17)} 8 ${y(20)} -3 ${y(19)}`, 2.2, '#6b3f3c');
  line(c, `M -16 ${y(-21)} C -2 ${y(-30)} 14 ${y(-30)} 28 ${y(-20)}`, 2, s.skin2);
  if (s.lines) line(c, 'M -16 27 C -4 32 10 31 22 24', 2.2, s.skin2);
  if (s.lines > 2) { line(c, 'M 38 4 L 50 0 M 38 10 L 51 12', 2.2, s.skin2); line(c, 'M -10 34 C 0 38 10 37 18 32', 2, s.skin2); }
  c.restore();
}

function mouth(c, s, m, t) {
  const open = { talk: 1, shout: 1, gasp: 1 }[m];
  if (open) {
    const a = m === 'shout' ? 1.5 : m === 'gasp' ? .9 : .35 + .5 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3 + 1));
    const w = m === 'gasp' ? 12 : m === 'shout' ? 27 : 19;
    const d = `M ${-w} 0 C ${-w * .5} -5 ${w * .5} -5 ${w} 0 C ${w * .8} ${22 * a} ${-w * .8} ${22 * a} ${-w} 0Z`;
    shape(c, d, '#5a1b26', 0); c.save(); c.clip(new Path2D(d));
    c.fillStyle = '#fbf6ee'; if (m !== 'gasp') c.fillRect(-w, -6, 2 * w, 7);
    c.fillStyle = '#c8545c'; c.beginPath(); c.ellipse(0, 20 * a, w * .7, 8, 0, 0, 7); c.fill(); c.restore();
    line(c, d, 3.2); return;
  }
  const d = { flat: 'M -20 0 C -8 2 8 2 20 -1', frown: 'M -20 4 C -8 -3 8 -3 21 5', grim: 'M -23 1 L 22 -1', smile: 'M -20 -3 C -9 6 9 6 21 -5', small: 'M -10 0 C -3 2 4 2 11 -1' }[m || 'flat'];
  line(c, d, 3.6); line(c, 'M -7 12 C -2 14 3 14 8 12', 2.2, s.skin2);
}

function hairBack(c, s, k) {
  if (s.hairdo === 'waves') shape(c, `M -100 -90 C -140 -20 -128 60 -138 130 C -110 170 -70 160 -60 150 L 60 150 C 80 165 116 166 136 128 C 126 60 142 -20 100 -90Z`, lin(c, 0, -100, 0, 160, s.hair, s.hair2, s.hair));
}
function hairFront(c, s, k, sway) {
  const g = lin(c, 0, -185, 0, -20, s.hair2, s.hair, s.hair), w = sway;
  if (s.hairdo === 'swept') {
    shape(c, `M ${-100 + k * 4} 14 C -122 -40 -120 -128 -66 -164 C -20 -198 66 -192 98 -138 C 122 -100 116 -30 ${102 + k * 4} 14 L ${94 + k * 6} -24 C 96 -56 90 -78 74 -96 C 60 -92 48 -96 38 -108 C 36 -88 ${30 + w} -66 ${12 + w} -48 C ${16 + w} -66 14 -82 4 -94 C -4 -76 ${-14 + w} -62 ${-32 + w} -54 C ${-22 + w} -70 -22 -86 -26 -98 C -44 -92 -66 -84 -78 -66 C -90 -50 -92 -34 ${-92 + k * 6} -22Z`, g);
    line(c, `M -30 -106 C -24 -140 6 -164 50 -166 M -64 -92 C -66 -126 -44 -152 -14 -168 M 60 -104 C 72 -122 74 -138 68 -152`, 2.6, s.hair2);
    shape(c, 'M -58 -128 C -30 -156 26 -164 70 -142 C 30 -150 -22 -142 -52 -112Z', s.hair2 + '', 0);
  } else if (s.hairdo === 'crop') {
    shape(c, `M ${-98 + k * 4} 4 C -114 -50 -110 -130 -58 -156 C -10 -176 62 -170 92 -132 C 114 -100 110 -40 ${99 + k * 4} 4 L ${91 + k * 5} -40 C 90 -66 84 -80 74 -90 L 58 -82 L 46 -94 L 30 -82 L 14 -95 L -2 -82 L -20 -95 L -36 -82 L -52 -94 L -66 -80 C -82 -72 -88 -56 ${-90 + k * 5} -36Z`, g);
    shape(c, 'M -56 -124 C -20 -148 34 -150 70 -128 C 30 -138 -20 -132 -50 -110Z', s.hair2, 0);
  } else if (s.hairdo === 'fringe') {
    shape(c, `M ${-100 + k * 4} 24 C -126 -40 -120 -134 -62 -166 C -10 -190 66 -186 98 -136 C 124 -94 118 -20 ${102 + k * 4} 24 L ${94 + k * 6} -20 C 94 -44 88 -60 78 -70 C 70 -54 ${58 + w} -46 ${44 + w} -40 C 50 -56 48 -68 42 -78 C 30 -58 ${10 + w} -46 ${-10 + w} -42 C 0 -56 0 -70 -4 -80 C -20 -60 ${-44 + w} -46 ${-64 + w} -44 C -56 -56 -56 -64 -60 -72 C -80 -60 -90 -40 ${-92 + k * 6} -14Z`, g);
    shape(c, 'M -62 -122 C -30 -152 30 -158 74 -132 C 30 -144 -24 -136 -56 -104Z', s.hair2, 0);
  } else if (s.hairdo === 'side') {
    shape(c, `M ${-98 + k * 4} 10 C -120 -46 -114 -134 -56 -164 C 0 -190 74 -178 98 -132 C 118 -96 112 -34 ${100 + k * 4} 10 L ${92 + k * 6} -30 C 92 -66 78 -92 50 -104 C 20 -84 ${-30 + w} -66 ${-70 + w} -62 C -84 -52 -90 -38 ${-91 + k * 6} -26Z`, g);
    shape(c, 'M 44 -108 C 10 -90 -30 -82 -66 -82 C -40 -112 0 -140 60 -146Z', s.hair2, 0);
  } else if (s.hairdo === 'waves') {
    shape(c, `M ${-104 + k * 4} 60 C -128 0 -128 -120 -70 -156 C -14 -190 70 -184 104 -134 C 130 -90 126 10 ${106 + k * 4} 60 C 98 40 92 0 88 -40 C 60 -50 20 -76 8 -106 C -10 -70 -50 -44 -86 -36 C -90 0 -96 40 ${-104 + k * 4} 60Z`, g);
    shape(c, 'M -70 -112 C -40 -150 30 -160 80 -128 C 30 -142 -30 -128 -64 -92Z', s.hair2, 0);
  } else if (s.hairdo === 'cap') {
    shape(c, `M ${-98 + k * 4} 20 C -108 -20 -108 -50 -100 -78 L 100 -78 C 108 -50 108 -20 ${100 + k * 4} 20 L ${92 + k * 6} -30 L ${-92 + k * 6} -30Z`, s.hair);
    shape(c, `M -112 -96 C -170 -120 -172 -168 -120 -186 C -50 -214 60 -214 126 -186 C 176 -166 170 -120 112 -96Z`, lin(c, 0, -210, 0, -96, '#7b8061', '#4d513d'));
    shape(c, 'M -120 -170 C -50 -198 60 -198 120 -170 C 60 -184 -50 -184 -120 -170Z', '#a1a684', 0);
    shape(c, `M -112 -98 C -60 -116 60 -116 112 -98 L 106 -58 C 60 -74 -60 -74 -106 -58Z`, '#b8243a');
    shape(c, `M ${-104 + k * 8} -60 C -60 -78 60 -78 ${104 + k * 8} -60 C ${96 + k * 12} -34 ${50 + k * 14} -26 ${k * 16} -26 C ${-50 + k * 14} -26 ${-96 + k * 12} -34 ${-104 + k * 8} -60Z`, lin(c, 0, -76, 0, -26, '#3a333e', '#15111a'));
    line(c, `M ${-74 + k * 10} -54 C -40 -64 30 -65 ${60 + k * 10} -60`, 3, '#8d8697');
    c.save(); c.translate(k * 14, -92); shape(c, 'M 0 -20 C 16 -18 22 0 0 18 C -22 0 -16 -18 0 -20Z', '#e3b94c', 3);
    star(c, 0, -2, 9, '#c22338'); c.restore();
  }
}
function star(c, x, y, r, f, lw = 0) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .42 : r; c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  c.closePath(); c.fillStyle = f; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
}

function head(c, s, o = {}) {
  const k = clamp(o.turn || 0, -1.4, 1.4), t = o.t || 0, j = s.jaw, fx = k * 24;
  c.save(); c.rotate(o.tilt || 0); c.lineJoin = c.lineCap = 'round';
  hairBack(c, s, k);
  // ears
  for (const d of [-1, 1]) {
    c.save(); c.translate(d * 96 - k * 8, 8); c.scale(d * (1 - .3 * d * k), 1);
    shape(c, 'M -8 -22 C 10 -36 24 -20 19 2 C 16 22 4 34 -8 28Z', s.skin); line(c, 'M 2 -16 C 12 -18 13 -2 6 6', 2.4, s.skin2); c.restore();
  }
  const F = `M ${-94 + k * 5} -80 C ${-99 + k * 5} -14 ${-95 * lerp(1, j, .5) + k * 7} 34 ${-76 * j + k * 9} 76 C ${-60 * j + k * 11} 106 ${-32 * j + k * 14} 130 ${k * 16} 132 C ${32 * j + k * 14} 130 ${60 * j + k * 11} 106 ${76 * j + k * 9} 76 C ${95 * lerp(1, j, .5) + k * 7} 34 ${99 + k * 5} -14 ${94 + k * 5} -80 C 70 -160 -70 -160 ${-94 + k * 5} -80Z`;
  const p = shape(c, F, s.skin, 4.5);
  c.save(); c.clip(p);
  c.globalAlpha = .5; // cheek shade away from the light, hair shadow, jaw
  shape(c, `M ${-110} -90 L ${-62 + fx} -60 C ${-84 + fx} 0 ${-70 + fx} 70 ${-20 + fx} 140 L -120 140Z`, s.skin2, 0);
  c.globalAlpha = .55; shape(c, `M -110 -140 L 110 -140 L 104 -50 C 70 -64 50 -66 30 -84 C 0 -40 -50 -40 -84 -34 L -110 -20Z`, s.skin2, 0);
  c.globalAlpha = .85; c.fillStyle = 'rgba(230,110,95,.20)'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * 52 + fx, 42, 20, 9, 0, 0, 7); c.fill(); }
  if (o.band !== 0) { // the diagonal shadow
    c.globalAlpha = .46 * (o.band ?? 1); shape(c, `M ${20 + fx} -160 L 130 -160 L 130 60 L ${-60 + fx} -64Z`, '#6b4a5e', 0);
  }
  if (o.under) { c.globalAlpha = o.under; c.globalCompositeOperation = 'screen'; c.fillStyle = lin(c, 0, 130, 0, -60, o.underC || '#ff2a3a', 'rgba(0,0,0,0)'); c.fillRect(-130, -160, 260, 320); }
  c.restore();
  // eyes and brows
  const br = o.brow || 0; // + worried, - angry
  for (const d of [-1, 1]) {
    const near = 1 - .16 * d * k * -1, ex = d * 45 + fx * 1.05;
    c.save(); c.translate(ex, 4); c.scale(clamp(1 - .14 * d * -k, .7, 1.12) * .98, 1);
    eye(c, s, d, o);
    c.save(); c.scale(d, 1); c.translate(4, -6 + (o.lift || 0) * -8); c.rotate(-br * .22 * -1 * 1);
    const b = s.brow; shape(c, `M -28 ${-30} C -10 ${-42} 16 ${-45} 40 ${-30} L 39 ${-27} C 18 ${-39 + 7 * b} -6 ${-35 + 8 * b} -27 ${-30 + 9 * b}Z`, s.hairdo === 'cap' ? '#4c4650' : s.hair, 1.5);
    c.restore(); c.restore();
  }
  // nose, mouth, lines
  line(c, `M ${fx * 1.7 - 3} 34 C ${fx * 1.8 + 2} 42 ${fx * 1.8 + 6} 47 ${fx * 1.7 + 2} 52 C ${fx * 1.6 - 2} 54 ${fx * 1.5 - 7} 53 ${fx * 1.5 - 10} 51`, 2.8, '#7c473f');
  if (s.lines) line(c, `M ${fx * 1.3 - 26} 54 C ${fx * 1.3 - 34} 62 ${fx * 1.2 - 37} 70 ${fx * 1.2 - 37} 78 M ${fx * 1.3 + 26} 54 C ${fx * 1.3 + 34} 62 ${fx * 1.2 + 37} 70 ${fx * 1.2 + 37} 78`, 2.4, s.skin2);
  if (s.lines > 1) line(c, `M ${fx * .8 - 34} -62 C -10 -67 20 -66 ${fx * .8 + 36} -61`, 2.4, s.skin2);
  c.save(); c.translate(fx * 1.35, 88); mouth(c, s, o.mouth, t); c.restore();
  if (s.tache) shape(c, `M ${fx * 1.4} 62 C ${fx * 1.4 + 20} 58 ${fx * 1.3 + 38} 70 ${fx * 1.3 + 42} 84 C ${fx * 1.3 + 24} 78 ${fx * 1.3 + 12} 80 ${fx * 1.4} 76 C ${fx * 1.3 - 12} 80 ${fx * 1.3 - 24} 78 ${fx * 1.3 - 42} 84 C ${fx * 1.3 - 38} 70 ${fx * 1.4 - 20} 58 ${fx * 1.4} 62Z`, s.tache, 3);
  if (o.sweat) { const q = (t * .45 + .2) % 1; c.globalAlpha = 1 - q * q; for (const [x, y] of [[70, -30], [-78, 24]]) { c.save(); c.translate(x + fx * .4, y + q * 60); shape(c, 'M 0 -12 C 7 0 8 5 4 9 C 0 12 -5 10 -6 6 C -7 1 -3 -5 0 -12Z', '#d5f2fb', 2.4, '#5a93a8'); c.restore(); } c.globalAlpha = 1; }
  hairFront(c, s, k, Math.sin(t * 1.7) * 2.5 + (o.sway || 0));
  if (s.glasses) {
    for (const d of [-1, 1]) { c.save(); c.translate(d * 45 + fx * 1.05, 6); shape(c, 'M -32 -22 C -10 -28 20 -28 33 -20 C 38 6 28 28 2 30 C -24 30 -36 8 -32 -22Z', 'rgba(220,245,250,.28)', 5, '#2a2430'); line(c, 'M -14 -16 L -24 6 M -4 -18 L -20 18', 3.5, 'rgba(255,255,255,.75)'); c.restore(); }
    line(c, `M ${fx - 12} -2 C ${fx - 4} -8 ${fx + 8} -8 ${fx + 14} -2`, 5, '#2a2430');
  }
  c.restore();
}

function headBack(c, s, o = {}) {
  c.save(); c.rotate(o.tilt || 0); c.lineJoin = c.lineCap = 'round';
  for (const d of [-1, 1]) { c.save(); c.translate(d * 96, 8); c.scale(d, 1); shape(c, 'M -8 -22 C 10 -36 22 -20 17 2 C 14 22 4 34 -8 28Z', s.skin2); c.restore(); }
  shape(c, 'M -60 60 L -56 140 L 56 140 L 60 60Z', s.skin2);
  shape(c, 'M -98 0 C -120 -70 -104 -160 -20 -178 C 60 -190 122 -120 100 0 C 96 50 80 84 60 96 L 44 82 L 28 102 L 8 88 L -12 104 L -30 88 L -50 100 C -80 80 -94 46 -98 0Z', lin(c, 0, -180, 0, 100, s.hair2, s.hair, s.hair));
  line(c, 'M -40 -120 C -50 -60 -40 0 -30 50 M 10 -140 C 14 -60 12 0 6 50 M 56 -110 C 66 -60 60 0 46 46', 2.6, s.hair2);
  if (s.hairdo === 'cap') { shape(c, 'M -112 -96 C -170 -120 -172 -168 -120 -186 C -50 -214 60 -214 126 -186 C 176 -166 170 -120 112 -96Z', '#656a4f'); shape(c, 'M -112 -98 C -60 -90 60 -90 112 -98 L 106 -52 C 60 -44 -60 -44 -106 -52Z', '#b8243a'); }
  c.restore();
}

// chest and shoulders. y grows down from the neck; drawn under the head
function torso(c, s, o = {}) {
  const b = Math.sin((o.t || 0) * 1.6) * 2.5;
  c.save(); c.translate(0, b); c.lineJoin = c.lineCap = 'round';
  shape(c, 'M -46 84 L -50 176 C -30 206 30 206 50 176 L 46 84Z', s.skin); c.globalAlpha = .7;
  shape(c, 'M -46 96 L -48 160 C -10 170 34 146 46 104Z', s.skin2, 0); c.globalAlpha = 1;
  const W = 214 * (s.jaw > 1.1 ? 1.12 : 1);
  if (s.civ) {
    shape(c, 'M -60 160 C -40 210 40 210 60 160 L 90 640 L -90 640Z', '#ece4d6');
    line(c, 'M 0 206 L 0 640', 2.4, '#a99c8b');
    const g = lin(c, -W, 0, W, 0, s.coat2, s.coat, s.coat, s.coat2);
    for (const d of [-1, 1]) { c.save(); c.scale(d, 1); shape(c, `M 50 158 C 90 176 150 188 ${W - 16} 214 C ${W + 20} 240 ${W + 30} 330 ${W + 40} 640 L 40 640 C 44 460 60 300 30 226Z`, d < 0 ? s.coat : s.coat, 4.5); shape(c, `M 50 158 C 74 190 60 260 66 640 L 40 640 C 44 460 60 300 30 226Z`, s.coat2, 3); line(c, `M ${W - 40} 330 C ${W - 60} 420 ${W - 52} 540 ${W - 56} 640`, 3, s.coat2); for (let i = 0; i < 6; i++) line(c, `M ${90 + i * 18} ${250 + i * 9} L ${92 + i * 18} 640`, 1.6, 'rgba(0,0,0,.13)'); c.restore(); }
  } else {
    shape(c, `M -56 160 C -100 182 -160 188 ${-W + 14} 216 C ${-W - 20} 246 ${-W - 30} 340 ${-W - 38} 640 L ${W + 38} 640 C ${W + 30} 340 ${W + 20} 246 ${W - 14} 216 C 160 188 100 182 56 160 L 0 214Z`, lin(c, -W, 0, W, 0, s.coat2, s.coat, s.coat));
    c.globalAlpha = .55; shape(c, `M ${-W + 14} 216 C ${-W - 20} 246 ${-W - 30} 340 ${-W - 38} 640 L ${-W + 60} 640 C ${-W + 40} 480 ${-W + 70} 330 -90 200Z`, s.coat2, 0); c.globalAlpha = 1;
    shape(c, 'M -52 164 L 0 226 L 52 164 L 40 150 L 0 196 L -40 150Z', '#f1ede0');            // shirt collar
    shape(c, 'M -13 208 L 13 208 L 9 230 L 18 330 L 0 352 L -18 330 L -9 230Z', '#3a3b30');       // tie
    shape(c, 'M -54 160 L -78 178 L -84 270 L -52 262 L -8 400 L -4 640 L 4 640 L 8 400 L 52 262 L 84 270 L 78 178 L 54 160 C 44 210 20 250 12 330 L 0 400 L -12 330 C -20 250 -44 210 -54 160Z', s.coat);
    for (const d of [-1, 1]) { c.save(); c.scale(d, 1); shape(c, 'M 58 186 L 80 192 L 78 232 L 60 220Z', s.tab, 3); star(c, 69, 208, 6, '#f2cf66');
      // shoulder board
      shape(c, `M 104 178 L ${W - 26} 206 L ${W + 4} 238 L ${W - 24} 244 L 96 202Z`, '#d8b355', 3.5); line(c, `M 112 186 L ${W - 18} 222 M 106 194 L ${W - 22} 234`, 3, s.stars > 2 ? '#b8243a' : '#4f9fc4');
      for (let i = 0; i < s.stars; i++) star(c, W - 44 - i * 28, 219 - i * 8, 8, '#fff6cf', 1.5); c.restore(); }
    for (const y of [430, 510, 590]) { c.beginPath(); c.arc(0, y, 8, 0, 7); c.fillStyle = '#e0b94f'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke(); }
    shape(c, 'M 74 330 L 150 330 L 146 352 L 112 362 L 78 352Z', s.coat2, 3); shape(c, 'M -74 330 L -150 330 L -146 352 L -112 362 L -78 352Z', s.coat2, 3);
    if (s.stars > 1) { const R = s.stars > 2 ? 4 : 2; for (let i = 0; i < R; i++) { c.fillStyle = ['#b8243a', '#4f9fc4', '#e3b94c', '#4c8f5c'][i]; c.fillRect(78 + i * 18, 298, 18, 14); } c.lineWidth = 2.5; c.strokeRect(78, 298, 18 * R, 14); }
  }
  c.restore();
}

// a limb or finger: thick round stroke with an ink edge
function limb(c, pts, w, col, ink = 5) {
  const go = () => { c.beginPath(); c.moveTo(...pts[0]); if (pts.length === 3) c.quadraticCurveTo(...pts[1], ...pts[2]); else for (const p of pts.slice(1)) c.lineTo(...p); };
  c.lineCap = c.lineJoin = 'round'; go(); c.lineWidth = w + ink * 2; c.strokeStyle = INK; c.stroke(); go(); c.lineWidth = w; c.strokeStyle = col; c.stroke();
}

// whole body, about 7 heads tall at scale 1 = head units. feet at y=+1050
function figure(c, s, o = {}) {
  const t = o.t || 0; c.save(); c.lineJoin = c.lineCap = 'round';
  const trouser = s.civ ? '#4b4a56' : '#4a4d3a';
  if (o.sit) { shape(c, 'M -120 600 L 120 600 L 150 760 L -150 760Z', trouser); }
  else for (const d of [-1, 1]) { shape(c, `M ${d * 8} 600 L ${d * 122} 600 L ${d * 104} 1000 L ${d * 34} 1000Z`, trouser); shape(c, `M ${d * 22} 996 L ${d * 110} 996 C ${d * 136} 1020 ${d * 130} 1050 ${d * 120} 1050 L ${d * 20} 1050Z`, '#1c171f'); }
  // jacket
  const J = 'M -56 160 C -110 180 -150 186 -176 214 C -170 330 -138 420 -140 470 L -156 680 L 156 680 L 140 470 C 138 420 170 330 176 214 C 150 186 110 180 56 160 L 0 200Z';
  if (o.back) { shape(c, J, lin(c, -170, 0, 170, 0, s.coat2, s.coat, s.coat2)); line(c, 'M 0 210 L 0 680', 3, s.coat2); shape(c, 'M -146 452 L 146 452 L 146 482 L -146 482Z', '#3b2b22'); }
  else {
    shape(c, 'M -46 84 L -50 176 L 0 210 L 50 176 L 46 84Z', s.skin2);
    shape(c, J, lin(c, -170, 0, 170, 0, s.coat2, s.coat, s.coat));
    if (!s.civ) { shape(c, 'M -52 164 L 0 236 L 52 164 L 0 200Z', '#f1ede0'); shape(c, 'M -11 214 L 11 214 L 12 300 L 0 316 L -12 300Z', '#3a3b30', 3); shape(c, 'M -146 452 L 146 452 L 146 482 L -146 482Z', '#3b2b22'); shape(c, 'M -18 446 L 18 446 L 18 488 L -18 488Z', '#e0b94f', 3); for (const y of [350, 400, 540, 610]) { c.beginPath(); c.arc(0, y, 6, 0, 7); c.fillStyle = '#e0b94f'; c.fill(); }
      for (const d of [-1, 1]) { c.save(); c.scale(d, 1); shape(c, 'M 84 176 L 168 204 L 178 226 L 80 200Z', '#d8b355', 3.5); c.restore(); } }
  }
  // arms: [shoulder, elbow, hand] can be overridden
  const A = o.arms || [[[-164, 236], [-196, 400], [-178, 570]], [[164, 236], [196, 400], [178, 570]]];
  A.forEach((a, i) => { const h = a[2]; limb(c, [a[1], h], 40, s.skin); limb(c, a, 62, i ? s.coat : s.coat2); c.beginPath(); c.arc(h[0], h[1], 27, 0, 7); c.fillStyle = s.skin; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); });
  c.save(); c.scale(o.big || 1.12, o.big || 1.12); c.translate(0, -8);
  if (o.back) headBack(c, s, o); else head(c, s, o); c.restore();
  c.restore();
}

// ---- close-up hands
function handPhone(c, s, o = {}) { // hand gripping a handset, handset vertical, origin at the grip
  c.save(); c.lineJoin = c.lineCap = 'round'; const col = o.phone || '#c4283b', dk = o.phoneDk || '#8b1628';
  limb(c, [[40, 90], [150, 240], [690, 1200]], 150, s.coat, 6); limb(c, [[60, 110], [96, 160]], 128, '#f1ede0', 6); limb(c, [[20, 40], [70, 118]], 108, s.skin, 6);
  if (!o.bare) shape(c, 'M -34 -250 C 30 -262 44 -200 34 -170 C 26 -60 26 60 34 170 C 44 200 30 262 -34 250 C -84 246 -96 206 -84 168 L -44 150 C -50 60 -50 -60 -44 -150 L -84 -168 C -96 -206 -84 -246 -34 -250Z', lin(c, -90, 0, 40, 0, dk, col, col), 6);
  if (!o.bare) line(c, 'M 12 -196 C 4 -70 4 70 12 196', 7, 'rgba(255,255,255,.38)');
  shape(c, 'M 84 -80 C 60 -110 26 -96 22 -60 L 24 76 C 40 112 92 110 104 60Z', s.skin, 6);
  for (let i = 0; i < 4; i++) limb(c, [[54, -62 + i * 42], [-6, -72 + i * 43], [-58, -52 + i * 42]], 33, s.skin, 5);
  limb(c, [[78, -70], [50, -128], [8, -126]], 34, s.skin, 5);
  c.restore();
}
function handPen(c, s, o = {}) { // writing hand; pen tip at the origin
  c.save(); c.lineJoin = c.lineCap = 'round'; const X = 10, Y = -124; c.translate(X, Y);
  limb(c, [[250, 200], [420, 330], [760, 620]], 200, s.coat, 6); limb(c, [[236, 196], [300, 240]], 168, '#f1ede0', 6);
  limb(c, [[110, 150], [228, 190]], 128, s.skin, 6);
  for (let i = 3; i >= 1; i--) limb(c, [[150, 100 + i * 22], [70 + i * 8, 92 + i * 34], [66 + i * 16, 128 + i * 28]], 44, i > 1 ? s.skin2 : s.skin, 5);
  c.save(); c.translate(-X, -Y); c.rotate(.66); shape(c, 'M 0 0 L -10 -34 L -12 -300 C -10 -318 10 -318 12 -300 L 10 -34Z', lin(c, -12, 0, 12, 0, '#1c2b3f', '#4e6f93', '#1c2b3f'), 5); shape(c, 'M 0 0 L -9 -34 L 9 -34Z', '#d9b24a', 4); c.restore();
  limb(c, [[160, 84], [104, 20], [44, 50]], 42, s.skin, 5); limb(c, [[150, 150], [84, 132], [50, 74]], 44, s.skin, 5);
  c.beginPath(); c.ellipse(50, 48, 13, 9, .9, 0, 7); c.fillStyle = '#ffe3cf'; c.fill();
  c.restore();
}
function handPoint(c, s, o = {}) { // index finger pressing or pointing; tip at the origin, arm from below right
  c.save(); c.lineJoin = c.lineCap = 'round';
  limb(c, [[170, 210], [260, 380], [400, 640]], 170, s.coat, 6); limb(c, [[172, 220], [204, 280]], 140, '#f1ede0', 6);
  limb(c, [[118, 130], [170, 214]], 118, s.skin, 6);
  limb(c, [[94, 96], [40, 44], [6, 8]], 44, s.skin, 5);
  for (let i = 0; i < 3; i++) limb(c, [[132 + i * 30, 84 + i * 14], [82 + i * 32, 92 + i * 26], [104 + i * 26, 142 + i * 18]], 42, s.skin, 5);
  limb(c, [[110, 180], [66, 150], [76, 112]], 40, s.skin, 5);
  c.beginPath(); c.ellipse(14, 10, 12, 9, .8, 0, 7); c.fillStyle = '#ffe3cf'; c.fill();
  c.restore();
}

// ---- sticker: draw into a buffer, then white edge + soft shadow
const pool = {};
function sticker(c, w, h, ox, oy, scale, paint, o = {}) {
  const key = `${Math.ceil(w / 64) * 64}x${Math.ceil(h / 64) * 64}`, [bw, bh] = key.split('x').map(Number);
  const [a, m] = pool[key] || (pool[key] = [createCanvas(bw, bh), createCanvas(bw, bh)]);
  const x = a.getContext('2d'), y = m.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, bw, bh); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  x.save(); x.translate(ox, oy); x.scale(scale, scale); paint(x); x.restore();
  if (o.tint) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; for (const [col, mode, al] of o.tint) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = al; x.fillStyle = col; if (mode) { // multiply inside silhouette
        y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'copy'; y.drawImage(a, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, bw, bh); y.globalCompositeOperation = 'source-over'; x.globalCompositeOperation = mode; x.drawImage(m, 0, 0); } else x.fillRect(0, 0, bw, bh); } x.restore(); }
  const e = o.edge ?? 7;
  if (e > 0 || o.shadow) {
    y.setTransform(1, 0, 0, 1, 0, 0); y.globalAlpha = 1; y.globalCompositeOperation = 'copy'; y.drawImage(a, 0, 0);
    y.globalCompositeOperation = 'source-in'; y.fillStyle = o.edgeC || '#ffffff'; y.fillRect(0, 0, bw, bh); y.globalCompositeOperation = 'source-over';
  }
  if (o.shadow) { c.save(); c.globalAlpha *= o.shadow; c.filter = 'brightness(0) blur(14px)'; c.drawImage(m, -ox + (o.sx ?? 26), -oy + (o.sy ?? 22)); c.filter = 'none'; c.restore(); }
  if (e > 0) { const n = e > 4 ? 14 : 8; for (let i = 0; i < n; i++) { const q = i / n * Math.PI * 2; c.drawImage(m, -ox + Math.cos(q) * e, -oy + Math.sin(q) * e); } }
  c.drawImage(a, -ox, -oy);
}

module.exports = { CAST, INK, head, headBack, torso, figure, limb, handPhone, handPen, handPoint, sticker, star, shape, line, lin, lerp, clamp };
