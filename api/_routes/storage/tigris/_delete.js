import { json, readJson, requireMethod, requireUser } from '../../../_lib/_http.js';
import { deleteTigrisObject } from '../../../_lib/_tigris.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const requestedPaths = readJson(req).paths;
  if (!Array.isArray(requestedPaths)) return json(res, 400, { error: 'Daftar file untuk dihapus tidak valid.' });
  const paths = [...new Set(requestedPaths.map((value) => String(value || '')))].slice(0, 100);
  if (!paths.length || paths.some((path) => !path.startsWith(`${user.id}/`) || path.includes('..'))) {
    return json(res, 400, { error: 'Daftar file untuk dihapus tidak valid.' });
  }
  try {
    let removed = 0;
    for (const path of paths) {
      await deleteTigrisObject(path);
      removed += 1;
    }
    json(res, 200, { ok: true, removed });
  } catch (error) {
    json(res, 502, { error: error.message || 'File Tigris gagal dihapus.' });
  }
}
