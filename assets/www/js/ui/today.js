(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, Stage = root.IronPulseStage, Food = root.IronPulseNutrition, esc = App.esc, MAP = Data.EXERCISE_MAP;
  App.today = {}; // choices made in "Adjust today": minutes, energy, sore, gear, day. They last until midnight

  function opts() { if (App.today.key !== App.day()) App.today = { key: App.day() }; return App.today; }
  // What the app suggests right now
  App.suggested = function () {
    var s = App.state, o = opts(), row = Coach.schedule(s, App.now(), 1, App.now())[0];
    if (!s.program) return { rest: true };
    var idx = o.day != null ? o.day : row.dayIndex != null ? row.dayIndex : null;
    if (idx == null) return { rest: true, done: row.done, next: Coach.schedule(s, App.now() + 864e5, 13, App.now()).filter(function (r) { return r.dayIndex != null; })[0] };
    var day = s.program.days[idx % s.program.days.length];
    return { index: idx, plan: Coach.adapt(day, s.profile, Coach.blockWeek(s), o), changed: !!(o.minutes || o.energy || (o.sore && o.sore.length) || o.gear) };
  };

  App.week = function (rows) {
    return '<div class="week">' + rows.map(function (r) { var st = r.done.length ? 'done' : r.dayIndex != null ? 'plan' : ''; return '<button type="button" class="' + st + (r.today ? ' today' : '') + '" data-do="dayMenu" data-arg="' + r.key + '" aria-label="' + App.date(r.key, { weekday: 'long', month: 'long', day: 'numeric' }) + (st === 'done' ? ', trained' : st ? ', training planned' : ', rest') + '">' + 'SMTWTFS'[r.date.getDay()] + '<b>' + r.date.getDate() + '</b></button>'; }).join('') + '</div>';
  };
  App.liftRow = function (it, val, act) {
    var ex = MAP[it.exerciseId];
    return '<li><button type="button" class="row" data-do="' + (act || 'move') + '" data-arg="' + ex.id + '">' + App.thumb(ex) + '<div class="grow"><h3>' + esc(ex.name) + '</h3><p>' + App.reps(it) + '</p></div>' + (val ? '<div class="val">' + val + '</div>' : '') + '</button></li>';
  };

  App.views.today = {
    html: function () {
      var s = App.state, t = App.suggested(), now = App.now(), W = Coach.WEEKS[Coach.blockWeek(s)], aw = s.activeWorkout, eaten = Food.total(s.food[App.day()]), aim = Food.targets(s, now), tip = Coach.advice(s, now)[0];
      var title, sub, go;
      if (aw) { title = esc(aw.title); sub = 'Started ' + Math.max(1, Math.round((now - aw.startedAt) / 6e4)) + ' minutes ago'; go = '<button type="button" class="btn" data-do="resume">Continue session</button>'; }
      else if (t.rest) {
        title = t.done && t.done.length ? 'Done for today' : 'Rest day';
        sub = t.done && t.done.length ? App.plural(t.done.reduce(function (n, x) { return n + x.completedSets; }, 0), 'set') + ' in the log. Eat, sleep, grow.' : t.next ? s.program.days[t.next.dayIndex].title + ' is next, on ' + App.date(t.next.key, { weekday: 'long' }) + '.' : 'Build a plan to get started.';
        go = '<button type="button" class="btn alt" data-do="chooseDay">Train anyway</button>';
      } else { title = esc(t.plan.title); sub = App.plural(t.plan.exercises.length, 'lift') + ', about ' + Coach.minutes(t.plan.exercises) + ' minutes'; go = '<div class="btns"><button type="button" class="btn" style="flex:2" data-do="start">Start</button><button type="button" class="btn alt" data-do="adjust">' + (t.changed ? 'Adjusted' : 'Adjust') + '</button></div>'; }
      return '<div class="stage" style="height:min(68vh, 600px)"><canvas id="hero" aria-hidden="true"></canvas><div class="tools" style="right:4px;top:8px"><button type="button" data-do="settings" aria-label="Settings" style="background:none;padding:0 12px">' + App.icon('gear') + '</button></div><div class="over" style="padding-bottom:4px"><h1>' + title + '</h1><p class="lede" style="margin:8px 0 18px">' + sub + '</p>' + go + '</div></div>' +
        '<div class="pad" style="padding-top:20px">' + App.week(Coach.schedule(s, Coach.weekStart(now), 7, now)) + '</div>' +
        (t.plan && !aw ? '<section class="block" style="padding-top:28px"><div class="split"><h2>' + W.name + '</h2><span class="dim small">Week ' + (Coach.blockWeek(s) + 1) + ' of 5</span></div><p class="dim" style="margin-bottom:16px">' + W.note + '</p>' + (t.plan.changes.length ? '<p class="small" style="margin-bottom:16px">Today: ' + esc(App.list(t.plan.changes)) + '.</p>' : '') +
          '<ul class="rows">' + t.plan.exercises.map(function (it) { var r = Coach.target(s, it), ex = MAP[it.exerciseId]; return App.liftRow(it, (App.load(ex, r.weight) || r.reps + ' sec') + '<small>' + r.tag + '</small>'); }).join('') + '</ul></section>' : '') +
        (t.rest ? '<section class="block"><h2>Recovery</h2><p class="dim">Red muscles are still tired from your last sessions. ' + fresh() + '</p></section>' : '') +
        (tip ? '<section class="block"><h2>' + esc(tip.title) + '</h2><p class="dim">' + esc(tip.text) + '</p>' + (tip.id === 'swap' ? '<button type="button" class="link" data-do="adviceSwap" data-arg="' + tip.from + '|' + tip.to + '">Swap it in my plan</button>' : tip.id === 'ease' ? '<button type="button" class="link" data-do="easeNow">Make this week easy</button>' : '') + '</section>' : '') +
        '<section class="block"><button type="button" style="width:100%" data-do="tab" data-arg="food"><div class="split" style="margin-bottom:10px"><h2>Food</h2><span class="num">' + App.fmt(eaten.kcal) + ' <span class="dim">of ' + App.fmt(aim.kcal) + ' kcal</span></span></div><div class="meter"><i style="width:' + Math.min(100, eaten.kcal / aim.kcal * 100) + '%"></i></div><p class="dim small" style="margin-top:10px">' + (eaten.kcal ? Math.round(eaten.p) + ' of ' + aim.p + ' g protein' : 'Nothing logged yet today') + '</p></button></section>';
    },
    mount: function () {
      var t = App.suggested(), list = App.state.activeWorkout ? App.state.activeWorkout.exercises : t.plan ? t.plan.exercises : [], i = 0, last = 0, n = 0, rec = App.recoveryHeat();
      App.stage(document.getElementById('hero'), { get: function () { var ex = list[i] && MAP[list[i].exerciseId]; return ex ? { sex: App.state.profile.sex, move: ex.move, heat: {}, cloth: 'red' } : { sex: App.state.profile.sex, move: 'idle', heat: rec, cloth: 'red' }; }, sway: 14, zoom: 1.16, drop: -0.24,
        onFrame: function (f) { if (f.u < last && ++n % 3 === 0 && list.length) i = (i + 1) % Math.min(3, list.length); last = f.u; } });
    }
  };
  function fresh() {
    var f = Coach.fatigue(App.state.sessions, App.now()), ready = Object.keys(Coach.GROUPS).filter(function (g) { return Coach.GROUPS[g].muscles.every(function (m) { return (f[m] || 0) < 0.25; }); }).map(function (g) { return Coach.GROUPS[g].name.toLowerCase(); });
    return ready.length === Object.keys(Coach.GROUPS).length ? 'Everything is ready to train.' : ready.length ? 'Ready again: ' + App.list(ready) + '.' : 'Give it a day.';
  }

  /* adjust today */
  function adjust() {
    var o = opts(), t = App.suggested(), s = App.state, p = Coach.normalizeProfile(s.profile);
    function chips(key, rows) { return '<div class="chips">' + rows.map(function (r) { var on = Array.isArray(o[key]) && key !== 'gear' ? o[key].indexOf(r[0]) !== -1 : (o[key] || null) === r[0]; return '<button type="button" class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-do="adj" data-arg="' + key + '|' + (r[0] == null ? '' : r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div>'; }
    var gearKey = o.gear ? o.gearKey : null; o.sore = o.sore || [];
    App.sheet('Adjust today', '<div class="stack" style="--g:0"><h3>Time</h3>' + chips('minutes', [[null, 'As planned'], [20, '20 min'], [30, '30 min'], [45, '45 min']]) + '<h3 style="margin-top:22px">Energy</h3>' + chips('energy', [['low', 'Low'], [null, 'Normal'], ['high', 'High']]) + '<h3 style="margin-top:22px">Sore joints</h3>' + chips('sore', App.JOINTS) +
      '<h3 style="margin-top:22px">Where</h3><div class="chips">' + [['', 'My usual place']].concat(Object.keys(Data.GEAR_PRESETS).map(function (k) { return [k, Data.GEAR_PRESETS[k].name]; })).map(function (r) { return '<button type="button" class="chip' + ((gearKey || '') === r[0] ? ' on' : '') + '" data-do="adjGear" data-arg="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div></div>' +
      '<button type="button" class="link" data-do="chooseDay" style="margin-top:12px">Do a different session</button>' +
      '<p class="lede" style="margin:12px 0 16px">' + (t.plan ? App.plural(t.plan.exercises.length, 'lift') + ', about ' + Coach.minutes(t.plan.exercises) + ' minutes.' + (t.plan.changes.length ? ' ' + esc(App.list(t.plan.changes)) + '.' : '') : '') + '</p><button type="button" class="btn" data-do="closeSheet">Done</button>', { close: App.refresh });
  }
  Object.assign(App.actions, {
    adjust: adjust,
    adj: function (a) { a = a.split('|'); var o = opts(); if (a[0] === 'sore') { var i = o.sore.indexOf(a[1]); if (i !== -1) o.sore.splice(i, 1); else o.sore.push(a[1]); } else o[a[0]] = a[1] === '' ? null : a[0] === 'minutes' ? Number(a[1]) : a[1]; keepScroll(adjust); },
    adjGear: function (k) { var o = opts(); o.gearKey = k || null; o.gear = k ? Data.GEAR_PRESETS[k].items : null; keepScroll(adjust); },
    chooseDay: function () {
      App.sheet('Which session?', '<ul class="rows">' + App.state.program.days.map(function (d, i) { return '<li><button type="button" class="row" data-do="pickDay" data-arg="' + i + '"><div class="grow"><h3>' + esc(d.title) + '</h3><p>' + esc(d.focus || App.plural(d.exercises.length, 'lift')) + '</p></div><div class="val">' + Coach.minutes(d.exercises) + ' min</div></button></li>'; }).join('') + '</ul>');
    },
    pickDay: function (i) { opts().day = Number(i); App.closeSheet(); App.go('today'); },
    easeNow: function () {
      var s = App.state, n = s.program.days.length, week = Coach.sessionsInBlock(s) % (5 * n);
      s.program.ahead = (s.program.ahead || 0) + 4 * n - week; App.toast('This week is now your easy week.');
      App.save(); App.refresh();
    },
    adviceSwap: function (a) { a = a.split('|'); App.swapInPlan(a[0], a[1]); App.refresh(); App.toast(MAP[a[1]].name + ' is in your plan'); }
  });
  function keepScroll(f) { var b = document.getElementById('sheet-body'), t = b.scrollTop; f(); b.scrollTop = t; }
  App.keepSheet = keepScroll;
  App.swapInPlan = function (from, to) {
    var p = Coach.normalizeProfile(App.state.profile);
    App.state.program.days.forEach(function (d) { if (d.exercises.some(function (e) { return e.exerciseId === to; })) return; d.exercises.forEach(function (e, i) { if (e.exerciseId === from) d.exercises[i] = Object.assign(Coach.prescribe(MAP[to], p, i === 0), { sets: e.sets }); }); });
    App.save();
  };
})(window);
