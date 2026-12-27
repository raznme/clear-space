/* =====================================================================
   Clear Space — app logic
   ---------------------------------------------------------------------
   SECTION 1 is the Whop membership / access check. Edit that block to
   connect real Whop OAuth + plans. Everything else reads ACCESS.tier,
   so no other file needs to change.
   ===================================================================== */
'use strict';

/* =====================================================================
   0. NATIVE SHELL (Capacitor) — Android & iOS
   ---------------------------------------------------------------------
   These helpers do nothing on the web. Inside the Capacitor app the
   native bridge injects window.Capacitor before app.js runs.
   ===================================================================== */
const NATIVE_APP_SCHEME = 'com.zeonix.clearspace';
const NATIVE_OAUTH_REDIRECT = NATIVE_APP_SCHEME + '://oauth-callback';
const NATIVE_WEB_REDIRECT_URI = 'https://raznme.github.io/clear-space/';
/* Whop currently allows only the web redirect URI. After you add the app
   redirect URI in Whop, set this to true so native sign-in returns to the app. */
const NATIVE_USE_DEEP_LINK_REDIRECT = false;

const CAP_GLOBAL = (typeof window !== 'undefined' && window.Capacitor) ? window.Capacitor : null;
const IS_NATIVE = !!(CAP_GLOBAL && typeof CAP_GLOBAL.isNativePlatform === 'function' && CAP_GLOBAL.isNativePlatform());

function nativePlugin(name) {
  try {
    return (CAP_GLOBAL && CAP_GLOBAL.Plugins && CAP_GLOBAL.Plugins[name]) || null;
  } catch (e) { return null; }
}

/* Open a link in the system browser (default browser app / its in-app tab). */
function openSystemBrowser(url) {
  if (!IS_NATIVE || !/^https?:\/\//i.test(url || '')) return false;
  const launcher = nativePlugin('AppLauncher');
  if (launcher && launcher.openUrl) {
    launcher.openUrl({ url }).then((res) => {
      if (res && res.completed === false) location.href = url;
    }).catch(() => { location.href = url; });
    return true;
  }
  /* Capacitor sends external URLs to the system browser. */
  location.href = url;
  return true;
}

/* Open an OAuth or checkout page in an in-app browser tab (SFSafariViewController / Custom Tabs). */
function openInAppBrowser(url) {
  if (!IS_NATIVE) return false;
  const browser = nativePlugin('Browser');
  if (browser && browser.open) {
    browser.open({ url }).catch(() => { location.href = url; });
    return true;
  }
  location.href = url;
  return true;
}

/* =====================================================================
   1. ACCESS CONTROL — Whop membership tiers
   ---------------------------------------------------------------------
   Free is always the fallback. A user without an active, unexpired
   membership can never be above Tier 1.

   To go live:
     1. Fill clientId, companyId and the four plan IDs from Whop.
     2. Set PREVIEW_ENABLED = false (or leave it; it only affects the
        preview switcher).
     3. For the safest token exchange, point sessionEndpoint at your own
        server (it receives { token } and returns { tier, membership }).
        Whop's REST API may block direct browser calls, so a tiny proxy
        is recommended. Without it the app calls Whop directly and falls
        back to Free on any error.
   ===================================================================== */
const WHOP_CONFIG = {
  clientId: 'app_Chg4qqWv4oBjt9',   // Whop OAuth client id
  companyId: 'biz_Sd4jt4SQwAMXkS',  // Whop company / business id
  redirectUri: location.origin + location.pathname,
  authorizeUrl: 'https://whop.com/oauth/authorize',
  apiBase: 'https://api.whop.com/api/v5',
  sessionEndpoint: '',          // optional: '/api/whop/session'
  storeUrl: 'https://whop.com/zeonix/clear-space-color-coded-motivational-cleaning-app/', // Whop store / checkout URL
  promoCode: '',                // optional: added to the upgrade link as ?promoCode=YOUR_CODE
  plans: {
    pro_monthly:       { id: 'plan_Kpbksdb03jTRv',     tier: 'pro',       label: 'Pro monthly',       price: '$3.25/mo'  },
    pro_yearly:        { id: 'plan_ixK3rHgnaCkPk',     tier: 'pro',       label: 'Pro yearly',        price: '$24.95/yr' },
    unlimited_monthly: { id: 'plan_FmO6psiQi6Ms9',     tier: 'unlimited', label: 'Ultimate monthly',  price: '$4.15/mo'  },
    unlimited_yearly:  { id: 'plan_QxxyMLoY7RDwi',     tier: 'unlimited', label: 'Ultimate yearly',   price: '$29.99/yr' }
  }
};

/* Preview mode powers the tier switcher in the top bar. Set to false to
   force real Whop membership checks only. */
const PREVIEW_ENABLED = true;

/* Owner unlock. Open the app once with ?owner=<code>. Change this code. */
const OWNER_CODE = 'clearspace-owner';
const OWNER_KEY = 'clearspace.owner';

function ownerOn() {
  try { return localStorage.getItem(OWNER_KEY) === '1'; } catch (e) { return false; }
}

function setOwnerFlag(on) {
  try {
    if (on) localStorage.setItem(OWNER_KEY, '1');
    else localStorage.removeItem(OWNER_KEY);
  } catch (e) { /* private mode */ }
}

/* A wrong or missing ?owner= value does nothing at all. A correct code stays in
   the address bar so Add to Home Screen saves the full owner URL. */
function applyOwnerParam() {
  const params = new URLSearchParams(location.search);
  if (!params.has('owner') || params.get('owner') !== OWNER_CODE) return false;
  setOwnerFlag(true);
  state.previewTier = 'unlimited';
  saveState();
  return true;
}

const TIERS = {
  free:      { key: 'free',      label: 'Free',      sub: 'Basic',     monthly: 'Free',    yearly: 'Free',     rank: 0 },
  pro:       { key: 'pro',       label: 'Pro',       sub: 'Pro',       monthly: '$3.25/mo', yearly: '$24.95/yr', rank: 1 },
  unlimited: { key: 'unlimited', label: 'Ultimate', sub: 'Ultimate', monthly: '$4.15/mo', yearly: '$29.99/yr', rank: 2 }
};
const TIER_KEYS = ['free', 'pro', 'unlimited'];

const ACCESS = { tier: 'free', source: 'default', membership: null, checkedAt: null };
const tierRank = (t) => (TIERS[t] ? TIERS[t].rank : 0);
const atLeast = (t, min) => tierRank(t) >= tierRank(min);
const tier = () => ACCESS.tier;
const isPro = () => atLeast(ACCESS.tier, 'pro');
const isUnlimited = () => ACCESS.tier === 'unlimited';

/* Gift codes. Each code gives a free tier to the device it is entered on.
   Case and extra spaces are ignored. `until` is optional (YYYY-MM-DD);
   after that day the code stops working. Add, remove or change codes here. */
const GIFT_CODES = {
  'PROGIFT-7K2M': { tier: 'pro' },
  'PROGIFT-9QX4': { tier: 'pro' },
  'ULTGIFT-4H8P': { tier: 'unlimited' },
  'ULTGIFT-6T2R': { tier: 'unlimited' }
};

function normalizeGiftCode(raw) {
  return String(raw || '').toUpperCase().replace(/\s+/g, '');
}

function giftEntry(raw) {
  const code = normalizeGiftCode(raw);
  if (!code || !Object.prototype.hasOwnProperty.call(GIFT_CODES, code)) return null;
  const entry = GIFT_CODES[code];
  if (!entry || !TIERS[entry.tier]) return null;
  if (entry.until) {
    const end = Date.parse(entry.until + 'T23:59:59');
    if (Number.isFinite(end) && Date.now() > end) return null;
  }
  return { code, tier: entry.tier, until: entry.until || '' };
}

function activeGift() {
  const saved = state && state.gift;
  if (!saved || !saved.code) return null;
  return giftEntry(saved.code);
}

function giftTier() {
  const gift = activeGift();
  return gift ? gift.tier : 'free';
}

function planTierFromId(planId) {
  if (!planId) return 'free';
  let best = 'free';
  Object.values(WHOP_CONFIG.plans).forEach((plan) => {
    if (plan.id === planId && tierRank(plan.tier) > tierRank(best)) best = plan.tier;
  });
  return best;
}

function membershipIsActive(m, now = Date.now()) {
  if (!m) return false;
  const status = String(m.status || '').toLowerCase();
  const statusOk = m.valid === true || status === 'active' || status === 'trialing';
  if (!statusOk) return false;
  const end = m.renewal_period_end || m.expires_at || m.expiration_date;
  if (end) {
    const endMs = typeof end === 'number' ? end * (end < 1e12 ? 1000 : 1) : Date.parse(end);
    if (Number.isFinite(endMs) && endMs < now) return false; // expired
  }
  return true;
}

/* The one place that turns Whop memberships into a tier. */
function tierFromMemberships(memberships) {
  if (!Array.isArray(memberships)) return { tier: 'free', membership: null };
  let best = 'free';
  let bestMembership = null;
  memberships.forEach((m) => {
    if (!membershipIsActive(m)) return;
    const planTier = planTierFromId(m.plan_id || m.planId || m.plan_ids?.[0]);
    if (tierRank(planTier) > tierRank(best)) {
      best = planTier;
      bestMembership = m;
    }
  });
  return { tier: best, membership: bestMembership };
}

function whopSessionToken() {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, '')).get('access_token');
  if (fromHash) {
    try { sessionStorage.setItem('clearspace.whop.token', fromHash); } catch (e) { /* private mode */ }
    history.replaceState(null, '', location.pathname + location.search);
    return fromHash;
  }
  try { return sessionStorage.getItem('clearspace.whop.token') || ''; } catch (e) { return ''; }
}

async function fetchWhopMemberships(token) {
  if (WHOP_CONFIG.sessionEndpoint) {
    const res = await fetch(WHOP_CONFIG.sessionEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    if (!res.ok) throw new Error('Session exchange failed');
    const data = await res.json();
    return { memberships: data.memberships || [], directTier: data.tier || null };
  }
  const url = new URL(WHOP_CONFIG.apiBase + '/me/memberships');
  if (WHOP_CONFIG.companyId) url.searchParams.set('company_id', WHOP_CONFIG.companyId);
  const res = await fetch(url.toString(), { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Whop API returned ' + res.status);
  const data = await res.json();
  return { memberships: Array.isArray(data) ? data : (data.data || []), directTier: null };
}

/* Real membership check. Any failure → Tier 1 Free. */
async function resolveWhopAccess() {
  if (ownerOn()) {
    ACCESS.source = 'owner';
    ACCESS.checkedAt = Date.now();
    render();
    return ACCESS;
  }
  const gift = activeGift();
  if (gift) {
    applyAccess(gift.tier, 'gift', null);
    return ACCESS;
  }
  const token = whopSessionToken();
  if (!token) {
    applyAccess('free', 'fallback', null);
    return ACCESS;
  }
  try {
    const { memberships, directTier } = await fetchWhopMemberships(token);
    if (directTier && TIERS[directTier]) {
      applyAccess(directTier, 'whop', null);
      return ACCESS;
    }
    const { tier: t, membership } = tierFromMemberships(memberships);
    applyAccess(t, t === 'free' ? 'fallback' : 'whop', membership);
    return ACCESS;
  } catch (err) {
    console.warn('Whop check failed, falling back to Free.', err);
    applyAccess('free', 'fallback', null);
    return ACCESS;
  }
}

function applyAccess(nextTier, source, membership) {
  const safeTier = TIERS[nextTier] ? nextTier : 'free';
  if (ownerOn()) { // owner mode ignores every Whop result
    ACCESS.source = 'owner';
    ACCESS.membership = membership || null;
    ACCESS.checkedAt = Date.now();
    render();
    return;
  }
  const gift = activeGift(); // an active gift code stays above the Whop result
  if (gift) {
    ACCESS.tier = gift.tier;
    ACCESS.source = 'gift';
    ACCESS.membership = membership || null;
    ACCESS.checkedAt = Date.now();
    render();
    return;
  }
  ACCESS.tier = PREVIEW_ENABLED ? ACCESS.tier : safeTier; // preview value is set by setPreviewTier
  if (!PREVIEW_ENABLED) {
    ACCESS.source = source;
    ACCESS.membership = membership || null;
    ACCESS.checkedAt = Date.now();
    if (!isPro()) state.quickWin = false;
  }
  render();
}

function startWhopLogin() {
  if (!WHOP_CONFIG.clientId) {
    toast('Whop is not connected yet.', 'Add your Whop client ID in app.js, then try again.');
    return;
  }
  const params = new URLSearchParams({
    client_id: WHOP_CONFIG.clientId,
    redirect_uri: IS_NATIVE
      ? (NATIVE_USE_DEEP_LINK_REDIRECT ? NATIVE_OAUTH_REDIRECT : NATIVE_WEB_REDIRECT_URI)
      : WHOP_CONFIG.redirectUri,
    response_type: 'code',
    scope: 'openid profile email',
    state: Math.random().toString(36).slice(2)
  });
  const url = WHOP_CONFIG.authorizeUrl + '?' + params.toString();
  if (IS_NATIVE && openInAppBrowser(url)) return;
  location.href = url;
}

function whopUpgradeUrl() {
  const base = WHOP_CONFIG.storeUrl || '';
  const code = String(WHOP_CONFIG.promoCode || '').trim();
  if (!base || !code) return base;
  try {
    const url = new URL(base);
    url.searchParams.set('promoCode', code);
    return url.toString();
  } catch (e) { return base; }
}

function handleUpgradeClick() {
  const url = whopUpgradeUrl();
  if (url) {
    if (openSystemBrowser(url)) return;
    window.open(url, '_blank', 'noopener');
    return;
  }
  toast('Whop store link not set yet.', 'Add your checkout URL in app.js → WHOP_CONFIG.storeUrl.');
  openSheet('membership');
}

/* =====================================================================
   2. State + storage
   ===================================================================== */
const STORAGE_KEY = 'clearspace.v1';

function defaultState() {
  return {
    version: 1,
    previewTier: 'free',
    gift: null,
    view: 'today',
    quickWin: false,
    disabledSpaces: [],
    checks: {},
    dayColors: { ...PRESET_DAY_COLORS },
    spaceColors: {},
    schedule: {},
    scheduleVersion: 2,
    taskDays: {},
    customSpaces: [],
    customChores: {},
    deepClean: [],
    projects: [],
    completedProjects: [],
    music: { url: '', provider: '' },
    pet: { on: true, kind: '', name: '', extras: [], growth: 0, revealed: false },
    diary: { on: true, entries: {} },
    game: { on: true, played: {} },
    meta: { lastDaily: '', lastWeekly: '', planWeek: '' },
    skips: {},
    rollover: null
  };
}

let state = defaultState();
const memory = { celebrated: new Set(), openDetails: new Set(), pendingFreeReward: 0, petHappy: false };

function mergeState(base, saved) {
  const next = { ...base, ...saved };
  next.dayColors = { ...base.dayColors, ...(saved.dayColors || {}) };
  next.schedule = (saved.schedule && typeof saved.schedule === 'object' && !Array.isArray(saved.schedule)) ? { ...saved.schedule } : {};
  next.scheduleVersion = 2;
  if (!saved.scheduleVersion) {
    /* Old data copied PRESET_SCHEDULE into every room. A room with no days
       picked now shows every day, so clear entries that are still the old
       preset and keep any room the user changed. */
    Object.keys(next.schedule).forEach((id) => {
      const preset = PRESET_SCHEDULE[id];
      const days = next.schedule[id];
      if (preset && Array.isArray(days) && days.join(',') === preset.join(',')) delete next.schedule[id];
    });
  }
  Object.keys(next.schedule).forEach((id) => {
    const days = next.schedule[id];
    next.schedule[id] = Array.isArray(days) ? DAY_KEYS.filter((d) => days.includes(d)) : [];
  });
  next.music = { ...base.music, ...(saved.music || {}) };
  next.pet = normalizePet(saved.pet);
  next.diary = normalizeDiary(saved.diary);
  next.game = normalizeGame(saved.game);
  next.meta = { ...base.meta, ...(saved.meta || {}) };
  if (typeof next.meta.planWeek !== 'string') next.meta.planWeek = '';
  if (typeof next.meta.lastDaily !== 'string') next.meta.lastDaily = '';
  if (typeof next.meta.lastWeekly !== 'string') next.meta.lastWeekly = '';
  next.checks = saved.checks && typeof saved.checks === 'object' ? saved.checks : {};
  next.skips = saved.skips && typeof saved.skips === 'object' ? saved.skips : {};
  ['disabledSpaces', 'customSpaces', 'deepClean', 'projects', 'completedProjects'].forEach((k) => {
    if (!Array.isArray(next[k])) next[k] = base[k];
  });
  next.customChores = (saved.customChores && typeof saved.customChores === 'object' && !Array.isArray(saved.customChores)) ? saved.customChores : {};
  next.taskDays = (saved.taskDays && typeof saved.taskDays === 'object' && !Array.isArray(saved.taskDays)) ? saved.taskDays : {};
  if (!TIERS[next.previewTier]) next.previewTier = 'free';
  if (!['today', 'all'].includes(next.view)) next.view = 'today';
  if (!TIER_KEYS.includes(next.previewTier)) next.previewTier = 'free';
  const savedGift = saved.gift;
  next.gift = (savedGift && typeof savedGift === 'object' && savedGift.code && TIERS[savedGift.tier])
    ? { code: normalizeGiftCode(savedGift.code), tier: savedGift.tier, at: Number(savedGift.at) || 0 }
    : null;
  return next;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    state = mergeState(defaultState(), JSON.parse(raw));
  } catch (err) {
    console.warn('Saved data could not be read. Starting fresh.', err);
    state = defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save on this device.', err);
  }
}

function persist() {
  saveState();
  render();
}

/* =====================================================================
   3. Dates, reset logic
   ===================================================================== */
const DAY_KEYS = DAYS.map((d) => d.key);

function pad2(n) { return String(n).padStart(2, '0'); }

function dateKey(d = new Date()) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function todayKey() { return dateKey(new Date()); }
function tomorrowKey() { return shiftDateKey(todayKey(), 1); }
function shiftDateKey(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return dateKey(dt);
}
function todayDay() {
  const js = new Date().getDay(); // 0 = Sunday
  return DAY_KEYS[(js + 6) % 7];   // mon..sun
}
function isoWeekKey(d = new Date()) {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayNum = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - dayNum + 3);
  const firstThursday = new Date(date.getFullYear(), 0, 4);
  const diff = date - firstThursday;
  const week = 1 + Math.round(diff / (7 * 24 * 3600 * 1000));
  return date.getFullYear() + '-W' + pad2(week);
}
function formatDate(d = new Date()) {
  try {
    return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  } catch (e) {
    return d.toDateString();
  }
}

/* Automatic resets. Free and Ultimate checks clear each new week; Pro checks
   clear each new day. Deep clean tasks and special projects keep their state. */
function runAutoResets() {
  const today = todayKey();
  const week = isoWeekKey();
  const clearSpaceChecks = () => {
    Object.keys(state.checks).forEach((key) => {
      if (key.startsWith('s:')) delete state.checks[key];
    });
  };

  if (taskDaysFeatureOn()) {
    if (state.meta.lastWeekly !== week) {
      clearSpaceChecks();
      state.meta.lastWeekly = week;
      state.meta.lastDaily = today;
    }
  } else if (isPro()) {
    if (state.meta.lastDaily !== today) {
      clearSpaceChecks();
      state.meta.lastDaily = today;
      state.meta.lastWeekly = week;
    }
  } else if (state.meta.lastWeekly !== week) {
    const finished = Object.keys(state.checks).filter((key) => key.startsWith('s:') && state.checks[key]).length;
    if (finished > 0) memory.pendingFreeReward = finished;
    clearSpaceChecks();
    state.meta.lastWeekly = week;
    state.meta.lastDaily = today;
  }

  if (state.rollover && state.rollover.to < today && state.rollover.to !== today) {
    state.rollover = null;
  }
  saveState();
}

/* =====================================================================
   4. Spaces, tasks, colors, schedules
   ===================================================================== */
function standardSpaces() {
  return STANDARD_SPACES.map((s) => ({
    id: s.id, name: s.name, group: s.group, color: s.color,
    tasks: s.tasks.map((t) => ({ label: Array.isArray(t) ? t[0] : t })),
    custom: false
  }));
}

function customSpaces() {
  return (state.customSpaces || []).map((s) => ({
    id: s.id,
    name: s.name,
    group: 'extra',
    color: s.color || 'teal',
    tasks: (s.tasks || []).map((t) => ({ label: typeof t === 'string' ? t : (t && t.label) || '' })).filter((t) => t.label),
    custom: true
  }));
}

/* Custom chores ("misc chores"): Ultimate only. Saved per space in
   state.customChores = { spaceId: [{ id, label }] }. Old or odd saved data
   is cleaned here, never trusted. */
function choresMap() {
  if (!state.customChores || typeof state.customChores !== 'object' || Array.isArray(state.customChores)) return {};
  return state.customChores;
}

function choresFor(spaceId) {
  const raw = choresMap()[spaceId];
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c === 'object' && typeof c.label === 'string' && c.label.trim())
    .map((c, i) => ({
      id: typeof c.id === 'string' && c.id ? c.id : 'chore-legacy-' + i,
      label: c.label.trim()
    }));
}

