(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, Stage = root.IronPulseStage, Food = root.IronPulseNutrition, Up = root.IronPulseUpdater, B = root.IronPulseBridge, esc = App.esc, MAP = Data.EXERCISE_MAP;
  App.today = {}; // choices made in "Adjust today": minutes, energy, sore, gear, day. They last until midnight
  var TIPS = [
    ['Control the lowering', 'Take 2-3 full seconds on the lowering phase. That is where most muscle tension and joint control are built.'],
    ['Leave 1-2 reps in reserve', 'Training close to failure builds the same muscle as grinding to absolute failure with far less fatigue for your next session.'],
    ['Protein timing beats perfection', 'Aim for 25-40 g of protein across 3-4 meals—eggs, chicken, bangus, or tofu all count toward your daily target.'],
    ['Log your seat & pin setup', 'Tap Note during any lift to save your bench angle or cable pin so you set up faster next week.'],
    ['Rest long enough on compounds', 'Full 2-3 minute rests on squats, presses, and rows let you lift heavier and add more total volume.'],
    ['Scrub the 3D tutor', 'Open any exercise and drag the rep slider to inspect bottom depth, elbow angle, and breathing phase by phase.'],
    ['Sleep is your anabolic multiplier', 'Under 6 hours of sleep drops strength output and recovery. If you are wiped out, tap Adjust and set Energy to Low.']
  ];
  function ago(ms) {
    var m = Math.max(1, Math.round(ms / 6e4));
    if (m < 60) return App.plural(m, 'minute') + ' ago';
    var h = Math.round(m / 60);
    if (h < 24) return App.plural(h, 'hour') + ' ago';
    return App.plural(Math.round(h / 24), 'day') + ' ago';
  }
  var autoChecked = false;
  function maybeCheckUpdate() {
    if (autoChecked || !Up || App.state.isSample) return;
    autoChecked = true;
    try { Up.checkForUpdates(App.state.updateRepo); } catch (ignored) {}
  }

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

  function renderUpdateBanner() {
    var up = Up ? Up.getStatus() : null;
    if (!up || !up.latest) return '';
    if (up.downloading) {
      return '<div class="pad" style="padding-top:14px"><div class="up-banner"><div class="grow"><b>Downloading ' + esc(up.latest.tag) + ' · ' + up.downloadPct + '%</b><div class="meter" style="margin-top:8px"><i style="width:' + up.downloadPct + '%"></i></div></div></div></div>';
    }
    if (up.downloadedReady) {
      return '<div class="pad" style="padding-top:14px"><button type="button" class="up-banner" data-do="upInstall"><div class="grow"><b>' + esc(up.latest.tag) + ' ready to install</b><p class="dim small" style="margin:2px 0 0">Tap to launch Android installer</p></div><span class="hot" style="font-weight:700;font-size:14px">Install</span></button></div>';
    }
    if (up.state === 'update_available') {
      return '<div class="pad" style="padding-top:14px"><button type="button" class="up-banner" data-do="patchNotes"><div class="grow"><b>Update ' + esc(up.latest.tag) + ' available</b><p class="dim small" style="margin:2px 0 0">Tap for patch notes &amp; one-tap install</p></div><span class="hot" style="font-weight:700;font-size:14px">Update</span></button></div>';
    }
    return '';
  }
  if (Up && Up.subscribe) Up.subscribe(function () { var el = document.getElementById('today-up'); if (el) el.innerHTML = renderUpdateBanner(); });

  App.views.today = {
    html: function () {
      var s = App.state, t = App.suggested(), now = App.now(), W = Coach.WEEKS[Coach.blockWeek(s)], aw = s.activeWorkout, eaten = Food.total(s.food[App.day()]), aim = Food.targets(s, now), tip = Coach.advice(s, now)[0], rdy = Coach.readiness(s, now);
      var title, sub, go;
      if (aw) {
        var elapsed = now - aw.startedAt;
        title = esc(aw.title); sub = 'Started ' + ago(elapsed);
        go = elapsed > 4 * 36e5 ? '<div class="btns"><button type="button" class="btn" style="flex:2" data-do="resume">Continue</button><button type="button" class="btn alt" data-do="discardAw">Discard</button></div>' : '<button type="button" class="btn" data-do="resume">Continue session</button>';
      }
      else if (t.rest) {
        title = t.done && t.done.length ? 'Done for today' : 'Rest day';
        sub = t.done && t.done.length ? App.plural(t.done.reduce(function (n, x) { return n + x.completedSets; }, 0), 'set') + ' in the log. Eat, sleep, grow.' : t.next ? s.program.days[t.next.dayIndex].title + ' is next, on ' + App.date(t.next.key, { weekday: 'long' }) + '.' : 'Build a plan to get started.';
        go = '<button type="button" class="btn alt" data-do="chooseDay">Train anyway</button>';
      } else { title = esc(t.plan.title); sub = App.plural(t.plan.exercises.length, 'lift') + ', about ' + Coach.minutes(t.plan.exercises) + ' minutes'; go = '<div class="btns"><button type="button" class="btn" style="flex:2" data-do="start">Start</button><button type="button" class="btn alt" data-do="adjust">' + (t.changed ? 'Adjusted' : 'Adjust') + '</button></div>'; }
      var upBar = '<div id="today-up">' + renderUpdateBanner() + '</div>';
      var tipIdx = (Math.floor(now / 864e5) + (s.lastTipIdx || 0)) % TIPS.length, dailyTip = s.tipsEnabled !== false ? TIPS[tipIdx] : null;
      return '<div class="stage" style="height:min(64vh, 560px)"><canvas id="hero" aria-hidden="true"></canvas><div class="tools" style="right:4px;top:8px"><button type="button" data-do="settings" aria-label="Settings" style="background:none;padding:0 12px">' + App.icon('gear') + '</button></div><div class="over" style="padding-bottom:4px"><h1>' + title + '</h1><p class="lede" style="margin:8px 0 18px">' + sub + '</p>' + go + '</div></div>' +
        upBar +
        '<div class="pad" style="padding-top:20px">' + App.week(Coach.schedule(s, Coach.weekStart(now), 7, now)) + '</div>' +
        (t.plan && !aw ? '<section class="block" style="padding-top:28px"><div class="split"><h2>' + W.name + '</h2><span class="dim small">Week ' + (Coach.blockWeek(s) + 1) + ' of 5</span></div><p class="dim" style="margin-bottom:16px">' + W.note + '</p>' + (t.plan.changes.length ? '<p class="small" style="margin-bottom:16px">Today: ' + esc(App.list(t.plan.changes)) + '.</p>' : '') +
          '<ul class="rows">' + t.plan.exercises.map(function (it) { var r = Coach.target(s, it), ex = MAP[it.exerciseId]; return App.liftRow(it, (App.load(ex, r.weight) || r.reps + ' sec') + '<small>' + r.tag + '</small>'); }).join('') + '</ul></section>' : '') +
        '<section class="block" style="padding-top:20px"><div class="tip-card"><div class="split" style="align-items:center;margin-bottom:6px"><div><span class="dim small" style="text-transform:uppercase;letter-spacing:.05em">Estimated readiness</span><h3 style="margin:2px 0 0">' + rdy.score + ' / 100 · ' + rdy.label + '</h3></div><div style="display:flex;gap:10px"><button type="button" class="link" style="font-size:14px" data-do="readinessSheet">' + (rdy.hasCheckin ? 'Edit check-in' : 'Check in') + '</button><button type="button" class="link" style="font-size:14px;color:var(--hot)" data-do="smartCoach">Ask Coach</button></div></div><p class="dim small" style="margin:0">' + (rdy.painWarning ? '<b class="hot">' + esc(rdy.painWarning) + '</b>' : esc(rdy.disclaimer)) + '</p></div></section>' +
        (t.rest ? '<section class="block"><h2>Estimated muscle fatigue</h2><p class="dim">Red areas reflect recent working volume and elapsed time, not a lab measurement. ' + fresh() + '</p></section>' : '') +
        (tip ? '<section class="block"><h2>' + esc(tip.title) + '</h2><p class="dim">' + esc(tip.text) + '</p>' + (tip.id === 'swap' ? '<button type="button" class="link" data-do="adviceSwap" data-arg="' + tip.from + '|' + tip.to + '">Swap it in my plan</button>' : tip.id === 'ease' ? '<button type="button" class="link" data-do="easeNow">Make this week easy</button>' : '') + '</section>' : '') +
        (dailyTip ? '<section class="block"><div class="tip-card"><div class="split" style="align-items:center;margin-bottom:6px"><span class="hot small" style="font-weight:700;letter-spacing:.04em;text-transform:uppercase">Coach tip</span><div style="display:flex;gap:14px"><button type="button" class="link" style="font-size:14px" data-do="notifyTip">Notify me</button><button type="button" class="link" style="font-size:14px" data-do="nextTip">Next</button></div></div><h3 style="margin-bottom:4px">' + esc(dailyTip[0]) + '</h3><p class="dim small" style="margin:0">' + esc(dailyTip[1]) + '</p></div></section>' : '') +
        '<section class="block"><button type="button" style="width:100%" data-do="tab" data-arg="food"><div class="split" style="margin-bottom:10px"><h2>Food</h2><span class="num">' + App.fmt(eaten.kcal) + ' <span class="dim">of ' + App.fmt(aim.kcal) + ' kcal</span></span></div><div class="meter"><i style="width:' + Math.min(100, eaten.kcal / aim.kcal * 100) + '%"></i></div><p class="dim small" style="margin-top:10px">' + (eaten.kcal ? Math.round(eaten.p) + ' of ' + aim.p + ' g protein' : 'Nothing logged yet today') + '</p></button></section>';
    },
    mount: function () {
      var t = App.suggested(), list = App.state.activeWorkout ? App.state.activeWorkout.exercises : t.plan ? t.plan.exercises : [], i = 0, last = 0, n = 0, rec = App.recoveryHeat();
      maybeCheckUpdate();
      App.stage(document.getElementById('hero'), { get: function () { var ex = list[i] && MAP[list[i].exerciseId]; return ex ? { sex: App.state.profile.sex, move: ex.move, heat: {}, cloth: 'red' } : { sex: App.state.profile.sex, move: 'idle', heat: rec, cloth: 'red' }; }, sway: 14, zoom: 1.14, drop: -0.14,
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
    adviceSwap: function (a) { a = a.split('|'); App.swapInPlan(a[0], a[1]); App.refresh(); App.toast(MAP[a[1]].name + ' is in your plan'); },
    discardAw: function () { App.confirm('Discard old session?', 'This clears the unfinished workout without saving it.', 'Discard', function () { App.state.activeWorkout = null; App.save(); App.refresh(); App.toast('Session discarded'); }); },
    nextTip: function () { App.state.lastTipIdx = ((App.state.lastTipIdx || 0) + 1) % TIPS.length; App.save(); App.refresh(); },

    readinessSheet: function () {
      var k = App.day(), cur = (App.state.readinessLogs && App.state.readinessLogs[k]) || { sleepHrs: 7, soreness: 2, fatigue: 2, stress: 2, pain: false };
      function sc(id, label, val) {
        return '<div style="margin-bottom:14px"><div class="split"><span class="small">' + label + '</span><b class="num small" id="v-' + id + '">' + val + ' / 5</b></div><input type="range" min="1" max="5" step="1" id="' + id + '" value="' + val + '" style="width:100%" oninput="document.getElementById(\'v-' + id + '\').textContent=this.value+\' / 5\'"></div>';
      }
      App.sheet('Daily readiness check-in',
        '<p class="dim small" style="margin-bottom:14px">Optional self-report to refine your estimated readiness. Never used to diagnose injuries.</p>' +
        '<label class="field" style="margin-bottom:14px"><span>Sleep last night (hours)</span><input class="input num" type="number" step="0.5" min="0" max="16" id="rdy-sleep" value="' + (cur.sleepHrs != null ? cur.sleepHrs : 7) + '"></label>' +
        sc('rdy-sore', 'Muscle soreness (1 = none, 5 = severe)', cur.soreness || 2) +
        sc('rdy-fat', 'General fatigue (1 = fresh, 5 = drained)', cur.fatigue || 2) +
        sc('rdy-str', 'Daily stress (1 = low, 5 = high)', cur.stress || 2) +
        '<button type="button" class="pick many' + (cur.pain ? ' on' : '') + '" id="rdy-pain" aria-pressed="' + (!!cur.pain) + '" data-do="rdyPain" style="margin:8px 0 18px"><div class="grow"><h3>Sharp joint or muscle pain today</h3><p>Shows conservative modification warning</p></div><i></i></button>' +
        '<button type="button" class="btn" data-do="rdySave">Save check-in</button>');
    },
    rdyPain: function (_, b) { b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on')); },
    rdySave: function () {
      var k = App.day(); App.state.readinessLogs = App.state.readinessLogs || {};
      App.state.readinessLogs[k] = {
        sleepHrs: App.num(document.getElementById('rdy-sleep').value, 0, 16, 7),
        soreness: Number(document.getElementById('rdy-sore').value) || 2,
        fatigue: Number(document.getElementById('rdy-fat').value) || 2,
        stress: Number(document.getElementById('rdy-str').value) || 2,
        pain: document.getElementById('rdy-pain').classList.contains('on')
      };
      App.save(); App.closeSheet(); App.refresh(); App.toast('Readiness check-in saved');
    },
    smartCoach: function (topic) {
      var topics = [['today', 'Today'], ['volume', 'Volume'], ['progression', 'Progress'], ['nutrition', 'Nutrition'], ['program', 'Program']];
      var active = topic || 'today';
      var ans = Coach.askCoach(App.state, active, App.now(), Food);
      App.sheet('Smart Coach',
        '<div class="chips" style="margin-bottom:16px">' + topics.map(function (t) { return '<button type="button" class="chip' + (t[0] === active ? ' on' : '') + '" data-do="coachAsk" data-arg="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="tip-card">' +
        '<h3 style="margin-bottom:6px">' + esc(ans.title) + '</h3>' +
        '<p style="font-size:16px;margin:0 0 10px"><b>' + esc(ans.recommendation) + '</b></p>' +
        '<p class="dim small" style="margin:0 0 6px"><b>App data:</b> ' + esc(ans.data) + '</p>' +
        '<p class="dim small" style="margin:0 0 6px"><b>Why:</b> ' + esc(ans.reasoning) + '</p>' +
        '<p class="dim small" style="margin:0"><b>Basis:</b> ' + esc(ans.confidence) + '</p>' +
        '</div>' +
        (ans.action ? '<button type="button" class="btn" style="margin-top:16px" data-do="coachAct" data-arg="' + esc(ans.action.do + (ans.action.arg ? '|' + ans.action.arg : '')) + '">' + esc(ans.action.label) + '</button>' : ''));
    },
    coachAsk: function (t) { App.actions.smartCoach(t); },
    coachAct: function (a) { a = a.split('|'); App.closeSheet(); if (App.actions[a[0]]) App.actions[a[0]](a[1]); },
    notifyTip: function () {
      var tip = TIPS[(Math.floor(App.now() / 864e5) + (App.state.lastTipIdx || 0)) % TIPS.length];
      if (B && B.showNotification) { B.showNotification('IronPulse · ' + tip[0], tip[1]); App.toast('Tip sent to your notifications'); }
      else App.toast(tip[0] + ': ' + tip[1]);
    }
  });
  function keepScroll(f) { var b = document.getElementById('sheet-body'), t = b.scrollTop; f(); b.scrollTop = t; }
  App.keepSheet = keepScroll;
  App.swapInPlan = function (from, to) {
    var p = Coach.normalizeProfile(App.state.profile);
    App.state.program.days.forEach(function (d) { if (d.exercises.some(function (e) { return e.exerciseId === to; })) return; d.exercises.forEach(function (e, i) { if (e.exerciseId === from) d.exercises[i] = Object.assign(Coach.prescribe(MAP[to], p, i === 0), { sets: e.sets }); }); });
    App.save();
  };
})(window);
