(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, Stage = root.IronPulseStage, N = root.IronPulseDB.Native, esc = App.esc, MAP = Data.EXERCISE_MAP;
  var page = null, at = 0, rest = null, ask = null, hold = null, ticker = 0, stage = null, stageMove = '';

  function makeItem(it) {
    var r = Coach.target(App.state, it), sets = [];
    for (var i = 0; i < it.sets; i++) sets.push({ warmup: false, weight: r.weight, reps: r.reps, rir: null, done: false, isPR: false });
    return { exerciseId: it.exerciseId, repRange: it.repRange, rest: it.rest, rir: it.rir == null ? 2 : it.rir, light: !!it.lighter, tag: r.tag, why: r.why, sets: sets };
  }
  App.startSession = function (plan, index) {
    App.state.activeWorkout = { title: plan.title, focus: plan.focus, startedAt: App.now(), dayIndex: index, exercises: plan.exercises.map(makeItem), newPRs: [] };
    at = 0; rest = ask = null; N.cancelRestAlarm(); App.save(); N.vibrateSetDone(); App.openSession();
  };
  App.openSession = function () {
    if (!App.state.activeWorkout) return;
    if (at >= aw().exercises.length) at = 0;
    if (aw().restEndAt && aw().restEndAt > App.now()) rest = { end: aw().restEndAt, total: aw().restTotal || 90 }; else { rest = null; aw().restEndAt = 0; }
    N.setKeepScreenOn(true); stageMove = '';
    page = App.open({ label: 'Workout', html: html, mount: mount, close: function () { N.setKeepScreenOn(false); clearInterval(ticker); page = null; stage = null; App.refresh(); } });
    ticker = setInterval(tick, 250);
  };
  function aw() { return App.state.activeWorkout; }
  function work(it) { return it.sets.filter(function (s) { return !s.warmup; }); }
  function doneOf(it) { return work(it).filter(function (s) { return s.done; }).length; }

  function html() {
    var a = aw(); if (!a) return '';
    return '<div class="bar"><button type="button" class="icon" data-do="back" aria-label="Leave, keep session">' + App.icon('back') + '</button><h2>' + esc(a.title) + ' <span class="dim num" id="s-clock" style="font-weight:500"></span></h2><button type="button" class="link" style="padding:12px 14px" data-do="finish">Finish</button></div>' +
      '<div class="scroll"><div class="stage" style="height:min(38vh, 340px)"><canvas id="s-stage" aria-hidden="true"></canvas><div class="tools"><button type="button" data-do="move" data-arg="' + a.exercises[at].exerciseId + '">How to</button><button type="button" data-do="sessPlay">Pause</button><button type="button" data-do="sessSlow">1×</button></div></div><div id="s-main" class="pad"></div></div><div class="foot" id="s-foot"></div>';
  }
  function mount(el) {
    stage = App.stage(el.querySelector('#s-stage'), { interactive: true, zoom: 1.02, get: function () { var ex = MAP[aw() ? aw().exercises[at].exerciseId : 'barbell_squat']; return { sex: App.state.profile.sex, move: ex.move, heat: Stage.exerciseHeat(ex), cloth: 'black' }; } }, page ? page.id : App.top().id);
    paint();
  }
  function paint() {
    var a = aw(), el = document.getElementById('s-main'); if (!a || !el) return;
    var it = a.exercises[at], ex = MAP[it.exerciseId], time = ex.load === 'time', n = 0, now = it.sets.findIndex(function (s) { return !s.done; });
    el.innerHTML = '<div class="dots" role="tablist">' + a.exercises.map(function (x, i) { return '<button type="button" role="tab" aria-selected="' + (i === at) + '" aria-label="' + esc(MAP[x.exerciseId].name) + ', ' + doneOf(x) + ' of ' + work(x).length + ' sets done" class="' + (i === at ? 'on' : '') + '" data-do="goLift" data-arg="' + i + '"><i><u style="width:' + (work(x).length ? doneOf(x) / work(x).length * 100 : 0) + '%"></u></i></button>'; }).join('') + '</div>' +
      '<div class="split" style="align-items:flex-start;margin-top:6px"><div><h1 style="font-size:28px">' + esc(ex.name) + '</h1><p class="dim" style="margin-top:8px">' + it.repRange[0] + ' to ' + it.repRange[1] + (time ? ' seconds' : ' reps') + '. Stop with ' + it.rir + ' left.</p></div><button type="button" class="icon" style="margin-top:-8px" data-do="liftMenu" aria-label="Lift options">' + App.icon('more') + '</button></div>' +
      '<p class="small" style="margin:10px 0 18px"><b>' + esc(it.tag || '') + '.</b> <span class="dim">' + esc(it.why || '') + '</span></p>' +
      '<div class="sets-h"><span>Set</span><span>' + (time ? 'Seconds' : ex.load === 'body' ? 'Added ' + App.unit() : App.unit()) + '</span><span>' + (time ? '' : 'Reps') + '</span><span>Done</span></div><div class="sets">' + it.sets.map(function (s, i) {
        var label = s.warmup ? 'W' : s.kind === 'drop' ? 'D' : s.kind === 'fail' ? 'F' : ++n, w = App.unit() === 'lb' ? (Coach.step(ex) >= 2.5 ? 5 : 2.5) : Coach.step(ex);
        return '<div class="set' + (s.done ? ' done' : i === now ? ' now' : '') + '" data-i="' + i + '"><button type="button" class="set-kind' + (s.isPR ? ' hot' : '') + '" data-do="setKind" data-arg="' + i + '" aria-label="Change set type">' + label + '</button>' + (time ? '' : App.stepper('w' + i, App.w(s.weight), w, 0, 999, 'weight')) + App.stepper('r' + i, s.reps, time ? 5 : 1, 1, time ? 600 : 100, time ? 'seconds' : 'reps') +
          (time ? '<button type="button" class="btn alt fit" style="min-height:52px;padding:0 8px" data-do="hold" data-arg="' + i + '"' + (s.done ? ' disabled' : '') + '>' + (hold && hold.i === i ? 'Stop' : 'Timer') + '</button>' : '') +
          '<button type="button" class="tick" aria-pressed="' + s.done + '" aria-label="Set ' + label + ' done" data-do="tick" data-arg="' + i + '">' + App.icon('tick') + '</button></div>'; }).join('') + '</div>' +
      (ex.load === 'bar' ? platesLine(work(it)[0] ? work(it)[0].weight : 0) : '') +
      (App.state.exerciseNotes && App.state.exerciseNotes[ex.id] ? '<button type="button" class="note-pill" data-do="liftNote">Note: ' + esc(App.state.exerciseNotes[ex.id]) + '</button>' : '') +
      '<div style="display:flex;gap:20px;flex-wrap:wrap"><button type="button" class="link" data-do="addSet">Add set</button>' + (it.sets.some(function (s) { return s.warmup || s.done; }) || !Coach.warmups(work(it)[0] ? work(it)[0].weight : 0, ex).length ? '' : '<button type="button" class="link" data-do="addWarm">Add warm-up</button>') + '<button type="button" class="link" data-do="liftNote">' + (App.state.exerciseNotes && App.state.exerciseNotes[ex.id] ? 'Edit note' : 'Add note') + '</button>' + (it.sets.length > 1 && !it.sets[it.sets.length - 1].done ? '<button type="button" class="link" data-do="cutSet">Remove last</button>' : '') + '</div>';
    if (stageMove !== ex.move) { stageMove = ex.move; if (stage) stage.reframe(); var h = document.querySelector('.stage .tools [data-do=move]'); if (h) h.setAttribute('data-arg', ex.id); }
    foot(); tick();
  }
  function foot() {
    var f = document.getElementById('s-foot'), a = aw(); if (!f || !a) return;
    var it = a.exercises[at], left = a.exercises.some(function (x) { return x.sets.some(function (s) { return !s.done; }); }), over = it.sets.every(function (s) { return s.done; });
    var h = '';
    if (ask) h += '<p class="small" style="margin-bottom:8px">How many more reps did you have in you?</p><div class="seg" style="margin-bottom:12px">' + [0, 1, 2, 3, 4].map(function (n) { return '<button type="button" class="' + (ask.set.rir === n ? 'on' : '') + '" data-do="rir" data-arg="' + n + '">' + (n === 4 ? '4+' : n) + '</button>'; }).join('') + '</div>' + (ask.say ? '<p class="small" style="margin-bottom:12px">' + esc(ask.say) + '</p>' : '');
    if (hold) h += '<div class="rest"><span class="wide" id="s-hold"></span><span class="dim">Hold it</span></div>';
    else if (rest) h += '<div class="restline"><i id="s-line"></i></div><div class="rest"><span class="wide" id="s-rest"></span><button type="button" data-do="restBy" data-arg="-15">&minus;15</button><button type="button" data-do="restBy" data-arg="15">+15</button><button type="button" style="margin-left:auto" data-do="skipRest">Skip rest</button></div>';
    if (over) { var nx = next(); h += '<button type="button" class="btn' + (nx === -1 ? '' : ' white') + '" style="margin-top:' + (h ? 12 : 0) + 'px" data-do="' + (nx === -1 ? 'finish' : 'goLift') + '" data-arg="' + nx + '">' + (nx === -1 ? 'Finish session' : 'Next: ' + esc(MAP[a.exercises[nx].exerciseId].name)) + '</button>'; }
    f.innerHTML = h; f.hidden = !h; void left;
  }
  function platesLine(kg) {
    var lb = App.unit() === 'lb', bar = lb ? 45 : 20, total = App.w(kg), per = (total - bar) / 2;
    if (per <= 0) return '<p class="plate-bar dim small">Bar only (' + bar + ' ' + App.unit() + ')</p>';
    var avail = lb ? [45, 35, 25, 10, 5, 2.5] : [20, 15, 10, 5, 2.5, 1.25], out = [], rem = per;
    avail.forEach(function (p) { while (rem >= p - 0.01) { out.push(p); rem -= p; } });
    return out.length ? '<p class="plate-bar dim small">Per side (' + bar + ' ' + App.unit() + ' bar): <b style="color:var(--ink)">' + out.join(' + ') + ' ' + App.unit() + '</b></p>' : '';
  }
  function next() { var a = aw().exercises; for (var k = 1; k <= a.length; k++) { var i = (at + k) % a.length; if (a[i].sets.some(function (s) { return !s.done; })) return i; } return -1; }

  // Measured against the clock: Android slows page timers when the screen is off
  function tick() {
    var a = aw(), c = document.getElementById('s-clock'); if (!a) return;
    if (c) c.textContent = App.clock((App.now() - a.startedAt) / 1000);
    if (rest) {
      var l = Math.ceil((rest.end - App.now()) / 1000), r = document.getElementById('s-rest');
      if (l <= 0) { rest = null; a.restEndAt = 0; N.cancelRestAlarm(); N.vibrateRestEnd(); if (App.state.sounds) N.playTone('rest'); App.save(); foot(); }
      else if (r) { r.textContent = App.clock(l); document.getElementById('s-line').style.width = Math.min(100, l / rest.total * 100) + '%'; }
    }
    if (hold) {
      var hl = Math.ceil((hold.end - App.now()) / 1000), he = document.getElementById('s-hold');
      if (hl <= 0) { var i = hold.i; hold = null; if (App.state.sounds) N.playTone('pr'); complete(i); } else if (he) he.textContent = App.clock(hl);
    }
  }

  function scoreOf(ex, s) { return s.weight > 0 ? Coach.e1rm(s.weight, s.reps) : s.reps; }
  function better(ex, s, pr) { if (!pr) return true; if (s.weight > 0 !== pr.weight > 0) return s.weight > 0; return scoreOf(ex, s) > (pr.weight > 0 ? pr.e1rm : pr.reps); }
  // Records are rebuilt from what was really done, so un-ticking a set takes its record back
  App.rebuildRecord = function (id) {
    var ex = MAP[id], b = null, take = function (list, date) { (list || []).forEach(function (it) { if (it.exerciseId === id) it.sets.forEach(function (s) { if (s.done && !s.warmup && better(ex, s, b)) b = { weight: s.weight, reps: s.reps, e1rm: Coach.e1rm(s.weight, s.reps), date: date }; }); }); };
    App.state.sessions.forEach(function (s) { take(s.exercises, s.completedAt); }); if (aw()) take(aw().exercises, App.now());
    if (b) App.state.prs[id] = b; else delete App.state.prs[id];
  };
  function complete(i) {
    var a = aw(), it = a.exercises[at], ex = MAP[it.exerciseId], s = it.sets[i];
    s.done = true;
    if (!s.warmup) {
      var had = App.state.prs[ex.id];
      if (better(ex, s, had)) {
        App.state.prs[ex.id] = { weight: s.weight, reps: s.reps, e1rm: Coach.e1rm(s.weight, s.reps), date: App.now() };
        if (had) { s.isPR = true; a.newPRs = a.newPRs.filter(function (x) { return x.id !== ex.id; }); a.newPRs.push({ id: ex.id, name: ex.name, weight: s.weight, reps: s.reps }); N.vibratePR(); if (App.state.sounds) N.playTone('pr'); App.toast('New record: ' + App.set(ex, s)); }
      }
      ask = ex.load === 'time' ? null : { set: s, item: it, i: i };
    } else ask = null;
    if (!s.isPR) N.vibrateSetDone();
    var restFor = s.warmup ? 45 : it.rest; rest = { end: App.now() + restFor * 1000, total: restFor };
    if (next() === -1 && it.sets.every(function (x) { return x.done; })) rest = null;
    a.restEndAt = rest ? rest.end : 0; a.restTotal = rest ? rest.total : 0;
    if (rest) N.scheduleRestAlarm(rest.end - App.now(), 'Rest complete', 'Next up: ' + ex.name); else N.cancelRestAlarm();
    App.save(); paint();
    var row = document.querySelector('#s-main .set.now') || document.querySelector('#s-main .set:last-child'); if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function read(i) {
    var it = aw().exercises[at], s = it.sets[i], w = document.getElementById('w' + i), r = document.getElementById('r' + i);
    if (w) { var shown = App.num(w.value, 0, 999, App.w(s.weight)); if (shown !== App.w(s.weight)) s.weight = App.kg(shown); }
    if (r) s.reps = Math.round(App.num(r.value, 1, 600, s.reps));
  }
  document.addEventListener('change', function (e) {
    var row = e.target.closest && e.target.closest('#s-main .set'); if (!row || !aw()) return;
    var i = Number(row.getAttribute('data-i')), it = aw().exercises[at], was = Object.assign({}, it.sets[i]); read(i);
    // A new weight carries on to the sets still to do
    if (!it.sets[i].warmup && !it.sets[i].done) it.sets.forEach(function (s, k) { if (k > i && !s.done && !s.warmup && s.weight === was.weight) { s.weight = it.sets[i].weight; var o = document.getElementById('w' + k); if (o) o.value = App.w(s.weight); } });
    if (it.sets[i].done) App.rebuildRecord(it.exerciseId);
    App.save();
  });

  Object.assign(App.actions, {
    start: function () { var t = App.suggested(); if (t.plan) App.startSession(t.plan, t.index); }, resume: function () { App.openSession(); },
    sessPlay: function (_, b) { if (!stage) return; var n = !stage.isPlaying(); stage.play(n); b.textContent = n ? 'Pause' : 'Play'; b.classList.toggle('on', !n); },
    sessSlow: function (_, b) { if (!stage) return; var sp = stage.getSpeed() > 0.6 ? 0.5 : 1; stage.speed(sp); b.textContent = sp + '×'; b.classList.toggle('on', sp < 1); },
    goLift: function (i) { i = Number(i); if (i < 0) return; at = i; ask = null; hold = null; paint(); page.el.querySelector('.scroll').scrollTop = 0; },
    tick: function (i) {
      i = Number(i); read(i); var a = aw(), it = a.exercises[at], s = it.sets[i];
      if (!s.done) { hold = null; return complete(i); }
      s.done = false; s.rir = null; if (ask && ask.set === s) { ask = null; rest = null; }
      if (s.isPR) { s.isPR = false; a.newPRs = a.newPRs.filter(function (x) { return x.id !== it.exerciseId; }); var still = it.sets.filter(function (x) { return x.done && x.isPR; }).pop(); if (still) a.newPRs.push({ id: it.exerciseId, name: MAP[it.exerciseId].name, weight: still.weight, reps: still.reps }); }
      App.rebuildRecord(it.exerciseId); App.save(); paint();
    },
    rir: function (n) {
      if (!ask) return; ask.set.rir = Number(n);
      var it = ask.item, ex = MAP[it.exerciseId], sug = Coach.nextSet(ex, ask.set, it.rir, it.repRange), open = it.sets.filter(function (s, k) { return k > ask.i && !s.done && !s.warmup; });
      if (ask.before) open.forEach(function (s, k) { s.weight = ask.before[k]; });
      ask.before = open.map(function (s) { return s.weight; });
      if (sug && open.length && sug.weight !== ask.set.weight) { open.forEach(function (s) { s.weight = sug.weight; }); ask.say = sug.say + ' ' + App.w(sug.weight) + ' ' + App.unit() + ' is set.'; } else ask.say = open.length ? 'Good. Same weight again.' : 'Noted. This sets your weights for next time.';
      App.save(); paint();
    },
    restBy: function (n) { if (rest) { var a = aw(); rest.end = Math.max(App.now() + 1000, rest.end + n * 1000); rest.total = Math.max(rest.total, (rest.end - App.now()) / 1000); a.restEndAt = rest.end; a.restTotal = rest.total; N.scheduleRestAlarm(rest.end - App.now(), 'Rest complete', 'Next up: ' + MAP[a.exercises[at].exerciseId].name); App.save(); tick(); } }, skipRest: function () { rest = null; ask = null; if (aw()) aw().restEndAt = 0; N.cancelRestAlarm(); App.save(); foot(); },
    hold: function (i) { i = Number(i); read(i); if (hold) { hold = null; paint(); return; } rest = null; ask = null; hold = { i: i, end: App.now() + aw().exercises[at].sets[i].reps * 1000 + 3000 }; App.toast('Get into position. Three seconds are added.'); paint(); },
    addSet: function () { var it = aw().exercises[at], l = it.sets[it.sets.length - 1]; it.sets.push({ warmup: false, weight: l.weight, reps: l.warmup ? it.repRange[0] : l.reps, rir: null, done: false, isPR: false }); App.save(); paint(); },
    cutSet: function () { aw().exercises[at].sets.pop(); App.save(); paint(); },
    setKind: function (i) {
      var s = aw().exercises[at].sets[Number(i)]; if (!s || s.done) return;
      if (s.warmup) { s.warmup = false; s.kind = ''; }
      else if (!s.kind) s.kind = 'drop';
      else if (s.kind === 'drop') s.kind = 'fail';
      else { s.kind = ''; s.warmup = true; }
      App.save(); paint(); App.toast(s.warmup ? 'Warm-up set' : s.kind === 'drop' ? 'Drop set' : s.kind === 'fail' ? 'Failure / AMRAP set' : 'Working set');
    },
    liftNote: function () {
      var ex = MAP[aw().exercises[at].exerciseId], cur = (App.state.exerciseNotes && App.state.exerciseNotes[ex.id]) || '';
      App.sheet(ex.name + ' note', '<div class="stack"><label class="field"><span>Setup, seat pin, or form cue</span><textarea class="input" id="ln-t" rows="3" maxlength="160" placeholder="e.g. Incline notch 3, elbows tucked 45°">' + esc(cur) + '</textarea></label><button type="button" class="btn" data-do="liftNoteSave">Save note</button></div>');
      App.actions.liftNoteSave = function () {
        var val = document.getElementById('ln-t').value.trim();
        App.state.exerciseNotes = App.state.exerciseNotes || {};
        if (val) App.state.exerciseNotes[ex.id] = val; else delete App.state.exerciseNotes[ex.id];
        App.save(); App.closeSheet(); paint();
      };
    },
    addWarm: function () { var it = aw().exercises[at]; Coach.warmups(work(it)[0].weight, MAP[it.exerciseId]).reverse().forEach(function (w) { it.sets.unshift({ warmup: true, weight: w.weight, reps: w.reps, rir: null, done: false, isPR: false }); }); App.save(); paint(); },
    liftMenu: function () {
      var it = aw().exercises[at], ex = MAP[it.exerciseId], p = Coach.normalizeProfile(App.state.profile), used = aw().exercises.map(function (x) { return x.exerciseId; });
      var gear = App.today.gear || p.gear, alts = Data.alternatives(ex.id, gear, p.jointSafeguards).filter(function (a) { return used.indexOf(a.id) === -1; }).slice(0, 6);
      App.sheet(ex.name, '<h3 style="margin-bottom:8px">Do this instead</h3><ul class="rows">' + alts.map(function (x) { return '<li><button type="button" class="row" data-do="swapNow" data-arg="' + x.id + '">' + App.thumb(x) + '<div class="grow"><h3>' + esc(x.name) + '</h3><p>' + esc(App.list(App.muscles(x.primary))) + '</p></div></button></li>'; }).join('') + '</ul><div class="btns" style="margin-top:20px"><button type="button" class="btn alt" data-do="addLift">Add a lift</button><button type="button" class="btn alt" data-do="dropLift"' + (aw().exercises.length < 2 ? ' disabled' : '') + '>Remove</button></div>');
    },
    swapNow: function (id) {
      var a = aw(), it = a.exercises[at], p = Coach.normalizeProfile(App.state.profile), done = it.sets.filter(function (s) { return s.done; }), open = Math.max(1, work(it).filter(function (s) { return !s.done; }).length);
      var fresh = makeItem(Object.assign(Coach.prescribe(MAP[id], p, false), { sets: open, rir: it.rir }));
      if (done.length) { it.sets = done; a.exercises.splice(++at, 0, fresh); } else a.exercises[at] = fresh; // finished sets stay with the lift they were done on
      App.save(); App.closeSheet(); paint();
    },
    addLift: function () { App.closeSheet(); App.pickMove('Add a lift', function (id) { var a = aw(); if (a.exercises.some(function (x) { return x.exerciseId === id; })) return App.toast('That lift is already in this session'); a.exercises.splice(at + 1, 0, makeItem(Object.assign(Coach.prescribe(MAP[id], Coach.normalizeProfile(App.state.profile), false), { rir: a.exercises[at].rir }))); at++; App.save(); paint(); }); },
    dropLift: function () { var a = aw(), x = a.exercises.splice(at, 1)[0], was = at; at = Math.min(at, a.exercises.length - 1); App.rebuildRecord(x.exerciseId); App.save(); App.closeSheet(); paint(); App.toast(MAP[x.exerciseId].name + ' removed', function () { if (!aw()) return; aw().exercises.splice(was, 0, x); App.rebuildRecord(x.exerciseId); App.save(); paint(); }); },
    finish: function () {
      var a = aw(), n = 0, open = 0; a.exercises.forEach(function (it) { work(it).forEach(function (s) { if (s.done) n++; else open++; }); });
      if (!n) return App.confirm('Nothing ticked yet', 'There is nothing to save. Close this session without logging it?', 'Close it', function () { App.state.activeWorkout = null; rest = ask = hold = null; N.cancelRestAlarm(); App.save(); App.back(); }, 'Keep going');
      if (open) return App.confirm('Finish now?', App.plural(open, 'set') + ' not done. They will not count, and your next session still moves on.', 'Finish', finish, 'Keep going');
      finish();
    }
  });
  function finish() {
    var a = aw(), s = App.state, sets = 0, vol = 0;
    a.exercises.forEach(function (it) { var ex = MAP[it.exerciseId]; it.sets = it.sets.filter(function (x) { return x.done; }); it.sets.forEach(function (x) { if (x.warmup) return; sets++; if (ex.load !== 'time') vol += (x.weight * (ex.load === 'pair' ? 2 : 1) + (ex.load === 'body' ? s.profile.weightKg * 0.65 : 0)) * x.reps; }); });
    var rec = { id: 'sess_' + App.now(), title: a.title, completedAt: App.now(), durationSec: Math.max(60, Math.round((App.now() - a.startedAt) / 1000)), completedSets: sets, totalVolumeKg: Math.round(vol), exercises: a.exercises.filter(function (it) { return it.sets.length; }), prs: a.newPRs };
    s.sessions.push(rec);
    // The queue carries on from whichever session was done
    if (s.program) { var n = s.program.days.length; if (a.dayIndex != null) s.selectedDayIndex = (a.dayIndex + 1) % n; }
    s.activeWorkout = null; rest = ask = hold = null; N.cancelRestAlarm(); App.today = {}; App.save(); App.widget(); N.vibratePR(); if (App.state.sounds) N.playTone('pr');
    App.back(true);
    App.open({ label: 'Session done', html: function () {
      return '<div class="scroll"><div class="stage" style="height:44vh"><canvas aria-hidden="true"></canvas></div><div class="pad"><h1>' + esc(rec.title) + ', done.</h1><p class="lede" style="margin:10px 0 28px">' + (a.newPRs.length ? App.plural(a.newPRs.length, 'new record') + ' today.' : 'Red is what you worked. It will fade as you recover.') + '</p><div class="stats"><div><b>' + sets + '</b><span>' + (sets === 1 ? 'set' : 'sets') + '</span></div><div><b>' + App.fmt(App.w(vol)) + '</b><span>' + App.unit() + ' moved</span></div><div><b>' + Math.round(rec.durationSec / 60) + '</b><span>' + (Math.round(rec.durationSec / 60) === 1 ? 'minute' : 'minutes') + '</span></div></div>' +
        (a.newPRs.length ? '<ul class="rows" style="margin-top:28px">' + a.newPRs.map(function (p) { return '<li class="row"><div class="grow"><h3>' + esc(p.name) + '</h3></div><div class="val">' + App.set(MAP[p.id], p) + '</div></li>'; }).join('') + '</ul>' : '') + '</div></div><div class="foot"><button type="button" class="btn white" data-do="back">Done</button></div>'; },
      mount: function (el) { App.stage(el.querySelector('canvas'), { get: function () { return { sex: s.profile.sex, move: 'idle', heat: worked(rec), cloth: 'black' }; }, sway: 60 }, this.id); }, close: function () { App.go('today'); } });
  }
  function worked(rec) { var h = {}, f = Coach.fatigue([rec], rec.completedAt); Object.keys(f).forEach(function (m) { h[m] = [172, 8, 5, 0.25 + f[m] * 0.7]; }); return h; }
})(window);
