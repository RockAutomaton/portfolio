#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

EDGE_BIN="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
if [[ ! -x "$EDGE_BIN" ]]; then
  echo "ERROR: Microsoft Edge not found at $EDGE_BIN"
  exit 1
fi

echo "==> Building Tailwind CSS"
npm run build:css

PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')"
SERVER_LOG="$(mktemp)"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory site >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
  rm -f "$SERVER_LOG"
}
trap cleanup EXIT

# Wait briefly for HTTP server
for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
    break
  fi
  sleep 0.1
done

OUT_PDF="$ROOT_DIR/site/Rock-Automaton-Ethan-C-CV.pdf"
echo "==> Rendering $OUT_PDF"
"$EDGE_BIN" \
  --headless=new \
  --disable-gpu \
  --no-pdf-header-footer \
  --virtual-time-budget=3000 \
  --print-to-pdf="$OUT_PDF" \
  "http://127.0.0.1:${PORT}/" >/dev/null 2>&1

test -s "$OUT_PDF"

if command -v gs >/dev/null 2>&1; then
  PAGES="$(gs -q -dNODISPLAY -dNOSAFER -c "($OUT_PDF) (r) file runpdfbegin pdfpagecount = quit" | tr -d '[:space:]')"
  echo "==> PDF page count: $PAGES"
  if [[ "$PAGES" != "1" ]]; then
    echo "ERROR: Expected 1-page PDF CV, got $PAGES pages."
    exit 1
  fi
fi

ls -lh "$OUT_PDF"
