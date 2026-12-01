#!/usr/bin/env node
/**
 * Content pin for the vendored trees.
 *
 * Each tree is hashed deterministically (sorted relative paths, per-file SHA-256,
 * folded into one tree hash) so VENDORED.md can record exactly which bytes the hub
 * runs against. `npm run vendor:check` fails when a tree drifts from its pin, which
 * is the point of vendoring rather than installing from a registry.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST = path.join(ROOT, 'VENDORED.md');
const START = '<!-- vendor-integrity:start -->';
const END = '<!-- vendor-integrity:end -->';

/** Every committed third-party tree; add one here when it is vendored. */
const TREES = [
  'vibe-coding-repo',
  'agency-agents-repo',
  'serena-repo',
  'github-mcp-repo',
  'my-SuperAGI',
];

const SKIP = new Set(['node_modules', '.git', '.DS_Store']);

function walk(dir, rel = '') {
  const files = [];
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !SKIP.has(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(absolute, relPath));
    else if (entry.isFile()) files.push([relPath, absolute]);
  }
  return files;
}

function hashTree(tree) {
  const outer = createHash('sha256');
  const files = walk(path.join(ROOT, tree));
  for (const [relPath, absolute] of files) {
    const digest = createHash('sha256').update(readFileSync(absolute)).digest('hex');
    outer.update(`${relPath}\0${digest}\n`);
  }
  return { hash: outer.digest('hex'), files: files.length };
}

function readPins() {
  const manifest = readFileSync(MANIFEST, 'utf8');
  const start = manifest.indexOf(START);
  const end = manifest.indexOf(END);
  if (start === -1 || end === -1) return null;

  const block = manifest.slice(start + START.length, end);
  const pins = new Map();
  for (const line of block.split('\n')) {
    const match = line.trim().match(/^([\w.-]+)\s+([a-f0-9]{64})$/);
    if (match) pins.set(match[1], match[2]);
  }
  return pins;
}

const check = process.argv.includes('--check');
const pins = check ? readPins() : null;

if (check && !pins) {
  console.error(`No integrity block found in ${path.basename(MANIFEST)}.`);
  process.exit(1);
}

let failed = false;
for (const tree of TREES) {
  const { hash, files } = hashTree(tree);
  if (!check) {
    console.log(`${tree} ${hash}  (${files} files)`);
    continue;
  }

  const pinned = pins.get(tree);
  if (!pinned) {
    console.error(`${tree}: not pinned in VENDORED.md`);
    failed = true;
  } else if (pinned !== hash) {
    console.error(`${tree}: content changed since it was pinned`);
    console.error(`  pinned: ${pinned}`);
    console.error(`  actual: ${hash}`);
    failed = true;
  } else {
    console.log(`${tree}: ok (${files} files)`);
  }
}

if (failed) {
  console.error('\nRe-vendor deliberately, then update VENDORED.md with `npm run vendor:hash`.');
  process.exit(1);
}
