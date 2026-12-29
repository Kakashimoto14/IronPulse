(function (root) {
  'use strict';
  var App = root.App, Data = root.IronPulseData, Coach = root.IronPulseCoach, esc = App.esc, MAP = Data.EXERCISE_MAP;
  var LONG = { weekday: 'long' };

  App.views.plan = {
    html: function () {
      var s = App.state, now = App.now(), p = Coach.normalizeProfile(s.profile), secW = s.coachPrefs ? s.coachPrefs.secondaryWeight : 0.5, wk = Coach.blockWeek(s), rows = Coach.schedule(s, now, 10, now), v = Coach.volume(s.program.days, { secondaryWeight: secW }), vb = Coach.volumeBreakdown(s.program.days, { secondaryWeight: secW }), bands = Coach.volumeBands(p), t = Coach.targets(p), max = Math.max.apply(null, Object.keys(v).map(function (k) { return Math.max(v[k], t[k]); }));
      var low = Object.keys(v).filter(function (g) { return v[g] < t[g] * 0.6; });
      return '<div class="head"><div><h1>' + Coach.GOALS[p.goal].name + '</h1><p class="dim">' + (Coach.SPLITS[p.split] ? Coach.SPLITS[p.split].name : p.split) + ' · ' + App.plural(s.program.days.length, 'session') + '/wk · ' + p.sessionMinutes + ' min</p></div></div>' + (p.goal === 'armwrestling' ? '<div class="pad" style="padding-top:12px"><div class="warn-box"><b>Arm-wrestling tendon safety:</b> Elbow and wrist connective tissues adapt slower than muscle. Progress load conservatively, avoid maximal 1RM side-pressure tests, and treat gym lifts as conditioning—not a substitute for coached table practice.</div></div>' : '') +
        '<section class="block" style="padding-top:28px"><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-bottom:12px" aria-hidden="true">' + Coach.WEEKS.map(function (w, i) { return '<div style="height:6px;border-radius:3px;background:' + (i < wk ? 'var(--dim)' : i === wk ? 'var(--ink)' : 'var(--lift2)') + '"></div>'; }).join('') + '</div><h2>Week ' + (wk + 1) + ' of 5: ' + Coach.WEEKS[wk].name.toLowerCase() + '</h2><p class="dim">' + Coach.WEEKS[wk].note + '</p></section>' +
        '<section class="block"><h2>Coming up</h2><p class="dim small" style="margin:-6px 0 14px">Tap a day to train, rest or move it. The sessions behind it shift along.</p><ul class="rows">' + rows.map(function (r) {
          var d = r.dayIndex != null ? s.program.days[r.dayIndex] : null, done = r.done[0];
          return '<li><button type="button" class="row" data-do="dayMenu" data-arg="' + r.key + '"><div style="width:64px;flex:none"><b style="font-weight:650">' + (r.today ? 'Today' : App.date(r.key, { weekday: 'short' })) + '</b><p style="margin:0">' + App.date(r.key) + '</p></div><div class="grow">' + (done ? '<h3>' + esc(done.title) + '</h3><p>Done, ' + App.plural(done.completedSets, 'set') + '</p>' : d ? '<h3>' + esc(d.title) + '</h3><p>' + esc(d.focus) + '</p>' : '<p style="font-size:16px;margin:0">Rest</p>') + '</div>' + (d ? '<div class="val" style="font-weight:400;color:var(--dim)">' + Coach.minutes(d.exercises) + ' min</div>' : '') + '</button></li>'; }).join('') + '</ul></section>' +
        '<section class="block"><h2>Sessions</h2><ul class="rows">' + s.program.days.map(function (d, i) { return '<li><button type="button" class="row" data-do="editDay" data-arg="' + i + '"><div class="grow"><h3>' + esc(d.title) + '</h3><p>' + esc(d.exercises.slice(0, 3).map(function (e) { return MAP[e.exerciseId].name; }).join(', ')) + (d.exercises.length > 3 ? ' and ' + (d.exercises.length - 3) + ' more' : '') + '</p></div>' + App.icon('chev') + '</button></li>'; }).join('') + '</ul><button type="button" class="link" data-do="newDay">Add a session of my own</button></section>' +
        '<section class="block"><h2>Weekly volume balance</h2><p class="dim small" style="margin:-6px 0 14px">Direct sets + ' + secW + '× indirect helper sets (configurable estimate, not a universal optimum). Red mark = productive midpoint.</p>' + Object.keys(v).map(function (g) { var b = vb[g], bd = bands[g], st = v[g] > bd.caution ? ' hot' : ''; return '<div class="bal"><span>' + Coach.GROUPS[g].name + '<small class="dim" style="display:block;font-size:11px">' + b.direct + 'd+' + b.indirect + 'i · ' + b.freq + '×/wk</small></span><div class="meter"><i style="width:' + Math.min(100, v[g] / max * 100) + '%"></i><u style="left:' + Math.min(100, t[g] / max * 100) + '%"></u></div><span class="num' + st + '">' + v[g] + ' <small class="dim">(' + bd.productiveLo + '-' + bd.productiveHi + ')</small></span></div>'; }).join('') +
        (low.length ? '<p class="small dim" style="margin-top:14px">' + App.list(low.map(function (g) { return Coach.GROUPS[g].name; })) + (low.length > 1 ? ' get' : ' gets') + ' little work. ' + (low.indexOf('back') !== -1 && !Data.has(MAP.inverted_row, p.gear) ? 'Your back needs something to pull on. A doorway pull-up bar or a pair of dumbbells fixes that.' : 'More time per session or another day would fix that.') + '</p>' : '') + '</section>' +
        '<section class="block"><div class="stack"><button type="button" class="btn alt" data-do="pickSplit">Change training split</button><button type="button" class="btn alt" data-do="setup">Change goal, days or equipment</button></div></section>';
    }
  };

  function menu(key) {
    var s = App.state, now = App.now(), today = App.day(), row = Coach.schedule(s, new Date(key + 'T12:00:00').getTime(), 1, now)[0], name = App.date(key, { weekday: 'long', month: 'long', day: 'numeric' });
    if (row.done.length) return App.sheet(name, '<ul class="rows">' + row.done.map(function (d) { return '<li><button type="button" class="row" data-do="session" data-arg="' + d.id + '"><div class="grow"><h3>' + esc(d.title) + '</h3><p>' + App.plural(d.completedSets, 'set') + ', ' + Math.round(d.durationSec / 60) + ' minutes</p></div>' + App.icon('chev') + '</button></li>'; }).join('') + '</ul>');
    if (key < today) return App.sheet(name, '<p class="lede">' + (row.missed ? 'No session was logged. Nothing is lost: the plan carried it over.' : 'A rest day.') + '</p>');
    var d = row.dayIndex != null ? s.program.days[row.dayIndex] : null, moves = [];
    if (d) for (var i = 0, t = new Date(now); moves.length < 6 && i < 12; i++, t.setDate(t.getDate() + 1)) { var k = App.day(t.getTime()); if (k !== key && !Coach.trains(s, t.getTime()) && !Coach.schedule(s, t.getTime(), 1, now)[0].done.length) moves.push(k); }
    App.sheet(name, d ? '<h1 style="font-size:28px">' + esc(d.title) + '</h1><p class="dim" style="margin:8px 0 18px">' + App.plural(d.exercises.length, 'lift') + ', about ' + Coach.minutes(d.exercises) + ' minutes</p>' +
        (moves.length ? '<h3 style="margin-bottom:10px">Move it to</h3><div class="chips" style="margin-bottom:22px">' + moves.map(function (k) { return '<button type="button" class="chip" data-do="moveDay" data-arg="' + key + '|' + k + '">' + App.date(k, { weekday: 'short', day: 'numeric' }) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="stack">' + (key === today ? '' : '<button type="button" class="btn white" data-do="trainNow" data-arg="' + row.dayIndex + '">Do it today</button>') + '<button type="button" class="btn alt" data-do="setDay" data-arg="' + key + '|0">Rest this day</button><button type="button" class="btn alt" data-do="editDay" data-arg="' + row.dayIndex + '">See or change the lifts</button></div>'
      : '<p class="lede" style="margin-bottom:18px">Rest day. Training here brings the next session forward.</p><button type="button" class="btn white" data-do="setDay" data-arg="' + key + '|1">Train this day</button>');
  }
  function setDay(key, on) {
    var s = App.state, usual = Coach.normalizeProfile(s.profile).weekdays.indexOf(new Date(key + 'T12:00:00').getDay()) !== -1;
    if (on === usual) delete s.calendar[key]; else s.calendar[key] = on;
    Object.keys(s.calendar).forEach(function (k) { if (k < App.day()) delete s.calendar[k]; });
  }

  /* editing one session */
  var editing = null;
  function day() { return App.state.program.days[editing]; }
  function editPage() {
    var d = day();
    return App.bar('') + '<div class="scroll pad"><input class="input" id="day-name" aria-label="Session name" maxlength="28" value="' + esc(d.title) + '" style="background:none;padding:0;font-size:34px;font-weight:800;font-stretch:125%;letter-spacing:-.025em"><p class="dim" style="margin:6px 0 20px">About ' + Coach.minutes(d.exercises) + ' minutes</p><ul class="rows">' + d.exercises.map(function (it, i) {
      var ex = MAP[it.exerciseId]; return '<li class="row">' + '<button type="button" data-do="move" data-arg="' + ex.id + '" aria-label="How to do ' + esc(ex.name) + '">' + App.thumb(ex) + '</button><button type="button" class="grow" data-do="editLift" data-arg="' + i + '"><h3>' + esc(ex.name) + (it.superset ? ' <span class="ss-tag">Superset</span>' : '') + '</h3><p>' + App.reps(it) + '</p></button><button type="button" class="icon" style="margin:0 -12px 0 0" data-do="editLift" data-arg="' + i + '" aria-label="Change ' + esc(ex.name) + '">' + App.icon('more') + '</button></li>'; }).join('') + '</ul><button type="button" class="link" data-do="dayAdd">Add a lift</button></div>' +
      '<div class="foot"><div class="btns"><button type="button" class="btn" style="flex:2" data-do="trainNow" data-arg="' + editing + '">Do it today</button><button type="button" class="btn alt" data-do="dayMore">More</button></div></div>';
  }
  function liftSheet(i) {
    var d = day(), it = d.exercises[i], ex = MAP[it.exerciseId], p = Coach.normalizeProfile(App.state.profile), t = ex.load === 'time';
    var alts = Data.alternatives(ex.id, p.gear, p.jointSafeguards).filter(function (a) { return !d.exercises.some(function (e) { return e.exerciseId === a.id; }); }).slice(0, 5);
    App.sheet(ex.name, '<div class="grid2"><label class="field"><span>Sets</span></label><label class="field"><span>Rest, seconds</span></label></div><div class="grid2">' + App.stepper('e-sets', it.sets, 1, 1, 8, 'sets') + App.stepper('e-rest', it.rest, 15, 15, 420, 'rest') + '</div><div class="grid2" style="margin-top:14px"><label class="field"><span>' + (t ? 'Seconds' : 'Reps') + ', from</span></label><label class="field"><span>to</span></label></div><div class="grid2">' + App.stepper('e-lo', it.repRange[0], t ? 5 : 1, 1, 300, 'lowest') + App.stepper('e-hi', it.repRange[1], t ? 5 : 1, 1, 300, 'highest') + '</div>' +
      '<div class="btns" style="margin:16px 0 10px"><button type="button" class="btn alt" data-do="liftUp" data-arg="' + i + '"' + (i ? '' : ' disabled') + '>Earlier</button><button type="button" class="btn alt" data-do="liftDown" data-arg="' + i + '"' + (i < d.exercises.length - 1 ? '' : ' disabled') + '>Later</button><button type="button" class="btn alt" data-do="liftOut" data-arg="' + i + '"' + (d.exercises.length > 1 ? '' : ' disabled') + '>Remove</button></div>' +
      '<button type="button" class="btn alt" style="margin-bottom:20px" data-do="liftSuperset" data-arg="' + i + '">' + (it.superset ? 'Remove superset link' : 'Pair as superset with next lift') + '</button>' +
      '<h3 style="margin-bottom:8px">Swap for</h3><ul class="rows">' + alts.map(function (a) { return '<li><button type="button" class="row" data-do="liftSwap" data-arg="' + i + '|' + a.id + '">' + App.thumb(a) + '<div class="grow"><h3>' + esc(a.name) + '</h3><p>' + esc(App.list(App.muscles(a.primary))) + '</p></div></button></li>'; }).join('') + '</ul>',
      { mount: function (b) { b.addEventListener('change', function () { var v = function (id, lo, hi, w) { return Math.round(App.num(document.getElementById(id).value, lo, hi, w)); }; it.sets = v('e-sets', 1, 8, it.sets); it.rest = v('e-rest', 15, 420, it.rest); var lo = v('e-lo', 1, 300, it.repRange[0]), hi = v('e-hi', 1, 300, it.repRange[1]); it.repRange = [Math.min(lo, hi), Math.max(lo, hi)]; App.save(); }); }, close: redraw });
  }
  function redraw() { var t = App.top(); if (t && t.label === 'Session editor') t.draw(); else App.refresh(); }
  function shift(i, by) { var a = day().exercises, x = a.splice(i, 1)[0]; a.splice(i + by, 0, x); App.save(); App.closeSheet(); }

  Object.assign(App.actions, {
    dayMenu: menu, setDay: function (a) { a = a.split('|'); setDay(a[0], a[1] === '1'); App.save(); App.closeSheet(); App.refresh(); },
    moveDay: function (a) { a = a.split('|'); var was = Object.assign({}, App.state.calendar); setDay(a[0], false); setDay(a[1], true); App.save(); App.closeSheet(); App.refresh(); App.toast('Moved to ' + App.date(a[1], LONG), function () { App.state.calendar = was; App.save(); App.refresh(); }); },
    trainNow: function (i) { App.closeSheet(); App.back(true); if (App.today.key !== App.day()) App.today = { key: App.day() }; App.today.day = Number(i); App.go('today'); },
    editDay: function (i) { App.closeSheet(); editing = Number(i); App.open({ label: 'Session editor', html: editPage, mount: function (el) { el.querySelector('#day-name').onchange = function () { day().title = this.value.trim() || day().title; App.save(); }; }, close: function () { App.refresh(); } }); },
    editLift: function (i) { liftSheet(Number(i)); }, liftUp: function (i) { shift(Number(i), -1); }, liftDown: function (i) { shift(Number(i), 1); },
    liftSuperset: function (i) { i = Number(i); var d = day(); d.exercises[i].superset = !d.exercises[i].superset; App.save(); App.closeSheet(); redraw(); App.toast(d.exercises[i].superset ? 'Paired as superset' : 'Superset removed'); },
    liftOut: function (i) { i = Number(i); var d = day(), x = d.exercises.splice(i, 1)[0]; App.save(); App.closeSheet(); App.toast(MAP[x.exerciseId].name + ' removed', function () { d.exercises.splice(i, 0, x); App.save(); redraw(); }); },
    liftSwap: function (a) { a = a.split('|'); var d = day(), i = Number(a[0]); d.exercises[i] = Object.assign(Coach.prescribe(MAP[a[1]], Coach.normalizeProfile(App.state.profile), i === 0), { sets: d.exercises[i].sets }); App.save(); App.closeSheet(); },
    dayAdd: function () { App.pickMove('Add a lift', function (id) { var d = day(); if (d.exercises.some(function (e) { return e.exerciseId === id; })) return App.toast('That lift is already here'); d.exercises.push(Coach.prescribe(MAP[id], Coach.normalizeProfile(App.state.profile), false)); App.save(); redraw(); }); },
    newDay: function () { App.pickMove('First lift', function (id) { var pr = App.state.program; if (pr.days.length >= 10) return App.toast('Ten sessions is the most a plan can hold'); pr.days.push({ id: 'd' + App.now(), title: 'My session', focus: '', kind: 'custom', exercises: [Coach.prescribe(MAP[id], Coach.normalizeProfile(App.state.profile), true)] }); App.save(); App.actions.editDay(pr.days.length - 1); }); },
    dayMore: function () { App.sheet(day().title, '<div class="stack"><button type="button" class="btn alt" data-do="copyDay">Duplicate</button><button type="button" class="btn alt" data-do="nextDay">Make it the next session</button><button type="button" class="btn alt" data-do="dropDay"' + (App.state.program.days.length < 2 ? ' disabled' : '') + '>Delete session</button></div>'); },
    copyDay: function () { var pr = App.state.program, c = JSON.parse(JSON.stringify(day())); c.id = 'd' + App.now(); c.title = c.title.slice(0, 23) + ' copy'; pr.days.splice(editing + 1, 0, c); if (App.state.selectedDayIndex > editing) App.state.selectedDayIndex++; App.save(); App.closeSheet(); App.back(); App.toast('Copied'); },
    nextDay: function () { App.state.selectedDayIndex = editing; App.save(); App.closeSheet(); App.back(); App.toast(day().title + ' is next'); },
    pickSplit: function () {
      var cur = Coach.normalizeProfile(App.state.profile).split;
      App.sheet('Training split', '<p class="dim small" style="margin-bottom:14px">Rebuilds your weekly structure while keeping all workout history and PRs intact.</p>' +
        Object.keys(Coach.SPLITS).map(function (k) { return '<button type="button" class="pick' + (cur === k ? ' on' : '') + '" data-do="setSplit" data-arg="' + k + '"><div class="grow"><h3>' + esc(Coach.SPLITS[k].name) + '</h3></div><i></i></button>'; }).join(''));
    },
    setSplit: function (k) {
      App.state.profile.split = k;
      App.state.program = Coach.buildProgram(App.state.profile, App.now());
      App.state.selectedDayIndex = 0;
      App.save(); App.closeSheet(); App.refresh(); App.toast('Split updated to ' + Coach.SPLITS[k].name);
    },
    dropDay: function () { var i = editing, pr = App.state.program, x = pr.days.splice(i, 1)[0], sel = App.state.selectedDayIndex; App.state.selectedDayIndex = (sel > i ? sel - 1 : sel) % pr.days.length; App.save(); App.closeSheet(); App.back(); App.toast(x.title + ' deleted', function () { pr.days.splice(i, 0, x); App.state.selectedDayIndex = sel; App.save(); App.refresh(); }); }
  });
})(window);
