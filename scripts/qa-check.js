'use strict';

const assert = require('assert');
const Data = require('../assets/www/js/data/exercises.js');
const Prog = require('../assets/www/js/engine/progression.js');
const Builder = require('../assets/www/js/engine/program-builder.js');
const Kin = require('../assets/www/js/engine/kinematics.js');

console.log('=== IronPulse Automated QA & Sports-Science Integrity Check ===');

// 1. Verify Exercise Database Integrity
assert(Data.EXERCISES.length >= 34, 'Expected at least 34 exercises, got ' + Data.EXERCISES.length);
const seenIds = new Set();
for (const ex of Data.EXERCISES) {
  assert(!seenIds.has(ex.id), 'Duplicate exercise id: ' + ex.id);
  seenIds.add(ex.id);
  assert(ex.name && ex.name.length > 2, 'Missing name on ' + ex.id);
  assert(Kin.PROFILES[ex.kinematics], 'Missing kinematics profile "' + ex.kinematics + '" for ' + ex.id);
  assert(ex.primary.length > 0, 'Missing primary muscles on ' + ex.id);
  for (const m of [...ex.primary, ...ex.secondary, ...ex.stabilizers]) {
    assert(Data.MUSCLES[m], 'Unknown muscle id "' + m + '" in ' + ex.id);
  }
  assert(ex.cues.length >= 3, 'Expected >= 3 coaching cues on ' + ex.id);
  assert(ex.mistakes.length >= 1, 'Expected >= 1 Form Doctor mistake/fix on ' + ex.id);
  assert(ex.ladder && ex.ladder.easier && ex.ladder.harder, 'Missing progression ladder on ' + ex.id);
  for (const sw of ex.swapIds) {
    assert(Data.EXERCISE_MAP[sw], 'Broken swapId "' + sw + '" on ' + ex.id);
  }
}
console.log('[PASS] Exercise database (' + Data.EXERCISES.length + ' movements, muscle maps, kinematics & swap graphs valid)');

// 2. Verify Onboarding Program Generator across all 8 disciplines x 2 sexes x 5 equipment x 3 levels
const disciplines = Object.keys(Data.DISCIPLINES);
assert.strictEqual(disciplines.length, 8, 'Expected all 8 disciplines');
const sexes = ['male', 'female'];
const equips = ['hybrid', 'gym', 'calisthenics', 'dumbbell', 'armwrestling'];
const exps = ['beginner', 'intermediate', 'advanced'];
let combos = 0;

for (const disc of disciplines) {
  for (const sex of sexes) {
    for (const eq of equips) {
      for (const exp of exps) {
        const plan = Builder.generateProgram({
          sex, discipline: disc, equipment: eq, experience: exp,
          daysPerWeek: 4, sessionMinutes: 60, recoveryMode: 'shift',
          jointSafeguards: ['shoulders']
        });
        assert(plan.days.length === 4, 'Expected 4 days for ' + disc);
        for (const day of plan.days) {
          assert(day.exercises.length >= 3, 'Too few exercises on day for ' + disc + '/' + eq);
          for (const item of day.exercises) {
            assert(Data.EXERCISE_MAP[item.exerciseId], 'Invalid exercise generated: ' + item.exerciseId);
            assert(item.sets >= 2, 'Invalid set count');
          }
        }
        combos++;
      }
    }
  }
}
console.log('[PASS] Program generator verified across ' + combos + ' onboarding combinations (8 disciplines x Male/Female x Equipment x Experience)');

// 3. Verify Sports-Science Progression & Fatigue Math
assert.strictEqual(Prog.epley1RM(100, 1), 100);
assert(Prog.epley1RM(100, 10) > 130 && Prog.epley1RM(100, 10) < 135, 'Epley 1RM formula check failed');

const recBw = Prog.recommendNextTarget([{ sets: [{ done: true, warmup: false, weight: 0, reps: 12, rir: '1-2' }] }], [8, 12], true, 'compound');
assert(recBw.reps === 14, 'Bodyweight double-progression check failed');

const recLoad = Prog.recommendNextTarget([{ sets: [{ done: true, warmup: false, weight: 60, reps: 10, rir: '1-2' }] }], [6, 10], false, 'compound');
assert(recLoad.weight === 62.5 && recLoad.reps === 6, 'Weighted compound load jump check failed');

