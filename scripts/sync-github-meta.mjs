#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_PATH = path.join(ROOT_DIR, 'site', 'assets', 'repos.json');
const OWNER = 'RockAutomaton';
const TARGET_REPOS = [
  'azure-alerts-bicep-kit',
  'azure-entra-fastmcp-starter',
  'azure-entra-mcp-dotnet-starter',
  'portfolio',
  'entra-jwt-inspect',
  'azure-caf-namer',
  'ncrontab-explain',
  'llm-token-cost',
];

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

async function main() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'RockAutomaton-Portfolio-Build',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetch(`https://api.github.com/users/${OWNER}/repos?per_page=30&sort=updated`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`GitHub API returned HTTP ${res.status}`);
    }

    const list = await res.json();
    if (!Array.isArray(list)) {
      throw new Error('Unexpected GitHub API payload shape');
    }

    const repos = {};
    for (const name of TARGET_REPOS) {
      const match = list.find((r) => r && r.name === name && !r.private);
      if (!match) continue;
      repos[name] = {
        name: match.name,
        url: match.html_url,
        description: match.description || '',
        language: match.language || null,
        stars: typeof match.stargazers_count === 'number' ? match.stargazers_count : 0,
        forks: typeof match.forks_count === 'number' ? match.forks_count : 0,
        license: match.license && match.license.spdx_id ? match.license.spdx_id : 'MIT',
        pushedAt: match.pushed_at || null,
      };
    }

    if (Object.keys(repos).length === 0) {
      throw new Error('No target public repos returned from GitHub API');
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      owner: OWNER,
      repos,
    };

    await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
    await fs.writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Synced ${Object.keys(repos).length} public repos to ${path.relative(ROOT_DIR, OUT_PATH)}.`);
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (await fileExists(OUT_PATH)) {
      console.warn(`WARN: GitHub metadata sync failed (${msg}); keeping existing repos.json.`);
      return;
    }
    console.error(`ERROR: GitHub metadata sync failed (${msg}) and no cached repos.json exists.`);
    process.exit(1);
  }
}

main();
