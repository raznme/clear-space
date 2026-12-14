/* Applies the native-shell customization on top of freshly generated Capacitor
   projects (after `npx cap add android` and `npx cap add ios --packagemanager SPM`).
   Run: node .ci/apply-native.js [repoRoot] */
const fs = require('fs');
const path = require('path');

const root = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();

function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function write(rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}
function replaceOnce(rel, oldStr, newStr) {
  const src = read(rel);
  if (!src.includes(oldStr)) throw new Error('Pattern not found in ' + rel + ': ' + oldStr.slice(0, 60));
  write(rel, src.replace(oldStr, newStr));
}
function replaceAll(rel, oldStr, newStr) {
  const src = read(rel);
  if (!src.includes(oldStr)) throw new Error('Pattern not found in ' + rel + ': ' + oldStr.slice(0, 60));
  write(rel, src.split(oldStr).join(newStr));
}
function rm(rel) { fs.rmSync(path.join(root, rel), { recursive: true, force: true }); }

/* ============================ app.js (web + native hooks) ============================ */
replaceOnce('app.js',
  "'use strict';\n\n/* =====================================================================\n   1. ACCESS CONTROL — Whop membership tiers",
  "'use strict';\n\n/* =====================================================================\n   0. NATIVE SHELL (Capacitor) — Android & iOS\n   ---------------------------------------------------------------------\n   These helpers do nothing on the web. Inside the Capacitor app the\n   native bridge injects window.Capacitor before app.js runs.\n   ===================================================================== */\nconst NATIVE_APP_SCHEME = 'com.zeonix.clearspace';\nconst NATIVE_OAUTH_REDIRECT = NATIVE_APP_SCHEME + '://oauth-callback';\nconst NATIVE_WEB_REDIRECT_URI = 'https://raznme.github.io/clear-space/';\n/* Whop currently allows only the web redirect URI. After you add the app\n   redirect URI in Whop, set this to true so native sign-in returns to the app. */\nconst NATIVE_USE_DEEP_LINK_REDIRECT = false;\n\nconst CAP_GLOBAL = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;\nconst IS_NATIVE = !!(CAP_GLOBAL && typeof CAP_GLOBAL.isNativePlatform === 'function' && CAP_GLOBAL.isNativePlatform());\n\nfunction nativePlugin(name) {\n  try {\n    return (CAP_GLOBAL && CAP_GLOBAL.Plugins && CAP_GLOBAL.Plugins[name]) || null;\n  } catch (e) { return null; }\n}\n\n/* Open a link in the system browser (default browser app / its in-app tab). */\nfunction openSystemBrowser(url) {\n  if (!IS_NATIVE || !/^https?:\\/\\//i.test(url || '')) return false;\n  const launcher = nativePlugin('AppLauncher');\n  if (launcher && launcher.openUrl) {\n    launcher.openUrl({ url }).then((res) => {\n      if (res && res.completed === false) location.href = url;\n    }).catch(() => { location.href = url; });\n    return true;\n  }\n  /* Capacitor sends external URLs to the system browser. */\n  location.href = url;\n  return true;\n}\n\n/* Open an OAuth or checkout page in an in-app browser tab (SFSafariViewController / Custom Tabs). */\nfunction openInAppBrowser(url) {\n  if (!IS_NATIVE) return false;\n  const browser = nativePlugin('Browser');\n  if (browser && browser.open) {\n    browser.open({ url }).catch(() => { location.href = url; });\n    return true;\n  }\n  location.href = url;\n  return true;\n}\n\n/* =====================================================================\n   1. ACCESS CONTROL — Whop membership tiers");

