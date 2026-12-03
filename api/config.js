export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const url = process.env.SUPABASE_URL || '';
  const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  if (!url || !anonKey) return res.status(503).json({ error: 'Supabase configuration is missing.' });
  // These values are intentionally public: the Picker API key is restricted to
  // the production website and Google Picker/Drive APIs. Never expose OAuth secrets.
  return res.status(200).json({
    url,
    anonKey,
    googlePickerApiKey: process.env.GOOGLE_PICKER_API_KEY || '',
    googleCloudProjectNumber: process.env.GOOGLE_CLOUD_PROJECT_NUMBER || '',
    tigrisEnabled: process.env.TIGRIS_ENABLED === 'true'
  });
}
