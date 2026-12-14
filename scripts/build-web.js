/* Copies the single-source web app into www/ for Capacitor.
   The web PWA and the native shells use the same files.
   Run: node scripts/build-web.js (or npm run build:web) */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');

const files = [
  'index.html',
  'styles.css',
  'data.js',
  'app.js',
  'manifest.webmanifest',
  'sw.js'
];
const dirs = ['icons'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

let count = 0;
for (const file of files) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) {
    console.error('Missing web file: ' + file);
    process.exit(1);
  }
  fs.copyFileSync(src, path.join(out, file));
  count += 1;
}

for (const dir of dirs) {
  const src = path.join(root, dir);
  if (!fs.existsSync(src)) {
    console.error('Missing web folder: ' + dir);
    process.exit(1);
  }
  fs.cpSync(src, path.join(out, dir), { recursive: true });
  count += fs.readdirSync(src).length;
}

console.log('Built www/ (' + count + ' files) from the shared web files.');
