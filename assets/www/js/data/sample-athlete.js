(function (root) {
  'use strict';

  // Fictional athlete used by "Look around with sample data".
  // Built from the real program generator so every screen behaves as it would after eight weeks
  // of training. Nothing here is ever written to storage (see isSample in db.js).

  var isNode = typeof module !== 'undefined' && module.exports;
  function dep(path, name) { return isNode ? require(path) : root[name]; }

  var DAY_MS = 86400000;
  var SESSION_COUNT = 32;
  var DAY_GAPS = [2, 1, 2, 2]; // four sessions spread over seven days

  // Starting working weight and weekly jump, in kg
  var LOADS = {
    barbell_bench: [72.5, 1.6], db_incline_press: [24, 0.5], barbell_row: [60, 1.4], lateral_raise: [8, 0.25],
    triceps_pushdown: [25, 0.6], barbell_squat: [95, 2.5], romanian_deadlift: [80, 2], bulgarian_split_squat: [16, 0.5],
    standing_calf_raise: [60, 1.5], barbell_ohp: [45, 0.9], db_row: [28, 0.6], face_pull: [20, 0.5],
    incline_db_curl: [10, 0.25], hammer_curl: [12, 0.3], conventional_deadlift: [120, 3], lat_pulldown: [55, 1.2],
    cable_fly: [15, 0.4]
  };

  // Weeks of progress behind each training week: real lifters stall and take a lighter week
  var PROGRESS = [0, 1.2, 1.8, 3.2, 1.4, 4.3, 5.1, 6.6];

  // Small deterministic generator so the sample looks the same on every visit
  function seeded(seed) {
    var s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  function roundLoad(kg, id) {
    var step = /^(barbell|conventional|romanian)/.test(id) ? 2.5 : 1;
    return Math.round(kg / step) * step;
  }

  function dateKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function buildSampleState(defaults, nowTs) {
    var Builder = dep('../engine/program-builder.js', 'IronPulseProgram');
    var Prog = dep('../engine/progression.js', 'IronPulseProgression');
    var Data = dep('./exercises.js', 'IronPulseData');
    var now = nowTs || Date.now();
    var rand = seeded(1914);

    var state = JSON.parse(JSON.stringify(defaults));
    state.isSample = true;
    state.onboarded = true;
    Object.assign(state.profile, {
      name: 'Sample Athlete', sex: 'male', age: 24, heightCm: 175, weightKg: 74, unit: 'kg',
      discipline: 'powerbuilding', experience: 'intermediate', equipment: 'gym', daysPerWeek: 4, sessionMinutes: 60
    });
    state.program = Builder.generateProgram(state.profile);
    state.favorites = ['barbell_squat', 'conventional_deadlift', 'pullup'];

    var stamps = [now - 20 * 3600000];
    for (var g = 1; g < SESSION_COUNT; g++) stamps.unshift(stamps[0] - DAY_GAPS[g % DAY_GAPS.length] * DAY_MS);

    stamps.forEach(function (ts, i) {
      if (i === 9 || i === 18) return; // two missed sessions
      var day = state.program.days[(i + 1) % state.program.days.length];
      var week = Math.floor(i / 4);
      var sets = 0;
      var volume = 0;

      var exercises = day.exercises.map(function (item) {
        var ex = Data.EXERCISE_MAP[item.exerciseId];
        var load = LOADS[ex.id];
        var weight = load ? roundLoad(load[0] + load[1] * PROGRESS[week], ex.id) : 0;
        var top = ex.bodyweight ? Math.min(item.repRange[1] + 2, item.repRange[0] + Math.floor(week / 2)) : item.repRange[1];
        var logged = [];
        for (var s = 0; s < item.sets; s++) {
          var reps = Math.max(item.repRange[0], top - (s > 1 ? 1 : 0) - (rand() > 0.72 ? 1 : 0));
          logged.push({ warmup: false, weight: weight, reps: reps, rir: '1-2', done: true, isPR: false });
          sets++;
          volume += (weight > 0 ? weight : state.profile.weightKg * 0.65) * reps;
          var score = weight > 0 ? Prog.epley1RM(weight, reps) : reps;
          var prev = state.prs[ex.id];
          if (score > (prev ? (weight > 0 ? prev.e1rm : prev.reps) : 0)) {
            state.prs[ex.id] = { weight: weight, reps: reps, e1rm: Prog.epley1RM(weight, reps), date: ts };
          }
        }
        return { exerciseId: ex.id, repRange: item.repRange, rest: item.rest, tempo: item.tempo, sets: logged };
      });

      state.sessions.push({
        id: 'sample_' + i, title: day.title, completedAt: ts, durationSec: Math.round((52 + rand() * 14) * 60),
        completedSets: sets, totalVolumeKg: Math.round(volume), exercises: exercises
      });
    });

    for (var w = 8; w >= 0; w--) {
      var key = dateKey(now - w * 7 * DAY_MS);
      var t = 8 - w;
      state.bodyLogs.push({ date: key, weightKg: Math.round((71.6 + t * 0.3 + (rand() - 0.5) * 0.3) * 10) / 10 });
      if (w % 2 === 0) {
        state.measurements.push({
          date: key, chestCm: 98 + t * 0.35, armsCm: 35 + t * 0.15, forearmsCm: 29 + t * 0.08,
          waistCm: 79 - t * 0.1, thighsCm: 56 + t * 0.25
        });
      }
    }
    state.measurements.forEach(function (m) {
      Object.keys(m).forEach(function (k) { if (k !== 'date') m[k] = Math.round(m[k] * 10) / 10; });
    });
    state.profile.weightKg = state.bodyLogs[state.bodyLogs.length - 1].weightKg;
    state.selectedDayIndex = 1;
    state.hydration = { date: dateKey(now), waterCups: 4, creatineTaken: true };
    return state;
  }

  var exported = { buildSampleState: buildSampleState };
  if (isNode) module.exports = exported;
  else root.IronPulseSample = exported;
})(typeof window !== 'undefined' ? window : globalThis);
