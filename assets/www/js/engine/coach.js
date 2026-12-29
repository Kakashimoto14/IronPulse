(function (root) {
  'use strict';
  /* Plans training. Everything here is plain arithmetic on the profile and the log,
     so the app can always say why it chose something. */

  var node = typeof module !== 'undefined' && module.exports;
  var D = node ? require('../data/exercises.js') : root.IronPulseData;
  var MAP = D.EXERCISE_MAP;

  var GOALS = {
    muscle:          { name: 'Hypertrophy',            line: 'Balanced bodybuilding volume trained 1-2 reps from failure.', main: [6, 10],  iso: [10, 15], rest: [150, 75],  vol: 1.0 },
    strength:        { name: 'Strength',               line: 'Heavier compound lifts with longer rests.',                   main: [3, 6],   iso: [8, 12],  rest: [180, 90],  vol: 0.8 },
    lean:            { name: 'Fat loss, keep muscle',  line: 'Preserve strength and muscle with managed fatigue.',          main: [6, 10],  iso: [10, 15], rest: [120, 60],  vol: 0.85 },
    lean_bulk:       { name: 'Lean bulking',           line: 'Progressive overload and steady hypertrophy accumulation.',   main: [6, 12],  iso: [10, 15], rest: [150, 75],  vol: 1.05 },
    maintenance:     { name: 'Maintenance',            line: 'Hold muscle and strength with efficient minimum volume.',     main: [6, 10],  iso: [10, 15], rest: [120, 60],  vol: 0.65 },
    general_fitness: { name: 'General fitness',        line: 'Well-rounded strength, mobility and everyday energy.',        main: [8, 12],  iso: [10, 15], rest: [120, 60],  vol: 0.8 },
    physique:        { name: 'Physique specialization',line: 'Extra weekly work for chosen priority muscle groups.',        main: [6, 12],  iso: [10, 16], rest: [135, 60],  vol: 1.05 },
    athletic:        { name: 'Athletic performance',   line: 'Power, single-leg work and conditioning.',                    main: [4, 8],   iso: [8, 12],  rest: [150, 60],  vol: 0.75 },
    calisthenics:    { name: 'Calisthenics',           line: 'Pull-ups, dips and progressive bodyweight control.',          main: [5, 12],  iso: [8, 15],  rest: [150, 75],  vol: 0.85 },
    armwrestling:    { name: 'Arm wrestling',          line: 'Pronation, cupping, rising, back pressure & tendon care.',    main: [5, 8],   iso: [10, 15], rest: [150, 90],  vol: 0.8 }
  };
  // Goals saved by earlier versions
  var OLD_GOALS = { strength: 'strength', mass: 'muscle', aesthetics: 'muscle', powerbuilding: 'strength', armwrestling: 'armwrestling', calisthenics: 'calisthenics', athletic: 'athletic', combat: 'athletic' };
  var OLD_GEAR = { hybrid: 'gym', gym: 'gym', dumbbell: 'dumbbell', calisthenics: 'calisthenics', armwrestling: 'gym' };

  var SPLITS = {
    auto:        { name: 'Auto-selected for my days' },
    full:        { name: 'Full body' },
    upper_lower: { name: 'Upper / Lower' },
    ppl:         { name: 'Push / Pull / Legs' },
    arnold:      { name: 'Arnold (Chest-Back / Delts-Arms / Legs)' },
    bro:         { name: 'Body-part split' },
    torso_limbs: { name: 'Torso / Limbs' },
    ul_spec:     { name: 'Upper / Lower + Specialization' }
  };
  var EXPERIENCE = {
    beginner:     { name: 'Beginner',           line: 'Under 6 months lifting or returning after a long break.', lvl: 1, baseVol: 8 },
    novice:       { name: 'Novice',             line: '6 to 12 months of consistent training.',                   lvl: 2, baseVol: 9.5 },
    intermediate: { name: 'Intermediate',       line: '1 to 3 years of progressive training.',                    lvl: 2, baseVol: 11 },
    advanced:     { name: 'Advanced',           line: '3+ years with solid technique and recovery awareness.',    lvl: 3, baseVol: 13.5 },
    elite:        { name: 'Highly experienced', line: '5+ years; fine-tuned volume and specialization blocks.',   lvl: 3, baseVol: 15 }
  };
  var BLOCK_TYPES = {
    accumulation:   { name: 'Volume accumulation', note: 'Gradually build productive sets across 4-5 weeks.' },
    intensification:{ name: 'Intensification',     note: 'Slightly heavier loads and lower reps while holding volume.' },
    specialization: { name: 'Specialization',      note: 'Prioritize 1-2 focus muscles while others hold maintenance.' },
    maintenance:    { name: 'Maintenance',         note: 'Keep strength and size with minimal fatigue.' },
    deload:         { name: 'Deload',              note: 'Reduced sets and ~15% lighter loads to clear fatigue.' },
    return:         { name: 'Return to training',  note: 'Conservative ramp-up after a break.' }
  };

  // The muscles a week is balanced around
  var GROUPS = {
    chest: ['Chest', ['mid_chest', 'upper_chest']], back: ['Back', ['lats', 'rhomboids']], shoulders: ['Shoulders', ['side_delts', 'front_delts', 'rear_delts']],
    arms: ['Arms', ['biceps', 'triceps']], legs: ['Quads', ['quads']], hams: ['Hamstrings', ['hamstrings']], glutes: ['Glutes', ['glutes']], calves: ['Calves', ['calves']], core: ['Core', ['abs', 'obliques']]
  };
  Object.keys(GROUPS).forEach(function (k) { GROUPS[k] = { id: k, name: GROUPS[k][0], muscles: GROUPS[k][1] }; });

  // Slots are in order of importance. The day is cut from the end when time is short.
  var DAYS = {
    fullA: ['Full body A', 'Squat, press, row', ['squat', 'hpush', 'hpull', 'hinge', 'side_delt', 'core', 'biceps']],
    fullB: ['Full body B', 'Hinge, pull, overhead', ['hinge', 'vpull', 'vpush', 'lunge', 'triceps', 'core', 'calf']],
    fullC: ['Full body C', 'Incline, legs, back', ['squat', 'incline', 'vpull', 'glute', 'rear_delt', 'biceps', 'core']],
    upperA: ['Upper A', 'Chest and back first', ['hpush', 'hpull', 'vpush', 'vpull', 'side_delt', 'biceps', 'triceps']],
    lowerA: ['Lower A', 'Squat first', ['squat', 'hinge', 'lunge', 'calf', 'core', 'ham_iso']],
    upperB: ['Upper B', 'Pulling and incline first', ['vpull', 'incline', 'hpull', 'side_delt', 'triceps', 'biceps', 'rear_delt']],
    lowerB: ['Lower B', 'Hinge first', ['hinge', 'squat', 'glute', 'quad_iso', 'calf', 'core']],
    pushA: ['Push', 'Chest, shoulders, triceps', ['hpush', 'vpush', 'incline', 'side_delt', 'triceps', 'chest_iso']],
    pullA: ['Pull', 'Back and biceps', ['vpull', 'hpull', 'rear_delt', 'biceps', 'lat_iso', 'biceps']],
    legsA: ['Legs', 'Quads, hamstrings, calves', ['squat', 'hinge', 'lunge', 'ham_iso', 'calf', 'core']],
    pushB: ['Push B', 'Shoulders and upper chest', ['vpush', 'incline', 'dip', 'side_delt', 'triceps', 'chest_iso']],
    pullB: ['Pull B', 'Rows and arms', ['hpull', 'vpull', 'trap', 'biceps', 'rear_delt', 'lat_iso']],
    legsB: ['Legs B', 'Hips and hamstrings', ['hinge', 'squat', 'glute', 'quad_iso', 'calf', 'core']],
    power: ['Power', 'Jumps, throws, single leg', ['power', 'lunge', 'power', 'hpull', 'conditioning', 'core']],
    engine: ['Upper power', 'Press, pull, conditioning', ['vpush', 'vpull', 'power', 'hpush', 'conditioning', 'core']],
    chestBack: ['Chest & Back', 'Antagonist upper torso', ['hpush', 'vpull', 'incline', 'hpull', 'chest_iso', 'lat_iso']],
    deltsArms: ['Shoulders & Arms', 'Delts, biceps, triceps', ['vpush', 'side_delt', 'biceps', 'triceps', 'rear_delt', 'biceps']],
    torsoA: ['Torso', 'Chest, back, shoulders', ['hpush', 'hpull', 'vpush', 'vpull', 'chest_iso', 'rear_delt']],
    limbsA: ['Limbs', 'Legs and arms', ['squat', 'hinge', 'biceps', 'triceps', 'calf', 'core']],
    chestDay: ['Chest & Core', 'Pressing and pec isolation', ['hpush', 'incline', 'dip', 'chest_iso', 'core']],
    backDay: ['Back & Rear Delts', 'Vertical and horizontal pulls', ['vpull', 'hpull', 'lat_iso', 'trap', 'rear_delt']],
    armsDay: ['Shoulders & Arms', 'Delts, biceps, triceps, forearms', ['vpush', 'side_delt', 'biceps', 'triceps', 'grip']],
    specDay: ['Specialization', 'Priority muscle focus', ['incline', 'vpull', 'side_delt', 'biceps', 'triceps', 'calf']],
    tableA: ['Table A', 'Pronation, rising and back pressure', ['aw', 'aw', 'vpull', 'biceps', 'grip', 'core']],
    tableB: ['Table B', 'Cupping, supination and side pressure', ['aw', 'aw', 'hpull', 'hpush', 'aw', 'core']]
  };

  function layout(goal, split, n) {
    if (goal === 'armwrestling') return [['tableA', 'fullA'], ['tableA', 'fullB', 'tableB'], ['tableA', 'lowerA', 'tableB', 'upperA'], ['tableA', 'lowerA', 'upperA', 'tableB', 'lowerB'], ['tableA', 'lowerA', 'upperA', 'tableB', 'lowerB', 'upperB']][n - 2];
    if (goal === 'athletic') return [['fullA', 'power'], ['power', 'engine', 'fullB'], ['power', 'upperA', 'lowerA', 'engine'], ['power', 'upperA', 'lowerA', 'engine', 'fullC'], ['power', 'upperA', 'lowerA', 'engine', 'upperB', 'lowerB']][n - 2];
    if (split === 'full') return ['fullA', 'fullB', 'fullC', 'fullA', 'fullB', 'fullC'].slice(0, n);
    if (split === 'upper_lower') return ['upperA', 'lowerA', 'upperB', 'lowerB', 'upperA', 'lowerA'].slice(0, n);
    if (split === 'ppl') return ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'].slice(0, n);
    if (split === 'arnold') return ['chestBack', 'deltsArms', 'legsA', 'chestBack', 'deltsArms', 'legsB'].slice(0, n);
    if (split === 'bro') return ['chestDay', 'backDay', 'legsA', 'armsDay', 'upperB', 'legsB'].slice(0, n);
    if (split === 'torso_limbs') return ['torsoA', 'limbsA', 'torsoA', 'limbsA', 'torsoA', 'limbsA'].slice(0, n);
    if (split === 'ul_spec') return ['upperA', 'lowerA', 'specDay', 'upperB', 'lowerB', 'specDay'].slice(0, n);
    return [['fullA', 'fullB'], ['fullA', 'fullB', 'fullC'], ['upperA', 'lowerA', 'upperB', 'lowerB'], ['upperA', 'lowerA', 'pushA', 'pullA', 'legsB'], ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB']][n - 2];
  }

  // When nothing in a slot fits the equipment, try these
  var FALLBACK = {
    incline: ['hpush'], dip: ['hpush', 'triceps'], vpush: ['side_delt', 'hpush'], vpull: ['lat_iso', 'hpull'], hpull: ['vpull', 'hinge_iso'], hinge: ['glute', 'hinge_iso'],
    glute: ['hinge'], ham_iso: ['glute', 'hinge'], quad_iso: ['lunge', 'squat'], side_delt: ['vpush'], rear_delt: ['hpull'], chest_iso: ['hpush'], lat_iso: ['hpull'],
    trap: ['rear_delt'], biceps: ['vpull'], triceps: ['hpush'], lunge: ['squat'], squat: ['lunge'], power: ['conditioning', 'squat'], conditioning: ['core'], grip: ['vpull', 'core'], aw: ['grip', 'biceps'], calf: ['core']
  };
  var LEVEL = { beginner: 1, novice: 2, intermediate: 2, advanced: 3, elite: 3 };

  function normalizeProfile(p) {
    p = Object.assign({}, p);
    if (!GOALS[p.goal]) p.goal = OLD_GOALS[p.discipline] || 'muscle';
    if (!Array.isArray(p.gear)) p.gear = D.GEAR_PRESETS[OLD_GEAR[p.equipment] || 'gym'].items.concat(p.discipline === 'armwrestling' ? ['table'] : []);
    var n = Math.min(6, Math.max(2, Number(p.daysPerWeek) || 4));
    if (!Array.isArray(p.weekdays) || p.weekdays.length < 2) p.weekdays = [[1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6]][n - 2];
    p.weekdays = p.weekdays.slice().sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); }).slice(0, 6);
    p.daysPerWeek = p.weekdays.length;
    if (!Array.isArray(p.focus)) p.focus = ({ chest: ['chest'], back_lats: ['back'], shoulders: ['shoulders'], arms_forearms: ['arms'], legs_glutes: ['glutes'], core: ['core'] })[p.priorityMuscle] || [];
    if (!SPLITS[p.split]) p.split = ({ full_body: 'full', upper_lower: 'upper_lower', ppl: 'ppl' })[p.splitStyle] || 'auto';
    if (!Array.isArray(p.jointSafeguards)) p.jointSafeguards = [];
    if (!Array.isArray(p.avoid)) p.avoid = [];
    p.jointSafeguards = p.jointSafeguards.map(function (j) { return ({ shoulder: 'shoulders', elbow: 'elbows', knee: 'knees', back: 'lower_back', lowerback: 'lower_back' })[j] || j; });
    p.sessionMinutes = Math.min(120, Math.max(20, Number(p.sessionMinutes) || 60));
    if (!LEVEL[p.experience]) p.experience = 'intermediate';
    return p;
  }

  function fits(ex, p) {
    return p.avoid.indexOf(ex.id) === -1 && D.has(ex, p.gear) && ex.level <= LEVEL[p.experience];
  }
  function score(ex, slot, p, used) {
    var s = 10;
    if (ex.joints.some(function (j) { return p.jointSafeguards.indexOf(j) !== -1; })) s -= 9;
    if (used.week[ex.id]) s -= 5 * used.week[ex.id];
    if (p.goal === 'strength' && ex.load === 'bar') s += 3;
    if (p.goal === 'calisthenics') s += ex.load === 'body' ? 6 : 0;
    else if (ex.load === 'body') s -= ex.id === 'pullup' || ex.id === 'chinup' || ex.id === 'weighted_dip' || ['core', 'power', 'calf'].indexOf(slot) !== -1 ? 0 : 3;
    if (slot === 'calf' && ex.id === 'calf_raise_body' && D.has(MAP.standing_calf_raise, p.gear)) s -= 3;
    if (p.goal === 'muscle' && (ex.load === 'stack' || ex.load === 'pair')) s += 1;
    if (p.goal === 'muscle' && ex.load === 'bar' && ex.category === 'compound') s += 1.5;
    if (p.experience === 'beginner') s += ex.level === 1 ? 2 : -2; else s += ex.level * 0.8;
    // The free-weight staples lead a session
    if (['barbell_bench', 'barbell_squat', 'romanian_deadlift', 'barbell_ohp', 'barbell_row', 'pullup', 'lat_pulldown', 'lateral_raise', 'hip_thrust'].indexOf(ex.id) !== -1) s += 1;
    if (['front_squat', 'sumo_deadlift', 'bodyweight_pistol'].indexOf(ex.id) !== -1) s -= 2;
    p.focus.forEach(function (g) { if (GROUPS[g] && GROUPS[g].muscles.indexOf(ex.primary[0]) !== -1) s += 1; });
    return s;
  }
  function pick(slot, p, used) {
    var slots = [slot].concat(FALLBACK[slot] || []);
    // Joint-safe first, anything that fits the equipment second
    for (var pass = 0; pass < 2; pass++) for (var i = 0; i < slots.length; i++) {
      var best = null, bs = -1e9;
      D.EXERCISES.forEach(function (ex) {
        if (ex.pattern !== slots[i] || used.day[ex.id] || !fits(ex, p)) return;
        if (!pass && ex.joints.some(function (j) { return p.jointSafeguards.indexOf(j) !== -1; })) return;
        var s = score(ex, slots[i], p, used);
        if (s > bs) { bs = s; best = ex; }
      });
      if (best) return best;
    }
    return null;
  }

  function prescribe(ex, p, lead) {
    var g = GOALS[p.goal], main = ex.category === 'compound';
    var reps = ex.load === 'time' ? [20, 45] : (main ? g.main : g.iso).slice();
    if (ex.pattern === 'power') reps = [4, 8];
    if (ex.pattern === 'core' && ex.load !== 'time') reps = [8, 15];
    if (ex.pattern === 'calf') reps = [10, 15];
    if (ex.pattern === 'aw') reps = [8, 15];
    if (ex.load === 'body' && ex.level === 1 && main) reps = [8, 20];
    if (main && !lead && p.goal === 'strength') reps = [5, 8];
    if (main && reps[0] < 6 && ['pair', 'single', 'stack'].indexOf(ex.load) !== -1 && ex.pattern !== 'power' && ex.pattern !== 'aw') reps = [6, 10];
    var sets = p.experience === 'beginner' ? (main ? 3 : 2) : main ? (lead && p.goal === 'strength' ? 4 : 3) : 2;
    return { exerciseId: ex.id, sets: sets, repRange: reps, rest: main ? (lead ? g.rest[0] : Math.round(g.rest[0] * 0.8 / 15) * 15) : g.rest[1] };
  }

  function minutes(items) {
    var s = 300; // warm-up and setting up
    items.forEach(function (it) {
      var ex = MAP[it.exerciseId] || {}, work = ex.load === 'time' ? it.repRange[1] : (it.repRange[0] + it.repRange[1]) / 2 * 3.2;
      s += it.sets * (work + it.rest) + 45;
    });
    return Math.round(s / 60);
  }

  // Configurable direct + fractional indirect working sets (evidence-informed estimate, not a lab measurement)
  function volume(days, opts) {
    var v = {}, secW = opts && typeof opts.secondaryWeight === 'number' ? opts.secondaryWeight : 0.5;
    Object.keys(GROUPS).forEach(function (g) { v[g] = 0; });
    (days || []).forEach(function (d) { (d.exercises || []).forEach(function (it) {
      var ex = MAP[it.exerciseId]; if (!ex) return;
      var sets = it.sets != null && !Array.isArray(it.sets) ? it.sets : (it.sets || []).filter(function (s) { return s.done && !s.warmup; }).length;
      Object.keys(GROUPS).forEach(function (g) {
        var m = GROUPS[g].muscles;
        if (ex.primary.some(function (x) { return m.indexOf(x) !== -1; })) v[g] += sets;
        else if (ex.secondary.some(function (x) { return m.indexOf(x) !== -1; })) v[g] += sets * secW;
      });
    }); });
    Object.keys(v).forEach(function (g) { v[g] = Math.round(v[g] * 10) / 10; });
    return v;
  }
  function volumeBreakdown(days, opts) {
    var out = {}, secW = opts && typeof opts.secondaryWeight === 'number' ? opts.secondaryWeight : 0.5;
    Object.keys(GROUPS).forEach(function (g) { out[g] = { direct: 0, indirect: 0, effective: 0, freq: 0 }; });
    (days || []).forEach(function (d) {
      var hit = {};
      (d.exercises || []).forEach(function (it) {
        var ex = MAP[it.exerciseId]; if (!ex) return;
        var sets = it.sets != null && !Array.isArray(it.sets) ? it.sets : (it.sets || []).filter(function (s) { return s.done && !s.warmup; }).length;
        Object.keys(GROUPS).forEach(function (g) {
          var m = GROUPS[g].muscles;
          if (ex.primary.some(function (x) { return m.indexOf(x) !== -1; })) { out[g].direct += sets; hit[g] = 1; }
          else if (ex.secondary.some(function (x) { return m.indexOf(x) !== -1; })) { out[g].indirect += sets; hit[g] = 1; }
        });
      });
      Object.keys(hit).forEach(function (g) { out[g].freq += 1; });
    });
    Object.keys(out).forEach(function (g) {
      out[g].effective = Math.round((out[g].direct + out[g].indirect * secW) * 10) / 10;
    });
    return out;
  }
  function subMuscleVolume(days, opts) {
    var out = {}, secW = opts && typeof opts.secondaryWeight === 'number' ? opts.secondaryWeight : 0.5;
    (days || []).forEach(function (d) { (d.exercises || []).forEach(function (it) {
      var ex = MAP[it.exerciseId]; if (!ex) return;
      var sets = it.sets != null && !Array.isArray(it.sets) ? it.sets : (it.sets || []).filter(function (s) { return s.done && !s.warmup; }).length;
      (ex.subMuscles || ex.primary || []).forEach(function (sm) { out[sm] = Math.round(((out[sm] || 0) + sets) * 10) / 10; });
      (ex.secondary || []).forEach(function (m) { out[m] = Math.round(((out[m] || 0) + sets * secW) * 10) / 10; });
    }); });
    return out;
  }
  function targets(p) {
    p = normalizeProfile(p);
    var expBase = (EXPERIENCE[p.experience] && EXPERIENCE[p.experience].baseVol) || 11;
    var base = expBase * GOALS[p.goal].vol, t = {};
    if (p.recoveryMode === 'shift') base *= 0.85;
    base *= Math.min(1, 0.55 + p.sessionMinutes * p.daysPerWeek / 400);
    Object.keys(GROUPS).forEach(function (g) {
      var k = { calves: 0.6, core: 0.7, hams: 0.8, glutes: 0.9 }[g] || 1;
      t[g] = Math.round(base * k * (p.focus.indexOf(g) !== -1 ? 1.35 : 1));
    });
    return t;
  }
  // Configurable minimum / productive / high-volume caution bands (ranges, never universal absolutes)
  function volumeBands(p) {
    var t = targets(p), out = {};
    Object.keys(t).forEach(function (g) {
      var mid = t[g];
      out[g] = {
        min: Math.max(3, Math.round(mid * 0.55)),
        productiveLo: Math.max(4, Math.round(mid * 0.8)),
        productiveHi: Math.round(mid * 1.25),
        caution: Math.max(18, Math.round(mid * 1.65))
      };
    });
    return out;
  }

  var FILL = { chest: ['chest_iso', 'hpush'], back: ['hpull', 'lat_iso', 'vpull'], shoulders: ['side_delt', 'rear_delt'], arms: ['biceps', 'triceps'], legs: ['quad_iso', 'squat', 'lunge'], hams: ['ham_iso', 'hinge'], glutes: ['glute', 'lunge'], calves: ['calf'], core: ['core'] };

  function buildProgram(profile, now) {
    var p = normalizeProfile(profile), used = { week: {}, day: {} }, keys = layout(p.goal, p.split, p.daysPerWeek), seen = {};
    var days = keys.map(function (key, di) {
      var t = DAYS[key], list = [];
      used.day = {};
      t[2].forEach(function (slot) {
        var ex = pick(slot, p, used); if (!ex) return;
        used.day[ex.id] = 1; used.week[ex.id] = (used.week[ex.id] || 0) + 1;
        list.push(prescribe(ex, p, list.length === 0));
      });
      // Fit the time: drop from the end, never below three lifts, then take sets off
      while (minutes(list) > p.sessionMinutes + 3 && list.length > 3) used.week[list.pop().exerciseId]--;
      while (minutes(list) > p.sessionMinutes + 3) {
        var big = list.reduce(function (a, b) { return b.sets > a.sets || (b.sets === a.sets && b.rest > a.rest) ? b : a; });
        if (big.sets > 2) big.sets--; else if (big.rest > 60) list.forEach(function (it) { it.rest = Math.max(60, it.rest - 15); }); else break;
      }
      seen[key] = (seen[key] || 0) + 1;
      return { id: 'd' + (di + 1), title: t[0] + (seen[key] > 1 ? ' ' + seen[key] : ''), focus: t[1], kind: key, exercises: list };
    });

    // Without a bar or weights a pull day comes out empty, so train the whole body every time instead
    if (p.split !== 'full' && days.some(function (d) { return d.exercises.length < 2; })) return buildProgram(Object.assign({}, profile, { split: 'full' }), now);

    // Give spare minutes to whichever muscle group is furthest below its weekly target
    var goal = targets(p);
    for (var guard = 0; guard < 60; guard++) {
      var v = volume(days);
      var short = Object.keys(GROUPS).filter(function (g) { return v[g] < goal[g] - 1; }).sort(function (a, b) { return v[a] / goal[a] - v[b] / goal[b]; });
      var changed = false;
      for (var si = 0; si < short.length && !changed; si++) {
        var g = short[si], m = GROUPS[g].muscles, options = [];
        days.forEach(function (d) { d.exercises.forEach(function (it, i) {
          var ex = MAP[it.exerciseId];
          if (it.sets < (i === 0 ? 5 : 4) && ex.primary.some(function (x) { return m.indexOf(x) !== -1; })) options.push({ d: d, it: it, room: p.sessionMinutes - minutes(d.exercises) });
        }); });
        options.sort(function (a, b) { return a.it.sets - b.it.sets || b.room - a.room; });
        options = options.filter(function (o) { return o.room >= 2; });
        if (options.length) { options[0].it.sets++; changed = true; break; }
        var roomy = days.filter(function (d) { return p.sessionMinutes - minutes(d.exercises) >= 6 && d.exercises.length < 8 && relevant(d.kind, g); })
          .sort(function (a, b) { return minutes(a.exercises) - minutes(b.exercises); })[0];
        if (roomy) {
          used.day = {}; roomy.exercises.forEach(function (it) { used.day[it.exerciseId] = 1; });
          for (var f = 0; f < FILL[g].length && !changed; f++) {
            var add = pick(FILL[g][f], p, used);
            if (add && add.primary.some(function (x) { return m.indexOf(x) !== -1; })) {
              var pr = prescribe(add, p, false); pr.sets = 2;
              roomy.exercises.push(pr); used.week[add.id] = (used.week[add.id] || 0) + 1; changed = true;
            }
          }
        }
      }
      if (!changed) break;
    }
    return { v: 4, goal: p.goal, split: p.split, createdAt: now || Date.now(), blockStart: now || Date.now(), days: days };
  }
  function relevant(kind, g) {
    if (/^(full|power|engine|table)/.test(kind)) return true;
    var upper = ['chest', 'back', 'shoulders', 'arms'].indexOf(g) !== -1;
    if (g === 'core') return true;
    if (/^upper/.test(kind)) return upper;
    if (/^push/.test(kind)) return g === 'chest' || g === 'shoulders' || g === 'arms';
    if (/^pull/.test(kind)) return g === 'back' || g === 'arms' || g === 'shoulders';
    return !upper;
  }

  /* ---------- the training block: four building weeks, one easy week ---------- */
  var WEEKS = [
    { name: 'Find your weights', rir: 3, sets: 0, note: 'Stop with about three reps left. Learn what each weight feels like.' },
    { name: 'Build', rir: 2, sets: 0, note: 'Stop with two reps left and add a rep or a little weight.' },
    { name: 'Push', rir: 2, sets: 1, note: 'One extra set on your first two lifts.' },
    { name: 'Peak', rir: 1, sets: 1, note: 'Your hardest week. Stop with one rep left.' },
    { name: 'Easy week', rir: 4, sets: -1, note: 'Fewer sets and lighter weights, so the work of the last month can show.' }
  ];
  function sessionsInBlock(state) {
    var start = state.program ? state.program.blockStart || state.program.createdAt || 0 : 0;
    return state.sessions.filter(function (s) { return s.completedAt >= start && !s.extra; }).length + (state.program && state.program.ahead || 0);
  }
  // Weeks advance with sessions done, not with the calendar, so a missed week costs nothing
  function blockWeek(state) {
    if (!state.program) return 0;
    return Math.floor(sessionsInBlock(state) / state.program.days.length) % WEEKS.length;
  }

  /* Today's version of a planned day.
     opts: { minutes, energy: 'low'|'normal'|'high', sore: [joints], gear: [items] } */
  function adapt(day, profile, week, opts) {
    var p = normalizeProfile(profile), o = opts || {}, W = WEEKS[week || 0], changes = [];
    var gear = o.gear || p.gear, sore = o.sore || [];
    var items = day.exercises.map(function (it, i) {
      it = Object.assign({}, it, { repRange: it.repRange.slice() });
      if (W.sets > 0 && i < 2 && it.sets < 6) it.sets += 1;
      if (W.sets < 0) it.sets = Math.max(1, Math.round(it.sets * 0.6));
      it.rir = W.rir;
      if (W.sets < 0) it.lighter = 0.85;
      return it;
    });
    var usedIds = {};
    items.forEach(function (it) { usedIds[it.exerciseId] = 1; });
    items = items.filter(function (it) {
      var ex = MAP[it.exerciseId]; if (!ex) return false;
      var hurts = ex.joints.some(function (j) { return sore.indexOf(j) !== -1; }), missing = !D.has(ex, gear);
      if (!hurts && !missing) return true;
      var alt = D.alternatives(ex.id, gear).filter(function (a) { return !usedIds[a.id] && a.level <= LEVEL[p.experience] && p.avoid.indexOf(a.id) === -1 && !a.joints.some(function (j) { return sore.indexOf(j) !== -1; }); })[0];
      if (!alt) { changes.push('Left out ' + ex.name); return false; }
      changes.push(alt.name + ' instead of ' + ex.name);
      usedIds[alt.id] = 1;
      var np = prescribe(alt, p, false);
      it.exerciseId = alt.id; it.repRange = np.repRange; it.rest = np.rest;
      return true;
    });
    if (o.energy === 'low') { items.forEach(function (it) { it.sets = Math.max(1, it.sets - 1); it.rir = Math.min(4, it.rir + 1); }); changes.push('One set fewer per lift, and stop a rep earlier'); }
    if (o.energy === 'high' && W.sets >= 0 && items[0]) { items[0].sets = Math.min(6, items[0].sets + 1); changes.push('One extra set on ' + MAP[items[0].exerciseId].name); }
    if (o.minutes && minutes(items) > o.minutes) {
      while (minutes(items) > o.minutes && items.length > 3) changes.push('Left out ' + MAP[items.pop().exerciseId].name);
      while (minutes(items) > o.minutes) {
        var most = items.reduce(function (a, b) { return b.sets > a.sets ? b : a; });
        if (most.sets > 2) most.sets--;
        else if (items.some(function (it) { return it.rest > 60; })) items.forEach(function (it) { it.rest = Math.max(60, it.rest - 15); });
        else if (items.length > 2) changes.push('Left out ' + MAP[items.pop().exerciseId].name);
        else break;
      }
      changes.push('Trimmed to about ' + minutes(items) + ' minutes');
    }
    return { id: day.id, title: day.title, focus: day.focus, exercises: items, changes: changes };
  }

  /* ---------- calendar ----------
     The plan is a queue. Training days take the next session from it, so moving or missing a day
     never loses a session. state.calendar = { 'yyyy-mm-dd': true | false } holds one-off changes. */
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function trains(state, t) {
    var k = dayKey(t), c = state.calendar || {};
    return k in c ? c[k] : normalizeProfile(state.profile).weekdays.indexOf(new Date(t).getDay()) !== -1;
  }
  function schedule(state, fromTs, count, now) {
    var out = [], n = state.program ? state.program.days.length : 0, next = state.selectedDayIndex || 0, today = dayKey(now);
    var done = {}; state.sessions.forEach(function (s) { var k = dayKey(s.completedAt); (done[k] = done[k] || []).push(s); });
    var d = new Date(fromTs); d.setHours(12, 0, 0, 0);
    // Count sessions waiting between today and the start of the window
    var probe = new Date(now); probe.setHours(12, 0, 0, 0);
    while (dayKey(probe) < dayKey(d)) { if (!done[dayKey(probe)] && trains(state, probe)) next++; probe.setDate(probe.getDate() + 1); }
    for (var i = 0; i < count; i++) {
      var k = dayKey(d), row = { key: k, date: new Date(d), today: k === today, done: done[k] || [], dayIndex: null };
      if (n && k >= today && !row.done.length && trains(state, d)) row.dayIndex = next++ % n;
      row.missed = k < today && !row.done.length && trains(state, d) && !!state.program && d.getTime() > (state.program.createdAt || 0);
      out.push(row); d.setDate(d.getDate() + 1);
    }
    return out;
  }
  function weekStart(now) { var d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); }

  /* ---------- weights ---------- */
  function e1rm(w, r) { w = Number(w) || 0; r = Number(r) || 0; return w <= 0 || r <= 0 ? 0 : r === 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10; }
  function rirOf(s) { return s.rir == null ? 2 : typeof s.rir === 'number' ? s.rir : s.rir === '0' ? 0 : s.rir === '1-2' ? 1.5 : 3; }
  function step(ex) { return D.LOADS[ex.load].step; }
  function roundTo(w, ex) { var s = step(ex); return Math.max(D.LOADS[ex.load].min, Math.round(w / s) * s); }
  // Cautious first guesses, as a share of bodyweight for ten easy reps
  var START = {
    barbell_bench: .45, barbell_incline: .36, db_bench: .16, db_incline_press: .14, chest_press_machine: .4, cable_fly: .1, db_fly: .07, barbell_ohp: .28, db_shoulder_press: .11, lateral_raise: .05, rear_delt_fly: .045, face_pull: .16, db_shrug: .2,
    lat_pulldown: .5, straight_arm_pulldown: .2, barbell_row: .42, db_row: .2, cable_row: .45, chest_supported_row: .14, barbell_squat: .6, front_squat: .45, goblet_squat: .2, leg_press: 1, bulgarian_split_squat: .08, reverse_lunge: .1, step_up: .1,
    leg_extension: .35, romanian_deadlift: .55, db_rdl: .2, conventional_deadlift: .75, sumo_deadlift: .75, leg_curl: .28, hip_thrust: .7, standing_calf_raise: .15, seated_calf_raise: .15, barbell_curl: .25, incline_db_curl: .08, hammer_curl: .1, triceps_pushdown: .22,
    overhead_extension: .14, skullcrusher: .22, kb_swing: .2, medball_slam: .08, rotational_punch: .12, cable_crunch: .3, russian_twist: .06
  };
  function firstWeight(ex, p) {
    if (ex.load === 'body' || ex.load === 'time') return 0;
    var k = START[ex.id] || .1;
    k *= p.sex === 'female' ? .65 : 1;
    k *= { beginner: .75, novice: .88, intermediate: 1, advanced: 1.25, elite: 1.4 }[p.experience] || 1;
    return roundTo(k * Math.min(100, p.weightKg || 65), ex);
  }
  function history(state, id) {
    var out = [];
    state.sessions.forEach(function (s) { (s.exercises || []).forEach(function (e) {
      if (e.exerciseId !== id) return;
      var sets = (e.sets || []).filter(function (x) { return x.done && !x.warmup; });
      if (sets.length) out.push({ date: s.completedAt, sets: sets, repRange: e.repRange, light: !!e.light });
    }); });
    return out;
  }
  function best(sets, ex) {
    return sets.reduce(function (b, s) { var v = s.weight > 0 ? e1rm(s.weight, s.reps) : 0, bv = b ? (b.weight > 0 ? e1rm(b.weight, b.reps) : 0) : -1; return !b || v > bv || (v === bv && s.reps > b.reps) ? s : b; }, null);
  }

  // No better set and no more reps in the last n sessions. A change in weight starts the count again
  function stalled(h, n, ex) {
    if (h.length < n + 1) return false;
    function sum(x) { var b = best(x.sets, ex), at = x.sets.filter(function (s) { return s.weight >= b.weight - .01; }); return { w: b.weight, one: e1rm(b.weight, b.reps), reps: at.reduce(function (t, s) { return t + s.reps; }, 0) / at.length }; }
    var ref = sum(h[h.length - n - 1]);
    return ref.w > 0 && h.slice(-n).every(function (x) { var b = sum(x); return b.w >= ref.w * .97 && b.w <= ref.w + .01 && b.one <= ref.one && b.reps <= ref.reps + .2; });
  }

  /* What to lift next time: add reps up to the top of the range, then weight. Reps left in the tank decide how fast. */
  function target(state, it) {
    var ex = MAP[it.exerciseId], p = normalizeProfile(state.profile), all = history(state, ex.id), h = all.filter(function (x) { return !x.light; }), lo = it.repRange[0], hi = it.repRange[1];
    var goalRir = it.rir == null ? 2 : it.rir, time = ex.load === 'time', r;
    if (!h.length) h = all; // easy weeks do not set the next weight, unless they are all there is
    if (!h.length) r = { weight: firstWeight(ex, p), reps: lo, tag: 'First time', why: ex.load === 'body' || time ? 'Do as many clean ' + (time ? 'seconds' : 'reps') + ' as you can while leaving ' + goalRir + ' in reserve.' : 'A careful starting guess from your bodyweight. Change it if it feels wrong.' };
    else {
      var last = h[h.length - 1].sets, w = Math.max.apply(null, last.map(function (s) { return Number(s.weight) || 0; }));
      var top = last.filter(function (s) { return (Number(s.weight) || 0) >= w - 0.01; }), low = Math.min.apply(null, top.map(function (s) { return s.reps; }));
      var left = last.reduce(function (a, s) { return a + rirOf(s); }, 0) / last.length;
      var stuck = stalled(h, 3, ex);
      var days = (state._now || Date.now()) - all[all.length - 1].date;
      if (days > 21 * 864e5 && w > 0) r = { weight: roundTo(w * .9, ex), reps: lo, tag: 'Ease back in', why: 'It has been ' + Math.round(days / 864e5) + ' days. Start about 10% lighter.' };
      else if (stuck) r = { weight: roundTo(w * .9, ex), reps: Math.min(hi, lo + 2), tag: 'Reset', why: 'No progress in three sessions. Drop about 10%, build back up, or swap the lift.' };
      else if (low >= hi && left >= .75) {
        if (time) r = { weight: w, reps: hi + 5, tag: '5 seconds more', why: 'You held the full time on every set.' };
        else if (ex.load === 'body' && w === 0) r = { weight: 0, reps: hi + 1, tag: 'One more rep', why: 'You reached the top of the range. Add a rep, add weight, or pick a harder variation.' };
        else { var jump = step(ex) * (left >= 3 && ex.load === 'bar' ? 2 : 1); r = { weight: roundTo(w + jump, ex), reps: lo, tag: 'Go heavier', why: 'You hit ' + hi + ' reps on every set last time.' }; }
      }
      else if (low < lo && left < 1) r = { weight: ex.load === 'body' ? w : roundTo(w * .95, ex), reps: lo, tag: 'A little lighter', why: 'Last time ended at failure below ' + lo + ' reps.' };
      else if (left >= 3.5 && low >= lo && w > 0) r = { weight: roundTo(w + step(ex), ex), reps: Math.max(lo, low - 1), tag: 'Go heavier', why: 'Last time felt easy.' };
      else r = { weight: w, reps: Math.min(hi, Math.max(lo, low + 1)), tag: 'One more rep', why: 'Same weight, one more clean ' + (time ? 'second' : 'rep') + ' per set until you reach ' + hi + '.' };
    }
    if (it.lighter && r.weight > 0) { r = { weight: roundTo(r.weight * it.lighter, ex), reps: r.reps, tag: 'Easy week', why: 'About 15% lighter than usual. Leave the gym feeling fresh.' }; }
    return r;
  }

  // After a set: should the next one change?
  function nextSet(ex, set, goalRir, range) {
    if (!set.done || set.rir == null || set.weight <= 0 || ex.load === 'time' || ex.load === 'body') return null;
    var off = rirOf(set) - goalRir;
    if (off >= 2 && set.reps >= range[0]) return { weight: roundTo(set.weight * (off >= 3 ? 1.05 : 1.025) + step(ex) * .5, ex), say: 'That was easy. Go up for the next set.' };
    if (off <= -1.5 || set.reps < range[0]) return { weight: roundTo(set.weight * .93, ex), say: 'That was close to your limit. Take a little off.' };
    return null;
  }

  function warmups(w, ex) {
    if (ex.load === 'time') return [];
    if (ex.load === 'body') return [{ weight: 0, reps: 5 }];
    if (w <= D.LOADS[ex.load].min * 1.5) return [{ weight: roundTo(w * .5, ex), reps: 10 }];
    return (w >= 60 ? [[.4, 8], [.6, 5], [.8, 3]] : [[.5, 8], [.75, 4]]).map(function (x) { return { weight: roundTo(w * x[0], ex), reps: x[1] }; });
  }

  // 0 fresh to 1 just trained, per muscle
  function fatigue(sessions, now, slow) {
    var out = {}, hours = slow ? 76 : 60;
    (sessions || []).forEach(function (s) {
      var age = (now - s.completedAt) / 36e5; if (age < 0 || age > hours) return;
      var k = 1 - age / hours;
      (s.exercises || []).forEach(function (it) {
        var ex = MAP[it.exerciseId]; if (!ex) return;
        var n = (it.sets || []).filter(function (x) { return x.done && !x.warmup; }).length;
        ex.primary.forEach(function (m) { out[m] = Math.min(1, (out[m] || 0) + n * .15 * k); });
        ex.secondary.forEach(function (m) { out[m] = Math.min(1, (out[m] || 0) + n * .07 * k); });
      });
    });
    return out;
  }

  // Things worth telling the person about their plan, most useful first
  function advice(state, now) {
    var out = [], p = normalizeProfile(state.profile), week = blockWeek(state);
    var recent = state.sessions.filter(function (s) { return now - s.completedAt < 10 * 864e5; });
    var hard = 0, all = 0;
    recent.forEach(function (s) { s.exercises.forEach(function (e) { e.sets.forEach(function (x) { if (x.done && !x.warmup) { all++; if (rirOf(x) === 0) hard++; } }); }); });
    if (all >= 40 && hard / all > .45 && week !== 4) out.push({ id: 'ease', title: 'Take the easy week early', text: Math.round(hard / all * 100) + '% of your recent sets went to failure. A lighter week now will help more than another hard one.' });
    var stalls = {};
    if (state.program) state.program.days.forEach(function (d) { d.exercises.forEach(function (it) {
      if (stalls[it.exerciseId]) return; stalls[it.exerciseId] = 1;
      var h = history(state, it.exerciseId).filter(function (x) { return !x.light; }), ex = MAP[it.exerciseId];
      if (ex && stalled(h, 4, ex)) {
        var alt = D.alternatives(it.exerciseId, p.gear).filter(function (a) { return a.pattern === ex.pattern; })[0];
        if (alt) out.push({ id: 'swap', from: ex.id, to: alt.id, title: ex.name + ' is stuck', text: 'Four sessions without a better set. Try ' + alt.name + ' for a few weeks.' });
      }
    }); });
    var lastTs = state.sessions.length ? state.sessions[state.sessions.length - 1].completedAt : 0;
    if (lastTs && now - lastTs > 10 * 864e5) out.push({ id: 'back', title: 'Welcome back', text: 'Your plan waited for you. Weights start a little lighter today.' });
    return out;
  }

  function tier(sex, bw, one, type) {
    var f = sex === 'female', T = { press: f ? [.45, .7, .95, 1.2] : [.75, 1.1, 1.45, 1.8], squat: f ? [.75, 1.15, 1.5, 1.9] : [1.1, 1.55, 2, 2.5], hinge: f ? [.95, 1.35, 1.75, 2.15] : [1.35, 1.85, 2.35, 2.85] }[type];
    var r = (one || 0) / Math.max(40, bw || 65), l = 0; while (l < 4 && r >= T[l]) l++;
    var N = ['Starting', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
    return { name: N[l], level: l, ratio: r, progress: l === 4 ? 1 : (r - (l ? T[l - 1] : 0)) / (T[l] - (l ? T[l - 1] : 0)), next: l === 4 ? null : N[l + 1], nextKg: l === 4 ? null : Math.ceil(T[l] * Math.max(40, bw || 65) * 2) / 2 };
  }

  // Plans made by earlier versions keep their lifts and get the new fields
  function upgradeProgram(state, now) {
    var pr = state.program; if (!pr || pr.v === 4) return;
    pr.v = 4; pr.goal = normalizeProfile(state.profile).goal; pr.createdAt = pr.generatedAt || now; pr.blockStart = now;
    pr.days = pr.days.map(function (d, i) {
      return { id: 'd' + (i + 1), title: d.title, focus: d.focus || '', kind: 'custom', exercises: (d.exercises || []).filter(function (e) { return MAP[e.exerciseId]; }).map(function (e) { return { exerciseId: e.exerciseId, sets: e.sets || 3, repRange: MAP[e.exerciseId].load === 'time' ? [20, 45] : e.repRange || [8, 12], rest: e.rest || 90 }; }) };
    }).filter(function (d) { return d.exercises.length; });
    if (!pr.days.length) state.program = null;
  }


  /* ---------- Readiness & Recovery Intelligence (honest estimates, never medical diagnoses) ---------- */
  function readiness(state, now) {
    now = now || Date.now();
    var p = normalizeProfile(state.profile || {});
    var f = fatigue(state.sessions || [], now, p.recoveryMode === 'shift');
    var k = dayKey(now);
    var log = (state.readinessLogs && state.readinessLogs[k]) || null;
    var vals = Object.keys(f).map(function (m) { return f[m]; });
    var avgFatigue = vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : 0;

    var score = Math.round((1 - avgFatigue * 0.45) * 100);
    if (log) {
      if (log.sleepHrs != null) score += log.sleepHrs >= 7.5 ? 5 : log.sleepHrs < 6 ? -18 : -6;
      if (log.soreness != null) score -= (log.soreness - 1) * 4;
      if (log.fatigue != null) score -= (log.fatigue - 1) * 5;
      if (log.stress != null) score -= (log.stress - 1) * 3;
    }
    score = Math.max(15, Math.min(100, Math.round(score)));
    var label = score >= 80 ? 'High' : score >= 60 ? 'Moderate' : 'Low';
    var painWarning = log && log.pain
      ? 'You flagged pain or sharp discomfort today. Avoid loading the painful movement, reduce range/intensity, and consult a healthcare professional if pain persists.'
      : '';
    return {
      score: score,
      label: label,
      estimatedMuscleFatigue: f,
      soreness: log ? log.soreness : null,
      sleepHrs: log ? log.sleepHrs : null,
      hasCheckin: !!log,
      painWarning: painWarning,
      disclaimer: 'Estimated from recent volume, RIR, elapsed time, and optional check-ins — not a direct physiological measurement.'
    };
  }

  /* ---------- Transparent Data-Grounded Smart Coach Q&A ---------- */
  function askCoach(state, topic, now, foodApi) {
    now = now || Date.now();
    var p = normalizeProfile(state.profile || {});
    var secW = state.coachPrefs && typeof state.coachPrefs.secondaryWeight === 'number' ? state.coachPrefs.secondaryWeight : 0.5;
    var rdy = readiness(state, now);
    var pr = state.program;

    if (topic === 'today') {
      var row = schedule(state, now, 1, now)[0];
      if (!pr) return { title: 'What should I train today?', recommendation: 'Build a training plan first.', data: 'No active program found.', reasoning: 'IronPulse schedules sessions from your plan queue.', confidence: 'High (direct app state)', action: { do: 'setup', label: 'Build my plan' } };
      if (row.dayIndex == null) {
        return { title: 'What should I train today?', recommendation: 'Scheduled rest day — focus on sleep, protein, and light movement.', data: 'General readiness estimate: ' + rdy.score + '/100 (' + rdy.label + ').', reasoning: 'Rest days clear local and systemic fatigue so your next session progresses cleanly.', confidence: 'Moderate (plan + readiness estimate)', action: { do: 'chooseDay', label: 'Train anyway' } };
      }
      var d = pr.days[row.dayIndex % pr.days.length];
      var recText = rdy.painWarning ? 'Modify or skip painful lifts in ' + d.title + '.' : rdy.score < 55 ? 'Train ' + d.title + ' with Low Energy adjustment (-1 set per lift).' : 'Complete ' + d.title + ' as planned (' + minutes(d.exercises) + ' min).';
      return { title: 'What should I train today?', recommendation: recText, data: 'Next in queue: ' + d.title + ' (' + d.exercises.length + ' lifts). Readiness estimate: ' + rdy.score + '/100.', reasoning: rdy.painWarning || 'Queue scheduling ensures missed days are never skipped and muscle balance stays intact.', confidence: rdy.hasCheckin ? 'Moderate (plan + today check-in)' : 'Estimate (plan + session history)', action: { do: 'start', label: 'Start ' + d.title } };
    }

    if (topic === 'volume' || topic === 'undertrained' || topic === 'high_volume') {
      if (!pr) return { title: 'Weekly volume distribution', recommendation: 'Create a program to analyze weekly set distribution.', data: 'No active plan.', reasoning: 'Volume bands compare planned direct + fractional indirect sets against your level.', confidence: 'High', action: { do: 'setup', label: 'Build my plan' } };
      var vb = volumeBreakdown(pr.days, { secondaryWeight: secW }), bands = volumeBands(p);
      var low = [], high = [];
      Object.keys(vb).forEach(function (g) {
        if (vb[g].effective < bands[g].min) low.push(GROUPS[g].name + ' (' + vb[g].effective + ' sets)');
        if (vb[g].effective > bands[g].caution) high.push(GROUPS[g].name + ' (' + vb[g].effective + ' sets)');
      });
      var rec = low.length ? 'Consider adding 2-3 direct sets for: ' + low.join(', ') + '.' : high.length ? 'Watch recovery on high-volume areas: ' + high.join(', ') + '.' : 'Your weekly volume sits inside productive ranges across all muscle groups.';
      return { title: 'Weekly volume balance', recommendation: rec, data: 'Indirect credit: ' + secW + 'x. ' + (low.length ? 'Below min: ' + low.length + ' groups. ' : '') + (high.length ? 'Above caution: ' + high.length + ' groups.' : 'No excessive-volume warnings.'), reasoning: 'Estimated effective sets combine direct working sets (1.0x) and indirect helper sets (' + secW + 'x). Individual recoverable volume varies.', confidence: 'Estimate (configurable heuristic)', action: { do: 'tab', arg: 'plan', label: 'View Plan Balance' } };
    }

    if (topic === 'progression') {
      var recent = (state.sessions || []).slice(-10);
      if (recent.length < 2) return { title: 'Am I progressing?', recommendation: 'Log at least 2-3 sessions to establish a real trend.', data: (state.sessions || []).length + ' session(s) logged so far.', reasoning: 'Single sessions fluctuate with sleep and hydration; multi-session trends are reliable.', confidence: 'Low (insufficient history)', action: { do: 'tab', arg: 'progress', label: 'Open Progress' } };
      var prs = recent.reduce(function (n, s) { return n + (s.prs ? s.prs.length : 0); }, 0);
      var adv = advice(state, now);
      var recP = adv.length ? adv[0].title + ': ' + adv[0].text : prs > 0 ? 'Solid momentum — keep applying double progression (reps first, then load).' : 'Steady execution. Push 1 clean rep closer to the top of your rep range next session.';
      return { title: 'Am I progressing?', recommendation: recP, data: recent.length + ' recent sessions, ' + prs + ' PR(s) logged.', reasoning: 'IronPulse tracks full working-set consistency, RIR, and stalls across sessions rather than chasing single-set ego lifts.', confidence: 'Moderate (logged sessions)', action: { do: 'tab', arg: 'progress', label: 'Inspect Strength Curves' } };
    }

    if (topic === 'nutrition' && foodApi) {
      var eaten = foodApi.total((state.food && state.food[dayKey(now)]) || []), aim = foodApi.targets(state, now);
      var pGap = Math.max(0, Math.round(aim.p - eaten.p)), kLeft = Math.round(aim.kcal - eaten.kcal);
      var picks = foodApi.ideas({ p: pGap, kcal: Math.max(0, kLeft) });
      var recN = pGap <= 10 ? 'Protein target is nearly met for today.' : picks.length ? 'Close your ' + pGap + ' g protein gap with ' + picks.map(function (x) { return x.f.name; }).join(', ') + '.' : 'Aim for a lean protein serving (chicken breast, bangus, eggs, or tokwa) to close the ' + pGap + ' g gap.';
      return { title: 'What should I eat today?', recommendation: recN, data: Math.round(eaten.kcal) + ' / ' + aim.kcal + ' kcal eaten; ' + Math.round(eaten.p) + ' / ' + aim.p + ' g protein.', reasoning: aim.fromLog ? 'Target adapted from your recent 2-4 week calorie and weight trend.' : 'Target estimated via Mifflin-St Jeor and bodyweight-scaled protein range.', confidence: aim.fromLog ? 'Moderate (log-adapted)' : 'Estimate (formula-based)', action: { do: 'tab', arg: 'food', label: 'Open Food Log' } };
    }

    return { title: 'Program & recovery check', recommendation: p.goal === 'armwrestling' ? 'Keep elbow/wrist tendon loading progressive and reserve maximal table pulls for rested days.' : 'Stay consistent with your planned days and log RIR honestly on working sets.', data: 'Goal: ' + GOALS[p.goal].name + ', Level: ' + (EXPERIENCE[p.experience] ? EXPERIENCE[p.experience].name : p.experience) + ', Readiness: ' + rdy.score + '/100.', reasoning: 'Consistency and controlled fatigue beat frequent program hopping.', confidence: 'Moderate', action: { do: 'tab', arg: 'plan', label: 'Review Plan' } };
  }

  var api = { GOALS: GOALS, SPLITS: SPLITS, EXPERIENCE: EXPERIENCE, BLOCK_TYPES: BLOCK_TYPES, GROUPS: GROUPS, WEEKS: WEEKS, volumeBreakdown: volumeBreakdown, subMuscleVolume: subMuscleVolume, volumeBands: volumeBands, readiness: readiness, askCoach: askCoach, normalizeProfile: normalizeProfile, buildProgram: buildProgram, prescribe: prescribe, minutes: minutes, volume: volume, targets: targets, blockWeek: blockWeek, sessionsInBlock: sessionsInBlock, adapt: adapt,
    dayKey: dayKey, trains: trains, schedule: schedule, weekStart: weekStart, e1rm: e1rm, rirOf: rirOf, history: history, best: best, target: target, nextSet: nextSet, warmups: warmups, step: step, roundTo: roundTo, fatigue: fatigue, advice: advice, tier: tier, upgradeProgram: upgradeProgram };
  if (node) module.exports = api;
  root.IronPulseCoach = api;
})(typeof window !== 'undefined' ? window : globalThis);
