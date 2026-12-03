// Vercel Cron endpoint: deletes items that have remained in Trash for 30 days.
// Requires SUPABASE_URL, SUPABASE_SECRET_KEY (preferred) or legacy
// SUPABASE_SERVICE_ROLE_KEY, and CRON_SECRET in Vercel environment variables.
const json = (res, status, body) => res.status(status).json(body);

function getAdminApiKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function getSupabaseApiKeyHeaders(extra = {}) {
  const key = getAdminApiKey();
  // Modern sb_secret_ keys are opaque API keys, not JWTs: send them only as
  // `apikey`. Legacy service_role keys are JWTs and still use Bearer auth.
  const authHeaders = key.startsWith('sb_secret_')
    ? {}
    : { Authorization: `Bearer ${key}` };
  return { apikey: key, ...authHeaders, ...extra };
}

async function supabaseRequest(path, options = {}) {
  const url = `${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`;
  const response = await fetch(url, {
    ...options,
    headers: getSupabaseApiKeyHeaders({
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
      ...(options.headers || {})
    })
  });
  if (!response.ok) throw new Error(`Supabase REST ${response.status}: ${(await response.text()).slice(0, 300)}`);
  if (response.status === 204 || response.headers.get('content-length') === '0') return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function removeObjects(bucket, paths) {
  if (!paths.length) return 0;
  const base = process.env.SUPABASE_URL.replace(/\/$/, '');
  const response = await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: 'DELETE',
    headers: getSupabaseApiKeyHeaders({
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify({ prefixes: paths })
  });
  if (!response.ok) throw new Error(`Storage delete ${bucket} ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return paths.length;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!process.env.SUPABASE_URL || !getAdminApiKey() || !process.env.CRON_SECRET) {
    return json(res, 503, { error: 'Purge environment is not configured.' });
  }
  const auth = req.headers.authorization || '';
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'Unauthorized' });

  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const encodedCutoff = encodeURIComponent(`lt.${cutoff}`);
  try {
    const expiredMedia = await supabaseRequest(`photos?deleted_at=${encodedCutoff}&is_encrypted=eq.false&select=id,object_path,bucket_id&limit=300`);
    const expiredNotes = await supabaseRequest(`notes?deleted_at=${encodedCutoff}&select=id&limit=300`);
    const media = expiredMedia || [];
    const notes = expiredNotes || [];
    const noteIds = notes.map((row) => row.id);
    let attachments = [];
    if (noteIds.length) {
      const filter = encodeURIComponent(`in.(${noteIds.join(',')})`);
      attachments = (await supabaseRequest(`note_attachments?note_id=${filter}&select=id,object_path&limit=500`)) || [];
    }

    const groups = new Map();
    for (const item of media) {
      const bucket = item.bucket_id || 'cloud-photos';
      if (!groups.has(bucket)) groups.set(bucket, []);
      groups.get(bucket).push(item.object_path);
    }
    let objectsRemoved = 0;
    for (const [bucket, paths] of groups) objectsRemoved += await removeObjects(bucket, paths);
    if (attachments.length) objectsRemoved += await removeObjects('note-attachments', attachments.map((item) => item.object_path));

    if (media.length) {
      const ids = encodeURIComponent(`in.(${media.map((item) => item.id).join(',')})`);
      await supabaseRequest(`photos?id=${ids}`, { method: 'DELETE' });
    }
    if (notes.length) {
      const ids = encodeURIComponent(`in.(${noteIds.join(',')})`);
      await supabaseRequest(`notes?id=${ids}`, { method: 'DELETE' });
    }
    const expiredAlbums = await supabaseRequest(`albums?deleted_at=${encodedCutoff}&is_encrypted=eq.false&select=id&limit=300`);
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
      objectsRemoved
    });
  } catch (error) {
    console.error('Cloud-in trash purge failed:', error);
    return json(res, 500, { error: 'Trash cleanup failed.' });
  }
}