function withChores(space) {
  if (!isUnlimited()) return space;
  const chores = choresFor(space.id);
  if (!chores.length) return space;
  return {
    ...space,
    tasks: [
      ...space.tasks,
      ...chores.map((c) => ({ label: c.label, custom: true, choreId: c.id }))
    ]
  };
}

function allSpaces() {
  return [...standardSpaces(), ...customSpaces()].map(withChores);
}

function findSpace(id) {
  return allSpaces().find((s) => s.id === id) || null;
}

function isSpaceEnabled(id) {
  if (!isPro()) return true; // Free always shows all 18
  return !state.disabledSpaces.includes(id);
}

function visibleSpaces() {
  if (!isPro()) {
    return standardSpaces(); // Free: all 18, always
  }
  const pool = isUnlimited() ? allSpaces() : standardSpaces();
  return pool.filter((s) => isSpaceEnabled(s.id));
}

/* Picked room days. Pro only: Ultimate and owner pick days per task instead.
   [] means no days picked: the room shows every day. */
function scheduleFor(spaceId) {
  if (ownerOn() || !isPro() || isUnlimited()) return [];
  if (!STANDARD_SPACES.some((s) => s.id === spaceId)) return [];
  const days = state.schedule[spaceId];
  return Array.isArray(days) ? DAY_KEYS.filter((d) => days.includes(d)) : [];
}

function dayColorKey(day) {
  if (!isPro()) return 'white';
  if (isUnlimited()) return state.dayColors[day] || PRESET_DAY_COLORS[day] || 'white';
  return PRESET_DAY_COLORS[day] || 'white';
}
function dayColorHex(day) {
  const key = dayColorKey(day);
  return (COLORS[key] && COLORS[key].hex) || '#DED7C9';
}
function spaceColorKey(space) {
  if (!isPro()) return 'white';
  if (isUnlimited()) return state.spaceColors[space.id] || space.color || 'slate';
  return space.color || 'slate';
}
function spaceColorHex(space) {
  const key = spaceColorKey(space);
  return (COLORS[key] && COLORS[key].hex) || '#B9B1A3';
}
function dayNames(days = []) {
  return DAYS.filter((d) => days.includes(d.key)).map((d) => d.short).join(', ');
}

/* '' = real today. Any other value is a temporary view-only day. */
let viewDay = '';

function activeDay() {
  return DAY_KEYS.includes(viewDay) ? viewDay : todayDay();
}
function isViewingToday() {
  return activeDay() === todayDay();
}
function canSwitchDays() {
  return isUnlimited() || ownerOn();
}
function dayInfo(key = activeDay()) {
  return DAYS.find((d) => d.key === key) || DAYS[0];
}
function dateForDay(dayKey) {
  const now = new Date();
  const todayIdx = DAY_KEYS.indexOf(todayDay());
  const targetIdx = DAY_KEYS.indexOf(dayKey);
  if (targetIdx < 0) return now;
  const delta = (targetIdx - todayIdx + 7) % 7;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta);
}
/* Per-task days (Ultimate and owner). Tasks are the only thing with days.
   Empty or missing = not scheduled: listed only in the planning screens. */
function taskDaysFeatureOn() {
  return isUnlimited() || ownerOn();
}
function taskScheduleKey(spaceId, index, task) {
  if (task && task.custom && task.choreId) return spaceId + ':c:' + task.choreId;
  return spaceId + ':i' + index;
}
function rawTaskDays(key) {
  const map = state.taskDays;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return [];
  const list = map[key];
  if (!Array.isArray(list)) return [];
  return DAY_KEYS.filter((d) => list.includes(d));
}
function taskDaysFor(spaceId, index, task) {
  return rawTaskDays(taskScheduleKey(spaceId, index, task));
}
function tasksForSpaceOnDay(space, day) {
  const entries = space.tasks.map((task, index) => ({ task, index }));
  if (taskDaysFeatureOn()) {
    /* Ultimate and owner: a task shows only on its picked days. */
    return entries.filter(({ task, index }) => taskDaysFor(space.id, index, task).includes(day));
  }
  if (isPro()) {
    /* Pro: room days. No days picked means the room shows every day. */
    const roomDays = scheduleFor(space.id);
    return (roomDays.length === 0 || roomDays.includes(day)) ? entries : [];
  }
  return entries;
}
function spacesForDay(day) {
  return visibleSpaces().filter((s) => tasksForSpaceOnDay(s, day).length > 0);
}
function todaySpaces() {
  return spacesForDay(todayDay());
}

function taskKey(spaceId, index) { return 's:' + spaceId + ':' + index; }
function deepKey(id) { return 'd:' + id; }

function deepCleanList() {
  return isUnlimited() ? (state.deepClean || []) : [];
}
function projectList() {
  return isUnlimited() ? (state.projects || []) : [];
}

/* =====================================================================
   5. Progress model
   ===================================================================== */
function todayModel(day = todayDay()) {
  const today = todayKey();
  const isToday = day === todayDay();
  const entries = [];
  const seen = new Set();

  const push = (entry) => {
    if (seen.has(entry.key)) return;
    seen.add(entry.key);
    entries.push(entry);
  };

  spacesForDay(day).forEach((space) => {
    const color = spaceColorHex(space);
    tasksForSpaceOnDay(space, day).forEach(({ task, index }) => {
      const key = taskKey(space.id, index);
      push({
        type: 'task', key, spaceId: space.id, index,
        label: task.label,
        color, spaceName: space.name, helpRoom: space.name,
        checked: !!state.checks[key]
      });
    });
  });

  /* Rolled-forward tasks from yesterday */
  if (isToday && state.rollover && state.rollover.to === today && Array.isArray(state.rollover.items)) {
    state.rollover.items.forEach((item) => {
      if (item.type === 'deep') {
        const deep = (state.deepClean || []).find((d) => d.id === item.id);
        if (!deep) return;
        push({
          type: 'deep', key: deepKey(deep.id), id: deep.id,
          label: deep.name, tag: 'rolled forward', helpRoom: '',
          color: colorOf(deep.color), spaceName: 'Deep cleaning',
          checked: !!state.checks[deepKey(deep.id)]
        });
      } else if (item.type === 'project') {
        const project = (state.projects || []).find((p) => p.id === item.id);
        if (!project) return;
        push({
          type: 'project', key: 'p:' + project.id, id: project.id,
          label: project.name, tag: 'rolled forward', helpRoom: '',
          color: colorOf(project.color), spaceName: 'Special project',
          checked: !!project.done
        });
      } else {
        const space = findSpace(item.spaceId);
        if (!space || !space.tasks[item.index]) return;
        const task = space.tasks[item.index];
        push({
          type: 'task', key: taskKey(space.id, item.index), spaceId: space.id, index: item.index,
          label: task.label,
          color: spaceColorHex(space), spaceName: space.name, helpRoom: space.name,
          checked: !!state.checks[taskKey(space.id, item.index)]
        });
      }
    });
  }

  /* Deep cleaning tasks scheduled today */
  (state.deepClean || []).forEach((deep) => {
    if (!isUnlimited() || !Array.isArray(deep.days) || !deep.days.includes(day)) return;
    const key = deepKey(deep.id);
    push({
      type: 'deep', key, id: deep.id,
      label: deep.name, tag: 'deep clean', helpRoom: '',
      color: colorOf(deep.color), spaceName: 'Deep cleaning',
      checked: !!state.checks[key]
    });
  });

  /* Special projects scheduled today */
  (state.projects || []).forEach((project) => {
    if (!isUnlimited() || !Array.isArray(project.days) || !project.days.includes(day)) return;
    push({
      type: 'project', key: 'p:' + project.id, id: project.id,
      label: project.name, tag: 'special project', helpRoom: '',
      color: colorOf(project.color), spaceName: 'Special project',
      checked: !!project.done
    });
  });

  return entries;
}

function activeModel() {
  return todayModel(activeDay());
}

function colorOf(key) {
  return (COLORS[key] && COLORS[key].hex) || (COLORS.slate && COLORS.slate.hex) || '#B9B1A3';
}

function progressOf(entries) {
  const total = entries.length;
  const done = entries.filter((e) => e.checked).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, pct, left: total - done };
}

function quickWinPicks() {
  const entries = todayModel().filter((e) => e.type === 'task' || e.type === 'deep' || e.type === 'project');
  if (!entries.length) return [];
  const bySpace = new Map();
  entries.forEach((e) => {
    const key = e.spaceId || e.id;
    if (!bySpace.has(key)) bySpace.set(key, []);
    bySpace.get(key).push(e);
  });
  const picks = [];
  const used = new Set();
  const pickFrom = (list) => {
    /* Stable order: the three picks must not change while you tick them. */
    const sorted = [...list].sort((a, b) => a.label.length - b.label.length);
    for (const item of sorted) {
      if (used.has(item.key)) continue;
      picks.push(item);
      used.add(item.key);
      return true;
    }
    return false;
  };
  bySpace.forEach((list) => { if (picks.length < 3) pickFrom(list); });
  while (picks.length < 3) {
    const remaining = entries.filter((e) => !used.has(e.key)).sort((a, b) => a.label.length - b.label.length);
    if (!remaining.length) break;
    const next = remaining[0];
    picks.push(next);
    used.add(next.key);
  }
  return picks.slice(0, 3);
}

/* =====================================================================
   5b. Pet (Ultimate extra; lighter versions on Free and Pro)
   ===================================================================== */
const PETS = [
  { key: 'cat', label: 'Cat', emoji: '🐱' },
  { key: 'dog', label: 'Dog', emoji: '🐶' },
  { key: 'plant', label: 'Plant', emoji: '🪴' },
  { key: 'bunny', label: 'Bunny', emoji: '🐰' },
  { key: 'fish', label: 'Fish', emoji: '🐠' }
];
const PRO_PET_KEYS = ['cat', 'dog', 'plant'];
const PET_EXTRAS = [
  { key: 'bed', label: 'Bed', emoji: '🛏️' },
  { key: 'garden', label: 'Garden', emoji: '🌿' },
  { key: 'toy', label: 'Toy', emoji: '🧸' },
  { key: 'cushion', label: 'Cushion', emoji: '🛋️' }
];
const PET_STAGES = [
  { key: 'baby', label: 'Baby', min: 0 },
  { key: 'little', label: 'Little', min: 3 },
  { key: 'big', label: 'Big', min: 7 },
  { key: 'grown', label: 'Grown', min: 12 }
];

function normalizePet(saved) {
  const base = { on: true, kind: '', name: '', extras: [], growth: 0, revealed: false };
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const kind = PETS.some((p) => p.key === saved.kind) ? saved.kind : '';
  const growth = Math.max(0, Math.floor(Number(saved.growth) || 0));
  const name = typeof saved.name === 'string' ? saved.name.trim().slice(0, 24) : '';
  const extras = Array.isArray(saved.extras)
    ? PET_EXTRAS.map((e) => e.key).filter((k) => saved.extras.includes(k))
    : [];
  return { on: saved.on !== false, kind, name, extras, growth, revealed: saved.revealed === true || !!kind };
}

/* Owner gets everything, like Ultimate. */
function petTier() {
  if (isUnlimited() || ownerOn()) return 'unlimited';
  if (isPro()) return 'pro';
  return 'free';
}
function petAllowedKeys() {
  return petTier() === 'pro' ? PRO_PET_KEYS : PETS.map((p) => p.key);
}
function petByKey(key) {
  return PETS.find((p) => p.key === key) || PETS[0];
}
function petDisplayKey() {
  const saved = state.pet.kind;
  const allowed = petAllowedKeys();
  if (allowed.includes(saved)) return saved;
  if (petTier() === 'free' && PETS.some((p) => p.key === saved)) return saved;
  return allowed[0];
}
function petStageInfo(growth) {
  const g = Math.max(0, Math.floor(Number(growth) || 0));
  let idx = 0;
  PET_STAGES.forEach((s, i) => { if (g >= s.min) idx = i; });
  const stage = PET_STAGES[idx];
  const next = PET_STAGES[idx + 1] || null;
  const pct = next ? Math.round(((g - stage.min) / (next.min - stage.min)) * 100) : 100;
  return {
    index: idx, label: stage.label, nextLabel: next ? next.label : '',
    remaining: next ? Math.max(0, next.min - g) : 0,
    pct: Math.max(0, Math.min(100, pct))
  };
}
function ensurePetRevealed() {
  if (petTier() !== 'free' || state.pet.revealed) return;
  const pick = PETS[Math.floor(Math.random() * PETS.length)] || PETS[0];
  state.pet.kind = pick.key;
  state.pet.revealed = true;
  saveState();
  toast('Your mystery pet is a ' + pick.label + '!', 'Check off tasks to help it grow.');
}
/* Each newly checked task adds one point. Growth is never taken away. */
function addPetGrowth(amount = 1) {
  if (!state.pet || typeof state.pet !== 'object') state.pet = normalizePet(null);
  const before = petStageInfo(state.pet.growth).index;
  state.pet.growth = Math.max(0, Math.floor(Number(state.pet.growth) || 0)) + amount;
  const after = petStageInfo(state.pet.growth);
  memory.petHappy = true;
  setTimeout(() => {
    memory.petHappy = false;
    const el = document.querySelector('.pet-card');
    if (el) el.classList.remove('is-happy');
  }, 900);
  if (after.index > before) {
    toast('Your pet is ' + after.label + ' now.', 'Every checked task helps it grow.');
  }
}
function togglePet() {
  state.pet.on = !state.pet.on;
  saveState();
  render();
  renderSheet();
  toast(state.pet.on ? 'Pet on.' : 'Pet hidden.', state.pet.on ? 'Your pet is back with all its growth.' : 'Its growth and name are kept.');
}
function pickPet(kind) {
  const tier = petTier();
  if (tier === 'free') { lockToast('Picking a pet'); return; }
  if (!petAllowedKeys().includes(kind)) { lockToast('More pet choices'); return; }
  state.pet.kind = kind;
  state.pet.revealed = true;
  saveState();
  render();
  renderSheet();
  toast(petByKey(kind).label + ' is your pet now.');
}
function togglePetExtra(key) {
  if (petTier() !== 'unlimited') { lockToast('Pet extras'); return; }
  if (!PET_EXTRAS.some((e) => e.key === key)) return;
  const set = new Set(Array.isArray(state.pet.extras) ? state.pet.extras : []);
  if (set.has(key)) set.delete(key); else set.add(key);
  state.pet.extras = PET_EXTRAS.map((e) => e.key).filter((k) => set.has(k));
  saveState();
  render();
  renderSheet();
}
function savePetName(raw) {
  if (petTier() !== 'unlimited') { lockToast('Naming your pet'); return; }
  const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  state.pet.name = name;
  saveState();
  render();
  renderSheet();
  toast(name ? 'Pet named ' + name + '.' : 'Pet name cleared.');
}

