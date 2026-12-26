#!/usr/bin/env bash
# Assembles the public website in site/: the landing page plus the app itself, running in the browser.
# Preview it with:  ./scripts/build-site.sh && npx serve site
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

bash scripts/fetch-vision.sh
rm -rf site
mkdir -p site/app
cp -R docs/. site/
cp -R assets/www/. site/app/
touch site/.nojekyll
echo "Built site/ ($(du -sh site | cut -f1))"
