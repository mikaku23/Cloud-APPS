import { createHmac, timingSafeEqual } from 'node:crypto';

export function json(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store, max-age=0').json(body);
}

export function redirect(res, url) {
  res.statusCode = 302;
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Location', url);
  res.end();
}

export function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

export function getBearerToken(req) {
  const value = String(req.headers.authorization || '');
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export async function requireUser(req, res) {
  const token = getBearerToken(req);
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!token || !base || !publishableKey) {
    json(res, 401, { error: 'Sesi pengguna tidak tersedia. Silakan login kembali.' });
    return null;
  }
  try {
    const response = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    if (!response.ok) {
      json(res, 401, { error: 'Sesi pengguna tidak valid atau sudah kedaluwarsa.' });
      return null;
    }
    const user = await response.json();
    if (!user?.id) {
      json(res, 401, { error: 'Akun pengguna tidak dapat diverifikasi.' });
      return null;
    }
    return { id: user.id, email: user.email || '', accessToken: token };
  } catch {
    json(res, 503, { error: 'Layanan autentikasi sedang tidak dapat dijangkau.' });
    return null;
  }
}

export function requireMethod(req, res, method) {
  if (req.method === method) return true;
  res.setHeader('Allow', method);
  json(res, 405, { error: 'Method not allowed.' });
  return false;
}

export function supabaseRestUrl(path) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  if (!base) throw new Error('Supabase URL belum dikonfigurasi di server.');
  return `${base}/rest/v1/${path}`;
}

export async function supabaseAdmin(path, options = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!key) throw new Error('Supabase server key belum dikonfigurasi di Vercel.');
  const response = await fetch(supabaseRestUrl(path), {
    method: options.method || 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.prefer ? { Prefer: options.prefer } : {}),
      ...(options.headers || {})
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    cache: 'no-store'
  });
  const text = await response.text();
  if (!response.ok) {
    // Do not echo database/provider details or credentials into the browser.
    throw new Error(`Permintaan database server gagal (${response.status}). Pastikan migrasi hybrid-storage.sql sudah dijalankan.`);
  }
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

export function getStateSecret() {
  const value = process.env.CRON_SECRET || '';
  if (!value || value.length < 24) throw new Error('CRON_SECRET harus berupa rahasia acak minimal 24 karakter untuk melindungi alur OAuth.');
  return value;
}

export function signState(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', getStateSecret()).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyState(value) {
  const [encoded, signature] = String(value || '').split('.');
  if (!encoded || !signature) return null;
  let expected;
  try { expected = createHmac('sha256', getStateSecret()).update(encoded).digest(); } catch { return null; }
  let supplied;
  try { supplied = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try { return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')); } catch { return null; }
}

export function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return [part, ''];
    const value = part.slice(index + 1);
    try { return [part.slice(0, index), decodeURIComponent(value)]; } catch { return [part.slice(0, index), value]; }
  }));
}

export function appBaseUrl() {
  const configured = process.env.APP_BASE_URL || 'https://cloud-apps.vercel.app';
  return configured.replace(/\/$/, '');
}

export function googleRedirectUri() {
  return process.env.GOOGLE_DRIVE_REDIRECT_URI || `${appBaseUrl()}/api/google/drive/callback`;
}

export function safeFileName(value = 'file') {
  const cleaned = String(value).normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 90);
  return cleaned || 'file';
}

export function postgrestIn(values) {
  const escaped = values.map((value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `in.(${escaped.join(',')})`;
}
