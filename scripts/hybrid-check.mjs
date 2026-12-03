import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const checks = [];
const check = (label, condition) => { assert.ok(condition, label); checks.push(label); };

// Importing helpers with test-only secrets verifies the cryptographic paths without
// making any network request or accessing the owner's production credentials.
process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = 'unit-test-only-key-'.padEnd(40, 'x');
process.env.CRON_SECRET = 'unit-test-only-cron-secret-0123456789';
process.env.AWS_ACCESS_KEY_ID = 'test_access_key_id';
process.env.AWS_SECRET_ACCESS_KEY = 'test_secret_key';
process.env.AWS_ENDPOINT_URL_S3 = 'https://t3.storage.dev';
process.env.AWS_REGION = 'auto';
process.env.TIGRIS_BUCKET = 'aura-cloud-files';

const { encryptToken, decryptToken } = await import('../api/_lib/_secure-token.js');
const sourceToken = 'google-refresh-token-test';
const ciphertext = encryptToken(sourceToken);
check('Google refresh token encrypt/decrypt round trip', decryptToken(ciphertext) === sourceToken);
check('Google refresh token is not stored in plaintext', !ciphertext.includes(sourceToken));

const { signState, verifyState } = await import('../api/_lib/_http.js');
const state = { uid: '11111111-1111-4111-8111-111111111111', nonce: 'nonce-test', exp: Date.now() + 60000 };
const signed = signState(state);
check('OAuth state signature validates', verifyState(signed)?.uid === state.uid);
check('OAuth state rejects tampering', verifyState(`${signed}tampered`) === null);

const { createTigrisPresignedUrl } = await import('../api/_lib/_tigris.js');
const { routeHandlers } = await import('../api/router.js');
const uploadUrl = new URL(createTigrisPresignedUrl('PUT', `${state.uid}/media/test-image.jpg`, 900));
check('Tigris presigned URL uses bucket virtual host', uploadUrl.hostname === 'aura-cloud-files.t3.storage.dev');
check('Tigris presigned URL is HTTPS and time-limited', uploadUrl.protocol === 'https:' && uploadUrl.searchParams.get('X-Amz-Expires') === '900');
check('Tigris presigned URL has SigV4 signature', /^[a-f0-9]{64}$/.test(uploadUrl.searchParams.get('X-Amz-Signature') || ''));
assert.throws(() => createTigrisPresignedUrl('TRACE', 'safe/path'), /diizinkan/i);
checks.push('Tigris rejects unsupported HTTP methods');

const hybridSql = read('supabase/hybrid-storage.sql');
const apiRouter = read('api/router.js');
const tigrisUploadHandler = read('api/_routes/storage/tigris/_upload-url.js');
const apiConfigHandler = read('api/_routes/_config.js');
const googleDriveCallback = read('api/_routes/google/drive/_callback.js');
check('Hybrid migration is additive and preserves current photos', /add column if not exists source_provider/.test(hybridSql) && !/drop table|truncate table|delete from public\.photos/i.test(hybridSql));
check('Google connection, Drive metadata, and Picker session tables are created', ['google_connections','cloud_files','google_photos_sessions'].every((name) => hybridSql.includes(`public.${name}`)));
check('Google credential tables have RLS and no browser role grants', /enable row level security/i.test(hybridSql) && /revoke all on table public\.google_connections from anon, authenticated/i.test(hybridSql));

const browserFiles = read('assets/js/app.js') + read('assets/js/config.js') + apiConfigHandler + read('index.html');
check('Server secrets are not exposed in browser or public config files', !/GOOGLE_DRIVE_CLIENT_SECRET|GOOGLE_TOKEN_ENCRYPTION_KEY|AWS_SECRET_ACCESS_KEY|SUPABASE_SERVICE_ROLE_KEY/.test(browserFiles));
check('Google Picker public config is returned without OAuth secret', apiConfigHandler.includes('googlePickerApiKey') && !apiConfigHandler.includes('GOOGLE_DRIVE_CLIENT_SECRET'));
check('API router exposes all 15 original endpoints through one function', Object.keys(routeHandlers).length === 15 && apiRouter.includes('google/drive/callback') && apiRouter.includes('storage/tigris/upload-url') && apiRouter.includes('google/photos/check-session'));
check('OAuth callback handler remains available behind the API dispatcher', googleDriveCallback.includes('verifyState') && googleDriveCallback.includes('googleRedirectUri'));
process.env.APP_BASE_URL = 'https://cloud-apps.vercel.app';
const apiHandler = (await import('../api/router.js')).default;
const responseHeaders = {};
const mockResponse = {
  headersSent: false, statusCode: 200,
  setHeader(name, value) { responseHeaders[name] = value; return this; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; this.headersSent = true; return this; },
  end() { this.headersSent = true; return this; }
};
await apiHandler({ method: 'GET', url: '/api/router?__route=google%2Fdrive%2Fcallback&code=test-code', query: {}, headers: { host: 'cloud-apps.vercel.app', cookie: '' } }, mockResponse);
check('router forwards encoded path and OAuth query parameters to the original callback handler', responseHeaders.Location?.includes('google_drive=invalid_state') && responseHeaders['Set-Cookie']?.includes('cloudin_gdrive_state='));
check('Tigris is disabled unless explicitly enabled in server environment', apiConfigHandler.includes("process.env.TIGRIS_ENABLED === 'true'") && tigrisUploadHandler.includes("process.env.TIGRIS_ENABLED !== 'true'"));
check('Google Drive browser upload uses resumable upload flow', read('assets/js/app.js').includes('uploadType=resumable') && read('assets/js/app.js').includes("start.headers.get('Location')"));
check('Danger Zone clears Drive metadata through server API without deleting Drive originals', read('assets/js/app.js').includes('/api/google/drive/clear-metadata') && read('api/_routes/google/drive/_clear-metadata.js').includes('cloud_files?owner_id=eq.'));
check('Google Photos follows server polling config and autoclose flow', read('assets/js/app.js').includes("/autoclose") && read('api/_routes/google/photos/_create-session.js').includes('pollingConfig'));
check('Old Supabase photos and Private Vault storage paths remain supported', read('assets/js/app.js').includes('state.supabase.storage.from(bucket)') && read('assets/js/app.js').includes('album.is_encrypted'));

console.log(`Hybrid checks passed: ${checks.length}`);
for (const item of checks) console.log(`  ✓ ${item}`);
console.log('These checks are local unit/static checks; OAuth consent, Google API scopes, CORS, real object uploads, Supabase RLS, and Vercel deployment still require live acceptance testing.');
