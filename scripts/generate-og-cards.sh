#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

EDGE_BIN="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
if [[ ! -x "$EDGE_BIN" ]]; then
  echo "ERROR: Microsoft Edge not found at $EDGE_BIN"
  exit 1
fi

TMP_DIR="$(mktemp -d)"
SERVER_LOG="$(mktemp)"
SERVER_PID=""

cleanup() {
  if [[ -n "$SERVER_PID" ]]; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR" "$SERVER_LOG"
}
trap cleanup EXIT

cp -R "$ROOT_DIR/site/assets/fonts" "$TMP_DIR/fonts"

write_card_html() {
  local filename="$1"
  local eyebrow="$2"
  local brand="$3"
  local headline="$4"
  local stack_line="$5"

  cat > "$TMP_DIR/$filename" <<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  @font-face {
    font-family: 'IBM Plex Sans';
    src: url('/fonts/ibm-plex-sans-latin-400-normal.woff2') format('woff2');
    font-weight: 400;
    font-style: normal;
  }
  @font-face {
    font-family: 'IBM Plex Sans';
    src: url('/fonts/ibm-plex-sans-latin-500-normal.woff2') format('woff2');
    font-weight: 500;
    font-style: normal;
  }
  @font-face {
    font-family: 'IBM Plex Sans';
    src: url('/fonts/ibm-plex-sans-latin-600-normal.woff2') format('woff2');
    font-weight: 600;
    font-style: normal;
  }
  @font-face {
    font-family: 'IBM Plex Mono';
    src: url('/fonts/ibm-plex-mono-latin-400-normal.woff2') format('woff2');
    font-weight: 400;
    font-style: normal;
  }
  @font-face {
    font-family: 'IBM Plex Mono';
    src: url('/fonts/ibm-plex-mono-latin-500-normal.woff2') format('woff2');
    font-weight: 500;
    font-style: normal;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #141413;
    color: #E8E6DF;
    font-family: 'IBM Plex Sans', sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .canvas {
    width: 1200px;
    height: 630px;
    padding: 36px;
    background: #141413;
  }

  .frame {
    width: 100%;
    height: 100%;
    border: 1.5px solid #2B2B28;
    padding: 58px 66px 46px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .accent-bar {
    width: 76px;
    height: 8px;
    background: #D4A36A;
    margin-bottom: 24px;
  }

  .eyebrow {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 20px;
    font-weight: 400;
    letter-spacing: 0.16em;
    color: #D4A36A;
    text-transform: uppercase;
    margin-bottom: 40px;
  }

  .brand {
    font-family: 'IBM Plex Sans', sans-serif;
    font-size: 56px;
    font-weight: 500;
    letter-spacing: 0.04em;
    color: #D4A36A;
    line-height: 1.08;
    margin-bottom: 18px;
  }

  .headline {
    font-family: 'IBM Plex Sans', sans-serif;
    font-size: 50px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: #F4F2EC;
    line-height: 1.16;
    max-width: 990px;
    margin-bottom: 26px;
  }

  .stack {
    font-family: 'IBM Plex Sans', sans-serif;
    font-size: 25px;
    font-weight: 400;
    color: #A6A39B;
    letter-spacing: 0.005em;
  }

  .footer {
    border-top: 1px solid #2B2B28;
    padding-top: 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 20px;
  }

  .footer-left {
    color: #D4A36A;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .footer-right {
    color: #A6A39B;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="frame">
      <div>
        <div class="accent-bar"></div>
        <div class="eyebrow">$eyebrow</div>
        <div class="brand">$brand</div>
        <h1 class="headline">$headline</h1>
        <p class="stack">$stack_line</p>
      </div>
      <div class="footer">
        <span class="footer-left">ROCK AUTOMATON &nbsp;·&nbsp; ETHAN C</span>
        <span class="footer-right">github.com/RockAutomaton</span>
      </div>
    </div>
  </div>
</body>
</html>
HTML
}

write_card_html \
  "og-card.html" \
  "ROCK AUTOMATON &nbsp;·&nbsp; WILTSHIRE, UK" \
  "ROCK AUTOMATON" \
  "Production AI Agents, Azure Automation,<br>and Pragmatic DevOps" \
  "FastMCP &nbsp;·&nbsp; Go &nbsp;·&nbsp; .NET 10 &nbsp;·&nbsp; Python &nbsp;·&nbsp; Bicep &nbsp;·&nbsp; Azure Container Apps"

write_card_html \
  "og-tools.html" \
  "ROCK AUTOMATON &nbsp;·&nbsp; DEMOS &amp; TOOLBOX" \
  "ENGINEERING TOOLS HUB" \
  "Interactive Entra MCP Demo &amp;<br>Free DevOps Utilities" \
  "Entra JWT &nbsp;·&nbsp; Azure CAF Namer &nbsp;·&nbsp; NCRONTAB &nbsp;·&nbsp; LLM Token Cost &nbsp;·&nbsp; Bicep Alerts"

PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$TMP_DIR" >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!

for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/og-card.html" >/dev/null 2>&1; then
    break
  fi
  sleep 0.1
done

render_card() {
  local html_name="$1"
  local out_path="$2"
  echo "==> Rendering $out_path"
  "$EDGE_BIN" \
    --headless=new \
    --disable-gpu \
    --hide-scrollbars \
    --window-size=1200,630 \
    --force-device-scale-factor=1 \
    --virtual-time-budget=3000 \
    --screenshot="$out_path" \
    "http://127.0.0.1:${PORT}/${html_name}" >/dev/null 2>&1

  test -s "$out_path"

  if command -v sips >/dev/null 2>&1; then
    local dims
    dims="$(sips -g pixelWidth -g pixelHeight "$out_path" | awk '/pixelWidth|pixelHeight/{printf "%s ", $2}' | sed 's/ $//')"
    echo "    dimensions: ${dims}"
    if [[ "$dims" != "1200 630" ]]; then
      echo "ERROR: Expected 1200 630 for $out_path, got '$dims'"
      exit 1
    fi
  fi
}

render_card "og-card.html" "$ROOT_DIR/site/og-card.png"
render_card "og-tools.html" "$ROOT_DIR/site/og-tools.png"

ls -lh "$ROOT_DIR/site/og-card.png" "$ROOT_DIR/site/og-tools.png"
