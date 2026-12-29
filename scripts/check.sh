#!/usr/bin/env bash
set -euo pipefail

echo "==> Running contact API unit tests"
(cd api && npm test)

echo "==> Checking site content invariants"
if grep -q '(2:1)' site/index.html; then
  echo "ERROR: Unexpected diploma grade '(2:1)' found in site/index.html"
  exit 1
fi
grep -q 'const FORM_ENDPOINT = "/api/contact";' site/index.html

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
