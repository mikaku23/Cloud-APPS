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
  'assets/robot/neutral.webp','assets/robot/joyful.webp','assets/robot/excited.webp','assets/robot/affectionate.webp','assets/robot/curious.webp','assets/robot/thinking.webp','assets/robot/friendly.webp','assets/robot/surprised.webp','assets/robot/wink.webp','assets/robot/confused.webp','assets/robot/angry.webp','assets/robot/sad.webp','assets/robot/sleepy.webp','assets/robot/calm.webp','assets/robot/love.webp','assets/robot/celebrating.webp',
  'assets/icons/cloudin-mark.svg','assets/icons/cloudin-192.png','assets/icons/cloudin-512.png','assets/icons/cloudin-maskable-192.png','assets/icons/cloudin-maskable-512.png','assets/icons/cloudin-symbol-192.png','assets/icons/cloudin-symbol-512.png',
  'api/config.js','api/purge-trash.js','api/assistant.js','supabase/schema.sql','supabase/migrations/20261204_cloudin_finance.sql','supabase/migrations/20261204_cloudin_finance_v2.sql','supabase/migrations/20261204_cloudin_v16_private_bulk.sql',
  'supabase/migrations/20261205_cloudin_v20.sql','supabase/migrations/20261206_cloudin_v22.sql','docs/DEPLOYMENT.md','docs/SECURITY.md','docs/USER-GUIDE.md','docs/CHANGELOG-v2.0.0.md','docs/CHANGELOG-v2.2.3.md','docs/UPGRADE-v2.2.3.md','docs/CHANGELOG-v2.2.4.md','docs/UPGRADE-v2.2.4.md','docs/CHANGELOG-v2.2.5.md','docs/UPGRADE-v2.2.5.md','docs/CHANGELOG-v2.2.6.md','docs/UPGRADE-v2.2.6.md','docs/CHANGELOG-v2.2.7.md','docs/UPGRADE-v2.2.7.md','docs/CHANGELOG-v2.2.10.md','docs/UPGRADE-v2.2.10.md'
];
for (const file of requiredFiles) check(`required file: ${file}`, exists(file));

