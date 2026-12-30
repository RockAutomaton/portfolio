#!/usr/bin/env bash
set -euo pipefail

echo "==> Building Tailwind CSS"
npm run build:css

echo "==> Running contact API unit tests"
(cd api && npm test)

echo "==> Syntax-checking client scripts"
node --check site/assets/theme-init.js
node --check site/assets/app.js
node --check site/assets/tools.js

echo "==> Checking site invariants"
if grep -q '(2:1)' site/index.html; then
  echo "ERROR: Unexpected diploma grade '(2:1)' found in site/index.html"
  exit 1
fi
if grep -qi 'cundick' site/index.html site/tools.html site/404.html; then
  echo "ERROR: Full surname found in public HTML; use 'Ethan C' instead."
  exit 1
fi
if grep -qi 'grosvenor' site/index.html site/tools.html site/404.html; then
  echo "ERROR: Current employer name found in public HTML; keep it anonymised."
  exit 1
fi
if grep -q 'cdn.tailwindcss.com' site/index.html; then
  echo "ERROR: Tailwind CDN script should not be present in site/index.html"
  exit 1
fi
if grep -qE 'fonts\.googleapis\.com|fonts\.gstatic\.com' site/index.html site/staticwebapp.config.json; then
  echo "ERROR: External Google Fonts reference found; fonts should be self-hosted."
  exit 1
fi

test -s site/assets/styles.css
test -s site/assets/app.js
test -s site/assets/theme-init.js
test -s site/favicon.svg
test -s site/og-card.png
test -s site/og-tools.png
test -s site/404.html
test -s site/tools.html
test -s site/assets/tools.js
test -s site/Rock-Automaton-Ethan-C-CV.pdf
test -s site/assets/repos.json
test -s site/assets/models.json

for font_file in \
  site/assets/fonts/ibm-plex-sans-latin-400-normal.woff2 \
  site/assets/fonts/ibm-plex-sans-latin-500-normal.woff2 \
  site/assets/fonts/ibm-plex-sans-latin-600-normal.woff2 \
  site/assets/fonts/ibm-plex-mono-latin-400-normal.woff2 \
  site/assets/fonts/ibm-plex-mono-latin-500-normal.woff2; do
  test -s "$font_file"
done

grep -q "const FORM_ENDPOINT = '/api/contact';" site/assets/app.js
grep -q 'property="og:image"' site/tools.html
grep -q '"route": "/tools"' site/staticwebapp.config.json
grep -qE '/assets/styles\.css\?v=[a-f0-9]{8}' site/index.html
grep -qE '/assets/app\.js\?v=[a-f0-9]{8}' site/index.html
grep -qE '/assets/theme-init\.js\?v=[a-f0-9]{8}' site/index.html
grep -qE '/assets/styles\.css\?v=[a-f0-9]{8}' site/404.html
grep -qE '/assets/app\.js\?v=[a-f0-9]{8}' site/404.html
grep -qE '/assets/styles\.css\?v=[a-f0-9]{8}' site/tools.html
grep -qE '/assets/tools\.js\?v=[a-f0-9]{8}' site/tools.html
grep -qE '/assets/theme-init\.js\?v=[a-f0-9]{8}' site/tools.html

python3 - <<'PY'
import re, html
s = open('site/index.html', encoding='utf-8').read()
offers = [html.unescape(x) for x in re.findall(r'data-offer="([^"]+)"', s)]
opts = [html.unescape(x) for x in re.findall(r'<option value="([^"]+)"', s)]
assert offers, 'No data-offer attributes found'
assert all(o in opts for o in offers), f'data-offer mismatch: {offers} not in {opts}'
print(f"Verified {len(offers)} data-offer bindings match <select id='offer'>.")
PY

echo "==> Validating Bicep templates"
if command -v az >/dev/null 2>&1 && az bicep version >/dev/null 2>&1; then
  az bicep lint --file infra/main.bicep
  az bicep build --file infra/main.bicep --stdout > /dev/null
  az bicep build-params --file infra/main.bicepparam --stdout > /dev/null
else
  bicep lint infra/main.bicep
  bicep build infra/main.bicep --stdout > /dev/null
  bicep build-params infra/main.bicepparam --stdout > /dev/null
fi

echo "All checks passed."
