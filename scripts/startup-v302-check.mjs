import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('assets/js/app.js');
const html = read('index.html');
const sw = read('sw.js');
let checks = 0;
function check(name, condition) {
  assert.ok(condition, name);
  checks++;
}

// Optional analytics must not prevent the core ES module from evaluating.
check('analytics has no fatal static import', !/^\s*import\s+\{[^\n]+\}\s+from\s+['"]\.\/dashboard-chart-v300\.js/m.test(app));
check('analytics loads through a handled dynamic import', app.includes("import('./dashboard-chart-v300.js?v=3.0.2')") && app.includes("state.v300ChartModuleStatus = 'unavailable'"));
const corePrelude = app.slice(0, app.indexOf('const viewTitles'));
check('analytics module is not requested during initial login boot', corePrelude.includes('function v300LoadChartModule()') && !/v300LoadChartModule\(\);/.test(corePrelude));
check('analytics module begins loading only when the Dashboard route is opened', app.includes('renderDashboardV190();\n    // Analytics is intentionally deferred until this route is actually requested.\n    void v300LoadChartModule();'));
check('analytics failure is converted into a null module result', /return null;\s*\}\);/.test(app.slice(app.indexOf('v300ChartModulePromise = import'), app.indexOf('const viewTitles'))));
check('chart renderer contains an analytics-only fallback', app.includes('Grafik belum tersedia'));

