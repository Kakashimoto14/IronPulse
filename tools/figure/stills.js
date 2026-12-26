// Renders the still pictures the app ships: exercise thumbnails, body-check poses and the sample "photos".
// node tools/figure/stills.js   (needs Playwright; run after changing the figure, a movement or its framing)
const fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const W = path.join(__dirname, '../../assets/www/');
// Where in the rep each movement reads best, if not at three quarters
const AT = { idle: 0 };
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.setContent('<body></body>');
  for (const f of ['data/exercises.js', 'data/body-male.js', 'data/body-female.js', 'engine/motion.js', 'engine/stage.js']) await p.addScriptTag({ path: W + 'js/' + f });
  const out = await p.evaluate(({ AT, only }) => {
    const res = {}, M = IronPulseMotion.MOVES, seen = {};
    const small = (src, w, h, q, bg, warp) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      if (bg) { const g = x.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, h * 0.7); g.addColorStop(0, '#3a3b3d'); g.addColorStop(1, '#17181a'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      if (warp) for (let y = 0; y < h; y++) { const k = 1 + warp * Math.exp(-Math.pow((y / h - 0.27) / 0.075, 2)); x.drawImage(src, 0, y * src.height / h, src.width, src.height / h, w / 2 - w * k / 2, y, w * k, 1); } else x.drawImage(src, 0, 0, w, h);
      return c.toDataURL('image/webp', q);
    };
    const c = document.createElement('canvas'), st = IronPulseStage.create(c, { still: true, width: 384, height: 384, zoom: 0.94 });
    IronPulseData.EXERCISES.forEach(ex => { if (seen[ex.move]) return; seen[ex.move] = 1; const m = M[ex.move], at = AT[ex.move] == null ? 0.75 : AT[ex.move]; M['_' + ex.move] = Object.assign({}, m, { pose: () => m.pose(at) });
      if (only !== 'poses') for (const s of ['male', 'female']) { st.render({ sex: s, move: '_' + ex.move, heat: IronPulseStage.exerciseHeat(ex), cloth: 'black' }, 0); res['moves/' + s[0] + '-' + ex.move] = small(c, 192, 192, 0.82); } });
    st.stop();
    [['front', 0], ['side', 90], ['back', 180]].forEach(v => { for (const s of ['male', 'female']) {
      const d = document.createElement('canvas'), z = IronPulseStage.create(d, { still: true, width: 540, height: 960, yaw: v[1], pitch: 1, zoom: 1, floor: [0, 0, 0] }); z.render({ sex: s, move: 'idle', heat: {}, cloth: 'red' }, 0);
      res['pose-' + s[0] + '-' + v[0]] = small(d, 405, 720, 0.85);
      if (s === 'male') { res['check-' + v[0] + '-a'] = small(d, 540, 960, 0.8, true); res['check-' + v[0] + '-b'] = small(d, 540, 960, 0.8, true, 0.058); } z.stop(); } });
    return res;
  }, { AT, only: process.argv[2] });
  fs.mkdirSync(W + 'img/moves', { recursive: true }); let n = 0;
  for (const k in out) { const d = Buffer.from(out[k].split(',')[1], 'base64'); n += d.length; fs.writeFileSync(W + 'img/' + k + '.webp', d); }
  console.log(Object.keys(out).length + ' pictures, ' + Math.round(n / 1024) + ' KB'); await b.close();
})();
