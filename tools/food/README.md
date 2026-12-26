# Food list

`foods.txt` picks single foods from the USDA National Nutrient Database for Standard Reference, release 28 (public domain).
`dishes.txt` describes one serving of a dish as cooked USDA ingredients. Dishes are estimates and are labelled that way in the app.

Rebuild after an edit: `python3 build.py ABBREV.txt -v`. The table is `data/ABBREV.txt` in the npm package `fda-nutrient-database`.
`-v` prints which USDA row each food uses. Read it, because a wrong code still builds.