function petCardHTML() {
  if (!state.pet || !state.pet.on) return '';
  ensurePetRevealed();
  const tier = petTier();
  const pet = petByKey(petDisplayKey());
  const stage = petStageInfo(state.pet.growth);
  const displayName = tier === 'unlimited' && state.pet.name ? state.pet.name : pet.label;
  const note = stage.nextLabel
    ? stage.remaining + ' more check' + (stage.remaining === 1 ? '' : 's') + ' to ' + stage.nextLabel
    : 'All grown up and happy.';
  const extras = (tier === 'unlimited' ? state.pet.extras : [])
    .map((k) => PET_EXTRAS.find((e) => e.key === k)).filter(Boolean);
  return `<section class="pet-card ${memory.petHappy ? 'is-happy' : ''}" data-pet="${pet.key}" data-pet-stage="${esc(stage.label.toLowerCase())}" aria-label="Your pet: ${esc(displayName)}, ${esc(stage.label)}">
    <div class="pet-pic" aria-hidden="true"><span class="pet-emoji">${pet.emoji}</span>${memory.petHappy ? '<span class="pet-heart">♥</span>' : ''}</div>
    <div class="pet-info">
      <div class="pet-line"><strong class="pet-name">${esc(displayName)}</strong><span class="pet-stage">${esc(stage.label)}</span>${tier === 'free' ? '<span class="pet-tag">Mystery pet</span>' : ''}</div>
      <div class="pet-progress" role="progressbar" aria-valuenow="${stage.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Pet growth to next stage"><i style="width:${stage.pct}%"></i></div>
      <p class="pet-note">${esc(note)}</p>
    </div>
    ${extras.length ? `<div class="pet-extras" aria-label="Pet extras">${extras.map((e) => `<span title="${esc(e.label)}" aria-label="${esc(e.label)}">${e.emoji}</span>`).join('')}</div>` : ''}
  </section>`;
}

function petSettingsHTML() {
  const tier = petTier();
  const tag = tier === 'unlimited' ? 'Ultimate' : tier === 'pro' ? 'Pro' : 'Free';
  const current = petDisplayKey();
  const choices = tier === 'free' ? '' : `<div class="pet-choices">${petAllowedKeys().map((key) => {
    const p = petByKey(key);
    const active = current === key;
    return `<button type="button" class="pet-choice ${active ? 'is-active' : ''}" data-action="pick-pet" data-kind="${p.key}" aria-pressed="${active}"><span aria-hidden="true">${p.emoji}</span>${esc(p.label)}</button>`;
  }).join('')}</div>`;
  const extras = tier === 'unlimited'
    ? `<div class="pet-choices" style="margin-top:8px">${PET_EXTRAS.map((e) => {
        const active = state.pet.extras.includes(e.key);
        return `<button type="button" class="pet-choice pet-extra ${active ? 'is-active' : ''}" data-action="toggle-pet-extra" data-extra="${e.key}" aria-pressed="${active}"><span aria-hidden="true">${e.emoji}</span>${esc(e.label)}</button>`;
      }).join('')}</div>`
    : '';
  const naming = tier === 'unlimited'
    ? `<form class="pet-name-form" data-form="pet-name">
        <div class="field">
          <label for="pet-name-input">Pet name</label>
          <input id="pet-name-input" type="text" name="name" maxlength="24" autocomplete="off" placeholder="e.g. Mochi" value="${esc(state.pet.name)}" />
        </div>
        <div class="field-row"><button type="submit" class="btn btn-small btn-primary">Save name</button></div>
      </form>
      <p class="sheet-note" style="margin-top:10px">Small extras</p>${extras}`
    : '';
  const body = tier === 'free'
    ? `<p class="sheet-note">A mystery pet is revealed the first time it is shown. Picking a pet, naming it and extras come with Pro and Ultimate.</p>`
    : tier === 'pro'
      ? `<p class="sheet-note">Pick your pet. Naming and extras are on Ultimate.</p>${choices}`
      : `<p class="sheet-note">Pick your pet, give it a name and add small extras.</p>${choices}${naming}`;
  return `<section class="sheet-section" data-sheet-section="pet">
    <h3>Pet <span class="tag">${tag}</span></h3>
    <p class="sheet-note">Your pet grows when you check off tasks. Growth is kept across weekly resets.</p>
    <div class="toggle-list"><div class="toggle-row">
      <span class="tr-name"><span aria-hidden="true">🐾</span><span>Show my pet</span></span>
      <button type="button" class="switch" role="switch" aria-checked="${state.pet.on}" aria-label="Show my pet" data-action="toggle-pet"></button>
    </div></div>
    <div class="pet-settings-body">${body}</div>
  </section>`;
}

/* =====================================================================
   5c. Diary (Pro one line a day; Ultimate adds moods and all past days)
   ===================================================================== */
const DIARY_MOODS = [
  { key: 'great', label: 'Great', emoji: '😊' },
  { key: 'okay', label: 'Okay', emoji: '🙂' },
  { key: 'tired', label: 'Tired', emoji: '😴' },
  { key: 'hard', label: 'Hard', emoji: '🌧️' }
];

function normalizeDiary(saved) {
  const base = { on: true, entries: {} };
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const entries = {};
  const src = saved.entries && typeof saved.entries === 'object' && !Array.isArray(saved.entries) ? saved.entries : {};
  Object.keys(src).forEach((key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    const e = src[key];
    if (!e || typeof e !== 'object') return;
    const line = typeof e.line === 'string' ? e.line.trim().slice(0, 400) : '';
    const mood = DIARY_MOODS.some((m) => m.key === e.mood) ? e.mood : '';
    if (!line && !mood) return;
    entries[key] = { line, mood, at: Number(e.at) || 0 };
  });
  return { on: saved.on !== false, entries };
}

/* Owner gets everything, like Ultimate. Free has no diary. */
function diaryTier() {
  if (isUnlimited() || ownerOn()) return 'unlimited';
  if (isPro()) return 'pro';
  return 'free';
}
function diaryOn() {
  return diaryTier() !== 'free' && !!state.diary && state.diary.on !== false;
}
function diaryDateLabel(key) {
  const parts = String(key).split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(d.getTime())) return key;
  try {
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  } catch (e) { return key; }
}
function diaryDraftForToday() {
  const day = todayKey();
  if (!diaryDraft || diaryDraft.day !== day) return null;
  return diaryDraft;
}
function syncDiaryDraftFromDOM() {
  const ta = document.getElementById('diary-line');
  if (!ta) return;
  const day = todayKey();
  const entry = (state.diary.entries && state.diary.entries[day]) || { line: '', mood: '', at: 0 };
  if (!diaryDraft || diaryDraft.day !== day) diaryDraft = { day, line: entry.line, mood: entry.mood || '' };
  diaryDraft.line = ta.value;
}
function diarySavedState() {
  const day = todayKey();
  const entry = (state.diary.entries && state.diary.entries[day]) || { line: '', mood: '', at: 0 };
  const draft = diaryDraftForToday();
  const line = draft ? draft.line : entry.line;
  const mood = diaryTier() === 'unlimited' ? (draft ? draft.mood : (entry.mood || '')) : '';
  const dirty = draft ? (line !== entry.line || mood !== (entry.mood || '')) : false;
  const saved = !!entry.at && !dirty && (!!entry.line || !!entry.mood);
  return { entry, draft, line, mood, dirty, saved };
}
function refreshDiaryNote() {
  const noteEl = document.querySelector('.diary-note');
  if (!noteEl || !state.diary) return;
  const info = diarySavedState();
  noteEl.textContent = info.saved ? 'Saved' : (info.dirty ? 'Not saved yet' : '');
  noteEl.classList.toggle('is-saved', info.saved);
}
function autoGrowDiary(el) {
  if (!el) return;
  el.style.height = 'auto';
  if (el.scrollHeight) el.style.height = Math.min(160, Math.max(44, el.scrollHeight)) + 'px';
}
function pickDiaryMood(key) {
  if (diaryTier() !== 'unlimited') return;
  if (!DIARY_MOODS.some((m) => m.key === key)) return;
  syncDiaryDraftFromDOM();
  const day = todayKey();
  const entry = (state.diary.entries && state.diary.entries[day]) || { line: '', mood: '', at: 0 };
  if (!diaryDraft || diaryDraft.day !== day) diaryDraft = { day, line: entry.line, mood: entry.mood || '' };
  diaryDraft.mood = diaryDraft.mood === key ? '' : key;
  render();
}
function saveDiaryEntry(form) {
  const tier = diaryTier();
  if (tier === 'free') return;
  const day = todayKey();
  if (!state.diary || typeof state.diary !== 'object') state.diary = { on: true, entries: {} };
  if (!state.diary.entries || typeof state.diary.entries !== 'object') state.diary.entries = {};
  const entries = state.diary.entries;
  const prev = entries[day] || { line: '', mood: '', at: 0 };
  const data = new FormData(form);
  const rawLine = data.get('line');
  const line = String(rawLine == null ? '' : rawLine).replace(/\s+/g, ' ').trim().slice(0, 400);
  const draftMood = diaryDraft && diaryDraft.day === day ? diaryDraft.mood : (prev.mood || '');
  const mood = tier === 'unlimited' && DIARY_MOODS.some((m) => m.key === draftMood) ? draftMood : '';
  diaryDraft = null;
  if (!line && !mood) delete entries[day];
  else entries[day] = { line, mood, at: Date.now() };
  saveState();
  render();
  renderSheet();
}
function toggleDiary() {
  if (diaryTier() === 'free') return;
  state.diary.on = !state.diary.on;
  saveState();
  render();
  renderSheet();
  toast(state.diary.on ? 'Diary on.' : 'Diary hidden.', state.diary.on ? 'Your entries are back.' : 'Your entries are kept.');
}
function pastDiaryKeys(tier) {
  const today = todayKey();
  const entries = (state.diary && state.diary.entries) || {};
  const keys = Object.keys(entries)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k < today)
    .sort()
    .reverse();
  return tier === 'unlimited' ? keys : keys.slice(0, 3);
}
function diaryPastHTML(tier) {
  const keys = pastDiaryKeys(tier);
  if (!keys.length) {
    return `<p class="diary-empty">${tier === 'unlimited' ? 'Past days will show here.' : 'Your last few days will show here.'}</p>`;
  }
  const entries = state.diary.entries;
  return `<div class="diary-past" aria-label="Past diary days">${keys.map((key) => {
    const e = entries[key];
    const mood = tier === 'unlimited' ? DIARY_MOODS.find((m) => m.key === e.mood) : null;
    return `<div class="diary-past-item" data-diary-day="${esc(key)}">
      <span class="diary-past-date">${esc(diaryDateLabel(key))}</span>
      ${mood ? `<span class="diary-past-mood">${mood.emoji} ${esc(mood.label)}</span>` : ''}
      ${e.line ? `<span class="diary-past-line">${esc(e.line)}</span>` : ''}
    </div>`;
  }).join('')}</div>`;
}
function diaryCardHTML() {
  if (!diaryOn()) return '';
  const tier = diaryTier();
  const info = diarySavedState();
  const moods = tier === 'unlimited'
    ? `<div class="diary-moods" role="group" aria-label="Today's mood">${DIARY_MOODS.map((m) => `<button type="button" class="diary-mood ${info.mood === m.key ? 'is-active' : ''}" data-action="diary-mood" data-mood="${m.key}" aria-pressed="${info.mood === m.key}"><span aria-hidden="true">${m.emoji}</span>${esc(m.label)}</button>`).join('')}</div>`
    : '';
  const note = info.saved ? 'Saved' : (info.dirty ? 'Not saved yet' : '');
  return `<section class="diary-card" data-diary-card data-diary-tier="${tier}">
    <div class="diary-head"><h4>Diary</h4><span class="diary-sub">${tier === 'pro' ? 'One line a day' : 'Mood and notes'} · saved on this device</span></div>
    <form class="diary-form" data-form="diary">
      <textarea id="diary-line" name="line" rows="1" maxlength="400" placeholder="How did today feel?" aria-label="How did today feel?">${esc(info.line)}</textarea>
      ${moods}
      <div class="diary-actions">
        <button type="submit" class="btn btn-small btn-primary">Save</button>
        <span class="diary-note ${info.saved ? 'is-saved' : ''}" role="status">${note}</span>
      </div>
    </form>
    ${diaryPastHTML(tier)}
  </section>`;
}
function diarySettingsHTML() {
  const tier = diaryTier();
  return `<section class="sheet-section" data-sheet-section="diary">
    <h3>Diary <span class="tag">${tier === 'unlimited' ? 'Ultimate' : 'Pro'}</span></h3>
    <p class="sheet-note">A private note for each day, saved on this device only.</p>
    <div class="toggle-list"><div class="toggle-row">
      <span class="tr-name"><span aria-hidden="true">📔</span><span>Show my diary</span></span>
      <button type="button" class="switch" role="switch" aria-checked="${state.diary.on}" aria-label="Show my diary" data-action="toggle-diary"></button>
    </div></div>
  </section>`;
}

/* =====================================================================
   5d. Bonus game (Ultimate and owner only)
   ===================================================================== */
const GAME_PAIRS = [
  { key: 'sparkle', label: 'Sparkle', emoji: '✨' },
  { key: 'sponge', label: 'Sponge', emoji: '🧽' },
  { key: 'plant', label: 'Plant', emoji: '🪴' }
];

function normalizeGame(saved) {
  const base = { on: true, played: {} };
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const played = {};
  const src = saved.played && typeof saved.played === 'object' && !Array.isArray(saved.played) ? saved.played : {};
  Object.keys(src).forEach((key) => {
    if (/^\d{4}-\d{2}-\d{2}:.+/.test(key) && src[key]) played[key] = true;
  });
  return { on: saved.on !== false, played };
}

function gameFeatureOn() {
  return isUnlimited() || ownerOn();
}
function gameOn() {
  return gameFeatureOn() && !!state.game && state.game.on !== false;
}
function gamePlayedKey(spaceId) {
  return todayKey() + ':' + spaceId;
}
function gamePlayedToday(spaceId) {
  return !!(state.game && state.game.played && state.game.played[gamePlayedKey(spaceId)]);
}
function markGamePlayed(spaceId) {
  if (!spaceId) return;
  if (!state.game || typeof state.game !== 'object') state.game = normalizeGame(null);
  if (!state.game.played || typeof state.game.played !== 'object') state.game.played = {};
  state.game.played[gamePlayedKey(spaceId)] = true;
  saveState();
}
/* Tasks the room shows for today. Owner on Free preview uses the plain list tasks. */
function gameRoomEntries(space) {
  if (ownerOn() && !isPro()) return space.tasks.map((task, index) => ({ task, index }));
  return tasksForSpaceOnDay(space, todayDay());
}
function bonusGameAvailableFor(space) {
  if (!space || !gameOn()) return false;
  if (!isViewingToday()) return false;
  if (gamePlayedToday(space.id)) return false;
  const entries = gameRoomEntries(space);
  if (!entries.length) return false;
  return entries.every(({ task, index }) => !!state.checks[taskKey(space.id, index)]);
}
function bonusCardHTML(space) {
  if (!bonusGameAvailableFor(space)) return '';
  return `<div class="bonus-card" data-bonus-space="${esc(space.id)}">
    <span class="bonus-spark" aria-hidden="true">✨</span>
    <div class="bonus-copy"><strong>Room done. Play a quick one?</strong><small>Match 3 pairs. About 15 seconds.</small></div>
    <button type="button" class="btn btn-small btn-soft" data-action="open-game" data-space="${esc(space.id)}">Bonus game</button>
  </div>`;
}
function gameSettingsHTML() {
  return `<section class="sheet-section" data-sheet-section="game">
    <h3>Bonus game <span class="tag">Ultimate</span></h3>
    <p class="sheet-note">A small matching game can appear after you finish a room. One per room each day.</p>
    <div class="toggle-list"><div class="toggle-row">
      <span class="tr-name"><span aria-hidden="true">✨</span><span>Show bonus game</span></span>
      <button type="button" class="switch" role="switch" aria-checked="${state.game.on}" aria-label="Show bonus game" data-action="toggle-game"></button>
    </div></div>
  </section>`;
}
function toggleGame() {
  if (!gameFeatureOn()) return;
  state.game.on = !state.game.on;
  saveState();
  render();
  renderSheet();
  toast(state.game.on ? 'Bonus game on.' : 'Bonus game off.', state.game.on ? 'Finish a room to see it.' : 'Played rooms are kept.');
}

/* Game modal state. One puzzle per opening; no points, no streaks. */
let bonusGame = { open: false, spaceId: '', spaceName: '', cards: [], flipped: [], matched: [], won: false, locked: false, round: 0 };

