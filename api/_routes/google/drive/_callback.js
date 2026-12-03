import { encryptToken } from '../../../_lib/_secure-token.js';
import { appBaseUrl, googleRedirectUri, parseCookies, redirect, supabaseAdmin, verifyState } from '../../../_lib/_http.js';
import { googleClientConfig, verifyGoogleIdToken } from '../../../_lib/_google.js';

function finish(res, status) {
  res.setHeader('Set-Cookie', 'cloudin_gdrive_state=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax');
  redirect(res, `${appBaseUrl()}/?google_drive=${encodeURIComponent(status)}#storage`);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method not allowed.');
  }
  const code = String(req.query?.code || '');
  const state = verifyState(req.query?.state);
  const cookieNonce = parseCookies(req).cloudin_gdrive_state || '';
  if (!state?.uid || !state?.nonce || Number(state.exp || 0) < Date.now() || !cookieNonce || cookieNonce !== state.nonce) {
    return finish(res, 'invalid_state');
  }
  if (req.query?.error) return finish(res, 'denied');
  if (!code) return finish(res, 'invalid_state');

  try {
    const { clientId, clientSecret } = googleClientConfig();
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: googleRedirectUri(),
        grant_type: 'authorization_code'
      }),
      cache: 'no-store'
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error('Google tidak menerima pertukaran authorization code. Periksa redirect URI dan OAuth Client.');

    const previous = await supabaseAdmin(`google_connections?owner_id=eq.${encodeURIComponent(state.uid)}&select=encrypted_refresh_token&limit=1`);
    const refreshToken = tokenData.refresh_token || previous?.[0]?.encrypted_refresh_token;
    if (!refreshToken) throw new Error('Google tidak mengirim refresh token. Coba hubungkan ulang dan setujui akses saat diminta.');
    const identity = await verifyGoogleIdToken(tokenData.id_token, clientId);
    const encrypted = tokenData.refresh_token ? encryptToken(refreshToken) : refreshToken;
    // An existing token is already encrypted; a newly issued token must be encrypted here.
    const body = {
      owner_id: state.uid,
      google_email: identity.email || null,
      google_subject: identity.subject || null,
      encrypted_refresh_token: encrypted,
      scope: tokenData.scope || '',
      updated_at: new Date().toISOString()
    };
    await supabaseAdmin('google_connections?on_conflict=owner_id', {
      method: 'POST', body, prefer: 'resolution=merge-duplicates,return=minimal'
    });
    return finish(res, 'connected');
  } catch (error) {
    console.error('Google OAuth callback failed:', error?.message || 'unknown error');
    return finish(res, 'error');
  }
}
