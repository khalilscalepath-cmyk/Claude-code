// node cover.js out_dir   thumbnails for both formats
const { createCanvas } = require('@napi-rs/canvas'), fs = require('fs'), G = require('./stage.js');
const { S, cam, RED } = G, out = process.argv[2];
G.init().then(() => { for (const [n, w, h] of [['long', 1920, 1080], ['short', 1080, 1920]]) { G.size(w, h); S.T = 1; const q = (a, b) => S.P ? b : a;
  G.soft(() => { cam.x = -.5; cam.y = 1.65; cam.z = 1.5; cam.yaw = 0; cam.pitch = .02; cam.f = 1.1 * q(1, .72); G.room(1, {}); }, 7, 1.06); G.rays(w * q(.7, .5), h * q(.5, .6), 26, '#ff3b4e', .22);
  G.bust('petrov', w * q(.72, .5), h * q(.5, .6), q(2.25, 2.3), { turn: -.3, open: 1.12, pupil: .6, brow: .8, mouth: 'grim', sweat: 1, look: [-.6, .2], tint: [['#ff5a63', 'multiply', .28]] });
  const L = S.P ? [['5 MISSILES.', w / 2, h * .12, 190], ['1 PHONE.', w / 2, h * .235, 190]] : [['5 MISSILES.', w * .275, h * .25, 215], ['1 PHONE.', w * .275, h * .49, 215]]; L.forEach(([t, x, y, s]) => G.text(t, x, y, s, { col: '#fff6ee', stroke: '#2a0610', lw: 40 }));
  G.tag('WHAT DO YOU DO?', w * q(.275, .5), h * q(.74, .345), q(104, 96), 5, { rot: -.03 }); const O = createCanvas(w, h); G.finish(O); fs.writeFileSync(`${out}/cover-${n}.jpg`, O.toBuffer('image/jpeg', 92)); } });
