// Checks that run before every build: node scripts/qa-check.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), WWW = path.join(ROOT, 'assets/www'), js = p => require(path.join(WWW, 'js', p));
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const Data = js('data/exercises.js'), Coach = js('engine/coach.js'), Food = js('engine/nutrition.js'), Body = js('engine/physique.js'), Motion = js('engine/motion.js'), DB = js('db.js'), Sample = js('data/sample-athlete.js');
const DAY = 864e5, NOW = new Date(2026, 5, 10, 12).getTime(), MAP = Data.EXERCISE_MAP;
let n = 0;
const test = (name, run) => { try { run(); n++; console.log('ok      ' + name); } catch (e) { console.error('NOT OK  ' + name + '\n' + e.stack); process.exitCode = 1; } };

test('every file the page loads exists, and every script parses', () => {
  const files = [...read('assets/www/index.html').matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]);
  assert(files.length > 20);
  files.forEach(f => {
    assert(fs.existsSync(path.join(WWW, f)), f + ' is missing');
    if (/\.js$/.test(f)) new (require('vm').Script)(fs.readFileSync(path.join(WWW, f), 'utf8'), { filename: f });
  });
});

test('every button has an action', () => {
  const dir = path.join(WWW, 'js/ui'), src = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + read('assets/www/index.html');
  const used = new Set([...src.matchAll(/data-do="([A-Za-z]+)"/g)].map(m => m[1]));
  const has = a => new RegExp('[\\s{,]' + a + ': |App\\.actions\\.' + a + ' = ').test(src);
  assert(used.size > 60);
  assert.deepStrictEqual([...used].filter(a => !has(a)), []);
});

test('exercises: complete, with a movement and pictures', () => {
  assert(Data.EXERCISES.length >= 75);
  Data.EXERCISES.forEach(e => {
    assert(Motion.MOVES[e.move], e.id + ' has no movement');
    assert(e.cues.length && e.bad && e.fix && e.breath, e.id + ' lacks coaching');
    e.primary.concat(e.secondary).forEach(m => assert(Data.MUSCLES[m], e.id + ' names muscle ' + m));
    assert(Data.LOADS[e.load], e.id);
    ['m', 'f'].forEach(s => assert(fs.existsSync(path.join(WWW, 'img/moves', s + '-' + e.move + '.webp')), 'no picture for ' + e.move + ', run tools/figure/stills.js'));
  });
});

test('movements: joints stay finite through the whole rep', () => {
  Object.keys(Motion.MOVES).forEach(k => { for (let p = 0; p <= 1; p += 0.25) assert(!/null|NaN/.test(JSON.stringify(Motion.MOVES[k].pose(p))), k + ' at ' + p); });
});

test('plans: fit the days, the time and the equipment', () => {
  let plans = 0;
  for (const goal of Object.keys(Coach.GOALS)) for (const g of Object.keys(Data.GEAR_PRESETS)) for (const d of [2, 3, 4, 5, 6]) for (const experience of ['beginner', 'advanced']) for (const sessionMinutes of [30, 60, 90]) {
    const gear = Data.GEAR_PRESETS[g].items, at = [goal, g, d, experience, sessionMinutes].join(' ');
    const p = Coach.normalizeProfile({ goal, experience, gear, sessionMinutes, weekdays: [1, 2, 3, 4, 5, 6].slice(0, d) }), plan = Coach.buildProgram(p, NOW);
    assert.strictEqual(plan.days.length, d, at); plans++;
    plan.days.forEach(day => {
      assert(day.exercises.length >= 2, at + ' has an empty day');
      assert.strictEqual(new Set(day.exercises.map(e => e.exerciseId)).size, day.exercises.length, at + ' repeats a lift');
      assert(Coach.minutes(day.exercises) <= sessionMinutes + 12, at + ' runs ' + Coach.minutes(day.exercises) + ' minutes');
      day.exercises.forEach(e => { assert(Data.has(MAP[e.exerciseId], gear), at + ' uses ' + e.exerciseId); assert(e.sets > 0 && e.repRange[0] <= e.repRange[1]); });
    });
  }
  assert(plans > 500);
});

