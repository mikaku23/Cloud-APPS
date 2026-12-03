import { decryptToken } from '../../../_lib/_secure-token.js';
import { json, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const rows = await supabaseAdmin(`google_connections?owner_id=eq.${encodeURIComponent(user.id)}&select=encrypted_refresh_token&limit=1`);
    if (rows?.[0]?.encrypted_refresh_token) {
      try {
        const token = decryptToken(rows[0].encrypted_refresh_token);
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token })
        });
      } catch (error) { console.warn('Google token revocation skipped:', error.message); }
    }
    await supabaseAdmin(`google_connections?owner_id=eq.${encodeURIComponent(user.id)}`, { method: 'DELETE' });
    await supabaseAdmin(`google_photos_sessions?owner_id=eq.${encodeURIComponent(user.id)}`, { method: 'DELETE' });
    json(res, 200, { ok: true });
  } catch (error) {
    json(res, 500, { error: error.message || 'Koneksi Google gagal diputus.' });
  }
}
