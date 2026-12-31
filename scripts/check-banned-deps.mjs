import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockPath = path.join(root, 'package-lock.json');

if (!fs.existsSync(lockPath)) {
  console.error('Missing package-lock.json');
  process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const pkgs = lock.packages ?? {};
const violations = [];

for (const [key, meta] of Object.entries(pkgs)) {
  if (key.endsWith('node_modules/xlsx') || key === 'node_modules/xlsx') {
    const version = meta?.version ?? 'unknown';
    const resolved = meta?.resolved ?? '';
    if (version.startsWith('0.18.') || resolved.includes('registry.npmjs.org/xlsx')) {
      violations.push(`${key}: version=${version} resolved=${resolved}`);
    }
  }
}

if (violations.length > 0) {
  console.error('BANNED DEPENDENCY DETECTED (frozen/vulnerable npm xlsx):');
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}

console.log('check:deps PASS — no banned npm xlsx@0.18.x dependency found.');