test('planner: a missed or moved day never loses a session', () => {
  const s = DB.normalizeState({ profile: { weekdays: [1, 3, 5], goal: 'muscle' } }); // NOW is a Wednesday
  s.profile = Coach.normalizeProfile(s.profile); s.program = Coach.buildProgram(s.profile, NOW - 30 * DAY);
  assert.deepStrictEqual(Coach.schedule(s, NOW, 14, NOW).filter(r => r.dayIndex != null).map(r => r.dayIndex).slice(0, 4), [0, 1, 2, 0]);
  s.calendar[Coach.dayKey(NOW)] = false; s.calendar[Coach.dayKey(NOW + DAY)] = true;
  const rows = Coach.schedule(s, NOW, 14, NOW);
  assert.strictEqual(rows[0].dayIndex, null); assert.strictEqual(rows[1].dayIndex, 0);
});

// Next target after a list of past sessions: [weight, reps, reps in reserve, easy week]
function after(sessions, extra) {
  const s = DB.normalizeState({ profile: { goal: 'muscle' } }); s._now = NOW;
  s.sessions = sessions.map((x, i) => ({ completedAt: NOW - (sessions.length - i) * 4 * DAY, exercises: [{ exerciseId: 'barbell_bench', light: !!x[3], sets: [1, 2, 3].map(() => ({ weight: x[0], reps: x[1], rir: x[2] == null ? 2 : x[2], done: true })) }] }));
  return Coach.target(s, Object.assign({ exerciseId: 'barbell_bench', sets: 3, repRange: [6, 10] }, extra));
}
const is = (t, w, r, why) => assert.deepStrictEqual([t.weight, t.reps], [w, r], why);

test('weights: add reps, then weight, and never spiral down', () => {
  is(after([[60, 8]]), 60, 9);
  is(after([[60, 10]]), 62.5, 6);
  is(after([[60, 9], [60, 10], [62.5, 6], [62.5, 7]]), 62.5, 8, 'going heavier is not a stall');
  assert.strictEqual(after([[60, 7], [60, 7], [60, 7], [60, 7]]).tag, 'Reset');
  is(after([[60, 7], [60, 7], [60, 7], [60, 7], [55, 8]]), 55, 9, 'one reset, then build');
  is(after([[60, 8], [50, 8, 4, true]]), 60, 9, 'easy weeks do not lower the next weight');
  const easy = after([[60, 8]], { lighter: 0.85 }); assert(easy.weight < 60 && easy.tag === 'Easy week');
});

test('food: energy matches the nutrients, and search finds local words', () => {
  assert(Food.FOODS.length >= 200);
  Food.FOODS.forEach(f => {
    const p = f.per, e = 4 * p.p + 4 * p.c + 9 * p.f;
    assert(f.portions.length && f.portions.every(x => x.g > 0), f.name);
    if (!/beer|wine/i.test(f.name)) assert(Math.abs(e - p.kcal) <= Math.max(25, p.kcal * 0.25), f.name + ': ' + p.kcal + ' kcal, nutrients say ' + Math.round(e));
  });
  [['kanin', /rice/i], ['adobo', /adobo/i], ['egg', /egg/i], ['bangus', /milkfish|bangus/i], ['chicken', /chicken/i]].forEach(q => assert(q[1].test((Food.search(q[0], [])[0] || {}).name), q[0]));
  assert.strictEqual(Food.search('zzzz', []).length, 0);
});

test('food targets: never an extreme deficit, and no fat loss target under 18', () => {
  [[45, 'female', 30], [120, 'male', 40], [65, 'male', 15]].forEach(([weightKg, sex, age]) => {
    const s = DB.normalizeState({ profile: { weightKg, sex, age, heightCm: 165 } }); s.foodPrefs.aim = 'lose';
    const t = Food.targets(s, NOW);
    assert(t.kcal >= t.burn * (age < 18 ? 0.98 : 0.78), JSON.stringify(t));
  });
});

