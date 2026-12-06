import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('assets/js/app.js');
const html = read('index.html');
const sw = read('sw.js');
let checks = 0;
function check(name, condition) {
  assert.ok(condition, name);
  checks++;
}

// A static ES-module dependency would prevent all of app.js from evaluating on 404/offline.
check('analytics is not a fatal static dependency', !/^\s*import\s+\{[^\n]+\}\s+from\s+['"]\.\/dashboard-chart-v300\.js/m.test(app));
check('analytics module is loaded through a handled dynamic import', app.includes("import('./dashboard-chart-v300.js?v=3.0.1')") && app.includes(".catch(error => {") && app.includes("state.v300ChartModuleStatus = 'unavailable'"));
check('analytics import failure resolves to null instead of rejecting app startup', /return null;\s*\}\);/.test(app.slice(app.indexOf("v300ChartModulePromise = import"), app.indexOf('const viewTitles'))));
check('chart renderer waits for module readiness and has a local fallback', app.includes('if (!v300ChartModuleReady)') && app.includes('Grafik belum tersedia'));
check('chart data loader exits safely until its helper module is ready', /if \(!v300ChartModuleReady\) \{[\s\S]{0,260}return;\s*\}/.test(app));

// The actual boot entry is deliberately the final executable statement in app.js.
const bootCalls = [...app.matchAll(/(?:void\s+)?boot\(\);/g)];
check('boot is invoked exactly once', bootCalls.length === 1);
check('boot is invoked after final workspace and safety wrappers', bootCalls[0].index > app.indexOf('enterWorkspace = async function (user)') && bootCalls[0].index > app.indexOf('const v301BootBase = boot'));
check('config endpoint load has a finite deadline', app.includes('v301WithDeadline(window.CLOUDIN_CONFIG.load(), 8000'));
check('Supabase client module load has a finite deadline', app.includes('v301WithDeadline(import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"), 10000'));
check('session restoration has a finite deadline', app.includes("v301WithDeadline(state.supabase.auth.getSession(), 12000"));
check('boot failure is caught and splash dismissal is guaranteed', app.includes('const v301BootBase = boot') && app.includes('finally {\n    hideSplash();\n  }'));

// Workspace entry must not wait for legacy wrappers or cloud hydration before first paint.
const entryStart = app.lastIndexOf('enterWorkspace = async function (user) {');
const entryEnd = app.indexOf('// Boot wrapper guarantees', entryStart);
const entry = app.slice(entryStart, entryEnd);
check('final entry validates authenticated user before exposing workspace', entry.includes("if (!user?.id) throw new Error('Sesi akun tidak valid."));
check('final entry resolves the 10-minute route policy', entry.includes('v226ResolveWorkspaceRoot(') && entry.includes("localStorage.getItem('cloudin-force-dashboard') === '1'"));
check('final entry renders the selected route synchronously without network loads', entry.includes('switchView(rootView, false);'));
check('first paint is independent of background workspace hydration', entry.indexOf('switchView(rootView, false);') < entry.indexOf('v229HydrateWorkspace(user.id, sequence)') && !entry.includes('await v229HydrateWorkspace'));
check('cloud hydration remains detached and has a rejection handler', entry.includes('state.v229WorkspaceHydration = Promise.all(hydrationTasks).catch(error => {'));
check('renderer failures are converted to a usable Dashboard', app.includes('function v301RenderEmergencyDashboard') && app.includes('Dashboard siap digunakan.'));
check('workspace entry has an independent render fallback', entry.includes('v301RenderEmergencyDashboard(renderError)'));
check('watchdog only replaces the exact initial Dashboard placeholder', app.includes('function v301ScheduleDashboardWatchdog') && app.includes('/menyiapkan dashboard/i') && app.includes('root.querySelector(\'.loading-state\')'));
check('watchdog is scheduled for the authenticated Dashboard route', entry.includes('v301ScheduleDashboardWatchdog(user.id, sequence)'));
check('global Dashboard renderer catches analytics/render exceptions', app.includes('const v301RenderDashboardBase = renderDashboardV190') && app.includes('Cloud-in Dashboard render recovered:'));
check('session callback entry failures route into Dashboard recovery', app.includes('enterWorkspace(session.user).catch(error => v301RecoverWorkspaceStartup(session.user, error))'));