const fatigue = Prog.computeMuscleFatigue([{
  completedAt: Date.now() - 3600000,
  exercises: [{ exerciseId: 'aw_belt_pronation', sets: [{ done: true, warmup: false }, { done: true, warmup: false }, { done: true, warmup: false }] }]
}], Data.EXERCISE_MAP, Date.now(), 'shift');
assert(fatigue.pronators > 30 && fatigue.pronators <= 100, 'Fatigue heatmap calculation failed');

const fTier = Prog.evaluateStrengthTier('female', 55, 55, 'press');
const mTier = Prog.evaluateStrengthTier('male', 65, 65, 'press');
assert(fTier.tier === 'ADVANCED' && mTier.tier === 'NOVICE', 'Sex-adjusted relative strength standard mismatch');

console.log('[PASS] 1RM math, double progression, fatigue decay & Male/Female strength standards verified');

// 4. Verify Version Control & OTA Updater SemVer Logic
const fs = require('fs');
const Updater = require('../assets/www/js/engine/updater.js');
const rootVer = JSON.parse(fs.readFileSync('version.json', 'utf8'));
const webVer = JSON.parse(fs.readFileSync('assets/www/version.json', 'utf8'));
assert(/^[0-9]+\.[0-9]+\.[0-9]+$/.test(rootVer.version), 'Invalid SemVer in version.json: ' + rootVer.version);
assert.strictEqual(rootVer.version, webVer.version, 'Root version.json and assets/www/version.json out of sync');
assert.strictEqual(rootVer.tag, 'v' + rootVer.version, 'Tag must equal v<version>');
assert.strictEqual(Updater.compareSemver('v1.2.0', '1.1.0'), 1);
assert.strictEqual(Updater.compareSemver('v1.10.0', 'v1.2.0'), 1);
assert.strictEqual(Updater.compareSemver('v1.1.0', '1.1.0'), 0);
assert.strictEqual(Updater.compareSemver('1.0.9', '1.1.0'), -1);
console.log('[PASS] Version control (v' + rootVer.version + ') & OTA SemVer comparator verified');


// 5. Verify v1.2.0 Native Widget & Charts Asset Integrity
assert(fs.existsSync('android/src/com/kakashimoto/ironpulse/IronPulseWidgetProvider.java'), 'Missing IronPulseWidgetProvider.java');
assert(fs.existsSync('android/res/layout/widget_ironpulse.xml'), 'Missing widget_ironpulse.xml');
assert(fs.existsSync('android/res/xml/ironpulse_widget_info.xml'), 'Missing ironpulse_widget_info.xml');
assert(fs.existsSync('assets/www/js/engine/charts.js'), 'Missing charts.js');
const manifestXml = fs.readFileSync('android/AndroidManifest.xml', 'utf8');
assert(manifestXml.includes('IronPulseWidgetProvider'), 'Widget provider not registered in AndroidManifest.xml');
console.log('[PASS] Native Android Home Screen Widget & Analytics Charts verified');


// 6. Verify v2.0.0 Real 3D WebGL Sculpted Meshes & 3D Kinematics Coverage
const Kin3D = require('../assets/www/js/engine/kinematics-3d.js');
assert(fs.existsSync('assets/www/js/data/mesh-male.js'), 'Missing 3D male mesh');
assert(fs.existsSync('assets/www/js/data/mesh-female.js'), 'Missing 3D female mesh');
assert(fs.existsSync('assets/www/js/engine/webgl-3d.js'), 'Missing WebGL 3D engine');
for (const ex of Data.EXERCISES) {
  assert(Kin3D.PROFILES[ex.kinematics], 'Missing 3D kinematics profile for ' + ex.id + ' (' + ex.kinematics + ')');
}
console.log('[PASS] 3D WebGL sculpted Male/Female meshes & all 3D exercise kinematics verified');