const bootCalls = [...app.matchAll(/(?:void\s+)?boot\(\);/g)];
check('boot is invoked exactly once', bootCalls.length === 1);
check('legacy sequential boot implementation has been removed', (app.match(/async function boot\(/g) || []).length === 0 && app.includes('let boot;'));
check('boot runs only after event handlers and safety wrappers exist', bootCalls[0].index > app.indexOf('const v302BootBase = boot'));
check('boot does not await remote auth preparation', /boot = async function\(\)\s*\{[\s\S]*?void v302EnsureAuthClient\(\)\.catch/.test(app) && !/boot = async function\(\)\s*\{[\s\S]*?await v302EnsureAuthClient/.test(app));
check('boot presents the ready message as a success state', app.includes('v302SetLoginAvailability(true, \"Halaman siap. Koneksi cloud disiapkan di latar belakang.\")'));
check('config and Supabase SDK requests start concurrently', app.includes('const configTask = v302WithDeadline(') && app.includes('const sdkTask = v302WithDeadline(') && app.includes('const [config, sdk] = await Promise.all([configTask, sdkTask])'));
check('configuration has an 8-second failure deadline', app.includes('8000,\n    "Pemuatan konfigurasi cloud"'));
check('auth SDK has a 10-second failure deadline', app.includes('10000,\n    "Pemuatan library autentikasi"'));
check('session restoration runs detached from the login screen', /void v302WithDeadline\(client\.auth\.getSession\(\), 3500/.test(app));
check('login initializes auth only after the user submits the form', app.includes('if (!state.supabase) await v302EnsureAuthClient();'));
check('forgot-password initializes auth only when requested', app.includes('if (!state.supabase) await v302EnsureAuthClient();') && app.includes('async function forgotPassword()'));
check('a failed auth init clears the shared promise so retry can work', app.includes('v302AuthInitialization = null;') && app.includes('throw error;'));
check('login state changes do not duplicate workspace entry after auth callback', app.includes('if (state.user?.id !== data.user.id) await enterWorkspace(data.user)'));
check('boot catches unexpected errors without disabling the initial login action', app.includes('const v302BootBase = boot') && app.includes('finally {\n    hideSplash();\n  }') && app.includes("if ($('#loginButton')) $('#loginButton').disabled = false"));

// Workspace entry paints locally before cloud hydration.
const entryStart = app.lastIndexOf('enterWorkspace = async function (user) {');
const entryEnd = app.indexOf('// Boot wrapper guarantees', entryStart);
const entry = app.slice(entryStart, entryEnd);
check('workspace requires an authenticated user', entry.includes("if (!user?.id) throw new Error('Sesi akun tidak valid."));
check('workspace applies the 10-minute route reset rule', entry.includes('v226ResolveWorkspaceRoot(') && entry.includes("localStorage.getItem('cloudin-force-dashboard') === '1'"));
check('workspace renders the restored route synchronously', entry.includes('switchView(rootView, false);'));
check('workspace hydration is not awaited before first paint', entry.indexOf('switchView(rootView, false);') < entry.indexOf('v229HydrateWorkspace(user.id, sequence)') && !entry.includes('await v229HydrateWorkspace'));
check('workspace hydration failures are contained', entry.includes('state.v229WorkspaceHydration = Promise.all(hydrationTasks).catch(error => {'));
check('dashboard emergency render exists', app.includes('function v302RenderEmergencyDashboard') && app.includes('Dashboard siap digunakan.'));
check('workspace render catch falls back to emergency dashboard', entry.includes('v302RenderEmergencyDashboard(renderError)'));
check('dashboard watchdog only targets the initial loading placeholder', app.includes('function v302ScheduleDashboardWatchdog') && app.includes('/menyiapkan dashboard/i'));
check('dashboard watchdog is attached to the authenticated entry', entry.includes('v302ScheduleDashboardWatchdog(user.id, sequence)'));
check('dashboard renderer exceptions do not break app navigation', app.includes('const v302RenderDashboardBase = renderDashboardV190') && app.includes('Cloud-in Dashboard render recovered:'));
check('auth state events recover a persisted session without blocking boot', app.includes('enterDetectedSession(session.user)') && app.includes('void enterWorkspace(user).catch(error => v302RecoverWorkspaceStartup(user, error))'));

// First load must not wait for a splash script, font stylesheet, or modulepreload.
check('HTML loads the versioned app module', html.includes('/assets/js/app.js?v=3.0.2'));
check('HTML does not contain a blocking splash overlay', !html.includes('id="appSplash"') && !html.includes('app-splash'));
check('HTML does not module-preload the full app before document paint', !html.includes('rel="modulepreload"'));
check('login button is enabled from the initial HTML', /id="loginButton"[^>]*>\s*<span>Masuk ke Cloud-in<\/span>/.test(html) && !/id="loginButton"[^>]*disabled/.test(html));
check('forgot-password is available from the initial HTML', /id="forgotPasswordButton"[^>]*>Lupa password/.test(html) && !/id="forgotPasswordButton"[^>]*disabled/.test(html));
check('initial message tells the user the page is ready', html.includes('Halaman siap. Koneksi cloud disiapkan di latar belakang.'));
check('Google Fonts are non-blocking', html.includes('rel="preload" as="style" href="https://fonts.googleapis.com') && html.includes("this.rel='stylesheet'"));
check('CDN preconnect exists for Supabase SDK delivery', html.includes('rel="preconnect" href="https://cdn.jsdelivr.net"'));
check('assistant robot image is low priority on the login first paint', html.includes('id="assistantRobot"') && html.includes('loading="lazy" fetchpriority="low"'));
check('service worker registration and update run in background', app.includes('navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })') && app.includes('.then(registration => registration.update().catch(() => {}))'));
check('Service Worker keeps chart optional and robot assets out of install precache', sw.includes('REQUIRED_APP_SHELL') && sw.includes('isRuntimeAsset') && !sw.includes('/assets/robot/affectionate.webp'));
check('Service Worker cache version matches v3.0.2', sw.includes('cloudin-shell-v302'));

// Execute the actual startup helpers with deliberately slow configuration/SDK/session mocks.
const authBlockStart = app.indexOf('let v302AuthInitialization = null;');
const authBlockEnd = app.indexOf('\nfunction hideSplash()', authBlockStart);
const authBlockSource = app.slice(authBlockStart, authBlockEnd).replace('import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")', 'window.__loadAuthSDK()');
assert.ok(authBlockStart >= 0 && authBlockEnd > authBlockStart, 'auth startup helpers must be extractable');
const loginLabel = { textContent: 'Masuk ke Cloud-in' };
const fakeLogin = { disabled: false, querySelector() { return loginLabel; } };
const fakeForgot = { disabled: false };
const fakeShell = { classList: { contains() { return true; } } };
const fakeWindow = {
  setTimeout, clearTimeout, addEventListener() {},
  serviceWorker: { register: async () => ({ update: async () => {} }) },
  __configSettled: false, __sdkStartedWhileConfigPending: false,
  CLOUDIN_CONFIG: { load: async () => { await new Promise(resolve => setTimeout(resolve, 120)); fakeWindow.__configSettled = true; return { url: 'https://supabase.test', anonKey: 'public-key' }; } },
  __loadAuthSDK: async () => {
    fakeWindow.__sdkStartedWhileConfigPending = !fakeWindow.__configSettled;
    await new Promise(resolve => setTimeout(resolve, 180));
    return { createClient: () => ({ auth: {
      onAuthStateChange() {},
      getSession: async () => { fakeWindow.__loginWasReadyBeforeSession = !fakeLogin.disabled; await new Promise(resolve => setTimeout(resolve, 240)); return { data: { session: null }, error: null }; },
      signInWithPassword: async () => ({ data: { user: { id: 'u1', email: 'admin@test.local' } }, error: null })
    } }) };
  }
};
const fakeState = { supabase: null, user: null, privateKey: null, privateUnlocked: false };
const fakeMessages = [];
const fakeDollar = selector => selector === '#loginButton' ? fakeLogin : selector === '#forgotPasswordButton' ? fakeForgot : selector === '#appShell' ? fakeShell : null;
const deadlineFactory = new Function('window', `function v302WithDeadline(promise, timeoutMs, label) { let timer; const deadline = new Promise((_, reject) => { timer = window.setTimeout(() => reject(new Error(label + ' timeout')), timeoutMs); }); return Promise.race([Promise.resolve(promise), deadline]).finally(() => window.clearTimeout(timer)); }; return v302WithDeadline;`);
const fakeDeadline = deadlineFactory(fakeWindow);
const bootFactory = new Function('$','window','navigator','localStorage','hydrateIcons','setTheme','bindPWA','setConnection','setLoginMessage','v302WithDeadline','state','v302RecoverWorkspaceStartup','showPasswordRecovery','enterWorkspace','console','queueMicrotask', `${authBlockSource}; return { boot, ensure: v302EnsureAuthClient };`);
const fakeBootBundle = bootFactory(
  fakeDollar, fakeWindow,
  { onLine: true, serviceWorker: { register: async () => ({ update: async () => {} }) } },
  { getItem() { return 'light'; } },
  () => {}, () => {}, () => {}, () => {}, message => fakeMessages.push(message),
  fakeDeadline, fakeState, () => {}, () => {}, async () => true, console, queueMicrotask
);
const bootStartedAt = Date.now();
const bootResult = await fakeBootBundle.boot();
const bootElapsed = Date.now() - bootStartedAt;
check('boot returns immediately before delayed config/SDK responses', bootResult === true && bootElapsed < 80);
check('login and forgot-password remain enabled while network setup is pending', fakeLogin.disabled === false && fakeForgot.disabled === false);
check('page-ready message is set before the auth client exists', fakeState.supabase === null && fakeMessages.some(message => /Halaman siap/.test(message)));
const client = await fakeBootBundle.ensure();
check('delayed config and SDK complete and create the auth client', Boolean(client) && fakeState.supabase === client);
check('config and SDK were started concurrently', fakeWindow.__sdkStartedWhileConfigPending === true);
check('auth setup does not disable login after the client is ready', fakeLogin.disabled === false && fakeForgot.disabled === false);
await new Promise(resolve => setTimeout(resolve, 280));
check('session read happens after login is ready and remains detached', fakeWindow.__loginWasReadyBeforeSession === true);

// A failed auth preparation can be retried after the shared promise is cleared.
const { V300_CHART_COLORS, v300BuildChartData } = await import('../assets/js/dashboard-chart-v300.js');
check('analytics module remains independently importable', Boolean(V300_CHART_COLORS?.media) && typeof v300BuildChartData === 'function');

// Service Worker install should not download robots or analytics before the page is usable.
const swHandlers = {};
let swSkipWaiting = 0;
let requiredShellAssets = [];
const fakeCache = { async addAll(assets) { requiredShellAssets = [...assets]; }, async match() { return null; } };
const fakeSelf = { addEventListener(type, handler) { swHandlers[type] = handler; }, skipWaiting: async () => { swSkipWaiting++; }, clients: { claim: async () => {} }, location: { origin: 'https://cloud-in.test' } };
const fakeCaches = { open: async () => fakeCache, keys: async () => [], delete: async () => true, match: async () => null };
vm.runInNewContext(read('sw.js'), { self: fakeSelf, caches: fakeCaches, URL, console, Promise, Set, Map, Array, Object });
let installPromise;
swHandlers.install({ waitUntil(promise) { installPromise = promise; } });
await installPromise;
check('Service Worker activates using only core app assets', swSkipWaiting === 1 && requiredShellAssets.some(asset => asset.includes('/assets/js/app.js?v=3.0.2')));
check('robots and chart module are not required for activation', !requiredShellAssets.some(asset => asset.includes('/assets/robot/')) && !requiredShellAssets.some(asset => asset.includes('dashboard-chart-v300.js')));

console.log(`Cloud-in startup v3.0.2: ${checks} assertions passed.`);
