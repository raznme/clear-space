# Clear Space

Clear Space is a cleaning and home organization web app. It is mobile-first and also works on desktop. It is a PWA (Progressive Web App), so users can add it to the home screen on iPhone and Android.

## What the app does

- **Tier 1 Free:** a plain list of all 18 standard spaces with the tasks in each room, with check boxes. A weekly reset gives a cheer and confetti with the number of tasks finished that week. No colors, no tracking, no schedule.
- **Tier 2 Pro ($3.25/mo or $24.95/yr):** check-offs, progress, a celebration at 100%, a fresh start each new day, a guilt-free Skip / Roll Forward button, the 15-Minute Quick Win, room days in Settings (which room shows on which day), My Home Spaces toggles, and a sticky Cleaning Music Bar with quick launches and a timer.
- **Tier 3 Ultimate ($4.15/mo or $29.99/yr):** everything in Pro, plus your own embedded Spotify or YouTube Music playlist in the music bar, your own chores in every space, custom colors for days, spaces, deep clean tasks and projects, per-task days, extra spaces, deep cleaning tasks, special projects, a smart reset, a Completed Projects log, and the Plan your week screen.

Users choose what to do and when. No task has a daily or weekly tag. On Pro, a room with no days picked shows every day and the room days set the schedule. On Ultimate, tasks are the only thing with days: a task with no days picked stays in the plan screens and does not show on Today, and a room shows on a day when at least one task is picked for that day. The Plan your week screen opens on the first open of a new week and is always available in Settings.

Every task row has a small **How to** link that opens a YouTube search for that task. Every room header has an **Ideas** link that opens a Google search for cleaning or organizing that room. The links open in a new tab, work on all tiers, and need no login or account.

A small pet card near the top of Today (and All Spaces) grows as tasks are checked off: Baby, Little, Big, Grown. Free has one mystery pet; Pro picks from cat, dog or plant; Ultimate and owner pick any pet, name it and add extras. Switch it on or off in Settings → Pet. Growth and name stay saved, and weekly resets keep growth. The pet is on by default for all tiers.

A small diary card sits under the pet card on Today and All Spaces. Pro saves one line a day and sees recent days. Ultimate and owner also pick a mood and read all past days. Only today can be edited; past days stay as written. Entries save on this device only. Free has no diary. Switch it on or off in Settings → Diary.

Ultimate and owner get a small bonus game. When every task in a room is checked for that day, a small card after the room offers a quiet 15-second matching game (6 cards, 3 pairs). One game per room per day; closing it early still counts as playing for that day. Free and Pro never see it. Switch it on or off in Settings → Bonus game.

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

## Give away free access

### Gift codes inside the app

A gift code unlocks Pro or Ultimate for free on the device where it is entered. The user opens **Settings > Membership**, types the code, and taps **Apply code**. The code stays saved on that device. The user can remove it again in the same place.

All codes live in `GIFT_CODES` near the top of `app.js`:

```js
const GIFT_CODES = {
  'PROGIFT-7K2M': { tier: 'pro' },
  'PROGIFT-9QX4': { tier: 'pro' },
  'ULTGIFT-4H8P': { tier: 'unlimited' },
  'ULTGIFT-6T2R': { tier: 'unlimited' }
};
```

- Add, remove or rename codes in that list. Matching ignores case and spaces.
- Add `until: '2027-01-31'` to a code to make it stop working after that day.
- This is a static site, so the codes are visible in `app.js` and one code works on any number of devices. Use them as public gift codes or a thank-you code, not as secret one-time codes.

### Whop promo codes and free trials

Whop gives free access and discounts from its own dashboard:

- **Free access:** create a **Free** checkout link (Dashboard > Checkout links > Create checkout link > Pricing type: Free).
- **Free to paid:** add a **Free trial** to a recurring checkout link (Dashboard > Checkout links > edit link > Free trial > pick the free days). The user pays the normal price when the trial ends.
- **Discount code:** create a promo code under Dashboard > Marketing > Promo codes. A 100% off code makes the paid plan free. Whop checkout also has an "Add promo code" button, and a hosted checkout link applies a code for you with `?promoCode=CODE`.

To open your Whop offer from the app's **Upgrade on Whop** buttons, set `WHOP_CONFIG.promoCode` in `app.js` to a code, or set `WHOP_CONFIG.storeUrl` to your free or free-trial checkout link. Leave `promoCode` empty to use the plain store link.

Whop handles the payment and the membership. In the app, the gift tier is read from the device, not from Whop.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell and PWA tags |
| `styles.css` | All styles |
| `data.js` | The 18 spaces, their tasks, colors and day colors |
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
