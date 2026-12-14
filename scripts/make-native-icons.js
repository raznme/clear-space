/* Generates the native launcher icons from the same drawing code as the PWA icons.
   Run: node scripts/make-native-icons.js */
const fs = require('fs');
const path = require('path');
const { drawIcon, drawIconMode } = require('../make-icons.js');

const root = path.join(__dirname, '..');

/* Android launcher icons (legacy + adaptive foreground), in dp sizes. */
const ANDROID_DENSITIES = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432]
];

for (const [density, legacySize, foregroundSize] of ANDROID_DENSITIES) {
  const dir = path.join(root, 'android/app/src/main/res', 'mipmap-' + density);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), drawIconMode(legacySize, 'standard'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), drawIconMode(legacySize, 'round'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), drawIconMode(foregroundSize, 'foreground'));
  console.log('wrote android mipmap-' + density + '/ (launcher ' + legacySize + 'px, foreground ' + foregroundSize + 'px)');
}

/* iOS AppIcon: 1024x1024 opaque RGB (no alpha channel), as the App Store requires. */
const iosSet = path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
fs.mkdirSync(iosSet, { recursive: true });
fs.writeFileSync(path.join(iosSet, 'AppIcon-1024.png'), drawIcon(1024, false, true));
fs.writeFileSync(path.join(iosSet, 'Contents.json'), JSON.stringify({
  images: [
    { filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }
  ],
  info: { author: 'xcode', version: 1 }
}, null, 2) + '\n');
const oldIcon = path.join(iosSet, 'AppIcon-512@2x.png');
if (fs.existsSync(oldIcon)) fs.unlinkSync(oldIcon);
console.log('wrote ios AppIcon.appiconset/AppIcon-1024.png (1024x1024, opaque)');
