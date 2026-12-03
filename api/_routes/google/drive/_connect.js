import { randomBytes } from 'node:crypto';
import { json, readJson, requireMethod, requireUser, signState, googleRedirectUri } from '../../../_lib/_http.js';
import { googleClientConfig } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const { clientId } = googleClientConfig();
    const nonce = randomBytes(24).toString('base64url');
    const state = signState({ uid: user.id, nonce, exp: Date.now() + 10 * 60 * 1000 });
    res.setHeader('Set-Cookie', `cloudin_gdrive_state=${encodeURIComponent(nonce)}; Max-Age=600; Path=/; HttpOnly; Secure; SameSite=Lax`);
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', googleRedirectUri());
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', [
      'openid',
      'email',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/photospicker.mediaitems.readonly'
    ].join(' '));
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('include_granted_scopes', 'true');
    url.searchParams.set('state', state);
    json(res, 200, { url: url.toString() });
  } catch (error) {
    json(res, 500, { error: error.message || 'Tidak dapat memulai koneksi Google.' });
  }
}