test('body check: small differences are called no change', () => {
  const c = (at, k) => ({ at, weightKg: 70, shots: { front: { m: { shoulders: 0.26 * k, waist: 0.16, hips: 0.2 } } } });
  const ctx = { heightCm: 170, weightA: 70, weightB: 70, sessions: 4, planned: 3, gains: [], aim: 'keep' };
  let r = Body.review(c(NOW - 7 * DAY, 1), c(NOW, 1.02), ctx); assert(!r.rows.some(x => x.real)); assert(/too early/i.test(r.title));
  r = Body.review(c(NOW - 56 * DAY, 1), c(NOW, 1.08), ctx); assert.strictEqual(r.title, 'Wider shoulders');
  assert(!Body.guide(null, 'front', 0.5).ok);
});

test('saved data: earlier versions open, broken backups are repaired, samples are never saved', () => {
  const old = DB.normalizeState({ onboarded: true, profile: { discipline: 'powerbuilding', equipment: 'gym', daysPerWeek: 4, weightKg: 70 }, program: { discipline: 'powerbuilding', days: [{ title: 'Upper', exercises: [{ exerciseId: 'barbell_bench', sets: 4, repRange: [5, 8], rest: 150 }, { exerciseId: 'gone' }] }] }, sessions: [{ id: 'a', completedAt: NOW - DAY, title: 'Upper', completedSets: 1, exercises: [{ exerciseId: 'barbell_bench', sets: [{ weight: 60, reps: 8, rir: '1-2', done: true }] }] }] });
  old._now = NOW; Coach.upgradeProgram(old, NOW);
  assert.deepStrictEqual(old.program.days[0].exercises.map(e => e.exerciseId), ['barbell_bench']); assert.strictEqual(old.sessions.length, 1);
  assert(Coach.target(old, old.program.days[0].exercises[0]).weight >= 60);
  assert(Array.isArray(DB.normalizeState({ sessions: 'x', food: [] }).sessions));
  const s = Sample.buildSampleState(DB.DEFAULT_STATE, NOW);
  assert(s.isSample && s.sessions.length > 40 && s.checks.length === 2); assert.strictEqual(DB.saveState(s), undefined);
  s.sessions.forEach(x => x.exercises.forEach(e => assert(e.sets.every(q => q.reps > 0 && isFinite(q.weight)))));
  assert(Coach.schedule(s, NOW, 1, NOW)[0].dayIndex != null, 'the sample should have a session today');
});

test('version numbers agree', () => {
  const v = JSON.parse(read('version.json'));
  assert.deepStrictEqual(JSON.parse(read('assets/www/version.json')), v);
  assert(read('android/AndroidManifest.xml').includes('versionName="' + v.version + '"'));
});


test('v3.5 backup integrity: checksum round-trip, tamper warning, and legacy compatibility', () => {
  const sample = DB.normalizeState({ onboarded: true, profile: { goal: 'muscle', weightKg: 72 }, sessions: [{ id: 's1', completedAt: NOW, title: 'Upper', completedSets: 3, exercises: [] }], myFoods: [{ id: 'm1', name: 'Test', per: { kcal: 100, p: 10, c: 10, f: 2, fi: 0 }, portions: [{ label: '1', g: 100 }] }] });
  const raw = DB.Native.exportBackup(sample, 'test.json');
  const ok = DB.parseBackup(raw);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.warning, '');
  assert.strictEqual(ok.summary.sessions, 1);
  assert.strictEqual(ok.summary.customFoods, 1);
  const tampered = raw.replace('"weightKg":72', '"weightKg":99');
  const warn = DB.parseBackup(tampered);
  assert.strictEqual(warn.ok, true);
  assert(/checksum/i.test(warn.warning));
  const legacy = DB.parseBackup(JSON.stringify({ profile: { weightKg: 65 }, sessions: [] }));
  assert.strictEqual(legacy.ok, true);
  assert.strictEqual(DB.parseBackup('not json').ok, false);
});

