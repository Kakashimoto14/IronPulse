#!/usr/bin/env python3
"""Builds assets/www/js/data/foods.js from the USDA SR28 abbreviated table (public domain).
usage: build.py path/to/ABBREV.txt
Dishes are added up from cooked USDA ingredients in dishes.txt, so they are estimates and the app says so."""
import sys, json, os, re
here = os.path.dirname(os.path.abspath(__file__))
T = {}
for l in open(sys.argv[1], encoding='latin1'):
    c = [x.strip('~') for x in l.rstrip('\r\n').split('^')]
    f = lambda i: float(c[i] or 0)
    T[c[0]] = (c[1], f(3), f(4), f(5), f(7), f(8))
def find(*w):
    r = sorted((c for c in T if all(x in T[c][0] for x in w)), key=lambda c: len(T[c][0]))
    if not r: sys.exit('nothing for %s' % (w,))
    return r[0]
# ingredients that only dishes use
A = {'LW': find('WONTON WRAPPERS'), 'PLANT': find('PLANTAINS'), 'COCOA': find('COCOA', 'PDR', 'UNSWTND'), 'TAP': find('TAPIOCA', 'PEARL', 'DRY'),
     'RICEF': find('RICE FLR', 'WHITE'), 'FLOUR': '20081', 'CREAM': find('CREAM', 'FLUID', 'LT'), 'EGGY': find('EGG', 'YOLK', 'RAW', 'FRSH'), 'LK': '10005'}
if '-v' in sys.argv: print({k: T[v][0] for k, v in A.items()})
def rnd(v): return [round(v[0]), round(v[1], 1), round(v[2], 1), round(v[3], 1), round(v[4], 1)]
def lines(name):
    group = ''
    for l in open(os.path.join(here, name), encoding='utf8'):
        l = l.strip()
        if not l or l[0] == '#': continue
        if l[0] == '[': group = l[1:-1]; continue
        yield group, l.split('|')
out, groups = [], []
for g, (code, name, words, por) in lines('foods.txt'):
    if code not in T: sys.exit('missing ' + code + ' ' + name)
    if '-v' in sys.argv: print(code, name, '<-', T[code][0], T[code][1])
    if g not in groups: groups.append(g)
    ps = [[p.rsplit('=', 1)[0], float(p.rsplit('=', 1)[1])] for p in por.split(';')]
    out.append(['u' + code, name, words, groups.index(g), rnd(T[code][1:]), ps])
for g, (name, words, label, rec) in lines('dishes.txt'):
    if g not in groups: groups.append(g)
    tot, grams = [0] * 5, 0
    for part in rec.split('+'):
        k, w = part.split('*'); w = float(w); k = A.get(k, k)
        grams += w
        for i in range(5): tot[i] += T[k][1 + i] * w / 100
    per = [x / grams * 100 for x in tot]
    out.append(['d' + re.sub('[^a-z]+', '_', name.lower()).strip('_'), name, words, groups.index(g), rnd(per), [[label, round(grams)]], 1])
    if '-v' in sys.argv: print(name, round(grams), 'g', [round(x) for x in tot])
js = '/* Built by tools/food/build.py. Values per 100 g: kcal, protein, fat, carbs, fibre.\n   Single foods: USDA National Nutrient Database SR28, public domain. Dishes: estimated from USDA ingredients. */\n'
js += '(function (root) {\n  var api = { GROUPS: ' + json.dumps(groups, ensure_ascii=False) + ', ROWS: [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in out).replace('.0,', ',').replace('.0]', ']') + '\n] };\n'
js += "  if (typeof module !== 'undefined' && module.exports) module.exports = api;\n  root.IronPulseFoods = api;\n})(typeof window !== 'undefined' ? window : globalThis);\n"
open(os.path.join(here, '../../assets/www/js/data/foods.js'), 'w', encoding='utf8').write(js)
print(len(out), 'foods')
