#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DIR = path.join(ROOT_DIR, 'site');

const ASSETS = [
  'styles.css',
  'app.js',
  'tools.js',
  'theme-init.js',
];

const HTML_FILES = [
  path.join(SITE_DIR, 'index.html'),
  path.join(SITE_DIR, '404.html'),
  path.join(SITE_DIR, 'tools.html'),
];

async function hashFile(filePath) {
  const buf = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

async function main() {
  const hashes = {};
  for (const name of ASSETS) {
    hashes[name] = await hashFile(path.join(SITE_DIR, 'assets', name));
  }

  for (const htmlPath of HTML_FILES) {
    const content = await fs.readFile(htmlPath, 'utf8');
    let updated = content;

    for (const name of ASSETS) {
      const escaped = name.replace('.', '\\.');
      const re = new RegExp(`/assets/${escaped}(?:\\?v=[a-f0-9]+)?`, 'g');
      updated = updated.replace(re, `/assets/${name}?v=${hashes[name]}`);
    }

    if (updated !== content) {
      await fs.writeFile(htmlPath, updated, 'utf8');
    }
  }

  console.log(
    `Stamped cache-busting hashes: ${ASSETS.map((a) => `${a}?v=${hashes[a]}`).join(', ')}`
  );
}

main();
