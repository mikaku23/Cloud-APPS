import { json, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';
import { getGoogleAccessToken, googleApi } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const { accessToken } = await getGoogleAccessToken(user.id);
    const session = await googleApi('https://photospicker.googleapis.com/v1/sessions', accessToken, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
    });
    if (!session.id || !session.pickerUri) throw new Error('Google Photos tidak mengembalikan sesi pemilihan yang valid.');
    await supabaseAdmin('google_photos_sessions', {
      method: 'POST', body: {
        owner_id: user.id,
        session_id: session.id,
        expire_time: session.expireTime || null,
        created_at: new Date().toISOString()
      }, prefer: 'return=minimal'
    });
    json(res, 200, { sessionId: session.id, pickerUri: session.pickerUri, expireTime: session.expireTime || null, pollingConfig: session.pollingConfig || {} });
  } catch (error) {
    json(res, 400, { error: error.message || 'Sesi Google Photos gagal dibuat.' });
  }
}
