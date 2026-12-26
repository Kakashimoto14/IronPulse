(function (root) {
  'use strict';
  var DB = root.IronPulseDB, Coach = root.IronPulseCoach, Data = root.IronPulseData, Stage = root.IronPulseStage, N = DB.Native;
  var $ = function (id) { return document.getElementById(id); };
  var App = root.App = { state: DB.loadState(), tab: 'today', views: {}, actions: {}, pages: [], tz: 0 };

  App.now = function () { return Date.now(); };
  App.esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  App.plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
  App.fmt = function (n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); };
  App.clock = function (s) { s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600); return (h ? h + ':' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) : Math.floor(s / 60)) + ':' + ('0' + s % 60).slice(-2); };
  App.date = function (t, o) { return new Date(typeof t === 'string' ? t + 'T12:00:00' : t).toLocaleDateString('en-US', o || { month: 'short', day: 'numeric' }); };
  App.day = function (t) { return Coach.dayKey(t || App.now()); };
  App.unit = function () { return App.state.profile.unit === 'lb' ? 'lb' : 'kg'; };
  App.w = function (kg) { return App.unit() === 'lb' ? Math.round((Number(kg) || 0) * 2.20462 * 2) / 2 : Math.round((Number(kg) || 0) * 100) / 100; };
  App.kg = function (v) { v = Number(v) || 0; return App.unit() === 'lb' ? Math.round(v / 2.20462 * 100) / 100 : v; };
  App.list = function (a) { return a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };
  App.num = function (v, lo, hi, was) { v = parseFloat(String(v).replace(',', '.')); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : was; };
  // "3 x 8 to 12" and "60 kg" in the words the exercise needs
  App.reps = function (it) { var ex = Data.EXERCISE_MAP[it.exerciseId], r = it.repRange; return App.plural(it.sets, 'set') + ' of ' + r[0] + ' to ' + r[1] + (ex.load === 'time' ? ' seconds' : ''); };
  App.load = function (ex, kg) { return ex.load === 'time' ? '' : kg > 0 ? (ex.load === 'body' ? '+' : '') + App.w(kg) + ' ' + App.unit() : ex.load === 'body' ? 'Bodyweight' : ''; };
  App.set = function (ex, s) { return ex.load === 'time' ? s.reps + ' seconds' : s.weight > 0 ? App.w(s.weight) + ' ' + App.unit() + ' for ' + s.reps : App.plural(s.reps, 'rep'); };
  App.muscles = function (ids) { return ids.map(function (m, i) { var n = Data.MUSCLES[m].name; return i ? n.toLowerCase() : n; }); };
  App.thumb = function (ex) { return '<img class="thumb" loading="lazy" alt="" src="img/moves/' + (App.state.profile.sex === 'female' ? 'f' : 'm') + '-' + ex.move + '.webp">'; };
  App.icon = function (n) { return '<svg viewBox="0 0 24 24"' + (n === 'chev' ? ' class="chev"' : '') + '><path d="' + ({ chev: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', tick: 'M5 12.5l5 5 9-11', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5', camera: 'M4 7.500h4l1.500-2.500h5L16 7.500h4V19H4zM12 9.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7z', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.500 4.500' }[n]).replace(/\.500/g, '.5') + '"' + (n === 'more' ? ' stroke-width="3.5" stroke-linecap="round"' : '') + '/></svg>'; };

  var warned = false;
  App.save = function () {
    if (App.state.isSample) return;
    if (DB.saveState(App.state) === false && !warned) { warned = true; App.toast('This phone is out of storage. New entries may not be saved.'); }
  };
  App.buzz = N.vibrateLight;

  /* 3D figures: one owner per canvas, all stopped when their view goes away */
  var stages = [];
  App.stage = function (canvas, opts, group) {
    var s = Stage && Stage.create(canvas, opts);
    if (!s) { var d = document.createElement('div'); d.className = 'nogl'; d.textContent = 'This phone cannot show the 3D figure. Everything else works.'; canvas.parentNode.appendChild(d); return null; }
    s.group = group || 'view'; stages.push(s); return s;
  };
  App.dropStages = function (group) { stages = stages.filter(function (s) { if (s.group !== group) return true; s.stop(); return false; }); };

  /* tabs */
  App.go = function (tab, keep) {
    var v = $('view'), top = keep && App.tab === tab ? v.scrollTop : 0;
    App.tab = tab; App.dropStages('view');
    document.querySelectorAll('#dock button').forEach(function (b) { var on = b.getAttribute('data-arg') === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    v.innerHTML = App.views[tab].html(); v.scrollTop = top;
    if (App.views[tab].mount) App.views[tab].mount(v);
  };
  App.refresh = function () { if (App.state.onboarded) App.go(App.tab, true); };

  /* full-screen pages stack above the tabs. render(el) fills them; back pops one */
  App.open = function (page) {
    var el = document.createElement('div'); el.className = 'page'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); if (page.label) el.setAttribute('aria-label', page.label);
    page.el = el; page.id = 'p' + (++App.tz); page.from = document.activeElement;
    page.draw = function () { var sc = el.querySelector('.scroll'), t = sc ? sc.scrollTop : 0; App.dropStages(page.id); el.innerHTML = page.html(); if ((sc = el.querySelector('.scroll'))) sc.scrollTop = t; if (page.mount) page.mount(el); };
    if (App.pages.length) App.pages[App.pages.length - 1].el.inert = true;
    $('app').inert = true; App.pages.push(page); $('pages').appendChild(el); page.draw(); el.focus(); return page;
  };
  App.back = function (all) {
    do { var p = App.pages.pop(); if (!p) break; App.dropStages(p.id); if (p.close) p.close(); p.el.remove(); } while (all);
    var t = App.top(); if (t) t.el.inert = false; else { $('app').inert = false; }
    if (p && p.from && p.from.isConnected) p.from.focus();
  };
  App.top = function () { return App.pages[App.pages.length - 1]; };
  App.bar = function (title, right) { return '<div class="bar"><button type="button" class="icon" data-do="back" aria-label="Back">' + App.icon('back') + '</button><h2>' + App.esc(title) + '</h2>' + (right || '') + '</div>'; };

  /* bottom sheet */
  var sheet = null;
  App.sheet = function (title, html, o) {
    o = o || {}; if (!sheet) sheet = { from: document.activeElement };
    sheet.close = o.close; $('sheet-title').textContent = title; $('sheet-body').innerHTML = html; $('sheet-body').scrollTop = 0; $('sheet').hidden = false;
    if (o.mount) o.mount($('sheet-body'));
    var f = o.focus && $('sheet-body').querySelector(o.focus) || $('sheet').querySelector('.x'); f.focus();
  };
  App.closeSheet = function () { if (!sheet) return; var s = sheet; sheet = null; $('sheet').hidden = true; $('sheet-body').innerHTML = ''; if (s.close) s.close(); if (s.from && s.from.isConnected) s.from.focus(); };
  App.sheetOpen = function () { return !!sheet; };
  App.confirm = function (title, text, yes, run, no) {
    App.sheet(title, '<p class="lede">' + App.esc(text) + '</p><div class="stack" style="margin-top:20px"><button type="button" class="btn" data-do="confirmYes">' + App.esc(yes) + '</button><button type="button" class="btn alt" data-do="closeSheet">' + App.esc(no || 'Cancel') + '</button></div>');
    App.actions.confirmYes = function () { App.closeSheet(); run(); };
  };

  var toastT;
  App.toast = function (text, undo) {
    var t = $('toast'); t.innerHTML = App.esc(text) + (undo ? '<button type="button" data-do="undo">Undo</button>' : ''); t.classList.add('on');
    App.actions.undo = function () { t.classList.remove('on'); if (undo) undo(); };
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, undo ? 6000 : 3200);
  };

  /* every button names its action: data-do="name" data-arg="value" */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-do]'); if (!b || b.disabled) return;
    var f = App.actions[b.getAttribute('data-do')]; if (!f) return;
    if (!b.classList.contains('scrim')) App.buzz();
    f(b.getAttribute('data-arg'), b, e);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') App.hardwareBack();
    if (e.key === 'Enter' && e.target.matches('input') && !e.target.matches('[data-enter]')) e.target.blur();
    if (e.key === 'Enter' && e.target.matches('[data-enter]')) { var f = App.actions[e.target.getAttribute('data-enter')]; if (f) f(); }
  });
  // Plus and minus around a number box: <div class="step" data-step="2.5" data-min="0">
  App.stepper = function (id, value, step, min, max, label) { return '<div class="step" data-step="' + step + '" data-min="' + min + '" data-max="' + max + '"><button type="button" data-do="step" data-arg="-1" aria-label="Less ' + label + '">&minus;</button><input id="' + id + '" type="number" inputmode="decimal" step="any" aria-label="' + label + '" value="' + value + '"><button type="button" data-do="step" data-arg="1" aria-label="More ' + label + '">+</button></div>'; };
  Object.assign(App.actions, {
    tab: function (t) { App.go(t, false); }, back: function () { App.hardwareBack(); }, closeSheet: function () { App.closeSheet(); },
    step: function (dir, b) {
      var w = b.parentNode, i = w.querySelector('input'), s = Number(w.getAttribute('data-step')), v = App.num(i.value, -1e9, 1e9, 0), n = Math.round((v / s + (dir > 0 ? 1 : -1) * 1e-6)) === v / s ? v + dir * s : (dir > 0 ? Math.ceil(v / s) : Math.floor(v / s)) * s;
      i.value = Math.round(Math.min(Number(w.getAttribute('data-max')), Math.max(Number(w.getAttribute('data-min')), n)) * 100) / 100; i.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  App.hardwareBack = function () {
    if (sheet) { App.closeSheet(); return true; }
    var p = App.top(); if (p) { if (!p.onBack || p.onBack() !== false) App.back(); return true; }
    if (App.state.onboarded && App.tab !== 'today') { App.go('today'); return true; }
    if (App.state.isSample) { App.actions.leaveSample(); return true; }
    return false;
  };
  root.IronPulseApp = { handleHardwareBack: App.hardwareBack, onAppPause: App.save };

  /* A line chart: points [{t, v}]. One series, so the title names it and only the last value is labelled */
  App.line = function (pts, o) {
    o = o || {}; var W = 360, H = o.h || 150, L = 4, R = 46, T = 14, B = 24, f = o.fmt || function (v) { return Math.round(v * 10) / 10; };
    if (pts.length < 2) return '';
    var lo = Math.min.apply(null, pts.map(function (p) { return p.v; })), hi = Math.max.apply(null, pts.map(function (p) { return p.v; })), g = (hi - lo) || Math.max(1, hi * 0.05); lo -= g * 0.15; hi += g * 0.15;
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t || 1, x = function (p) { return L + (p.t - t0) / ((t1 - t0) || 1) * (W - L - R); }, y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(p).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(''), last = pts[pts.length - 1], id = 'c' + (++App.tz);
    App.charts = App.charts || {}; App.charts[id] = pts.map(function (p) { return { x: x(p), y: y(p.v), text: f(p.v) + (o.unit ? ' ' + o.unit : '') + ', ' + App.date(p.t) }; });
    return '<svg class="chart" id="' + id + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + App.esc((o.name || 'Chart') + ': from ' + f(pts[0].v) + ' on ' + App.date(t0) + ' to ' + f(last.v) + ' on ' + App.date(t1)) + '">' +
      '<path d="M' + L + ' ' + (H - B) + 'H' + (W - R) + '" stroke="var(--line)" stroke-width="1"/><path d="' + d + '" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + x(last) + '" cy="' + y(last.v) + '" r="4.5" fill="var(--ink)" stroke="none"/><text class="v" x="' + (x(last) + 10) + '" y="' + (y(last.v) + 5) + '">' + f(last.v) + '</text>' +
      '<text x="' + L + '" y="' + (H - 6) + '">' + App.date(t0) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + App.date(t1) + '</text><g class="tip"></g></svg>';
  };
  function tip(e) {
    var s = e.target.closest && e.target.closest('svg.chart'); if (!s || !App.charts || !App.charts[s.id]) return;
    var r = s.getBoundingClientRect(), k = 360 / r.width, mx = (e.clientX - r.left) * k, p = App.charts[s.id].reduce(function (a, b) { return Math.abs(b.x - mx) < Math.abs(a.x - mx) ? b : a; }), left = p.x > 180;
    s.querySelector('.tip').innerHTML = '<path d="M' + p.x + ' 4V' + (s.viewBox.baseVal.height - 24) + '" stroke="var(--faint)" stroke-width="1"/><circle cx="' + p.x + '" cy="' + p.y + '" r="4.5" fill="#000" stroke="var(--ink)" stroke-width="2"/><text class="v" x="' + (p.x + (left ? -8 : 8)) + '" y="14" text-anchor="' + (left ? 'end' : 'start') + '" stroke="#000" stroke-width="4" paint-order="stroke">' + App.esc(p.text) + '</text>';
  }
  document.addEventListener('pointerdown', tip); document.addEventListener('pointermove', tip);

  // Heat colours for the recovery map: freshly trained muscles glow, recovered ones stay skin
  App.recoveryHeat = function () {
    var f = Coach.fatigue(App.state.sessions, App.now(), App.state.profile.recoveryMode === 'shift'), h = {};
    Object.keys(f).forEach(function (m) { if (f[m] > 0.08) h[m] = [172, 8, 5, 0.18 + f[m] * 0.72]; });
    return h;
  };
  App.widget = function () {
    var s = App.state; if (s.isSample || !s.program) return;
    var d = s.program.days[(s.selectedDayIndex || 0) % s.program.days.length], wk = Coach.weekStart(App.now()), n = s.sessions.filter(function (x) { return x.completedAt >= wk - 12 * 36e5; }).length;
    N.updateWidget(d.title, App.plural(d.exercises.length, 'lift') + ', ' + Coach.minutes(d.exercises) + ' min', 'Week ' + (Coach.blockWeek(s) + 1), n + ' of ' + s.program.days.length, 'this week');
  };
})(window);
