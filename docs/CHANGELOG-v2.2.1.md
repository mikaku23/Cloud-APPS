# Cloud-in v2.2.1 — stability and data-flow fixes

- Topbar order: Online, Search, Select, Add, Theme, Install PWA.
- Album media previews use bucket-aware signed URLs and support both image and video preview/detail.
- Delete All Data removes owner application tables, referenced media/attachments/custom category icons, IndexedDB offline stores, and application preferences; it intentionally retains login session, backup provenance and all cloud backup records/files.
- The literal term `Backup` is protected from substring translation.
- Backup Center supports per-archive download/delete and multi-select deletion.
- Progress dialogs cannot be dismissed by close/backdrop/Escape/Android Back while an operation is active.
- Album restore maps backup album IDs to existing albums by ID or the unique `(owner_id, name, media_type)` key before restoring media, avoiding duplicate key failures after default albums have been recreated.
- Browser/Android Back restores nested SPA navigation snapshots.
- No new database migration is required.
