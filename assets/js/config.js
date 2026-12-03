/*
 * Public browser configuration loader.
 * Vercel serves SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY (or legacy anon) from /api/config.
 * For local preview, create config.local.js from config.local.example.js.
 * Only the Supabase publishable/anon key belongs here; never use service_role.
 */
(() => {
  const local = window.CLOUDIN_LOCAL_CONFIG || window.AURA_LOCAL_CONFIG || {};
  window.CLOUDIN_CONFIG = {
    url: local.url || "",
    anonKey: local.anonKey || "",
    async load() {
      if (this.url && this.anonKey) return this;
      try {
        const response = await fetch("/api/config", { headers: { Accept: "application/json" }, cache: "no-store" });
        if (!response.ok) throw new Error("Public configuration endpoint is not available");
        const payload = await response.json();
        this.url ||= payload.url || "";
        this.anonKey ||= payload.anonKey || "";
      } catch (_) {
        // A local static server may not expose Vercel functions; local config is optional.
      }
      return this;
    }
  };
})();
