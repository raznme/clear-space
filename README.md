# Clear Space

Clear Space is a cleaning and home organization web app. It is mobile-first and also works on desktop. It is a PWA (Progressive Web App), so users can add it to the home screen on iPhone and Android.

## What the app does

- **Tier 1 Free:** a plain read-only list of all 18 standard spaces with basic daily and weekly tasks. No checkboxes, no colors, no tracking.
- **Tier 2 Pro ($3.25/mo or $24.95/yr):** check-offs, daily progress, a celebration at 100%, automatic weekly reset, a guilt-free Skip / Roll Forward button, the 15-Minute Quick Win, a color-coded weekly schedule, My Home Spaces toggles, and a sticky Cleaning Music Bar with quick launches and a timer.
- **Tier 3 Ultimate ($4.15/mo or $29.99/yr):** everything in Pro, plus your own embedded Spotify or YouTube Music playlist in the music bar, your own chores in every space, custom colors for days, spaces, deep clean tasks and projects, extra spaces, flexible scheduling, deep cleaning tasks, special projects, a smart reset and a Completed Projects log.

Use the tier switcher in the top bar to preview each tier. All choices are saved in the browser with `localStorage`.

## Run it locally

The app is plain static files. There is no build step and no dependency to install.

```bash
python3 -m http.server 3000
```

Then open <http://localhost:3000>.

Use a local web server, not a `file://` link. A server is needed for the service worker, offline support and "Add to Home Screen".

The icons are already in `icons/`. To make them again, run `node make-icons.js`.

## Install on a phone (PWA)

- **iPhone:** open the page in Safari, tap Share, then "Add to Home Screen".
- **Android:** open the page in Chrome, open the menu, then "Install app" or "Add to Home screen".

The app also has an "Add to Home Screen" button inside Settings.

## Native Android and iOS apps

The same web files can also be wrapped as a native app with Capacitor 9.2.0 (`com.zeonix.clearspace`, version 1.0.0). The web PWA is not affected. The native shell bundles the local web files, opens Whop sign-in in an in-app browser tab, opens external links in the system browser, keeps `localStorage`, handles the Android back button inside the app and skips the service worker.

```bash
npm install
npm run build:web
npx cap sync
```

See [NATIVE.md](NATIVE.md) for the exact Android `.aab` and iOS build commands, the Whop redirect URI change, and the list of store accounts and costs.

## Connect Whop membership tiers

All Whop settings live in **Section 1 of `app.js`**, at the top of the file. Some values are still placeholders. Fill them in to turn on real membership checks:

- `WHOP_CONFIG.clientId` — the Whop OAuth client ID
- `WHOP_CONFIG.companyId` — the Whop company ID
- `WHOP_CONFIG.plans.pro_monthly.id` and `pro_yearly.id` — the two Pro plan IDs
- `WHOP_CONFIG.plans.unlimited_monthly.id` and `unlimited_yearly.id` — the two Ultimate plan IDs
- `WHOP_CONFIG.storeUrl` — the Whop store or checkout link used by the "Upgrade on Whop" buttons
- `PREVIEW_ENABLED` — set it to `false` to use real Whop checks only

`WHOP_CONFIG.sessionEndpoint` is optional. Use it to exchange the Whop token on your own server. This is safer and avoids browser CORS limits.

Any user without an active, unexpired membership falls back to Tier 1 Free. Never commit real credentials to this repository.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell and PWA tags |
| `styles.css` | All styles |
| `data.js` | The 18 spaces, their tasks, colors and the preset week |
| `app.js` | Tier check, state, storage, rendering and actions |
| `manifest.webmanifest` | PWA manifest |
| `sw.js` | Service worker for offline use |
| `icons/` | App icons |
| `make-icons.js` | Regenerates the PWA icons |
| `package.json`, `package-lock.json` | Capacitor 9.2.0 and build scripts (native only) |
| `capacitor.config.json` | Capacitor app ID, name, colors, splash and safe-area config |
| `scripts/build-web.js` | Copies the web files into `www/` for the native builds |
| `scripts/make-native-icons.js` | Generates Android mipmaps and the iOS AppIcon |
| `android/` | Android Studio / Gradle project |
| `ios/` | Xcode project (Swift Package Manager) |
| `NATIVE.md` | Native build guide and store checklist |
