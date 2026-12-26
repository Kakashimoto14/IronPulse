(function (root) {
  'use strict';
  // Fictional athlete for "Look around first". Built with the real planner and coach, so every screen
  // behaves as it would after twelve weeks of use. Never written to storage (see saveState in db.js).
  var node = typeof module !== 'undefined' && module.exports, dep = function (p, n) { return node ? require(p) : root[n]; };
  var DAY = 864e5, WEEKS = 12;
  // Rough first-week weights in kg; the coach decides everything after that
  var START = { barbell_bench: 67.5, barbell_squat: 95, conventional_deadlift: 120, barbell_ohp: 42.5, barbell_row: 60, romanian_deadlift: 80, lat_pulldown: 55 };

  function seeded(s) { return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

  function buildSampleState(defaults, now) {
    var Data = dep('./exercises.js', 'IronPulseData'), Coach = dep('../engine/coach.js', 'IronPulseCoach'), F = dep('../engine/nutrition.js', 'IronPulseNutrition');
    now = now || Date.now(); var rnd = seeded(1914), s = JSON.parse(JSON.stringify(defaults)), key = Coach.dayKey;
    s.isSample = s.onboarded = true;
    Object.assign(s.profile, { name: 'Sample', sex: 'male', age: 24, heightCm: 175, weightKg: 72, unit: 'kg', goal: 'muscle', experience: 'intermediate', gear: Data.GEAR_PRESETS.gym.items.slice(), sessionMinutes: 60, focus: [], jointSafeguards: [] });
    // Trains yesterday, today and two more days, whatever day it is, so today always has a session
    var wd = new Date(now).getDay(); s.profile.weekdays = [wd, (wd + 6) % 7, (wd + 2) % 7, (wd + 4) % 7].sort(); s.profile.daysPerWeek = 4;
    s.profile = Coach.normalizeProfile(s.profile); s.program = Coach.buildProgram(s.profile, now - WEEKS * 7 * DAY);
    s.program.blockStart = now - WEEKS * 7 * DAY;

    for (var d = WEEKS * 7; d >= 1; d--) {
      var at = new Date(now - d * DAY); at.setHours(18, 10, 0, 0); at = at.getTime();
      if (s.profile.weekdays.indexOf(new Date(at).getDay()) === -1 || d === 30 || d === 44) continue; // two missed sessions
      s._now = at;
      var idx = s.selectedDayIndex, day = Coach.adapt(s.program.days[idx], s.profile, Coach.blockWeek(s), {}), sets = 0, vol = 0, prs = [];
      var ex = day.exercises.map(function (it) {
        var e = Data.EXERCISE_MAP[it.exerciseId], t = Coach.target(s, it), first = !Coach.history(s, e.id).length, w = first && START[e.id] || t.weight, best = null, out = [];
        for (var i = 0; i < it.sets; i++) {
          var r = Math.max(1, t.reps - (i > 1 && rnd() > 0.93 ? 1 : 0)), set = { warmup: false, weight: w, reps: r, rir: rnd() > 0.35 ? 2 : 1, done: true, isPR: false };
          out.push(set); sets++; if (e.load !== 'time') vol += (w * (e.load === 'pair' ? 2 : 1) + (e.load === 'body' ? s.profile.weightKg * 0.65 : 0)) * r;
          var sc = w > 0 ? Coach.e1rm(w, r) : r, had = s.prs[e.id];
          if (sc > (had ? (w > 0 ? had.e1rm : had.reps) : 0)) { if (had) best = set; s.prs[e.id] = { weight: w, reps: r, e1rm: Coach.e1rm(w, r), date: at }; }
        }
        if (best) { best.isPR = true; prs.push({ id: e.id, name: e.name, weight: best.weight, reps: best.reps }); }
        return { exerciseId: e.id, repRange: it.repRange, rest: it.rest, light: !!it.lighter, sets: out };
      });
      s.sessions.push({ id: 'sample' + d, title: day.title, completedAt: at, durationSec: Math.round((50 + rnd() * 14) * 60), completedSets: sets, totalVolumeKg: Math.round(vol), exercises: ex, prs: prs });
      s.selectedDayIndex = (idx + 1) % s.program.days.length;
    }
    delete s._now;

    for (var w = WEEKS; w >= 0; w--) { var i = WEEKS - w; s.bodyLogs.push({ date: key(now - w * 7 * DAY), weightKg: Math.round((69.8 + i * 0.24 + (rnd() - 0.5) * 0.4) * 10) / 10 }); if (w % 5 === 0) s.measurements.push({ date: key(now - w * 7 * DAY), chestCm: 97 + i * 0.3, armsCm: 34.5 + i * 0.12, waistCm: 79 - i * 0.05, thighsCm: 55 + i * 0.2 }); }
    s.measurements.forEach(function (m) { Object.keys(m).forEach(function (k) { if (k !== 'date') m[k] = Math.round(m[k] * 10) / 10; }); });
    s.profile.weightKg = s.bodyLogs[s.bodyLogs.length - 1].weightKg;

    // Two example body checks. The "photos" are the 3D figure, never a person
    function shots(tag, k) { var o = {}; [['front', { shoulders: 0.262 * k, chest: 0.182 * k, waist: 0.158, hips: 0.196, thighs: 0.099 * k }], ['side', { chest: 0.139 * k, waist: 0.117 }], ['back', { shoulders: 0.262 * k }]].forEach(function (v) { o[v[0]] = { photo: 'sample:' + v[0] + '-' + tag, w: 540, h: 960, box: { top: 0.1, bottom: 0.94, cx: 0.5 }, m: v[1] }; }); return o; }
    s.checks = [{ id: 's1', at: now - 56 * DAY, weightKg: s.bodyLogs[WEEKS - 8].weightKg, shots: shots('a', 1) }, { id: 's2', at: now - DAY, weightKg: s.profile.weightKg, shots: shots('b', 1.058) }];

    var PLATES = [[['u20038', 1], ['u09040', 1], ['u01129', 2], ['u01077', 1]], [['u20045', 1.5], ['dchicken_adobo', 1], ['u09040', 1]], [['u20045', 1], ['u15262', 1.5], ['dpinakbet', 1]], [['u14066', 1], ['u09040', 1], ['u16098', 1]]];
    for (var n = 6; n >= 0; n--) { var l = s.food[key(now - n * DAY)] = []; PLATES.forEach(function (p, m) { if (!n && m > 1) return; p.forEach(function (x) { var f = F.FOOD_MAP[x[0]]; if (!f) return; var g = Math.round(f.portions[0].g * (x[1] + (n ? Math.round(rnd() * 2) * 0.25 : 0))); l.push(Object.assign({ id: f.id, name: f.name, grams: g, meal: m }, f.dish ? { est: 1 } : {}, F.amounts(f.per, g))); }); }); }
    s.hydration = { date: key(now), waterCups: 4 }; s.foodPrefs = { lifestyle: 'feet', aim: null };
    return s;
  }
  var api = { buildSampleState: buildSampleState };
  if (node) module.exports = api; else root.IronPulseSample = api;
})(typeof window !== 'undefined' ? window : globalThis);
