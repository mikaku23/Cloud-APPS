import { json, requireMethod, requireUser } from '../../../_lib/_http.js';
import { getGoogleAccessToken } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const token = await getGoogleAccessToken(user.id);
    json(res, 200, token);
  } catch (error) {
    json(res, 400, { error: error.message || 'Token Google tidak tersedia.' });
  }
}
