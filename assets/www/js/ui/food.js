(function (root) {
  'use strict';
  var App = root.App, F = root.IronPulseNutrition, Coach = root.IronPulseCoach, esc = App.esc;
  var key = null, meal = 0;
  function dayKey() { return key || App.day(); }
  function items(k) { return App.state.food[k || dayKey()] || []; }
  function r1(v) { return Math.round(v * 10) / 10; }

  App.views.food = {
    html: function () {
      var k = dayKey(), today = k === App.day(), now = App.now(), t = F.targets(App.state, now), e = F.total(items(k)), left = t.kcal - e.kcal, ideas = today && e.kcal > 0 && new Date(now).getHours() >= 14 ? F.ideas({ p: t.p - e.p, kcal: left }) : [];
      var h = App.state.hydration, cups = h.date === App.day() ? h.waterCups : 0;
      function macro(n, v, goal) { return '<div><b class="num" style="white-space:nowrap">' + Math.round(v) + '<span class="dim small" style="font-weight:400;font-stretch:100%"> / ' + goal + ' g</span></b><div class="meter"><i style="width:' + Math.min(100, v / goal * 100) + '%"></i></div><span class="dim small">' + n + '</span></div>'; }
      return '<div class="head" style="align-items:center"><button type="button" class="icon" style="margin:0 0 0 -12px" data-do="foodDay" data-arg="-1" aria-label="Day before">' + App.icon('back') + '</button><button type="button" style="font-weight:650;min-height:48px" data-do="foodDay" data-arg="0">' + (today ? 'Today' : App.date(k, { weekday: 'long', month: 'short', day: 'numeric' })) + '</button><button type="button" class="icon" style="margin:0 -12px 0 0;transform:scaleX(-1);' + (today ? 'visibility:hidden' : '') + '" data-do="foodDay" data-arg="1" aria-label="Day after">' + App.icon('back') + '</button></div>' +
        '<div class="pad" style="padding-top:14px"><div class="wide big num">' + App.fmt(Math.abs(left)) + ' <small>kcal ' + (left >= 0 ? 'left' : 'over') + '</small></div><div class="meter" style="margin:16px 0 10px"><i style="width:' + Math.min(100, e.kcal / t.kcal * 100) + '%"></i></div><p class="dim small">' + App.fmt(e.kcal) + ' of ' + App.fmt(t.kcal) + ' eaten.' + (left < 0 ? ' One day over changes nothing. The week is what counts.' : '') + ' <button type="button" class="link" style="padding:4px 0" data-do="foodGoal">Change target</button></p><div class="macros" style="margin-top:18px">' + macro('Protein', e.p, t.p) + macro('Carbs', e.c, t.c) + macro('Fat', e.f, t.f) + '</div>' +
        '<div class="btns" style="margin-top:26px"><button type="button" class="btn" style="flex:2" data-do="addFood">' + App.icon('plus') + 'Add food</button><button type="button" class="btn alt" data-do="mealTemplates">Meal plans</button><button type="button" class="btn alt" data-do="grocerySheet">Grocery</button></div></div>' +
        F.MEALS.map(function (m, i) { var l = items(k).map(function (x, n) { return [x, n]; }).filter(function (x) { return x[0].meal === i; }), s = F.total(l.map(function (x) { return x[0]; }));
          return '<section class="block" style="padding-top:30px"><div class="split" style="align-items:center"><h2>' + m + '</h2><div style="display:flex;align-items:center;gap:8px">' + (l.length ? '<span class="dim num">' + App.fmt(s.kcal) + ' kcal</span>' : '') + '<button type="button" class="icon" style="margin:0 -12px 0 0" data-do="addFood" data-arg="' + i + '" aria-label="Add to ' + m.toLowerCase() + '">' + App.icon('plus') + '</button></div></div>' + (l.length ? '<ul class="rows">' + l.map(function (x) { return '<li><button type="button" class="row" style="min-height:56px" data-do="editFood" data-arg="' + x[1] + '"><div class="grow"><h3>' + esc(x[0].name) + '</h3><p>' + (x[0].grams ? App.fmt(x[0].grams) + ' g, ' : '') + Math.round(x[0].p) + ' g protein' + (x[0].est ? ', estimate' : '') + '</p></div><div class="val">' + App.fmt(x[0].kcal) + '</div></button></li>'; }).join('') + '</ul>' : '') + '</section>'; }).join('') +
        (ideas.length ? '<section class="block"><h2>' + Math.round(t.p - e.p) + ' g of protein to go</h2><ul class="rows">' + ideas.map(function (o) { return '<li><button type="button" class="row" style="min-height:56px" data-do="food" data-arg="' + o.f.id + '"><div class="grow"><h3>' + esc(o.f.name) + '</h3><p>' + esc(o.por.label) + '</p></div><div class="val">' + Math.round(o.n.p) + ' g<small>' + o.n.kcal + ' kcal</small></div></button></li>'; }).join('') + '</ul></section>' : '') +
        (today ? '<section class="block"><div class="split" style="align-items:center"><div><h2>Water</h2><p class="dim small">' + App.plural(cups, 'glass').replace('glasss', 'glasses') + ', about ' + r1(cups * 0.25) + ' litres</p></div><div class="btns"><button type="button" class="btn alt fit" data-do="water" data-arg="-1" aria-label="One glass less"' + (cups ? '' : ' disabled') + '>&minus;</button><button type="button" class="btn alt fit" data-do="water" data-arg="1" aria-label="One glass more">+</button></div></div></section>' : '') + week(t);
    }
  };
  function week(t) {
    var d = [], n = 0, sum = 0, ps = 0; for (var i = 6; i >= 0; i--) { var k = App.day(App.now() - i * 864e5), x = F.total(items(k)); d.push({ k: k, v: x.kcal }); if (x.kcal) { n++; sum += x.kcal; ps += x.p; } }
    if (n < 2) return ''; var max = Math.max(t.kcal * 1.15, Math.max.apply(null, d.map(function (x) { return x.v; })));
    return '<section class="block"><h2>Last seven days</h2><p class="dim">On the ' + n + ' days you logged: ' + App.fmt(sum / n) + ' kcal and ' + Math.round(ps / n) + ' g of protein on average.</p><svg class="chart" viewBox="0 0 360 130" style="margin-top:14px" role="img" aria-label="Calories for each of the last seven days">' + d.map(function (x, i) { var h = x.v / max * 100; return (x.v ? '<path d="M' + (8 + i * 50) + ' 106V' + (106 - h + 4) + 'q0-4 4-4h28q4 0 4 4V106z" fill="' + (i === 6 ? 'var(--ink)' : 'var(--faint)') + '" stroke="none"><title>' + App.date(x.k) + ': ' + App.fmt(x.v) + ' kcal</title></path>' : '') + '<text x="' + (26 + i * 50) + '" y="124" text-anchor="middle">' + 'SMTWTFS'[new Date(x.k + 'T12:00:00').getDay()] + '</text>'; }).join('') + '<path d="M0 ' + (106 - t.kcal / max * 100) + 'H360" stroke="var(--hot)" stroke-width="1.5"/><path d="M0 106H360" stroke="var(--line)" stroke-width="1"/></svg><p class="dim small">The red line is your target.</p></section>';
  }

  function log(x, m, silent) {
    var k = dayKey(), l = App.state.food[k] = App.state.food[k] || []; x.meal = m; l.push(x); App.save();
    if (!silent) App.toast(x.name + ' added to ' + F.MEALS[m].toLowerCase(), function () { var i = l.indexOf(x); if (i !== -1) l.splice(i, 1); App.save(); App.refresh(); });
  }
  function entry(f, g) { return Object.assign({ id: f.id, name: f.name, grams: Math.round(g), est: f.dish ? 1 : undefined }, F.amounts(f.per, g)); }
  function byId(id) { return F.FOOD_MAP[id] || App.state.myFoods.filter(function (f) { return f.id === id; })[0]; }
  function mealSeg() { return '<div class="seg" style="margin:14px 0">' + F.MEALS.map(function (m, i) { return '<button type="button" class="' + (i === meal ? 'on' : '') + '" data-do="meal" data-arg="' + i + '">' + m + '</button>'; }).join('') + '</div>'; }

  function addPage() {
    App.open({ label: 'Add food', html: function () { return App.bar('Add food') + '<div class="pad"><input class="input" id="food-q" type="search" placeholder="Adobo, banana, protein shake" aria-label="Search food" autocomplete="off">' + mealSeg() + '</div><div class="scroll pad" id="food-list"></div>'; },
      mount: function (el) { var i = el.querySelector('#food-q'); i.oninput = function () { results(i.value); }; results(''); setTimeout(function () { i.focus(); }, 50); } });
  }
  function results(q) {
    var el = document.getElementById('food-list'), hits = F.search(q, App.state.myFoods), often = q ? [] : F.frequent(App.state, meal, 12);
    var foot = '<div style="padding-top:8px"><button type="button" class="link" data-do="quick">' + (q ? 'Not here? Type the numbers yourself' : 'Type the numbers yourself') + '</button></div>';
    if (!q) el.innerHTML = (often.length ? '<h3 style="margin:6px 0 10px">You often eat</h3><ul class="rows">' + often.map(function (x, i) { return '<li><button type="button" class="row" style="min-height:56px" data-do="again" data-arg="' + i + '"><div class="grow"><h3>' + esc(x.name) + '</h3><p>' + (x.grams ? x.grams + ' g' : 'Same as last time') + '</p></div><div class="val">' + App.fmt(x.kcal) + '</div></button></li>'; }).join('') + '</ul>' : '<p class="lede" style="padding:8px 0">Search ' + F.FOODS.length + ' foods, including Filipino dishes. It works without internet.</p>') + foot;
    else el.innerHTML = (hits.length ? '<ul class="rows">' + hits.map(function (f) { var p = f.portions[0]; return '<li><button type="button" class="row" style="min-height:56px" data-do="food" data-arg="' + f.id + '"><div class="grow"><h3>' + esc(f.name) + '</h3><p>' + esc(p.label) + (f.dish ? ', estimate' : f.own ? ', yours' : '') + '</p></div><div class="val">' + App.fmt(F.amounts(f.per, p.g).kcal) + '</div></button></li>'; }).join('') + '</ul>' : '<p class="lede" style="padding:8px 0">Nothing for “' + esc(q) + '”.</p>') + foot;
    App.actions.again = function (i) { var x = Object.assign({}, often[i]); log(x, meal); App.back(); App.refresh(); };
  }

  function foodSheet(f, edit) {
    var por = f.portions[0], count = 1, custom = false, old = edit != null ? items()[edit] : null, ps = f.portions.concat(f.portions.some(function (p) { return p.g === 100; }) ? [] : [{ label: '100 g', g: 100 }]);
    if (old) { var hit = f.portions.filter(function (p) { return old.grams % p.g < 0.6; })[0]; if (hit) { por = hit; count = Math.round(old.grams / hit.g); } else custom = true; }
    var g = old ? old.grams : por.g; if (old) meal = old.meal;
    function draw() {
      var a = F.amounts(f.per, g);
      App.keepSheet(function () { App.sheet(f.name, '<div class="wide big num" style="font-size:44px">' + App.fmt(a.kcal) + ' <small>kcal</small></div><p class="dim num" style="margin:8px 0 18px">' + a.p + ' g protein, ' + a.c + ' g carbs, ' + a.f + ' g fat</p><div class="chips" style="margin-bottom:14px">' + ps.map(function (p, i) { return '<button type="button" class="chip' + (!custom && p.g === por.g ? ' on' : '') + '" data-do="fPor" data-arg="' + i + '">' + esc(p.label) + '</button>'; }).join('') + '</div><div class="grid2"><label class="field"><span>How many</span></label><label class="field"><span>Weight, g</span></label></div><div class="grid2">' + App.stepper('f-n', custom ? r1(g / por.g) : count, 0.5, 0, 50, 'amount') + App.stepper('f-g', Math.round(g), 10, 0, 3000, 'grams') + '</div>' + mealSeg() +
        (f.dish ? '<p class="dim small" style="margin-bottom:14px">An estimate from a typical recipe. Home cooking varies, mostly by oil.</p>' : '') + '<div class="btns"><button type="button" class="btn" style="flex:2" data-do="fAdd"' + (g > 0 ? '' : ' disabled') + '>' + (old ? 'Save' : 'Add') + '</button>' + (old ? '<button type="button" class="btn alt" data-do="fDel" data-arg="' + edit + '">Delete</button>' : f.own ? '<button type="button" class="btn alt" data-do="fForget" data-arg="' + f.id + '">Forget</button>' : '') + '</div>'); });
      document.getElementById('f-n').onchange = function () { count = App.num(this.value, 0, 50, count); g = count * por.g; custom = false; draw(); };
      document.getElementById('f-g').onchange = function () { g = App.num(this.value, 0, 3000, g); custom = true; draw(); };
    }
    draw();
    App.actions.fPor = function (i) { por = ps[i]; count = 1; custom = false; g = por.g; draw(); };
    App.actions.fAdd = function () { var x = entry(f, g); App.closeSheet(); if (old) { Object.assign(old, x, { meal: meal }); App.save(); } else { log(x, meal); if (App.top()) App.back(); } App.refresh(); };
    App.actions.meal = function (i) { meal = Number(i); if (App.sheetOpen()) draw(); else segs(); };
  }
  function numbersSheet(edit) {
    var x = edit != null ? items()[edit] : { name: (document.getElementById('food-q') || {}).value || '', kcal: '', p: '', c: '', f: '' }; if (edit != null) meal = x.meal;
    function box(id, label, v) { return '<label class="field"><span>' + label + '</span><input class="input num" id="' + id + '" type="number" inputmode="decimal" value="' + v + '"></label>'; }
    App.sheet(edit != null ? 'Change entry' : 'Your own food', '<div class="stack"><label class="field"><span>Name</span><input class="input" id="q-name" maxlength="60" value="' + esc(x.name) + '"></label><div class="grid2">' + box('q-kcal', 'Calories', x.kcal) + box('q-p', 'Protein, g', x.p) + box('q-c', 'Carbs, g', x.c) + box('q-f', 'Fat, g', x.f) + '</div></div>' + mealSeg() + (edit == null ? '<button type="button" class="pick many on" id="q-keep" style="margin-bottom:16px" aria-pressed="true" data-do="qKeep"><div class="grow"><p style="font-size:16px;color:var(--ink);margin:0">Remember it for next time</p></div><i></i></button>' : '') + '<div class="btns"><button type="button" class="btn" style="flex:2" data-do="qSave">Save</button>' + (edit != null ? '<button type="button" class="btn alt" data-do="fDel" data-arg="' + edit + '">Delete</button>' : '') + '</div>', { focus: '#q-name' });
    App.actions.meal = function (i) { meal = Number(i); segs(); };
    App.actions.qKeep = function (_, b) { b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on')); };
    App.actions.qSave = function () {
      var v = function (id, m) { return App.num(document.getElementById(id).value, 0, m, 0); }, n = document.getElementById('q-name').value.trim() || 'Food', y = { name: n, kcal: Math.round(v('q-kcal', 9000)), p: v('q-p', 900), c: v('q-c', 1500), f: v('q-f', 900) };
      if (!y.kcal) y.kcal = Math.round(y.p * 4 + y.c * 4 + y.f * 9); if (!y.kcal) return App.toast('Add the calories, or at least one of protein, carbs and fat');
      if (edit != null) { Object.assign(x, y, { meal: meal }); App.save(); }
      else {
        if (document.getElementById('q-keep').classList.contains('on')) { var f = { id: 'm' + App.now(), name: n, words: '', own: true, per: { kcal: y.kcal, p: y.p, f: y.f, c: y.c, fi: 0 }, portions: [{ label: '1 serving', g: 100 }] }; App.state.myFoods = App.state.myFoods.filter(function (o) { return o.name !== n; }); App.state.myFoods.push(f); }
        log(Object.assign({ fi: 0 }, y), meal);
      }
      App.closeSheet(); if (App.top()) App.back(); App.refresh();
    };
  }
  function segs() { document.querySelectorAll('[data-do=meal]').forEach(function (b) { b.classList.toggle('on', Number(b.getAttribute('data-arg')) === meal); }); }

  function goalSheet() {
    var pf = App.state.foodPrefs, t = F.targets(App.state, App.now());
    App.keepSheet(function () { App.sheet('Daily target', '<div class="wide big num" style="font-size:44px">' + App.fmt(t.kcal) + ' <small>kcal</small></div><p class="dim" style="margin:8px 0 18px">' + t.p + ' g protein, ' + t.c + ' g carbs, ' + t.f + ' g fat. You burn about ' + App.fmt(t.burn) + ' a day' + (t.fromLog ? ', worked out from your own log and weight.' : '. Log food and weight for two weeks and IronPulse works out your real number.') + '</p>' + (t.note ? '<p style="margin-bottom:16px"><b>' + t.note + '</b></p>' : '') + Object.keys(F.AIMS).map(function (k) { return '<button type="button" class="pick' + (t.aim === k ? ' on' : '') + '" data-do="aim" data-arg="' + k + '"><div class="grow"><h3>' + F.AIMS[k].name + '</h3><p>' + F.AIMS[k].line + '</p></div><i></i></button>'; }).join('') + '<h3 style="margin:22px 0 10px">Outside training I am</h3><div class="chips">' + Object.keys(F.LIFESTYLES).map(function (k) { return '<button type="button" class="chip' + ((pf.lifestyle || 'sitting') === k ? ' on' : '') + '" data-do="life" data-arg="' + k + '">' + F.LIFESTYLES[k][0] + '</button>'; }).join('') + '</div><p class="dim small" style="margin-top:18px">General guidance for healthy adults, not medical advice. If you are pregnant, have a condition, or food is a hard subject for you, ask a doctor or dietitian first.</p>', { close: App.refresh }); });
  }
  Object.assign(App.actions, {
    foodDay: function (n) { n = Number(n); var d = new Date(dayKey() + 'T12:00:00'); d.setDate(d.getDate() + n); key = n ? App.day(d.getTime()) : null; if (key >= App.day()) key = null; App.go('food'); },
    addFood: function (m) { meal = m != null ? Number(m) : F.mealNow(new Date(App.now()).getHours()); App.actions.meal = function (i) { meal = Number(i); segs(); var q = document.getElementById('food-q'); if (q && !q.value) results(''); }; addPage(); },
    food: function (id) { if (App.tab === 'food' && !App.top()) meal = F.mealNow(new Date(App.now()).getHours()); foodSheet(byId(id)); }, quick: function () { numbersSheet(null); },
    editFood: function (i) { i = Number(i); var x = items()[i], f = x.id && byId(x.id); if (f && !f.own) foodSheet(f, i); else numbersSheet(i); },
    fDel: function (i) { var l = items(), x = l.splice(Number(i), 1)[0]; App.save(); App.closeSheet(); App.refresh(); App.toast(x.name + ' deleted', function () { l.splice(Number(i), 0, x); App.save(); App.refresh(); }); },
    fForget: function (id) { App.state.myFoods = App.state.myFoods.filter(function (f) { return f.id !== id; }); App.save(); App.closeSheet(); results(document.getElementById('food-q').value); },
    water: function (n) { var h = App.state.hydration; if (h.date !== App.day()) { h.date = App.day(); h.waterCups = 0; } h.waterCups = Math.max(0, h.waterCups + Number(n)); App.save(); App.refresh(); },
    mealTemplates: function () {
      App.sheet('Filipino meal templates', '<p class="dim small" style="margin-bottom:14px">Practical carinderia &amp; home meal plans. Values for cooked dishes are recipe estimates, not lab-verified.</p>' +
        F.MEAL_TEMPLATES.map(function (t) {
          var plan = F.buildTemplatePlan(t.id);
          return '<div class="tip-card" style="margin-bottom:12px"><div class="split"><h3>' + esc(t.name) + '</h3><span class="num small">' + App.fmt(plan.totals.kcal) + ' kcal · ' + Math.round(plan.totals.p) + 'g P</span></div><p class="dim small" style="margin:6px 0 12px">' + esc(t.note) + '</p><button type="button" class="btn alt" data-do="applyMealTpl" data-arg="' + t.id + '">Load into ' + (dayKey() === App.day() ? 'today' : App.date(dayKey())) + ' &amp; grocery list</button></div>';
        }).join(''));
    },
    applyMealTpl: function (id) {
      var plan = F.buildTemplatePlan(id), k = dayKey();
      App.state.food[k] = (App.state.food[k] || []).concat(plan.entries);
      App.state.groceryList = plan.grocery;
      App.state.mealPlan = id;
      App.save(); App.closeSheet(); App.refresh();
      App.toast(plan.template.name + ' added (' + plan.entries.length + ' items) & grocery list updated');
    },
    grocerySheet: function () {
      var list = App.state.groceryList || [];
      App.sheet('Grocery list', list.length
        ? '<ul class="rows">' + list.map(function (it, i) { return '<li><button type="button" class="pick many' + (it.done ? ' on' : '') + '" data-do="toggleGrocery" data-arg="' + i + '"><div class="grow"><h3>' + esc(it.name) + '</h3><p>' + esc(it.qty) + '</p></div><i></i></button></li>'; }).join('') + '</ul><button type="button" class="link" style="margin-top:12px" data-do="clearGrocery">Clear list</button>'
        : '<p class="lede">No grocery items yet. Pick a Filipino meal template to auto-build your shopping list.</p><button type="button" class="btn" style="margin-top:16px" data-do="mealTemplates">Browse meal templates</button>');
    },
    toggleGrocery: function (i) {
      i = Number(i); var list = App.state.groceryList || [];
      if (list[i]) { list[i].done = !list[i].done; App.save(); App.actions.grocerySheet(); }
    },
    clearGrocery: function () { App.state.groceryList = []; App.save(); App.closeSheet(); App.toast('Grocery list cleared'); },
    foodGoal: goalSheet, aim: function (k) { App.state.foodPrefs.aim = k; App.save(); goalSheet(); }, life: function (k) { App.state.foodPrefs.lifestyle = k; App.save(); goalSheet(); }
  });
})(window);