function shuffleList(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function ensureGameRoot() {
  let root = document.getElementById('game-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'game-root';
    document.body.appendChild(root);
  }
  return root;
}
function bonusGameHTML() {
  if (!bonusGame.open) return '';
  const g = bonusGame;
  const cards = g.cards.map((card, idx) => {
    const isUp = g.flipped.includes(idx) || g.matched.includes(idx);
    const isMatched = g.matched.includes(idx);
    return `<button type="button" class="game-card ${isUp ? 'is-up' : ''} ${isMatched ? 'is-matched' : ''}" data-action="game-card" data-index="${idx}" aria-label="${isUp ? esc(card.label) : 'Hidden card'}" aria-pressed="${isUp}" ${isMatched ? 'disabled' : ''}>
      <span class="game-face">${isUp ? card.emoji : '✦'}</span>
    </button>`;
  }).join('');
  return `<div class="game-backdrop" data-action="close-game">
    <div class="game-modal" role="dialog" aria-modal="true" aria-labelledby="game-title">
      <div class="game-head">
        <h3 id="game-title">Bonus game <small>${esc(g.spaceName)}</small></h3>
        <button type="button" class="icon-btn" data-action="close-game" aria-label="Close game">${ICON.close}</button>
      </div>
      <p class="game-note">${g.won ? 'All pairs found. Nice eye!' : 'Find the 3 matching pairs.'}</p>
      <div class="game-grid">${cards}</div>
      ${g.won
        ? `<div class="game-win"><p class="game-cheer">You matched them all! ✨</p><button type="button" class="btn btn-small btn-primary" data-action="close-game" data-done="1">Done</button></div>`
        : `<div class="game-foot"><span class="game-progress">${g.matched.length / 2} of 3 pairs</span><button type="button" class="btn btn-small" data-action="close-game">Close</button></div>`}
    </div>
  </div>`;
}
function renderGame() {
  const root = ensureGameRoot();
  root.innerHTML = bonusGameHTML();
}
function openBonusGame(spaceId) {
  if (!gameOn()) return;
  const space = findSpace(spaceId);
  if (!space) return;
  if (!bonusGameAvailableFor(space)) return;
  markGamePlayed(space.id);
  const deck = shuffleList(GAME_PAIRS.flatMap((pair) => [{ ...pair }, { ...pair }]));
  bonusGame = {
    open: true, spaceId: space.id, spaceName: space.name,
    cards: deck, flipped: [], matched: [], won: false, locked: false,
    round: bonusGame.round + 1
  };
  renderGame();
  render();
}
function flipGameCard(index) {
  if (!bonusGame.open || bonusGame.locked || bonusGame.won) return;
  if (!Number.isInteger(index) || index < 0 || index >= bonusGame.cards.length) return;
  if (bonusGame.flipped.includes(index) || bonusGame.matched.includes(index)) return;
  bonusGame.flipped.push(index);
  if (bonusGame.flipped.length === 1) {
    renderGame();
    return;
  }
  const [a, b] = bonusGame.flipped;
  if (bonusGame.cards[a].key === bonusGame.cards[b].key) {
    bonusGame.matched.push(a, b);
    bonusGame.flipped = [];
    if (bonusGame.matched.length === bonusGame.cards.length) {
      bonusGame.won = true;
      renderGame();
      confetti(28);
    } else {
      renderGame();
    }
  } else {
    bonusGame.locked = true;
    const round = bonusGame.round;
    renderGame();
    setTimeout(() => {
      if (!bonusGame.open || bonusGame.round !== round) return;
      bonusGame.flipped = [];
      bonusGame.locked = false;
      renderGame();
    }, 700);
  }
}
function closeBonusGame() {
  if (!bonusGame.open) return;
  bonusGame = { open: false, spaceId: '', spaceName: '', cards: [], flipped: [], matched: [], won: false, locked: false, round: bonusGame.round + 1 };
  renderGame();
  render();
}

/* =====================================================================
   6. Rendering helpers
   ===================================================================== */
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const ICON = {
  gear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
  lock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/></svg>',
  note: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  timer: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4.2l2.6 1.6M9 2.8h6"/></svg>'
};

const upgradeBadgeHTML = (label) =>
  `<button type="button" class="upgrade-badge" data-action="upgrade"><span class="spark" aria-hidden="true">✦</span>${esc(label || 'Upgrade on Whop')}</button>`;

/* Small help links: a YouTube search for each task, a Google search for each room. */
function youtubeHelpUrl(roomName, taskName) {
  const words = ['how', 'to', 'clean'];
  if (roomName) words.push(...String(roomName).trim().split(/\s+/).filter(Boolean));
  if (taskName) words.push(...String(taskName).trim().split(/\s+/).filter(Boolean));
  return 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: words.join(' ') }).toString();
}
function googleRoomHelpUrl(roomName) {
  const q = (String(roomName || '').trim() + ' cleaning ideas').trim();
  return 'https://www.google.com/search?' + new URLSearchParams({ q }).toString();
}
function helpLinkHTML(href, label, ariaLabel) {
  return `<a class="help-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(ariaLabel)}" title="${esc(ariaLabel)}">${esc(label)}</a>`;
}
function taskHelpHTML(roomName, taskName) {
  return helpLinkHTML(youtubeHelpUrl(roomName, taskName), 'How to', 'How to: ' + taskName + ' (YouTube search)');
}
function roomHelpHTML(roomName) {
  return helpLinkHTML(googleRoomHelpUrl(roomName), 'Ideas', 'Cleaning and organizing ideas for ' + roomName + ' (Google search)');
}

function toast(title, detail) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  while (root.children.length >= 2) root.removeChild(root.firstElementChild);
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(title)}${detail ? ' <b>' + esc(detail) + '</b>' : ''}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 240);
  }, 3400);
}

function confetti(count = 34) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.getElementById('confetti-root');
  if (!root) return;
  const palette = ['#E9B949', '#4F86C6', '#5C9E6B', '#8C72B8', '#DD8A45', '#CF6B60', '#1C1915', '#DED7C9'];
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = palette[i % palette.length];
    piece.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    piece.style.animationDelay = (Math.random() * 0.25) + 's';
    piece.style.setProperty('--drift', (Math.random() * 160 - 80) + 'px');
    piece.style.setProperty('--spin', (360 + Math.random() * 720) + 'deg');
    piece.style.width = (5 + Math.random() * 6) + 'px';
    piece.style.height = (8 + Math.random() * 8) + 'px';
    root.appendChild(piece);
    setTimeout(() => piece.remove(), 3400);
  }
}

let audioCtx = null;
function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    [0, 0.22, 0.44].forEach((offset, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = [660, 880, 1046][i];
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, audioCtx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + offset + 0.5);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + offset);
      osc.stop(audioCtx.currentTime + offset + 0.55);
    });
  } catch (e) { /* audio is optional */ }
}

/* =====================================================================
   7. Timer
   ===================================================================== */
const timerState = { remaining: 900, running: false, timerId: null };

function timerText() {
  return pad2(Math.floor(timerState.remaining / 60)) + ':' + pad2(timerState.remaining % 60);
}

function paintTimer() {
  const display = document.getElementById('timer-time');
  if (display) display.textContent = timerText();
  const wrap = document.getElementById('timer');
  if (wrap) wrap.classList.toggle('is-running', timerState.running);
  const btn = document.getElementById('timer-toggle');
  if (btn) btn.textContent = timerState.running ? 'Pause' : (timerState.remaining < 900 && timerState.remaining > 0 ? 'Resume' : 'Start');
}

function tickTimer() {
  timerState.remaining -= 1;
  if (timerState.remaining <= 0) {
    timerState.remaining = 0;
    stopTimer();
    chime();
    confetti(26);
    toast('15 minutes done.', 'Put the cloth down. You did the thing.');
  }
  paintTimer();
}

function startTimer() {
  if (timerState.running) return;
  if (timerState.remaining <= 0) timerState.remaining = 900;
  timerState.running = true;
  timerState.timerId = setInterval(tickTimer, 1000);
  paintTimer();
}
function stopTimer() {
  timerState.running = false;
  if (timerState.timerId) clearInterval(timerState.timerId);
  timerState.timerId = null;
  paintTimer();
}
function toggleTimer() {
  if (!isPro()) { lockToast('The speed-clean timer'); return; }
  if (timerState.running) stopTimer(); else startTimer();
}
function resetTimer() {
  stopTimer();
  timerState.remaining = 900;
  paintTimer();
}

/* =====================================================================
   8. Actions
   ===================================================================== */
function lockToast(feature) {
  toast(feature + ' is locked.', 'Tap Upgrade on Whop, or preview a higher tier.');
}

function setPreviewTier(nextTier) {
  if (!PREVIEW_ENABLED && !ownerOn()) {
    toast('Preview is off.', 'Turn on PREVIEW_ENABLED in app.js to preview tiers.');
    return;
  }
  const safe = TIERS[nextTier] ? nextTier : 'free';
  state.previewTier = safe;
  ACCESS.tier = safe;
  viewDay = '';
  ACCESS.source = ownerOn() ? 'owner' : 'preview';
  if (!isPro()) {
    state.quickWin = false;
    stopTimer();
  }
  saveState();
  render();
  toast('Previewing Tier ' + (TIER_KEYS.indexOf(safe) + 1) + ' · ' + TIERS[safe].label + '.');
}