replaceOnce('app.js',
  "    redirect_uri: WHOP_CONFIG.redirectUri,\n    response_type: 'code',\n    scope: 'openid profile email',\n    state: Math.random().toString(36).slice(2)\n  });\n  location.href = WHOP_CONFIG.authorizeUrl + '?' + params.toString();\n}",
  "    redirect_uri: IS_NATIVE\n      ? (NATIVE_USE_DEEP_LINK_REDIRECT ? NATIVE_OAUTH_REDIRECT : NATIVE_WEB_REDIRECT_URI)\n      : WHOP_CONFIG.redirectUri,\n    response_type: 'code',\n    scope: 'openid profile email',\n    state: Math.random().toString(36).slice(2)\n  });\n  const url = WHOP_CONFIG.authorizeUrl + '?' + params.toString();\n  if (IS_NATIVE && openInAppBrowser(url)) return;\n  location.href = url;\n}");

replaceOnce('app.js',
  "function handleUpgradeClick() {\n  const url = whopUpgradeUrl();\n  if (url) {\n    window.open(url, '_blank', 'noopener');\n    return;\n  }",
  "function handleUpgradeClick() {\n  const url = whopUpgradeUrl();\n  if (url) {\n    if (openSystemBrowser(url)) return;\n    window.open(url, '_blank', 'noopener');\n    return;\n  }");

replaceOnce('app.js',
  "/* =====================================================================\n   12. Events\n   ===================================================================== */\ndocument.addEventListener('click', (event) => {\n  const target = event.target.closest('[data-action]');",
  "/* =====================================================================\n   12. Events\n   ===================================================================== */\n/* Native shell: open every external link (Spotify, Apple Music, YT Music,\n   Amazon, Whop store) in the system browser. */\ndocument.addEventListener('click', (event) => {\n  if (!IS_NATIVE) return;\n  const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;\n  if (!link) return;\n  const href = link.getAttribute('href') || '';\n  if (!/^https?:\\/\\//i.test(href)) return;\n  const isExternal = link.target === '_blank' || link.hostname !== location.hostname;\n  if (!isExternal) return;\n  event.preventDefault();\n  openSystemBrowser(link.href || href);\n}, true);\n\ndocument.addEventListener('click', (event) => {\n  const target = event.target.closest('[data-action]');");

replaceOnce('app.js',
  "/* =====================================================================\n   13. Boot\n   ===================================================================== */\nfunction boot() {\n  loadState();",
  "/* =====================================================================\n   13. Native shell hooks (Capacitor)\n   ===================================================================== */\nfunction readNativeReturnUrl(rawUrl) {\n  try {\n    const url = new URL(rawUrl);\n    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));\n    const token = hash.get('access_token') || url.searchParams.get('access_token') || '';\n    if (token) {\n      try { sessionStorage.setItem('clearspace.whop.token', token); } catch (e) { /* private mode */ }\n      return 'token';\n    }\n    return url.searchParams.has('code') ? 'code' : '';\n  } catch (e) { return ''; }\n}\n\n/* Re-check Whop access after sign-in or when the app comes back to the front. */\nfunction recheckWhopAccess() {\n  if (!whopSessionToken() && PREVIEW_ENABLED) return;\n  resolveWhopAccess();\n}\n\nfunction handleNativeOAuthReturn(rawUrl) {\n  readNativeReturnUrl(rawUrl);\n  recheckWhopAccess();\n}\n\n/* Android back button: close the top layer inside the app first, never close the app. */\nfunction handleNativeBack(info) {\n  if (sheet.open) { closeSheet(); return; }\n  if (choreEditor) { choreEditor = null; render(); return; }\n  if (musicFormOpen) { musicFormOpen = false; render(); return; }\n  if (state.view === 'all') { state.view = 'today'; persist(); return; }\n  const app = nativePlugin('App');\n  if (info && info.canGoBack && app && app.goBack) { app.goBack(); return; }\n  if (app && app.minimizeApp) { app.minimizeApp().catch(() => {}); return; }\n  if (app && app.exitApp) app.exitApp();\n}\n\nlet nativeShellReady = false;\nfunction initNativeShell() {\n  if (!IS_NATIVE || nativeShellReady) return;\n  nativeShellReady = true;\n  const app = nativePlugin('App');\n  const browser = nativePlugin('Browser');\n  if (app && app.addListener) {\n    app.addListener('backButton', handleNativeBack);\n    app.addListener('appUrlOpen', (event) => handleNativeOAuthReturn(event && event.url ? event.url : ''));\n    app.addListener('appStateChange', (state) => { if (state && state.isActive) recheckWhopAccess(); });\n  }\n  if (browser && browser.addListener) {\n    browser.addListener('browserFinished', () => recheckWhopAccess());\n  }\n}\n\n/* =====================================================================\n   14. Boot\n   ===================================================================== */\nfunction boot() {\n  loadState();\n  initNativeShell();");

