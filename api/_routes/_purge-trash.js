// Vercel Cron endpoint: deletes items that have remained in Trash for 30 days.
// Server-only environment: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET,
// and Tigris credentials when Tigris objects are present.
import { deleteTigrisObject } from '../_lib/_tigris.js';

const json = (res, status, body) => res.status(status).json(body);

async function supabaseRequest(path, options = {}) {
  const base = process.env.SUPABASE_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
      ...(options.headers || {})
    },
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Supabase REST ${response.status}`);
  if (response.status === 204 || response.headers.get('content-length') === '0') return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function removeSupabaseObjects(bucket, paths) {
  if (!paths.length) return 0;
  const base = process.env.SUPABASE_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: 'DELETE',
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ prefixes: paths }),
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Supabase Storage delete failed (${response.status}).`);
  return paths.length;
}

async function removeMediaObjects(rows) {
  const groups = new Map();
  for (const item of rows) {
    const bucket = item.bucket_id || 'cloud-photos';
    if (!groups.has(bucket)) groups.set(bucket, []);
    groups.get(bucket).push(item.object_path);
  }
  let removed = 0;
  for (const [bucket, paths] of groups) {
    for (const path of paths) {
      if (bucket === 'tigris') await deleteTigrisObject(path);
      else await removeSupabaseObjects(bucket, [path]);
      removed += 1;
    }
  }
  return removed;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.CRON_SECRET) {
    return json(res, 503, { error: 'Purge environment is not configured.' });
  }
  const auth = req.headers.authorization || '';
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'Unauthorized' });

  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const encodedCutoff = encodeURIComponent(`lt.${cutoff}`);
  try {
    const expiredMedia = await supabaseRequest(`photos?deleted_at=${encodedCutoff}&select=id,object_path,bucket_id&limit=300`);
    const expiredNotes = await supabaseRequest(`notes?deleted_at=${encodedCutoff}&select=id&limit=300`);
    const media = expiredMedia || [];
    const notes = expiredNotes || [];
    const noteIds = notes.map((row) => row.id);
    let attachments = [];
    if (noteIds.length) {
      const filter = encodeURIComponent(`in.(${noteIds.join(',')})`);
      attachments = (await supabaseRequest(`note_attachments?note_id=${filter}&select=id,object_path&limit=500`)) || [];
    }

    const mediaObjectsRemoved = await removeMediaObjects(media);
    let attachmentObjectsRemoved = 0;
    if (attachments.length) attachmentObjectsRemoved = await removeSupabaseObjects('note-attachments', attachments.map((item) => item.object_path));

    if (media.length) {
      const ids = encodeURIComponent(`in.(${media.map((item) => item.id).join(',')})`);
      await supabaseRequest(`photos?id=${ids}`, { method: 'DELETE' });
    }
    if (notes.length) {
      const ids = encodeURIComponent(`in.(${noteIds.join(',')})`);
      await supabaseRequest(`notes?id=${ids}`, { method: 'DELETE' });
    }
    const expiredAlbums = await supabaseRequest(`albums?deleted_at=${encodedCutoff}&select=id&limit=300`);
    if (expiredAlbums?.length) {
      const ids = encodeURIComponent(`in.(${expiredAlbums.map((item) => item.id).join(',')})`);
      await supabaseRequest(`albums?id=${ids}`, { method: 'DELETE' });
    }

    return json(res, 200, {
      ok: true,
      cutoff,
      mediaDeleted: media.length,
      notesDeleted: notes.length,
      albumsDeleted: expiredAlbums?.length || 0,
      objectsRemoved: mediaObjectsRemoved + attachmentObjectsRemoved
    });
  } catch (error) {
    console.error('Cloud-in trash purge failed:', error?.message || 'unknown error');
    return json(res, 500, { error: 'Trash cleanup failed.' });
  }
}
