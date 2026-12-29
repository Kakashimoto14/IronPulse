(function (root) {
  'use strict';
  var App = root.App, Coach = root.IronPulseCoach, DB = root.IronPulseDB, Up = root.IronPulseUpdater, B = root.IronPulseBridge, N = DB.Native, esc = App.esc, page = null;

  function row(title, text, act, right) { return '<li><button type="button" class="row" style="min-height:60px" data-do="' + act + '"><div class="grow"><h3>' + title + '</h3>' + (text ? '<p>' + text + '</p>' : '') + '</div>' + (right || App.icon('chev')) + '</button></li>'; }
  function mb(n) { return Math.round(n / 104857.6) / 10 + ' MB'; }
  function seg(label, act, now, rows) { return '<div style="padding:12px 0"><h3 style="margin-bottom:10px">' + label + '</h3><div class="seg" role="group" aria-label="' + label + '">' + rows.map(function (r) { return '<button type="button" aria-pressed="' + (r[0] === now) + '" class="' + (r[0] === now ? 'on' : '') + '" data-do="' + act + '" data-arg="' + r[0] + '">' + r[1] + '</button>'; }).join('') + '</div></div>'; }

  function update() {
    var s = Up.getStatus(), l = s.latest, h = '<p class="dim">You have version ' + esc(s.currentVersion) + '.</p>';
    if (s.downloading) return h + '<div class="meter" style="margin:14px 0 8px"><i style="width:' + s.downloadPct + '%"></i></div><p class="dim small num">' + mb(s.downloadedBytes) + (s.totalBytes ? ' of ' + mb(s.totalBytes) : '') + '</p>';
    if (s.downloadedReady) return h + '<p style="margin:10px 0 14px">' + (s.permissionNeeded ? 'Android needs your permission to install updates from IronPulse. Allow it, then come back here.' : 'Downloaded. Android will ask you to confirm.') + '</p><button type="button" class="btn" data-do="upInstall">Install update</button>';
    if (s.state === 'update_available' && l) return h + '<h3 style="margin:14px 0 6px">' + esc(l.tag) + ' is out</h3><p class="dim small" style="white-space:pre-line;max-height:180px;overflow:auto">' + esc(l.notes.replace(/[#*`]/g, '')) + '</p>' + (s.signingMismatch ? '<p style="margin:12px 0">This update was signed with a different key, so Android cannot install it over this one. Save a backup, uninstall IronPulse, install the new version, then restore. Body photos cannot be moved.</p><button type="button" class="btn alt" data-do="upPage">Open the download page</button>' : (s.error ? '<p class="hot small" style="margin-top:10px">' + esc(s.error) + '</p>' : '') + '<button type="button" class="btn" style="margin-top:14px" data-do="upGet">Download' + (l.apkSize ? ', ' + mb(l.apkSize) : '') + '</button>');
    return h + '<p class="dim small" style="margin:6px 0 4px">' + (s.checking ? 'Checking' : s.state === 'up_to_date' ? 'That is the newest one.' : s.state === 'offline' || s.state === 'error' ? 'Could not check. Are you online?' : s.state === 'no_release' ? 'No releases yet.' : '') + '</p><button type="button" class="link" data-do="upCheck">Check for updates</button>';
  }
  function open() {
    page = App.open({ label: 'Settings', html: function () {
      var s = App.state, p = s.profile, g = Coach.GOALS[Coach.normalizeProfile(p).goal] || Coach.GOALS.muscle;
      var notifStatus = N.getNotificationPermissionStatus(), exactOk = N.canScheduleExactAlarms();
      var secW = s.coachPrefs ? s.coachPrefs.secondaryWeight : 0.5;
      return App.bar('Settings') + '<div class="scroll"><div class="pad"><ul class="rows">' +
        row('Change my plan', g.name + ', ' + App.plural(s.program ? s.program.days.length : p.daysPerWeek, 'day') + ' a week', 'setup') +
        row('You', (p.name ? esc(p.name) + ', ' : '') + p.age + ', ' + p.heightCm + ' cm, ' + App.w(p.weightKg) + ' ' + App.unit(), 'you') + '</ul>' +
        seg('Units', 'setUnit', App.unit(), [['kg', 'Kilograms'], ['lb', 'Pounds']]) +
        seg('Sounds', 'setSound', s.sounds ? 'on' : 'off', [['on', 'On'], ['off', 'Off']]) +
        seg('Coach tips', 'setTips', s.tipsEnabled === false ? 'off' : 'on', [['on', 'On'], ['off', 'Off']]) +
        seg('Recovery', 'setShift', p.recoveryMode === 'shift' ? 'shift' : 'standard', [['standard', 'Normal nights'], ['shift', 'Night shifts']]) +
        seg('Secondary set credit', 'setSecWeight', String(secW), [['0.25', '0.25×'], ['0.5', '0.5×'], ['0.75', '0.75×']]) + '</div>' +
        (B ? '<section class="block"><h2>Notifications &amp; Timers</h2><ul class="rows">' +
          row('Alert permission', notifStatus === 'granted' ? 'Enabled for rest alerts and tips' : 'Tap to allow Android notifications', 'askNotif') +
          row('Exact rest alarms', exactOk ? 'Exact lock-screen timing active' : 'Using inexact fallback — tap to allow exact timing', 'askExact') + '</ul></section>' : '') +
        '<section class="block"><h2>Your data</h2><p class="dim" style="margin-bottom:8px">Everything is stored on this phone with an automatic IndexedDB recovery mirror. Backups include a checksum; body photos stay private on this device.</p><ul class="rows">' +
        row('Save a backup', 'Training, food, measurements, notes and settings.', 'backup') +
        row('Restore a backup', 'Validates integrity before replacing current data', 'restore') +
        row('Delete everything', 'Clears local storage, offline mirror and body photos', 'wipe') + '</ul></section>' +
        '<section class="block"><h2>Updates &amp; Patches</h2><div id="up">' + update() + '</div><button type="button" class="link" style="margin-top:8px" data-do="patchNotes">View full patch notes</button></section>' +
        '<section class="block"><h2>About</h2><p class="dim">IronPulse gives general training guidance for healthy people. It is not medical advice. Stop if something hurts, and ask a doctor before you start if you have a condition, an injury or are pregnant.</p><ul class="rows" style="margin-top:10px">' + row('Credits and licences', '', 'credits') + '</ul></section></div>'; },
      close: function () { page = null; } });
  }
  Up.subscribe(function () { var e = document.getElementById('up'); if (e) e.innerHTML = update(); });
  function redo() { App.save(); if (page) page.draw(); App.refresh(); }

  Object.assign(App.actions, {
    settings: open, upCheck: function () { Up.checkForUpdates(App.state.updateRepo); }, upGet: Up.startDownload, upInstall: Up.retryInstall, upPage: Up.openReleasePage,
    setUnit: function (u) { App.state.profile.unit = u; redo(); }, setSound: function (v) { App.state.sounds = v === 'on'; redo(); }, setTips: function (v) { App.state.tipsEnabled = v === 'on'; redo(); },
    setShift: function (v) { App.state.profile.recoveryMode = v; redo(); },
    setSecWeight: function (v) { App.state.coachPrefs = App.state.coachPrefs || {}; App.state.coachPrefs.secondaryWeight = Number(v) || 0.5; redo(); App.toast('Indirect set credit set to ' + v + '×'); },
    askNotif: function () { N.requestNotificationPermission(); },
    askExact: function () { N.openExactAlarmSettings(); },
    patchNotes: function () {
      var s = Up.getStatus(), l = s.latest;
      var latestHtml = l ? '<div class="tip-card" style="margin-bottom:16px"><div class="split"><h3>' + esc(l.tag) + '</h3><span class="hot small" style="font-weight:700">' + (s.state === 'update_available' ? 'New update' : 'Installed') + '</span></div><p class="dim small" style="white-space:pre-line;margin:8px 0 12px">' + esc((l.notes || 'Bug fixes and performance improvements.').replace(/[#*`]/g, '')) + '</p>' + (s.state === 'update_available' ? '<button type="button" class="btn" data-do="upGet">Download &amp; Install' + (l.apkSize ? ' (' + mb(l.apkSize) + ')' : '') + '</button>' : '') + '</div>' : '';
      var builtIn = '<h3>Current Build (' + esc(s.currentVersion) + ')</h3><ul class="stack dim small" style="margin-top:8px;padding-left:18px;list-style:disc">' +
        '<li><b>Ecorché 3D Anatomy Tutor:</b> High-contrast anatomical muscle-fiber striations with tendon blending, 3-tier Primary / Secondary / Stabilizer highlighting, studio floor grid, and full WebGL cleanup.</li>' +
        '<li><b>Pro Coaching Engine:</b> 10 training goals, 8 splits (incl. Arnold, Bro, Torso/Limbs), 5 experience levels, 36+ sub-muscle targets, configurable fractional volume bands, Arm-Wrestling mode, and Readiness check-ins.</li>' +
        '<li><b>Smart Coach &amp; Filipino Nutrition:</b> Data-grounded Coach Q&amp;A, expanded Filipino carinderia food database, daily meal templates, and offline grocery list.</li>' +
        '<li><b>Reliability &amp; Security:</b> Automatic IndexedDB recovery mirror, checksummed backups, reboot-safe rest timers, and hardened WebView/APK download allowlists.</li></ul>';
      App.sheet('Updates & Patch Notes', latestHtml + builtIn + '<button type="button" class="btn alt" style="margin-top:18px" data-do="upCheck">Check GitHub Releases</button>');
    },
    you: function () {
      var p = App.state.profile, sex = p.sex; function box(id, label, v, mode) { return '<label class="field"><span>' + label + '</span><input class="input num" type="number" inputmode="' + (mode || 'decimal') + '" id="' + id + '" value="' + v + '"></label>'; }
      App.sheet('You', '<div class="stack"><label class="field"><span>First name (optional)</span><input class="input" id="yo-n" maxlength="24" value="' + esc(p.name) + '"></label><div class="grid3">' + box('yo-a', 'Age', p.age, 'numeric') + box('yo-h', 'Height, cm', p.heightCm) + box('yo-w', 'Weight, ' + App.unit(), App.w(p.weightKg)) + '</div><div class="seg" role="group" aria-label="Body type for the figure and formulas"><button type="button" data-do="yoSex" data-arg="male" class="' + (sex !== 'female' ? 'on' : '') + '">Male</button><button type="button" data-do="yoSex" data-arg="female" class="' + (sex === 'female' ? 'on' : '') + '">Female</button></div><button type="button" class="btn" data-do="yoSave">Save</button></div>');
      App.actions.yoSex = function (v, b) { sex = v; b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); };
      App.actions.yoSave = function () { var g = function (i) { return document.getElementById(i).value; }; p.name = g('yo-n').trim(); p.sex = sex; p.age = Math.round(App.num(g('yo-a'), 13, 90, p.age)); p.heightCm = App.num(g('yo-h'), 120, 230, p.heightCm); var w = App.num(g('yo-w'), 25, 700, App.w(p.weightKg)); if (w !== App.w(p.weightKg)) App.logWeight(Math.min(300, Math.max(25, App.kg(w)))); App.closeSheet(); redo(); };
    },
    backup: function () {
      if (App.state.isSample) return App.toast('This is sample data');
      var name = 'ironpulse-' + App.day() + '.json', json = DB.Native.exportBackup(App.state, name); if (B && B.saveBackup) return;
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1e4);
    },
    restore: function () {
      if (App.state.isSample) return App.toast('Start your own plan first');
      App.sheet('Restore a backup', '<div class="stack"><button type="button" class="btn" data-do="resFile">Choose the backup file</button><label class="field"><span>Or paste the backup text</span><textarea class="input" id="res-t" rows="4" autocomplete="off" spellcheck="false"></textarea></label><button type="button" class="btn alt" data-do="resText">Restore from text</button></div>');
      App.actions.resFile = function () { var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,.txt,application/json,text/plain'; i.onchange = function () { if (!i.files[0]) return; var r = new FileReader(); r.onload = function () { take(String(r.result)); }; r.readAsText(i.files[0]); }; i.click(); };
      App.actions.resText = function () { take(document.getElementById('res-t').value); };
    },
    wipe: function () {
      if (App.state.isSample) return App.actions.leaveSample();
      App.confirm('Delete everything?', 'Your plan, sessions, food log, offline backup mirror and body photos are removed from this phone. This cannot be undone.', 'Delete everything', function () {
        App.state.checks.forEach(function (c) { Object.keys(c.shots).forEach(function (v) { DB.Photos.remove(c.shots[v].photo); }); });
        if (DB.clearIndexedDB) DB.clearIndexedDB();
        App.state = DB.normalizeState({}); App.save(); App.back(true); App.boot();
      });
    },
    credits: function () {
      App.open({ label: 'Credits and licences', html: function () { return App.bar('Credits and licences') + '<div class="scroll pad"><div class="stack" style="font-size:16px"><h3>3D figure</h3><p class="dim">Built from the MakeHuman base mesh and rig, released under CC0. Poses, muscles and movements are IronPulse’s own.</p><h3>Food data</h3><p class="dim">U.S. Department of Agriculture, Agricultural Research Service, National Nutrient Database for Standard Reference. Public domain. Values for cooked dishes are IronPulse’s estimates from typical recipes.</p><h3>Body outline</h3><p class="dim">MediaPipe by Google, Apache License 2.0. It runs on this phone. Pictures are not sent anywhere.</p><h3>Typeface</h3><p class="dim">Archivo by Omnibus-Type, SIL Open Font License 1.1.</p><h3>IronPulse</h3><p class="dim">Made by Aaron Obsanga.</p></div></div>'; } });
    }
  });
  function take(text) {
    var res = DB.parseBackup(text);
    if (!res.ok) return App.toast(res.error);
    var sum = res.summary, note = 'The backup has ' + App.plural(sum.sessions, 'session') + ', ' + App.plural(sum.customFoods, 'custom food') + ', and ' + App.plural(sum.measurements, 'measurement') + '. This phone has ' + App.plural(App.state.sessions.length, 'session') + '.' + (res.warning ? ' Note: ' + res.warning : '') + (sum.checks ? ' Body-check measurement dates are preserved; photos stay on their original phone.' : '');
    App.confirm('Replace what is here now?', note, 'Replace', function () {
      var o = res.state, mine = {}; App.state.checks.forEach(function (c) { mine[c.id] = 1; });
      o.checks = App.state.checks.concat(o.checks.filter(function (c) { return !mine[c.id]; })).sort(function (a, b) { return a.at - b.at; });
      App.state = o; App.back(true); App.boot(); App.save();
      if (o.onboarded) App.toast('Restored ' + App.plural(sum.sessions, 'session') + ' cleanly');
    });
  }
})(window);
