import { json, requireMethod, requireUser, supabaseAdmin } from '../../../_lib/_http.js';

// Removes only Cloud-in's index metadata. It deliberately does not delete the
// corresponding files from the user's personal Google Drive.
export default async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    await supabaseAdmin(`cloud_files?owner_id=eq.${encodeURIComponent(user.id)}&provider=eq.google_drive`, { method: 'DELETE' });
    json(res, 200, { ok: true });
  } catch (error) {
    json(res, 503, { error: error.message || 'Metadata Google Drive gagal dihapus.' });
  }
}
