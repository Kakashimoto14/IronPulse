(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, Stage = root.IronPulseStage, esc = App.esc, MAP = Data.EXERCISE_MAP;
  var pick = null, q = '', group = 'All', diff = 'All', kind = 'All', mine = false, recovery = false, studio = null;
  var GROUPS = ['All', 'Chest', 'Back', 'Shoulders', 'Arms', 'Forearms', 'Core', 'Legs'];
  var PATTERN = { hpush: 'push press chest', vpush: 'overhead press', vpull: 'pull', hpull: 'row pull', squat: 'legs', hinge: 'hip deadlift', lunge: 'single leg', aw: 'arm wrestling armwrestling grip', grip: 'forearm', power: 'explosive', conditioning: 'cardio', core: 'abs stomach' };

  function find(o) {
    var p = Coach.normalizeProfile(App.state.profile), w = o.q.toLowerCase().split(/\s+/).filter(Boolean);
    return Data.EXERCISES.filter(function (ex) {
      if (o.muscle && ex.primary.indexOf(o.muscle) === -1 && ex.secondary.indexOf(o.muscle) === -1) return false;
      if (o.group !== 'All' && !ex.primary.some(function (m) { return Data.MUSCLES[m].group === o.group; })) return false;
      if (o.diff && o.diff !== 'All' && ex.difficulty !== o.diff) return false;
      if (o.kind && o.kind !== 'All' && ex.category !== o.kind) return false;
      if (o.mine && !Data.has(ex, p.gear)) return false;
      var hay = (ex.name + ' ' + App.muscles(ex.primary).join(' ') + ' ' + ex.gear.map(function (g) { return Data.GEAR[g]; }).join(' ') + ' ' + (PATTERN[ex.pattern] || '')).toLowerCase().replace(/-/g, ' ');
      return w.every(function (x) { return hay.indexOf(x.replace(/-/g, ' ')) !== -1; });
    }).sort(function (a, b) { return o.muscle ? (b.primary.indexOf(o.muscle) !== -1) - (a.primary.indexOf(o.muscle) !== -1) : 0; });
  }
  function rows(list, act) {
    var fav = App.state.favorites;
    return list.length ? '<ul class="rows">' + list.map(function (ex) { return '<li><button type="button" class="row" data-do="' + act + '" data-arg="' + ex.id + '">' + App.thumb(ex) + '<div class="grow"><h3>' + esc(ex.name) + '</h3><p>' + esc(App.list(App.muscles(ex.primary))) + (fav.indexOf(ex.id) !== -1 ? ', saved' : '') + '</p></div></button></li>'; }).join('') + '</ul>'
      : '<p class="lede" style="padding:20px 0">No match. Try a shorter word' + (mine ? ', or include lifts you lack the equipment for' : '') + '.</p>';
  }
  function filters(o, act) { return '<div class="hs" style="margin-top:12px">' + GROUPS.map(function (g) { return '<button type="button" class="chip' + (o.group === g ? ' on' : '') + '" data-do="' + act + '" data-arg="' + g + '">' + g + '</button>'; }).join('') + '</div>'; }

  App.views.moves = {
    html: function () {
      return '<div class="stage" style="height:min(64vh, 580px)"><canvas id="studio" role="img" aria-label="3D figure. Tap a muscle to see its exercises"></canvas><div class="tools"><button type="button" data-do="turn" data-arg="0">Front</button><button type="button" data-do="turn" data-arg="90">Side</button><button type="button" data-do="turn" data-arg="180">Back</button><button type="button" class="' + (recovery ? 'on' : '') + '" aria-pressed="' + recovery + '" data-do="recovery">Recovery</button></div><div class="over" style="pointer-events:none" id="studio-cap">' + cap() + '</div></div>' +
        '<div class="pad" style="padding-top:20px"><input class="input" id="move-q" type="search" placeholder="Search ' + Data.EXERCISES.length + ' exercises" aria-label="Search exercises" value="' + esc(q) + '">' + filters({ group: group }, 'moveGroup') + '<div class="split" style="margin:14px 0 8px"><span class="dim small" id="move-n"></span><button type="button" class="link" style="font-size:15px" data-do="mine" aria-pressed="' + mine + '">' + (mine ? 'Show everything' : 'Only my equipment') + '</button></div><div id="move-list"></div></div>';
    },
    mount: function (v) {
      studio = App.stage(v.querySelector('#studio'), { interactive: true, zoom: 1.0, get: function () { return { sex: App.state.profile.sex, move: 'idle', heat: heat(), cloth: pick || recovery ? 'black' : 'red' }; }, onPick: function (m) { App.buzz(); pick = pick === m ? null : m; group = 'All'; list(); } });
      v.querySelector('#move-q').oninput = function () { q = this.value; list(); };
      list();
    }
  };
  function heat() { if (pick) { var h = {}; h[pick] = [190, 8, 4, 0.96]; return h; } return recovery ? App.recoveryHeat() : {}; }
  function cap() {
    if (pick) { var f = Coach.fatigue(App.state.sessions, App.now())[pick] || 0; return '<h1>' + Data.MUSCLES[pick].name + '</h1><p class="lede" style="margin-top:8px">' + (f > 0.6 ? 'Still tired from your last session' : f > 0.2 ? 'Mostly recovered' : 'Ready to train') + '</p>'; }
    return recovery ? '<h1>Recovery</h1><p class="lede" style="margin-top:8px">Red muscles are still tired</p>' : '<h1>Moves</h1><p class="lede" style="margin-top:8px">Tap a muscle, or drag to turn</p>';
  }
  function list() {
    var l = find({ q: q, group: group, diff: diff, kind: kind, muscle: pick, mine: mine }), el = document.getElementById('move-list'); if (!el) return;
    el.innerHTML = rows(l, 'move'); document.getElementById('move-n').textContent = App.plural(l.length, 'exercise') + (pick ? ' for ' + Data.MUSCLES[pick].name.toLowerCase() : ''); document.getElementById('studio-cap').innerHTML = cap();
    document.querySelectorAll('[data-do=moveGroup]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-arg') === group); });
  }

  /* choosing a lift for a plan or session */
  App.pickMove = function (title, done) {
    var o = { q: '', group: 'All', mine: true };
    var pg = App.open({ label: title, html: function () { return App.bar(title) + '<div class="pad" style="padding-bottom:12px"><input class="input" type="search" placeholder="Search" aria-label="Search exercises">' + filters(o, 'pickGroup') + '</div><div class="scroll pad" id="pick-list"></div>'; },
      mount: function (el) { var draw = function () { el.querySelector('#pick-list').innerHTML = rows(find(o), 'picked') + (o.mine ? '<button type="button" class="link" data-do="pickAll">Show lifts for other equipment too</button>' : ''); }; el.querySelector('input').oninput = function () { o.q = this.value; draw(); }; draw();
        App.actions.pickGroup = function (g) { o.group = g; pg.el.querySelectorAll('.chip').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-arg') === g); }); draw(); };
        App.actions.pickAll = function () { o.mine = false; draw(); }; App.actions.picked = function (id) { App.back(); done(id); }; } });
  };

  /* one exercise */
  App.actions.move = function (id) {
    var ex = MAP[id], s = null, speeds = [1, 0.5, 0.25], spdIdx = 0, muscles = true, labels = true, badForm = false, hasBad = !!(root.IronPulseMotion.hasBadForm && root.IronPulseMotion.hasBadForm(ex.move)), c = null, scrubbing = false; if (!ex) return;
    var h = Coach.history(App.state, id), pts = h.map(function (x) { var b = Coach.best(x.sets, ex); return { t: x.date, v: b.weight > 0 ? App.w(Coach.e1rm(b.weight, b.reps)) : b.reps }; }), pr = App.state.prs[id], weighted = pr && pr.weight > 0;
    if (weighted) pts = pts.filter(function (p, i) { return Coach.best(h[i].sets, ex).weight > 0; });
    c = (root.IronPulseMotion.MOVES[ex.move].cam || [30, 6]);
    App.open({ label: ex.name, html: function () {
      var fav = App.state.favorites.indexOf(id) !== -1, p = Coach.normalizeProfile(App.state.profile), alts = Data.alternatives(id, p.gear, p.jointSafeguards).slice(0, 4), hid = p.avoid.indexOf(id) !== -1;
      return App.bar('', '<button type="button" class="link" style="padding:12px 14px" data-do="fav" data-arg="' + id + '">' + (fav ? 'Saved' : 'Save') + '</button>') + '<div class="scroll"><div class="stage atlas" style="height:min(56vh, 520px)"><canvas role="img" aria-label="' + esc(ex.name) + ' shown in 3D"></canvas><svg class="mv-labels" id="mv-labels" aria-hidden="true"></svg><div class="tools"><button type="button" data-do="mvFace" data-arg="' + c[0] + '">Best</button><button type="button" data-do="mvFace" data-arg="0">Front</button><button type="button" data-do="mvFace" data-arg="90">Side</button><button type="button" data-do="mvFace" data-arg="180">Back</button><button type="button" class="on" aria-pressed="true" data-do="mvHeat">Muscles</button><button type="button" class="on" aria-pressed="true" data-do="mvLabels">Labels</button></div><div class="over" style="pointer-events:none"><h1 style="font-size:32px">' + esc(ex.name) + '</h1><p class="lede" id="mv-phase" style="margin-top:8px">&nbsp;</p></div></div>' +
        '<div class="tutor-bar"><button type="button" class="t-btn" id="mv-play" data-do="mvPlay" aria-label="Pause or play animation">Pause</button><input type="range" class="scrub" id="mv-scrub" min="0" max="999" value="0" aria-label="Scrub rep position"><button type="button" class="t-btn" id="mv-spd" data-do="mvSlow" aria-label="Change playback speed">1×</button>' + (hasBad ? '<button type="button" class="t-btn" id="mv-bad" data-do="mvBad" aria-pressed="false">Bad form</button>' : '') + '</div>' + (hasBad ? '<div class="bad-banner" id="mv-bad-tip" hidden><b>Common mistake: ' + esc(ex.bad) + '.</b> ' + esc(ex.fix) + '</div>' : '') +
        '<div class="pad">' +
        '<div class="legend-row"><span><i class="dot-pri"></i>Primary</span><span><i class="dot-sec"></i>Secondary</span><span><i class="dot-stab"></i>Stabilizer</span><span class="dim" style="margin-left:auto;font-size:11px">Educational guide</span></div>' +
        '<p style="margin-top:10px"><b class="hot">' + esc(App.list(App.muscles(ex.primary))) + '</b>' + (ex.secondary.length ? '<span class="dim">, helped by ' + esc(App.list(App.muscles(ex.secondary)).toLowerCase()) + '</span>' : '') + (ex.stabilizers && ex.stabilizers.length ? '<span class="dim"> · Stabilizers: ' + esc(App.list(App.muscles(ex.stabilizers)).toLowerCase()) + '</span>' : '') + '</p>' +
        (ex.subMuscles && ex.subMuscles.length && Data.SUB_MUSCLES ? '<p class="dim small" style="margin-top:4px">Targets: ' + esc(ex.subMuscles.map(function (k) { return Data.SUB_MUSCLES[k] ? Data.SUB_MUSCLES[k].name : k; }).join(', ')) + '</p>' : '') +
        '<p class="dim small" style="margin-top:6px">' + esc(ex.difficulty || 'Intermediate') + ' · ' + (ex.category === 'compound' ? 'Compound' : 'Isolation') + ' · ' + (ex.gear.length ? 'Needs ' + App.list(ex.gear.map(function (g) { return Data.GEAR[g].toLowerCase(); })) : 'No equipment') + '</p>' +
        '</div>' +
        '<section class="block"><h2>How to do it</h2><ol class="stack" id="mv-cues">' + ex.cues.map(function (t, i) { return '<li class="cue-item" style="display:grid;grid-template-columns:28px 1fr;font-size:17px"><b class="wide" style="line-height:1.4">' + (i + 1) + '</b><span>' + esc(t) + '</span></li>'; }).join('') + '</ol></section>' +
        '<section class="block"><h2>Watch out for</h2><p style="font-size:17px"><b>' + esc(ex.bad) + '.</b> ' + esc(ex.fix) + '</p></section><section class="block"><h2>Breathing &amp; Range of Motion</h2><p style="font-size:17px">' + esc(ex.breath) + '</p><p class="dim small" style="margin-top:8px">' + esc(ex.rom || '') + '</p></section><section class="block"><h2>Safety &amp; Joint Notes</h2><p class="dim" style="font-size:16px">' + esc(ex.safety || '') + '</p></section>' +
        (h.length ? '<section class="block"><h2>Your history</h2>' + (pr ? '<p class="dim" style="margin-bottom:14px">Best set: ' + App.set(ex, pr) + ', ' + App.date(pr.date) + '</p>' : '') + (pts.length > 1 ? '<p class="small dim" style="margin-bottom:6px">' + (weighted ? 'Estimated one-rep max, ' + App.unit() : ex.load === 'time' ? 'Longest hold, seconds' : 'Most reps in a set') + '</p>' + App.line(pts, { name: ex.name, unit: weighted ? App.unit() : '' }) : '') + '<ul class="rows" style="margin-top:14px">' + h.slice(-4).reverse().map(function (x) { return '<li class="row" style="min-height:48px"><div class="grow">' + App.date(x.date) + '</div><div class="val" style="font-weight:400;white-space:normal">' + x.sets.map(function (t) { return ex.load === 'time' ? t.reps + 's' : t.weight > 0 ? App.w(t.weight) + '×' + t.reps : t.reps; }).join(', ') + '</div></li>'; }).join('') + '</ul></section>' : '') +
        '<section class="block"><h2>Instead of this</h2><ul class="rows">' + alts.map(function (a) { return '<li><button type="button" class="row" data-do="move" data-arg="' + a.id + '">' + App.thumb(a) + '<div class="grow"><h3>' + esc(a.name) + '</h3><p>' + esc(App.list(App.muscles(a.primary))) + '</p></div></button></li>'; }).join('') + '</ul><div style="display:flex;gap:24px"><button type="button" class="link" data-do="toPlan" data-arg="' + id + '">Add to my plan</button><button type="button" class="link" data-do="avoid" data-arg="' + id + '">' + (hid ? 'Allow in my plans' : 'Never give me this') + '</button></div></section></div>'; },
      mount: function (el) {
        var ph = el.querySelector('#mv-phase'), sc = el.querySelector('#mv-scrub'), pb = el.querySelector('#mv-play'), cues = el.querySelectorAll('#mv-cues .cue-item'), lblSvg = el.querySelector('#mv-labels'), was = '', lastStep = -1, lblTick = 0;
        function drawLabels() {
          if (!lblSvg) return;
          if (!labels || !muscles || !s || !s.projectLabels) { lblSvg.innerHTML = ''; return; }
          var pts = s.projectLabels(ex), h = lblSvg.clientHeight || 400;
          if (!pts.length) { lblSvg.innerHTML = ''; return; }
          pts = pts.slice(0, 4);
          pts.sort(function (a, b) { return a.y - b.y; });
          var topY = 24, step = 27, maxY = Math.max(120, h - 135), svg = '';
          pts.forEach(function (pt, idx) {
            var ty = Math.min(maxY, topY + idx * step);
            var lx = 12, dotCol = pt.tier === 'pri' ? '#ff3b30' : '#ff9f0a';
            var pw = Math.max(76, Math.round(pt.name.length * 6.3 + 24));
            var rx = lx + pw;
            svg += '<path d="M' + rx + ' ' + ty.toFixed(1) + ' L' + (rx + 10) + ' ' + ty.toFixed(1) + ' L' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + '" fill="none" stroke="rgba(241,245,249,0.74)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>';
            svg += '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="3.6" fill="' + dotCol + '" stroke="#ffffff" stroke-width="1.4"/>';
            svg += '<rect x="' + lx + '" y="' + (ty - 11).toFixed(1) + '" rx="6" width="' + pw + '" height="22" fill="rgba(14,17,23,0.92)" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>';
            svg += '<circle cx="' + (lx + 9) + '" cy="' + ty.toFixed(1) + '" r="3.2" fill="' + dotCol + '" stroke="none"/>';
            svg += '<text x="' + (lx + 17) + '" y="' + (ty + 3.6).toFixed(1) + '" font-size="10.5" font-weight="700" fill="#f8fafc" stroke="none" font-family="Archivo,system-ui,-apple-system,sans-serif">' + esc(pt.name) + '</text>';
          });
          lblSvg.innerHTML = svg;
        }
        s = App.stage(el.querySelector('canvas'), { interactive: true, zoom: 1.04, drop: 0.12, get: function () { return { sex: App.state.profile.sex, move: ex.move, badForm: badForm, heat: muscles ? Stage.exerciseHeat(ex, badForm) : {}, cloth: 'black' }; }, onFrame: function (f) {
          var label = badForm ? ('Bad form · ' + ex.bad) : (f.phase + (f.breath ? ' · ' + f.breath : ''));
          if (label !== was) { was = label; ph.textContent = was || ' '; }
          if (sc && !scrubbing) sc.value = Math.round(f.u * 999);
          var ci = cues.length ? Math.min(cues.length - 1, Math.floor((f.step || 0) / 3 * cues.length)) : -1;
          if (ci !== lastStep && cues.length) { lastStep = ci; cues.forEach(function (li, idx) { li.classList.toggle('cue-active', idx === ci); }); }
          if ((lblTick++ % 3) === 0) drawLabels();
        } }, this.id);
        if (sc) {
          sc.addEventListener('input', function () { scrubbing = true; if (s) { s.play(false); s.seek(Number(sc.value) / 999); } if (pb) pb.textContent = 'Play'; });
          sc.addEventListener('change', function () { scrubbing = false; });
        }
        App.actions.mvFace = function (y) { if (s) s.face(Number(y), Number(y) === c[0] ? c[1] : 4); };
        App.actions.mvPlay = function (_, b) { if (!s) return; var next = !s.isPlaying(); s.play(next); b.textContent = next ? 'Pause' : 'Play'; b.classList.toggle('on', !next); };
        App.actions.mvSlow = function (_, b) { spdIdx = (spdIdx + 1) % speeds.length; var sp = speeds[spdIdx]; if (s) s.speed(sp); b.textContent = sp + '×'; b.classList.toggle('on', sp < 1); };
        App.actions.mvHeat = function (_, b) { muscles = !muscles; b.classList.toggle('on', muscles); b.setAttribute('aria-pressed', muscles); drawLabels(); };
        App.actions.mvLabels = function (_, b) { labels = !labels; b.classList.toggle('on', labels); b.setAttribute('aria-pressed', labels); drawLabels(); };
        App.actions.mvBad = function (_, b) { badForm = !badForm; b.classList.toggle('on', badForm); b.classList.toggle('warn', badForm); b.setAttribute('aria-pressed', badForm); b.textContent = badForm ? 'Good form' : 'Bad form'; var tip = el.querySelector('#mv-bad-tip'); if (tip) tip.hidden = !badForm; };
      } });
  };
  Object.assign(App.actions, {
    turn: function (y) { if (studio) studio.face(Number(y), 4); }, recovery: function (_, b) { recovery = !recovery; pick = null; b.classList.toggle('on', recovery); b.setAttribute('aria-pressed', recovery); list(); },
    moveGroup: function (g) { group = g; pick = null; list(); }, mine: function (_, b) { mine = !mine; b.textContent = mine ? 'Show everything' : 'Only my equipment'; list(); },
    fav: function (id, b) { var f = App.state.favorites, i = f.indexOf(id); if (i === -1) f.push(id); else f.splice(i, 1); b.textContent = i === -1 ? 'Saved' : 'Save'; App.save(); },
    toPlan: function (id) { App.sheet('Add to which session?', '<ul class="rows">' + App.state.program.days.map(function (d, i) { var has = d.exercises.some(function (e) { return e.exerciseId === id; }); return '<li><button type="button" class="row" data-do="toDay" data-arg="' + id + '|' + i + '"' + (has ? ' disabled' : '') + '><div class="grow"><h3>' + esc(d.title) + '</h3><p>' + (has ? 'Already there' : App.plural(d.exercises.length, 'lift') + ', ' + Coach.minutes(d.exercises) + ' min') + '</p></div></button></li>'; }).join('') + '</ul>'); },
    toDay: function (a) { a = a.split('|'); var d = App.state.program.days[Number(a[1])]; d.exercises.push(Coach.prescribe(MAP[a[0]], Coach.normalizeProfile(App.state.profile), false)); App.save(); App.closeSheet(); App.toast('Added to ' + d.title); },
    avoid: function (id, b) {
      var p = App.state.profile, l = p.avoid = p.avoid || [], i = l.indexOf(id);
      if (i !== -1) { l.splice(i, 1); b.textContent = 'Never give me this'; App.save(); return; }
      l.push(id); b.textContent = 'Allow in my plans'; var alt = Data.alternatives(id, Coach.normalizeProfile(p).gear, p.jointSafeguards).filter(function (a) { return l.indexOf(a.id) === -1; })[0], used = App.state.program.days.some(function (d) { return d.exercises.some(function (e) { return e.exerciseId === id; }); });
      if (used && alt) App.swapInPlan(id, alt.id); App.save(); App.toast(used && alt ? alt.name + ' takes its place in your plan' : 'You will not see it in new plans');
    }
  });
})(window);