test('v3.5 android security & notifications: hardened WebView, BootReceiver, URL allowlists, CSP', () => {
  const ma = read('android/src/com/kakashimoto/ironpulse/MainActivity.java');
  const br = read('android/src/com/kakashimoto/ironpulse/IronPulseBridge.java');
  const mf = read('android/AndroidManifest.xml');
  const idx = read('assets/www/index.html');
  assert(ma.includes('setAllowUniversalAccessFromFileURLs(false)'), 'universal file access must be false');
  assert(ma.includes('ASK_NOTIFICATIONS'), 'runtime POST_NOTIFICATIONS missing');
  assert(br.includes('isTrustedGitHubUrl') && br.includes('isValidRepoSlug') && br.includes('isSafeHttpUrl'), 'bridge URL allowlists missing');
  assert(mf.includes('RECEIVE_BOOT_COMPLETED') && mf.includes('BootReceiver'), 'BootReceiver missing from manifest');
  assert(fs.existsSync(path.join(ROOT, 'android/src/com/kakashimoto/ironpulse/BootReceiver.java')), 'BootReceiver.java missing');
  assert(idx.includes('Content-Security-Policy'), 'CSP missing from index.html');
  assert(!read('android/src/com/kakashimoto/ironpulse/RestTimerReceiver.java').includes('ic_launcher'), 'RestTimerReceiver should use monochrome ic_mark');
});

test('v3.5 coaching: 8 splits, 5 experience tiers, 37 sub-muscles -> 20 3D mesh regions, fractional volume', () => {
  assert(Object.keys(Coach.GOALS).length >= 10);
  assert(Object.keys(Coach.SPLITS).length >= 8);
  assert(Object.keys(Coach.EXPERIENCE).length >= 5);
  assert(Object.keys(Data.SUB_MUSCLES).length >= 35);
  Object.keys(Data.SUB_MUSCLES).forEach(k => assert(Data.MUSCLES[Data.SUB_MUSCLES[k].mesh], k + ' maps to invalid mesh region'));
  for (const sp of Object.keys(Coach.SPLITS)) {
    const p = Coach.normalizeProfile({ goal: 'muscle', split: sp, experience: 'novice', gear: Data.GEAR_PRESETS.gym.items, daysPerWeek: 4, sessionMinutes: 60 });
    const plan = Coach.buildProgram(p, NOW);
    assert.strictEqual(plan.days.length, 4, sp);
    const vHalf = Coach.volume(plan.days, { secondaryWeight: 0.5 });
    const vZero = Coach.volume(plan.days, { secondaryWeight: 0 });
    assert(Object.keys(vHalf).some(g => vHalf[g] >= vZero[g]));
    const bands = Coach.volumeBands(p);
    assert(bands.chest.min < bands.chest.productiveLo && bands.chest.productiveHi < bands.chest.caution);
  }
});

test('v3.5 readiness, arm-wrestling & smart coach Q&A', () => {
  const s = DB.normalizeState({ onboarded: true, profile: { goal: 'armwrestling', experience: 'intermediate', daysPerWeek: 4, gear: Data.GEAR_PRESETS.gym.items.concat(['table']) } });
  s.program = Coach.buildProgram(s.profile, NOW);
  s.readinessLogs[Coach.dayKey(NOW)] = { sleepHrs: 5, soreness: 4, fatigue: 4, stress: 3, pain: true };
  const rdy = Coach.readiness(s, NOW);
  assert(rdy.score < 70 && rdy.painWarning.length > 20);
  for (const topic of ['today', 'volume', 'progression', 'nutrition', 'program']) {
    const ans = Coach.askCoach(s, topic, NOW, Food);
    assert(ans.title && ans.recommendation && ans.data && ans.reasoning && ans.confidence, topic);
  }
});