replaceOnce('app.js',
  "  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {",
  "  if (!IS_NATIVE && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {");

/* ============================ Android ============================ */
replaceOnce('android/app/build.gradle',
  "apply plugin: 'com.android.application'\n\ndef androidxAppCompatVersion",
  "apply plugin: 'com.android.application'\n\n// Optional release signing for the Play Store .aab.\n// Create android/keystore.properties (not committed) with storeFile, storePassword,\n// keyAlias and keyPassword. See NATIVE.md.\ndef keystorePropertiesFile = rootProject.file(\"keystore.properties\")\ndef keystoreProperties = new Properties()\nif (keystorePropertiesFile.exists()) {\n    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))\n}\n\ndef androidxAppCompatVersion");

replaceOnce('android/app/build.gradle',
  "    buildTypes {\n        release {\n            minifyEnabled true\n            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'\n        }\n    }\n}",
  "    signingConfigs {\n        release {\n            if (keystorePropertiesFile.exists()) {\n                storeFile rootProject.file(keystoreProperties['storeFile'])\n                storePassword keystoreProperties['storePassword']\n                keyAlias keystoreProperties['keyAlias']\n                keyPassword keystoreProperties['keyPassword']\n            }\n        }\n    }\n    buildTypes {\n        release {\n            if (keystorePropertiesFile.exists()) {\n                signingConfig signingConfigs.release\n            }\n            minifyEnabled true\n            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'\n        }\n    }\n}");

replaceOnce('android/app/build.gradle', '        versionName "1.0"', '        versionName "1.0.0"');

replaceOnce('android/app/src/main/AndroidManifest.xml',
  "            android:launchMode=\"singleTask\"\n            android:exported=\"true\">\n\n            <intent-filter>\n                <action android:name=\"android.intent.action.MAIN\" />\n                <category android:name=\"android.intent.category.LAUNCHER\" />\n            </intent-filter>\n",
  "            android:launchMode=\"singleTask\"\n            android:screenOrientation=\"portrait\"\n            android:exported=\"true\">\n\n            <intent-filter>\n                <action android:name=\"android.intent.action.MAIN\" />\n                <category android:name=\"android.intent.category.LAUNCHER\" />\n            </intent-filter>\n\n            <!-- App redirect URI for Whop sign-in once it is added in Whop. -->\n            <intent-filter>\n                <action android:name=\"android.intent.action.VIEW\" />\n                <category android:name=\"android.intent.category.DEFAULT\" />\n                <category android:name=\"android.intent.category.BROWSABLE\" />\n                <data android:scheme=\"com.zeonix.clearspace\" android:host=\"oauth-callback\" />\n            </intent-filter>\n");

write('android/app/src/main/res/values/colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#F6F3ED</color>
    <color name="colorPrimaryDark">#F6F3ED</color>
    <color name="colorAccent">#1C1915</color>
    <color name="splash_background">#F6F3ED</color>
</resources>
`);

write('android/app/src/main/res/drawable/splash.xml', `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_background" />
</layer-list>
`);

write('android/app/src/main/res/values/styles.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <!-- Base application theme. -->
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <!-- Customize your theme here. -->
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.Light.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:windowBackground">@color/colorPrimary</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:windowLightNavigationBar">true</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/splash_background</item>
        <item name="android:background">@drawable/splash</item>
    </style>
</resources>
`);

