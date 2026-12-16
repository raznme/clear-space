const fs = require('fs');

const appPath = 'app.js';
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes("PREVIEW_ENABLED = true")) { /* keep preview mode as is */ }

const oldOwner = `/* A wrong or missing ?owner= value does nothing at all. */
function applyOwnerParam() {
  const params = new URLSearchParams(location.search);
  if (!params.has('owner') || params.get('owner') !== OWNER_CODE) return false;
  setOwnerFlag(true);
  params.delete('owner');
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  state.previewTier = 'unlimited';
  saveState();
  return true;
}`;

const newOwner = `/* A wrong or missing ?owner= value does nothing at all. A correct code stays in
   the address bar so Add to Home Screen saves the full owner URL. */
function applyOwnerParam() {
  const params = new URLSearchParams(location.search);
  if (!params.has('owner') || params.get('owner') !== OWNER_CODE) return false;
  setOwnerFlag(true);
  state.previewTier = 'unlimited';
  saveState();
  return true;
}`;

const oldOff = `function turnOffOwner() {
  setOwnerFlag(false);
`;
const newOff = `function turnOffOwner() {
  setOwnerFlag(false);
  const params = new URLSearchParams(location.search);
  if (params.has('owner')) {
    params.delete('owner');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
`;

if (app.includes(oldOwner)) {
  app = app.replace(oldOwner, newOwner);
} else if (!app.includes('A correct code stays in')) {
  throw new Error('owner block not found');
}
if (app.includes(oldOff)) {
  app = app.replace(oldOff, newOff);
} else if (!app.includes("params.has('owner')")) {
  throw new Error('turnOffOwner block not found');
}
fs.writeFileSync(appPath, app);

const swPath = 'sw.js';
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw.replace("const CACHE = 'clear-space-v5';", "const CACHE = 'clear-space-v6';");
if (!sw.includes("const CACHE = 'clear-space-v6';")) throw new Error('cache bump failed');
fs.writeFileSync(swPath, sw);
console.log('applied');
