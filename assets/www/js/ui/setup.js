(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, DB = root.IronPulseDB, esc = App.esc;
  var HERO = ['barbell_squat', 'conventional_deadlift', 'barbell_ohp', 'pullup'];

  App.welcome = function () {
    var i = 0, reps = 0, last = 0;
    App.open({
      label: 'Welcome', onBack: function () { return false; },
      html: function () {
        return '<div class="hello"><div class="word wide"><img class="mark" src="img/logo.svg" alt="">IronPulse</div><div class="stage"><canvas aria-hidden="true"></canvas></div><div class="say"><h1>Train like it matters.</h1><p class="lede" style="margin-bottom:20px">A plan that adapts, a coach that shows you every rep, and proof that it is working.</p><div class="stack"><button type="button" class="btn" data-do="setup">Build my plan</button><button type="button" class="btn alt" data-do="sample">Look around first</button></div></div></div>';
      },
      mount: function (el) {
        App.stage(el.querySelector('canvas'), { get: function () { return { sex: 'male', move: Data.EXERCISE_MAP[HERO[i]].move, heat: {}, cloth: 'red' }; }, sway: 16, zoom: 1.02,
          onFrame: function (f) { if (f.u < last && ++reps % 3 === 0) i = (i + 1) % HERO.length; last = f.u; } }, this.id);
      }
    });
    App.top().onBack = null; App.top().root = true;
  };
  // Closing the app from the welcome screen is Android's job
  var back = App.hardwareBack;
  App.hardwareBack = root.IronPulseApp.handleHardwareBack = function () { if (!App.sheetOpen() && App.top() && App.top().root) return false; return back(); };

  var STEPS = [
    { key: 'goal', title: 'What do you want most?', html: function (d) { return picks(Object.keys(Coach.GOALS).map(function (k) { return [k, Coach.GOALS[k].name, Coach.GOALS[k].line]; }), d.goal); }, ok: function (d) { return d.goal; } },
    { key: 'experience', title: 'How long have you been lifting?', html: function (d) { return picks([['beginner', 'New to it', 'Under six months, or coming back after a long break.'], ['intermediate', 'A while', 'Six months to three years of regular training.'], ['advanced', 'Years', 'You know the big lifts and how hard you can push.']], d.experience); }, ok: function (d) { return d.experience; } },
    { key: 'gear', title: 'What can you train with?', html: function (d) {
      return '<div class="hs" style="margin-bottom:16px">' + Object.keys(Data.GEAR_PRESETS).map(function (k) { return '<button type="button" class="chip" data-do="obPreset" data-arg="' + k + '">' + Data.GEAR_PRESETS[k].name + '</button>'; }).join('') + '</div>' + picks(Object.keys(Data.GEAR).map(function (k) { return [k, Data.GEAR[k]]; }), d.gear, true) + '<p class="dim small" style="margin-top:14px">Nothing ticked means bodyweight only. You can change this for a single day too.</p>'; }, ok: function () { return true; } },
    { key: 'weekdays', title: 'Which days can you train?', html: function (d) {
      return '<div class="days7">' + [1, 2, 3, 4, 5, 6, 0].map(function (n) { return '<button type="button" class="chip' + (d.weekdays.indexOf(n) !== -1 ? ' on' : '') + '" aria-pressed="' + (d.weekdays.indexOf(n) !== -1) + '" data-do="obDay" data-arg="' + n + '">' + 'SunMonTueWedThuFriSat'.substr(n * 3, 3) + '</button>'; }).join('') + '</div><p class="dim small" style="margin:12px 0 32px">' + (d.weekdays.length < 2 ? 'Pick at least two.' : d.weekdays.length > 6 ? 'Leave at least one day for rest.' : 'Miss one and the session waits for you. Nothing gets skipped.') + '</p><h2 style="margin-bottom:12px">How long is a session?</h2><div class="chips">' + [30, 45, 60, 75, 90].map(function (n) { return '<button type="button" class="chip' + (d.sessionMinutes === n ? ' on' : '') + '" data-do="obMin" data-arg="' + n + '">' + n + ' min</button>'; }).join('') + '</div>'; }, ok: function (d) { return d.weekdays.length >= 2 && d.weekdays.length <= 6; } },
    { key: 'focus', title: 'Anything to bring up faster?', html: function (d) {
      return '<p class="lede" style="margin-bottom:16px">Pick up to two, or none.</p><div class="chips">' + Object.keys(Coach.GROUPS).map(function (k) { return '<button type="button" class="chip' + (d.focus.indexOf(k) !== -1 ? ' on' : '') + '" data-do="obFocus" data-arg="' + k + '">' + Coach.GROUPS[k].name + '</button>'; }).join('') + '</div><h2 style="margin:36px 0 12px">Any joints to go easy on?</h2><div class="chips">' + App.JOINTS.map(function (j) { return '<button type="button" class="chip' + (d.jointSafeguards.indexOf(j[0]) !== -1 ? ' on' : '') + '" data-do="obJoint" data-arg="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div><p class="dim small" style="margin-top:14px">IronPulse picks friendlier lifts for these. For pain that does not go away, see a doctor or physiotherapist.</p>'; }, ok: function () { return true; } },
    { key: 'body', title: 'A few numbers about you', html: function (d) {
      var lb = d.unit === 'lb';
      return '<p class="lede" style="margin-bottom:20px">They set your starting weights and calories. They stay on this phone.</p><div class="stack"><label class="field"><span>First name (optional)</span><input class="input" id="ob-name" maxlength="24" autocomplete="off" value="' + esc(d.name) + '"></label><div class="seg" role="group" aria-label="Body type for the figure and formulas"><button type="button" class="' + (d.sex !== 'female' ? 'on' : '') + '" data-do="obSex" data-arg="male">Male</button><button type="button" class="' + (d.sex === 'female' ? 'on' : '') + '" data-do="obSex" data-arg="female">Female</button></div><div class="seg" role="group" aria-label="Units"><button type="button" class="' + (lb ? '' : 'on') + '" data-do="obUnit" data-arg="kg">Kilograms</button><button type="button" class="' + (lb ? 'on' : '') + '" data-do="obUnit" data-arg="lb">Pounds</button></div><div class="grid3"><label class="field"><span>Age</span><input class="input num" id="ob-age" type="number" inputmode="numeric" value="' + d.age + '"></label><label class="field"><span>Height, cm</span><input class="input num" id="ob-height" type="number" inputmode="decimal" value="' + d.heightCm + '"></label><label class="field"><span>Weight, ' + (lb ? 'lb' : 'kg') + '</span><input class="input num" id="ob-weight" type="number" inputmode="decimal" value="' + (lb ? Math.round(d.weightKg * 2.20462) : d.weightKg) + '"></label></div></div>'; }, ok: function () { return true; }, read: function (d) {
        var g = function (i) { return document.getElementById(i).value; };
        d.name = g('ob-name').trim(); d.age = Math.round(App.num(g('ob-age'), 13, 90, d.age)); d.heightCm = App.num(g('ob-height'), 120, 230, d.heightCm); var w = App.num(g('ob-weight'), 30, 600, 0); if (w) d.weightKg = Math.min(250, Math.max(30, d.unit === 'lb' ? Math.round(w / 2.20462 * 10) / 10 : w)); } }
  ];
  App.JOINTS = [['shoulders', 'Shoulders'], ['elbows', 'Elbows'], ['lower_back', 'Lower back'], ['knees', 'Knees']];
  function picks(rows, val, many) { return rows.map(function (r) { var on = many ? val.indexOf(r[0]) !== -1 : val === r[0]; return '<button type="button" class="pick' + (many ? ' many' : '') + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-do="obPick" data-arg="' + r[0] + '"><div class="grow"><h3>' + r[1] + '</h3>' + (r[2] ? '<p>' + r[2] + '</p>' : '') + '</div><i></i></button>'; }).join(''); }

  var d, at, page;
  App.setup = function () {
    var first = !App.state.onboarded; at = 0;
    d = Coach.normalizeProfile(App.state.profile);
    d = JSON.parse(JSON.stringify(d)); if (first) { d.goal = ''; d.experience = ''; }
    page = App.open({ label: 'Build my plan',
      html: function () { var s = STEPS[at]; return App.bar(first ? 'Your plan' : 'Change my plan') + '<div class="steps"><i style="width:' + Math.round((at + 1) / STEPS.length * 100) + '%"></i></div><div class="scroll pad"><h1 style="font-size:34px;margin:28px 0 24px">' + s.title + '</h1>' + s.html(d) + '</div><div class="foot"><button type="button" class="btn' + (at === STEPS.length - 1 ? '' : ' white') + '" data-do="obNext"' + (s.ok(d) ? '' : ' disabled') + '>' + (at === STEPS.length - 1 ? 'Build my plan' : 'Next') + '</button></div>'; },
      onBack: function () { if (STEPS[at].read) STEPS[at].read(d); if (at === 0) return true; at--; redraw(true); return false; } });
  };
  function redraw(top) { page.draw(); if (top) page.el.querySelector('.scroll').scrollTop = 0; }
  function flip(list, v, max) { var i = list.indexOf(v); if (i !== -1) list.splice(i, 1); else { list.push(v); if (max && list.length > max) list.shift(); } }
  Object.assign(App.actions, {
    setup: function () { App.closeSheet(); App.setup(); },
    obPick: function (v) { var s = STEPS[at]; if (Array.isArray(d[s.key])) flip(d[s.key], v); else d[s.key] = v; redraw(); },
    obPreset: function (v) { d.gear = Data.GEAR_PRESETS[v].items.slice(); redraw(); },
    obDay: function (v) { flip(d.weekdays, Number(v)); redraw(); }, obMin: function (v) { d.sessionMinutes = Number(v); redraw(); },
    obFocus: function (v) { flip(d.focus, v, 2); redraw(); }, obJoint: function (v) { flip(d.jointSafeguards, v); redraw(); },
    obSex: function (v) { STEPS[at].read(d); d.sex = v; redraw(); }, obUnit: function (v) { STEPS[at].read(d); d.unit = v; redraw(); },
    obNext: function () {
      if (STEPS[at].read) STEPS[at].read(d);
      if (at < STEPS.length - 1) { at++; redraw(true); return; }
      var s = App.state, first = !s.onboarded, weighed = s.bodyLogs.length ? s.bodyLogs[s.bodyLogs.length - 1].weightKg : 0;
      d.daysPerWeek = d.weekdays.length; s.profile = Coach.normalizeProfile(d); s.program = Coach.buildProgram(s.profile, App.now()); s.selectedDayIndex = 0; s.calendar = {}; s.onboarded = true;
      if (Math.abs(weighed - d.weightKg) > 0.05) { s.bodyLogs = s.bodyLogs.filter(function (l) { return l.date !== App.day(); }); s.bodyLogs.push({ date: App.day(), weightKg: d.weightKg }); }
      App.save(); App.widget(); DB.Native.vibrateSetDone(); App.back(true); App.go('plan'); App.toast(first ? 'Your plan is ready. Change anything you like.' : 'New plan built. Your history is untouched.');
    }
  });
})(window);
