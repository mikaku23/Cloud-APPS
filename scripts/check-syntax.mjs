import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = ['api', 'assets/js', 'scripts'];
const files = ['sw.js'];
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(relative);
    else if (entry.isFile() && entry.name.endsWith('.js') || entry.isFile() && entry.name.endsWith('.mjs')) files.push(relative);
  }
}
for (const dir of targets) walk(dir);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`Syntax check failed: ${file}\n${result.stderr || result.stdout}`);
    process.exit(result.status || 1);
  }
}
console.log(`JavaScript syntax checks passed: ${files.length} files.`);
