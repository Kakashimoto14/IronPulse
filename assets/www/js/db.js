(function (root) {
  'use strict';

  var STORAGE_KEY = 'ironpulse_v1_state';
  var CORRUPT_KEY = 'ironpulse_corrupt_snapshot';
  var IDB_NAME = 'IronPulseOfflineDB';
  var IDB_STORE = 'snapshots';
  var SCHEMA_VERSION = 5;
  var APP_VERSION = '3.5.5';

  var DEFAULT_STATE = {
    schemaVersion: SCHEMA_VERSION,
    onboarded: false,
    profile: {
      name: '', sex: 'male', age: 20, heightCm: 170, weightKg: 65, unit: 'kg',
      experience: 'beginner', sessionMinutes: 60, daysPerWeek: 3,
      recoveryMode: 'standard', jointSafeguards: [], priorities: []
    },
    program: null,
    selectedDayIndex: 0,
    calendar: {},
    sessions: [],
    activeWorkout: null,
    prs: {},
    favorites: [],
    bodyLogs: [],
    measurements: [],
    checks: [],
    food: {},
    myFoods: [],
    foodPrefs: { lifestyle: 'sitting', aim: null },
    hydration: { date: '', waterCups: 0 },
    readinessLogs: {},     // { 'yyyy-mm-dd': { sleepHrs, sleepQ, soreness, fatigue, stress, pain, note } }
    coachPrefs: { secondaryWeight: 0.5, blockType: 'accumulation', blockWeeks: 5 },
    groceryList: [],       // [ { name, qty, done } ]
    mealPlan: null,
    customExercises: [],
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

  function hasMeaningfulData(st) {
    if (!st || typeof st !== 'object') return false;
    return !!(st.onboarded || st.program || (Array.isArray(st.sessions) && st.sessions.length > 0)
      || (Array.isArray(st.bodyLogs) && st.bodyLogs.length > 0)
      || (st.food && Object.keys(st.food).length > 0)
      || (Array.isArray(st.measurements) && st.measurements.length > 0));
  }

  // Deterministic FNV-1a 32-bit hex checksum for backup integrity verification
  function checksum(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function openIdb(cb) {
    try {
      if (!root.indexedDB) return cb(null);
      var req = root.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function (e) { cb(e.target.result); };
      req.onerror = function () { cb(null); };
    } catch (ignored) { cb(null); }
  }

  function mirrorToIndexedDB(state, allowEmpty) {
    if (!allowEmpty && !hasMeaningfulData(state)) return;
    openIdb(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var store = tx.objectStore(IDB_STORE);
        var clean = deepClone(state);
        delete clean._needsRecovery;
        delete clean._corruptRecovered;
        var prevReq = store.get('latest');
        prevReq.onsuccess = function () {
          try {
            if (prevReq.result && hasMeaningfulData(prevReq.result)) {
              store.put(prevReq.result, 'previous_good');
            }
            store.put(clean, 'latest');
          } catch (ignored) {}
        };
        tx.oncomplete = function () { try { db.close(); } catch (ignored) {} };
        tx.onerror = tx.onabort = function () { try { db.close(); } catch (ignored) {} };
      } catch (ignored) { try { db.close(); } catch (e2) {} }
    });
  }

  function clearIndexedDB() {
    openIdb(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var store = tx.objectStore(IDB_STORE);
        store.delete('latest');
        store.delete('previous_good');
        tx.oncomplete = function () { try { db.close(); } catch (ignored) {} };
      } catch (ignored) { try { db.close(); } catch (e2) {} }
    });
  }

  function recoverFromIndexedDB(cb) {
    openIdb(function (db) {
      if (!db) return cb && cb(null);
      try {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var store = tx.objectStore(IDB_STORE);
        var rLatest = store.get('latest');
        var rPrev = store.get('previous_good');
        tx.oncomplete = function () {
          try { db.close(); } catch (ignored) {}
          var candidate = hasMeaningfulData(rLatest.result) ? rLatest.result : hasMeaningfulData(rPrev.result) ? rPrev.result : null;
          if (!candidate) return cb && cb(null);
          var restored = normalizeState(candidate);
          try { root.localStorage.setItem(STORAGE_KEY, JSON.stringify(restored)); } catch (ignored) {}
          if (cb) cb(restored);
        };
        tx.onerror = tx.onabort = function () { try { db.close(); } catch (ignored) {} if (cb) cb(null); };
      } catch (ignored) {
        try { db.close(); } catch (e2) {}
        if (cb) cb(null);
      }
    });
  }

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== 'object') parsed = {};
    var base = deepClone(DEFAULT_STATE);
    var next = Object.assign(base, parsed, {
      schemaVersion: SCHEMA_VERSION,
      profile: Object.assign(deepClone(DEFAULT_STATE.profile), parsed.profile || {}),
      coachPrefs: Object.assign(deepClone(DEFAULT_STATE.coachPrefs), parsed.coachPrefs || {})
    });
    ['sessions', 'bodyLogs', 'measurements', 'favorites', 'checks', 'myFoods', 'groceryList', 'customExercises'].forEach(function (key) {
      if (!Array.isArray(next[key])) next[key] = [];
    });
    ['calendar', 'food', 'foodPrefs', 'exerciseNotes', 'readinessLogs'].forEach(function (key) {
      if (!next[key] || typeof next[key] !== 'object' || Array.isArray(next[key])) next[key] = deepClone(DEFAULT_STATE[key]);
    });
    if (!next.prs || typeof next.prs !== 'object') next.prs = {};
    if (!next.hydration || typeof next.hydration !== 'object') next.hydration = deepClone(DEFAULT_STATE.hydration);
    if (!next.program || !Array.isArray(next.program.days) || next.program.days.length === 0) next.program = null;
    if (!Array.isArray(next.profile.priorities)) next.profile.priorities = [];
    if (typeof next.coachPrefs.secondaryWeight !== 'number' || !isFinite(next.coachPrefs.secondaryWeight)) next.coachPrefs.secondaryWeight = 0.5;
    next.coachPrefs.secondaryWeight = Math.max(0, Math.min(1, next.coachPrefs.secondaryWeight));
    delete next.isSample;
    delete next.scanKey;
    delete next._needsRecovery;
    delete next._corruptRecovered;
    return next;
  }

  function loadState() {
    try {
      var raw = root.localStorage ? root.localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) {
        var fresh = deepClone(DEFAULT_STATE);
        fresh._needsRecovery = true;
        return fresh;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid root state');
      return normalizeState(parsed);
    } catch (e) {
      try {
        if (root.localStorage) {
          var bad = root.localStorage.getItem(STORAGE_KEY);
          if (bad) root.localStorage.setItem(CORRUPT_KEY, bad.slice(0, 200000));
        }
      } catch (ignored) {}
      var fallback = deepClone(DEFAULT_STATE);
      fallback._needsRecovery = true;
      fallback._corruptRecovered = true;
      return fallback;
    }
  }

  function saveState(state) {
    if (!state || state.isSample) return;
    try {
      var clean = Object.assign({}, state, { schemaVersion: SCHEMA_VERSION });
      delete clean._needsRecovery;
      delete clean._corruptRecovered;
      var raw = JSON.stringify(clean);
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, raw);
      mirrorToIndexedDB(clean, false);
      return true;
    } catch (e) {
      return false;
    }
  }

  function parseBackup(text) {
    if (!text || typeof text !== 'string') return { ok: false, error: 'Backup text is empty.' };
    var parsed = null;
    try { parsed = JSON.parse(text.trim()); } catch (e) { return { ok: false, error: 'Backup is not valid JSON.' }; }
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Backup format is invalid.' };

    var warning = '';
    var payload = parsed;
    if (parsed.ironpulseBackup && parsed.data && typeof parsed.data === 'object') {
      var expected = checksum(JSON.stringify(parsed.data));
      if (parsed.checksum && parsed.checksum !== expected) {
        warning = 'Backup checksum mismatch (file may have been edited manually).';
      }
      payload = parsed.data;
    }

    if (!payload.profile || !Array.isArray(payload.sessions)) {
      return { ok: false, error: 'That file is not an IronPulse backup.' };
    }
    var state = normalizeState(payload);
    state.onboarded = !!state.program || state.sessions.length > 0;
    var summary = {
      sessions: state.sessions.length,
      customFoods: state.myFoods.length,
      measurements: state.measurements.length,
      checks: state.checks.length,
      notes: Object.keys(state.exerciseNotes || {}).length,
      schemaVersion: payload.schemaVersion || 1
    };
    return { ok: true, state: state, summary: summary, warning: warning };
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
      else if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(18);
    },
    vibrateSetDone: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibrateSetDone) root.IronPulseBridge.vibrateSetDone();
      else if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([40, 30, 25]);
    },
    vibratePR: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibratePR) root.IronPulseBridge.vibratePR();
      else if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([70, 50, 70, 50, 140]);
    },
    vibrateRestEnd: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.vibrateRestEnd) root.IronPulseBridge.vibrateRestEnd();
      else if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([90, 70, 90]);
    },
    scheduleRestAlarm: function (ms, title, body) {
      if (root.IronPulseBridge && root.IronPulseBridge.scheduleRestAlarm) {
        return root.IronPulseBridge.scheduleRestAlarm(Math.max(1000, Math.round(ms)), title || 'Rest complete', body || 'Time for your next set.');
      }
      return 'web';
    },
    cancelRestAlarm: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.cancelRestAlarm) root.IronPulseBridge.cancelRestAlarm();
    },
    getNotificationPermissionStatus: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.getNotificationPermissionStatus) return root.IronPulseBridge.getNotificationPermissionStatus();
      return 'web';
    },
    requestNotificationPermission: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.requestNotificationPermission) root.IronPulseBridge.requestNotificationPermission();
    },
    canScheduleExactAlarms: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.canScheduleExactAlarms) return !!root.IronPulseBridge.canScheduleExactAlarms();
      return true;
    },
    openExactAlarmSettings: function () {
      if (root.IronPulseBridge && root.IronPulseBridge.openExactAlarmSettings) root.IronPulseBridge.openExactAlarmSettings();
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
      var clean = deepClone(Object.assign({}, state, { activeWorkout: null, schemaVersion: SCHEMA_VERSION }));
      delete clean._needsRecovery;
      delete clean._corruptRecovered;
      var payloadStr = JSON.stringify(clean);
      var envelope = {
        ironpulseBackup: true,
        appVersion: APP_VERSION,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        checksum: checksum(payloadStr),
        data: clean
      };
      var json = JSON.stringify(envelope);
      if (root.IronPulseBridge && root.IronPulseBridge.saveBackup) root.IronPulseBridge.saveBackup(json, name);
      return json;
    }
  };

  function photoDb(mode, run) {
    return new Promise(function (ok, no) {
      var r = root.indexedDB.open('IronPulsePhotos', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('p'); };
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () {
        var t = r.result.transaction('p', mode), q = run(t.objectStore('p'));
        t.oncomplete = function () { r.result.close(); ok(q && q.result); };
        t.onerror = t.onabort = function () { r.result.close(); no(t.error); };
      };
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
    SCHEMA_VERSION: SCHEMA_VERSION,
    Photos: Photos,
    DEFAULT_STATE: DEFAULT_STATE,
    normalizeState: normalizeState,
    loadState: loadState,
    saveState: saveState,
    recoverFromIndexedDB: recoverFromIndexedDB,
    clearIndexedDB: clearIndexedDB,
    parseBackup: parseBackup,
    checksum: checksum,
    hasMeaningfulData: hasMeaningfulData,
    getExerciseHistory: getExerciseHistory,
    Native: Native
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.IronPulseDB;
})(typeof window !== 'undefined' ? window : globalThis);
