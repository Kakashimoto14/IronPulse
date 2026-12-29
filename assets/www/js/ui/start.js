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
  if (root.IronPulseApp) {
    root.IronPulseApp.onNotificationPermissionResult = function (granted) {
      App.toast(granted ? 'Notifications enabled for rest timers & coach tips' : 'Notifications denied. You can enable them in Android Settings.');
    };
  }
  if (location.hash === '#sample') sample();
  else {
    var needsRecover = !!App.state._needsRecovery;
    var wasCorrupt = !!App.state._corruptRecovered;
    App.boot();
    if (needsRecover && DB.recoverFromIndexedDB) {
      DB.recoverFromIndexedDB(function (restored) {
        if (restored && DB.hasMeaningfulData(restored) && !App.state.isSample && !App.state.onboarded) {
          App.state = restored;
          App.back(true);
          App.boot();
          App.toast(wasCorrupt ? 'Recovered your training data from offline mirror after a storage error.' : 'Restored your training data from offline backup.');
        } else if (wasCorrupt) {
          App.toast('Local storage was corrupted and no offline backup was found.');
        }
      });
    }
  }

  var day = App.day();
  document.addEventListener('visibilitychange', function () { if (document.hidden) return App.save(); if (App.day() !== day) { day = App.day(); if (!App.top() && !App.sheetOpen()) App.refresh(); App.widget(); } });
  if (root.IronPulseBridge && App.state.onboarded && !App.state.isSample) setTimeout(function () { root.IronPulseUpdater.checkForUpdates(App.state.updateRepo, true); }, 4000);
})(window);