function turnOffOwner() {
  setOwnerFlag(false);
  viewDay = '';
  const params = new URLSearchParams(location.search);
  if (params.has('owner')) {
    params.delete('owner');
    const qs = params.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  const gift = giftTier();
  state.previewTier = gift;
  ACCESS.tier = gift;
  ACCESS.source = gift === 'free' ? 'fallback' : 'gift';
  ACCESS.membership = null;
  state.quickWin = false;
  stopTimer();
  saveState();
  render();
  toast('Owner mode off.', 'The app uses the normal tier rules again.');
  if (!PREVIEW_ENABLED) resolveWhopAccess();
}

function redeemGiftCode(raw) {
  const entry = giftEntry(raw);
  if (!entry) {
    toast('That gift code is not valid.', 'Check the code and try again.');
    return false;
  }
  state.gift = { code: entry.code, tier: entry.tier, at: Date.now() };
  state.previewTier = entry.tier;
  ACCESS.tier = entry.tier;
  ACCESS.source = 'gift';
  viewDay = '';
  if (!isPro()) { state.quickWin = false; stopTimer(); }
  saveState();
  render();
  renderSheet();
  toast('Gift code applied.', TIERS[entry.tier].label + ' is free on this device.');
  return true;
}

function clearGiftCode() {
  if (!state.gift) return;
  state.gift = null;
  const fallback = ownerOn() ? 'unlimited' : 'free';
  state.previewTier = fallback;
  ACCESS.tier = fallback;
  ACCESS.source = ownerOn() ? 'owner' : (PREVIEW_ENABLED ? 'preview' : 'fallback');
  if (!isPro()) { state.quickWin = false; stopTimer(); }
  saveState();
  render();
  renderSheet();
  toast('Gift code removed.');
  if (!PREVIEW_ENABLED && !ownerOn()) resolveWhopAccess();
}

function openSheet(scrollTo) {
  if (weekPlan.open) closeWeekPlan();
  sheet.open = true;
  sheet.scrollTarget = scrollTo || '';
  renderSheet();
  const panel = document.querySelector('.sheet');
  if (panel) {
    if (scrollTo) {
      const target = panel.querySelector('[data-sheet-section="' + scrollTo + '"]');
      if (target) target.scrollIntoView({ block: 'start' });
    } else {
      panel.scrollTop = 0;
    }
  }
  document.body.style.overflow = 'hidden';
}

function closeSheet() {
  sheet.open = false;
  sheet.scrollTarget = '';
  const rootEl = document.getElementById('sheet-root');
  if (rootEl && !weekPlan.open) rootEl.innerHTML = '';
  document.body.style.overflow = weekPlan.open ? 'hidden' : '';
}

/* Weekly planning screen (Ultimate). It reads and changes the same task days
   as Settings > Colors & schedule > Task days. */
const weekPlan = { open: false };

function openWeekPlan() {
  if (!taskDaysFeatureOn()) return;
  if (sheet.open) {
    sheet.open = false;
    sheet.scrollTarget = '';
  }
  weekPlan.open = true;
  renderWeekPlan();
  document.body.style.overflow = 'hidden';
}

function closeWeekPlan() {
  weekPlan.open = false;
  const rootEl = document.getElementById('sheet-root');
  if (rootEl) rootEl.innerHTML = '';
  document.body.style.overflow = sheet.open ? 'hidden' : '';
}

/* Show the plan screen on the first open of a new week for Ultimate and owner. */
function maybeAutoWeekPlan() {
  if (!taskDaysFeatureOn()) return;
  const week = isoWeekKey();
  if (state.meta.planWeek === week) return;
  state.meta.planWeek = week;
  saveState();
  openWeekPlan();
}

function toggleSpace(id) {
  if (!isPro()) { lockToast('My Home Spaces'); return; }
  const list = new Set(state.disabledSpaces);
  if (list.has(id)) list.delete(id); else list.add(id);
  state.disabledSpaces = [...list];
  saveState();
  render();
  renderSheet();
  const space = findSpace(id);
  const on = !state.disabledSpaces.includes(id);
  toast((space ? space.name : 'Space') + (on ? ' added to your home.' : ' hidden from your home.'));
}

function checkTask(spaceId, index, checked) {
  if (!isViewingToday()) return;
  const space = findSpace(spaceId);
  if (!space || !space.tasks[index]) return;
  const key = taskKey(spaceId, index);
  const wasChecked = !!state.checks[key];
  if (checked) state.checks[key] = true; else delete state.checks[key];
  if (checked && !wasChecked) addPetGrowth(1);
  saveState();

  if (checked && isPro()) {
    const remaining = space.tasks.filter((_t, i) => !state.checks[taskKey(spaceId, i)]).length;
    const dayStamp = todayKey();
    if (remaining === 0 && !memory.celebrated.has(dayStamp + ':' + spaceId)) {
      memory.celebrated.add(dayStamp + ':' + spaceId);
      confetti(30);
      toast(space.name + ' is 100% done.', pickOne(CELEBRATIONS));
    }
  }
  render();
}

function checkDeep(id, checked) {
  if (!isViewingToday()) return;
  const wasChecked = !!state.checks[deepKey(id)];
  if (checked) state.checks[deepKey(id)] = true; else delete state.checks[deepKey(id)];
  if (checked && !wasChecked) addPetGrowth(1);
  saveState();
  if (checked) toast('Deep clean task done.', 'That is the kind of clean that lasts.');
  render();
}

function checkProject(id, checked) {
  if (!isViewingToday()) return;
  const project = (state.projects || []).find((p) => p.id === id);
  if (!project) return;
  const wasDone = !!project.done;
  project.done = checked;
  if (checked && !wasDone) addPetGrowth(1);
  saveState();
  if (checked) {
    confetti(20);
    toast(project.name + ' finished.', 'It will move to your log on the next reset.');
  }
  render();
}

function skipToday() {
  if (!isPro()) { lockToast('Skip / Roll Forward'); return; }
  const model = todayModel();
  if (!model.length) { toast('Nothing scheduled today.', 'Rest is part of the plan.'); return; }

  const unfinished = model.filter((e) => !e.checked);
  if (!unfinished.length) {
    toast('Everything is already done.', 'Nothing to roll forward. Go rest.');
    return;
  }

  state.checks = Object.fromEntries(
    Object.entries(state.checks).filter(([key]) => !model.some((e) => e.key === key))
  );
  (state.projects || []).forEach((p) => {
    if (model.some((e) => e.type === 'project' && e.id === p.id)) p.done = false;
  });
  state.skips[todayKey()] = true;
  state.rollover = {
    from: todayKey(),
    to: tomorrowKey(),
    items: unfinished.map((e) => (
      e.type === 'task'
        ? { type: 'task', spaceId: e.spaceId, index: e.index }
        : { type: e.type, id: e.id }
    ))
  };
  state.quickWin = false;
  saveState();
  render();
  toast('No guilt, no red flags.', 'Unfinished tasks rolled to tomorrow.');
}

function toggleQuickWin() {
  if (!isPro()) { lockToast('The 15-Minute Quick Win'); return; }
  viewDay = '';
  state.quickWin = !state.quickWin;
  if (state.quickWin && !quickWinPicks().length) {
    state.quickWin = false;
    toast('Nothing left for a quick win today.', 'Open All Spaces if you want more to do.');
  }
  saveState();
  render();
}

function saveMusic(rawUrl) {
  if (!isUnlimited()) { lockToast('The personal playlist'); return; }
  const raw = String(rawUrl || '').trim();
  if (!raw) {
    state.music = { url: '', provider: '' };
    saveState(); render();
    toast('Music link cleared.');
    return;
  }
  const parsed = parseMusicUrl(raw);
  if (!parsed || !parsed.embed) {
    toast('That link cannot be embedded.', 'Use a public Spotify or YouTube Music playlist link.');
    return;
  }
      state.music = { url: raw, provider: parsed.provider };
  musicDraft = '';
  musicFormOpen = false;
  saveState();
  render();
  toast('Music bar updated.', parsed.provider === 'spotify' ? 'Spotify player ready.' : 'YouTube player ready.');
}

function parseMusicUrl(rawUrl) {
  if (!rawUrl) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : 'https://' + rawUrl);
  } catch (e) {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();

  if (host === 'open.spotify.com') {
    const match = url.pathname.match(/\/(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
    if (!match) return null;
    return {
      provider: 'spotify',
      embed: 'https://open.spotify.com/embed/' + match[1] + '/' + match[2] + '?utm_source=generator&theme=0',
      height: 152
    };
  }
  if (host === 'music.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const list = url.searchParams.get('list');
    const video = url.searchParams.get('v') || (host === 'youtu.be' ? url.pathname.slice(1).split('/')[0] : '');
    if (video) return { provider: 'youtube', embed: 'https://www.youtube.com/embed/' + video + '?rel=0', height: 200 };
    if (list) return { provider: 'youtube', embed: 'https://www.youtube.com/embed/videoseries?list=' + encodeURIComponent(list) + '&rel=0', height: 200 };
  }
  return null;
}

function addSpace(form) {
  if (!isUnlimited()) { lockToast('Adding extra spaces'); return; }
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const color = String(data.get('color') || 'teal');
  const days = String(data.get('days') || '').split(',').filter((d) => DAY_KEYS.includes(d));
  const rawTasks = String(data.get('tasks') || '').split('\n').map((t) => t.trim()).filter(Boolean);
  if (!name) { toast('Add a space name first.'); return; }

  const id = 'custom-' + Date.now().toString(36);
  const tasks = (rawTasks.length ? rawTasks : ['Tidy and reset this space', 'Put everything back in its home'])
    .map((label) => ({ label }));

  state.customSpaces.push({ id, name, color, tasks, days });
  state.schedule[id] = days;
  state.disabledSpaces = state.disabledSpaces.filter((x) => x !== id);
  form.reset();
  saveState();
  render();
  renderSheet();
  toast(name + ' added.', 'It sits in your Spaces list with its own tasks.');
}

function saveChoreFromForm(form) {
  if (!isUnlimited()) { lockToast('Adding your own chores'); return; }
  const data = new FormData(form);
  const spaceId = String(form.dataset.space || '');
  const choreId = String(data.get('chore') || '');
  const label = String(data.get('label') || '').trim();
  const space = findSpace(spaceId);
  if (!space) { choreEditor = null; render(); toast('That space is gone.'); return; }
  if (!label) { toast('Type the chore first.'); return; }
  if (!state.customChores || typeof state.customChores !== 'object' || Array.isArray(state.customChores)) state.customChores = {};
  if (!Array.isArray(state.customChores[spaceId])) state.customChores[spaceId] = [];
  const list = state.customChores[spaceId];
  if (choreId) {
    const item = list.find((c) => c && c.id === choreId);
    if (!item) { choreEditor = null; render(); toast('That chore is gone.'); return; }
    item.label = label;
    delete item.cadence;
    toast('Chore updated.', label);
  } else {
    list.push({ id: 'chore-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label });
    toast('Chore added to ' + space.name + '.', label);
  }
  choreEditor = null;
  saveState();
  render();
}

function deleteChore(spaceId, choreId) {
  if (!isUnlimited()) { lockToast('Adding your own chores'); return; }
  if (!state.customChores || typeof state.customChores !== 'object' || Array.isArray(state.customChores)) return;
  const space = findSpace(spaceId);
  const tasks = space ? space.tasks : [];
  const idx = tasks.findIndex((t) => t.choreId === choreId);
  const list = Array.isArray(state.customChores[spaceId]) ? state.customChores[spaceId] : [];
  const kept = list.filter((c) => !(c && c.id === choreId));
  if (kept.length) state.customChores[spaceId] = kept; else delete state.customChores[spaceId];
  if (idx >= 0) {
    delete state.checks[taskKey(spaceId, idx)];
    for (let i = idx + 1; i < tasks.length; i += 1) {
      const from = taskKey(spaceId, i);
      const to = taskKey(spaceId, i - 1);
      if (state.checks[from]) state.checks[to] = state.checks[from]; else delete state.checks[to];
      delete state.checks[from];
    }
    if (state.rollover && Array.isArray(state.rollover.items)) {
      state.rollover.items = state.rollover.items
        .filter((it) => !(it && it.type === 'task' && it.spaceId === spaceId && it.index === idx))
        .map((it) => (it && it.type === 'task' && it.spaceId === spaceId && it.index > idx ? { ...it, index: it.index - 1 } : it));
    }
  }
  if (state.taskDays && typeof state.taskDays === 'object') delete state.taskDays[spaceId + ':c:' + choreId];
  if (choreEditor && choreEditor.spaceId === spaceId && choreEditor.choreId === choreId) choreEditor = null;
  saveState();
  render();
  toast('Chore removed.');
}

function addDeepClean(form) {
  if (!isUnlimited()) { lockToast('Deep cleaning tasks'); return; }
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const color = String(data.get('color') || 'slate');
  const days = String(data.get('days') || '').split(',').filter((d) => DAY_KEYS.includes(d));
  if (!name) { toast('Name the deep clean task first.'); return; }
  if (!days.length) { toast('Pick at least one day.', 'Deep clean tasks need a day.'); return; }
  state.deepClean.push({ id: 'deep-' + Date.now().toString(36), name, color, days });
  form.reset();
  saveState();
  render();
  renderSheet();
  toast('Deep clean task added.', 'It shows on the days you picked.');
}

function addProject(form) {
  if (!isUnlimited()) { lockToast('Special projects'); return; }
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const color = String(data.get('color') || 'pink');
  const days = String(data.get('days') || '').split(',').filter((d) => DAY_KEYS.includes(d));
  if (!name) { toast('Name the project first.'); return; }
  if (!days.length) { toast('Pick at least one day.', 'Projects need a day to show up.'); return; }
  state.projects.push({ id: 'proj-' + Date.now().toString(36), name, color, days, done: false });
  form.reset();
  saveState();
  render();
  renderSheet();
  toast('Special project added.', 'One-off job. It lands in your log when you reset.');
}

function setItemColor(type, id, colorKey) {
  if (!isUnlimited()) { lockToast('Custom colors'); return; }
  if (!COLORS[colorKey]) return;
  if (type === 'space') state.spaceColors[id] = colorKey;
  if (type === 'deep') {
    const item = state.deepClean.find((d) => d.id === id);
    if (item) item.color = colorKey;
  }
  if (type === 'project') {
    const item = state.projects.find((p) => p.id === id);
    if (item) item.color = colorKey;
    const logged = state.completedProjects.find((p) => p.id === id);
    if (logged) logged.color = colorKey;
  }
  saveState();
  render();
  renderSheet();
}

function setDayColor(dayKey, colorKey) {
  if (!isUnlimited()) { lockToast('Custom day colors'); return; }
  if (!DAYS.some((d) => d.key === dayKey) || !COLORS[colorKey]) return;
  state.dayColors[dayKey] = colorKey;
  saveState();
  render();
  renderSheet();
}

function toggleItemDay(type, id, dayKey) {
  if (!DAY_KEYS.includes(dayKey)) return;
  const toggle = (list) => (list.includes(dayKey) ? list.filter((d) => d !== dayKey) : [...list, dayKey]);

  if (type === 'space') {
    /* Room days are a Pro feature only. Ultimate uses task days. */
    if (ownerOn() || !isPro() || isUnlimited()) { lockToast('Room days'); return; }
    if (!STANDARD_SPACES.some((s) => s.id === id)) {
      lockToast('Custom spaces');
      return;
    }
    const current = Array.isArray(state.schedule[id]) ? state.schedule[id] : [];
    state.schedule[id] = DAY_KEYS.filter((d) => toggle(current).includes(d));
  } else if (type === 'deep') {
    if (!isUnlimited() && !ownerOn()) { lockToast('Flexible scheduling'); return; }
    const item = state.deepClean.find((d) => d.id === id);
    if (item) item.days = toggle(Array.isArray(item.days) ? item.days : []);
  } else if (type === 'project') {
    if (!isUnlimited() && !ownerOn()) { lockToast('Flexible scheduling'); return; }
    const item = state.projects.find((p) => p.id === id);
    if (item) item.days = toggle(Array.isArray(item.days) ? item.days : []);
  } else {
    return;
  }
  saveState();
  render();
  renderSheet();
}

function toggleTaskDay(spaceId, key, dayKey) {
  if (!taskDaysFeatureOn()) { lockToast('Per-task day scheduling'); return; }
  if (!DAY_KEYS.includes(dayKey)) return;
  const space = findSpace(spaceId);
  if (!space) return;
  const valid = space.tasks.some((task, index) => taskScheduleKey(spaceId, index, task) === key);
  if (!valid) return;
  const current = rawTaskDays(key);
  const next = current.includes(dayKey) ? current.filter((d) => d !== dayKey) : [...current, dayKey];
  if (!state.taskDays || typeof state.taskDays !== 'object' || Array.isArray(state.taskDays)) state.taskDays = {};
  if (next.length) state.taskDays[key] = DAY_KEYS.filter((d) => next.includes(d));
  else delete state.taskDays[key];
  saveState();
  render();
}

function deleteItem(type, id) {
  if (!isUnlimited()) { lockToast('Editing your spaces'); return; }
  if (type === 'space') {
    state.customSpaces = state.customSpaces.filter((s) => s.id !== id);
    if (state.customChores && typeof state.customChores === 'object') delete state.customChores[id];
    delete state.schedule[id];
    if (state.taskDays && typeof state.taskDays === 'object') {
      Object.keys(state.taskDays).forEach((k) => { if (k.startsWith(id + ':')) delete state.taskDays[k]; });
    }
    Object.keys(state.checks).forEach((k) => { if (k.startsWith('s:' + id + ':')) delete state.checks[k]; });
    toast('Space removed.');
  }
  if (type === 'deep') {
    state.deepClean = state.deepClean.filter((d) => d.id !== id);
    delete state.checks[deepKey(id)];
    toast('Deep clean task removed.');
  }
  if (type === 'project') {
    state.projects = state.projects.filter((p) => p.id !== id);
    toast('Special project removed.');
  }
  saveState();
  render();
  renderSheet();
}

function resetRecurring() {
  if (!isUnlimited()) { lockToast('Smart reset'); return; }
  Object.keys(state.checks).forEach((key) => {
    if (key.startsWith('s:') || key.startsWith('d:')) delete state.checks[key];
  });
  const finished = state.projects.filter((p) => p.done);
  finished.forEach((p) => {
    state.completedProjects.unshift({
      id: p.id, name: p.name, color: p.color,
      completedAt: new Date().toISOString()
    });
  });
  state.projects = state.projects.filter((p) => !p.done);
  state.rollover = null;
  state.meta.lastWeekly = isoWeekKey();
  state.meta.lastDaily = todayKey();
  saveState();
  render();
  renderSheet();
  toast('Recurring tasks reset.', finished.length
    ? finished.length + ' completed project' + (finished.length > 1 ? 's' : '') + ' moved to your log.'
    : 'Fresh cycle, same calm start.');
}

function clearProjectLog() {
  if (!isUnlimited()) { lockToast('The projects log'); return; }
  state.completedProjects = [];
  saveState();
  render();
  renderSheet();
  toast('Completed projects log cleared.');
}

function resetAllData() {
  if (!window.confirm('Clear every saved space, task, color and check-off on this device?')) return;
  state = defaultState();
  viewDay = '';
  const fallback = ownerOn() ? 'unlimited' : 'free';
  state.previewTier = fallback;
  ACCESS.tier = fallback;
  ACCESS.source = ownerOn() ? 'owner' : (PREVIEW_ENABLED ? 'preview' : 'fallback');
  saveState();
  render();
  renderSheet();
  toast('All local data cleared.');
}

function pickOne(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/* =====================================================================
   9. Markup builders
   ===================================================================== */
function headerHTML() {
  const current = tier();
  return `<header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="#main" aria-label="Clear Space home">
        <span class="brand-mark" aria-hidden="true">✓</span>
        <span class="brand-text"><strong>Clear Space</strong><small>Cleaning &amp; organization</small></span>
      </a>
      <div class="tier-switch" role="group" aria-label="Preview membership tier">
        <span class="tier-switch-label">Preview</span>
        ${TIER_KEYS.map((key) => `<button type="button" class="tier-btn ${current === key ? 'is-active' : ''}" data-action="set-tier" data-tier="${key}" aria-pressed="${current === key}">${TIERS[key].label}<span class="tier-price">${key === 'free' ? '' : TIERS[key].monthly.replace('/mo', '')}</span></button>`).join('')}
      </div>
      <button type="button" class="icon-btn" data-action="open-settings" aria-label="Open settings">${ICON.gear}</button>
    </div>
  </header>`;
}

function dayHeadHTML() {
  const now = new Date();
  const dayKey = activeDay();
  const day = dayInfo(dayKey);
  const viewingToday = isViewingToday();
  const dateText = formatDate(dateForDay(dayKey));

  if (!isPro()) {
    return `<section class="day-head">
      <p class="eyebrow">Free plan · plain list</p>
      <h2>Your cleaning list</h2>
      <p class="day-sub">All 18 standard spaces with their tasks, ready to read. Everyday Core Spaces come first, Extra Spaces sit below.</p>
    </section>`;
  }

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const spaces = state.view === 'all' ? visibleSpaces() : spacesForDay(dayKey);
  const sub = state.view === 'all'
    ? `Everything in your home right now: ${spaces.length} space${spaces.length === 1 ? '' : 's'}.`
    : !viewingToday
      ? `Viewing ${day.label}'s list. Check-offs stay with today, and today is back on next open.`
      : (spaces.length
        ? `${spaces.length} space${spaces.length === 1 ? '' : 's'} in today's focus. Do a little, not everything.`
        : 'No spaces scheduled today. Light reset and rest.');

  return `<section class="day-head">
    <p class="eyebrow"><span class="day-dot" style="background:${dayColorHex(dayKey)}"></span>${esc(day.label)} · ${esc(dateText)}${viewingToday ? '' : ' · Viewing'}</p>
    <h2>${greeting}</h2>
    <p class="day-sub">${esc(sub)}</p>
  </section>`;
}

function musicBarHTML() {
  if (!isPro()) {
    return `<div class="music-bar music-locked">
      <div class="locked-body">
        <h4>Cleaning Music Bar</h4>
        <p>The music bar, quick launches and the 15-minute timer are on Pro. Your own playlist is on Ultimate.</p>
      </div>
      ${upgradeBadgeHTML()}
    </div>`;
  }

  /* The personal playlist is Ultimate only. Pro ignores any saved playlist. */
  const canPlaylist = isUnlimited();
  const embed = canPlaylist && state.music.url ? parseMusicUrl(state.music.url) : null;
  const providerNote = canPlaylist
    ? (state.music.provider === 'spotify' ? '· Spotify' : state.music.provider === 'youtube' ? '· YouTube' : '')
    : '';
  const playlistButtons = canPlaylist
    ? `${embed && embed.embed ? `<button type="button" class="music-link-toggle" data-action="toggle-player" aria-pressed="${playerOpen}" aria-label="${playerOpen ? 'Hide the mini player' : 'Show the mini player'}">Player ${playerOpen ? '▾' : '▸'}</button>` : ''}
      <button type="button" class="music-link-toggle" data-action="toggle-music-form" aria-expanded="${musicFormOpen}" aria-label="Playlist link">${state.music.url ? 'Playlist' : '+ Playlist'}</button>`
    : '';
  const playlistPanel = canPlaylist
    ? `${musicFormOpen ? `<form class="music-form" data-form="music">
      <input type="text" name="url" id="music-url" inputmode="url" autocomplete="off" spellcheck="false"
        placeholder="Paste a public Spotify or YouTube Music playlist link" aria-label="Playlist link" value="${esc(musicDraft || state.music.url)}" />
      <button type="submit" class="btn btn-small btn-soft">Embed</button>
      ${state.music.url ? '<button type="button" class="btn btn-small" data-action="clear-music" aria-label="Remove music player">✕</button>' : ''}
    </form>` : ''}
    ${embed && embed.embed && playerOpen ? `<div class="music-frame"><iframe src="${esc(embed.embed)}" width="100%" height="${embed.height || 152}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Cleaning playlist player" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
    ${!embed && state.music.url ? '<p class="music-hint">That saved link cannot be embedded. Paste a playlist URL from open.spotify.com or music.youtube.com.</p>' : ''}`
    : `<p class="music-upsell"><span>Your own playlist is on Ultimate.</span>${upgradeBadgeHTML()}</p>`;
  return `<div class="music-bar music-bar--active">
    <div class="music-row">
      <div class="music-title">${ICON.note} Cleaning music ${providerNote ? `<small>${providerNote}</small>` : ''}</div>
      ${playlistButtons}
      <div class="launch-chips">
        <a class="launch-chip" href="https://open.spotify.com/" target="_blank" rel="noopener">Spotify</a>
        <a class="launch-chip" href="https://music.apple.com/" target="_blank" rel="noopener">Apple Music</a>
        <a class="launch-chip" href="https://music.youtube.com/" target="_blank" rel="noopener">YT Music</a>
        <a class="launch-chip" href="https://music.amazon.com/" target="_blank" rel="noopener">Amazon</a>
      </div>
    </div>
    ${playlistPanel}
    <div class="music-actions">
      <button type="button" class="btn btn-primary btn-small" data-action="quickwin" aria-pressed="${state.quickWin}">15-Minute Quick Win</button>
      <span class="spacer"></span>
      <div class="timer" id="timer">
        <span class="timer-time" id="timer-time">${timerText()}</span>
        <button type="button" class="btn btn-small" id="timer-toggle" data-action="timer-toggle">${timerState.running ? 'Pause' : 'Start'}</button>
        <button type="button" class="icon-tiny" data-action="timer-reset" aria-label="Reset timer">↺</button>
      </div>
    </div>
  </div>`;
}

function progressCardHTML() {
  const model = activeModel();
  const progress = progressOf(model);
  const viewingToday = isViewingToday();
  const viewedDay = dayInfo().label;
  const line = progress.total === 0
    ? 'Nothing on the list. Rest is allowed.'
    : progress.pct === 100
      ? pickOne(ALL_DONE_LINES)
      : progress.done === 0
        ? 'Start with one small task. The rest can wait.'
        : pickOne(['Good rhythm. Keep it small.', 'Halfway thoughts are just thoughts. Keep going.', 'Look at that bar move. Nice.']);

  return `<section class="progress-card" aria-label="${viewingToday ? "Today's" : esc(viewedDay) + "'s"} progress">
    <div class="progress-top">
      <div>
        <p class="eyebrow">${viewingToday ? "Today's progress" : esc(viewedDay) + "'s progress"}</p>
        <div class="progress-number">${progress.pct}<span>%</span></div>
      </div>
      <div class="progress-copy">
        <strong>${progress.done} of ${progress.total} done</strong>
        <small>${progress.left === 0 ? (viewingToday ? 'All clear for today' : 'All clear for ' + esc(viewedDay)) : progress.left + ' small step' + (progress.left === 1 ? '' : 's') + ' left'}</small>
      </div>
    </div>
    <div class="bar" role="progressbar" aria-valuenow="${progress.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Task completion"><i style="width:${progress.pct}%"></i></div>
    <p class="bar-note">${esc(line)}</p>
    <div class="action-row">
      ${viewingToday
        ? '<button type="button" class="btn btn-small btn-soft" data-action="skip">Skip / Roll Forward</button>'
        : '<span class="day-note">View only. Check-offs stay with today.</span>'}
      <span class="bar-note" style="margin-left:auto">No red warnings. Ever.</span>
    </div>
  </section>`;
}

function viewSwitchHTML() {
  return `<div class="view-switch" role="group" aria-label="Choose a view">
    <button type="button" data-action="set-view" data-view="today" aria-pressed="${state.view === 'today'}">Today<small>${todaySpaces().length} space${todaySpaces().length === 1 ? '' : 's'}</small></button>
    <button type="button" data-action="set-view" data-view="all" aria-pressed="${state.view === 'all'}">All Spaces<small>${visibleSpaces().length} space${visibleSpaces().length === 1 ? '' : 's'}</small></button>
  </div>`;
}

function dayBarHTML() {
  const current = activeDay();
  const today = todayDay();
  const unlocked = canSwitchDays();
  return `<div class="day-bar-wrap">
    <div class="day-bar ${unlocked ? '' : 'is-locked'}" role="group" aria-label="Choose a day">
      ${DAYS.map((d) => `<button type="button" class="day-btn ${d.key === current ? 'is-active' : ''} ${d.key === today ? 'is-today' : ''}" data-action="set-day" data-day="${d.key}" aria-pressed="${d.key === current}" aria-label="${esc(d.label)}${d.key === today ? ' (today)' : ''}">${esc(d.short)}${d.key === today ? '<span class="day-now" aria-hidden="true"></span>' : ''}${!unlocked && d.key !== today ? `<span class="day-lock" aria-hidden="true">${ICON.lock}</span>` : ''}</button>`).join('')}
      <button type="button" class="day-btn day-today-btn" data-action="set-today" ${current === today ? 'disabled' : ''} aria-label="Back to today">Today</button>
    </div>
    ${unlocked
      ? (isViewingToday() ? '' : `<p class="day-note">Viewing ${esc(dayInfo().label)}. Check-offs are off on other days. Tap Today to go back.</p>`)
      : `<p class="upsell-line day-upsell"><span>See any day's list on Ultimate.</span>${upgradeBadgeHTML()}</p>`}
  </div>`;
}

function taskRowHTML(entry) {
  const id = 'task-' + entry.key.replace(/[^a-zA-Z0-9]/g, '-');
  const toggle = entry.type === 'task'
    ? `data-toggle="task" data-space="${esc(entry.spaceId)}" data-index="${entry.index}"`
    : entry.type === 'deep'
      ? `data-toggle="deep" data-id="${esc(entry.id)}"`
      : `data-toggle="project" data-id="${esc(entry.id)}"`;
  const labelHTML = `<label class="task ${entry.checked ? 'done' : ''}" style="--space-color:${entry.color}">
    <input class="task-input" type="checkbox" ${entry.checked ? 'checked' : ''} ${entry.readOnly ? 'disabled' : ''} ${toggle} aria-labelledby="${id}" />
    <span class="task-check" aria-hidden="true"></span>
    <span class="task-body">
      <span class="task-label" id="${id}">${esc(entry.label)}</span>
      ${entry.own ? '<span class="task-own-tag">Yours</span>' : ''}
      ${entry.tag ? `<span class="task-cadence">${esc(entry.tag)}</span>` : ''}
    </span>
  </label>`;
  const helpHTML = taskHelpHTML(entry.helpRoom || '', entry.label);
  if (!entry.own || !entry.choreId) return `<div class="task-row">${labelHTML}${helpHTML}</div>`;
  return `<div class="task-own-row">
    ${labelHTML}
    ${helpHTML}
    <span class="chore-tools">
      <button type="button" class="icon-tiny" data-action="edit-chore" data-space="${esc(entry.spaceId)}" data-id="${esc(entry.choreId)}" aria-label="Edit ${esc(entry.label)}">✎</button>
      <button type="button" class="icon-tiny" data-action="delete-chore" data-space="${esc(entry.spaceId)}" data-id="${esc(entry.choreId)}" aria-label="Delete ${esc(entry.label)}">✕</button>
    </span>
  </div>`;
}

function choreFootHTML(space) {
  const count = choresFor(space.id).length;
  return `<div class="chore-foot">
    <button type="button" class="chore-add" data-action="open-chore-form" data-space="${esc(space.id)}">${ICON.plus} Add a chore</button>
    ${count ? '' : '<span class="chore-empty">No chores of your own yet.</span>'}
  </div>`;
}

function choreFormHTML(space) {
  if (!isUnlimited() || !choreEditor || choreEditor.spaceId !== space.id) return '';
  const chore = choreEditor.choreId
    ? (choresFor(space.id).find((c) => c.id === choreEditor.choreId) || null)
    : null;
  const label = chore ? chore.label : '';
  const inputId = 'chore-input-' + String(space.id).replace(/[^a-zA-Z0-9-]/g, '-');
  return `<form class="chore-form" data-form="chore" data-space="${esc(space.id)}">
    <input type="hidden" name="chore" value="${esc(chore ? chore.id : '')}" />
    <input type="text" id="${esc(inputId)}" name="label" maxlength="80" required autocomplete="off"
      placeholder="${chore ? 'Edit this chore' : 'Chore name, e.g. Water the plants'}" aria-label="Chore name" value="${esc(label)}" />
    <button type="submit" class="btn btn-small btn-primary">${chore ? 'Save' : 'Add'}</button>
    <button type="button" class="btn btn-small" data-action="close-chore-form">Cancel</button>
  </form>`;
}

function spaceCardHTML(space, options = {}) {
  const readOnly = !isViewingToday();
  const taskEntries = options.showDays
    ? (taskDaysFeatureOn()
        ? space.tasks.map((task, index) => ({ task, index })).filter(({ task, index }) => taskDaysFor(space.id, index, task).length > 0)
        : space.tasks.map((task, index) => ({ task, index })))
    : tasksForSpaceOnDay(space, activeDay());
  const tasks = taskEntries.map(({ task, index }) => {
    const key = taskKey(space.id, index);
    return {
      type: 'task', key, spaceId: space.id, index,
      label: task.label,
      checked: isPro() && !!state.checks[key],
      readOnly,
      color: spaceColorHex(space),
      helpRoom: space.name,
      own: isUnlimited() && !!task.custom,
      choreId: task.custom ? task.choreId : ''
    };
  });
  const done = isPro() ? tasks.filter((t) => t.checked).length : 0;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const days = options.showDays ? scheduleFor(space.id) : [];
  return `<article class="space-card ${pct === 100 && tasks.length ? 'is-complete' : ''}" style="--space-color:${spaceColorHex(space)}">
    <div class="space-head">
      <span class="space-dot" aria-hidden="true"></span>
      <h4 class="space-name">${esc(space.name)}</h4>
      ${days.length ? `<span class="space-day-chips">${days.map((d) => `<span class="mini-day">${esc((DAYS.find((x) => x.key === d) || {}).short || d)}</span>`).join('')}</span>` : ''}
      <span class="space-meta">${isPro() ? done + '/' + tasks.length : tasks.length + ' tasks'}</span>
      ${roomHelpHTML(space.name)}
    </div>
    ${isPro() ? `<div class="mini-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ''}
    <div class="tasks">${tasks.map(taskRowHTML).join('')}</div>
    ${isUnlimited() ? choreFootHTML(space) + choreFormHTML(space) : ''}
    ${gameFeatureOn() ? bonusCardHTML(space) : ''}
  </article>`;
}

function plainSpaceHTML(space, number) {
  return `<section class="plain-space">
    <h4><span class="num">${pad2(number)}</span>${esc(space.name)}${roomHelpHTML(space.name)}</h4>
    <ul class="plain-tasks">${space.tasks.map((task, index) => {
      const key = taskKey(space.id, index);
      const id = 'task-' + key.replace(/[^a-zA-Z0-9]/g, '-');
      const checked = !!state.checks[key];
      return `<li><div class="task-row"><label class="task plain-task ${checked ? 'done' : ''}" style="--space-color:#C9C1B3">
        <input class="task-input" type="checkbox" ${checked ? 'checked' : ''} data-toggle="task" data-space="${esc(space.id)}" data-index="${index}" aria-labelledby="${id}" />
        <span class="task-check" aria-hidden="true"></span>
        <span class="task-body"><span class="task-label" id="${id}">${esc(task.label)}</span></span>
      </label>${taskHelpHTML(space.name, task.label)}</div></li>`;
    }).join('')}</ul>
    ${gameFeatureOn() ? bonusCardHTML(space) : ''}
  </section>`;
}

function freeListHTML() {
  const core = standardSpaces().filter((s) => s.group === 'core');
  const extra = standardSpaces().filter((s) => s.group === 'extra');
  let n = 0;
  return `<div class="group-head"><h3>Everyday Core Spaces</h3><span class="rule"></span></div>
  <div class="plain-group">
    ${core.map((space) => { n += 1; return plainSpaceHTML(space, n); }).join('')}
  </div>
  <div class="group-head"><h3>Extra Spaces</h3><span class="rule"></span></div>
  <div class="plain-group">
    ${extra.map((space) => { n += 1; return plainSpaceHTML(space, n); }).join('')}
  </div>`;
}

function freeIntroHTML() {
  return `<div class="locked-panel" style="align-items:flex-start">
    <span class="lock-ico" aria-hidden="true">${ICON.lock}</span>
    <div class="locked-body">
      <h4>Free plan: plain list, no pressure</h4>
      <ul class="locked-list">
        <li>All 18 spaces with their tasks. Check tasks off as you go</li>
        <li>Progress, room days and My Home Spaces need Pro</li>
        <li>Music Bar, Quick Win and the timer need Pro. Your own playlist, your own chores, custom colors and extra spaces need Ultimate</li>
      </ul>
    </div>
    ${upgradeBadgeHTML()}
  </div>`;
}

function restCardHTML(dayKey = todayDay()) {
  const day = dayInfo(dayKey);
  const isToday = dayKey === todayDay();
  return `<div class="rest-card">
    <p class="eyebrow" style="justify-content:center"><span class="day-dot" style="background:${dayColorHex(day.key)}"></span>${esc(day.label)}</p>
    <h3>Light reset &amp; rest</h3>
    <p>${dayKey === 'sun' ? 'Sunday is for a slow reset. Fluff a cushion, water a plant, then stop.' : (isToday ? 'Nothing is scheduled today. That is a valid plan.' : `Nothing is scheduled on ${esc(day.label)}. That is a valid plan.`)}</p>
    <div class="action-row">
      ${taskDaysFeatureOn() ? '<button type="button" class="btn btn-small btn-primary" data-action="open-week-plan">Plan your week</button>' : ''}
      <button type="button" class="btn btn-small" data-action="set-view" data-view="all">Open all spaces</button>
    </div>
  </div>`;
}

function quickWinHTML() {
  const picks = quickWinPicks();
  const progress = progressOf(picks);
  return `<section class="progress-card">
    <div class="progress-top">
      <div>
        <p class="eyebrow">15-minute quick win</p>
        <h3 style="font-family:var(--font-display);font-size:24px;letter-spacing:-.5px">3 tiny tasks</h3>
      </div>
      <div class="progress-copy">
        <strong>${progress.done} of ${progress.total}</strong>
        <small>low-energy win</small>
      </div>
    </div>
    <div class="bar" role="progressbar" aria-valuenow="${progress.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Quick win progress"><i style="width:${progress.pct}%"></i></div>
    <p class="bar-note">${progress.pct === 100 ? 'Quick win complete. You still won today.' : 'Set the timer, do three small things, stop.'}</p>
    <div class="tasks" style="margin-top:10px">${picks.map((pick) => taskRowHTML({ ...pick, tag: pick.spaceName, helpRoom: pick.type === 'task' ? pick.spaceName : '' })).join('')}</div>
    <div class="action-row">
      <button type="button" class="btn btn-small btn-primary" data-action="quickwin">Back to today's list</button>
    </div>
  </section>`;
}

function rolloverListHTML() {
  if (!isViewingToday()) return '';
  if (!state.rollover || state.rollover.to !== todayKey()) return '';
  const items = state.rollover.items || [];
  if (!items.length) return '';

  const scheduled = new Set(todaySpaces().map((s) => s.id));
  const rows = [];

  items.forEach((item) => {
    if (item.type === 'task') {
      if (scheduled.has(item.spaceId)) return; // already shown in its space card
      const space = findSpace(item.spaceId);
      const task = space && space.tasks[item.index];
      if (!space || !task) return;
      const key = taskKey(space.id, item.index);
      rows.push(taskRowHTML({
        type: 'task', key, spaceId: space.id, index: item.index,
        label: task.label, tag: 'rolled forward · ' + space.name, helpRoom: space.name,
        checked: !!state.checks[key], color: spaceColorHex(space)
      }));
    } else if (item.type === 'deep') {
      const deep = (state.deepClean || []).find((d) => d.id === item.id);
      if (!deep || deep.days.includes(todayDay())) return;
      rows.push(taskRowHTML({
        type: 'deep', key: deepKey(deep.id), id: deep.id,
        label: deep.name, tag: 'rolled forward · deep clean', helpRoom: '',
        checked: !!state.checks[deepKey(deep.id)], color: colorOf(deep.color)
      }));
    } else if (item.type === 'project') {
      const project = (state.projects || []).find((p) => p.id === item.id);
      if (!project || project.days.includes(todayDay())) return;
      rows.push(taskRowHTML({
        type: 'project', key: 'p:' + project.id, id: project.id,
        label: project.name, tag: 'rolled forward · project', helpRoom: '',
        checked: !!project.done, color: colorOf(project.color)
      }));
    }
  });

  if (!rows.length) return '';
  return `<div class="rollover-card">
    <h4>${ICON.timer} Rolled forward from yesterday</h4>
    <p>${rows.length} gentle task${rows.length === 1 ? '' : 's'} moved here. No overdue warnings, ever.</p>
    <div class="tasks">${rows.join('')}</div>
  </div>`;
}

function deepProjectSectionsHTML(scheduledOnly) {
  const day = activeDay();
  const viewingToday = isViewingToday();
  const dayTag = viewingToday ? 'today' : dayInfo(day).short;
  const readOnly = scheduledOnly && !viewingToday;
  const deep = (deepCleanList() || []).filter((d) => !scheduledOnly || d.days.includes(day));
  const projects = (projectList() || []).filter((p) => !scheduledOnly || p.days.includes(day));
  let html = '';

  if (deep.length) {
    html += `<div class="section-head"><h3>Deep Cleaning</h3><span class="rule"></span><small>${scheduledOnly ? dayTag : 'your list'}</small></div>
      <div>${deep.map((item) => `<div class="item-row" style="--space-color:${colorOf(item.color)}">
        <label class="item-main">
          <input class="task-input" type="checkbox" ${state.checks[deepKey(item.id)] ? 'checked' : ''} ${readOnly ? 'disabled' : ''} data-toggle="deep" data-id="${esc(item.id)}" aria-label="${esc(item.name)}" />
          <span class="task-check" aria-hidden="true"></span>
          <span class="item-body">
            <span class="item-name">${esc(item.name)}</span>
            <span class="item-sub">${item.days.length ? esc(dayNames(item.days)) : 'No day set'}</span>
          </span>
        </label>
        <div class="item-tools">${taskHelpHTML('', item.name)}<button type="button" class="icon-tiny" data-action="delete-item" data-type="deep" data-id="${esc(item.id)}" aria-label="Delete deep clean task">✕</button></div>
      </div>`).join('')}</div>`;
  }

  if (projects.length) {
    html += `<div class="section-head"><h3>Special Projects</h3><span class="rule"></span><small>${scheduledOnly ? dayTag : 'one-off jobs'}</small></div>
      <div>${projects.map((item) => `<div class="item-row" style="--space-color:${colorOf(item.color)}">
        <label class="item-main">
          <input class="task-input" type="checkbox" ${item.done ? 'checked' : ''} ${readOnly ? 'disabled' : ''} data-toggle="project" data-id="${esc(item.id)}" aria-label="${esc(item.name)}" />
          <span class="task-check" aria-hidden="true"></span>
          <span class="item-body">
            <span class="item-name">${esc(item.name)}</span>
            <span class="item-sub">${item.days.length ? esc(dayNames(item.days)) : 'No day set'}</span>
          </span>
        </label>
        <div class="item-tools">${taskHelpHTML('', item.name)}<button type="button" class="icon-tiny" data-action="delete-item" data-type="project" data-id="${esc(item.id)}" aria-label="Delete project">✕</button></div>
      </div>`).join('')}</div>`;
  }
  return html;
}

function unlimitedBuildersHTML(scheduledOnly = true) {
  if (!isUnlimited()) {
    if (isPro()) {
      return `<div class="section-head"><h3>Make it yours</h3><span class="rule"></span><small>Ultimate</small></div>
        <div class="locked-panel">
          <span class="lock-ico" aria-hidden="true">${ICON.lock}</span>
          <div class="locked-body"><h4>Extra spaces, deep cleaning &amp; projects</h4><p>Custom colors, flexible days and a smart reset.</p></div>
          ${upgradeBadgeHTML()}
        </div>
        <p class="upsell-line"><span>Your own chores are on Ultimate.</span>${upgradeBadgeHTML()}</p>`;
    }
    return '';
  }

  return `<div class="section-head"><h3>Make it yours</h3><span class="rule"></span><small>Ultimate</small></div>
    <div class="action-row" style="margin-top:0">
      <button type="button" class="btn btn-small" data-action="open-settings" data-scroll="add-space">${ICON.plus} Add Space</button>
      <button type="button" class="btn btn-small" data-action="open-settings" data-scroll="add-deep">${ICON.plus} Add Deep Clean Task</button>
      <button type="button" class="btn btn-small" data-action="open-settings" data-scroll="add-project">${ICON.plus} Add Special Project</button>
    </div>
    ${deepProjectSectionsHTML(scheduledOnly)}
    ${completedProjectsHTML()}`;
}

function completedProjectsHTML() {
  const log = state.completedProjects || [];
  if (!log.length) return '';
  return `<div class="section-head"><h3>Completed Projects</h3><span class="rule"></span><small>${log.length} logged</small></div>
    <div class="log-list">${log.slice(0, 8).map((p) => `<div class="log-item">
      <span style="display:flex;align-items:center;gap:8px"><span class="mini-swatch" style="background:${colorOf(p.color)}"></span>${esc(p.name)}</span>
      <span>${esc(shortDate(p.completedAt))}</span>
    </div>`).join('')}</div>`;
}

function shortDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch (e) {
    return '';
  }
}

function allSpacesHTML() {
  let spaces = visibleSpaces();
  if (taskDaysFeatureOn()) {
    /* Ultimate and owner: only tasks with picked days are listed outside planning. */
    spaces = spaces.filter((s) => s.tasks.some((task, index) => taskDaysFor(s.id, index, task).length > 0));
    if (!spaces.length) {
      return `<div class="empty-block"><strong>No tasks planned yet.</strong>Open Plan your week and pick days for the tasks you want to do.<div class="action-row"><button type="button" class="btn btn-small btn-primary" data-action="open-week-plan">Plan your week</button></div></div>`;
    }
  }
  if (!spaces.length) {
    return `<div class="empty-block"><strong>All spaces are switched off.</strong>Open Settings → My Home Spaces and switch on the rooms you have.</div>`;
  }
  const core = spaces.filter((s) => s.group === 'core');
  const extra = spaces.filter((s) => s.group === 'extra');
  return `${core.length ? `<div class="group-head"><h3>Everyday Core Spaces</h3><span class="rule"></span></div>
    <div class="spaces-grid">${core.map((s) => spaceCardHTML(s, { showDays: true })).join('')}</div>` : ''}
  ${extra.length ? `<div class="group-head"><h3>Extra Spaces</h3><span class="rule"></span></div>
    <div class="spaces-grid">${extra.map((s) => spaceCardHTML(s, { showDays: true })).join('')}</div>` : ''}`;
}

function todaySpacesHTML() {
  if (!isPro()) return freeListHTML();
  const day = activeDay();
  const viewingToday = isViewingToday();
  const spaces = spacesForDay(day);
  let html = viewingToday ? rolloverListHTML() : '';
  if (!spaces.length) {
    html += restCardHTML(day);
  } else {
    const focusLabel = viewingToday ? "Today's focus" : esc(dayInfo(day).label) + "'s focus";
    html += `<div class="group-head"><h3>${focusLabel}</h3><span class="rule"></span><small style="font-size:11px;color:var(--muted)">${spaces.length} space${spaces.length === 1 ? '' : 's'}</small></div>
      <div class="spaces-grid">${spaces.map((s) => spaceCardHTML(s, { showDays: false })).join('')}</div>`;
  }
  html += unlimitedBuildersHTML(true);
  return html;
}

function mainHTML() {
  if (!isPro()) {
    return dayHeadHTML() + petCardHTML() + diaryCardHTML() + freeIntroHTML() + freeListHTML();
  }
  if (state.view === 'today' && state.quickWin) {
    return dayHeadHTML() + petCardHTML() + diaryCardHTML() + quickWinHTML();
  }
  return dayHeadHTML() + petCardHTML() + diaryCardHTML() + progressCardHTML() + viewSwitchHTML() +
    (state.view === 'all' ? allSpacesHTML() + unlimitedBuildersHTML(false) : (canSwitchDays() ? dayBarHTML() : '') + todaySpacesHTML());
}

function footerHTML() {
  return `<footer class="app-footer">
    <span>Clear Space · ${esc(TIERS[tier()].label)} tier · saved on this device</span>
    <span class="footer-actions">
      <button type="button" class="btn btn-small" data-action="open-settings">Settings</button>
      <button type="button" class="btn btn-small" data-action="install-tip">Add to Home Screen</button>
    </span>
  </footer>`;
}

/* =====================================================================
   10. Settings sheet
   ===================================================================== */
const sheet = { open: false, scrollTarget: '' };

function swatchesHTML(target, selected, size) {
  return `<div class="swatches">${COLOR_KEYS.map((key) => `<button type="button" class="swatch" style="background:${COLORS[key].hex}" data-action="pick-local-color" data-target="${esc(target)}" data-color="${key}" aria-label="${COLORS[key].name}" aria-pressed="${selected === key}" title="${COLORS[key].name}"></button>`).join('')}</div>`;
}

function itemSwatchesHTML(type, id, selected) {
  return `<div class="ci-swatches">${COLOR_KEYS.map((key) => `<button type="button" class="swatch" style="background:${COLORS[key].hex}" data-action="set-item-color" data-type="${type}" data-id="${esc(id)}" data-color="${key}" aria-label="${COLORS[key].name}" aria-pressed="${selected === key}" title="${COLORS[key].name}"></button>`).join('')}</div>`;
}

function dayPickerHTML({ selected = [], action, type = '', id = '', target = '' }) {
  return `<div class="day-picker">${DAYS.map((d) => {
    const on = selected.includes(d.key);
    const attrs = action === 'toggle-local-day'
      ? `data-action="toggle-local-day" data-target="${esc(target)}"`
      : `data-action="toggle-item-day" data-type="${esc(type)}" data-id="${esc(id)}"`;
    return `<button type="button" class="day-chip" aria-pressed="${on}" ${attrs} data-day="${d.key}">
      <span class="d-dot" style="--d-color:${dayColorHex(d.key)}"></span>${d.short}
    </button>`;
  }).join('')}</div>`;
}

function dayColorRowsHTML() {
  return DAYS.map((d) => `<div class="day-color-row">
    <span class="dc-name">${d.label}</span>
    <div class="swatches">${COLOR_KEYS.map((key) => `<button type="button" class="swatch" style="background:${COLORS[key].hex}" data-action="set-day-color" data-day="${d.key}" data-color="${key}" aria-label="${d.label}: ${COLORS[key].name}" aria-pressed="${dayColorKey(d.key) === key}" title="${COLORS[key].name}"></button>`).join('')}</div>
  </div>`).join('');
}

function proRoomDaysHTML() {
  const rows = standardSpaces().map((space) => `<div class="color-item">
    <span class="ci-name">${esc(space.name)}</span>
    <div class="ci-days">${dayPickerHTML({ selected: scheduleFor(space.id), action: 'toggle-item-day', type: 'space', id: space.id })}</div>
  </div>`).join('');
  return `<details data-detail="pro-room-days" open>
    <summary style="font-size:12.5px;font-weight:650;padding:6px 0">Room days</summary>
    <p class="sheet-note">18 standard rooms. No days picked means the room shows every day. Tap a day to add or remove it for that room.</p>
    ${rows}
  </details>`;
}

function itemColorRowHTML(type, id, name, colorKey, days, deletable) {
  return `<div class="color-item">
    <span class="ci-name">${esc(name)}${deletable ? '' : ''}</span>
    ${itemSwatchesHTML(type, id, colorKey)}
    ${deletable ? `<button type="button" class="icon-tiny" data-action="delete-item" data-type="${type}" data-id="${esc(id)}" aria-label="Remove ${esc(name)}">✕</button>` : ''}
    ${Array.isArray(days) ? `<div class="ci-days">${dayPickerHTML({ selected: days, action: 'toggle-item-day', type, id })}</div>` : ''}
  </div>`;
}

function taskDaysRowHTML(space, task, index) {
  const key = taskScheduleKey(space.id, index, task);
  const picked = rawTaskDays(key);
  return `<div class="task-day-row">
    <span class="td-name">${esc(task.label)}${task.custom ? ' <span class="tr-sub">custom</span>' : ''}</span>
    <div class="day-picker td-picker">${DAYS.map((d) => `<button type="button" class="day-chip td-chip" data-action="toggle-task-day" data-space="${esc(space.id)}" data-task="${esc(key)}" data-day="${d.key}" aria-pressed="${picked.includes(d.key)}" aria-label="${esc(d.label)} for ${esc(task.label)}"><span class="d-dot" style="--d-color:${dayColorHex(d.key)}"></span>${d.short}</button>`).join('')}</div>
  </div>`;
}

function spaceTaskDaysHTML(space) {
  const rows = space.tasks.map((task, index) => taskDaysRowHTML(space, task, index)).join('');
  return `<details class="task-days" data-detail="taskdays-${esc(space.id)}" ${memory.openDetails.has('taskdays-' + space.id) ? 'open' : ''}>
    <summary>Task days <small>${space.tasks.length} task${space.tasks.length === 1 ? '' : 's'}</small></summary>
    <p class="td-note">Pick days for each task. A task with no days stays in the planning list and does not show on Today. A room shows on a day when at least one task is picked for that day.</p>
    ${rows}
  </details>`;
}

function lockedStripHTML() {
  return `<div class="lock-strip"><span>${ICON.lock} Locked on this tier.</span>${upgradeBadgeHTML()}</div>`;
}

function settingsHTML() {
  const sourceLine = ownerOn()
    ? 'Owner mode. Tap a tier to test it. Tap the Owner badge to turn it off.'
    : ACCESS.source === 'gift'
      ? 'Gift code active: ' + TIERS[tier()].label + ' is free on this device.'
      : ACCESS.source === 'whop'
        ? 'Signed in with Whop. Active membership: ' + TIERS[tier()].label + '.'
        : ACCESS.source === 'preview'
          ? 'Preview mode. Use the tier switcher to see each plan.'
          : 'No active Whop membership found. Tier 1 Free is active.';
  const gift = activeGift();
  const giftNote = gift
    ? 'Gift code active: ' + TIERS[gift.tier].label + ' is free on this device.' + (gift.until ? ' Code ends after ' + gift.until + '.' : '')
    : 'Have a code? Enter it to unlock Pro or Ultimate on this device for free.';

  const planCards = [
    ['free', 'Tier 1 · Free', 'Basic · always free'],
    ['pro', 'Tier 2 · Pro', '$3.25/mo or $24.95/yr'],
    ['unlimited', 'Tier 3 · Ultimate', '$4.15/mo or $29.99/yr']
  ].map(([key, name, price]) => `<div class="plan-card ${tier() === key ? 'is-current' : ''}">
    <span class="led" aria-hidden="true"></span>
    <div>
      <div class="plan-name">${esc(name)}</div>
      <div class="plan-price">${esc(price)}</div>
    </div>
    <span class="plan-action">${tier() === key
      ? '<span class="tag" style="font-size:10.5px;color:var(--muted);font-weight:600">Current</span>'
      : `<button type="button" class="btn btn-small" data-action="set-tier" data-tier="${key}">Preview</button>`}</span>
  </div>`).join('');

  const homeToggles = (isUnlimited() ? allSpaces() : standardSpaces()).map((space) => {
    const enabled = !state.disabledSpaces.includes(space.id);
    return `<div class="toggle-row">
      <span class="tr-name">
        <span class="mini-swatch" style="background:${spaceColorHex(space)}"></span>
        <span>${esc(space.name)}${space.custom ? ' <span class="tr-sub">custom</span>' : ''}</span>
      </span>
      <button type="button" class="switch" role="switch" aria-checked="${enabled}" aria-label="${esc(space.name)} shown in my home" data-action="toggle-space" data-id="${esc(space.id)}" ${isPro() ? '' : 'disabled'}></button>
    </div>`;
  }).join('');

  const fullUltimate = isUnlimited() || ownerOn();
  const roomDaysOpen = isPro() || ownerOn();

  const spaceRows = allSpaces().map((space) => `<div class="space-settings-block">${itemColorRowHTML(
    'space', space.id, space.name, spaceColorKey(space), fullUltimate ? null : scheduleFor(space.id), !!space.custom
  )}${spaceTaskDaysHTML(space)}</div>`).join('');

  const deepRows = (state.deepClean || []).map((d) => itemColorRowHTML('deep', d.id, d.name, d.color, d.days, true)).join('');
  const projectRows = (state.projects || []).map((p) => itemColorRowHTML('project', p.id, p.name, p.color, p.days, true)).join('');

  const colorsDetailsHTML = `<details data-detail="day-colors" ${memory.openDetails.has('day-colors') ? 'open' : ''}>
              <summary style="font-size:12.5px;font-weight:650;padding:6px 0">Day colors</summary>
              ${dayColorRowsHTML()}
            </details>
            <details data-detail="space-colors" ${memory.openDetails.has('space-colors') ? 'open' : ''}>
              <summary style="font-size:12.5px;font-weight:650;padding:6px 0">${fullUltimate ? 'Space colors' : 'Space colors &amp; days'}</summary>
              ${spaceRows}
            </details>
            ${deepRows ? `<details data-detail="deep-colors" ${memory.openDetails.has('deep-colors') ? 'open' : ''}>
              <summary style="font-size:12.5px;font-weight:650;padding:6px 0">Deep clean colors &amp; days</summary>
              ${deepRows}
            </details>` : ''}
            ${projectRows ? `<details data-detail="project-colors" ${memory.openDetails.has('project-colors') ? 'open' : ''}>
              <summary style="font-size:12.5px;font-weight:650;padding:6px 0">Project colors &amp; days</summary>
              ${projectRows}
            </details>` : ''}`;

  const log = state.completedProjects || [];
  const logHTML = log.length
    ? `<div class="log-list">${log.map((p) => `<div class="log-item">
        <span style="display:flex;align-items:center;gap:8px"><span class="mini-swatch" style="background:${colorOf(p.color)}"></span>${esc(p.name)}</span>
        <span>${esc(shortDate(p.completedAt))}</span>
      </div>`).join('')}</div>
      <button type="button" class="danger-link" style="margin-top:10px" data-action="clear-log">Clear the log</button>`
    : `<p class="sheet-note">No completed projects yet. Finish a project, then tap Reset Recurring Tasks.</p>`;

  return `<div class="sheet-backdrop" data-action="close-sheet">
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="sheet-head">
        <h2 id="sheet-title">Settings</h2>
        <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Close settings">${ICON.close}</button>
      </div>
      <div class="sheet-body">

        ${taskDaysFeatureOn() ? `<section class="sheet-section" data-sheet-section="week-plan">
          <h3>Plan your week <span class="tag">Ultimate</span></h3>
          <p class="sheet-note">Pick days for each task. Change your week plan any time.</p>
          <button type="button" class="btn btn-small btn-primary" data-action="open-week-plan">Plan your week</button>
        </section>` : ''}

        ${petSettingsHTML()}

        ${diaryTier() === 'free' ? '' : diarySettingsHTML()}

        ${gameFeatureOn() ? gameSettingsHTML() : ''}

        <section class="sheet-section" data-sheet-section="membership">
          <h3>Membership <span class="tag">${PREVIEW_ENABLED ? 'Preview' : 'Whop'}</span>${ownerOn() ? `<button type="button" class="tag" data-action="owner-off" style="margin-left:8px;background:var(--ink);color:var(--surface);border:0;cursor:pointer;font-family:inherit" aria-label="Turn off owner mode" title="Turn off owner mode">Owner ✕</button>` : ''}</h3>
          <p class="sheet-note">${esc(sourceLine)}</p>
          <div class="plan-grid">${planCards}</div>
          <form class="gift-form" data-form="gift-code">
            <div class="field">
              <label for="gift-code">Gift code</label>
              <input type="text" id="gift-code" name="code" maxlength="60" autocomplete="off" spellcheck="false" placeholder="Enter a gift code" />
            </div>
            <div class="field-row">
              <button type="submit" class="btn btn-small btn-primary">Apply code</button>
              ${gift ? '<button type="button" class="btn btn-small" data-action="clear-gift">Remove gift code</button>' : ''}
            </div>
            <p class="sheet-note">${esc(giftNote)}</p>
          </form>
          <div class="field-row" style="margin-top:12px">
            <button type="button" class="btn btn-small" data-action="connect-whop">Connect Whop account</button>
            ${upgradeBadgeHTML()}
          </div>
          <p class="sheet-note" style="margin-top:10px">Unpaid, paused or expired memberships always fall back to Tier 1 Free.</p>
        </section>

        <section class="sheet-section ${isPro() ? '' : 'is-locked'}" data-sheet-section="home-spaces">
          <h3>My Home Spaces <span class="tag">${isPro() ? 'Pro' : 'Locked'}</span></h3>
          <p class="sheet-note">Switch off spaces you do not have. A switched-off space never appears on screen.</p>
          <div class="${isPro() ? '' : 'section-preview'}">
            <div class="toggle-list">${homeToggles}</div>
          </div>
          ${isPro() ? '' : lockedStripHTML('My Home Spaces')}
        </section>

        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="music">
          <h3>Personal playlist <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <p class="sheet-note">Paste a public Spotify or YouTube Music playlist link to embed the player in your music bar. Your own playlist is an Ultimate feature.</p>
          <form class="${isUnlimited() ? '' : 'section-preview'}" data-form="music-settings">
            <div class="field">
              <label for="settings-music-url">Playlist link</label>
              <input type="text" id="settings-music-url" name="url" inputmode="url" placeholder="https://open.spotify.com/playlist/…" value="${esc(isUnlimited() ? state.music.url : '')}" />
            </div>
            <div class="field-row">
              <button type="submit" class="btn btn-small btn-primary">Save link</button>
              ${isUnlimited() && state.music.url ? '<button type="button" class="btn btn-small" data-action="clear-music">Remove player</button>' : ''}
            </div>
          </form>
          ${isUnlimited() ? '' : lockedStripHTML('The personal playlist')}
        </section>

        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="add-space">
          <h3>Add Extra Space <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <p class="sheet-note">Name it, color it, pick its days. It joins your unified Spaces list.</p>
          <form class="${isUnlimited() ? '' : 'section-preview'}" data-form="add-space">
            <div class="field">
              <label for="new-space-name">Space name</label>
              <input type="text" id="new-space-name" name="name" maxlength="40" placeholder="Home Office, Basement, Craft Corner…" />
            </div>
            <div class="field">
              <label>Color</label>
              <input type="hidden" name="color" id="new-space-color" value="teal" />
              ${swatchesHTML('new-space-color', 'teal')}
            </div>
            <div class="field">
              <label for="new-space-tasks">Tasks (one per line)</label>
              <textarea id="new-space-tasks" name="tasks" placeholder="Clear the desk&#10;Sort the paper pile&#10;Wipe the screen"></textarea>
            </div>
            <div class="field">
              <label>Days</label>
              <input type="hidden" name="days" id="new-space-days" value="" />
              ${dayPickerHTML({ selected: [], action: 'toggle-local-day', target: 'new-space-days' })}
            </div>
            <button type="submit" class="btn btn-small btn-primary" ${isUnlimited() ? '' : 'disabled'}>Add space</button>
          </form>
          ${isUnlimited() ? '' : lockedStripHTML('Adding extra spaces')}
        </section>

        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="add-deep">
          <h3>Add Deep Clean Task <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <form class="${isUnlimited() ? '' : 'section-preview'}" data-form="add-deep">
            <div class="field">
              <label for="new-deep-name">Task name</label>
              <input type="text" id="new-deep-name" name="name" maxlength="60" placeholder="Wash the windows, degrease the oven…" />
            </div>
            <div class="field">
              <label>Color tag</label>
              <input type="hidden" name="color" id="new-deep-color" value="slate" />
              ${swatchesHTML('new-deep-color', 'slate')}
            </div>
            <div class="field">
              <label>Days</label>
              <input type="hidden" name="days" id="new-deep-days" value="" />
              ${dayPickerHTML({ selected: [], action: 'toggle-local-day', target: 'new-deep-days' })}
            </div>
            <button type="submit" class="btn btn-small btn-primary" ${isUnlimited() ? '' : 'disabled'}>Add deep clean task</button>
          </form>
          ${isUnlimited() ? '' : lockedStripHTML('Deep cleaning tasks')}
        </section>

        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="add-project">
          <h3>Add Special Project <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <form class="${isUnlimited() ? '' : 'section-preview'}" data-form="add-project">
            <div class="field">
              <label for="new-project-name">Project name</label>
              <input type="text" id="new-project-name" name="name" maxlength="60" placeholder="Declutter the garage, paint the hallway…" />
            </div>
            <div class="field">
              <label>Color tag</label>
              <input type="hidden" name="color" id="new-project-color" value="pink" />
              ${swatchesHTML('new-project-color', 'pink')}
            </div>
            <div class="field">
              <label>Days</label>
              <input type="hidden" name="days" id="new-project-days" value="" />
              ${dayPickerHTML({ selected: [], action: 'toggle-local-day', target: 'new-project-days' })}
            </div>
            <button type="submit" class="btn btn-small btn-primary" ${isUnlimited() ? '' : 'disabled'}>Add special project</button>
          </form>
          ${isUnlimited() ? '' : lockedStripHTML('Special projects')}
        </section>

        <section class="sheet-section ${(fullUltimate || roomDaysOpen) ? '' : 'is-locked'}" data-sheet-section="colors">
          <h3>Colors &amp; schedule <span class="tag">${fullUltimate ? 'Ultimate' : (roomDaysOpen ? 'Pro · room days' : 'Locked')}</span></h3>
          <p class="sheet-note">${fullUltimate
            ? 'Give spaces, deep clean tasks, projects and days any color. Open Task days under a room to pick days for single tasks. Rooms are not scheduled on Ultimate: a room shows on a day when at least one task is picked for that day.'
            : roomDaysOpen
              ? 'Pick the days for each of the 18 standard rooms. No days picked means the room shows every day. Colors, task days, custom spaces, deep clean days and project days stay on Ultimate.'
              : 'Every day, space, task, deep clean task and project can have any color, on any day. Open Task days under a space to pick days for single tasks.'}</p>
          ${fullUltimate
            ? `<div>${colorsDetailsHTML}</div>`
            : roomDaysOpen
              ? `${proRoomDaysHTML()}
          <div class="locked-panel" style="align-items:flex-start; margin-top:12px">
            <span class="lock-ico" aria-hidden="true">${ICON.lock}</span>
            <div class="locked-body">
              <h4>Colors, task days, deep clean days &amp; custom spaces are on Ultimate</h4>
              <p>Day colors, space colors, per-task days, deep clean and project days, custom spaces and custom chores stay locked on Pro.</p>
            </div>
            ${upgradeBadgeHTML()}
          </div>`
              : `<div class="section-preview">${colorsDetailsHTML}</div>
          ${lockedStripHTML('Custom colors and flexible scheduling')}`}
        </section>

        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="reset">
          <h3>Smart reset <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <p class="sheet-note">Unchecks recurring space tasks and deep cleaning tasks for the next cycle. Completed one-off projects move into your log.</p>
          <button type="button" class="btn btn-small btn-primary" data-action="reset-recurring" ${isUnlimited() ? '' : 'disabled'}>Reset Recurring Tasks</button>
          <div style="margin-top:12px">
            <p class="sheet-note" style="margin-bottom:4px">Completed Projects</p>
            ${logHTML}
          </div>
          ${isUnlimited() ? '' : lockedStripHTML('Smart reset')}
        </section>

        <section class="sheet-section" data-sheet-section="install">
          <h3>Add to Home Screen</h3>
          <p class="sheet-note"><strong>iPhone:</strong> open this page in Safari, tap Share, then "Add to Home Screen".<br /><strong>Android:</strong> open in Chrome, tap the three-dot menu, then "Install app" or "Add to Home screen".</p>
          <button type="button" class="btn btn-small" data-action="install-app">Install app</button>
        </section>

        <section class="sheet-section" data-sheet-section="data">
          <h3>Your data</h3>
          <p class="sheet-note">Spaces, check-offs, colors, schedules and preferences are saved in this browser only.</p>
          <button type="button" class="danger-link" data-action="reset-all">Clear all saved data</button>
        </section>

      </div>
    </div>
  </div>`;
}

function weekPlanHTML() {
  const rooms = allSpaces().map((space) => {
    const rows = space.tasks.map((task, index) => taskDaysRowHTML(space, task, index)).join('');
    return `<section class="wp-room">
        <h4><span class="space-dot" style="background:${spaceColorHex(space)}" aria-hidden="true"></span>${esc(space.name)}</h4>
        ${rows}
      </section>`;
  }).join('');
  return `<div class="sheet-backdrop" data-action="close-week-plan">
    <div class="sheet week-plan" role="dialog" aria-modal="true" aria-labelledby="week-plan-title">
      <div class="sheet-head">
        <h2 id="week-plan-title">Plan your week</h2>
        <button type="button" class="btn btn-small btn-primary" data-action="close-week-plan">Done</button>
      </div>
      <div class="sheet-body">
        <p class="sheet-note">Pick the days for each task, then tap Done. Your picks from last week are filled in. A task with no days stays here and does not show on Today.</p>
        <div class="wp-rooms">${rooms}</div>
        <div class="field-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-small btn-primary" data-action="close-week-plan">Done</button>
        </div>
      </div>
    </div>
  </div>`;
}

function renderWeekPlan() {
  const root = document.getElementById('sheet-root');
  if (!root) return;
  if (!weekPlan.open) { if (!sheet.open) root.innerHTML = ''; return; }
  const previous = root.querySelector('.week-plan');
  const scrollTop = previous ? previous.scrollTop : 0;
  root.innerHTML = weekPlanHTML();
  const panel = root.querySelector('.week-plan');
  if (panel) panel.scrollTop = scrollTop;
}

function renderSheet() {
  const root = document.getElementById('sheet-root');
  if (!root) return;
  if (!sheet.open) { if (!weekPlan.open) root.innerHTML = ''; return; }
  const previous = root.querySelector('.sheet');
  const scrollTop = previous ? previous.scrollTop : 0;
  root.querySelectorAll('details[data-detail]').forEach((el) => {
    if (el.open) memory.openDetails.add(el.dataset.detail);
    else memory.openDetails.delete(el.dataset.detail);
  });
  root.innerHTML = settingsHTML();
  const panel = root.querySelector('.sheet');
  if (panel) panel.scrollTop = scrollTop;
}

/* =====================================================================
   11. Render root
   ===================================================================== */
let choreEditor = null;
let diaryDraft = null;
let musicDraft = '';
let musicFormOpen = false;
let playerOpen = window.innerWidth >= 700;

function render() {
  document.body.dataset.tier = tier();
  const root = document.getElementById('root');
  if (!root) return;
  root.innerHTML = headerHTML() + '<div class="shell">' + musicBarHTML() +
    '<main id="main" tabindex="-1">' + mainHTML() + '</main>' + footerHTML() + '</div>';
  paintTimer();
  autoGrowDiary(document.getElementById('diary-line'));
  syncHeaderHeight();
  if (sheet.open) renderSheet();
  else if (weekPlan.open) renderWeekPlan();
}

function syncHeaderHeight() {
  const header = document.querySelector('.topbar');
  if (!header) return;
  document.documentElement.style.setProperty('--topbar-h', header.offsetHeight + 'px');
}

window.addEventListener('resize', syncHeaderHeight);

/* =====================================================================
   12. Events
   ===================================================================== */
/* Native shell: open every external link (Spotify, Apple Music, YT Music,
   Amazon, Whop store) in the system browser. */
document.addEventListener('click', (event) => {
  if (!IS_NATIVE) return;
  const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
  if (!link) return;
  const href = link.getAttribute('href') || '';
  if (!/^https?:\/\//i.test(href)) return;
  const isExternal = link.target === '_blank' || link.hostname !== location.hostname;
  if (!isExternal) return;
  event.preventDefault();
  openSystemBrowser(link.href || href);
}, true);

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'close-sheet') {
    if (target.classList.contains('sheet-backdrop') && event.target !== target) return;
    closeSheet();
    return;
  }
  if (action === 'close-week-plan') {
    if (target.classList.contains('sheet-backdrop') && event.target !== target) return;
    closeWeekPlan();
    return;
  }

  switch (action) {
    case 'open-week-plan': openWeekPlan(); break;
    case 'set-tier': setPreviewTier(target.dataset.tier); break;
    case 'owner-off': turnOffOwner(); break;
    case 'clear-gift': clearGiftCode(); break;
    case 'open-settings': openSheet(target.dataset.scroll); break;
    case 'upgrade': handleUpgradeClick(); break;
    case 'connect-whop': startWhopLogin(); break;
    case 'set-view':
      if (!isPro()) { lockToast('The All Spaces view'); return; }
      viewDay = '';
      state.view = target.dataset.view === 'all' ? 'all' : 'today';
      persist();
      break;
    case 'set-day': {
      const day = target.dataset.day || '';
      if (!DAY_KEYS.includes(day)) break;
      if (!canSwitchDays()) {
        if (day !== todayDay()) lockToast('The day switcher');
        break;
      }
      viewDay = day === todayDay() ? '' : day;
      state.view = 'today';
      state.quickWin = false;
      render();
      break;
    }
    case 'set-today':
      if (!canSwitchDays()) break;
      viewDay = '';
      state.view = 'today';
      render();
      break;
    case 'quickwin': toggleQuickWin(); break;
    case 'skip': skipToday(); break;
    case 'timer-toggle': toggleTimer(); break;
    case 'timer-reset': resetTimer(); break;
    case 'toggle-music-form':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }
      musicFormOpen = !musicFormOpen; render();
      break;
    case 'toggle-player':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }
      playerOpen = !playerOpen; render();
      break;
    case 'clear-music':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }
      state.music = { url: '', provider: '' };
      musicDraft = '';
      saveState(); render(); renderSheet();
      break;
    case 'open-chore-form': {
      if (!isUnlimited()) { lockToast('Adding your own chores'); return; }
      const spaceId = target.dataset.space || '';
      choreEditor = { spaceId, choreId: '' };
      render();
      const el = document.getElementById('chore-input-' + spaceId.replace(/[^a-zA-Z0-9-]/g, '-'));
      if (el && el.focus) el.focus();
      break;
    }
    case 'edit-chore': {
      if (!isUnlimited()) { lockToast('Adding your own chores'); return; }
      const spaceId = target.dataset.space || '';
      choreEditor = { spaceId, choreId: target.dataset.id || '' };
      render();
      const el = document.getElementById('chore-input-' + spaceId.replace(/[^a-zA-Z0-9-]/g, '-'));
      if (el && el.focus) { el.focus(); if (el.select) el.select(); }
      break;
    }
    case 'delete-chore': deleteChore(target.dataset.space || '', target.dataset.id || ''); break;
    case 'close-chore-form': choreEditor = null; render(); break;
    case 'toggle-space': toggleSpace(target.dataset.id); break;
    case 'toggle-pet': togglePet(); break;
    case 'pick-pet': pickPet(target.dataset.kind || ''); break;
    case 'toggle-pet-extra': togglePetExtra(target.dataset.extra || ''); break;
    case 'toggle-diary': toggleDiary(); break;
    case 'diary-mood': pickDiaryMood(target.dataset.mood || ''); break;
    case 'toggle-game': toggleGame(); break;
    case 'open-game': openBonusGame(target.dataset.space || ''); break;
    case 'game-card': flipGameCard(Number(target.dataset.index)); break;
    case 'close-game':
      if (target.classList.contains('game-backdrop') && event.target !== target) return;
      closeBonusGame();
      break;
    case 'delete-item': deleteItem(target.dataset.type, target.dataset.id); break;
    case 'set-item-color': setItemColor(target.dataset.type, target.dataset.id, target.dataset.color); break;
    case 'set-day-color': setDayColor(target.dataset.day, target.dataset.color); break;
    case 'toggle-item-day': toggleItemDay(target.dataset.type, target.dataset.id, target.dataset.day); break;
    case 'toggle-task-day': toggleTaskDay(target.dataset.space || '', target.dataset.task || '', target.dataset.day || ''); break;
    case 'pick-local-color': {
      const hidden = document.getElementById(target.dataset.target);
      if (hidden) hidden.value = target.dataset.color;
      const group = target.parentElement;
      if (group) group.querySelectorAll('.swatch').forEach((el) => el.setAttribute('aria-pressed', String(el === target)));
      break;
    }
    case 'toggle-local-day': {
      const hidden = document.getElementById(target.dataset.target);
      if (!hidden) break;
      const current = hidden.value ? hidden.value.split(',') : [];
      const day = target.dataset.day;
      const next = current.includes(day) ? current.filter((d) => d !== day) : [...current, day];
      hidden.value = next.join(',');
      target.setAttribute('aria-pressed', String(!current.includes(day)));
      break;
    }
    case 'reset-recurring': resetRecurring(); break;
    case 'clear-log': clearProjectLog(); break;
    case 'reset-all': resetAllData(); break;
    case 'install-app': promptInstall(); break;
    case 'install-tip':
      openSheet('install');
      toast('Add Clear Space to your home screen.', 'Settings shows the iPhone and Android steps.');
      break;
    default: break;
  }
});

