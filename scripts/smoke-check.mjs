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
  'api/config.js','api/purge-trash.js','supabase/schema.sql',
  'docs/DEPLOYMENT.md','docs/SECURITY.md','docs/USER-GUIDE.md'
];
for (const file of requiredFiles) check(`required file: ${file}`, exists(file));

for (const file of ['assets/js/app.js','assets/js/config.js','api/config.js','api/purge-trash.js','sw.js','scripts/smoke-check.mjs']) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  assert.equal(result.status, 0, `syntax check failed: ${file}\n${result.stderr}`);
  checks.push(`syntax: ${file}`);
}

const html = read('index.html');
const js = read('assets/js/app.js');
const css = read('assets/css/app.css');
const sql = read('supabase/schema.sql');
const cron = read('api/purge-trash.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const vercel = JSON.parse(read('vercel.json'));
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
check('RLS enabled for all owner tables', ['notes','note_attachments','albums','photos','private_vault_settings'].every((table) => sql.includes(`alter table public.${table} enable row level security`)));
check('private Storage buckets and MIME support are configured', sql.includes("'cloud-media'") && sql.includes("'note-attachments'") && sql.includes('application/octet-stream'));
check('trash cleanup Cron exists with 30-day cutoff', vercel.crons.some((job) => job.path === '/api/purge-trash') && /30\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(cron));
check('Cron protects cleanup endpoint with CRON_SECRET', cron.includes('CRON_SECRET') && cron.toLowerCase().includes('authorization'));
check('Cron accepts modern Supabase Secret key', cron.includes('SUPABASE_SECRET_KEY') && cron.includes('sb_secret_'));
check('Cron retains fallback for legacy service_role variable', cron.includes('SUPABASE_SERVICE_ROLE_KEY'));
check('modern sb_secret key is sent through apikey without Bearer JWT header', /key\.startsWith\('sb_secret_'\)[\s\S]*?return \{ apikey: key, \.\.\.authHeaders/.test(cron));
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
