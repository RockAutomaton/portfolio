#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_PATH = path.join(ROOT_DIR, 'site', 'assets', 'models.json');
const SOURCE_URL =
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';

function cmpVersion(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const da = a[i] ?? 0;
    const db = b[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

function pickLatest(catalog, regex, excludeRe, labelFn) {
  let best = null;
  for (const key of Object.keys(catalog)) {
    if (excludeRe && excludeRe.test(key)) continue;
    const m = key.match(regex);
    if (!m) continue;
    const entry = catalog[key];
    if (!entry || typeof entry !== 'object') continue;
    if (
      typeof entry.input_cost_per_token !== 'number' ||
      typeof entry.output_cost_per_token !== 'number'
    ) {
      continue;
    }
    const ver = m.slice(1).filter((p) => p !== undefined && /^\d+$/.test(p)).map(Number);
    if (!best || cmpVersion(ver, best.ver) > 0) {
      best = { key, ver, entry, label: labelFn(ver, m) };
    }
  }
  return best;
}

function fmtVer(ver) {
  return ver.join('.');
}

const EXCLUDE_VARIANTS = /(batch|audio|realtime|image|tts|live|transcribe|healthcare|law|cyber|codex|chat|search|preview|-\d{8}|-v\d)/i;

const FAMILIES = [
  // Google Gemini
  { provider: 'Google', regex: /^gemini\/gemini-(\d+)(?:\.(\d+))?-carbon$/, labelFn: (v) => `Gemini ${fmtVer(v)} Carbon` },
  { provider: 'Google', regex: /^gemini\/gemini-(\d+)(?:\.(\d+))?-neon$/, labelFn: (v) => `Gemini ${fmtVer(v)} Neon` },
  { provider: 'Google', regex: /^gemini\/gemini-(\d+)(?:\.(\d+))?-hydrogen$/, labelFn: (v) => `Gemini ${fmtVer(v)} Hydrogen` },
  { provider: 'Google', regex: /^gemini\/gemini-helium$/, labelFn: () => 'Gemini Helium' },
  // Anthropic Claude
  { provider: 'Anthropic', regex: /^claude-mythos-(\d+)(?:-(\d+))?$/, labelFn: (v) => `Claude Mythos ${fmtVer(v)}` },
  { provider: 'Anthropic', regex: /^claude-opus-(\d+)(?:-(\d+))?$/, labelFn: (v) => `Claude Opus ${fmtVer(v)}` },
  { provider: 'Anthropic', regex: /^claude-sonnet-(\d+)(?:-(\d+))?$/, labelFn: (v) => `Claude Sonnet ${fmtVer(v)}` },
  { provider: 'Anthropic', regex: /^claude-haiku-(\d+)(?:-(\d+))?$/, labelFn: (v) => `Claude Haiku ${fmtVer(v)}` },
  // OpenAI GPT
  { provider: 'OpenAI', regex: /^gpt-(\d+)(?:\.(\d+))?-astra$/, labelFn: (v) => `GPT-${fmtVer(v)} Astra` },
  { provider: 'OpenAI', regex: /^gpt-(\d+)(?:\.(\d+))?-sol$/, labelFn: (v) => `GPT-${fmtVer(v)} Sol` },
  { provider: 'OpenAI', regex: /^gpt-(\d+)(?:\.(\d+))?-terra$/, labelFn: (v) => `GPT-${fmtVer(v)} Terra` },
  { provider: 'OpenAI', regex: /^gpt-(\d+)(?:\.(\d+))?-luna$/, labelFn: (v) => `GPT-${fmtVer(v)} Luna` },
];

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

function roundRate(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Number((val * 1_000_000).toFixed(4));
}

async function main() {
  try {
    const res = await fetch(SOURCE_URL, {
      headers: { 'User-Agent': 'RockAutomaton-Portfolio-Build' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const catalog = await res.json();
    if (!catalog || typeof catalog !== 'object') throw new Error('Unexpected LiteLLM JSON payload');

    const models = [];
    for (const fam of FAMILIES) {
      const picked = pickLatest(catalog, fam.regex, EXCLUDE_VARIANTS, fam.labelFn);
      if (!picked) {
        console.warn(`WARN: No match found for ${fam.provider} ${fam.regex}`);
        continue;
      }
      models.push({
        id: picked.key,
        label: picked.label,
        provider: fam.provider,
        contextWindow:
          typeof picked.entry.max_input_tokens === 'number' && picked.entry.max_input_tokens > 0
            ? picked.entry.max_input_tokens
            : 128_000,
        inputPerMillionUsd: roundRate(picked.entry.input_cost_per_token),
        outputPerMillionUsd: roundRate(picked.entry.output_cost_per_token),
        cacheReadPerMillionUsd: roundRate(picked.entry.cache_read_input_token_cost),
      });
    }

    if (models.length === 0) throw new Error('No models matched in LiteLLM catalog');

    const payload = {
      syncedAt: new Date().toISOString(),
      source: 'BerriAI/litellm',
      sourceUrl: 'https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json',
      models,
    };

    await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
    await fs.writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Synced ${models.length} latest models from LiteLLM to ${path.relative(ROOT_DIR, OUT_PATH)}.`);
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (await fileExists(OUT_PATH)) {
      console.warn(`WARN: LiteLLM pricing sync failed (${msg}); keeping existing models.json.`);
      return;
    }
    console.error(`ERROR: LiteLLM pricing sync failed (${msg}) and no cached models.json exists.`);
    process.exit(1);
  }
}

main();