document.addEventListener('change', (event) => {
  const input = event.target.closest('input[data-toggle]');
  if (!input) return;
  const type = input.dataset.toggle;
  if (type === 'task') checkTask(input.dataset.space, Number(input.dataset.index), input.checked);
  if (type === 'deep') checkDeep(input.dataset.id, input.checked);
  if (type === 'project') checkProject(input.dataset.id, input.checked);
});

document.addEventListener('input', (event) => {
  if (event.target && event.target.id === 'music-url') musicDraft = event.target.value;
  if (event.target && event.target.id === 'diary-line') {
    syncDiaryDraftFromDOM();
    refreshDiaryNote();
    autoGrowDiary(event.target);
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.form;
  const data = new FormData(form);
  if (kind === 'music' || kind === 'music-settings') {
    saveMusic(data.get('url'));
  } else if (kind === 'chore') {
    saveChoreFromForm(form);
  } else if (kind === 'add-space') {
    addSpace(form);
  } else if (kind === 'add-deep') {
    addDeepClean(form);
  } else if (kind === 'add-project') {
    addProject(form);
  } else if (kind === 'gift-code') {
    redeemGiftCode(data.get('code'));
  } else if (kind === 'pet-name') {
    savePetName(data.get('name'));
  } else if (kind === 'diary') {
    saveDiaryEntry(form);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (bonusGame.open) closeBonusGame();
  else if (weekPlan.open) closeWeekPlan();
  else if (sheet.open) closeSheet();
});

/* PWA install prompt */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
});
async function promptInstall() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch (e) { /* ignore */ }
    deferredPrompt = null;
    return;
  }
  toast('Use your browser menu.', 'iPhone: Share → Add to Home Screen. Android: menu → Install app.');
}

