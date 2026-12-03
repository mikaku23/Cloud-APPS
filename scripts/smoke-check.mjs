import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const exists = (name) => fs.existsSync(path.join(root, name));
const checks = [];
function check(name, condition) {
  assert.ok(condition, name);
  checks.push(name);
}

const requiredFiles = [
  'index.html','manifest.webmanifest','sw.js','vercel.json','.env.example','package.json',
  'assets/css/app.css','assets/js/app.js','assets/js/config.js',
  'assets/icons/cloudin-mark.svg','assets/icons/cloudin-192.png','assets/icons/cloudin-512.png',
  'api/router.js','api/_routes/_config.js','api/_routes/_purge-trash.js','supabase/schema.sql',
  'docs/DEPLOYMENT.md','docs/SECURITY.md','docs/USER-GUIDE.md','docs/HYBRID-STORAGE.md'
];
for (const file of requiredFiles) check(`required file: ${file}`, exists(file));

function walkJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walkJs(full) : (entry.isFile() && entry.name.endsWith('.js') ? [full] : []);
  });
}
const syntaxFiles = [
  ...['assets/js/app.js','assets/js/config.js','api/router.js','sw.js','scripts/smoke-check.mjs'],
  ...walkJs(path.join(root, 'api'))
];
for (const file of [...new Set(syntaxFiles)]) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, `syntax check failed: ${path.relative(root, file)}\n${result.stderr}`);
  checks.push(`syntax: ${path.relative(root, file)}`);
}

const html = read('index.html');
const js = read('assets/js/app.js');
const css = read('assets/css/app.css');
const sql = read('supabase/schema.sql');
const cron = read('api/_routes/_purge-trash.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const vercel = JSON.parse(read('vercel.json'));
const routerSource = read('api/router.js');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

check('static HTML IDs are unique', new Set(ids).size === ids.length);
check('Cloud-in login, loading screen, and PWA mount points exist', ['appSplash','loginScreen','appShell','contextMenuRoot','modalRoot'].every((id) => ids.includes(id)));
check('notes, gallery, storage, settings views and pinned filters exist', ['notesView','galleryView','storageView','settingsView','pinnedFilters','storageContent','settingsContent'].every((id) => ids.includes(id)));
check('five main dock menu targets exist', ['notes','pinned','create','gallery','more'].every((name) => html.includes(`data-menu="${name}"`)));
check('hold and drag interactions are implemented', js.includes('CLOUDIN_HOLD_DELAY = 470') && js.includes('pointermove') && js.includes('openNavigationMenu'));
check('media supports image and video types', html.includes('image/*') && html.includes('video/*') && /media_type in \('image',\s*'video'\)/.test(sql));
check('albums default to Foto and Video', js.includes('ensureDefaultAlbums') && js.includes('"Foto"') && js.includes('"Video"'));
check('daily stacks cap covers at three items', /rn\s*<=\s*3/.test(sql) && js.includes('slice(0, 3)'));
check('mass download uses JSZip', js.includes('jszip@3.10.1') && js.includes('downloadMediaSelection'));
check('Private Vault encrypts in browser', js.includes('AES-GCM') && js.includes('PBKDF2') && js.includes('310000'));
check('archive and trash render notes, media, and album sections with media stack actions', js.includes('renderMixedState') && js.includes('mixed-grid') && js.includes('context-day-archive') && js.includes('context-day-trash'));
check('storage and connection settings exist', js.includes('renderStorage') && js.includes('renderSettings') && js.includes('refreshStorageStats') && js.includes('testDatabaseConnection'));
check('Vercel API router and server modules are outside deployable API entrypoints', fs.existsSync(path.join(root, 'api/_lib/_http.js')) && fs.existsSync(path.join(root, 'api/_routes/google/drive/_connect.js')));
check('RLS enabled for all owner tables', ['notes','note_attachments','albums','photos','private_vault_settings'].every((table) => sql.includes(`alter table public.${table} enable row level security`)));
check('private Storage buckets and MIME support are configured', sql.includes("'cloud-media'") && sql.includes("'note-attachments'") && sql.includes('application/octet-stream'));
check('trash cleanup Cron exists with 30-day cutoff', vercel.crons.some((job) => job.path === '/api/purge-trash') && /30\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(cron));
check('Cron protects service-role usage with CRON_SECRET', cron.includes('CRON_SECRET') && cron.includes('SUPABASE_SERVICE_ROLE_KEY') && cron.toLowerCase().includes('authorization'));
check('all API paths rewrite to the single router function', vercel.rewrites?.some((rule) => rule.source === '/api/:path*' && rule.destination === '/api/router?__route=:path*'));
function apiCandidates(dir, relative = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    const rel = path.posix.join(relative, entry.name);
    return entry.isDirectory() ? apiCandidates(full, rel) : (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_') ? [rel] : []);
  });
}
check('Hobby deployment exposes only one API entrypoint', apiCandidates(path.join(root, 'api')).join(',') === 'router.js');
check('router retains the legacy API endpoint map and Cron endpoint', ['config','purge-trash','google/drive/access-token','google/drive/callback','google/drive/clear-metadata','google/drive/connect','google/drive/disconnect','google/drive/import','google/drive/status','google/photos/check-session','google/photos/complete-session','google/photos/create-session','storage/tigris/delete','storage/tigris/sign','storage/tigris/upload-url'].every((route) => routerSource.includes(`'${route}'`)));
check('Cron URL remains unchanged after API consolidation', vercel.crons.some((job) => job.path === '/api/purge-trash'));
check('server secrets are not embedded in browser files', !/SUPABASE_SERVICE_ROLE_KEY|CRON_SECRET/.test(html + js + read('assets/js/config.js')));
check('light/dark contrast rules exist', css.includes('html[data-theme="light"] .sidebar') && css.includes('html[data-theme="dark"] .sidebar'));
check('font family is standardized', css.includes('--font: "DM Sans"') && css.includes('button, input, textarea, select { font-family: var(--font)'));
check('PWA manifest declares Cloud-in and maskable icons', manifest.name.includes('Cloud-in') && manifest.icons.some((icon) => icon.src.includes('cloudin-512') && icon.purpose.includes('maskable')));

for (const [file, expected] of [['assets/icons/cloudin-192.png',192],['assets/icons/cloudin-512.png',512]]) {
  const png = fs.readFileSync(path.join(root,file));
  check(`${file} is ${expected}x${expected} PNG`, png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && png.readUInt32BE(16)===expected && png.readUInt32BE(20)===expected);
}

console.log(`Cloud-in checks passed: ${checks.length}`);
for (const item of checks) console.log(`  ✓ ${item}`);
console.log("Live Supabase Auth/RLS/Storage, device installation, and Vercel Cron execution still require the owner's deployed project credentials.");
