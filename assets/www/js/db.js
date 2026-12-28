(function (root) {
  'use strict';

  var STORAGE_KEY = 'ironpulse_v1_state';
  var IDB_NAME = 'IronPulseOfflineDB';
  var IDB_STORE = 'snapshots';

  var DEFAULT_STATE = {
    onboarded: false,
    profile: { name: '', sex: 'male', age: 20, heightCm: 170, weightKg: 65, unit: 'kg', experience: 'beginner', sessionMinutes: 60, daysPerWeek: 3, recoveryMode: 'standard', jointSafeguards: [] },
    program: null,
    selectedDayIndex: 0,   // next session in the plan's queue
    calendar: {},          // one-off training days: { 'yyyy-mm-dd': true | false }
    sessions: [],
    activeWorkout: null,
    prs: {},
    favorites: [],
    bodyLogs: [],          // { date, weightKg }
    measurements: [],      // { date, chestCm, armsCm, forearmsCm, waistCm, thighsCm }
    checks: [],            // body checks: { id, at, weightKg, shots: { front: { photo, w, h, box, m } } }. The pictures live in Photos below
    food: {},              // { 'yyyy-mm-dd': [ { id, name, grams, kcal, p, f, c, fi, meal } ] }
    myFoods: [],
    foodPrefs: { lifestyle: 'sitting', aim: null },
    hydration: { date: '', waterCups: 0 },
    exerciseNotes: {},
    tipsEnabled: true,
    lastTipIdx: 0,
    lastSeenVersion: '',
    sounds: true,
    updateRepo: 'Kakashimoto14/IronPulse'
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mirrorToIndexedDB(state) {
    try {
      if (!root.indexedDB) return;
      var req = root.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function (e) {
        try {
          var db = e.target.result;
          var tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(state, 'latest');
        } catch (ignored) {}
      };
    } catch (ignored) {}
  }

  // Fill anything a partial or older save is missing, so a restored backup can never break a screen
  function normalizeState(parsed) {
    var base = deepClone(DEFAULT_STATE);
    var next = Object.assign(base, parsed, {
      profile: Object.assign(deepClone(DEFAULT_STATE.profile), parsed.profile || {})
    });
    ['sessions', 'bodyLogs', 'measurements', 'favorites', 'checks', 'myFoods'].forEach(function (key) {
      if (!Array.isArray(next[key])) next[key] = [];
    });
    ['calendar', 'food', 'foodPrefs', 'exerciseNotes'].forEach(function (key) {
      if (!next[key] || typeof next[key] !== 'object' || Array.isArray(next[key])) next[key] = deepClone(DEFAULT_STATE[key]);
    });
    if (!next.prs || typeof next.prs !== 'object') next.prs = {};
    if (!next.program || !Array.isArray(next.program.days) || next.program.days.length === 0) next.program = null;
    delete next.isSample; delete next.scanKey;
    return next;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return deepClone(DEFAULT_STATE);
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return deepClone(DEFAULT_STATE);
    }
  }

  function saveState(state) {
    if (state.isSample) return; // the sample athlete lives in memory only
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      mirrorToIndexedDB(state);
      return true;
    } catch (e) {
      return false; // storage is full; the caller tells the person
    }
  }

  function getExerciseHistory(state, exerciseId) {
    var list = [];
    (state.sessions || []).forEach(function (sess) {
      (sess.exercises || []).forEach(function (ex) {
        if (ex.exerciseId === exerciseId) {
          list.push({ date: sess.completedAt, sets: ex.sets });
        }
      });
    });
    return list;
  }

  var Native = {
    vibrateLight: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibrateLight) root.IronPulseBridge.vibrateLight();
      else if (navigator.vibrate) navigator.vibrate(18);
    },
    vibrateSetDone: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibrateSetDone) root.IronPulseBridge.vibrateSetDone();
      else if (navigator.vibrate) navigator.vibrate([40, 30, 25]);
    },
    vibratePR: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibratePR) root.IronPulseBridge.vibratePR();
      else if (navigator.vibrate) navigator.vibrate([70, 50, 70, 50, 140]);
    },
    vibrateRestEnd: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibrateRestEnd) root.IronPulseBridge.vibrateRestEnd();
      else if (navigator.vibrate) navigator.vibrate([90, 70, 90]);
    },
    scheduleRestAlarm: function (ms, title, body) {
      if (root.IronPulseBridge && root.IronPulseBridge.scheduleRestAlarm) root.IronPulseBridge.scheduleRestAlarm(Math.max(1000, Math.round(ms)), title || 'Rest complete', body || 'Time for your next set.');
    },
    cancelRestAlarm: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.cancelRestAlarm) root.IronPulseBridge.cancelRestAlarm();
    },
    setKeepScreenOn: function (on) {
      if (root.IronPulseBridge && root.IronPulseBridge.setKeepScreenOn) root.IronPulseBridge.setKeepScreenOn(!!on);
    },
    playTone: function (kind) {
      if (root.IronPulseBridge && root.IronPulseBridge.playTone) {
        root.IronPulseBridge.playTone(kind);
      } else {
        try {
          var AudioCtx = root.AudioContext || root.webkitAudioContext;
          if (!AudioCtx) return;
          if (!Native._ctx) Native._ctx = new AudioCtx();
          var osc = Native._ctx.createOscillator();
          var gain = Native._ctx.createGain();
          osc.type = kind === 'pr' ? 'triangle' : 'sine';
          osc.frequency.value = kind === 'pr' ? 880 : kind === 'rest' ? 660 : kind === 'peak' ? 520 : 380;
          gain.gain.value = 0.05;
          osc.connect(gain);
          gain.connect(Native._ctx.destination);
          osc.start();
          osc.stop(Native._ctx.currentTime + (kind === 'pr' ? 0.22 : 0.08));
        } catch (ignored) {}
      }
    },
    updateWidget: function (dayTitle, focus, discipline, readiness, sessionsLabel) {
      if (root.IronPulseBridge && root.IronPulseBridge.updateWidget) {
        try {
          root.IronPulseBridge.updateWidget(
            String(dayTitle || ''),
            String(focus || ''),
            String(discipline || ''),
            String(readiness || '100%'),
            String(sessionsLabel || '0 DONE')
          );
        } catch (ignored) {}
      }
    },
    exportBackup: function (state, name) {
      // Body photos never leave the phone, so a backup carries only their measurements
      var json = JSON.stringify(Object.assign({}, state, { activeWorkout: null }));
      if (root.IronPulseBridge && root.IronPulseBridge.saveBackup) root.IronPulseBridge.saveBackup(json, name);
      return json;
    }
  };

  /* Body photos. On Android they are files in the app's private no-backup folder, so they are never
     copied to a cloud backup. In a browser they sit in their own database on that device. */
  function photoDb(mode, run) {
    return new Promise(function (ok, no) {
      var r = root.indexedDB.open('IronPulsePhotos', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('p'); };
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () { var t = r.result.transaction('p', mode), q = run(t.objectStore('p')); t.oncomplete = function () { r.result.close(); ok(q && q.result); }; t.onerror = t.onabort = function () { r.result.close(); no(t.error); }; };
    });
  }
  var B = root.IronPulseBridge, native = !!(B && B.savePhoto);
  var Photos = {
    save: function (id, dataUrl) {
      if (native) return B.savePhoto(id, dataUrl.split(',')[1]) ? Promise.resolve() : Promise.reject(new Error('full'));
      return photoDb('readwrite', function (s) { return s.put(dataUrl, id); });
    },
    get: function (id) {
      if (id.indexOf('sample:') === 0) return Promise.resolve('img/check-' + id.slice(7) + '.webp');
      if (native) { var b = B.loadPhoto(id); return Promise.resolve(b ? 'data:image/jpeg;base64,' + b : ''); }
      return photoDb('readonly', function (s) { return s.get(id); }).catch(function () { return ''; });
    },
    remove: function (id) { if (native) { B.deletePhoto(id); return Promise.resolve(); } return photoDb('readwrite', function (s) { return s.delete(id); }).catch(function () {}); }
  };

  root.IronPulseDB = {
    Photos: Photos,
    DEFAULT_STATE: DEFAULT_STATE,
    normalizeState: normalizeState,
    loadState: loadState,
    saveState: saveState,
    getExerciseHistory: getExerciseHistory,
    Native: Native
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.IronPulseDB;
})(typeof window !== 'undefined' ? window : globalThis);
