(function (root) {
  'use strict';
  var App = root.App, Coach = root.IronPulseCoach, P = root.IronPulsePhysique, V = root.IronPulseVision, DB = root.IronPulseDB, N = DB.Native, Data = root.IronPulseData, F = root.IronPulseNutrition, esc = App.esc;
  var VIEWS = ['front', 'side', 'back'], GOTO = { front: 'Face the phone', side: 'Turn to your side', back: 'Turn your back' };
  function minor() { return App.state.profile.age < 18; }
  function days(a, b) { return Math.round((b - a) / 864e5); }

  App.checkBlock = function () {
    var c = App.state.checks, last = c[c.length - 1], now = App.now();
    if (minor()) return '<section class="block" style="padding-top:28px"><h2>Body check</h2><p class="dim">Photo comparison is for adults, because bodies under 18 change on their own schedule. Your strength, records and measurements are all below.</p></section>';
    if (!last) return '<section class="block" style="padding-top:28px"><div style="display:grid;grid-template-columns:1fr 128px;gap:16px;align-items:center"><div><h2>See the change</h2><p class="dim" style="margin-top:8px">Take three guided photos now. In a week or a month, IronPulse lines them up and tells you what really changed.</p></div><img src="img/pose-' + sex() + '-front.webp" alt="" style="width:128px;height:190px;object-fit:contain"></div><button type="button" class="btn" style="margin-top:20px" data-do="checkIntro">Take my first photos</button><p class="dim small" style="margin-top:10px">Photos stay on this phone. They are never uploaded.</p></section>';
    var d = days(last.at, now), due = d >= 7;
    return '<section class="block" style="padding-top:28px"><div class="split"><h2>Body check</h2><span class="dim small">' + (d ? App.plural(d, 'day') + ' ago' : 'Today') + '</span></div><button type="button" style="display:block;width:100%;margin-top:12px" data-do="' + (c.length > 1 ? 'compare' : 'check') + '" data-arg="' + (c.length > 1 ? '' : last.id) + '" aria-label="' + (c.length > 1 ? 'Compare' : 'Open') + '"><div class="shots">' + (c.length > 1 ? [shotTag(c[0], 'front', App.date(c[0].at)), shotTag(last, 'front', App.date(last.at)), shotTag(last, 'side', 'Side')] : VIEWS.map(function (v) { return shotTag(last, v, P.VIEWS[v]); })).join('') + '</div></button><div class="btns" style="margin-top:14px">' + (c.length > 1 ? '<button type="button" class="btn white" data-do="compare">Compare</button>' : '') + '<button type="button" class="btn' + (due ? '' : ' alt') + '" data-do="checkIntro">New check</button></div>' + (due ? '' : '<p class="dim small" style="margin-top:10px">Best after at least a week. Day to day, water and food change more than muscle does.</p>') + (c.length > 1 ? '<button type="button" class="link" data-do="checks">All ' + c.length + ' checks</button>' : '') + '</section>';
  };
  function sex() { return App.state.profile.sex === 'female' ? 'f' : 'm'; }
  function shotTag(c, v, label) { var s = c.shots[v]; return '<div>' + (s ? '<img alt="' + P.VIEWS[v] + ', ' + App.date(c.at) + '" data-photo="' + s.photo + '">' : '') + '<span>' + label + '</span></div>'; }
  // Photos are read from private storage after the page is drawn
  function fill(el) { el.querySelectorAll('img[data-photo]').forEach(function (i) { DB.Photos.get(i.getAttribute('data-photo')).then(function (u) { if (u) i.src = u; else i.remove(); }); }); }
  App.views.progress.mount = fill;

  function intro() {
    App.open({ label: 'Body check', html: function () {
      return App.bar('Body check') + '<div class="scroll pad"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:8px 0 24px">' + VIEWS.map(function (v) { return '<figure style="margin:0;text-align:center"><img src="img/pose-' + sex() + '-' + v + '.webp" alt="" style="width:100%;height:210px;object-fit:contain"><figcaption class="dim small">' + P.VIEWS[v] + '</figcaption></figure>'; }).join('') + '</div><h1 style="font-size:32px">Set it up once, the same way every time.</h1><ol class="stack" style="margin-top:22px;font-size:17px">' + ['Prop the phone up at hip height, upright, screen towards you.', 'Stand about two and a half metres away, so your whole body shows.', 'Light in front of you, plain wall behind you.', 'Shorts, or shorts and a top. Fitted clothes, the same each time. Keep underwear and nudity out of it.', 'Same time of day, before food and training.'].map(function (t, i) { return '<li style="display:grid;grid-template-columns:28px 1fr"><b class="wide" style="line-height:1.4">' + (i + 1) + '</b><span>' + t + '</span></li>'; }).join('') + '</ol><p class="dim small" style="margin-top:22px">The phone tells you where to stand and takes the photos on its own. Everything happens on this phone. Photos are not uploaded, not in your gallery and not in backups, so they are gone if you uninstall the app.</p></div><div class="foot"><button type="button" class="btn" data-do="checkGo">Open the camera</button></div>'; } });
  }

  /* camera */
  function capture() {
    var at = 0, video = null, stream = null, timer = 0, dead = false, facing = 'user', good = 0, soft = 0, count = 0, countT = 0, busy = false, smart = false, shots = {}, failed = '', loading = true, el;
    var pg = App.open({ label: 'Body check camera', html: function () {
      return '<div class="cam"><video playsinline muted autoplay class="mir"></video><img class="ghost" alt="" style="position:absolute;left:0;right:0;top:19%;height:74%;margin:auto;opacity:.34;pointer-events:none"><div class="say wide" role="status" aria-live="polite" id="cam-say"></div><div class="count wide" id="cam-count" aria-hidden="true"></div></div><div class="bar" style="position:relative;z-index:2"><button type="button" class="icon" data-do="back" aria-label="Close camera">' + App.icon('x') + '</button><h2 id="cam-step" style="text-align:center"></h2><button type="button" class="link" style="padding:12px 14px" data-do="camFlip">Flip</button></div><div style="flex:1"></div><div class="foot" style="position:relative;z-index:2;background:linear-gradient(transparent,#000 60%)" id="cam-foot"></div>'; },
      mount: function (e) { el = e; video = e.querySelector('video'); step(); start(); }, close: stop });
    function q(i) { return el.querySelector(i); }
    function say(t) { var s = q('#cam-say'); if (s.textContent !== t) s.textContent = t; }
    function step() { good = soft = count = 0; q('#cam-step').textContent = P.VIEWS[VIEWS[at]] + ', ' + (at + 1) + ' of 3'; q('.ghost').src = 'img/pose-' + sex() + '-' + VIEWS[at] + '.webp'; say(loading ? 'Getting ready' : GOTO[VIEWS[at]]); foot(); }
    function foot() { q('#cam-foot').innerHTML = failed ? '<div class="stack"><button type="button" class="btn" data-do="camFile">Choose a ' + P.VIEWS[VIEWS[at]].toLowerCase() + ' photo</button><button type="button" class="btn alt" data-do="camSkip">Skip this one</button></div>' : '<div class="btns"><button type="button" class="btn alt" data-do="camTimer">' + (smart ? 'Use a timer' : 'Start 10 second timer') + '</button>' + (at ? '<button type="button" class="btn alt" data-do="camSkip">Skip</button>' : '') + '</div>'; }
    function stop() { dead = true; clearInterval(timer); clearInterval(countT); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); N.setKeepScreenOn(false); V.close(); }
    function fail(t) { failed = t; loading = false; clearInterval(timer); say(t); foot(); }
    function start() {
      N.setKeepScreenOn(true);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail('The camera is not available here');
      open().then(function () { return V.load(); }).then(function () { if (dead) return V.close(); smart = true; }, function (e) { if (e && e.cam) throw e; }).then(function () { if (dead) return; loading = false; step(); timer = setInterval(look, 220); }, function () { if (!dead) fail('IronPulse needs the camera for this. Allow it in your phone settings, or choose photos'); });
    }
    function open() {
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (s) { if (dead) { s.getTracks().forEach(function (t) { t.stop(); }); return; } stream = s; video.srcObject = s; video.classList.toggle('mir', facing === 'user'); return video.play(); }).catch(function () { throw { cam: true }; });
    }
    // The part of the camera picture that fills the screen, so what you see is what is kept
    function grab(max) {
      var vw = video.videoWidth, vh = video.videoHeight, r = q('.cam').getBoundingClientRect(), a = r.width / r.height, w = Math.min(vw, vh * a), h = Math.min(vh, vw / a), k = Math.min(1, max / h), c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, c.width, c.height); return c;
    }
    function look() {
      if (busy || dead || !video.videoWidth || !smart || countT && !good) return;
      busy = true;
      try { var c = grab(480), g = P.guide(V.detect(c), VIEWS[at], c.width / c.height); } catch (e) { smart = false; foot(); say(GOTO[VIEWS[at]]); busy = false; return; }
      if (g.soft && ++soft > 28) g = { ok: true, say: 'Hold still' };
      busy = false; q('.ghost').style.opacity = g.ok ? 0 : 0.34;
      if (g.ok) { good++; if (!countT) say(g.say); if (good >= 4 && !countT) run(3); }
      else { if (countT && good) { clearInterval(countT); countT = 0; q('#cam-count').textContent = ''; } good = 0; say(g.say); }
    }
    function run(n) {
      count = n; var c = q('#cam-count'); clearInterval(countT); c.textContent = n; if (App.state.sounds) N.playTone('tick');
      countT = setInterval(function () { count--; if (count > 0) { c.textContent = count; if (App.state.sounds) N.playTone('tick'); return; } clearInterval(countT); countT = 0; c.textContent = ''; shoot(); }, 1000);
    }
    function shoot() {
      var frames = [], v = VIEWS[at]; busy = true; good = 0;
      (function more() { if (dead) return; frames.push(grab(1600)); if (frames.length < 4) return setTimeout(more, 120); keep(v, frames); busy = false; })();
    }
    function keep(v, frames) {
      var ms = [], lm = null; if (smart) frames.forEach(function (c) { try { var l = V.detect(c); if (l) { lm = l; ms.push(P.measure(l, V.torso(c, c.width, c.height, l), v, c.width, c.height)); } } catch (e) { /* a frame that cannot be read is left out */ } });
      var c = frames[frames.length - 1]; shots[v] = { url: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height, box: P.frame(lm), m: P.median(ms) };
      if (App.state.sounds) N.playTone('pr'); N.vibrateSetDone(); next();
    }
    function next() { if (at < 2) { at++; step(); return; } if (!Object.keys(shots).length) { App.back(); return App.toast('No photos were taken'); } App.back(); saveSheet(shots); }
    Object.assign(App.actions, {
      camFlip: function () { facing = facing === 'user' ? 'environment' : 'user'; open().catch(function () { fail('That camera is not available'); }); }, camTimer: function () { good = 0; say(GOTO[VIEWS[at]]); run(10); }, camSkip: function () { clearInterval(countT); countT = 0; q('#cam-count').textContent = ''; next(); },
      camFile: function () {
        var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
        i.onchange = function () { var f = i.files[0]; if (!f) return; var im = new Image(), u = URL.createObjectURL(f); im.onload = function () { var k = Math.min(1, 1600 / im.naturalHeight), c = document.createElement('canvas'); c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); say('Reading the photo'); V.load().then(function () { smart = true; }, function () {}).then(function () { if (!dead) keep(VIEWS[at], [c]); }); }; im.onerror = function () { App.toast('That picture could not be opened'); }; im.src = u; }; i.click();
      }
    });
    return pg;
  }

  function saveSheet(shots) {
    App.sheet('Save this check', '<div class="shots">' + VIEWS.map(function (v) { return '<div>' + (shots[v] ? '<img alt="' + P.VIEWS[v] + '" src="' + shots[v].url + '">' : '') + '<span>' + P.VIEWS[v] + '</span></div>'; }).join('') + '</div><label class="field" style="margin:18px 0 8px"><span>Weight today, ' + App.unit() + '</span></label>' + App.stepper('ck-w', App.w(App.state.profile.weightKg), 0.1, 20, 700, 'weight') + '<div class="stack" style="margin-top:20px"><button type="button" class="btn" data-do="checkSave">Save</button><button type="button" class="btn alt" data-do="checkGo">Take them again</button></div>');
    App.actions.checkSave = function () {
      var id = 'c' + App.now(), c = { id: id, at: App.now(), weightKg: Math.min(300, Math.max(25, App.kg(App.num(document.getElementById('ck-w').value, 20, 700, App.w(App.state.profile.weightKg))))), shots: {} };
      Promise.all(Object.keys(shots).map(function (v) { var s = shots[v]; c.shots[v] = { photo: id + '-' + v, w: s.w, h: s.h, box: s.box, m: s.m }; return App.state.isSample ? null : DB.Photos.save(id + '-' + v, s.url); })).then(function () {
        App.logWeight(c.weightKg); App.state.checks.push(c); App.save(); App.closeSheet(); App.back(true); App.go('progress'); if (App.state.checks.length > 1) compare(); else App.toast('Saved. Come back in one to two weeks.');
      }, function () { App.toast('The photos could not be saved. Free up some space and try again.'); });
    };
  }

  /* compare and review */
  function context(a, b) {
    var s = App.state, inside = s.sessions.filter(function (x) { return x.completedAt > a.at && x.completedAt <= b.at; }), gains = [], seen = {};
    inside.forEach(function (x) { x.exercises.forEach(function (e) { seen[e.exerciseId] = 1; }); });
    Object.keys(seen).forEach(function (id) { var ex = Data.EXERCISE_MAP[id]; if (!ex) return; var h = Coach.history(s, id), be = h.filter(function (x) { return x.date <= a.at; }).slice(-3), af = h.filter(function (x) { return x.date > a.at && x.date <= b.at; }).slice(-3), top = function (l) { return Math.max.apply(null, l.map(function (x) { var t = Coach.best(x.sets, ex); return t.weight > 0 ? Coach.e1rm(t.weight, t.reps) : t.reps; })); }; if (be.length && af.length) { var g = top(af) / top(be) - 1; if (g > 0.02) gains.push([ex.name.toLowerCase(), g * (ex.category === 'compound' ? 2 : 1)]); } });
    return { unit: App.unit(), heightCm: s.profile.heightCm, weightA: a.weightKg, weightB: b.weightKg, sessions: inside.length, planned: s.program ? s.program.days.length : 3, aim: F.targets(s, App.now()).aim, gains: gains.sort(function (x, y) { return y[1] - x[1]; }).map(function (g) { return g[0]; }) };
  }
  function compare() {
    var c = App.state.checks, ia = 0, ib = c.length - 1, v = 'front', pos = 0.5;
    var pg = App.open({ label: 'Compare', html: function () {
      var a = c[ia], b = c[ib], r = P.review(a, b, context(a, b)), rows = r.rows.filter(function (x) { return x.view === (v === 'side' ? 'side' : 'front'); }), have = VIEWS.filter(function (x) { return a.shots[x] && b.shots[x]; });
      if (have.indexOf(v) === -1) v = have[0] || 'front';
      return App.bar('Compare') + '<div class="scroll"><div class="cmp" id="cmp"><div class="b"><img alt="' + P.VIEWS[v] + ', ' + App.date(b.at) + '"></div><div class="a"><img alt="' + P.VIEWS[v] + ', ' + App.date(a.at) + '"></div><div class="bar" role="slider" tabindex="0" aria-label="Before and after" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div><span style="left:10px">' + App.date(a.at) + '</span><span style="right:10px">' + App.date(b.at) + '</span></div><div class="pad" style="padding-top:14px"><div class="seg">' + VIEWS.map(function (x) { return '<button type="button" class="' + (x === v ? 'on' : '') + '" data-do="cmpView" data-arg="' + x + '"' + (have.indexOf(x) === -1 ? ' disabled style="opacity:.35"' : '') + '>' + P.VIEWS[x] + '</button>'; }).join('') + '</div>' + (c.length > 2 ? '<div class="btns" style="margin-top:12px"><button type="button" class="btn alt fit" data-do="cmpPick" data-arg="a">From ' + App.date(a.at) + '</button><button type="button" class="btn alt fit" data-do="cmpPick" data-arg="b">To ' + App.date(b.at) + '</button></div>' : '') + '</div>' +
        '<section class="block"><p class="dim">' + App.plural(r.gap, 'day') + ' apart</p><h1 style="font-size:32px;margin:6px 0 16px">' + esc(r.title) + '</h1><div class="stack" style="font-size:17px">' + r.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div></section><section class="block"><h2>What to do next</h2><p style="font-size:17px">' + esc(r.next) + '</p></section>' +
        (rows.length ? '<section class="block"><h2>Outline, ' + (v === 'side' ? 'from the side' : 'from the front') + '</h2><ul class="rows">' + rows.map(function (x) { return '<li class="row" style="min-height:52px"><div class="grow">' + P.NAMES[x.part] + '</div><div class="val">' + (x.real ? (x.pct > 0 ? '+' : '') + x.pct + '%' : 'No clear change') + '<small>' + (x.real && x.cm != null ? 'about ' + Math.abs(x.cm) + ' cm ' + (x.pct > 0 ? 'wider' : 'narrower') : (x.pct > 0 ? '+' : '') + x.pct + '%') + '</small></div></li>'; }).join('') + '</ul><p class="dim small" style="margin-top:12px">Widths are measured from the photos and compared to your height. Anything under ' + P.NOISE + '% can come from the photo itself. For exact numbers use a tape measure.</p></section>' : '') + '</div>'; },
      mount: function (el) {
        var a = c[ia].shots[v], b = c[ib].shots[v], box = el.querySelector('#cmp'), bar = box.querySelector('.bar');
        [[a, '.a img'], [b, '.b img']].forEach(function (x) { if (!x[0]) return; DB.Photos.get(x[0].photo).then(function (u) { var i = box.querySelector(x[1]); if (!u || !i) return; i.src = u; place(i, x[0], box); }); });
        function set(p) { pos = Math.min(1, Math.max(0, p)); box.querySelector('.a').style.clipPath = 'inset(0 ' + (100 - pos * 100) + '% 0 0)'; bar.style.left = pos * 100 + '%'; bar.setAttribute('aria-valuenow', Math.round(pos * 100)); }
        set(pos); var on = false, mv = function (e) { var r = box.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
        box.onpointerdown = function (e) { on = true; box.setPointerCapture(e.pointerId); mv(e); }; box.onpointermove = function (e) { if (on) mv(e); }; box.onpointerup = box.onpointercancel = function () { on = false; };
        bar.onkeydown = function (e) { if (e.key === 'ArrowLeft') set(pos - 0.05); if (e.key === 'ArrowRight') set(pos + 0.05); };
      } });
    App.actions.cmpView = function (x) { v = x; pg.draw(); };
    App.actions.cmpPick = function (w) { App.sheet(w === 'a' ? 'Compare from' : 'Compare to', c.map(function (x, i) { var bad = w === 'a' ? i >= ib : i <= ia; return '<button type="button" class="pick' + ((w === 'a' ? ia : ib) === i ? ' on' : '') + '" data-do="cmpSet" data-arg="' + w + i + '"' + (bad ? ' disabled style="opacity:.35"' : '') + '><div class="grow"><h3>' + App.date(x.at, { month: 'long', day: 'numeric', year: 'numeric' }) + '</h3><p>' + App.w(x.weightKg) + ' ' + App.unit() + '</p></div><i></i></button>'; }).join('')); };
    App.actions.cmpSet = function (x) { if (x[0] === 'a') ia = Number(x.slice(1)); else ib = Number(x.slice(1)); App.closeSheet(); pg.draw(); };
  }
  // Scale both photos so head and heels line up, whatever the distance to the camera was
  function place(img, s, box) {
    var W = box.clientWidth, H = box.clientHeight, k, x, y;
    if (s.box && s.box.bottom - s.box.top > 0.3) { k = 0.82 * H / ((s.box.bottom - s.box.top) * s.h); x = W / 2 - s.box.cx * s.w * k; y = 0.11 * H - s.box.top * s.h * k; } else { k = Math.max(W / s.w, H / s.h); x = (W - s.w * k) / 2; y = (H - s.h * k) / 2; }
    img.style.width = s.w * k + 'px'; img.style.height = s.h * k + 'px'; img.style.left = x + 'px'; img.style.top = y + 'px';
  }

  Object.assign(App.actions, {
    checkIntro: intro, checkGo: function () { App.closeSheet(); while (App.top()) App.back(); if (App.state.isSample) return App.toast('Start your own plan to take photos'); capture(); }, compare: compare,
    check: function (id) { var c = App.state.checks.filter(function (x) { return x.id === id; })[0]; App.open({ label: 'Check', html: function () { return App.bar(App.date(c.at, { month: 'long', day: 'numeric', year: 'numeric' })) + '<div class="scroll"><div class="pad"><p class="lede" style="margin-bottom:14px">' + App.w(c.weightKg) + ' ' + App.unit() + '</p></div>' + VIEWS.filter(function (v) { return c.shots[v]; }).map(function (v) { return '<img alt="' + P.VIEWS[v] + '" data-photo="' + c.shots[v].photo + '" style="width:100%;display:block;margin-bottom:4px">'; }).join('') + '<div class="pad"><button type="button" class="link" data-do="dropCheck" data-arg="' + id + '">Delete this check</button></div></div>'; }, mount: fill }); },
    checks: function () { App.open({ label: 'All checks', html: function () { return App.bar('All checks') + '<div class="scroll pad">' + App.state.checks.slice().reverse().map(function (c) { return '<button type="button" style="display:block;width:100%;margin-bottom:24px" data-do="check" data-arg="' + c.id + '"><div class="split" style="margin-bottom:8px"><h3>' + App.date(c.at, { month: 'long', day: 'numeric' }) + '</h3><span class="dim">' + App.w(c.weightKg) + ' ' + App.unit() + '</span></div><div class="shots">' + VIEWS.map(function (v) { return shotTag(c, v, P.VIEWS[v]); }).join('') + '</div></button>'; }).join('') + '</div>'; }, mount: fill }); },
    dropCheck: function (id) { App.confirm('Delete these photos?', 'This cannot be undone.', 'Delete', function () { var c = App.state.checks.filter(function (x) { return x.id === id; })[0]; App.state.checks = App.state.checks.filter(function (x) { return x.id !== id; }); App.save(); Object.keys(c.shots).forEach(function (v) { DB.Photos.remove(c.shots[v].photo); }); App.back(true); App.refresh(); App.toast('Deleted'); }); }
  });
})(window);
