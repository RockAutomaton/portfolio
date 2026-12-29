#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_PATH = path.join(ROOT_DIR, 'site', 'assets', 'models.json');
const SOURCE_URL =
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';

const CURATED_MODELS = [
  { label: 'Claude Opus 4.6', provider: 'Anthropic', keys: ['claude-opus-4-6', 'claude-opus-4-5'] },
  { label: 'Claude Sonnet 4.6', provider: 'Anthropic', keys: ['claude-sonnet-4-6', 'claude-sonnet-4-5'] },
  { label: 'Claude Haiku 4.5', provider: 'Anthropic', keys: ['claude-haiku-4-5'] },
  { label: 'GPT-5', provider: 'OpenAI', keys: ['gpt-5'] },
  { label: 'GPT-5 Mini', provider: 'OpenAI', keys: ['gpt-5-mini'] },
  { label: 'GPT-4.1', provider: 'OpenAI', keys: ['gpt-4.1'] },
  { label: 'Gemini 2.5 Pro', provider: 'Google', keys: ['gemini/gemini-2.5-pro', 'gemini-2.5-pro'] },
  { label: 'Gemini 2.5 Flash', provider: 'Google', keys: ['gemini/gemini-2.5-flash', 'gemini-2.5-flash'] },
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
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const catalog = await res.json();
    if (!catalog || typeof catalog !== 'object') {
      throw new Error('Unexpected LiteLLM JSON payload');
    }

    const models = [];
    for (const spec of CURATED_MODELS) {
      const matchedKey = spec.keys.find((k) => catalog[k] && typeof catalog[k] === 'object');
      if (!matchedKey) continue;
      const entry = catalog[matchedKey];
      const inputPerMillionUsd = roundRate(entry.input_cost_per_token);
      const outputPerMillionUsd = roundRate(entry.output_cost_per_token);
      if (inputPerMillionUsd === null || outputPerMillionUsd === null) continue;

      models.push({
        id: matchedKey,
        label: spec.label,
        provider: spec.provider,
        contextWindow:
          typeof entry.max_input_tokens === 'number' && entry.max_input_tokens > 0
            ? entry.max_input_tokens
            : 128_000,
        inputPerMillionUsd,
        outputPerMillionUsd,
        cacheReadPerMillionUsd: roundRate(entry.cache_read_input_token_cost),
      });
    }

    if (models.length === 0) {
      throw new Error('No curated models matched in LiteLLM catalog');
    }

    const payload = {
      syncedAt: new Date().toISOString(),
      source: 'BerriAI/litellm',
      sourceUrl: 'https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json',
      models,
    };

    await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
    await fs.writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Synced ${models.length} models from LiteLLM to ${path.relative(ROOT_DIR, OUT_PATH)}.`);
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
