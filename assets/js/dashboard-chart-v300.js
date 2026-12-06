const TZ = 'Asia/Jakarta';
const fmtParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
});

export const V300_CHART_COLORS = Object.freeze({
  media: '#55b8f2', notes: '#ad91fb', backup: '#f2b45d', lifecycle: '#55d6bb', finance: '#f18db7',
  photo: '#55b8f2', video: '#ad91fb', encrypted: '#55d6bb', archive: '#f2b45d', restored: '#7da8f7', trash: '#f18d9c', purged: '#e5a7ef',
  storage: '#55d6bb', income: '#55d6bb', expense: '#f18d9c', transfer: '#ad91fb'
});

export function v300EventHourKey(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const p = Object.fromEntries(fmtParts.formatToParts(date).map(part => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}

function sortedEventKeys(events) {
  // Preserve one entry per record/event. Repeated timestamps are separate data rows.
  return (events || []).map(value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}$/.test(value) ? value : v300EventHourKey(value)).filter(Boolean).sort();
}
function logEventKey(log) {
  return v300EventHourKey(log?.created_at);
}
function isVideo(row) {
  const type = String(row?.media_type || row?.mime_type || '').toLowerCase();
  return type === 'video' || type.startsWith('video/');
}

export function v300BuildChartData(raw = {}, ownerId = '') {
  const events = {
    photo: [], video: [], encrypted: [], notes: [], backupsCloud: [], backupsLocal: [],
    archiveIn: [], restored: [], trashIn: [], purged: [], transactions: [],
    transactionsIncome: [], transactionsExpense: [], transactionsOther: [], storage: []
  };
  const logs = [...(raw.logs || [])].filter(log => log && log.created_at).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const latestMediaStatus = new Map();
  const createdMediaRecords = new Map();
  const createdNoteRecords = new Map();
  const hasLifecycleStatus = new Set();
  const statusDedupe = new Map();

  for (const log of logs) {
    const at = logEventKey(log);
    if (!at) continue;
    const meta = log.metadata || {};
    if (log.action === 'chart.created' && log.entity_type && log.entity_id) {
      const entityId = String(log.entity_id);
      const occurredAt = meta.occurredAt || log.created_at;
      if (log.entity_type === 'media') {
        const kind = String(meta.kind || 'photo').toLowerCase();
        if (['photo','video','encrypted'].includes(kind) && !createdMediaRecords.has(entityId)) {
          createdMediaRecords.set(entityId, { kind, at: v300EventHourKey(occurredAt) || at });
        }
      } else if (log.entity_type === 'note' && !createdNoteRecords.has(entityId)) {
        createdNoteRecords.set(entityId, v300EventHourKey(occurredAt) || at);
      }
    } else if (log.action === 'chart.status' && log.entity_type && log.entity_id) {
      const id = `${log.entity_type}:${log.entity_id}`;
      const status = String(meta.status || '').toLowerCase();
      const previous = latestMediaStatus.get(id);
      if (status === 'encrypted') latestMediaStatus.set(id, { status, at, createdAt: log.created_at });
      else if (['archive', 'trash', 'active'].includes(status)) {
        latestMediaStatus.set(id, { status, at, createdAt: log.created_at });
        const dedupeKey = `${id}:${status}`;
        const last = statusDedupe.get(dedupeKey);
        const timestamp = new Date(log.created_at).getTime();
        // UI wrappers may observe the same successful transition. Treat duplicate writes
        // within five seconds as one event, while retaining later genuine transitions.
        if (!last || timestamp - last > 5000) {
          if (status === 'archive') events.archiveIn.push(at);
          if (status === 'trash') events.trashIn.push(at);
          if (status === 'active') events.restored.push(at);
          statusDedupe.set(dedupeKey, timestamp);
        }
        hasLifecycleStatus.add(`${log.entity_type}:${log.entity_id}:${status}`);
      }
    } else if (log.action === 'chart.lifecycle') {
      const status = String(meta.status || '').toLowerCase();
      if (status === 'trash_purged' || status === 'archive_purged') events.purged.push(at);
    } else if (log.action === 'chart.storage.snapshot') {
      const percent = Number(meta.remainingPercent);
      if (Number.isFinite(percent)) {
        events.storage.push({
          key: at,
          remainingPercent: Math.max(0, Math.min(100, percent)),
          usedBytes: Math.max(0, Number(meta.usedBytes) || 0),
          quotaBytes: Math.max(0, Number(meta.quotaBytes) || 0)
        });
      }
    } else if (log.action === 'backup.export') {
      events.backupsLocal.push(at);
    }
  }

  for (const [id, created] of createdMediaRecords) {
    const latest = latestMediaStatus.get(`media:${id}`);
    if (latest?.status === 'encrypted') events.encrypted.push(latest.at);
    else events[created.kind === 'video' ? 'video' : created.kind === 'encrypted' ? 'encrypted' : 'photo'].push(created.at);
  }

  for (const row of raw.photos || []) {
    const id = String(row.id || '');
    if (createdMediaRecords.has(id)) continue;
    const at = v300EventHourKey(row.created_at || row.taken_at);
    if (!at) continue;
    if (row.is_encrypted) {
      const encrypted = latestMediaStatus.get(`media:${row.id}`);
      events.encrypted.push(encrypted?.status === 'encrypted' ? encrypted.at : at);
    } else if (isVideo(row)) events.video.push(at);
    else events.photo.push(at);

    // Legacy rows can be represented without reading file names, paths or private payloads.
    if (row.deleted_at && !hasLifecycleStatus.has(`media:${row.id}:trash`)) {
      const trashAt = v300EventHourKey(row.deleted_at);
      if (trashAt) events.trashIn.push(trashAt);
    } else if (row.is_archived && !row.deleted_at && !hasLifecycleStatus.has(`media:${row.id}:archive`)) {
      const archiveAt = v300EventHourKey(row.created_at || row.taken_at);
      if (archiveAt) events.archiveIn.push(archiveAt);
    }
  }

  for (const [id, at] of createdNoteRecords) events.notes.push(at);

  for (const row of raw.notes || []) {
    if (createdNoteRecords.has(String(row.id || ''))) continue;
    const at = v300EventHourKey(row.created_at);
    if (at) events.notes.push(at);
    if (row.deleted_at && !hasLifecycleStatus.has(`note:${row.id}:trash`)) {
      const trashAt = v300EventHourKey(row.deleted_at);
      if (trashAt) events.trashIn.push(trashAt);
    } else if (row.is_archived && !row.deleted_at && !hasLifecycleStatus.has(`note:${row.id}:archive`)) {
      const archiveAt = v300EventHourKey(row.updated_at || row.created_at);
      if (archiveAt) events.archiveIn.push(archiveAt);
    }
  }

  for (const row of raw.backups || []) {
    const at = v300EventHourKey(row.created_at);
    if (at) events.backupsCloud.push(at);
  }
  for (const row of raw.transactions || []) {
    const at = v300EventHourKey(row.transaction_at || row.created_at);
    if (!at) continue;
    events.transactions.push(at);
    const type = String(row.type || '').toLowerCase();
    if (type === 'income') events.transactionsIncome.push(at);
    else if (type === 'expense') events.transactionsExpense.push(at);
    else events.transactionsOther.push(at);
  }

  for (const key of [
    'photo', 'video', 'encrypted', 'notes', 'backupsCloud', 'backupsLocal', 'archiveIn',
    'restored', 'trashIn', 'purged', 'transactions', 'transactionsIncome', 'transactionsExpense', 'transactionsOther'
  ]) events[key] = sortedEventKeys(events[key]);
  events.storage.sort((a, b) => a.key.localeCompare(b.key));

  return {
    schema: 4,
    ownerId,
    appVersion: '3.0.0',
    savedAt: new Date().toISOString(),
    source: 'supabase-confirmed',
    events
  };
}

export function v300ApplySourceFallback(data, previous, failedSources = []) {
  if (!data?.events || !previous?.events) return data;
  const failed = new Set(failedSources);
  const fallback = (keys) => keys.forEach(key => {
    if (Array.isArray(previous.events[key])) data.events[key] = [...previous.events[key]];
  });
  if (failed.has('photos')) fallback(['photo', 'video', 'encrypted']);
  if (failed.has('notes')) fallback(['notes']);
  if (failed.has('backups')) fallback(['backupsCloud']);
  if (failed.has('transactions')) fallback(['transactions', 'transactionsIncome', 'transactionsExpense', 'transactionsOther']);
  if (failed.has('logs')) fallback(['encrypted', 'backupsLocal', 'archiveIn', 'restored', 'trashIn', 'purged', 'storage']);
  data.preservedGroups = [...failed];
  return data;
}

export function v300AggregateEvents(events = [], buckets = [], period = 'week') {
  const totals = new Map(buckets.map(bucket => [bucket.key, 0]));
  for (const value of events || []) {
    const hourKey = typeof value === 'string' ? value : value?.key;
    if (!hourKey) continue;
    const dayKey = hourKey.slice(0, 10);
    const target = period === 'day' ? hourKey.slice(0, 13) : period === 'year' ? dayKey.slice(0, 7) : dayKey;
    if (totals.has(target)) totals.set(target, totals.get(target) + 1);
  }
  return buckets.map(bucket => totals.get(bucket.key) || 0);
}

export function v300AggregateStorage(snapshots = [], buckets = [], period = 'week') {
  const sorted = [...(snapshots || [])].filter(item => item && item.key && Number.isFinite(Number(item.remainingPercent))).sort((a, b) => a.key.localeCompare(b.key));
  let cursor = 0;
  let last = null;
  return buckets.map(bucket => {
    const bucketEnd = period === 'day' ? `${bucket.key.slice(0, 13)}` : period === 'year' ? `${bucket.key}-99` : `${bucket.key}T23`;
    while (cursor < sorted.length && sorted[cursor].key <= bucketEnd) last = sorted[cursor++];
    return last ? Number(last.remainingPercent) : null;
  });
}

export function v300BuildSeries(data, range, mode = 'overview') {
  const events = data?.events || {};
  const aggregate = key => v300AggregateEvents(events[key] || [], range.buckets, range.period);
  const add = (...arrays) => range.buckets.map((_, index) => arrays.reduce((sum, values) => sum + (Number(values[index]) || 0), 0));
  const make = (key, label, color, keys = [key]) => {
    const values = keys.length === 1 ? aggregate(keys[0]) : add(...keys.map(aggregate));
    return { key, label, color, format: 'count', values, total: values.reduce((sum, value) => sum + value, 0) };
  };
  if (mode === 'overview') return [
    make('media', 'Foto · Video · Enkripsi', V300_CHART_COLORS.media, ['photo', 'video', 'encrypted']),
    make('notes', 'Catatan', V300_CHART_COLORS.notes),
    make('backup', 'Backup dibuat', V300_CHART_COLORS.backup, ['backupsCloud', 'backupsLocal']),
    make('archive-trash', 'Arsip · Sampah', V300_CHART_COLORS.lifecycle, ['archiveIn', 'restored', 'trashIn', 'purged']),
    make('finance', 'Transaksi', V300_CHART_COLORS.finance, ['transactions'])
  ];
  if (mode === 'media') return [
    make('photo', 'Foto', V300_CHART_COLORS.photo),
    make('video', 'Video', V300_CHART_COLORS.video),
    make('encrypted', 'Enkripsi', V300_CHART_COLORS.encrypted)
  ];
  if (mode === 'notes') return [make('notes', 'Catatan dibuat', V300_CHART_COLORS.notes)];
  if (mode === 'storage') return {
    panels: [
      { title: 'Sisa penyimpanan', subtitle: 'Persentase kapasitas yang masih tersedia', format: 'percent', series: [{ key: 'storage', label: 'Sisa storage', color: V300_CHART_COLORS.storage, format: 'percent', values: v300AggregateStorage(events.storage || [], range.buckets, range.period) }] },
      { title: 'Backup dibuat', subtitle: 'Jumlah backup baru per periode', format: 'count', series: [make('backup', 'Backup', V300_CHART_COLORS.backup, ['backupsCloud', 'backupsLocal'])] }
    ]
  };
  if (mode === 'archive-trash') return [
    make('archive', 'Masuk arsip', V300_CHART_COLORS.archive, ['archiveIn']),
    make('restored', 'Dipulihkan', V300_CHART_COLORS.restored, ['restored']),
    make('trash', 'Masuk sampah', V300_CHART_COLORS.trash, ['trashIn']),
    make('purged', 'Dihapus permanen', V300_CHART_COLORS.purged, ['purged'])
  ];
  if (mode === 'finance') return [
    make('transactions', 'Jumlah transaksi', V300_CHART_COLORS.finance, ['transactions'])
  ];
  return v300BuildSeries(data, range, 'overview');
}


export function v300SelectRepresentativeYear(data = {}) {
  const events = data?.events || {};
  const groups = [
    ['photo','video','encrypted'], ['notes'], ['backupsCloud','backupsLocal'],
    ['archiveIn','restored','trashIn','purged'], ['transactions']
  ];
  const years = new Map();
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
    for (const key of groups[groupIndex]) for (const value of events[key] || []) {
      const year = String(value).slice(0, 4);
      if (!/^\d{4}$/.test(year)) continue;
      if (!years.has(year)) years.set(year, { coverage: new Set(), total: 0 });
      const item = years.get(year); item.coverage.add(groupIndex); item.total += 1;
    }
  }
  const ranked = [...years.entries()].sort((a,b) => b[1].coverage.size - a[1].coverage.size || b[1].total - a[1].total || b[0].localeCompare(a[0]));
  const year = ranked[0]?.[0] || String(new Date().getFullYear());
  return `${year}-12-31`;
}


export function v300ProjectCount(value, maximum) {
  const max = Math.max(1, Number(maximum) || 1);
  return Math.log1p(Math.max(0, Number(value) || 0)) / Math.log1p(max);
}

export function v300CountTicks(maximum, targetCount = 5) {
  const max = Math.max(1, Number(maximum) || 1);
  const candidates = [0];
  const topPower = Math.floor(Math.log10(max));
  for (let exponent = 0; exponent <= topPower; exponent++) {
    const power = 10 ** exponent;
    for (const factor of [1, 2, 5]) {
      const value = factor * power;
      if (value <= max && !candidates.includes(value)) candidates.push(value);
    }
  }
  if (!candidates.includes(max)) candidates.push(max);
  candidates.sort((a, b) => a - b);
  if (candidates.length <= targetCount) return candidates;
  const selected = [];
  for (let index = 0; index < targetCount; index++) {
    const candidate = candidates[Math.round(index * (candidates.length - 1) / (targetCount - 1))];
    if (selected.at(-1) !== candidate) selected.push(candidate);
  }
  return selected;
}

export function v300NiceAxisMax(value) {
  const max = Math.max(0, Number(value) || 0);
  if (max <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(max)));
  const scaled = max / power;
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return step * power;
}
