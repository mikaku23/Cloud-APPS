import { decryptToken } from './_secure-token.js';
import { supabaseAdmin } from './_http.js';

export function googleClientConfig() {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Google OAuth credentials are not configured on Vercel.');
  return { clientId, clientSecret };
}

export async function getGoogleConnection(userId) {
  const rows = await supabaseAdmin(`google_connections?owner_id=eq.${encodeURIComponent(userId)}&select=owner_id,google_email,google_subject,encrypted_refresh_token,scope,updated_at,created_at&limit=1`);
  return rows?.[0] || null;
}

export async function getGoogleAccessToken(userId) {
  const connection = await getGoogleConnection(userId);
  if (!connection?.encrypted_refresh_token) throw new Error('Google belum terhubung. Hubungkan akun Google terlebih dahulu.');
  const { clientId, clientSecret } = googleClientConfig();
  const refreshToken = decryptToken(connection.encrypted_refresh_token);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    if (data.error === 'invalid_grant') throw new Error('Akses Google telah kedaluwarsa atau dicabut. Putuskan koneksi lalu hubungkan kembali.');
    throw new Error(data.error_description || data.error || 'Tidak dapat memperbarui sesi Google.');
  }
  return { accessToken: data.access_token, expiresIn: Number(data.expires_in || 3600), email: connection.google_email || '' };
}

export async function googleApi(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${accessToken}`, ...(options.headers || {}) },
    cache: 'no-store'
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 300) }; }
  if (!response.ok) {
    const detail = data?.error?.message || data?.error_description || data?.message || `Google API returned ${response.status}.`;
    throw new Error(detail);
  }
  return data;
}

export async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken) return { email: '', subject: '' };
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.aud !== expectedClientId || !['accounts.google.com', 'https://accounts.google.com'].includes(data.iss) || Number(data.exp || 0) * 1000 <= Date.now()) {
    throw new Error('Identitas Google tidak dapat diverifikasi. Silakan ulangi koneksi.');
  }
  return { email: data.email || '', subject: data.sub || '' };
}
