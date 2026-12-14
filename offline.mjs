import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const files = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  ...readdirSync('dist/assets').map((f) => './assets/' + f),
];
const source = readFileSync('public/sw.js', 'utf8');
const hash = createHash('sha256').update(source);
for (const file of files.slice(1)) hash.update(file).update(readFileSync('dist/' + file));
writeFileSync(
  'dist/sw.js',
  source
    .replace('/* assets */ []', JSON.stringify(files))
    .replace('BUILD_REV', hash.digest('hex').slice(0, 16)),
);