// 7. Verify v3.0.0 Analytical 2-Bone 3D IK Solver & Smart Flexible Program Engine
assert(typeof Kin3D.solveTwoBoneIK === 'function', 'Missing solveTwoBoneIK in kinematics-3d.js');
const testJoints = [
  [0,0.95,0],[0,1.14,0],[0,1.34,0],[0,1.48,0],[0,1.59,0],
  [-0.238,1.445,0],[-0.448,1.27,-0.015],[-0.616,1.11,0.015],
  [0.238,1.445,0],[0.448,1.27,-0.015],[0.616,1.11,0.015],
  [-0.106,0.935,0],[-0.124,0.495,0.015],[-0.132,0.075,-0.012],
  [0.106,0.935,0],[0.124,0.495,0.015],[0.132,0.075,-0.012]
];
for (const profName of Object.keys(Kin3D.PROFILES)) {
  for (const u of [0.0, 0.25, 0.5, 0.75]) {
    const res = Kin3D.computeSkinMatrices(testJoints, profName, u, false);
    assert(res.bones.length === 17 * 16, 'Invalid bone matrix count for ' + profName);
    for (let k = 0; k < res.bones.length; k++) {
      assert(Number.isFinite(res.bones[k]), 'NaN/Inf in 3D IK matrix for ' + profName + ' at u=' + u);
    }
  }
}
for (const splitId of Object.keys(Builder.SPLIT_STYLES)) {
  const prog = Builder.generateProgram({
    discipline: 'aesthetics', splitStyle: splitId, priorityMuscle: 'shoulders',
    experience: 'intermediate', equipment: 'hybrid', daysPerWeek: 5, sessionMinutes: 60,
    recoveryMode: 'standard', jointSafeguards: []
  });
  assert(prog.days.length === 5, 'Expected 5 days for split ' + splitId);
  for (const dm of Object.keys(Builder.DAILY_MODES)) {
    const adapted = Builder.adaptDayForSession(prog.days[0], dm);
    assert(adapted && adapted.exercises.length >= 1, 'Daily adapter failed for ' + dm);
  }
}
const w3dSource = fs.readFileSync('assets/www/js/engine/webgl-3d.js', 'utf8');
assert(w3dSource.includes('PHYSIQUE_MORPHS') && w3dSource.includes('uMorphA'), 'Missing 3D GPU physique morphing');
console.log('[PASS] v3.0.0 2-Bone 3D IK, 8-Plan Physique Morphing & Smart Program Engine verified');

// 8. Verify the sample athlete is complete, valid and can never overwrite real training data
const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
const DB = require('../assets/www/js/db.js');
const Sample = require('../assets/www/js/data/sample-athlete.js');
const sampleNow = Date.now();
const sample = Sample.buildSampleState(DB.DEFAULT_STATE, sampleNow);
assert(sample.sessions.length >= 24, 'Sample athlete should have at least 24 sessions');
for (const sess of sample.sessions) {
  assert(sess.completedAt < sampleNow, 'Sample session dated in the future');
  assert(sess.totalVolumeKg > 0 && sess.completedSets > 0, 'Empty sample session ' + sess.id);
  for (const item of sess.exercises) assert(Data.EXERCISE_MAP[item.exerciseId], 'Unknown sample exercise ' + item.exerciseId);
}
for (const lift of ['barbell_bench', 'barbell_squat', 'conventional_deadlift']) {
  assert(sample.prs[lift] && sample.prs[lift].e1rm > 0, 'Sample athlete is missing a record for ' + lift);
}
DB.saveState(sample);
assert.deepStrictEqual(store, {}, 'Sample athlete must never be written to storage');
const restored = DB.normalizeState({ profile: { name: 'Old backup' }, sessions: null, isSample: true });
assert(Array.isArray(restored.sessions) && restored.profile.unit === 'kg' && !restored.isSample, 'Partial backup was not repaired');
DB.saveState(restored);
assert.strictEqual(DB.loadState().profile.name, 'Old backup', 'Restored backup was not saved');
console.log('[PASS] Sample athlete (' + sample.sessions.length + ' sessions) and backup repair verified');

// 9. Squat hands stay on the bar through the whole rep
for (const u of [0, 0.15, 0.3, 0.45, 0.6, 0.8]) {
  const res = Kin3D.computeSkinMatrices(testJoints, 'squat', u, false);
  const bar = Kin3D.backBar(res.worldJoints[2]);
  for (const wrist of [7, 10]) {
    const gap = Math.hypot(res.worldJoints[wrist][13] - bar[0], res.worldJoints[wrist][14] - bar[1]);
    assert(gap < 0.06, 'Squat hand is ' + gap.toFixed(3) + ' m off the bar at u=' + u);
  }
}
console.log('[PASS] Back squat grip verified');

console.log('=== ALL QA CHECKS PASSED ===');
