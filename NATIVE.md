# Clear Space — native Android and iOS apps

Clear Space is one web codebase. The same files power the web PWA at
<https://raznme.github.io/clear-space/> and the native Android and iOS apps.
[Capacitor](https://capacitorjs.com/) wraps the web files in a native shell and
bundles them inside the app, so the app works offline and does not load the
GitHub Pages site in a WebView.

- Display name: **Clear Space**
- App ID / bundle ID: `com.zeonix.clearspace`
- Version: `1.0.0`
- **Capacitor version: 9.2.0** (`@capacitor/core`, `@capacitor/cli`,
  `@capacitor/android`, `@capacitor/ios`)
- Plugins (all 9.0.2): `@capacitor/app`, `@capacitor/app-launcher`,
  `@capacitor/browser`, `@capacitor/splash-screen`

## One source for web and native

The web files stay at the repo root and are never edited per platform:

`index.html`, `styles.css`, `data.js`, `app.js`, `manifest.webmanifest`, `sw.js`, `icons/`

`npm run build:web` (`scripts/build-web.js`, plain Node, no dependencies) copies
those files into `www/`, which is the Capacitor `webDir`. `www/` is ignored by
git and is rebuilt on every sync. The native apps load `www/` from the app
package (Android `assets/public`, iOS `App/public`).

`app.js` detects the native shell with `window.Capacitor.isNativePlatform()` and
turns on native behavior only there. On the web, the code paths are unchanged:
no framework, no bundler, same `WHOP_CONFIG`, same `PREVIEW_ENABLED = true`,
same owner unlock, same prices and same tier gating (Ultimate-only playlist and
custom chores).

## What the native shell does

| Native need | How it works |
| --- | --- |
| Whop sign-in | Opens in an in-app browser tab with `@capacitor/browser` (`Browser.open`). A plain WebView cannot do OAuth. |
| Whop store / upgrade checkout | Opens in the system browser with `@capacitor/app-launcher` (`AppLauncher.openUrl`). |
| Return to the app | `browserFinished`, `appStateChange` (app comes back to the front) and `appUrlOpen` (deep link) call `resolveWhopAccess()` again. |
| External links (Spotify, Apple Music, YT Music, Amazon, Whop store) | Any `http(s)` link with `target="_blank"` or another host opens in the system browser (`AppLauncher.openUrl`). |
| Storage | Keeps `localStorage` as-is. No Preferences plugin. The Capacitor WebView stores `localStorage` in the app's private data and keeps it between launches, like the browser. Adding Preferences would mean a second store and a data migration for existing users, with no gain. Clearing app data or uninstalling still erases it, same as the web. |
| Android back button | `@capacitor/app` `backButton` listener: closes the settings sheet, then an open chore or music form, then returns from All Spaces to Today. At the root it minimizes the app (`minimizeApp`); it does not close it. |
| Service worker | Not registered in the native shell (`!IS_NATIVE` guard in `boot`). The app boots with the service worker skipped. The web PWA still registers `sw.js` as before. |
| Safe areas | `viewport-fit=cover` in `index.html` plus the existing `env(safe-area-inset-*)` padding in `styles.css` (top bar, page bottom, bottom sheet, toast). iOS uses `contentInset: "never"`; Android uses Capacitor's `SystemBars.insetsHandling: "native"`. |
| Orientation | Portrait only (Android `screenOrientation="portrait"`, iOS `UISupportedInterfaceOrientations` portrait). |
| Theme and splash | Background `#F6F3ED` in `capacitor.config.json`, Android theme/splash resources and the iOS launch screen. |
| Launcher icons | Android mipmaps (`ic_launcher`, `ic_launcher_round`, adaptive `ic_launcher_foreground` on `#1C1915`) and the iOS `AppIcon` set (1024 px, no alpha), all drawn from the same vector code as the PWA icons. |

## Requirements

- **Node.js 24 or newer** (Capacitor 9 CLI requires Node 24+)
- **Android:** JDK 21 and Android SDK with platform 37 (`platforms;android-37.0`)
  and build-tools 37.0.0 (Android Studio installs both). Minimum Android version
  is 8.0 (API 26).
- **iOS:** macOS with Xcode 16 or newer. The project uses Swift Package Manager
  (no CocoaPods). Minimum iOS version is 16.0. On Windows or Linux, use a cloud
  Mac build service (Codemagic, EAS Build, GitHub Actions macOS runners).

## Build steps

Install dependencies once per checkout (do not commit `node_modules`):

```bash
npm install
```

Refresh the bundled web files after any edit to the web app:

```bash
npm run build:web
npx cap sync
```

### Android

Debug APK for a phone or emulator:

```bash
npm run build:web
npx cap sync android
cd android
./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Release `.aab` for Google Play:

1. Make an upload key once (keep it outside the repo and back it up):

```bash
keytool -genkeypair -v \
  -keystore ~/clear-space-upload.jks \
  -alias clearspace \
  -keyalg RSA -keysize 2048 -validity 10000
```

2. Create `android/keystore.properties` (ignored by git):

```properties
storeFile=/absolute/path/to/clear-space-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=clearspace
keyPassword=YOUR_KEY_PASSWORD
```

3. Build the signed bundle:

```bash
cd android
./gradlew clean bundleRelease
# android/app/build/outputs/bundle/release/app-release.aab
```

You can also open `android/` in Android Studio and use **Build → Generate Signed
Bundle / APK → Android App Bundle**. For version bumps, change `versionCode`
(integer, must go up) and `versionName` in `android/app/build.gradle`.

### iOS

```bash
npm run build:web
npx cap sync ios
npx cap open ios
```

In Xcode, select the **App** target, open **Signing & Capabilities**, pick your
team and check the bundle ID `com.zeonix.clearspace`. Then **Product → Archive**
→ **Distribute App** → **App Store Connect**.

Command-line archive once signing is set up:

```bash
cd ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/App.xcarchive archive
```

For a cloud build, point Codemagic or EAS Build at the repo root and run
`npm install && npm run build:web && npx cap sync ios` before the Xcode archive
step. Upload the signed build to App Store Connect with Xcode Organizer,
Transporter or `xcrun altool`.

Version numbers for iOS are `MARKETING_VERSION` (`1.0.0`) and
`CURRENT_PROJECT_VERSION` (`1`) in `ios/App/App.xcodeproj/project.pbxproj`.

## Whop sign-in and the redirect URI

The Whop OAuth app currently allows only this redirect URI:

`https://raznme.github.io/clear-space/`

What the code does today:

- The native app opens Whop sign-in in the in-app browser (`Browser.open`) with
  that same redirect URI (`NATIVE_WEB_REDIRECT_URI` in `app.js`). Whop accepts
  it. The user finishes on the web page inside the browser tab, then comes back
  to the app. The app re-checks access when the browser closes or the app
  resumes.
- The native app already handles a return deep link:
  `com.zeonix.clearspace://oauth-callback` (registered in
  `android/app/src/main/AndroidManifest.xml` and `ios/App/App/Info.plist`). A
  return URL with `access_token` in the hash or query stores the token and
  re-checks Whop access.

**What must change in Whop once the apps exist:** add an app redirect URI for
each native target, for example `com.zeonix.clearspace://oauth-callback`, or
better a verified Android App Link / iOS Universal Link on your own domain (the
GitHub Pages domain cannot host the verification files at the root). Then in
`app.js` set `NATIVE_USE_DEEP_LINK_REDIRECT = true` so native sign-in sends
`com.zeonix.clearspace://oauth-callback` as `redirect_uri`. If Whop returns an
authorization `code` instead of an `access_token`, the token exchange must go
through `WHOP_CONFIG.sessionEndpoint` (your own server); the current app only
stores an `access_token`. Until these changes are made, native sign-in returns
to the website, not the app. Real membership checks are still off while
`PREVIEW_ENABLED = true`; turning that off also needs this flow and a real
membership test.

## Rebuild the native icons

```bash
node scripts/make-native-icons.js
```

This regenerates the Android mipmaps and the iOS `AppIcon` from the same vector
code as `node make-icons.js`. Keep the 1024 px iOS icon opaque (no alpha).

## What the owner must buy or sign up for (in this order)

Nothing below can be done from code. No store account exists yet, so no build
has been uploaded.

1. **Google Play developer account — $25 once.** Sign up at
   <https://play.google.com/console>. New personal accounts must also verify
   identity (can take a few days) and, before production, run a closed test
   with at least 12 testers for 14 days. Accept the Android SDK license and
   keep your upload key safe.
2. **A privacy policy URL.** Both stores require a public link. GitHub Pages,
   Notion or any static page works. Say what data the app stores (check-offs
   and settings stay on the device; Whop handles payment and membership data).
3. **Store listing assets.** App name, short and full description, 512×512
   icon, 1024×500 Google Play feature graphic, and at least 2 phone
   screenshots per store (iPhone 6.7"/6.9" screenshots are required for App
   Store Connect). You can capture them on a phone or emulator once a build
   runs.
4. **Google Play forms.** Data safety form (data is stored on the device; no
   analytics or ads), content rating questionnaire, target audience, and app
   access instructions (if the reviewer must see paid tiers, note the tier
   switcher; while `PREVIEW_ENABLED = true` every tier can be previewed).
   Upload the signed `app-release.aab`.
5. **Apple Developer Program — $99 per year.** Sign up at
   <https://developer.apple.com/programs/>. You need a Mac with Xcode to sign
   and archive, or a cloud Mac service such as Codemagic or EAS Build
   (Codemagic has a free monthly build allowance; EAS Build is paid). A free
   Apple ID can only test on a device for 7 days and cannot publish.
6. **App Store Connect setup.** Create the app with bundle ID
   `com.zeonix.clearspace`, fill in the listing (description, keywords,
   screenshots, privacy policy URL), the **App Privacy** answers (data not
   collected, if you add no analytics), age rating, and submit for review.
7. **Apple in-app purchase rule (important).** Apple guideline 3.1.1 requires
   digital subscriptions that unlock features inside an iOS app to use Apple's
   In-App Purchase. Apple takes 15–30% (15% if you join the App Small Business
   Program, under $1M per year). Opening Whop checkout in the system browser
   for a Pro or Ultimate plan will likely be rejected. Plan for a separate
   in-app purchase path later (StoreKit or a service like RevenueCat) for iOS,
   while the web PWA can keep Whop checkout. Google Play has its own Play
   Billing rules for in-app digital subscriptions; external checkout is
   allowed in more regions but needs the right Play Console setup. Treat the
   current Whop links as a stopgap until the billing decision is made.

## Files added for native

| File | Purpose |
| --- | --- |
| `package.json`, `package-lock.json` | Capacitor 9.2.0 and plugins, build scripts |
| `capacitor.config.json` | App ID, name, `webDir`, colors, splash, safe-area settings |
| `scripts/build-web.js` | Copies the single-source web files into `www/` |
| `scripts/make-native-icons.js` | Regenerates Android mipmaps and iOS AppIcon |
| `android/` | Android Studio / Gradle project |
| `ios/` | Xcode project (Swift Package Manager) |
| `NATIVE.md` | This guide |

Not committed (rebuilt by `npm run native:sync`): `www/`, `node_modules/`, and
the generated copies of the web assets and Capacitor config inside `android/`
and `ios/`. Source files such as `MainActivity.java`, `Info.plist` and the Xcode
project are committed.
