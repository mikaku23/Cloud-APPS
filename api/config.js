export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  const url = process.env.SUPABASE_URL || "";
  const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  if (!url || !anonKey) {
    return res.status(503).json({ error: "Supabase configuration is missing." });
  }
  // The publishable/anon key is intentionally public and must be protected by RLS.
  return res.status(200).json({ url, anonKey });
}
