import { json, readJson, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';
import { createTigrisPresignedUrl } from '../../../_lib/_tigris.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const requestedPaths = readJson(req).paths;
  if (!Array.isArray(requestedPaths)) return json(res, 400, { error: 'Daftar file Tigris tidak valid.' });
  const paths = [...new Set(requestedPaths.map((value) => String(value || '')))].slice(0, 50);
  if (!paths.length || paths.some((path) => !path.startsWith(`${user.id}/media/`) || path.includes('..'))) {
    return json(res, 400, { error: 'Daftar file Tigris tidak valid.' });
  }
  try {
    const filter = encodeURIComponent(`in.(${paths.map((path) => `"${path.replace(/"/g, '')}"`).join(',')})`);
    const rows = await supabaseAdmin(`photos?owner_id=eq.${encodeURIComponent(user.id)}&bucket_id=eq.tigris&object_path=${filter}&select=object_path&limit=50`);
    const allowed = new Set((rows || []).map((row) => row.object_path));
    const signed = {};
    for (const path of paths) {
      if (allowed.has(path)) signed[path] = createTigrisPresignedUrl('GET', path, 1800);
    }
    json(res, 200, { signed });
  } catch (error) {
    json(res, 503, { error: error.message || 'Tautan file Tigris tidak dapat dibuat.' });
  }
}
