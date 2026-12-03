import { json, readJson, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';
import { getGoogleAccessToken, googleApi } from '../../../_lib/_google.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const requestedIds = readJson(req).fileIds;
  if (!Array.isArray(requestedIds)) return json(res, 400, { error: 'Daftar file Google Drive tidak valid.' });
  const ids = [...new Set(requestedIds.map((value) => String(value || '')).filter((value) => /^[a-zA-Z0-9_-]{5,300}$/.test(value)))].slice(0, 50);
  if (!ids.length) return json(res, 400, { error: 'Pilih minimal satu file Google Drive.' });
  try {
    const { accessToken } = await getGoogleAccessToken(user.id);
    const files = [];
    const errors = [];
    for (const id of ids) {
      try {
        const metadata = await googleApi(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,webViewLink,thumbnailLink,modifiedTime&supportsAllDrives=true`, accessToken);
        files.push({
          owner_id: user.id,
          provider: 'google_drive',
          source_provider: 'google_picker',
          external_file_id: metadata.id,
          external_url: metadata.webViewLink || `https://drive.google.com/open?id=${encodeURIComponent(metadata.id)}`,
          file_name: String(metadata.name || 'File tanpa nama').slice(0, 255),
          mime_type: metadata.mimeType || 'application/octet-stream',
          size_bytes: Number(metadata.size || 0),
          created_at: new Date().toISOString()
        });
      } catch (error) {
        errors.push({ id, error: error.message || 'File tidak dapat diakses.' });
      }
    }
    if (files.length) {
      await supabaseAdmin('cloud_files?on_conflict=owner_id,provider,external_file_id', {
        method: 'POST', body: files, prefer: 'resolution=merge-duplicates,return=minimal'
      });
    }
    json(res, 200, { imported: files.length, errors });
  } catch (error) {
    json(res, 400, { error: error.message || 'File Drive gagal ditambahkan.' });
  }
}
