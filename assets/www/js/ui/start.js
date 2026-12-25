(function (root) {
  'use strict';
  var App = root.App, Coach = root.IronPulseCoach, DB = root.IronPulseDB;
  App.boot = function () {
    var s = App.state; App.today = {};
    document.getElementById('sample-bar').hidden = !s.isSample;
    if (s.onboarded) { s.profile = Coach.normalizeProfile(s.profile); Coach.upgradeProgram(s, App.now()); if (!s.program) s.program = Coach.buildProgram(s.profile, App.now()); App.save(); }
    document.getElementById('dock').hidden = !s.onboarded;
    if (!s.onboarded) { App.dropStages('view'); document.getElementById('view').innerHTML = ''; App.welcome(); return; }
    App.go('today'); App.widget();
  };
  var go = App.go; App.go = function (t, k) { document.getElementById('dock').hidden = false; go(t, k); };
  function sample() { App.state = root.IronPulseSample.buildSampleState(DB.DEFAULT_STATE, App.now()); App.back(true); App.boot(); }
  Object.assign(App.actions, {
    sample: sample,
    leaveSample: function () { if (location.hash) history.replaceState(null, '', location.pathname + location.search); App.closeSheet(); App.back(true); App.state = DB.loadState(); App.boot(); }
  });
  if (location.hash === '#sample') sample(); else App.boot();

  // A new day, or a return from the background, redraws what depends on the date
  var day = App.day();
  document.addEventListener('visibilitychange', function () { if (document.hidden) return App.save(); if (App.day() !== day) { day = App.day(); if (!App.top() && !App.sheetOpen()) App.refresh(); App.widget(); } });
  if (root.IronPulseBridge && App.state.onboarded && !App.state.isSample) setTimeout(function () { root.IronPulseUpdater.checkForUpdates(App.state.updateRepo, true); }, 4000);
})(window);
