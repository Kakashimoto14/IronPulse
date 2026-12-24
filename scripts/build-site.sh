#!/usr/bin/env bash
# Assembles the public website in site/: the landing page plus the app itself, running in the browser.
# Preview it with:  ./scripts/build-site.sh && npx serve site
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

rm -rf site
mkdir -p site/app
cp -R docs/. site/
cp -R assets/www/. site/app/
touch site/.nojekyll

# The avatar files are source data for the mesh tools; the app never loads them (3 MB saved)
rm -f site/app/js/data/avatar-male.js site/app/js/data/avatar-female.js
echo "Built site/ ($(du -sh site | cut -f1))"
