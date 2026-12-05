# Cloud-in v2.2.2 — Backup Center action order

- Restored the per-backup `Pulihkan` action in the cloud backup list; the previous v2.2.1 row renderer had dropped it while adding delete.
- Each cloud backup now displays actions in the requested order: **Hapus (icon) → Unduh (icon) → Pulihkan**.
- Preserved the Backup Center `Pilih` mode and its multi-select delete widget. Individual delete remains available as a trash icon with confirmation.
- Restore uses the existing protected cloud restore flow, including owner-scoped download and ZIP validation/merge.
- Updated package version to `2.2.2`, asset query versions to `2.2.2`, and Service Worker cache to `cloudin-shell-v30`.
- No SQL migration or Environment Variable change required.
