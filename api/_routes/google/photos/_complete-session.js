import { json, readJson, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';
import { getGoogleAccessToken, googleApi } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const sessionId = String(readJson(req).sessionId || '');
  if (!/^[A-Za-z0-9_-]{8,300}$/.test(sessionId)) return json(res, 400, { error: 'ID sesi Google Photos tidak valid.' });
  try {
    const owned = await supabaseAdmin(`google_photos_sessions?owner_id=eq.${encodeURIComponent(user.id)}&session_id=eq.${encodeURIComponent(sessionId)}&select=session_id&limit=1`);
    if (!owned?.length) return json(res, 404, { error: 'Sesi foto tidak ditemukan.' });
    try {
      const { accessToken } = await getGoogleAccessToken(user.id);
      await googleApi(`https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`, accessToken, { method: 'DELETE' });
    } catch (error) { console.warn('Google Photos session cleanup skipped:', error.message); }
    await supabaseAdmin(`google_photos_sessions?owner_id=eq.${encodeURIComponent(user.id)}&session_id=eq.${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    json(res, 200, { ok: true });
  } catch (error) {
    json(res, 500, { error: error.message || 'Sesi Google Photos gagal ditutup.' });
  }
}
