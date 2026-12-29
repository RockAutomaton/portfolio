#!/usr/bin/env bash
set -euo pipefail

echo "==> Building Tailwind CSS"
npm run build:css

echo "==> Running contact API unit tests"
(cd api && npm test)

echo "==> Checking site invariants"
if grep -q '(2:1)' site/index.html; then
  echo "ERROR: Unexpected diploma grade '(2:1)' found in site/index.html"
  exit 1
fi
if grep -q 'cdn.tailwindcss.com' site/index.html; then
  echo "ERROR: Tailwind CDN script should not be present in site/index.html"
  exit 1
fi
test -s site/assets/styles.css
test -s site/assets/app.js
test -s site/assets/theme-init.js
test -s site/favicon.svg
test -s site/og-card.png
grep -q "const FORM_ENDPOINT = '/api/contact';" site/assets/app.js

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