// Cache/version wiring must point to the same optional module and app version.
check('HTML loads the versioned app module', html.includes('/assets/js/app.js?v=3.0.1'));
check('service worker declares analytics as an optional shell asset', sw.includes('OPTIONAL_SHELL_ASSETS') && sw.includes('/assets/js/dashboard-chart-v300.js?v=3.0.1') && sw.includes('REQUIRED_APP_SHELL'));
check('service worker installs core shell before attempting optional analytics cache', sw.indexOf('cache.addAll(REQUIRED_APP_SHELL)') < sw.indexOf('cache.add(asset)') && sw.includes('catch (error)'));
check('service worker shell cache is versioned for this fix', sw.includes('cloudin-shell-v301'));
check('boot checks for the latest Service Worker script without the browser HTTP cache', app.includes('navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })') && app.includes('registration.update().catch(() => {})'));
check('initial HTML still has a valid non-JS dashboard placeholder for watchdog detection', html.includes('Menyiapkan dashboard...'));

// Execute the real deadline helper in isolation: it must resolve normal work and reject hung work.
const functionMatch = app.match(/function v301WithDeadline\(promise, timeoutMs, label\) \{[\s\S]*?\n\}/);
assert.ok(functionMatch, 'deadline helper must exist');
const deadlineFactory = new Function('window', `${functionMatch[0]}; return v301WithDeadline;`);
const helper = deadlineFactory({ setTimeout, clearTimeout });
const good = await helper(Promise.resolve('ok'), 50, 'test');
check('deadline helper preserves successful work', good === 'ok');
let timeoutObserved = false;
try { await helper(new Promise(() => {}), 15, 'simulasi Supabase macet'); }
catch (error) { timeoutObserved = /simulasi Supabase macet/.test(error.message); }
check('deadline helper releases a permanently pending request', timeoutObserved);


// Execute the real Service Worker install handler with a deliberately missing optional chart.
const swHandlers = {};
let swSkipWaiting = 0;
let requiredShellAssets = [];
let optionalAttempted = [];
const fakeCache = {
  async addAll(assets) { requiredShellAssets = [...assets]; },
  async add(asset) { optionalAttempted.push(asset); throw new Error('synthetic chart 404'); }
};
const fakeSelf = {
  addEventListener(type, handler) { swHandlers[type] = handler; },
  skipWaiting: async () => { swSkipWaiting++; },
  clients: { claim: async () => {} },
  location: { origin: 'https://cloud-in.test' }
};
const fakeCaches = {
  open: async () => fakeCache,
  keys: async () => [],
  delete: async () => true,
  match: async () => null
};
vm.runInNewContext(read('sw.js'), {
  self: fakeSelf, caches: fakeCaches, URL, console,
  Promise, Set, Map, Array, Object
});
let installPromise;
swHandlers.install({ waitUntil(promise) { installPromise = promise; } });
await installPromise;
check('service worker activation survives a missing optional analytics asset', swSkipWaiting === 1 && optionalAttempted.some(asset => asset.includes('dashboard-chart-v300.js')));
check('core app shell remains required when optional analytics caching fails', requiredShellAssets.some(asset => asset.includes('/assets/js/app.js?v=3.0.1')) && !requiredShellAssets.some(asset => asset.includes('dashboard-chart-v300.js')));

const { V300_CHART_COLORS, v300BuildChartData } = await import('../assets/js/dashboard-chart-v300.js');
check('analytics module remains independently importable', Boolean(V300_CHART_COLORS?.media) && typeof v300BuildChartData === 'function');

console.log(`Cloud-in startup v3.0.1: ${checks} assertions passed.`);
