import { randomUUID } from 'node:crypto';
import { json, readJson, requireMethod, requireUser, safeFileName } from '../../../_lib/_http.js';
import { createTigrisPresignedUrl } from '../../../_lib/_tigris.js';

const MAX_FILE_BYTES = 100 * 1024 * 1024;

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (process.env.TIGRIS_ENABLED !== 'true') return json(res, 503, { error: 'Tigris belum diaktifkan. Upload menggunakan penyimpanan Supabase yang sudah ada.' });
  const body = readJson(req);
  const fileName = safeFileName(body.fileName || 'media');
  const mimeType = String(body.mimeType || 'application/octet-stream').slice(0, 120);
  const sizeBytes = Number(body.sizeBytes || 0);
  if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) return json(res, 400, { error: 'Aura Storage saat ini hanya menerima foto dan video.' });
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) return json(res, 400, { error: 'Ukuran file harus lebih dari 0 dan maksimal 100 MB.' });
  try {
    const month = new Date().toISOString().slice(0, 7);
    const objectKey = `${user.id}/media/${month}/${randomUUID()}_${fileName}`;
    const uploadUrl = createTigrisPresignedUrl('PUT', objectKey, 900);
    json(res, 200, { uploadUrl, objectKey, expiresIn: 900, maxFileBytes: MAX_FILE_BYTES });
  } catch (error) {
    json(res, 503, { error: error.message || 'Tigris belum siap menerima upload.' });
  }
}
