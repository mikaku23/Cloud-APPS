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

const { encryptToken, decryptToken } = await import('../api/_lib/secure-token.js');
const sourceToken = 'google-refresh-token-test';
const ciphertext = encryptToken(sourceToken);
check('Google refresh token encrypt/decrypt round trip', decryptToken(ciphertext) === sourceToken);
check('Google refresh token is not stored in plaintext', !ciphertext.includes(sourceToken));

const { signState, verifyState } = await import('../api/_lib/http.js');
const state = { uid: '11111111-1111-4111-8111-111111111111', nonce: 'nonce-test', exp: Date.now() + 60000 };
const signed = signState(state);
check('OAuth state signature validates', verifyState(signed)?.uid === state.uid);
check('OAuth state rejects tampering', verifyState(`${signed}tampered`) === null);

const { createTigrisPresignedUrl } = await import('../api/_lib/tigris.js');
const uploadUrl = new URL(createTigrisPresignedUrl('PUT', `${state.uid}/media/test-image.jpg`, 900));
check('Tigris presigned URL uses bucket virtual host', uploadUrl.hostname === 'aura-cloud-files.t3.storage.dev');
check('Tigris presigned URL is HTTPS and time-limited', uploadUrl.protocol === 'https:' && uploadUrl.searchParams.get('X-Amz-Expires') === '900');
check('Tigris presigned URL has SigV4 signature', /^[a-f0-9]{64}$/.test(uploadUrl.searchParams.get('X-Amz-Signature') || ''));
assert.throws(() => createTigrisPresignedUrl('TRACE', 'safe/path'), /diizinkan/i);
checks.push('Tigris rejects unsupported HTTP methods');

const hybridSql = read('supabase/hybrid-storage.sql');
check('Hybrid migration is additive and preserves current photos', /add column if not exists source_provider/.test(hybridSql) && !/drop table|truncate table|delete from public\.photos/i.test(hybridSql));
check('Google connection, Drive metadata, and Picker session tables are created', ['google_connections','cloud_files','google_photos_sessions'].every((name) => hybridSql.includes(`public.${name}`)));
check('Google credential tables have RLS and no browser role grants', /enable row level security/i.test(hybridSql) && /revoke all on table public\.google_connections from anon, authenticated/i.test(hybridSql));

const browserFiles = read('assets/js/app.js') + read('assets/js/config.js') + read('api/config.js') + read('index.html');
check('Server secrets are not exposed in browser or public config files', !/GOOGLE_DRIVE_CLIENT_SECRET|GOOGLE_TOKEN_ENCRYPTION_KEY|AWS_SECRET_ACCESS_KEY|SUPABASE_SERVICE_ROLE_KEY/.test(browserFiles));
check('Google Picker public config is returned without OAuth secret', read('api/config.js').includes('googlePickerApiKey') && !read('api/config.js').includes('GOOGLE_DRIVE_CLIENT_SECRET'));
check('Tigris is disabled unless explicitly enabled in server environment', read('api/config.js').includes("process.env.TIGRIS_ENABLED === 'true'") && read('api/storage/tigris/upload-url.js').includes("process.env.TIGRIS_ENABLED !== 'true'"));
check('Google Drive browser upload uses resumable upload flow', read('assets/js/app.js').includes('uploadType=resumable') && read('assets/js/app.js').includes("start.headers.get('Location')"));
check('Danger Zone clears Drive metadata through server API without deleting Drive originals', read('assets/js/app.js').includes('/api/google/drive/clear-metadata') && read('api/google/drive/clear-metadata.js').includes('cloud_files?owner_id=eq.'));
check('Google Photos follows server polling config and autoclose flow', read('assets/js/app.js').includes("/autoclose") && read('api/google/photos/create-session.js').includes('pollingConfig'));
check('Old Supabase photos and Private Vault storage paths remain supported', read('assets/js/app.js').includes('state.supabase.storage.from(bucket)') && read('assets/js/app.js').includes('album.is_encrypted'));

console.log(`Hybrid checks passed: ${checks.length}`);
for (const item of checks) console.log(`  ✓ ${item}`);
console.log('These checks are local unit/static checks; OAuth consent, Google API scopes, CORS, real object uploads, Supabase RLS, and Vercel deployment still require live acceptance testing.');
