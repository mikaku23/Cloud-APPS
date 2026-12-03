import { json, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';
import { getGoogleAccessToken, googleApi } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const sessionId = String(req.query?.sessionId || '');
  if (!/^[A-Za-z0-9_-]{8,300}$/.test(sessionId)) return json(res, 400, { error: 'ID sesi Google Photos tidak valid.' });
  try {
    const owned = await supabaseAdmin(`google_photos_sessions?owner_id=eq.${encodeURIComponent(user.id)}&session_id=eq.${encodeURIComponent(sessionId)}&select=session_id,expire_time&limit=1`);
    if (!owned?.length) return json(res, 404, { error: 'Sesi foto tidak ditemukan atau bukan milik akun ini.' });
    const { accessToken } = await getGoogleAccessToken(user.id);
    const session = await googleApi(`https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(sessionId)}`, accessToken);
    if (!session.mediaItemsSet) return json(res, 200, { ready: false, expireTime: session.expireTime || owned[0].expire_time || null, pollingConfig: session.pollingConfig || {} });

    let pageToken = '';
    const items = [];
    for (let page = 0; page < 5; page += 1) {
      const query = new URLSearchParams({ sessionId, pageSize: '100' });
      if (pageToken) query.set('pageToken', pageToken);
      const result = await googleApi(`https://photospicker.googleapis.com/v1/mediaItems?${query}`, accessToken);
      for (const item of result.mediaItems || []) {
        const mediaFile = item.mediaFile || {};
        if (!mediaFile.baseUrl) continue;
        const mimeType = mediaFile.mimeType || 'application/octet-stream';
        const mediaType = String(item.type || '').toUpperCase() === 'VIDEO' || mimeType.startsWith('video/') ? 'video' : 'image';
        items.push({
          id: item.id,
          fileName: String(mediaFile.filename || 'google-photo').slice(0, 255),
          mimeType,
          mediaType,
          baseUrl: mediaFile.baseUrl,
          createTime: item.createTime || new Date().toISOString()
        });
      }
      pageToken = result.nextPageToken || '';
      if (!pageToken || items.length >= 500) break;
    }
    json(res, 200, { ready: true, items, expireTime: session.expireTime || null, pollingConfig: session.pollingConfig || {} });
  } catch (error) {
    json(res, 400, { error: error.message || 'Pilihan foto belum dapat dibaca.' });
  }
}
