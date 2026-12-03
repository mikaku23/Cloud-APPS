import { json, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';

export default async function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const [connections, files] = await Promise.all([
      supabaseAdmin(`google_connections?owner_id=eq.${encodeURIComponent(user.id)}&select=google_email,scope,updated_at&limit=1`),
      supabaseAdmin(`cloud_files?owner_id=eq.${encodeURIComponent(user.id)}&provider=eq.google_drive&select=id,file_name,mime_type,size_bytes,external_url,external_file_id,created_at&order=created_at.desc&limit=40`)
    ]);
    const connection = connections?.[0] || null;
    json(res, 200, {
      connected: Boolean(connection),
      googleEmail: connection?.google_email || '',
      scopes: connection?.scope || '',
      connectedAt: connection?.updated_at || null,
      files: files || []
    });
  } catch (error) {
    json(res, 503, { error: error.message || 'Status Google belum dapat dibaca.' });
  }
}
