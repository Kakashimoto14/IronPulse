(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var F = node ? require('../data/foods.js') : root.IronPulseFoods;

  var LIST = F.ROWS.map(function (r) {
    return { id: r[0], name: r[1], words: r[2], group: F.GROUPS[r[3]], per: { kcal: r[4][0], p: r[4][1], f: r[4][2], c: r[4][3], fi: r[4][4] }, portions: r[5].map(function (x) { return { label: x[0], g: x[1] }; }), dish: !!r[6] };
  });
  var MAP = {}; LIST.forEach(function (f) { MAP[f.id] = f; });

  var AIMS = {
    lose:   { name: 'Cutting (lose fat)', line: 'A moderate deficit, never more than 20% below maintenance.' },
    keep:   { name: 'Maintenance',        line: 'Eat near maintenance to hold weight and fuel training.' },
    recomp: { name: 'Body recomposition', line: 'Near-maintenance calories with high protein (~2 g/kg) for gradual simultaneous progress.' },
    gain:   { name: 'Lean bulk',          line: 'A controlled 150-300 kcal surplus to prioritize muscle gain.' }
  };
  var LIFESTYLES = { sitting: ['Mostly sitting', 1.3], feet: ['On my feet a lot', 1.45], physical: ['Physical work', 1.6] };

  function plain(s) { s = String(s || '').toLowerCase(); return (s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s).replace(/[^a-z0-9 ]+/g, ' ').trim(); }
  // One missing, extra or swapped letter still finds the food
  function near(a, b) {
    if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, miss = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++miss > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; } }
    }
    return miss + (a.length - i) + (b.length - j) <= 1;
  }
  function search(q, own, limit) {
    var words = plain(q).split(' ').filter(Boolean); if (!words.length) return [];
    return (own || []).concat(LIST).map(function (f, idx) {
      var n = plain(f.name), all = (n + ' ' + plain(f.words)).split(' '), s = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], b = 0;
        all.forEach(function (x, k) { var v = x === w ? 5 : x.indexOf(w) === 0 ? 4 : near(w, x) ? 2 : x.indexOf(w) > 0 && w.length > 2 ? 1 : 0; if (v && k < n.split(' ').length) v += 1; if (v && k < 2) v += 1; b = Math.max(b, v); });
        if (!b) return null; s += b;
      }
      return { f: f, s: s - n.length / 400 - idx / 300 + (f.own ? 2 : 0) };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).slice(0, limit || 25).map(function (r) { return r.f; });
  }

  function amounts(per, g) { var k = g / 100; return { kcal: Math.round(per.kcal * k), p: Math.round(per.p * k * 10) / 10, f: Math.round(per.f * k * 10) / 10, c: Math.round(per.c * k * 10) / 10, fi: Math.round((per.fi || 0) * k * 10) / 10 }; }
  function total(items) {
    return (items || []).reduce(function (t, i) { ['kcal', 'p', 'f', 'c', 'fi'].forEach(function (k) { t[k] += Number(i[k]) || 0; }); return t; }, { kcal: 0, p: 0, f: 0, c: 0, fi: 0 });
  }

  function bmr(p) { return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'female' ? -161 : 5); }
  function formula(p, prefs) {
    var life = (LIFESTYLES[prefs.lifestyle] || LIFESTYLES.sitting)[1];
    return bmr(p) * life + (p.daysPerWeek || 3) * (p.sessionMinutes || 60) * 4.5 * p.weightKg / 70 / 7;
  }
  function aimFor(p, prefs) {
    var aim = prefs.aim || ({ lean: 'lose', muscle: 'gain' })[p.goal] || 'keep', why = '';
    var bmi = p.weightKg / Math.pow(p.heightCm / 100, 2);
    if ((aim === 'lose' || aim === 'gain') && p.age < 18) { aim = 'keep'; why = 'Under 18, IronPulse uses supportive maintenance guidance instead of automated cutting or bulking prescriptions.'; }
    else if (aim === 'lose' && bmi < 18.5) { aim = 'keep'; why = 'Your weight is already on the low side for your height, so IronPulse does not set a deficit.'; }
    return { aim: aim, why: why };
  }

  /* What the log says you burn: average intake against the weight trend over three weeks.
     Needs enough logged days and weigh-ins, and may move the formula by at most 15%. */
  function learned(state, now, base) {
    var x = [], y = [], sum = 0, n = 0, day = 864e5;
    (state.bodyLogs || []).forEach(function (l) { var t = new Date(l.date + 'T12:00:00').getTime(); if (now - t <= 28 * day && l.weightKg > 0) { x.push((t - now) / day); y.push(l.weightKg); } });
    Object.keys(state.food || {}).forEach(function (k) {
      var t = new Date(k + 'T12:00:00').getTime(), kc = total(state.food[k]).kcal;
      if (now - t > 28 * day || now - t < 0.4 * day) return;
      if (kc > base * 0.45) { sum += kc; n++; }
    });
    if (n < 14 || x.length < 5 || Math.max.apply(null, x) - Math.min.apply(null, x) < 14) return null;
    var mx = x.reduce(function (a, b) { return a + b; }) / x.length, my = y.reduce(function (a, b) { return a + b; }) / y.length, a = 0, b = 0;
    x.forEach(function (v, i) { a += (v - mx) * (y[i] - my); b += (v - mx) * (v - mx); });
    var burn = sum / n - a / b * 7700;
    return Math.max(base * 0.85, Math.min(base * 1.15, burn));
  }

  function targets(state, now) {
    var p = state.profile, prefs = state.foodPrefs || {}, base = formula(p, prefs), real = learned(state, now || Date.now(), base), burn = real || base, a = aimFor(p, prefs);
    var kcal = burn;
    if (a.aim === 'lose') {
      kcal = burn - Math.min(burn * 0.2, p.weightKg * 0.007 * 7700 / 7);
      kcal = Math.max(kcal, bmr(p), p.sex === 'female' ? 1200 : 1500);
    } else if (a.aim === 'gain') kcal = burn + Math.min(300, burn * 0.1);
    kcal = Math.round(kcal / 10) * 10;
    var ref = Math.min(p.weightKg, 27 * Math.pow(p.heightCm / 100, 2)); // protein follows lean size, not body fat
    var protein = Math.round(ref * (a.aim === 'lose' || a.aim === 'recomp' ? 2.0 : 1.75) / 5) * 5, fat = Math.round(Math.max(ref * 0.8, kcal * 0.25 / 9) / 5) * 5;
    return { kcal: kcal, p: protein, f: fat, c: Math.max(80, Math.round((kcal - protein * 4 - fat * 9) / 4 / 5) * 5), fi: Math.round(kcal / 1000 * 14), burn: Math.round(burn / 10) * 10, fromLog: !!real, aim: a.aim, note: a.why };
  }

  var MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
  function mealNow(h) { return h >= 4 && h < 10.5 ? 0 : h >= 10.5 && h < 15 ? 1 : h >= 17 && h < 22 ? 2 : 3; }

  // Things eaten most often, for one-tap logging
  function frequent(state, meal, limit) {
    var seen = {};
    Object.keys(state.food || {}).sort().slice(-45).forEach(function (k, d) { state.food[k].forEach(function (i) {
      var id = plain(i.name); var s = seen[id] = seen[id] || { item: i, n: 0 };
      s.item = i; s.n += (i.meal === meal ? 2 : 0.6) * (1 + d / 45);
    }); });
    return Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, limit || 8).map(function (s) { return s.item; });
  }

  // Foods that would close the protein gap without going past the calories left
  function ideas(left) {
    if (left.p < 15 || left.kcal < 80) return [];
    var picks = ['u05064', 'u01129', 'u15121', 'u01256', 'u14066', 'u15262', 'u16160', 'dprotein_shake_with_milk', 'dtinolang_manok', 'u15202'];
    return picks.map(function (id) { return MAP[id]; }).filter(Boolean).map(function (f) { return { f: f, por: f.portions[0], n: amounts(f.per, f.portions[0].g) }; })
      .filter(function (o) { return o.n.kcal <= left.kcal && o.n.p <= left.p + 15; }).sort(function (a, b) { return Math.abs(left.p - a.n.p) - Math.abs(left.p - b.n.p); }).slice(0, 3);
  }


  function daySplitTargets(state, isTrainingDay, now) {
    var base = targets(state, now);
    if (isTrainingDay) {
      var cAdd = Math.round(base.c * 0.1 / 5) * 5;
      return Object.assign({}, base, { kcal: base.kcal + cAdd * 4, c: base.c + cAdd, dayType: 'Training day (+carbs for fuel)' });
    }
    var cSub = Math.round(base.c * 0.08 / 5) * 5;
    return Object.assign({}, base, { kcal: Math.max(1200, base.kcal - cSub * 4), c: Math.max(80, base.c - cSub), dayType: 'Rest day (steady protein)' });
  }

  var MEAL_TEMPLATES = [
    {
      id: 'ph_budget_muscle',
      name: 'Pinoy Budget High-Protein',
      note: 'Carinderia & palengke friendly (~₱180-260/day). Recipe values are estimates.',
      meals: [
        { meal: 0, items: [['u01129', 150], ['dboiled_saba', 95]] },
        { meal: 1, items: [['dchicken_inasal', 210], ['u20045', 200]] },
        { meal: 2, items: [['dcentury_tuna_water', 110], ['dtokwa_firm', 120], ['u20045', 160]] },
        { meal: 3, items: [['dtaho_warm', 220]] }
      ]
    },
    {
      id: 'ph_lean_cut',
      name: 'Pinoy Lean Cut',
      note: 'High satiety with soups, fish, eggs, and moderate rice.',
      meals: [
        { meal: 0, items: [['u01129', 150], ['dboiled_kamote', 150]] },
        { meal: 1, items: [['dsinigang_na_hipon', 320], ['u20045', 150]] },
        { meal: 2, items: [['ddaing_na_bangus', 150], ['dmonggo_guisado', 240]] },
        { meal: 3, items: [['dcentury_tuna_water', 110]] }
      ]
    },
    {
      id: 'ph_lean_bulk',
      name: 'Pinoy Lean Bulk',
      note: 'Higher rice & protein portions for steady training recovery.',
      meals: [
        { meal: 0, items: [['dtapsilog', 360], ['u01129', 50]] },
        { meal: 1, items: [['dchicken_inasal', 210], ['u20045', 260], ['dtortang_talong', 165]] },
        { meal: 2, items: [['dtokwat_baboy', 180], ['u20045', 220]] },
        { meal: 3, items: [['dprotein_shake_with_milk', 276], ['dboiled_saba', 190]] }
      ]
    }
  ];

  function buildTemplatePlan(templateId) {
    var tpl = MEAL_TEMPLATES.filter(function (t) { return t.id === templateId; })[0] || MEAL_TEMPLATES[0];
    var entries = [], totals = { kcal: 0, p: 0, c: 0, f: 0, fi: 0 }, groceryMap = {};
    tpl.meals.forEach(function (m) {
      m.items.forEach(function (pair) {
        var f = MAP[pair[0]]; if (!f) return;
        var a = amounts(f.per, pair[1]);
        entries.push({ id: f.id, name: f.name, grams: pair[1], meal: m.meal, kcal: a.kcal, p: a.p, c: a.c, f: a.f, fi: a.fi, est: f.dish ? 1 : undefined });
        ['kcal', 'p', 'c', 'f', 'fi'].forEach(function (k) { totals[k] = Math.round((totals[k] + a[k]) * 10) / 10; });
        groceryMap[f.name] = (groceryMap[f.name] || 0) + pair[1];
      });
    });
    var grocery = Object.keys(groceryMap).map(function (name) { return { name: name, qty: groceryMap[name] + ' g', done: false }; });
    return { template: tpl, entries: entries, totals: totals, grocery: grocery };
  }

  var api = { FOODS: LIST, FOOD_MAP: MAP, GROUPS: F.GROUPS, AIMS: AIMS, LIFESTYLES: LIFESTYLES, MEALS: MEALS, MEAL_TEMPLATES: MEAL_TEMPLATES, daySplitTargets: daySplitTargets, buildTemplatePlan: buildTemplatePlan, search: search, amounts: amounts, total: total, targets: targets, bmr: bmr, mealNow: mealNow, frequent: frequent, ideas: ideas };
  if (node) module.exports = api;
  root.IronPulseNutrition = api;
})(typeof window !== 'undefined' ? window : globalThis);