/* =====================================================================
   13. Native shell hooks (Capacitor)
   ===================================================================== */
function readNativeReturnUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const token = hash.get('access_token') || url.searchParams.get('access_token') || '';
    if (token) {
      try { sessionStorage.setItem('clearspace.whop.token', token); } catch (e) { /* private mode */ }
      return 'token';
    }
    return url.searchParams.has('code') ? 'code' : '';
  } catch (e) { return ''; }
}

/* Re-check Whop access after sign-in or when the app comes back to the front. */
function recheckWhopAccess() {
  if (!whopSessionToken() && PREVIEW_ENABLED) return;
  resolveWhopAccess();
}

function handleNativeOAuthReturn(rawUrl) {
  readNativeReturnUrl(rawUrl);
  recheckWhopAccess();
}

/* Android back button: close the top layer inside the app first, never close the app. */
function handleNativeBack(info) {
  if (bonusGame.open) { closeBonusGame(); return; }
  if (weekPlan.open) { closeWeekPlan(); return; }
  if (sheet.open) { closeSheet(); return; }
  if (choreEditor) { choreEditor = null; render(); return; }
  if (musicFormOpen) { musicFormOpen = false; render(); return; }
  if (state.view === 'all') { state.view = 'today'; persist(); return; }
  const app = nativePlugin('App');
  if (info && info.canGoBack && app && app.goBack) { app.goBack(); return; }
  if (app && app.minimizeApp) { app.minimizeApp().catch(() => {}); return; }
  if (app && app.exitApp) app.exitApp();
}

