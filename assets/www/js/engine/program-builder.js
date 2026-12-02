(function (root) {
  'use strict';

  function getData() {
    if (typeof module !== 'undefined' && module.exports) {
      return require('../data/exercises.js');
    }
    return root.IronPulseData;
  }

  var SPLIT_STYLES = {
    auto:        { id: 'auto',        name: 'Smart Discipline Default', short: 'Smart Auto',  desc: 'Science-backed split engineered specifically for your chosen discipline.' },
    upper_lower: { id: 'upper_lower', name: 'Upper / Lower',            short: 'Upper/Lower', desc: 'Balanced 2×/week frequency alternating upper and lower sessions.' },
    ppl:         { id: 'ppl',         name: 'Push / Pull / Legs',       short: 'PPL',         desc: 'High-volume hypertrophy split separating push, pull, and leg chains.' },
    full_body:   { id: 'full_body',   name: 'Full Body Athletic',       short: 'Full Body',   desc: 'Hit every major movement pattern every session — ultra flexible for busy weeks.' },
    arnold:      { id: 'arnold',      name: 'Chest-Back / Delts-Arms / Legs', short: 'Arnold', desc: 'Antagonist pairing for upper-body pump, V-taper width & arm growth.' },
    bro_split:   { id: 'bro_split',   name: 'Body-Part Specialist',     short: 'Specialist',  desc: 'Dedicated focus days (Chest, Back, Delts/Arms, Legs) for deep targeting.' }
  };

  var PRIORITY_FOCUSES = {
    none:          { id: 'none',          name: 'Balanced',        muscles: [], addEx: null },
    chest:         { id: 'chest',         name: 'Chest Shelf',     muscles: ['upper_chest', 'mid_chest'], addEx: 'db_incline_press' },
    back_lats:     { id: 'back_lats',     name: 'V-Taper Lats',    muscles: ['lats', 'rhomboids'], addEx: 'pullup' },
    shoulders:     { id: 'shoulders',     name: '3D Delts',        muscles: ['side_delts', 'front_delts', 'rear_delts'], addEx: 'lateral_raise' },
    arms_forearms: { id: 'arms_forearms', name: 'Arms & Forearms', muscles: ['biceps', 'triceps', 'brachioradialis', 'pronators'], addEx: 'hammer_curl' },
    legs_glutes:   { id: 'legs_glutes',   name: 'Quads & Glutes',  muscles: ['quads', 'glutes', 'hamstrings'], addEx: 'bulgarian_split_squat' },
    core:          { id: 'core',          name: 'Core Armor',      muscles: ['abs', 'obliques'], addEx: 'hanging_leg_raise' }
  };

  var DAILY_MODES = {
    standard:    { id: 'standard',    label: 'Standard',    desc: 'Full prescribed protocol' },
    express_30:  { id: 'express_30',  label: '30m Express', desc: 'Top 4 high-ROI lifts · 75–90s rest' },
    low_fatigue: { id: 'low_fatigue', label: 'Recovery',    desc: '−1 set/lift · 2–3 RIR (low sleep/post-shift)' },
    peak_push:   { id: 'peak_push',   label: 'Peak Push',   desc: '+1 heavy top set on opener · 0–1 RIR' }
  };

  function equipmentAllowed(exEquip, userEquip) {
    if (userEquip === 'hybrid' || userEquip === 'gym') return true;
    if (userEquip === 'armwrestling') return ['armwrestling', 'bodyweight', 'calisthenics', 'dumbbell'].indexOf(exEquip) !== -1;
    if (userEquip === 'dumbbell') return ['dumbbell', 'bodyweight', 'combat'].indexOf(exEquip) !== -1;
    if (userEquip === 'calisthenics') return ['bodyweight', 'calisthenics'].indexOf(exEquip) !== -1;
    return true;
  }

  function resolveSafeExercise(exId, profile, data, seen) {
    var ex = data.EXERCISE_MAP[exId];
    if (!ex) return 'pushup_standard';

    var used = seen || {};
    var injuries = profile.jointSafeguards || [];

    function isCandidateOk(cand, checkSafe) {
      if (!cand || used[cand.id]) return false;
      if (!equipmentAllowed(cand.equipment, profile.equipment)) return false;
      if (checkSafe && cand.jointStress.some(function (j) { return injuries.indexOf(j) !== -1; })) return false;
      return true;
    }

    if (isCandidateOk(ex, true)) return ex.id;
    for (var i = 0; i < (ex.swapIds || []).length; i++) {
      if (isCandidateOk(data.EXERCISE_MAP[ex.swapIds[i]], true)) return ex.swapIds[i];
    }
    for (var k = 0; k < (ex.swapIds || []).length; k++) {
      if (isCandidateOk(data.EXERCISE_MAP[ex.swapIds[k]], false)) return ex.swapIds[k];
    }
    for (var m = 0; m < data.EXERCISES.length; m++) {
      var c1 = data.EXERCISES[m];
      if (isCandidateOk(c1, true) && c1.primary.some(function (pm) { return ex.primary.indexOf(pm) !== -1; })) return c1.id;
    }
    for (var n = 0; n < data.EXERCISES.length; n++) {
      if (isCandidateOk(data.EXERCISES[n], true)) return data.EXERCISES[n].id;
    }
    for (var p = 0; p < data.EXERCISES.length; p++) {
      if (isCandidateOk(data.EXERCISES[p], false)) return data.EXERCISES[p].id;
    }
    return 'pushup_standard';
  }

  function buildTemplatesBySplit(splitStyle, discipline) {
    if (splitStyle === 'ppl') {
      return [
        { name: 'Push Power', focus: 'Chest, Delts & Triceps', list: ['barbell_bench', 'db_incline_press', 'db_shoulder_press', 'lateral_raise', 'cable_fly', 'triceps_pushdown'] },
        { name: 'Pull Width', focus: 'Lats, Mid-Back & Biceps', list: ['pullup', 'barbell_row', 'lat_pulldown', 'face_pull', 'incline_db_curl', 'hammer_curl'] },
        { name: 'Legs & Core', focus: 'Quads, Hamstrings & Calves', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] }
      ];
    }
    if (splitStyle === 'upper_lower') {
      return [
        { name: 'Upper A', focus: 'Horizontal Press & Width', list: ['barbell_bench', 'pullup', 'db_row', 'lateral_raise', 'incline_db_curl', 'triceps_pushdown'] },
        { name: 'Lower A', focus: 'Quad Dominant & Core', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] },
        { name: 'Upper B', focus: 'Incline Shelf & Overhead', list: ['db_incline_press', 'barbell_row', 'barbell_ohp', 'face_pull', 'hammer_curl', 'weighted_dip'] },
        { name: 'Lower B', focus: 'Posterior Chain & Glutes', list: ['conventional_deadlift', 'goblet_squat', 'bulgarian_split_squat', 'standing_calf_raise', 'ab_plank_hollow'] }
      ];
    }
    if (splitStyle === 'full_body') {
      return [
        { name: 'Full Body A', focus: 'Squat, Bench & Pull-Up', list: ['barbell_squat', 'barbell_bench', 'pullup', 'lateral_raise', 'hanging_leg_raise'] },
        { name: 'Full Body B', focus: 'Deadlift, OHP & Row', list: ['conventional_deadlift', 'barbell_ohp', 'db_row', 'incline_db_curl', 'ab_plank_hollow'] },
        { name: 'Full Body C', focus: 'Incline, Split Squat & Arms', list: ['db_incline_press', 'bulgarian_split_squat', 'lat_pulldown', 'face_pull', 'hammer_curl', 'triceps_pushdown'] }
      ];
    }
    if (splitStyle === 'arnold') {
      return [
        { name: 'Chest & Back', focus: 'Antagonist Torso Thickness', list: ['barbell_bench', 'pullup', 'db_incline_press', 'barbell_row', 'cable_fly', 'lat_pulldown'] },
        { name: 'Delts & Arms', focus: '3D Caps, Biceps & Forearms', list: ['barbell_ohp', 'lateral_raise', 'face_pull', 'incline_db_curl', 'triceps_pushdown', 'hammer_curl'] },
        { name: 'Legs & Core', focus: 'Quad Sweep & Posterior', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] }
      ];
    }
    if (splitStyle === 'bro_split') {
      return [
        { name: 'Chest Specialist', focus: 'Upper & Mid Pectoral Shelf', list: ['barbell_bench', 'db_incline_press', 'cable_fly', 'weighted_dip', 'pushup_decline'] },
        { name: 'Back & V-Taper', focus: 'Lat Flare & Thick Rhomboids', list: ['pullup', 'barbell_row', 'lat_pulldown', 'db_row', 'face_pull'] },
        { name: 'Delts & Arms', focus: 'Capped Shoulders & Full Arms', list: ['barbell_ohp', 'lateral_raise', 'incline_db_curl', 'triceps_pushdown', 'hammer_curl'] },
        { name: 'Legs & Calves', focus: 'Quads, Hamstrings & Glutes', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] }
      ];
    }

    var map = {
      strength: [
        { name: 'Upper Force A', focus: 'Horizontal Press & Heavy Row', list: ['barbell_bench', 'barbell_row', 'barbell_ohp', 'pullup', 'triceps_pushdown'] },
        { name: 'Lower Force A', focus: 'Squat & Posterior Chain', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] },
        { name: 'Upper Force B', focus: 'Overhead Strength & Pulls', list: ['barbell_ohp', 'chinup', 'db_incline_press', 'db_row', 'hammer_curl'] },
        { name: 'Lower Force B', focus: 'Deadlift & Unilateral Drive', list: ['conventional_deadlift', 'goblet_squat', 'bulgarian_split_squat', 'standing_calf_raise', 'ab_plank_hollow'] }
      ],
      mass: [
        { name: 'Push Hypertrophy', focus: 'Chest, Delts & Triceps', list: ['db_incline_press', 'barbell_bench', 'lateral_raise', 'cable_fly', 'triceps_pushdown'] },
        { name: 'Pull Hypertrophy', focus: 'Lats, Mid-Back & Biceps', list: ['pullup', 'db_row', 'lat_pulldown', 'face_pull', 'incline_db_curl', 'hammer_curl'] },
        { name: 'Legs & Core Mass', focus: 'Quads, Hamstrings & Calves', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] },
        { name: 'Upper Pump & Arms', focus: 'Upper Shelf & Arm Volume', list: ['db_incline_press', 'chinup', 'db_shoulder_press', 'lateral_raise', 'incline_db_curl', 'pushup_diamond'] }
      ],
      aesthetics: [
        { name: 'V-Taper Upper', focus: 'Upper Pec, Side Delts & Lat Width', list: ['db_incline_press', 'pullup', 'lateral_raise', 'cable_fly', 'face_pull', 'incline_db_curl'] },
        { name: 'Athletic Lower', focus: 'Quad Sweep, Glutes & Calves', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] },
        { name: 'Delts, Back & Arms', focus: 'Width, Symmetry & Arm Detail', list: ['lat_pulldown', 'db_shoulder_press', 'lateral_raise', 'db_row', 'hammer_curl', 'triceps_pushdown'] },
        { name: 'Sculpt & Core', focus: 'Chest Shelf, Rear Delts & Tight Waist', list: ['pushup_decline', 'chinup', 'lateral_raise', 'face_pull', 'ab_plank_hollow'] }
      ],
      armwrestling: [
        { name: 'Toproll & Pronation', focus: 'Pronation, Rising & Back Pressure', list: ['aw_belt_pronation', 'aw_rising_lift', 'aw_back_pressure', 'hammer_curl', 'chinup'] },
        { name: 'Hook & Side Pressure', focus: 'Cupping, Internal Rotation & Core', list: ['aw_rolling_cup', 'aw_side_pressure', 'barbell_bench', 'db_row', 'aw_fat_grip_hold'] },
        { name: 'Foundation & Tendon', focus: 'Full-Body Power & Forearm Blood-Flow', list: ['conventional_deadlift', 'pullup', 'db_incline_press', 'aw_fat_grip_hold', 'face_pull'] },
        { name: 'Table Vector Peak', focus: 'High-Tension Cup, Pronation & Drag', list: ['aw_belt_pronation', 'aw_rolling_cup', 'aw_back_pressure', 'aw_rising_lift', 'hanging_leg_raise'] }
      ],
      calisthenics: [
        { name: 'Upper Push & Core', focus: 'Push Leverage & Hollow Armor', list: ['pushup_decline', 'weighted_dip', 'pike_pushup', 'pushup_diamond', 'ab_plank_hollow'] },
        { name: 'Pull & Posterior', focus: 'Pull-Up Strength & Mid-Back', list: ['pullup', 'chinup', 'inverted_row', 'aw_fat_grip_hold', 'hanging_leg_raise'] },
        { name: 'Legs & Explosive', focus: 'Unilateral Legs & Jump Drive', list: ['bodyweight_pistol', 'box_jump', 'bulgarian_split_squat', 'standing_calf_raise', 'ab_plank_hollow'] },
        { name: 'Full-Body Skill', focus: 'Push-Pull Superset Conditioning', list: ['pullup', 'weighted_dip', 'pushup_standard', 'inverted_row', 'hanging_leg_raise'] }
      ],
      athletic: [
        { name: 'Explosive Lower', focus: 'Jump RFD & Posterior Drive', list: ['box_jump', 'barbell_squat', 'kb_swing', 'bulgarian_split_squat', 'ab_plank_hollow'] },
        { name: 'Upper Power', focus: 'Pressing Force & Pull Speed', list: ['barbell_ohp', 'pullup', 'db_incline_press', 'db_row', 'rotational_punch'] },
        { name: 'Total Power & Core', focus: 'Hinge Speed & Anti-Rotation', list: ['conventional_deadlift', 'medball_slam', 'weighted_dip', 'inverted_row', 'hanging_leg_raise'] },
        { name: 'Unilateral Engine', focus: 'Single-Leg Stability & Shoulders', list: ['bulgarian_split_squat', 'kb_swing', 'db_shoulder_press', 'face_pull', 'standing_calf_raise'] }
      ],
      combat: [
        { name: 'Knockout Rotation', focus: 'Punch Power, Core Snap & Guard', list: ['rotational_punch', 'medball_slam', 'pushup_standard', 'guard_shadow_burn', 'hanging_leg_raise'] },
        { name: 'Clinch & Pull Power', focus: 'Grappling Back, Grip & Hips', list: ['pullup', 'kb_swing', 'db_row', 'aw_fat_grip_hold', 'ab_plank_hollow'] },
        { name: 'Footwork & Drive', focus: 'Explosive Legs & Shoulder Stamina', list: ['box_jump', 'bulgarian_split_squat', 'rotational_punch', 'guard_shadow_burn', 'standing_calf_raise'] },
        { name: 'Fight Engine Circuit', focus: 'Anaerobic Round Strength', list: ['medball_slam', 'chinup', 'pushup_decline', 'kb_swing', 'ab_plank_hollow'] }
      ],
      powerbuilding: [
        { name: 'Bench & Upper Mass', focus: 'Heavy Bench + Upper Hypertrophy', list: ['barbell_bench', 'db_incline_press', 'barbell_row', 'lateral_raise', 'triceps_pushdown'] },
        { name: 'Squat & Leg Volume', focus: 'Heavy Squat + Posterior Growth', list: ['barbell_squat', 'romanian_deadlift', 'bulgarian_split_squat', 'standing_calf_raise', 'hanging_leg_raise'] },
        { name: 'OHP & Back Width', focus: 'Heavy Press + Lats & Arms', list: ['barbell_ohp', 'pullup', 'db_row', 'face_pull', 'incline_db_curl', 'hammer_curl'] },
        { name: 'Deadlift & Arms', focus: 'Heavy Pull + Hypertrophy Finisher', list: ['conventional_deadlift', 'weighted_dip', 'lat_pulldown', 'cable_fly', 'ab_plank_hollow'] }
      ]
    };
    return map[discipline] || map.mass;
  }

  function generateProgram(profile) {
    var data = getData();
    var disc = data.DISCIPLINES[profile.discipline] || data.DISCIPLINES.mass;
    var splitStyle = profile.splitStyle || 'auto';
    var priority = PRIORITY_FOCUSES[profile.priorityMuscle || 'none'] || PRIORITY_FOCUSES.none;
    var daysCount = Math.min(6, Math.max(2, Number(profile.daysPerWeek) || 4));
    var templates = buildTemplatesBySplit(splitStyle, disc.id);

    var baseCompoundSets = profile.experience === 'beginner' ? 3 : 4;
    var baseIsoSets = profile.experience === 'beginner' ? 2 : 3;
    if (profile.recoveryMode === 'shift') {
      baseCompoundSets = Math.max(2, baseCompoundSets - 1);
    }

    var maxExPerDay = profile.sessionMinutes <= 35 ? 4 : profile.sessionMinutes <= 50 ? 5 : 6;
    var days = [];

    for (var d = 0; d < daysCount; d++) {
      var tpl = templates[d % templates.length];
      var seen = {};
      var dayExercises = [];

      var list = tpl.list.slice();
      if (priority.addEx && d % 2 === 0 && list.indexOf(priority.addEx) === -1) {
        list.splice(1, 0, priority.addEx);
      }

      for (var i = 0; i < list.length && dayExercises.length < maxExPerDay; i++) {
        var resolvedId = resolveSafeExercise(list[i], profile, data, seen);
        if (seen[resolvedId]) continue;
        seen[resolvedId] = true;
        var ex = data.EXERCISE_MAP[resolvedId];
        var isCompound = ex.category === 'compound';
        var repRange = (disc.id === 'powerbuilding' && dayExercises.length === 0)
          ? [4, 6]
          : (isCompound ? disc.repRange : disc.isoRepRange);

        var sets = isCompound ? baseCompoundSets : baseIsoSets;
        if (priority.muscles.length && ex.primary.some(function (m) { return priority.muscles.indexOf(m) !== -1; })) {
          sets = Math.min(5, sets + 1);
        }

        dayExercises.push({
          exerciseId: ex.id,
          sets: sets,
          repRange: repRange,
          rest: isCompound ? disc.restCompound : disc.restIso,
          tempo: ex.tempo || disc.tempo,
          rirTarget: disc.rirTarget
        });
      }

      days.push({
        dayNumber: d + 1,
        title: tpl.name + (d >= templates.length ? ' II' : ''),
        focus: tpl.focus,
        exercises: dayExercises
      });
    }

    return {
      disciplineId: disc.id,
      disciplineName: disc.name,
      splitStyle: splitStyle,
      priorityMuscle: priority.id,
      scienceNote: disc.scienceNote,
      generatedAt: Date.now(),
      days: days
    };
  }

  function adaptDayForSession(day, dailyMode) {
    if (!day || !dailyMode || dailyMode === 'standard') return day;
    var cloned = JSON.parse(JSON.stringify(day));
    if (dailyMode === 'express_30') {
      cloned.title = day.title + ' · 30m';
      cloned.exercises = cloned.exercises.slice(0, Math.min(4, cloned.exercises.length)).map(function (it) {
        it.sets = Math.max(2, it.sets - 1);
        it.rest = Math.min(it.rest, 90);
        return it;
      });
    } else if (dailyMode === 'low_fatigue') {
      cloned.title = day.title + ' · Recovery';
      cloned.exercises = cloned.exercises.map(function (it) {
        it.sets = Math.max(2, it.sets - 1);
        it.rirTarget = '2-3 RIR';
        return it;
      });
    } else if (dailyMode === 'peak_push') {
      cloned.title = day.title + ' · Peak';
      cloned.exercises = cloned.exercises.map(function (it, idx) {
        if (idx === 0) it.sets = Math.min(6, it.sets + 1);
        it.rirTarget = '0-1 RIR';
        return it;
      });
    }
    return cloned;
  }

  var exported = {
    generateProgram: generateProgram,
    resolveSafeExercise: resolveSafeExercise,
    adaptDayForSession: adaptDayForSession,
    SPLIT_STYLES: SPLIT_STYLES,
    PRIORITY_FOCUSES: PRIORITY_FOCUSES,
    DAILY_MODES: DAILY_MODES
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronPulseProgram = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
