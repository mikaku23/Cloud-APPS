const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "deepseek/deepseek-chat";

function send(res, status, body) { res.status(status).setHeader("Content-Type", "application/json; charset=utf-8").json(body); }

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method tidak diizinkan." });
  const origin = req.headers.origin;
  if (origin && origin !== `https://${req.headers.host}` && origin !== `http://${req.headers.host}`) return send(res, 403, { error: "Origin tidak diizinkan." });
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!supabaseUrl || !publishableKey || !apiKey) return send(res, 503, { error: "AI belum dikonfigurasi. Periksa environment variables server." });
  const auth = req.headers.authorization || "";
  const accessToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!accessToken) return send(res, 401, { error: "Sesi login tidak ditemukan." });
  try {
    const verify = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, { headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` } });
    if (!verify.ok) return send(res, 401, { error: "Sesi login tidak valid atau sudah berakhir." });
    const body = req.body || {};
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
    if (!prompt) return send(res, 400, { error: "Pertanyaan masih kosong." });
    const context = body.context && typeof body.context === "object" ? JSON.stringify(body.context).slice(0, 12000) : "{}";
    const response = await fetch(OPENROUTER_URL, { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": process.env.APP_URL || `https://${req.headers.host}`, "X-Title": "Cloud-in", "Content-Type": "application/json" }, body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: "Kamu adalah Asisten AI Cloud-in. Jawab dalam Bahasa Indonesia, ringkas, teliti, dan berbasis konteks yang diberikan. Jangan mengaku telah melakukan tindakan. Jangan meminta atau menampilkan password, PIN, token, API key, atau data Private Vault. Untuk saran keuangan, jelaskan bahwa itu estimasi berdasarkan data yang tersedia, bukan kepastian. Jika data kurang, katakan dengan jelas. Konteks aplikasi (JSON): " + context }, { role: "user", content: prompt }], temperature: 0.25, max_tokens: 900, stream: false }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return send(res, 502, { error: result?.error?.message || "Layanan AI sedang tidak tersedia." });
    const content = result?.choices?.[0]?.message?.content;
    const answer = Array.isArray(content) ? content.map((part) => part.text || "").join("\n") : String(content || "");
    if (!answer.trim()) return send(res, 502, { error: "AI tidak memberikan jawaban." });
    return send(res, 200, { answer: answer.trim(), model: MODEL });
  } catch (error) {
    console.error("Cloud-in assistant failed:", error?.message || error);
    return send(res, 502, { error: "Koneksi ke layanan AI gagal. Coba lagi beberapa saat." });
  }
}
