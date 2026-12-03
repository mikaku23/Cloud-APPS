import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (path) => readFile(resolve(root, path), 'utf8');
const html = await read('index.html');
const css = await read('assets/css/app.css');
const app = await read('assets/js/app.js');
const sql = await read('supabase/schema.sql');
const manifest = JSON.parse(await read('manifest.webmanifest'));
const vercel = JSON.parse(await read('vercel.json'));

assert.match(html, /id="loginScreen"/);
assert.match(html, /id="notesView"/);
assert.match(html, /id="galleryView"/);
assert.match(html, /rel="manifest"/);
assert.match(css, /@media \(max-width: 600px\)/);
assert.match(css, /prefers-reduced-motion/);
assert.match(app, /signInWithPassword/);
assert.match(app, /state\.noteLayout = layoutButton\.dataset\.noteLayout/);
assert.match(app, /createSignedUrls/);
assert.match(app, /unarchiveCurrentNote/);
assert.match(app, /downloadNoteAttachment/);
assert.match(app, /JSZip/);
assert.match(sql, /enable row level security/i);
assert.match(sql, /public = false/i);
assert.match(sql, /security invoker/i);
assert.equal(manifest.display, 'standalone');
assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
assert.ok(vercel.functions['api/config.js']);

// Test the public config endpoint contract without a Vercel deployment.
const handlerModule = await import('../api/config.js');
const handler = handlerModule.default;
function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
const oldUrl = process.env.SUPABASE_URL;
const oldKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const oldLegacyKey = process.env.SUPABASE_ANON_KEY;
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_ANON_KEY;
delete process.env.SUPABASE_PUBLISHABLE_KEY;
let response = mockResponse();
handler({ method: 'GET' }, response);
assert.equal(response.statusCode, 503, 'missing Supabase environment should return 503');
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';
response = mockResponse();
handler({ method: 'GET' }, response);
assert.equal(response.statusCode, 200, 'configured endpoint should return 200');
assert.deepEqual(response.body, { url: 'https://example.supabase.co', anonKey: 'test-publishable-key' });
response = mockResponse();
handler({ method: 'POST' }, response);
assert.equal(response.statusCode, 405, 'non-GET config request should be rejected');
if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
if (oldKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = oldKey;
if (oldLegacyKey === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = oldLegacyKey;

console.log('AURA Cloud smoke checks passed.');
