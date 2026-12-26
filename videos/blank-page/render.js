// node render.js <long|short> <work_dir> video <out.mp4> [from to]   raw frames piped to ffmpeg (no sound)
// node render.js <long|short> <work_dir> pick <out.jpg> <t1,t2,...|mid> [cols] [tile_width]
const { createCanvas } = require('@napi-rs/canvas'), fs = require('fs'), { spawn } = require('child_process');
const G = require('./stage.js'), Z = require('./scenes.js'), plan = require('./plan.js');
const [, , name, work, mode, out, a1, a2, a3] = process.argv, FPS = 30, T0 = Date.now();
(async () => {
  await G.init(); const D = JSON.parse(fs.readFileSync(`${work}/${name}.json`)), L = plan(name, D.words), dur = D.dur; const [w, h] = name === 'long' ? [1920, 1080] : [1080, 1920]; G.size(w, h); G.setCaps(D.words); const O = createCanvas(w, h), S = G.S;
  const draw = T => { let i = L.length - 1; while (i > 0 && L[i].t > T) i--; const s = L[i], t = T - s.t, d = (L[i + 1] ? L[i + 1].t : dur) - s.t, c = S.c; S.T = T; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#111'; c.fillRect(0, 0, w, h);
    const k = i ? 1 + .055 * Math.pow(1 - Math.min(1, t / .22), 3) : 1; c.save(); c.translate(w / 2, h / 2); c.scale(k, k); c.translate(-w / 2, -h / 2); Z[s.scene](t, d, s.o); c.restore(); G.caption(T);
    const end = dur - T; if (end < .8) { c.fillStyle = `rgba(245,240,226,${1 - end / .8})`; c.fillRect(0, 0, w, h); } G.finish(O); };
  if (mode === 'shots') { fs.writeFileSync(out || '/dev/null', JSON.stringify(L.map((s, i) => ({ ...s, d: (L[i + 1]?.t ?? dur) - s.t })))); L.forEach((s, i) => console.log(s.t.toFixed(2), ((L[i + 1]?.t ?? dur) - s.t).toFixed(2), s.scene, JSON.stringify(s.o))); return; }
  if (mode === 'pick') { const ts = a1 === 'mid' ? L.map((s, i) => s.t + ((L[i + 1]?.t ?? dur) - s.t) * .72) : a1.split(',').map(Number), cols = +a2 || 4, tw = +a3 || 480, th = Math.round(tw * h / w), R = createCanvas(cols * tw, Math.ceil(ts.length / cols) * th), r = R.getContext('2d'); ts.forEach((t, i) => { draw(t); r.drawImage(O, (i % cols) * tw, Math.floor(i / cols) * th, tw, th); r.font = '20px Type'; r.fillStyle = '#ff0'; r.fillText(t.toFixed(1), (i % cols) * tw + 6, Math.floor(i / cols) * th + 22); }); fs.writeFileSync(out, R.toBuffer('image/jpeg', 86)); return; }
  const f0 = Math.round((+a1 || 0) * FPS), f1 = a2 ? Math.round(+a2 * FPS) : Math.round(dur * FPS); const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = f0; f < f1; f++) { draw(f / FPS); const b = Buffer.from(O.data()); if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r)); if ((f - f0) % 300 === 0) console.log(name, f, f1, ((Date.now() - T0) / 1000 | 0) + 's'); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('done', out);
})().catch(e => { console.error(e.stack); process.exit(1); });
