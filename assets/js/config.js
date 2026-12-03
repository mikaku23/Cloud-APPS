/*
 * Public browser configuration loader.
 * Supabase publishable key and restricted Google Picker API key are public.
 * OAuth client secret, Supabase service-role key, and Tigris credentials stay server-side.
 */
(() => {
  const local = window.CLOUDIN_LOCAL_CONFIG || window.AURA_LOCAL_CONFIG || {};
  window.CLOUDIN_CONFIG = {
    url: local.url || '',
    anonKey: local.anonKey || '',
    googlePickerApiKey: local.googlePickerApiKey || '',
    googleCloudProjectNumber: local.googleCloudProjectNumber || '',
    tigrisEnabled: local.tigrisEnabled === true,
    async load() {
      if (this.url && this.anonKey) return this;
      try {
        const response = await fetch('/api/config', { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (!response.ok) throw new Error('Public configuration endpoint is not available');
        const payload = await response.json();
        this.url ||= payload.url || '';
        this.anonKey ||= payload.anonKey || '';
        this.googlePickerApiKey ||= payload.googlePickerApiKey || '';
        this.googleCloudProjectNumber ||= payload.googleCloudProjectNumber || '';
        this.tigrisEnabled = payload.tigrisEnabled === true;
      } catch (_) {
        // A local static server may not expose Vercel functions; local config is optional.
      }
      return this;
    }
  };
})();