test('v3.5 nutrition: expanded Filipino foods, meal templates, grocery list & minor guardrail', () => {
  assert(Food.FOODS.length >= 225);
  assert(Food.search('inasal', []).length > 0);
  assert(Food.search('tapsilog', []).length > 0);
  assert(Food.search('tokwa', []).length > 0);
  assert(Food.MEAL_TEMPLATES.length >= 3);
  const tpl = Food.buildTemplatePlan('ph_budget_muscle');
  assert(tpl.entries.length >= 5 && tpl.grocery.length >= 4 && tpl.totals.p >= 70);
  const teen = DB.normalizeState({ profile: { age: 16, weightKg: 60, heightCm: 168, sex: 'male' }, foodPrefs: { aim: 'gain' } });
  assert.strictEqual(Food.targets(teen, NOW).aim, 'keep');
});

test('v3.5 3D biomechanics: zero floor clips, zero extreme joint collapse, full OHP/deadlift ROM across male & female', () => {
  if (!global.window) global.window = global;
  js('data/body-male.js'); js('data/body-female.js');
  const V = Motion.v;
  ['male', 'female'].forEach(sex => {
    const Js = global.IronPulseBodies[sex].head.joints;
    const sc = Motion.SCALE[sex];
    Object.keys(Motion.MOVES).forEach(name => {
      const mv = Motion.MOVES[name];
      [0, 0.25, 0.5, 0.75, 1].forEach(p => {
        const W = Motion.solve(Js, mv.pose(p), sc, { still: true });
        ['L', 'R'].forEach(s => {
          const u = V.norm(V.sub(W['farm1' + s].p, W['uarm1' + s].p));
          const f = V.norm(V.sub(W['hand' + s].p, W['farm1' + s].p));
          const eb = Math.acos(Math.max(-1, Math.min(1, V.dot(u, f)))) * 180 / Math.PI;
          assert(eb <= 148, sex + ' ' + name + ' p=' + p + ' elbow collapse: ' + eb.toFixed(1));
          const fy = Math.min(W['foot' + s].p[1], W['toe' + s].p[1]);
          assert(fy >= -0.01, sex + ' ' + name + ' p=' + p + ' floor clip: ' + fy.toFixed(3));
        });
      });
    });
  });
  const Jm = global.IronPulseBodies.male.head.joints;
  const ohpTop = Motion.solve(Jm, Motion.MOVES.ohp.pose(1), 1, { still: true });
  const uT = V.norm(V.sub(ohpTop.farm1L.p, ohpTop.uarm1L.p)), fT = V.norm(V.sub(ohpTop.handL.p, ohpTop.farm1L.p));
  const ohpLock = Math.acos(Math.max(-1, Math.min(1, V.dot(uT, fT)))) * 180 / Math.PI;
  assert(ohpLock < 18, 'OHP top must lock out overhead, got ' + ohpLock.toFixed(1));
  const dlBot = Motion.solve(Jm, Motion.MOVES.deadlift.pose(0), 1, { still: true });
  const uD = V.norm(V.sub(dlBot.farm1L.p, dlBot.uarm1L.p)), fD = V.norm(V.sub(dlBot.handL.p, dlBot.farm1L.p));
  const dlArm = Math.acos(Math.max(-1, Math.min(1, V.dot(uD, fD)))) * 180 / Math.PI;
  assert(dlArm < 18, 'Deadlift bottom arms must stay straight, got ' + dlArm.toFixed(1));
  // Floor-contact push-up & mountain climber lock check (zero floating/explosive lift-off)
  ['male', 'female'].forEach(sex => {
    const Js = global.IronPulseBodies[sex].head.joints, sc = Motion.SCALE[sex];
    [['pushup', 0.055], ['pushup_diamond', 0.055], ['pushup_decline', 0.055], ['pushup_incline', 0.455], ['pike_pushup', 0.055], ['mountain_climber', 0.055]].forEach(([name, expY]) => {
      [0, 0.25, 0.5, 0.75, 1].forEach(p => {
        const W = Motion.solve(Js, Motion.MOVES[name].pose(p), sc, { still: true });
        const err = Math.abs(W.handL.p[1] - expY * sc);
        assert(err <= 0.015, sex + ' ' + name + ' p=' + p + ' floating hand error: ' + err.toFixed(3));
      });
    });
  });
});

if (!process.exitCode) console.log('\nAll ' + n + ' checks passed');