let nativeShellReady = false;
function initNativeShell() {
  if (!IS_NATIVE || nativeShellReady) return;
  nativeShellReady = true;
  const app = nativePlugin('App');
  const browser = nativePlugin('Browser');
  if (app && app.addListener) {
    app.addListener('backButton', handleNativeBack);
    app.addListener('appUrlOpen', (event) => handleNativeOAuthReturn(event && event.url ? event.url : ''));
    app.addListener('appStateChange', (state) => { if (state && state.isActive) recheckWhopAccess(); });
  }
  if (browser && browser.addListener) {
    browser.addListener('browserFinished', () => recheckWhopAccess());
  }
}

/* =====================================================================
   14. Boot
   ===================================================================== */
function boot() {
  loadState();
  viewDay = '';
  initNativeShell();

  const ownerStarted = applyOwnerParam();

  const params = new URLSearchParams(location.search);
  const previewParam = params.get('tier');
  if ((PREVIEW_ENABLED || ownerOn()) && previewParam && TIERS[previewParam]) {
    state.previewTier = previewParam;
    state.view = previewParam === 'free' ? 'today' : state.view;
  }

  if (PREVIEW_ENABLED || ownerOn()) {
    ACCESS.tier = state.previewTier;
    ACCESS.source = ownerOn() ? 'owner' : 'preview';
  } else {
    ACCESS.tier = 'free';
    ACCESS.source = 'fallback';
  }
  if (!ownerOn() && !(previewParam && TIERS[previewParam])) {
    const gift = activeGift();
    if (gift) {
      state.previewTier = gift.tier;
      ACCESS.tier = gift.tier;
      ACCESS.source = 'gift';
    }
  }

  runAutoResets();
  render();

  if (memory.pendingFreeReward) {
    const count = memory.pendingFreeReward;
    memory.pendingFreeReward = 0;
    confetti(40);
    toast('You finished ' + count + ' task' + (count === 1 ? '' : 's') + ' this week.', 'Nice work!');
  }
  maybeAutoWeekPlan();

  if (ownerStarted) {
    toast('Owner mode on.', 'Tap the tier switcher to test each tier. Tap the Owner badge in Settings to turn it off.');
  }

  if (!PREVIEW_ENABLED && !ownerOn()) {
    document.body.dataset.tier = ACCESS.tier;
    resolveWhopAccess().then(() => {
      render();
    });
  } else if (whopSessionToken()) {
    /* A real session exists; reconcile it when the preview is off. */
  }

  if (!IS_NATIVE && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered.', err));
    });
  }
}

boot();
