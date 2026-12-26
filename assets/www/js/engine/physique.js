(function (root) {
  'use strict';
  /* Reads body shape from a pose (33 MediaPipe landmarks) and a cut-out mask, and compares two check-ins.
     Everything is a share of body height, so standing a little closer or further away cancels out. */
  var L = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28, lheel: 29, rheel: 30, lt: 31, rt: 32 };
  var VIEWS = { front: 'Front', side: 'Side', back: 'Back' };
  var NOISE = 5; // percent. Two photos of the same body can differ by about this much

  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function seen(p) { return p && (p.visibility == null || p.visibility > 0.5); }

  /* Is this a good photo yet? One instruction at a time, most important first. aspect = width / height */
  function guide(lm, view, aspect) {
    if (!lm || !lm.length) return { ok: false, say: 'Step into the frame' };
    var top = lm[L.nose].y, feet = Math.max(lm[L.lheel].y, lm[L.rheel].y, lm[L.lt].y, lm[L.rt].y), cx = mid(lm[L.lh], lm[L.rh]).x, tall = feet - top;
    if (feet > 0.985 || !(seen(lm[L.la]) || seen(lm[L.ra]))) return { ok: false, say: 'Step back until your feet show' };
    if (top < 0.05) return { ok: false, say: 'Step back a little' };
    if (tall < 0.55) return { ok: false, say: 'Come closer' };
    if (cx < 0.38 || cx > 0.62) return { ok: false, say: 'Stand in the middle' };
    var torso = Math.abs(mid(lm[L.lh], lm[L.rh]).y - mid(lm[L.ls], lm[L.rs]).y), wide = Math.abs(lm[L.ls].x - lm[L.rs].x) * aspect / torso;
    if (view === 'side') { if (wide > 0.42) return { ok: false, say: 'Turn fully to the side' }; }
    else {
      if (wide < 0.5) return { ok: false, say: view === 'back' ? 'Turn your back to the phone' : 'Face the phone' };
      var hip = Math.abs(lm[L.lh].x - lm[L.rh].x);
      if (Math.abs(lm[L.lw].x - cx) < hip * 0.85 || Math.abs(lm[L.rw].x - cx) < hip * 0.85) return { ok: false, say: 'Arms a little away from your sides' };
      if (Math.abs(lm[L.ls].y - lm[L.rs].y) > 0.035) return { ok: false, say: 'Level your shoulders' };
      // Left and right swap when someone turns round. Pose models can mix this up, so it is a request the camera drops after a while
      if (lm[L.ls].x > lm[L.rs].x === (view === 'back')) return { ok: false, soft: true, say: view === 'back' ? 'Turn your back to the phone' : 'Face the phone' };
    }
    return { ok: true, say: 'Hold still' };
  }

  /* cuts: square cut-outs from IronPulseVision.torso, w and h: photo size in pixels.
     Widths come from summed edge confidence, which is finer than whole pixels. */
  function measure(lm, cuts, view, w, h) {
    if (!lm || !cuts || !cuts.length) return null;
    return median(cuts.map(function (c) { return one(lm, c, view, w, h); }));
  }
  function one(lm, cut, view, w, h) {
    var d = cut.data, W = cut.w, H = cut.h, unit = cut.side / W;
    var head = lm[L.nose].y, feet = (lm[L.lheel].y + lm[L.rheel].y) / 2, tall = (feet - head) * h / 0.91; // nose to heel is about 91% of standing height
    if (tall < h * 0.35) return null;
    var sh = mid(lm[L.ls], lm[L.rs]), hp = mid(lm[L.lh], lm[L.rh]);
    // Width of the part of the body that holds the point, averaged over a few rows
    function run(p) {
      var c = Math.round((p.x * w - cut.x) / unit), r = (p.y * h - cut.y) / unit, s = 0, k = 0, band = Math.max(1, Math.round(tall * 0.006 / unit));
      if (c < 1 || c > W - 2) return null;
      for (var yy = Math.round(r) - band; yy <= Math.round(r) + band; yy++) {
        if (yy < 0 || yy >= H) continue;
        var at = function (x) { return d[yy * W + x]; };
        var m = c; if (at(m) < 0.5) { var o = Math.round(W * 0.04), f = -1; for (var q = -o; q <= o; q++) if (at(Math.min(W - 1, Math.max(0, c + q))) > 0.5) { f = c + q; break; } if (f < 0) continue; m = f; }
        var a = m, b = m, sum = at(m);
        while (a > 0 && at(a - 1) > 0.12 && !(at(a - 1) > at(a) + 0.05 && at(a) < 0.5)) sum += at(--a);
        while (b < W - 1 && at(b + 1) > 0.12 && !(at(b + 1) > at(b) + 0.05 && at(b) < 0.5)) sum += at(++b);
        if (a === 0 || b === W - 1) continue; // runs out of the square
        s += sum; k++;
      }
      return k ? s / k * unit / tall : null;
    }
    function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    function extreme(from, to, best) { var r = null; for (var t = from; t <= to + 1e-6; t += 0.04) { var v = run(lerp(sh, hp, t)); if (v != null && (r == null || best(v, r))) r = v; } return r; }
    function more(a, b) { return a > b; }
    function mean(from, to) { var s = 0, n = 0; for (var t = from; t <= to + 1e-6; t += 0.03) { var v = run(lerp(sh, hp, t)); if (v != null) { s += v; n++; } } return n > 4 ? s / n : null; }
    // Smooth out single odd rows, then take the narrowest place between ribs and hips
    function narrow(from, to) {
      var a = [], r = null; for (var t = from; t <= to + 1e-6; t += 0.03) { var v = run(lerp(sh, hp, t)); if (v != null) a.push(v); }
      for (var i = 2; i < a.length - 2; i++) { var m = a.slice(i - 2, i + 3).sort(function (x, y) { return x - y; })[2]; if (r == null || m < r) r = m; }
      return r;
    }
    var out = {};
    if (view === 'side') {
      out.chest = run(lerp(sh, hp, 0.35)); out.waist = mean(0.55, 0.88); out.hips = extreme(1, 1.16, more);
    } else {
      out.shoulders = run(lerp(sh, hp, 0.05)); out.waist = narrow(0.4, 0.88); out.hips = extreme(0.98, 1.2, more);
      var a = run(lerp(lm[L.lh], lm[L.lk], 0.5)), b = run(lerp(lm[L.rh], lm[L.rk], 0.5));
      if (a != null && b != null && Math.max(a, b) < 0.16) out.thighs = (a + b) / 2; // wider means the legs touch
    }
    Object.keys(out).forEach(function (k) { if (out[k] == null || !isFinite(out[k])) delete out[k]; else out[k] = Math.round(out[k] * 1e4) / 1e4; });
    out.lean = Math.round(Math.atan2((sh.x - hp.x) * w, (hp.y - sh.y) * h) * 573) / 10;
    return out;
  }
  // Several frames of the same pose: take the middle value of each width
  function median(list) {
    list = list.filter(Boolean); if (!list.length) return null;
    var out = {}; Object.keys(NAMES).concat('lean').forEach(function (k) { var v = list.map(function (m) { return m[k]; }).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); if (v.length * 2 > list.length) out[k] = v[v.length >> 1]; });
    return out;
  }
  // Where the body sits in the frame, so two photos can be lined up
  function frame(lm) { return lm ? { top: lm[L.nose].y, bottom: (lm[L.lheel].y + lm[L.rheel].y) / 2, cx: mid(lm[L.lh], lm[L.rh]).x } : null; }

  var NAMES = { shoulders: 'Shoulders', chest: 'Chest', waist: 'Waist', hips: 'Hips', thighs: 'Thighs' };
  function compare(a, b, heightCm) {
    var rows = [];
    Object.keys(VIEWS).forEach(function (v) {
      var x = a.shots[v] && a.shots[v].m, y = b.shots[v] && b.shots[v].m; if (!x || !y) return;
      Object.keys(NAMES).forEach(function (k) {
        if (!x[k] || !y[k]) return;
        if (v === 'back') return; // the front already covers these widths
        var pct = (y[k] / x[k] - 1) * 100;
        rows.push({ view: v, part: k, name: NAMES[k] + (v === 'side' ? ', from the side' : ''), pct: Math.round(pct * 10) / 10, cm: heightCm ? Math.round((y[k] - x[k]) * heightCm * 10) / 10 : null, real: Math.abs(pct) >= NOISE });
      });
    });
    return rows;
  }

  function days(a, b) { return Math.max(0, Math.round((b - a) / 864e5)); }
  function list(w) { return w.length < 2 ? w[0] || '' : w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1]; }
  function low(r) { return r.name.toLowerCase(); }

  /* Plain-words review. It describes change and what the log says about it.
     It never rates how a body looks and never guesses body fat. */
  function review(a, b, ctx) {
    var rows = compare(a, b, ctx.heightCm), gap = days(a.at, b.at), up = rows.filter(function (r) { return r.real && r.pct > 0; }), down = rows.filter(function (r) { return r.real && r.pct < 0; });
    var out = { rows: rows, gap: gap, title: '', text: [], next: '' };
    var changed = up.length + down.length, dw = ctx.weightA && ctx.weightB ? Math.round((ctx.weightB - ctx.weightA) * 10) / 10 : null;
    if (!rows.length) out.title = 'Look at the photos side by side';
    else if (!changed) out.title = gap < 21 ? 'Too early to see much, and that is normal' : 'Your shape is holding steady';
    else {
      var parts = function (rows) { return rows.map(function (r) { return r.part; }).filter(function (p, i, l) { return l.indexOf(p) === i; }).map(function (p) { return NAMES[p].toLowerCase(); }); };
      out.title = up.length && down.length ? 'Wider ' + list(parts(up)) + ', narrower ' + list(parts(down)) : up.length ? 'Wider ' + list(parts(up)) : 'Narrower ' + list(parts(down));
    }

    if (!rows.length) out.text.push('IronPulse could not outline your body in one of these check-ins, so there are no measurements this time. Use the slider above.');
    if (down.length) out.text.push('Narrower than before: ' + list(down.map(function (r) { return low(r) + ' (' + Math.abs(r.pct) + '%)'; })) + '.');
    if (up.length) out.text.push('Wider than before: ' + list(up.map(function (r) { return low(r) + ' (' + r.pct + '%)'; })) + '.');
    if (rows.length && !changed) out.text.push('Every outline is within ' + NOISE + '% of last time. That is smaller than the difference between two photos taken on the same day.');
    if (gap < 14 && changed) out.text.push('With only ' + gap + ' day' + (gap === 1 ? '' : 's') + ' between them, food, water, a pump and clothing can explain changes like this. Watch for them to stay at the next check.');

    var log = [];
    if (dw != null) log.push(Math.abs(dw) < 0.4 ? 'your weight stayed about the same' : 'your weight went ' + (dw > 0 ? 'up ' : 'down ') + (ctx.unit === 'lb' ? Math.round(Math.abs(dw) * 22.0462) / 10 + ' lb' : Math.abs(dw) + ' kg'));
    log.push(ctx.sessions ? 'you trained ' + ctx.sessions + ' time' + (ctx.sessions === 1 ? '' : 's') : 'you logged no training');
    if (ctx.gains && ctx.gains.length) log.push('you got stronger on ' + list(ctx.gains.slice(0, 3)));
    out.text.push('In the same time ' + list(log) + '.');

    var perWeek = gap ? ctx.sessions / (gap / 7) : 0, waist = rows.filter(function (r) { return r.part === 'waist'; })[0], rate = dw != null && gap >= 7 ? dw / (gap / 7) / (ctx.weightA || 70) * 100 : 0;
    if (rate < -1) out.next = 'You are losing weight fast. Eat a little more, mostly protein, so you keep the muscle.';
    else if (gap >= 10 && perWeek < ctx.planned * 0.6) out.next = 'You trained ' + (Math.round(perWeek * 10) / 10) + ' times a week and planned ' + ctx.planned + '. Getting closer to the plan will change more than any other tweak. A shorter plan you can keep also counts.';
    else if (ctx.gains && ctx.gains.length && dw != null && Math.abs(dw) < 0.8) out.next = 'Stronger at the same weight is a good sign. Keep going exactly like this.';
    else if (ctx.aim === 'gain' && dw != null && gap >= 14 && dw <= 0) out.next = 'You want to gain, and your weight has not moved. Add about 150 kcal a day.';
    else if (ctx.aim === 'lose' && dw != null && gap >= 21 && dw >= 0 && !(waist && waist.real && waist.pct < 0)) out.next = 'You want to lose fat, and your weight has not moved in ' + gap + ' days. Log your food for one full week to see where you are.';
    else out.next = 'Keep the plan. Check again in ' + (gap < 14 ? 'one to two weeks' : 'two to four weeks') + ', at the same time of day and in similar clothes.';
    if (Math.abs(((a.shots.front || {}).m || {}).lean - ((b.shots.front || {}).m || {}).lean) > 3) out.text.push('You stand a little differently in the two front photos, so read the numbers loosely.');
    return out;
  }

  var api = { guide: guide, measure: measure, median: median, frame: frame, compare: compare, review: review, VIEWS: VIEWS, NAMES: NAMES, NOISE: NOISE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IronPulsePhysique = api;
})(typeof window !== 'undefined' ? window : globalThis);