write('android/app/src/main/res/values/ic_launcher_background.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#1C1915</color>
</resources>
`);

rm('android/app/src/main/res/drawable-v24');
rm('android/app/src/main/res/drawable/ic_launcher_background.xml');
for (const dir of ['drawable', 'drawable-port-mdpi', 'drawable-port-hdpi', 'drawable-port-xhdpi', 'drawable-port-xxhdpi', 'drawable-port-xxxhdpi', 'drawable-land-mdpi', 'drawable-land-hdpi', 'drawable-land-xhdpi', 'drawable-land-xxhdpi', 'drawable-land-xxxhdpi']) {
  rm(path.join('android/app/src/main/res', dir, 'splash.png'));
}
for (const dir of ['drawable-port-mdpi', 'drawable-port-hdpi', 'drawable-port-xhdpi', 'drawable-port-xxhdpi', 'drawable-port-xxxhdpi', 'drawable-land-mdpi', 'drawable-land-hdpi', 'drawable-land-xhdpi', 'drawable-land-xxhdpi', 'drawable-land-xxxhdpi']) {
  const full = path.join(root, 'android/app/src/main/res', dir);
  if (fs.existsSync(full) && fs.readdirSync(full).length === 0) fs.rmdirSync(full);
}

if (!read('android/.gitignore').includes('keystore.properties')) {
  write('android/.gitignore', read('android/.gitignore') + '\n# Release signing (see NATIVE.md)\nkeystore.properties\n');
}

/* ============================ iOS ============================ */
replaceOnce('ios/App/App/Info.plist',
  "\t<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t\t<string>UIInterfaceOrientationLandscapeLeft</string>\n\t\t<string>UIInterfaceOrientationLandscapeRight</string>\n\t</array>\n\t<key>UISupportedInterfaceOrientations~ipad</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t\t<string>UIInterfaceOrientationPortraitUpsideDown</string>\n\t\t<string>UIInterfaceOrientationLandscapeLeft</string>\n\t\t<string>UIInterfaceOrientationLandscapeRight</string>\n\t</array>\n\t<key>UIViewControllerBasedStatusBarAppearance</key>\n\t<true/>",
  "\t<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>\n\t<key>UISupportedInterfaceOrientations~ipad</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>\n\t<key>UIRequiresFullScreen</key>\n\t<true/>\n\t<key>UIViewControllerBasedStatusBarAppearance</key>\n\t<true/>\n\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>com.zeonix.clearspace</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>com.zeonix.clearspace</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>");

replaceAll('ios/App/App.xcodeproj/project.pbxproj', '\t\t\t\tMARKETING_VERSION = 1.0;', '\t\t\t\tMARKETING_VERSION = 1.0.0;');

write('ios/App/App/Base.lproj/LaunchScreen.storyboard', `<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="17132" targetRuntime="iOS.CocoaTouch" propertyAccessControl="none" useAutolayout="YES" launchScreen="YES" useTraitCollections="YES" useSafeAreas="YES" colorMatched="YES" initialViewController="01J-lp-oVM">
    <device id="retina4_7" orientation="portrait" appearance="light"/>
    <dependencies>
        <deployment identifier="iOS"/>
        <plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="17105"/>
        <capability name="documents saved in the Xcode 8 format" minToolsVersion="8.0"/>
    </dependencies>
    <scenes>
        <!--View Controller-->
        <scene sceneID="EHf-IW-A2E">
            <objects>
                <viewController id="01J-lp-oVM" sceneMemberID="viewController">
                    <view key="view" contentMode="scaleToFill" id="snD-IY-ifK">
                        <rect key="frame" x="0.0" y="0.0" width="375" height="667"/>
                        <autoresizingMask key="autoresizingMask" widthSizable="YES" heightSizable="YES"/>
                        <color key="backgroundColor" red="0.96470588235294119" green="0.95294117647058818" blue="0.92941176470588238" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
                    </view>
                </viewController>
                <placeholder placeholderIdentifier="IBFirstResponder" id="iYj-Kq-Ea1" userLabel="First Responder" sceneMemberID="firstResponder"/>
            </objects>
            <point key="canvasLocation" x="53" y="375"/>
        </scene>
    </scenes>
</document>
`);

rm('ios/App/App/Assets.xcassets/Splash.imageset');

console.log('Native shell customization applied.');