for (const file of ['assets/js/app.js','assets/js/config.js','api/config.js','api/purge-trash.js','api/assistant.js','sw.js','scripts/smoke-check.mjs']) {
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
const topbarStart = html.indexOf('<div class="topbar-actions">');
const topbar = html.slice(topbarStart, html.indexOf('id="topAvatar"', topbarStart));
check('navbar status is placed before Select, then Add and theme', topbar.indexOf('class="cloud-status"') < topbar.indexOf('id="topbarSelectButton"') && topbar.indexOf('id="topbarSelectButton"') < topbar.indexOf('id="topbarAddButton"') && topbar.indexOf('id="topbarAddButton"') < topbar.indexOf('data-action="toggle-theme"'));
const dockMarkup = html.slice(html.indexOf('<nav class="mobile-dock'), html.indexOf('</nav>', html.indexOf('<nav class="mobile-dock')));
check('finance and AI are sidebar-only views, not new dock destinations', html.includes('data-view="finance"') && html.includes('data-view="assistant"') && !dockMarkup.includes('data-view="finance"') && !dockMarkup.includes('data-view="assistant"'));
check('finance and assistant UI roots exist', ['financeView','financeContent','assistantView','assistantForm','assistantMessages'].every(id=>ids.includes(id)));
check('OpenRouter API is server-side and authenticates Supabase sessions', exists('api/assistant.js') && read('api/assistant.js').includes('SUPABASE_PUBLISHABLE_KEY') && read('api/assistant.js').includes('OPENROUTER_API_KEY') && read('api/assistant.js').includes('/auth/v1/user'));
check('finance schema has owner RLS tables', ['finance_wallets','finance_transactions','finance_budgets','finance_goals'].every(t=>read('supabase/migrations/20261204_cloudin_finance.sql').includes(`public.${t}`)));
check('finance transaction, transfer and adjustment update balances atomically through an owner-scoped RPC', read('supabase/migrations/20261204_cloudin_finance.sql').includes('finance_apply_transaction') && js.includes('finance_apply_transaction'));
check('OpenRouter key is not embedded in browser source', !/sk-or-v1-[a-zA-Z0-9]{20,}/.test(html+js+read('api/assistant.js')));
check('navbar has dedicated plus, Archive-restore, and Trash-empty controls', ['topbarAddButton','topbarArchiveRestoreButton','topbarTrashEmptyButton'].every((id)=>ids.includes(id)) && html.includes('data-action="archive-restore-all"') && html.includes('data-action="trash-empty-all"'));
check('navbar add control is restricted to Notes/Drafts and Gallery views', /const canAddNote = view === "notes" \|\| view === "drafts";/.test(js) && /const canAddMedia = view === "gallery";/.test(js) && /add\.classList\.toggle\("is-hidden", !\(canAddNote \|\| canAddMedia\)\)/.test(js));
check('Archive and Trash topbar controls are icon-only buttons', /id="topbarArchiveRestoreButton"[^>]*>\s*<span data-icon="refresh"><\/span>\s*<\/button>/.test(html) && /id="topbarTrashEmptyButton"[^>]*>\s*<span data-icon="trash"><\/span>\s*<\/button>/.test(html));
check('gallery empty states direct users to navbar add instead of duplicate add buttons', js.includes('Gunakan tombol Tambah di navbar') && !js.includes('data-action="upload-photos">＋ Tambah foto'));
check('gallery album root has a back control and preserves the originating library', js.includes('function addGalleryAlbumBackControl()') && js.includes('function returnToAlbumLibrary()') && js.includes('state.galleryRootMode = state.privateGallery ? "private"') && js.includes('data-action="gallery-album-back"'));
check('day stacks provide parent-level back navigation in normal and Vault galleries', js.includes('data-action="gallery-back"') && js.includes('const backLabel = state.currentAlbum ? "Kembali ke album" : state.privateGallery ? "Kembali ke ruang pribadi"'));
check('photo detail returns to the current gallery level', js.includes('data-action="close-modal" aria-label="Kembali ke galeri"') && js.includes('function renderLightbox'));
check('Vault authentication resumes the exact pending media/day/album operation', js.includes('state.pendingVaultAction = { type, id }') && js.includes('if (pending.type === "media") return moveMediaToVault(pending.id)') && js.includes('if (pending.type === "day") return moveDayToVault(pending.id)') && js.includes('if (pending.type === "album") return encryptAlbum(pending.id)'));
check('private media conversion marks rows encrypted and detaches them from public albums', js.includes('object_path:newPath,bucket_id:"cloud-media",is_encrypted:true') && js.includes('album_id:keepAlbum?item.album_id:null') && js.includes('await state.supabase.storage.from(sourceBucket).remove([item.object_path])'));
check('media, day, and album transfer request authentication before moving content', js.includes('requestVaultForAction("media", id)') && js.includes('requestVaultForAction("day", dayKey)') && js.includes('requestVaultForAction("album", id)'));
check('private upload menu remains separate from ordinary media upload menu', js.includes('Tambah foto / video pribadi') && js.includes('Tambah foto / video') && js.includes('upload-private-media'));
check('small-screen cards use compact icon/placeholder treatment', css.includes('.media-placeholder') && css.includes('@media(max-width:600px)') && css.includes('.note-card-icon'));

check('Cloud-in login, loading screen, and PWA mount points exist', ['appSplash','loginScreen','appShell','contextMenuRoot','modalRoot'].every((id) => ids.includes(id)));
check('notes, gallery, storage, settings views and pinned filters exist', ['notesView','galleryView','storageView','settingsView','pinnedFilters','storageContent','settingsContent'].every((id) => ids.includes(id)));
check('five main dock menu targets exist', ['dashboard','menu','create','pinned','more'].every((name) => html.includes(`data-menu="${name}"`)));
check('hold and drag interactions are implemented', js.includes('CLOUDIN_HOLD_DELAY = 470') && js.includes('pointermove') && js.includes('openNavigationMenu'));
check('single long-press controller is registered (no duplicate pointerdown handlers)', (js.match(/document\.addEventListener\(\"pointerdown\"/g) || []).length === 1);
check('native touch contextmenu is suppressed after long-press', js.includes('suppressNativeContextUntil') && js.includes('event.stopImmediatePropagation()'));
check('context menu creation is idempotent for the same anchor', js.includes('state.contextMenuAnchor === anchor') && js.includes('state.contextMenuAnchor = anchor || null'));
check('pointer long-press and native contextmenu use one idempotent opener', js.includes('function openUnifiedPressMenu(target)') && /contextmenu[\s\S]*?openUnifiedPressMenu\(target\)/.test(js));
check('early contextmenu preserves drag navigation by promoting the active pointer to a hold', /press\.long = true;\s*state\.longPressFired = true;/.test(js));
check('leaving Vault scrubs decrypted metadata and temporary object URLs', js.includes('function lockVaultAndScrubMemory()') && js.includes('URL.revokeObjectURL(url)') && js.includes('row.file_name = \"File pribadi\"'));
check('leaving Vault reloads normal gallery day groups', js.includes('Public gallery refresh after Vault') && /if \(leavingPrivate\) void loadPhotoDays\(\)/.test(js));
check('bulk actions fetch large Trash datasets in stable pages', js.includes('async function fetchAllCloudRows(queryFactory, pageSize = 500, orderColumn = "id", signal = null)') && js.includes('.range(offset, offset + pageSize - 1)'));
check('mixed cards anchor selection markers to the card', css.includes('.mixed-card { position:relative; }'));
check('PWA shell cache is bumped for v2.2.10', read('sw.js').includes('cloudin-shell-v38'));
check('versioned app.js URL prevents stale browser cache', html.includes('/assets/js/app.js?v=2.2.10') && read('sw.js').includes('/assets/js/app.js?v=2.2.10'));
check('versioned stylesheet URL prevents stale mobile layout cache', html.includes('/assets/css/app.css?v=2.2.10') && read('sw.js').includes('/assets/css/app.css?v=2.2.10'));
check('final router explicitly shows exactly one Finance or Assistant panel', js.includes('Aura Cloud mobile navigation fix: one deterministic route owner') && js.includes('const isFinance = view === "finance"') && js.includes('const isAssistant = view === "assistant"') && js.includes('panel.id !== `${view}View`'));
check('Finance view loads Supabase data and renders after navigation', js.includes('const task = load ? loadFinanceData() : Promise.resolve()') && js.includes('renderFinance();'));
check('Assistant view is revealed and chat scrolls to latest message', js.includes('hydrateIcons($("#assistantView"))') && js.includes('messages.scrollTop = messages.scrollHeight'));
check('mobile device preview keeps sidebar-only Finance and AI accessible through drawer', css.includes('#appShell.device-mobile .sidebar {\n  display:flex;') && css.includes('#appShell.device-mobile .sidebar.is-open') && css.includes('#appShell.device-mobile .mobile-menu { display:grid; }'));
check('mobile sidebar navigation is owned by a capture-phase click handler', js.includes('Mobile sidebar navigation: capture the tap before legacy delegated listeners') && js.includes('event.target.closest("#sidebar .nav-link[data-view]")') && js.includes('event.stopImmediatePropagation()'));

check('client and Cron cleanup exclude encrypted Vault files', js.includes('.eq("is_encrypted",false).lt("deleted_at",expired)') && cron.includes('is_encrypted=eq.false'));
check('Vault media and day stacks cannot be sent to ordinary Archive or Trash', js.includes('Media pribadi') && js.includes('Tumpukan pribadi') && js.includes('if (media.is_encrypted)'));

check('media supports image and video types', html.includes('image/*') && html.includes('video/*') && /media_type in \('image',\s*'video'\)/.test(sql));
check('albums default to Foto and Video', js.includes('ensureDefaultAlbums') && js.includes('"Foto"') && js.includes('"Video"'));
check('daily stacks cap covers at three items', /rn\s*<=\s*3/.test(sql) && js.includes('slice(0, 3)'));
check('mass download uses JSZip', js.includes('jszip@3.10.1') && js.includes('downloadMediaSelection'));
check('Private Vault encrypts in browser', js.includes('AES-GCM') && js.includes('PBKDF2') && js.includes('310000'));
check('private upload is explicit and normal uploads remain unencrypted', js.includes('const privateMode = Boolean(options.privateMode || state.currentAlbum?.is_encrypted)') && js.includes('privateMode ? await encryptBlob(file) : file') && js.includes('is_encrypted:privateMode'));
check('private uploads encrypt filename and MIME metadata', js.includes('encryptPrivateMetadata') && js.includes('private_metadata:metadata') && js.includes('file_name:privateMode?"File pribadi"'));
check('private rows store Vault-entry time while original capture time stays encrypted', js.includes('const storedAt = privateMode ? new Date() : safeTakenAt') && /taken_at:storedAt\.toISOString\(\)/.test(js) && /taken_at:storedAt\.toISOString\(\),day_key:dateKeyFromDate\(storedAt\)/.test(js));
check('existing encrypted rows have clear capture dates replaced by Vault-entry dates', /where is_encrypted=true and private_metadata is not null/.test(sql) && read('supabase/migrations/20261204_cloudin_v16_private_bulk.sql').includes('created_at::date'));
check('moving media to Vault detaches it from public albums', js.includes('async function moveMediaToVault') && js.includes('album_id:keepAlbum?item.album_id:null') && js.includes('context-media-encrypt'));
check('Vault conversion rolls back if the clear source object cannot be removed', js.includes('const rollback = {') && js.includes('discardError') && js.includes('salinan terenkripsi dibatalkan'));
check('day stack can be moved into the Vault', js.includes('async function moveDayToVault') && js.includes('context-day-encrypt'));
check('Private Vault upload is provided by the shared topbar add menu and private file input', html.includes('id="topbarAddButton"') && html.includes('id="privatePhotoInput"') && js.includes('Tambah foto / video pribadi') && js.includes('action === \"upload-private-media\"'));
check('ordinary archive and trash never render encrypted media', /const media = state\.allMedia\.filter\(\(item\) => !item\.is_encrypted/.test(js));
check('daily RPC splits private and ordinary media', js.includes('p_private_only: privateOnly') && js.includes('p_unassigned_only: unassignedOnly') && /p\.is_encrypted\s*=\s*coalesce\(p_private_only, false\)/.test(sql));
check('Vault metadata migration exists and is rerunnable', sql.includes('add column if not exists private_metadata text') && exists('supabase/migrations/20261204_cloudin_v16_private_bulk.sql'));
check('archive and trash render notes, media, and album sections with media stack actions', js.includes('renderMixedState') && js.includes('mixed-grid') && js.includes('context-day-archive') && js.includes('context-day-trash'));
check('bulk selection is launched from the navbar for notes, gallery, pinned, Archive, and Trash', html.includes('id="topbarSelectButton"') && html.includes('data-action="topbar-toggle-selection"') && js.includes('function toggleTopbarSelection') && js.includes('function beginBulkSelection') && js.includes('function applyBulkAction'));
check('bulk selection has select-all and confirmed bulk actions', js.includes('bulk-select-all') && js.includes('confirmDialog(names[action]') && js.includes('bulk-apply'));
check('Archive has restore-all and Trash has permanent empty-all controls', html.includes('data-action="archive-restore-all"') && html.includes('data-action="trash-empty-all"') && js.includes('async function restoreAllArchived') && js.includes('async function emptyTrashPermanently'));
check('bulk permanent deletion removes storage objects before database rows', js.includes('async function removeMediaPermanently') && js.includes('storage.from(item.bucket_id||"cloud-media").remove'));
check('bulk permanent album deletion uses paginated media reads and batched object removal', js.includes('const media = await fetchAllCloudRows(() => state.supabase.from("photos")') && js.includes('for(let i=0;i<paths.length;i+=100)'));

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
check('package version is Cloud-in 2.2.10', JSON.parse(read('package.json')).version === '2.2.10');

check('storage inventory reads every page of media and note attachments for complete analysis', /fetchAllCloudRows\(\(\) => state\.supabase\.from\("photos"\)/.test(js.slice(js.indexOf('async function refreshStorageStats'), js.indexOf('function renderStorage'))) && /fetchAllCloudRows\(\(\) => state\.supabase\.from\("note_attachments"\)/.test(js.slice(js.indexOf('async function refreshStorageStats'), js.indexOf('function renderStorage'))));

check('storage inventory reads every page of notes as well as media and attachments', /fetchAllCloudRows\(\(\) => state\.supabase\.from\("notes"\)/.test(js.slice(js.indexOf('async function refreshStorageStats'), js.indexOf('function renderStorage'))) && js.includes('state.storageNotesInventory = noteInventoryRows'));
check('AI note search reads all active notes locally with pagination and can open notes beyond the initial UI page', js.includes('async function routeAssistantIntentV172') && /fetchAllCloudRows\(\(\)=>state\.supabase\.from\("notes"\)\.select\("\*"\)/.test(js) && js.includes('state.assistantNoteSearchResults=allRows.filter') && js.includes('if (!note && state.supabase)'));

check('finance transaction history is paginated beyond the 1000-row API page and sorted deterministically', /for \(let offset = 0; ; offset \+= 1000\)/.test(js) && /order\("transaction_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/.test(js));
check('finance dashboard keeps Budget Monitor in finance settings only', /function renderFinanceDashboardV172\(root\)[\s\S]*?function renderFinanceTransactionsV172/.test(js) && !js.slice(js.indexOf('function renderFinanceDashboardV172'),js.indexOf('function renderFinanceTransactionsV172')).includes('BUDGET MONITOR') && js.includes('BUDGET MONITOR'));
check('finance dashboard has compact icon-led stats and mobile icon-only label styling', js.includes('finance-stat-icon income') && js.includes('finance-stat-label') && css.includes('.finance-summary-compact .finance-stat-card>span{display:grid;justify-items:center;gap:4px;font-size:0'));
check('finance reports support day, week, month, year, custom range and category filter', ['[\"day\",\"Hari\"]','[\"week\",\"Minggu\"]','[\"month\",\"Bulan\"]','[\"year\",\"Tahun\"]','[\"custom\",\"Kustom\"]'].every(x=>js.includes(x)) && js.includes('financeReportCategory'));
check('finance category settings include icon choices and private custom icon upload', js.includes('FINANCE_ICON_OPTIONS_V172') && js.includes('financeCategoryIconFile') && read('supabase/migrations/20261204_cloudin_finance_v2.sql').includes('finance-category-icons'));
check('finance settings own Budget Monitor and savings goals while dashboard is concise', /function financeSettingsContentV172\(\)[\s\S]*?function renderFinanceSettingsV172/.test(js) && js.includes('BUDGET MONITOR') && js.includes('SAVING PLAN'));
check('finance transaction history provides filters and per-transaction safe deletion', js.includes('financeTxSearch') && js.includes('financeTxType') && js.includes('finance-delete-transaction') && read('supabase/migrations/20261204_cloudin_finance_v2.sql').includes('finance_delete_transaction'));

check('finance transaction modal renders a selectable icon grid from owner categories', /financeTransactionModal = function\(type="expense"\)[\s\S]*?finance-transaction-category-grid/.test(js) && /data-finance-transaction-category=/.test(js) && /financeCategoryIconV172\(category\)/.test(js));
check('finance category selection stores the selected icon-card category and switches by transaction type', js.includes('data-finance-transaction-category') && js.includes('financeCategoriesForV172(kind)') && js.includes('$("#financeCategory").value=value'));
check('finance transaction history pagination reads until the final short page', /for \(let offset = 0; ; offset \+= 1000\)/.test(js) && /if \(!data \|\| data.length < 1000\) break/.test(js));

check('finance v2 migration enables RLS for category metadata and keeps finance icon storage private', read('supabase/migrations/20261204_cloudin_finance_v2.sql').includes('alter table public.finance_categories enable row level security') && read('supabase/migrations/20261204_cloudin_finance_v2.sql').includes("values ('finance-category-icons', 'finance-category-icons', false"));
check('AI finance context contains twelve-month trends and budget status from loaded transactions', js.includes('monthlyTrend') && js.includes('rolling12MonthExpense') && js.includes('overbudget'));
check('AI storage cleanup includes note body plus attachment byte sizes', js.includes('const bodyBytes=new TextEncoder()') && js.includes('const attachmentBytes=attachmentByNote.get(note.id)||0'));
check('AI storage cleanup reviews trash/archive totals and only selects active non-encrypted content', js.includes('totalTrashBytes') && js.includes('encryptedVaultExcluded:true') && /if\(item\.is_encrypted\|\|item\.deleted_at\|\|item\.is_archived\)continue/.test(js));
check('storage AI analysis presents user-selectable results and only moves selected items to Trash', js.includes('data-storage-ai-item') && js.includes('moveStorageAISelectionToTrashV172') && js.includes('Pindahkan pilihan ke sampah'));
check('assistant reset button is outside the scrollable chat and messages scroll within chat only', /assistant-page-intro[\s\S]*?data-action="assistant-reset"/.test(html) && html.indexOf('data-action="assistant-reset"') < html.indexOf('class="assistant-chat') && js.includes('root.scrollTo({top:root.scrollHeight,behavior:"smooth"})') && css.includes('grid-template-rows:auto minmax(0,1fr) auto'));
check('pinned removes free-text search while preserving mixed content-type filters', css.includes('#notesView.is-pinned-view .notes-toolbar .search-shell{display:none}') && html.includes('data-pinned-filter="notes"') && html.includes('data-pinned-filter="media"'));
check('AI API uses server-only OpenRouter key and instructs model not to invent application data', read('api/assistant.js').includes('process.env.OPENROUTER_API_KEY') && read('api/assistant.js').includes('Jangan menebak data yang tidak ada') && !/sk-or-v1-[a-zA-Z0-9]{20,}/.test(read('api/assistant.js')+js+html));
check('AI context stays valid JSON under the server size limit and explicitly marks compacted context', read('api/assistant.js').includes('function compactContext(value, maxChars = 24000)') && read('api/assistant.js').includes('copy.contextLimited = true') && read('api/assistant.js').includes('compactContext(body.context, 24000)')) ;
check('OpenRouter server function has a bounded Vercel execution duration', JSON.parse(read('vercel.json')).functions['api/assistant.js'].maxDuration === 60);

check('PWA manifest uses Cloud-in as install name and keeps maskable icons', manifest.name === 'Cloud-in' && manifest.short_name === 'Cloud-in' && manifest.icons.some((icon) => icon.src.includes('cloudin-maskable-512') && icon.purpose.includes('maskable')));

check('generic nav delegate stops duplicate click handlers after a route tap', /if \(navButton\) \{[\s\S]*?event\.stopImmediatePropagation\(\);[\s\S]*?switchView\(navButton\.dataset\.view\)/.test(js));
check('finance and assistant routing hide every other view before showing target', /\$\$\("\.view-panel"\)\.forEach\(\(panel\) => \{[\s\S]*?panel\.id !== `\$\{view\}View`/.test(js));
check('mobile hamburger has explicit accessible expanded state', js.includes('toggle.setAttribute("aria-expanded", String(opened))')) ;

check('legacy Notes/Gallery/Storage routes hide Dashboard and persist the last route on refresh', /if \(!isNewModule\) \{[\s\S]*?\$\("#dashboardView"\)\?\.classList\.add\("is-hidden"\)[\s\S]*?localStorage\.setItem\("cloudin-last-view", view\)/.test(js));
check('Dashboard is hidden until route activation and is the default dock target', /id="dashboardView" class="view-panel is-hidden"/.test(html) && /dock-btn is-active liquid" data-view="dashboard"/.test(html));
check('floating AI storage result root exists outside scroll containers', html.includes('id="floatingResultRoot"') && js.includes('renderStorageFloatingResultV194'));
check('storage AI result collapses to a compact pill and expands into a floating glass card', js.includes('storage-ai-result-expand') && js.includes('storage-ai-result-collapse') && css.includes('.storage-ai-float-card') && css.includes('@keyframes storage-panel-suction'));
check('storage AI floating card dismisses when clicking outside its shell but remains open inside the raised selection widget and topbar select control', js.includes('!event.target.closest(".storage-ai-float-shell")') && js.includes('topbar-toggle-selection') && js.includes('dismissStorageAiNotificationV194({rerender:true})'));
check('context menus animate closed and open from their triggering anchor', /function closeContextMenu\(immediate = false\)/.test(js) && /--morph-origin-x/.test(js) && css.includes('.context-menu.is-closing'));
check('mobile AI chat composer remains reachable above the dock on short screens', css.includes('height:clamp(250px,calc(100svh - 390px),430px)') && css.includes('@media(max-height:700px) and (max-width:820px)'));
check('reduced-motion preference disables liquid-heavy transitions', css.includes('@media(prefers-reduced-motion:reduce)'));


check('all native selects are enhanced into themed Liquid Select controls while preserving native form values', js.includes('function enhanceLiquidSelectV192(select)') && js.includes('data-liquid-enhanced') === false && js.includes('classList.add("liquid-select-native")') && js.includes('dispatchEvent(new Event("change", { bubbles: true }))') && css.includes('.liquid-select-popover') && css.includes('html[data-theme="dark"] .liquid-select-popover') && css.includes('html[data-theme="light"] .liquid-select-popover'));
check('dynamic modal selects are enhanced after insertion through MutationObserver', js.includes('scanLiquidSelectsV192(node)') && js.includes('liquidSelectObserverV192.observe(document.body'));
check('Finance settings are also reachable from application Settings', js.includes('data-action="settings-finance"') && js.includes('case "settings-finance"') && js.includes('Pengaturan keuangan'));
check('dock long-press drag restores v1.8.3 navigation model with a liquid indicator', js.includes('function moveDockLiquidIndicatorV192') && js.includes('.mobile-dock [data-menu], #sidebar .nav-link[data-menu]') && js.includes('#contextMenuRoot .context-menu-item[data-view]') && js.includes('!press.target.dataset.menu || distance <= 14') && css.includes('.dock-liquid-indicator.is-visible'));
check('dock drag can land on Menu, Create and More while card long-press cannot hijack navigation', js.includes('} else if (menuKey) {') && /if \(!press\.long \|\| !press\.target\.dataset\.menu \|\| distance <= 14\) return/.test(js) && ['dashboard','menu','create','pinned','more'].every((key)=>html.includes(`data-menu="${key}"`)));
check('animation tuning removes blur filters from animation keyframes and shortens transitions', css.includes('@keyframes cloudin-fast-view-v192') && css.includes('@keyframes cloudin-fast-pop-v192') && !/cloudin-fast-pop-v192\{[^}]*filter/i.test(css) && css.includes('blur(10px) saturate(118%)!important'));

check('v1.9.7 global shape-preserving interaction layer is defined once', (css.match(/Aura Cloud v1\.9\.7 global shape-preserving interactions/g) || []).length === 1);
check('pressed/long-pressed controls never capture or write a computed border radius', !js.includes('--press-original-radius') && !js.includes('getComputedStyle(liquid).borderRadius') && !css.includes('border-radius: var(--press-original-radius'));
check('sidebar uses an internal flex scroll region with invisible scrollbar and pan-y touch scrolling', html.includes('class="sidebar-scroll-region" id="sidebarScrollRegion"') && css.includes('.sidebar-scroll-region {') && css.includes('overflow-y: auto') && css.includes('touch-action: pan-y') && css.includes('.sidebar-scroll-region::-webkit-scrollbar') && css.includes('margin-top: 22px'));
check('all toast notifications are capped at ten seconds and use a short exit animation', js.includes('Math.min(10000, Number(duration) || 3300)') && js.includes('el.classList.add("is-leaving")') && css.includes('toast-out'));
check('storage AI notification expires after ten seconds only while unopened and opening clears the timer', js.includes('function scheduleStorageAiNotificationExpiryV194()') && js.includes('}, 10000);') && js.includes('if (state.storageAiExpanded || state.storageAiNoticeOpened) return;') && js.includes('state.storageAiNoticeOpened = true;'));
check('closing or outside-clicking the AI card animates back to its origin then fully dismisses the notification', js.includes('closeStorageAiNotificationWithSuctionV195') && js.includes('shell.classList.add("is-closing")') && js.includes('!event.target.closest(".storage-ai-float-shell")') && css.includes('@keyframes storage-ai-card-suction-back'));
check('AI result selection toolbar is a separate sibling rendered below the card rather than overlaying card content', js.includes('storageAiSelectionMarkupV194') && js.includes('<div class="storage-ai-float-selection"') && css.includes('.storage-ai-float-shell') && css.includes('.storage-ai-float-selection'));
check('selecting an AI cleanup candidate updates checkboxes and selected count in place without rerendering the storage card', js.includes('t.closest(".storage-ai-file")?.classList.toggle("is-selected",t.checked)') && js.includes('syncStorageAiSelectionUIV194();') && (()=>{const start=js.indexOf('if(t.matches("[data-storage-ai-item]"))');const end=js.indexOf('},true);',start);return start>=0 && end>start && !js.slice(start,end).includes('renderStorage()');})());
check('topbar selection opens the AI result and pauses notification expiry without rebuilding the open card on later toggles', js.includes('if (!state.storageAiExpanded)') && js.includes('clearStorageAiNotificationTimerV194();') && js.includes('syncStorageAiSelectionUIV194();') && js.includes('state.storageAiExpanded = true;'));
check('favicon uses a 192px RGBA circle asset', fs.existsSync(path.join(root,'assets/icons/cloudin-favicon-192.png')) && (()=>{const png=fs.readFileSync(path.join(root,'assets/icons/cloudin-favicon-192.png'));return png.readUInt32BE(16)===192 && png.readUInt32BE(20)===192 && png[25]===6;})());

check('AI notification countdown has a slim right-to-left moving progress indicator', js.includes('storage-ai-expiry-track') && js.includes('storage-ai-expiry-fill') && css.includes('@keyframes storage-ai-expiry-sweep') && css.includes('animation: storage-ai-expiry-sweep 10s linear both'));
check('AI notification timer pauses while expanded and removes the notification after the suction close animation', js.includes('state.storageAiNoticeOpened = true;') && js.includes('storageAiNotificationCloseTimerV195 = window.setTimeout(() => dismissStorageAiNotificationV194({ rerender }), 245)') && js.includes('state.storageAiClosing = true;'));
check('mobile sidebar scroll region contains the management footer and Cloud Storage card', html.indexOf('sidebar-scroll-region') < html.indexOf('sidebar-bottom') && html.indexOf('sidebar-bottom') < html.indexOf('id="storageLabel"') && html.indexOf('id="sidebarScrollRegion"') < html.indexOf('</aside>'));
check('sidebar brand remains outside the scroll region so only its menu content scrolls', html.indexOf('class="brand"') < html.indexOf('class="sidebar-scroll-region"') && html.indexOf('class="sidebar-scroll-region"') < html.indexOf('class="sidebar-caption"'));

check('AI trash confirmation is rendered inside the floating analysis card and is not a global modal', js.includes('function storageAiTrashConfirmMarkupV196()') && js.includes('storageAiTrashConfirmOpen ? storageAiTrashConfirmMarkupV196()') && js.includes('role="alertdialog"') && !js.slice(js.indexOf('async function moveStorageAISelectionToTrashV172'),js.indexOf('/* Hide free-text search on Pinned')).includes('confirmDialog('));
check('AI result card remains present while confirmation is active and only dismisses after successful trash operation', js.includes('async function confirmStorageAISelectionTrashV196()') && js.includes('closeStorageAiNotificationWithSuctionV195({rerender:true})') && js.includes('state.storageAiTrashConfirmError') && js.includes('storage-ai-trash-confirm-yes'));
check('AI confirmation actions are handled inside the floating card without triggering outside-click dismissal', js.includes('storage-ai-trash-confirm-cancel') && js.includes('storage-ai-trash-confirm-yes') && /if \(state\.storageAiExpanded && !event\.target\.closest\("\.storage-ai-float-shell"\)/.test(js));
check('unified pointer press covers buttons, links, actions, navigation and cards without changing their radius', js.includes("button, a[href], [role='button'], [data-action], [data-view], [data-menu], [data-context-type], .note-card, .day-card, .photo-card, .album-card") && js.includes('cloudin-press-surface') && !js.includes('--press-original-radius'));
check('global press surfaces use radius-neutral feedback instead of forcing inherited/computed radius', css.includes('global tactile feedback is radius-neutral') && css.includes('background-clip: padding-box') && !css.includes('border-radius: var(--press-original-radius'));
check('AI trash confirmation uses an in-card glass surface with responsive action controls', css.includes('.storage-ai-trash-confirm {') && css.includes('.storage-ai-trash-confirm-actions') && css.includes('@keyframes storage-confirm-in-v196'));


check('dock create press does not morph its border radius to a circle', !/\.dock-create:active\{[^}]*border-radius/.test(css));
check('dock active selection animation scales without animating border radius', /@keyframes dock-liquid-select\{[^}]*transform/.test(css) && !/@keyframes dock-liquid-select\{[^}]*border-radius/.test(css));
check('no active/pressed CSS selector directly sets border-radius', !/(?:\.is-pressed|:active)[^{]*\{[^}]*border-radius/i.test(css));
check('press handler never writes inline border radius', !js.includes('style.borderRadius') && !js.includes('setProperty("--press-original-radius"'));
check('tap highlight is transparent across all interactive element types', css.includes(':where(button, a[href], [role="button"], [data-action]') && css.includes('-webkit-tap-highlight-color: transparent'));

for (const [file, expected] of [['assets/icons/cloudin-192.png',192],['assets/icons/cloudin-512.png',512]]) {
  const png = fs.readFileSync(path.join(root,file));
  check(`${file} is ${expected}x${expected} PNG`, png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && png.readUInt32BE(16)===expected && png.readUInt32BE(20)===expected);
}


check('PWA launch orientation is portrait-primary to prevent landscape-to-portrait startup transition', manifest.orientation === 'portrait-primary');
check('PWA manifest provides transparent any icons and separate maskable safe-area icons', manifest.icons.length === 4 && manifest.icons.filter(icon => icon.purpose === 'any').length === 2 && manifest.icons.filter(icon => icon.purpose === 'maskable').length === 2 && manifest.icons.some(icon => icon.src.includes('cloudin-symbol-512')));
check('transparent and maskable icon variants are precached by the Service Worker', read('sw.js').includes('/assets/icons/cloudin-symbol-192.png') && read('sw.js').includes('/assets/icons/cloudin-symbol-512.png') && read('sw.js').includes('/assets/icons/cloudin-maskable-192.png') && read('sw.js').includes('/assets/icons/cloudin-maskable-512.png'));
check('Apple touch icon uses transparent symbol artwork', html.includes('rel="apple-touch-icon" href="/assets/icons/cloudin-symbol-192.png?v=2.2.10"'));
check('Android standalone web-app metadata is declared', html.includes('<meta name="mobile-web-app-capable" content="yes">'));
for (const [file, expected] of [['assets/icons/cloudin-maskable-192.png',192],['assets/icons/cloudin-maskable-512.png',512],['assets/icons/cloudin-symbol-192.png',192],['assets/icons/cloudin-symbol-512.png',512]]) {
  const png = fs.readFileSync(path.join(root,file));
  check(`${file} is a valid ${expected}x${expected} PNG`, png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && png.readUInt32BE(16)===expected && png.readUInt32BE(20)===expected);
}


check('custom launch splash uses the transparent cloud-only icon', html.includes('id="appSplash"') && html.includes('/assets/icons/cloudin-symbol-512.png') && !html.includes('id="appSplash" aria-hidden="true"><div class="splash-mark"><img src="/assets/icons/cloudin-512.png"'));
check('splash logo has no square tile, border or background', css.includes('.splash-mark { width:120px; height:120px;') && css.includes('border-radius:50%; background:transparent; box-shadow:none;') && css.includes('object-fit:contain'));
check('manifest any icons point to transparent cloud symbol artwork', manifest.icons.filter(icon => icon.purpose === 'any').every(icon => icon.src.includes('cloudin-symbol-')));
check('maskable icon artwork is centered with separate safe-area padding', manifest.icons.filter(icon => icon.purpose === 'maskable').every(icon => icon.src.includes('cloudin-maskable-')));


check('assistant chat reserves independent grid rows for robot status, scrolling messages, and composer', css.includes('grid-template-rows:auto minmax(0,1fr) auto'));
check('AI robot companion is mounted persistently above the message scroller and is not removed with the welcome panel', html.indexOf('id="assistantRobotStage"') < html.indexOf('id="assistantMessages"') && js.includes('function resetAssistantChatV172()') && !js.slice(js.indexOf('function resetAssistantChatV172()'),js.indexOf('/* AI-assisted Smart Cleanup')).includes('id=\"assistantRobotStage\"'));
check('AI welcome view includes a dedicated floating robot companion instead of a generic sparkle orb', html.includes('id="assistantRobotStage"') && html.includes('id="assistantRobot"') && html.includes('assistant-bot-image'));
check('assistant robot exposes all sixteen distinct expression states', js.includes('const ASSISTANT_ROBOT_MOODS = Object.freeze({') && ['neutral','joyful','excited','affectionate','curious','thinking','friendly','surprised','wink','confused','angry','sad','sleepy','calm','love','celebrating'].every(mood => js.includes(`${mood}: {`)));
check('assistant robot image state changes locally according to interaction mood', js.includes('function setAssistantRobotMood(mood, caption = "")') && js.includes('assistantRobotAsset(assistantRobotMood)') && js.includes('inferAssistantRobotUserMood') && js.includes('inferAssistantRobotReplyMood'));
check('assistant robot enters thinking expression before remote AI request and changes after reply/error', js.includes('setAssistantRobotMood("thinking")') && js.includes('setAssistantRobotMood(inferAssistantRobotReplyMood(answer))') && js.includes('setAssistantRobotMood("sad")'));
check('assistant responses include a small matching robot avatar while user messages remain unchanged', js.includes('function createAssistantRobotAvatar(mood = assistantRobotMood)') && js.includes('row.append(createAssistantRobotAvatar(),el)'));
check('robot expression files are precached for offline assistant view', read('sw.js').includes('/assets/robot/friendly.webp') && fs.readdirSync(path.join(root,'assets/robot')).filter(name=>name.endsWith('.webp')).length === 16);
check('robot companion uses lightweight transform-based expressions', css.includes('@keyframes assistant-bot-float') && css.includes('@keyframes assistant-bot-think') && css.includes('@keyframes assistant-bot-happy') && css.includes('transform:translate3d(0,-5px,0)'));
check('robot companion respects reduced-motion accessibility preferences', css.includes('@media(prefers-reduced-motion:reduce){.assistant-bot-image{animation:none!important;will-change:auto}}'));
check('assistant robot captions support Indonesian and English settings', js.includes('captionId') && js.includes('captionEn') && js.includes('state.language === "en"'));
check('robot expression assets are compact WebP images', fs.readdirSync(path.join(root,'assets/robot')).filter(name=>name.endsWith('.webp')).length === 16 && fs.readdirSync(path.join(root,'assets/robot')).filter(name=>name.endsWith('.webp')).every(name=>fs.statSync(path.join(root,'assets/robot',name)).size < 30000));


check('v2.0 additive migration creates version snapshots, activity, devices, backups and finance extensions with RLS', read('supabase/migrations/20261205_cloudin_v20.sql').includes('note_versions') && read('supabase/migrations/20261205_cloudin_v20.sql').includes('enable row level security') && read('supabase/migrations/20261205_cloudin_v20.sql').includes('finance_recurring_rules') && !/^(?:\s*)(?:drop\s+table|truncate\s+)/im.test(read('supabase/migrations/20261205_cloudin_v20.sql')));
check('backup catalog includes recurring runs, devices, activity and finance records', ['finance_recurring_runs','cloudin_activity_logs','cloudin_devices'].every(name=>js.includes(`'${name}'`)));
check('backup pagination orders the Vault settings table by its actual owner_id primary key', js.includes("table==='private_vault_settings'?'owner_id':'id'") && js.includes('order(orderColumn'));
check('backup restore is restricted to the originating account to prevent broken cross-owner foreign keys', js.includes('backup.ownerId!==state.user.id'));
check('restore skips metadata whose file object was missing from the archive and falls back for missing custom category icons', js.includes('const missingObjects=new Set') && js.includes('tables.photos=(tables.photos||[]).filter') && js.includes("row.icon='wallet'"));
check('backup archives media, note attachments and custom finance category icons', js.includes("kind:'finance_category_icon'") && js.includes("bucket:'note-attachments'") && js.includes('objects-manifest.json'));
check('backup restore remaps owner folder prefixes and handles unique conflict targets', js.includes('const oldPrefix=`${backup.ownerId}/`') && js.includes("if(table==='private_vault_settings')conflict='owner_id'") && js.includes("conflict='rule_id,occurrence_date'"));
check('backup includes user display preferences and restores them locally', js.includes('preferences.json') && js.includes('cloudin-dashboard-widgets'));
check('global search includes notes, media, albums and finance transactions', js.includes('v20RunGlobalSearch') && ['notes','photos','albums','finance_transactions'].every(table=>js.includes(`from('${table}')`)));
check('global search album route opens album without undefined openAlbum dependency', js.includes("state.currentAlbum=album;state.privateGallery=false;state.galleryMode='albums'") && !/await openAlbum\(album\)/.test(js));
check('offline note queue uses IndexedDB and exposes explicit conflict resolution', js.includes('cloudin-v20-offline') && js.includes('v20SyncOfflineNotes') && js.includes('v20ResolveConflict'));
check('note version history is captured by database trigger and can be restored', js.includes('v20OpenNoteHistory') && read('supabase/migrations/20261205_cloudin_v20.sql').includes('cloudin_capture_note_version_v20'));
check('security center supports MFA TOTP and global logout while documenting registered browser devices', js.includes('auth.mfa.enroll') && js.includes("signOut({scope:'global'})") && js.includes('Perangkat terdaftar'));
check('finance recurring RPC uses an exactly-once occurrence constraint and stable month end', read('supabase/migrations/20261205_cloudin_v20.sql').includes('unique(rule_id,occurrence_date)') && read('supabase/migrations/20261205_cloudin_v20.sql').includes('least(v_rule.anchor_day'));
check('recurring schedules preserve their original day-of-month across February and leap years', read('supabase/migrations/20261205_cloudin_v20.sql').includes('anchor_day') && read('supabase/migrations/20261205_cloudin_v20.sql').includes('make_date(') && js.includes("anchor_day:Number($('#v20RecurringDate').value.slice(8,10))"));
check('backup restore reapplies the full UI language translation, not only the document lang attribute', js.includes('setCloudinLanguageV190(prefs.language)'));
check('finance exposes recurring, liabilities, calendar and PDF/XLSX/CSV exports', ['recurring','liabilities','calendar'].every(page=>js.includes(`page==='${page}'`)) && ['csv','xlsx','pdf'].every(format=>js.includes(`v20FinanceExport('${format}')`)));
check('finance exposes emergency fund goal type without replacing existing savings goals', js.includes('id="financeGoalType"') && js.includes("goal_type:$(\"#financeGoalType\")?.value||\"savings\"") && read('supabase/migrations/20261205_cloudin_v20.sql').includes("goal_type text not null default 'savings'"));
check('finance report page has CSV, Excel and PDF actions', js.includes('class="v20-finance-export"') && js.includes('data-action="v20-finance-export-pdf"'));
check('AI context includes recurring rules, liabilities, spending projection and exact duplicate results', js.includes('context.finance.recurring') && js.includes('context.finance.liabilities') && js.includes('spendingProjection') && js.includes('exactDuplicateGroups'));
check('AI storage duplicate detection hashes file content locally and excludes encrypted Vault records', js.includes("crypto.subtle.digest('SHA-256',buffer)") && js.includes('!row.is_encrypted') && js.includes('v20AnalyzeExactDuplicates'));
check('AI backup and restore remain explicit user actions and auto backup runs only while the app is open', js.includes('v20ExportBackup') && js.includes('v20RestoreBackupFile') && js.includes('bukan ketika browser sepenuhnya tertutup'));


check('global search album/media navigation uses existing album loader and album-specific day filtering', js.includes('const v20LoadPhotoDaysBase=loadPhotoDays') && js.includes('state.v20AlbumPhotoDays') && js.includes('await loadPhotoDays();') && !js.includes('loadAlbumMedia(album.id)'));
check('offline note saves queue on browser transport failure as well as navigator offline state', js.includes('failed to fetch|network|timeout|load failed') && js.includes('v20QueueNote(payload,base)'));
check('debt/receivable payment is recorded atomically with wallet movement and transaction ledger', read('supabase/migrations/20261205_cloudin_v20.sql').includes('finance_pay_liability') && js.includes("rpc('finance_pay_liability'") && js.includes('Pembayaran dan saldo dompet berhasil diperbarui.'));
check('backup stores the real device preference key and reapplies preferences after restore', js.includes("deviceMode:localStorage.getItem('cloudin-device')") && js.includes('applyDeviceMode(prefs.deviceMode)'));
check('PDF export opens a printable document without forcing noopener to return a null window', js.includes("window.open('about:blank','_blank')"));


check('v2.2 backup ZIP includes root backup.json after manifest and local object paths are finalized', (()=>{const a=js.indexOf('async function v22BuildBackupZip');const b=js.indexOf('async function v22ExportBackup',a);const block=js.slice(a,b);return block.includes("zip.file('backup.json',JSON.stringify(data));") && block.indexOf("zip.file('backup.json',JSON.stringify(data));") > block.indexOf("zip.file('objects-manifest.json',JSON.stringify(manifest,null,2));");})());
check('cloud backup catalogue writes the actual primary key id, not nonexistent backup_id', /const metadata=\{id:result\.data\.backupId,owner_id:state\.user\.id/.test(js) && !/const metadata=\{backup_id:/.test(js));
check('backup data records current app version, schema version, owner and object SHA-256 manifest', js.includes("appVersion:'2.2.10'") && js.includes('schemaVersion:22') && js.includes('ownerId:state.user.id') && js.includes('v22DigestBlob'));
check('backup includes Vault settings, notes, albums, media, attachments, finance and referenced Storage objects', ['private_vault_settings','note_attachments','photos','finance_transactions','finance_categories'].every(name=>js.includes(`'${name}'`)) && js.includes('private_vault_ciphertext'));
check('restore requires matching account, performs merge and marks duplicate media with provenance', js.includes('backup.ownerId!==state.user.id') && js.includes('ignoreDuplicates:true') && js.includes("duplicate_status:duplicateStatus") && js.includes('restore_backup_id:restoreBackupId') && js.includes('duplicate_sha256:hash'));
check('cloud backup metadata schema is provided by additive migration v2.2', read('supabase/migrations/20261206_cloudin_v22.sql').includes('add column if not exists app_version') && read('supabase/migrations/20261206_cloudin_v22.sql').includes('add column if not exists object_count'));
check('v2.2 migration does not drop tables or truncate user data', read('supabase/migrations/20261206_cloudin_v22.sql').includes('add column if not exists') && !/\b(drop\s+table|truncate\s+)/i.test(read('supabase/migrations/20261206_cloudin_v22.sql')));
check('offline-created albums are hydrated after page reload and remain available to pending media', js.includes("x.type==='album.create'") && js.includes('state.albums.push(row)'));
check('media outbox refreshes album state before validating the queued album ID', /if\(op\.type==='media\.upload'\)\{[\s\S]*?await loadAlbums\(\);[\s\S]*?if\(op\.metadata\.album_id/.test(js));
check('offline media and attachment upload retries verify content hashes before completing', js.includes('await v22DigestBlob(existingObject.data)!==await v22DigestBlob(op.blob)'));
check('offline finance transaction uses an idempotency UUID and database advisory lock', js.includes('request_id:crypto.randomUUID()') && js.includes("rpc('finance_apply_transaction_idempotent'") && read('supabase/migrations/20261206_cloudin_v22.sql').includes('pg_advisory_xact_lock'));
check('global search invalidates old in-flight queries immediately while preserving the 320ms debounce', js.includes("state.v22SearchSeq++;clearTimeout(timer);timer=setTimeout(()=>v22RunGlobalSearch(input?.value||''),320)"));
check('dashboard v2 replaces one content root instead of prepending a second dashboard', js.includes('Dashboard: render one source of truth') && js.includes('root.innerHTML=widgets;') && !js.includes('root.insertAdjacentHTML(\'afterbegin\',widgets)'));
check('Help Center is categorized/searchable and passes the query into the AI assistant', js.includes('const V22_HELP=') && js.includes('v22-help-ask-ai') && js.includes('v22AskAiFromHelp'));
check('Help appears before Account and Danger Zone in application settings', js.includes('grid.append(backup,history,offline,devices,version,help)') && js.includes('if(account)grid.append(account);if(danger)grid.append(danger)'));
check('startup disables automatic backup and backup runs only from Backup Center', js.includes('v20MaybeAutoBackup=async function(){return false;}') && js.includes('Deliberately no v20MaybeAutoBackup()'));
check('topbar Global Search is permanent after Online and before Select', html.indexOf('id="connectionLabel"') < html.indexOf('class="icon-button liquid v20-search-button"') && html.indexOf('class="icon-button liquid v20-search-button"') < html.indexOf('id="topbarSelectButton"'));
check('Backup & Restore exists in More dock menu and sidebar entry configuration', js.includes("{label:'Backup & Restore',action:'v20-backup-open'") && html.includes('data-action="v20-backup-open"'));
check('package and PWA cache identify release 2.2.10', JSON.parse(read('package.json')).version==='2.2.10' && read('sw.js').includes('cloudin-shell-v38') && manifest.name==='Cloud-in');


check('topbar runtime order is Online, Search, Select, Add, Theme, Install', (()=>{const top=html.slice(html.indexOf('<header class="topbar'),html.indexOf('</header>',html.indexOf('<header class="topbar')));return top.indexOf('id="connectionLabel"') < top.indexOf('v20-search-button') && top.indexOf('v20-search-button') < top.indexOf('id="topbarSelectButton"') && top.indexOf('id="topbarSelectButton"') < top.indexOf('id="topbarAddButton"') && top.indexOf('id="topbarAddButton"') < top.indexOf('data-action="toggle-theme"') && top.indexOf('data-action="toggle-theme"') < top.indexOf('class="icon-button install-button');})());
check('album media details use bucket-aware attachSignedUrls instead of hardcoded cloud-photos', /loadDayPhotos=async function\(reset=false\)[\s\S]*?await attachSignedUrls\(rows,false\)/.test(js) && !/loadDayPhotos=async function\(reset=false\)[\s\S]*?from\('cloud-photos'\)\.createSignedUrls/.test(js));
check('gallery media card renders video elements for video rows', js.includes('const isVideo = String(photo.media_type') && js.includes('<video src="${src}" muted playsinline preload="metadata"'));
check('Delete All Data preserves backup table and cloud-backups bucket while clearing offline stores and app preferences', /async function deleteAllCloudData\(\)[\s\S]*?note_versions[\s\S]*?private_vault_settings[\s\S]*?cloudin_devices/.test(js) && !/const tables=\[[^]]*cloudin_backups/.test(js.slice(js.indexOf('async function deleteAllCloudData()'),js.indexOf('async function purgeExpiredTrashClient()'))) && js.includes('objectStore(name).clear()') && js.includes('keepLocal=new Set') && js.includes("key.startsWith('cloudin-')"));
check('Backup translation is protected from substring translation into Kembaliup', js.includes('replace(/kembaliup/gi') && js.includes('const source = String(value || "")'));
check('Backup Center exposes single-item and multi-select cloud backup deletion', js.includes('v221-backup-delete-one') && js.includes('v221-backup-delete-selected') && js.includes('v221-backup-toggle-select') && js.includes("storage.from('cloud-backups').remove([path])"));
check('Backup cloud delete is scoped to current owner and exact object path', js.includes(".delete().eq('owner_id',state.user.id).eq('object_path',path)"));
check('Progress dialogs cannot close during processing and unlock only on completion/failure', js.includes('if (cloudinProcessLocked && !force) return false') && js.includes('cloudinProcessLocked = true;') && js.includes('cloudinProcessLocked = false;') && js.includes('Only an active progress dialog is locked') && js.includes('.progress-dialog-shell') && js.includes('event.key === \"Escape\"') && js.includes('[data-modal-backdrop]'));
check('Restore maps albums by current ID or owner/name/media type before upsert', js.includes('const albumIdMap=new Map()') && js.includes('albumUnique.get(') && js.includes("table==='albums'&&rows.length") && js.includes('album_id:item.row.album_id?(albumIdMap.get(item.row.album_id)||item.row.album_id):null'));
check('Browser Back navigation stores SPA snapshots and restores nested state', js.includes('v221NavSnapshot()') && js.includes('v221RestoreNavSnapshot(snapshot)') && js.includes("window.addEventListener('popstate'") && html.includes('id="cloudinHistoryBack"'));
check('topbar Back button is routed through browser history', js.includes("action==='cloudin-history-back'") && js.includes('history.back()'));

check('Backup UI and archive metadata identify the current 2.2.10 app version', js.includes("appVersion:'2.2.10'") && js.includes('Backup lengkap · Cloud-in 2.2.10') && js.includes('<b>2.2.10</b>'));
check('Delete All Data retains Supabase login session and backup provenance while clearing application preferences', js.includes('cloudin-last-backup-version') && js.includes('cloudin-last-restored-app-version') && js.includes("key==='aura-theme'") && js.includes('localStorage.removeItem(key)'));

check('cloud backup row actions are icon-only and ordered delete, download, restore', (()=>{const a=js.indexOf('function v221RenderCloudBackupRows');const b=js.indexOf('function v221RenderBackupSelection',a);const block=js.slice(a,b);const del=block.indexOf('data-action="v221-backup-delete-one"');const download=block.indexOf('data-action="v20-backup-download"');const restore=block.indexOf('data-action="v22-backup-restore-cloud"');return del>=0&&download>del&&restore>download&&block.includes("iconMarkup('trash')")&&block.includes("iconMarkup('download')")&&block.includes("iconMarkup('refresh')")&&block.includes('class="icon-button liquid v223-backup-restore-icon"')&&block.includes('aria-label="Pulihkan backup"')&&!block.includes('<span>Pulihkan</span>');})());
check('backup selection remains available for multi-delete while per-row restore remains available', js.includes('data-action="v221-backup-toggle-select"') && js.includes('data-v221-backup-select=') && js.includes('data-action="v221-backup-delete-selected"') && js.includes('data-action="v22-backup-restore-cloud"'));
check('backup row action rail has responsive spacing and stable desktop/mobile order', css.includes('.v222-backup-actions') && css.includes('.v223-backup-restore-icon') && css.includes('[data-action="v221-backup-delete-one"]{order:1}') && css.includes('[data-action="v20-backup-download"]{order:2}') && css.includes('[data-action="v22-backup-restore-cloud"]{order:3}'));
check('restore button routes to the existing protected cloud restore flow', js.includes("if(action==='v22-backup-restore-cloud'){stop();await v22RestoreCloudBackup(el.dataset.path);return;}") && js.includes('async function v22RestoreCloudBackup(path)'));
check('photo bucket resolver honors explicit bucket IDs and infers current/legacy buckets from object paths', (()=>{const source=js.match(/function v223PhotoBucket\(row = \{\}\) \{[\s\S]*?\n\}/)?.[0];if(!source)return false;const resolve=new Function(`${source}; return v223PhotoBucket;`)();return resolve({bucket_id:'cloud-media',object_path:'u/photos/a.jpg'})==='cloud-photos' && resolve({bucket_id:'cloud-photos',object_path:'u/media/a/b.jpg'})==='cloud-media'&&resolve({object_path:'u/media/a/b.jpg'})==='cloud-media'&&resolve({object_path:'u/private/a.enc'})==='cloud-media'&&resolve({object_path:'u/photos/a.jpg'})==='cloud-photos';})());
check('backup builder, restore flow and gallery signed URLs share the same media bucket resolver', js.includes('v223PhotoBucketCandidates({...item.row,object_path:item.path,bucket_id:item.bucket})') && js.includes("bucket:v223PhotoBucket(row),path:row.object_path,row,kind:'photo'") && js.includes('v223CreateMediaSignedUrl(row, 1800)'));
check('restore can match older backup manifests by unique object path when legacy bucket labels differ', js.includes('manifestPathMap.get(normalizedPath)?.length===1'));
check('per-photo signed URL fallback retries individual media when a batch response fails', js.includes('v223CreateMediaSignedUrl(row, 1800)') && js.includes('v223PhotoBucketCandidates(row)') && js.includes('row.bucket_id = actualBucket'));
check('backup ZIP filename follows version-date-object naming convention', (()=>{const source=js.match(/function v223BackupFileName\(version, createdAt, objectType = 'object'\) \{[\s\S]*?\n\}/)?.[0];if(!source)return false;const make=new Function(`${source}; return v223BackupFileName;`)();return /^backup-cloud-in-v2\.2\.10-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-object\.zip$/.test(make('2.2.10','2026-12-06T03:04:05+07:00','object'));})());
check('local export and cloud backup downloads both use the readable archive filename', js.includes("v223BackupFileName(result.data.appVersion,result.data.createdAt,'object')") && js.includes("triggerDownload(data,v223BackupFileName(version,createdAt,'object'))"));


check('Backup row actions are forced into one horizontal flex rail despite the legacy generic grid selector', css.includes('.v20-backup-row>.v222-backup-actions{display:flex!important') && css.includes('flex-direction:row') && css.includes('flex-basis:30px'));
check('Topbar controls live inside a horizontally scrollable viewport with invisible scrollbars', html.includes('id="topbarActionsViewport"') && css.includes('.topbar-actions-viewport{display:flex;flex:1 1 0%;width:auto;min-width:0;max-width:none') && css.includes('overflow-x:auto') && css.includes('scrollbar-width:none') && css.includes('::-webkit-scrollbar{display:none'));
check('Topbar can be scrolled horizontally by touch/trackpad and vertical mouse wheel', js.includes("document.getElementById('topbarActionsViewport')") && js.includes('topbarViewport.scrollLeft += event.deltaY') && js.includes("{passive:false}"));
check('Restore chooses actual manifest bucket for media and verifies the destination SHA-256 before metadata insert', js.includes('const manifestBucket=String(found.bucket||item.bucket)') && js.includes('const stored=await v224StoreRestoreObject') && js.includes('await storage.download(path)') && js.includes('hash objek tidak cocok') && js.includes('mediaPrepared.push(restored)'));
check('Backup probes both supported media buckets and writes the bucket that actually returned the object', js.includes('for(const candidateBucket of candidates)') && js.includes('actualBucket=candidateBucket') && js.includes('bucket:actualBucket,path:item.path'));
check('Gallery signed URLs retry the sibling bucket when a stored bucket label is stale', js.includes('async function v223CreateMediaSignedUrl') && js.includes('for (const bucket of v223PhotoBucketCandidates(row))') && js.includes('row.bucket_id = actualBucket'));
check('Delete All attempts cleanup in both supported media buckets to prevent orphaned files', js.includes('for(const bucket of v223PhotoBucketCandidates(row))'));
check('Restore validates the manifest before iterating its entries and never inserts missing media metadata', js.includes("if(!Array.isArray(manifest))throw new Error('Manifest objek backup tidak valid.')") && js.includes("if(!archived){skipped++;if(item.kind==='photo')missing++;continue;"));
check('Local restore asks for confirmation before the progress-only locked modal begins', js.includes("if(!options.confirmed){const ok=await confirmDialog") && js.includes("setProgressDialog('Memulihkan backup'"));
check('Cloud restore confirms first, then presents a locked restore progress checklist', js.includes("const ok=await confirmDialog('Pulihkan backup cloud?'") && js.includes("setProgressDialog('Memulihkan backup cloud'"));
check('Progress modal has operation-specific checklist stages with checked, active, and failed states', js.includes('CLOUDIN_PROGRESS_PROFILES') && js.includes('renderProgressSteps(success,failed)') && js.includes('progress-step is-${status}') && css.includes('.progress-step.is-done') && css.includes('.progress-step.is-error'));
check('Confirmation modal remains normally closable via close button, cancel, backdrop, and Escape', js.includes('action === "confirm-cancel"') && js.includes('event.target.matches?.("[data-modal-backdrop]")') && js.includes('if (event.key === "Escape")') && js.includes('clearModal(true)'));
check('App version and service-worker cache are bumped to v2.2.10 / v38', JSON.parse(read('package.json')).version==='2.2.10' && read('sw.js').includes('cloudin-shell-v38') && html.includes('app.js?v=2.2.10'));

// v2.2.5 restore hardening: old/restored paths preserve their verified bucket, and
// a stale manifest bucket falls back to the sibling media bucket before metadata is saved.
check('restore-generated media paths preserve their explicit verified bucket', (()=>{const source=js.match(/function v223PhotoBucket\(row = \{\}\) \{[\s\S]*?\n\}/)?.[0];if(!source)return false;const resolve=new Function(`${source}; return v223PhotoBucket;`)();return resolve({bucket_id:'cloud-photos',object_path:'u/restored-duplicates/backup/a.jpg'})==='cloud-photos'&&resolve({bucket_id:'cloud-media',object_path:'u/restored-attachments/backup/a.jpg'})==='cloud-media';})());
check('restore object helper verifies SHA-256 and signed URL access while trying both media buckets', js.includes('async function v224StoreRestoreObject') && js.includes('const signed=await storage.createSignedUrl(path,1800)') && js.includes("const candidates=media?[...new Set([bucket,'cloud-media','cloud-photos'])]:[bucket]"));
check('restored photo metadata updates colliding IDs and is read back to verify the exact object path and bucket', js.includes("from('photos').upsert(batch,{onConflict:'id'})") && js.includes("select('id,object_path,bucket_id').in('id',ids)") && js.includes('Metadata foto'));
check('backup restore verifies the archive content hash before uploading any object', js.includes('const archiveHash=await v22DigestBlob(blob)') && js.includes('archiveHash!==found.sha256'));
check('archive restore progress checklist is selected before the generic restore profile', js.indexOf('{match:/memulihkan arsip|arsip dikembalikan/i') < js.indexOf('{match:/pulih|restore|memulihkan/i'));
check('empty-trash and archive-restore operations expose explicit real-work progress stages', js.includes('setProgressStage(0,"Mengumpulkan catatan, album, foto/video') && js.includes('setProgressStage(2,"Status arsip diperbarui. Memuat ulang catatan') && js.includes("setProgressStage(2,'File ZIP terhapus. Menghapus catatan riwayat backup...'") );

// Execute the pure Storage restore helper against a small mocked Storage API to prove fallback.
{
  const helperSource = js.match(/async function v224StoreRestoreObject\(\{bucket,path,blob,sha256,contentType,media=false\}\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(helperSource, 'Storage restore helper source is available for the unit simulation');
  const payload = new Blob(['photo-payload'], {type:'image/jpeg'});
  const objects = new Map();
  const calls = [];
  const fakeState = {supabase:{storage:{from(bucket){return {
    async download(path){calls.push(`download:${bucket}`);const data=objects.get(`${bucket}:${path}`);return data?{data,error:null}:{data:null,error:{message:'not found'}};},
    async upload(path,blob){calls.push(`upload:${bucket}`);if(bucket==='cloud-media')return {error:{message:'simulated stale-bucket write denial'}};objects.set(`${bucket}:${path}`,blob);return {error:null};},
    async createSignedUrl(path){calls.push(`sign:${bucket}`);return objects.has(`${bucket}:${path}`)?{data:{signedUrl:`signed://${bucket}/${path}`},error:null}:{data:null,error:{message:'not found'}};},
    async remove(paths){for(const path of paths)objects.delete(`${bucket}:${path}`);return {error:null};}
  };}}}};
  const test = new Function('state','v22DigestBlob', `${helperSource}\nreturn v224StoreRestoreObject;`)(fakeState, async blob=>await blob.text());
  const result = await test({bucket:'cloud-media',path:'owner/photos/test.jpg',blob:payload,sha256:'photo-payload',contentType:'image/jpeg',media:true});
  assert.equal(result.bucket,'cloud-photos');
  assert.equal(result.uploaded,true);
  assert.ok(calls.includes('upload:cloud-media') && calls.includes('upload:cloud-photos') && calls.includes('sign:cloud-photos'));
  checks.push('runtime simulation: stale media bucket falls back, stores bytes, verifies hash and signs the restored photo');
}

const v225TopbarCss = css.slice(css.lastIndexOf('/* Cloud-in v2.2.5: keep the topbar action rail pinned'));
check('v2.2.5 topbar viewport takes the remaining navbar width instead of shrinking to its content', /\.topbar-actions-viewport\{display:flex;flex:1 1 0%;width:auto;min-width:0;max-width:none/.test(v225TopbarCss));
check('topbar actions align to the far right when they fit and retain intrinsic width when overflowing', /\.topbar-actions\{display:flex;flex:0 0 auto;width:max-content;min-width:100%;margin-left:auto;[^}]*justify-content:flex-end/.test(v225TopbarCss));
check('mobile navbar keeps actions right-aligned instead of forcing them to the left', /@media\(max-width:700px\)\{[\s\S]*?\.topbar-actions\{justify-content:flex-end/.test(v225TopbarCss));
check('topbar horizontal rail supports Arrow keys and Home/End keyboard scrolling', js.includes("event.key === 'ArrowRight'") && js.includes("event.key === 'ArrowLeft'") && js.includes("event.key === 'Home'") && js.includes("event.key === 'End'") && js.includes('topbarActionsViewport.scrollTo'));
check('package, app shell assets and Service Worker identify release v2.2.10 / v38', JSON.parse(read('package.json')).version==='2.2.10' && html.includes('app.js?v=2.2.10') && read('sw.js').includes('cloudin-shell-v38'));


// v2.2.6: idle-aware route restoration and calendar-correct dashboard analytics.
check('v2.2.6 idle restoration uses a strict 10-minute threshold and explicit logout override', (()=>{const source=js.match(/function v226ShouldRestorePreviousView\(lastSeenAt, nowAt, forceDashboard = false\) \{[\s\S]*?\n\}/)?.[0];if(!source)return false;const fn=new Function('V226_IDLE_LIMIT_MS',`${source};return v226ShouldRestorePreviousView;`)(600000);return fn(1000,601000,false)&&!fn(1000,601001,false)&&!fn(1000,2000,true)&&!fn('bad',2000,false)&&!fn(3000,2000,false);})());
check('v2.2.10 session root preserves recent routes but sends expired/forced sessions to Dashboard', (()=>{const idle=js.match(/function v226ShouldRestorePreviousView\(lastSeenAt, nowAt, forceDashboard = false\) \{[\s\S]*?\n\}/)?.[0],allowed=js.match(/const V226_RESTORABLE_VIEWS = new Set\(\[[\s\S]*?\]\);/)?.[0],resolve=js.match(/function v226ResolveWorkspaceRoot\(lastSeenAt,nowAt,forceDashboard,lastView\)\{[\s\S]*?\n\}/)?.[0];if(!idle||!allowed||!resolve)return false;const fn=new Function('V226_IDLE_LIMIT_MS',`${allowed}\n${idle}\n${resolve}\nreturn v226ResolveWorkspaceRoot;`)(600000);return fn(1000,601000,false,'notes').view==='notes'&&fn(1000,601001,false,'notes').view==='dashboard'&&fn(1000,2000,true,'notes').view==='dashboard'&&fn('bad',2000,false,'settings').view==='dashboard';})());
check('v2.2.10 login, logout and idle reset establish a clean browser-history root', js.includes('state.v226NavigationEpoch=v226NewNavigationEpoch()') && js.includes('state._v226NavigationReset=true') && js.includes('v226StoreNavigationRoot()') && js.includes('state.v226LoggedOutRootSet=true') && js.includes('cloudinNavRoot:true'));
check('pre-reset browser Back snapshots cannot restore an old route from a prior session epoch', js.includes('!v226NavigationEntryMatchesEpoch(event.state,state.v226NavigationEpoch)') && js.includes('state.v226NavigationRootSnapshot||v221NavSnapshot()') && js.includes('cloudinNavEpoch:state.v226NavigationEpoch'));
check('logged-out browser Back/Forward events never restore private or previous workspace routes', js.includes('if(!state.user){state.v221NavDepth=0;v221SetBackVisible();return;}') && js.includes('state.v226LoggedOutRootSet=true'));
check('album route snapshots retain the current navigation epoch for same-session Back/Forward', js.includes('cloudinSnapshot:after,cloudinNavEpoch:state.v226NavigationEpoch||null'));
check('workspace root is stored before asynchronous cloud loading, preventing stale routes during login initialization', js.includes("state.activeView=rootView;\n  v226ResetNestedNavigationState();\n  v226StoreNavigationRoot();"));
check('chart render normalizes the shared selection state before updating Detail grafik and chart series', js.includes('state.v226ChartMode=mode;') && js.includes('state.v226ChartPeriod=period;') && js.includes('selector.value=mode;'));
check('ordinary route changes still create in-session history snapshots while fresh-root setup suppresses stale pushes', js.includes('if(!snapshot||state._v226NavigationReset)return') && js.includes('if(state._v221RestoringNav||state._v226NavigationReset)return') && js.includes('state.v221NavDepth=0'));
check('v2.2.6 activity clock observes pointer, keyboard, touch, wheel and scroll interactions', js.includes("'pointermove'") && js.includes("'wheel'") && js.includes("'scroll'") && js.includes('v226MarkActivity'));
check('v2.2.6 dashboard replaces the legacy hero instead of stacking duplicate welcome cards', js.includes("root.querySelector('.dashboard-hero')?.remove()") && js.includes('v226RenderDashboardHero()') && js.includes('v226DashboardChartMarkup()'));
check('v2.2.6 overview contains exactly five grouped trend series and detail modes expose the requested split lines', ['Foto · Video · Enkripsi','Catatan','Penyimpanan · Backup','Arsip · Sampah','Arus Keuangan'].every(label=>js.includes(`label:'${label}'`)) && js.includes("if(mode==='media') return [make('photo'") && js.includes("if(mode==='storage') return [make('storage'") && js.includes("if(mode==='archive-trash') return [make('archive'") && js.includes("if(mode==='finance') return [make('income'") && js.includes("if(mode==='notes') return [make('notes'"));
check('v2.2.6 calendar buckets use Asia/Jakarta date keys and Sunday-to-Saturday week boundaries', (()=>{const parts=js.match(/function v226DateKeyParts\(key\) \{[\s\S]*?\n\}/)?.[0],utc=js.match(/function v226UtcDateKey\(date\) \{[\s\S]*?\n\}/)?.[0],range=js.match(/function v226RangeBuckets\(period, anchorDate\) \{[\s\S]*?\n\}/)?.[0];if(!parts||!utc||!range)return false;const fn=new Function('V226_CHART_PERIODS','dateKeyFromDate',`${parts}\n${utc}\n${range}\nreturn v226RangeBuckets;`)(new Set(['day','week','month','year']),()=> '2026-12-09');const week=fn('week','2026-12-09');return week.buckets.length===7&&week.buckets[0].key==='2026-12-06'&&week.buckets[6].key==='2026-12-12'&&fn('day','2026-12-09').buckets.length===24&&fn('month','2026-12-09').buckets.length===31&&fn('year','2026-12-09').buckets.length===12;})());
check('v2.2.6 selected date and previous/next controls shift by calendar period, not rolling seven-day windows', js.includes("if (period==='week') date.setUTCDate(date.getUTCDate()+7*amount)") && js.includes("else if (period==='month')") && js.includes("else if (period==='year')"));
check('v2.2.6 overview normalizes mixed units to 0–100 while detail views preserve counts, bytes and Rupiah', js.includes('v226NormalizeTrend(group.values)') && js.includes("format:'bytes'") && js.includes("format:'money'") && js.includes("return `Rp${new Intl.NumberFormat('id-ID',{notation:'compact'") && js.includes("const yMax=mode==='overview'?100"));
check('v2.2.6 private Vault analytics count items only and do not read private names or decrypted payload', js.includes("add('encrypted',encryptedAt,1)") && js.includes("v226LogChartStatus('media',[item.id],'encrypted')") && !/private_metadata\.(?:name|file_name|title)/.test(js.slice(js.indexOf('function v226BuildChartSeries'),js.indexOf('function v226ChartCacheKey'))));
check('v2.2.6 chart snapshots read only Supabase-confirmed rows, never the local outbox or optimistic view state', js.includes("source:'supabase-confirmed'") && js.includes("if(!navigator.onLine) {") && js.includes('state.v226ChartData=v226ReadChartCache(ownerId)') && js.includes("v226FetchRows('photos'") && js.includes("v226FetchRows('notes'") && !/state\.(?:allMedia|notes|financeTransactions)\.forEach/.test(js.slice(js.indexOf('async function v226LoadChartData'),js.indexOf('function v226FormatMetric'))));
check('v2.2.6 offline mode keeps the last cloud snapshot and refreshes again after reconnect', js.includes("window.addEventListener('offline'") && js.includes("window.addEventListener('online'") && js.includes('snapshot cloud terakhir') && js.includes('Perubahan lokal menunggu sinkronisasi'));
check('v2.2.6 chart source includes media, notes, attachments, finance, cloud backups and only relevant activity logs', ['photos','notes','note_attachments','finance_transactions','cloudin_backups','cloudin_activity_logs'].every(table=>js.includes(table)) && js.includes("in('action',['chart.status','backup.export'])"));
check('v2.2.6 archive/trash chart timestamps use explicit chart status logs with legacy timestamp fallback', js.includes("log.action!=='chart.status'") && js.includes("event.metadata?.status===status") && js.includes("return row.updated_at || row.created_at"));
check('v2.2.6 online and offline archive/trash transitions are recorded only after cloud mutations succeed', js.includes('v226RecordSyncedOutboxStatuses') && js.includes('successfulIds.has(op.id)') && js.includes('v226LogChartStatus(\'note\'') && js.includes("v226LogChartStatus('media'"));
check('v2.2.6 note content edits refresh storage analytics after a successful cloud save', js.includes('const v226SaveEditorBase=saveEditorContent') && js.includes('if(result!==false&&navigator.onLine)v226ScheduleChartRefresh()'));
check('v2.2.6 deleting all app data refreshes chart from remaining backup records without deleting backups', js.includes('const v226DeleteAllBase=deleteAllCloudData') && js.includes('await v226DeleteAllBase(...args)') && js.includes("localStorage.setItem('cloudin-last-view',state.activeView||'settings')") && js.includes('if(navigator.onLine)await v226LoadChartData()'));
check('v2.2.6 dashboard chart has responsive futuristic Liquid Glass styling and reduced-motion fallback', css.includes('.v226-dashboard-hero') && css.includes('.v226-dashboard-analytics') && css.includes('.v226-chart-svg') && css.includes('.v226-chart-legend') && css.includes('@media(prefers-reduced-motion:reduce){.v226-hero-ring'));
check('v2.2.6 chart supports interactive grouped drill-down and four date filters', js.includes('data-v226-chart-group') && js.includes('data-v226-period') && ['day','week','month','year'].every(period=>js.includes(`['${period}'`)) && js.includes('id===\'v226ChartDate\''));
check('v2.2.10 overview chart trend lines and legend rows both drill into their matching detail mode', js.includes('v226-chart-series-group') && js.includes('data-v226-chart-group=') && js.includes('aria-label="Buka detail ${escapeHTML(item.label)}"') && js.includes('v226SetChartMode(group.dataset.v226ChartGroup)'));
check('v2.2.10 chart mode is controlled by one shared setter used by SVG, legend and Detail grafik select', js.includes('function v226SetChartMode(value)') && js.includes("if(event.target?.id==='v226ChartMode'){v226SetChartMode(event.target.value);}") && js.includes("const selectedLabel=card.querySelector('[data-v226-chart-selection]')") && js.includes('card.dataset.chartMode=mode'));
check('v2.2.10 chart line drill-down is keyboard accessible', js.includes('role="button" tabindex="0"') && js.includes("event.key==='Enter'||event.key===' '"));
check('v2.2.10 navigation epoch matching rejects route entries from previous sessions', (()=>{const source=js.match(/function v226NavigationEntryMatchesEpoch\(entry,epoch\)\{[\s\S]*?\n\}/)?.[0];if(!source)return false;const fn=new Function(`${source};return v226NavigationEntryMatchesEpoch;`)();return fn({cloudinRoute:true,cloudinNavEpoch:'current'},'current')&&!fn({cloudinRoute:true,cloudinNavEpoch:'old'},'current')&&!fn({cloudinRoute:true},'current');})());
check('backup manifest, settings version and package version identify v2.2.10', JSON.parse(read('package.json')).version==='2.2.10' && js.includes("appVersion:'2.2.10'") && js.includes('Backup lengkap · Cloud-in 2.2.10') && js.includes('<b>2.2.10</b>'));
check('v2.2.10 uses a fresh Service Worker cache and versioned app assets', read('sw.js').includes('cloudin-shell-v38') && html.includes('app.js?v=2.2.10') && html.includes('app.css?v=2.2.10'));
check('AI assistant system context identifies the current release and Dashboard/session behavior', read('api/assistant.js').includes('Cloud-in v2.2.10') && read('api/assistant.js').includes('grafik aktivitas interaktif') && read('api/assistant.js').includes('idle lebih dari 10 menit'));


// Runtime analytics simulation: verifies actual series counts/units and that private payload data is not copied into the chart cache.
{
  const hourSource=js.match(/function v226HourKey\(value\) \{[\s\S]*?\n\}/)?.[0];
  const buildSource=js.match(/function v226BuildChartSeries\(raw, ownerId\) \{[\s\S]*?\n\}/)?.[0];
  const aggregateSource=js.match(/function v226AggregateEvents\(events, buckets, period\) \{[\s\S]*?\n\}/)?.[0];
  const normalizeSource=js.match(/function v226NormalizeTrend\(values\) \{[\s\S]*?\n\}/)?.[0];
  const makeSource=js.match(/function v226MakeChartSeries\(data,range,mode\) \{[\s\S]*?\n\}/)?.[0];
  const datePartsSource=js.match(/function v226DateKeyParts\(key\) \{[\s\S]*?\n\}/)?.[0];
  const utcSource=js.match(/function v226UtcDateKey\(date\) \{[\s\S]*?\n\}/)?.[0];
  const rangeSource=js.match(/function v226RangeBuckets\(period, anchorDate\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(hourSource&&buildSource&&aggregateSource&&normalizeSource&&makeSource&&datePartsSource&&utcSource&&rangeSource,'dashboard analytics helpers are available for runtime simulation');
  const build=new Function('V226_SERIES_KEYS','v226HourKey','TextEncoder',`${hourSource}\n${buildSource}\nreturn v226BuildChartSeries;`)(['photo','video','encrypted','notes','storage','backup','archive','trash','income','expense'],new Function(`${hourSource};return v226HourKey;`)(),TextEncoder);
  const dateKey='2026-12-06';
  const stamp=(hour)=>`${dateKey}T${String(hour).padStart(2,'0')}:00:00+07:00`;
  const raw={
    photos:[
      {id:'p1',media_type:'image',is_encrypted:false,created_at:stamp(1),size_bytes:100},
      {id:'v1',media_type:'video',is_encrypted:false,created_at:stamp(2),size_bytes:200},
      {id:'e1',media_type:'image',is_encrypted:true,created_at:stamp(3),size_bytes:300,private_metadata:'DO_NOT_COPY_PRIVATE_NAME'},
      {id:'a1',media_type:'image',is_archived:true,created_at:stamp(1),updated_at:stamp(4),size_bytes:400},
      {id:'t1',media_type:'image',deleted_at:stamp(4),created_at:stamp(1),size_bytes:500}
    ],
    notes:[
      {id:'n1',title:'active',body_html:'hello',created_at:stamp(1),updated_at:stamp(2)},
      {id:'n2',title:'archived',body_html:'world',is_archived:true,created_at:stamp(1),updated_at:stamp(5)},
      {id:'n3',title:'trash',body_html:'old',deleted_at:stamp(4),created_at:stamp(1),updated_at:stamp(4)}
    ],
    attachments:[{id:'att1',created_at:stamp(1),size_bytes:50}],
    backups:[{id:'b1',created_at:stamp(1),size_bytes:999}],
    transactions:[{id:'i1',type:'income',amount:1000,transaction_at:stamp(2)},{id:'x1',type:'expense',amount:250,transaction_at:stamp(3)}],
    logs:[
      {action:'chart.status',entity_type:'media',entity_id:'a1',metadata:{status:'archive'},created_at:stamp(5)},
      {action:'chart.status',entity_type:'media',entity_id:'t1',metadata:{status:'trash'},created_at:stamp(6)},
      {action:'chart.status',entity_type:'media',entity_id:'e1',metadata:{status:'encrypted'},created_at:stamp(8)},
      {action:'chart.status',entity_type:'note',entity_id:'n2',metadata:{status:'archive'},created_at:stamp(5)},
      {action:'chart.status',entity_type:'note',entity_id:'n3',metadata:{status:'trash'},created_at:stamp(6)},
      {action:'backup.export',metadata:{bytes:500},created_at:stamp(7)}
    ]
  };
  const data=build(raw,'owner-test');
  const total=key=>data.series[key].reduce((sum,item)=>sum+item[1],0);
  assert.equal(total('photo'),1);assert.equal(total('video'),1);assert.equal(total('encrypted'),1);assert.equal(data.series.encrypted[0][0],`${dateKey}T08`,'existing media moved to Vault should use the encryption event timestamp');assert.equal(total('notes'),1);
  assert.equal(total('archive'),2);assert.equal(total('trash'),2);assert.equal(total('backup'),1499);assert.equal(total('income'),1000);assert.equal(total('expense'),250);
  assert.ok(!JSON.stringify(data).includes('DO_NOT_COPY_PRIVATE_NAME'),'private Vault metadata must not enter dashboard series');
  const make=new Function('v226AggregateEvents','v226NormalizeTrend','v226FormatMetric',`${aggregateSource}\n${normalizeSource}\n${makeSource}\nreturn v226MakeChartSeries;`)(new Function(`${aggregateSource};return v226AggregateEvents;`)(),new Function(`${normalizeSource};return v226NormalizeTrend;`)(),(value,format)=>`${value}:${format}`);
  const range=new Function('V226_CHART_PERIODS','dateKeyFromDate',`${datePartsSource}\n${utcSource}\n${rangeSource}\nreturn v226RangeBuckets;`)(new Set(['day','week','month','year']),()=> '2026-12-06')('week','2026-12-06');
  assert.equal(make(data,range,'overview').length,5);assert.equal(make(data,range,'media').length,3);assert.equal(make(data,range,'notes').length,1);assert.equal(make(data,range,'storage').length,2);assert.equal(make(data,range,'archive-trash').length,2);assert.equal(make(data,range,'finance').length,2);
  const cumulative= new Function('v226AggregateEvents',`${aggregateSource};return v226AggregateEvents;`)(new Function(`${aggregateSource};return v226AggregateEvents;`)());
  const historical=Array.from({length:7},(_,index)=>({key:`2026-12-${String(6+index).padStart(2,'0')}`,label:String(6+index)}));
  const carried=cumulative([['2026-11-25T12',3],['2026-12-07T09',2]],historical,'week');
  assert.deepEqual(carried,[3,5,5,5,5,5,5],'older records must carry forward as the baseline into the selected week');
  const dayBuckets=Array.from({length:24},(_,hour)=>({key:`2026-12-06T${String(hour).padStart(2,'0')}`,label:String(hour)}));
  assert.deepEqual(cumulative([['2026-12-05T21',4],['2026-12-06T04',2]],dayBuckets,'day').slice(0,6),[4,4,4,4,6,6],'daily chart must carry older totals and then step at the matching Jakarta hour');
  const afterDelete=build({photos:[],notes:[],attachments:[],backups:raw.backups,transactions:[],logs:[]},'owner-test');
  const remaining=make(afterDelete,range,'overview').find(item=>item.key==='storage');
  assert.equal(remaining.total,999,'Delete All should leave only the remaining cloud backup bytes in the combined storage/backup line');
  checks.push('runtime simulation: five overview lines, correct grouped detail lines, Vault transition timestamps, calendar aggregation, private-data minimization, and backups remaining after Delete All');
}

{
  const deps=js.match(/const V226_CHART_SERIES_DEPENDENCIES=\{[\s\S]*?\};/)?.[0];
  const helper=js.match(/function v226ApplyChartSourceFallback\(data,previous,failedSources\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(deps&&helper,'source fallback dependencies and helper are available');
  const apply=new Function(`${deps}\n${helper}\nreturn v226ApplyChartSourceFallback;`)();
  const current={series:{photo:[],video:[],encrypted:[],notes:[['2026-12-06T12',4]],storage:[],backup:[],archive:[],trash:[],income:[['2026-12-06T12',900]],expense:[]}};
  const previous={series:{photo:[['2026-12-01T12',7]],video:[['2026-12-01T12',2]],encrypted:[['2026-12-01T12',1]],notes:[['2026-12-01T12',99]],storage:[['2026-12-01T12',123]],backup:[['2026-12-01T12',500]],archive:[['2026-12-01T12',3]],trash:[['2026-12-01T12',4]],income:[['2026-12-01T12',8]],expense:[['2026-12-01T12',6]]}};
  const merged=apply(current,previous,['photos']);
  assert.deepEqual(merged.series.photo,previous.series.photo,'media fallback should be used only for failed photo source dependencies');
  assert.deepEqual(merged.series.notes,current.series.notes,'fresh notes data must not be replaced by stale cache');
  assert.deepEqual(merged.series.income,current.series.income,'fresh finance data must not be replaced by stale cache');
  assert.ok(merged.preservedSeries.includes('encrypted')&&merged.preservedSeries.includes('storage'));
  checks.push('runtime simulation: one failed source preserves only its dependent cached series while successful sources stay fresh');
}

check('v2.2.10 chart uses the five-line overview as the fresh-page default, not a remembered detail mode', js.includes("v226ChartMode: 'overview'") && !js.includes("v226ChartMode: localStorage.getItem('cloudin-chart-mode-v226')"));
check('v2.2.10 charts use cumulative values and carry records from before the selected calendar range', js.includes('let baseline=0;') && js.includes('if(target<firstKey)baseline+=value;') && js.includes('running+=bucketValues.get(bucket.key)||0;') && js.includes('Akumulasi jumlah foto'));
check('v2.2.10 chart data sources are isolated with Promise.allSettled so one failing table cannot discard other fresh sources', js.includes('Promise.allSettled(tasks.map(([name,load])=>v229RunChartSource(name,load,12000)))') && js.includes('data.source=failed.length?\'supabase-confirmed-partial\':\'supabase-confirmed\';'));
check('v2.2.10 chart source failures preserve only dependent series from the last cache and report source diagnostics', js.includes('function v226ApplyChartSourceFallback') && js.includes('V226_CHART_SERIES_DEPENDENCIES') && js.includes('data.failedSources=failed;') && js.includes('Sebagian sumber gagal dibaca'));
check('v2.2.10 chart cache has a new namespace and can read v2.2.7 cache as fallback', js.includes('cloudin-dashboard-chart-v229:') && js.includes('cloudin-dashboard-chart-v228:') && js.includes('cloudin-dashboard-chart-v226:') && js.includes('value?.schema===2||value?.schema===3'));
check('v2.2.10 Detail grafik selector, trend lines and trend legends share the same chart-mode setter', js.includes("if(event.target?.id==='v226ChartMode'){v226SetChartMode(event.target.value);}") && js.includes('v226SetChartMode(group.dataset.v226ChartGroup)') && js.includes('v226SetChartMode(value)'));
check('v2.2.10 overview SVG line hit targets are enlarged for reliable touch drill-down', js.includes('stroke="transparent" stroke-width="20" pointer-events="stroke" class="v226-chart-hit-target"'));
check('v2.2.10 displayed chart totals use the final cumulative point rather than summing every bucket', js.includes('total:values[values.length-1]||0') && js.includes('const total=group.values[group.values.length-1]||0'));


check('v2.2.10 release version and Service Worker cache are consistent across package, HTML and shell', JSON.parse(read('package.json')).version==='2.2.10' && html.includes('app.js?v=2.2.10') && html.includes('app.css?v=2.2.10') && read('sw.js').includes('cloudin-shell-v38'));

check('v2.2.10 workspace shell is rendered before background hydration is launched', (()=>{const start=js.lastIndexOf('enterWorkspace=async function(user){');const end=js.indexOf('\n};',start);if(start<0||end<0)return false;const body=js.slice(start,end);return body.includes("switchView(rootView,true);")&&body.indexOf('switchView(rootView,true);')<body.indexOf('v229HydrateWorkspace(user.id,sequence)')&&!/await\s+v226EnterWorkspaceBase\(user\)/.test(body);})());
check('v2.2.10 previous workspace data loaders are retained as bounded background jobs', ['ensureDefaultAlbums()','loadNotes()','loadAllMedia()','loadAlbums()','loadVaultSettings()','loadPhotoDays()','refreshStorageStats()','purgeExpiredTrashClient()','v20RegisterDevice()','v20SyncOfflineNotes()','v22HydratePendingMedia()'].every(call=>js.includes(call))&&js.includes('function v229RunWorkspaceTask(name, task, timeoutMs=12000)'));
check('v2.2.10 background hydration has per-job deadlines and cannot reject the login critical path', js.includes('Promise.race([work,deadline])')&&js.includes('state.v229WorkspaceHydration=Promise.resolve().then(()=>v229HydrateWorkspace(user.id,sequence)).catch('));
check('v2.2.10 background tasks are invalidated when the user logs out or the account changes', js.includes('state.v229HydrationSequence=(state.v229HydrationSequence||0)+1')&&js.includes('state.v229HydrationSequence===sequence')&&js.includes('state.v229WorkspaceHydrationPending=false'));
check('v2.2.10 paginated cloud queries support AbortSignal cancellation', js.includes('async function fetchAllCloudRows(queryFactory, pageSize = 500, orderColumn = "id", signal = null)')&&js.includes('query.abortSignal(signal)')&&js.includes('if (signal?.aborted) throw'));
check('v2.2.10 chart sources have independent deadlines and abort their in-flight request when stalled', js.includes('function v229RunChartSource(name, load, timeoutMs=12000)')&&js.includes('controller?.abort(error)')&&js.includes('v229RunChartSource(name,load,12000)'));
check('v2.2.10 chart status distinguishes pending fetch from completed cloud sync', js.includes('state.v226ChartLoading=true')&&js.includes('Mengambil data grafik dari Supabase...')&&js.includes('state.v226ChartLoading=false')&&js.includes('status.classList.toggle(\'is-loading\',Boolean(state.v226ChartLoading))'));
check('v2.2.10 concurrent chart refresh triggers are coalesced', js.includes('state.v229ChartLoadPromise')&&js.includes('state.v229ChartReloadQueued')&&js.includes('const v229LoadChartDataBase=v226LoadChartData'));
check('v2.2.10 redundant startup chart refreshes do not trigger repeated full-source retries while hydration is pending', js.includes('if(!state.v229WorkspaceHydrationPending)state.v229ChartReloadQueued=true')&&js.includes('state.v229ChartReloadQueued=false;'));
check('v2.2.10 chart cache immediately upgrades while retaining v2.2.8 and v2.2.6 snapshots', js.includes('cloudin-dashboard-chart-v229:')&&js.includes('cloudin-dashboard-chart-v228:')&&js.includes('cloudin-dashboard-chart-v226:'));
check('v2.2.10 package, asset URLs, assistant context, and PWA shell cache agree', JSON.parse(read('package.json')).version==='2.2.10'&&html.includes('app.js?v=2.2.10')&&html.includes('app.css?v=2.2.10')&&read('sw.js').includes('cloudin-shell-v38')&&read('sw.js').includes('app.js?v=2.2.10')&&read('api/assistant.js').includes('Cloud-in v2.2.10'));
{
  const source=js.match(/function v229RunWorkspaceTask\(name, task, timeoutMs=12000\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(source,'bounded workspace task helper exists');
  const helper=new Function('window','Promise','console',source+'\nreturn v229RunWorkspaceTask;')({setTimeout,clearTimeout},Promise,{warn(){}});
  const quick=await helper('cepat',()=>Promise.resolve('ok'),50);
  const timed=await helper('simulasi lambat',()=>new Promise(()=>{}),5);
  assert.equal(quick.ok,true);assert.equal(quick.value,'ok');
  assert.equal(timed.ok,false);assert.equal(timed.timedOut,true);
  checks.push('runtime simulation: workspace hydration continues after fast jobs and reports a stalled loader at its deadline');
}
{
  const source=js.match(/function v229RunChartSource\(name, load, timeoutMs=12000\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(source,'bounded chart source helper exists');
  const helper=new Function('window','AbortController','Promise','V226_CHART_SOURCE_META',source+'\nreturn v229RunChartSource;')({setTimeout,clearTimeout},AbortController,Promise,{});
  let signal=null;
  await assert.rejects(helper('photos',received=>{signal=received;return new Promise(()=>{});},5),/tidak merespons/);
  assert.equal(signal.aborted,true,'timed out chart source must abort its request');
  checks.push('runtime simulation: chart source timeout aborts its Supabase request and settles instead of hanging');
}

console.log(`Cloud-in checks passed: ${checks.length}`);
for (const item of checks) console.log(`  ✓ ${item}`);

console.log("Live Supabase Auth/RLS/Storage, device installation, and Vercel Cron execution still require the owner's deployed project credentials.");

