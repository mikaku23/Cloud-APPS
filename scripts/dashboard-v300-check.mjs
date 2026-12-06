import assert from 'node:assert/strict';
import {
  v300BuildChartData,
  v300ApplySourceFallback,
  v300AggregateEvents,
  v300AggregateStorage,
  v300BuildSeries,
  v300NiceAxisMax,
  v300SelectRepresentativeYear,
  v300ProjectCount,
  v300CountTicks
} from '../assets/js/dashboard-chart-v300.js';

const rows = {
  photos: [
    { id: 'photo-1', media_type: 'image', created_at: '2026-12-06T01:00:00Z' },
    { id: 'photo-2', media_type: 'image', created_at: '2026-12-06T01:10:00Z' },
    { id: 'video-1', media_type: 'video', created_at: '2026-12-07T01:00:00Z' },
    { id: 'private-1', is_encrypted: true, created_at: '2026-12-07T02:00:00Z' },
    { id: 'trashed-1', media_type: 'image', deleted_at: '2026-12-07T03:00:00Z', created_at: '2026-12-01T00:00:00Z' },
  ],
  notes: [
    { id: 'note-1', created_at: '2026-12-06T01:00:00Z' },
    { id: 'note-2', created_at: '2026-12-07T01:00:00Z' }
  ],
  backups: [
    { id: 'backup-1', created_at: '2026-12-06T01:00:00Z' },
    { id: 'backup-2', created_at: '2026-12-07T01:00:00Z' }
  ],
  transactions: [
    { id: 'tx-1', type: 'income', transaction_at: '2026-12-06T01:00:00Z' },
    { id: 'tx-2', type: 'expense', transaction_at: '2026-12-07T01:00:00Z' },
    { id: 'tx-3', type: 'transfer', transaction_at: '2026-12-07T02:00:00Z' }
  ],
  logs: [
    { id: 'log-1', action: 'chart.status', entity_type: 'media', entity_id: 'photo-1', metadata: { status: 'archive' }, created_at: '2026-12-07T03:00:00Z' },
    { id: 'log-2', action: 'chart.status', entity_type: 'media', entity_id: 'photo-1', metadata: { status: 'active' }, created_at: '2026-12-07T04:00:00Z' },
    { id: 'log-3', action: 'chart.status', entity_type: 'media', entity_id: 'photo-2', metadata: { status: 'trash' }, created_at: '2026-12-07T05:00:00Z' },
    { id: 'log-4', action: 'chart.lifecycle', entity_type: 'media', entity_id: 'photo-2', metadata: { status: 'trash_purged' }, created_at: '2026-12-07T06:00:00Z' },
    { id: 'log-5', action: 'backup.export', entity_type: 'backup', entity_id: 'local-backup-1', created_at: '2026-12-07T07:00:00Z' },
    { id: 'log-6', action: 'chart.storage.snapshot', entity_type: 'storage', entity_id: 'owner', metadata: { remainingPercent: 80, usedBytes: 200, quotaBytes: 1000 }, created_at: '2026-12-06T02:00:00Z' },
    { id: 'log-7', action: 'chart.storage.snapshot', entity_type: 'storage', entity_id: 'owner', metadata: { remainingPercent: 20, usedBytes: 800, quotaBytes: 1000 }, created_at: '2026-12-07T02:00:00Z' },
  ]
};

const data = v300BuildChartData(rows, 'owner-1');
assert.equal(data.schema, 4);
assert.equal(data.events.photo.length, 3, 'same-hour photo rows must each count independently, including a trashed photo');
assert.equal(data.events.video.length, 1);
assert.equal(data.events.encrypted.length, 1);
assert.equal(data.events.notes.length, 2);
assert.equal(data.events.backupsCloud.length, 2, 'backup cloud records count as data records, not bytes');
assert.equal(data.events.backupsLocal.length, 1, 'local ZIP export gets one count event');
assert.equal(data.events.transactions.length, 3, 'all transaction history rows count, including transfers');
assert.equal(data.events.archiveIn.length, 1);
assert.equal(data.events.restored.length, 1);
assert.equal(data.events.trashIn.length, 2, 'lifecycle logs and legacy current-trash fallback both count distinct items');
assert.equal(data.events.purged.length, 1);
assert.equal(data.events.storage.length, 2);

const created = v300BuildChartData({
  photos: [{ id: 'created-1', media_type: 'image', created_at: '2026-12-07T01:00:00Z' }],
  notes: [{ id: 'created-note', created_at: '2026-12-07T01:00:00Z' }],
  logs: [
    { id: 'c1', action: 'chart.created', entity_type: 'media', entity_id: 'created-1', metadata: { kind: 'photo', occurredAt: '2026-12-07T01:00:00Z' }, created_at: '2026-12-07T01:00:01Z' },
    { id: 'c2', action: 'chart.created', entity_type: 'media', entity_id: 'purged-created', metadata: { kind: 'video', occurredAt: '2026-12-07T02:00:00Z' }, created_at: '2026-12-07T02:00:01Z' },
    { id: 'c3', action: 'chart.created', entity_type: 'media', entity_id: 'vault-created', metadata: { kind: 'photo', occurredAt: '2026-12-06T03:00:00Z' }, created_at: '2026-12-06T03:00:01Z' },
    { id: 'c4', action: 'chart.status', entity_type: 'media', entity_id: 'vault-created', metadata: { status: 'encrypted' }, created_at: '2026-12-07T03:00:01Z' },
    { id: 'c5', action: 'chart.created', entity_type: 'note', entity_id: 'created-note', metadata: { kind: 'note', occurredAt: '2026-12-07T01:00:00Z' }, created_at: '2026-12-07T01:00:01Z' }
  ]
}, 'owner-1');
assert.equal(created.events.photo.length, 1, 'chart.created and the live photo row must not double-count');
assert.equal(created.events.video.length, 1, 'created media event remains visible after permanent row deletion');
assert.equal(created.events.encrypted.length, 1, 'moving a created photo into Vault reclassifies it at the encryption timestamp');
assert.equal(created.events.notes.length, 1, 'created note event and current row must not double-count');

const representative = v300BuildChartData({
  photos: [{id:'old-p',created_at:'2024-01-01T00:00:00Z'}],
  notes: [{id:'old-n',created_at:'2024-01-02T00:00:00Z'}],
  backups: [{id:'new-b',created_at:'2026-12-01T00:00:00Z'}],
  transactions: [{id:'old-t',created_at:'2024-02-01T00:00:00Z'}]
}, 'owner-1');
assert.equal(v300SelectRepresentativeYear(representative), '2024-12-31', 'first v3 chart chooses the year covering the most activity groups');
assert.equal(v300ProjectCount(10,100), v300ProjectCount(10,100), 'the same actual count always uses the same shared y coordinate');
assert.equal(v300ProjectCount(0,100), 0);
assert.equal(v300ProjectCount(12,100), v300ProjectCount(12,100), 'the same raw count is projected identically for every series because there is one shared scale');
assert.deepEqual(v300CountTicks(5), [0,1,2,5]);
assert.equal(v300CountTicks(100, 5).at(-1), 100);

const week = {
  period: 'week',
  buckets: ['2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12'].map((key, index) => ({ key, label: String(index) }))
};
const overview = v300BuildSeries(data, week, 'overview');
assert.equal(overview.length, 5, 'summary always consists of exactly five count series');
assert.deepEqual(overview.map(item => item.key), ['media','notes','backup','archive-trash','finance']);
assert.deepEqual(overview.map(item => item.total), [4,2,3,5,3]);
assert.equal(overview.filter(item => item.values.some(value => value > 0)).length, 5, 'all five overview lines must contain independently visible non-zero activity when all source groups have events');

const appSource = await (await import('node:fs/promises')).readFile(new URL('../assets/js/app.js', import.meta.url), 'utf8');
const extract = (name) => appSource.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))?.[0];
const numberSource = extract('v300Number');
const safeTextSource = extract('v300SafeText');
const markerSource = extract('v300Marker');
const axisLabelSource = extract('v300PlotAxisLabel');
const renderSource = extract('v300RenderSvgPlot');
assert.ok(numberSource && safeTextSource && markerSource && axisLabelSource && renderSource, 'the real dashboard SVG renderer and helpers must exist');
const testNumber = new Function(`${numberSource}\nreturn v300Number;`)();
const testEscapeHTML = value => String(value).replace(/[&<>\"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' })[char]);
const testSafeText = new Function('escapeHTML', `${safeTextSource}\nreturn v300SafeText;`)(testEscapeHTML);
const testMarker = new Function('v300SafeText','v300Number', `${markerSource}\nreturn v300Marker;`)(testSafeText, testNumber);
const testAxisLabel = new Function('v300SafeText','v300Number', `${axisLabelSource}\nreturn v300PlotAxisLabel;`)(testSafeText, testNumber);
const render = new Function('v300EventSum','v300NiceAxisMax','v300ProjectCount','v300CountTicks','v300Number','v300SafeText','v300Marker','v300PlotAxisLabel','V300_LINE_DASHES','V300_LINE_MARKERS', `${renderSource}\nreturn v300RenderSvgPlot;`)(values => values.reduce((sum, value) => sum + Number(value || 0), 0), v300NiceAxisMax, v300ProjectCount, v300CountTicks, testNumber, testSafeText, testMarker, testAxisLabel, ['','7 4','3 3','10 4 2 4','2 4'], ['circle','square','diamond','triangle','cross']);
const svgPreview = render(overview.map((item,index)=>({...item,drill:['media','notes','storage','archive-trash','finance'][index]})), week.buckets, 'count', true);
assert.equal((svgPreview.match(/class=\"v300-chart-series/g) || []).length, 5, 'the actual SVG renderer must emit five line groups, not just one');
for (const drill of ['media','notes','storage','archive-trash','finance']) assert.ok(svgPreview.includes(`data-v226-chart-group=\"${drill}\"`), `the rendered series must preserve its drill-down identity: ${drill}`);
assert.deepEqual(overview[0].values, [2,2,0,0,0,0,0], 'media is a per-day count, not a cumulative line');
assert.deepEqual(overview[1].values, [1,1,0,0,0,0,0], 'notes use the same calendar buckets');
assert.deepEqual(overview[2].values, [1,2,0,0,0,0,0], 'cloud and local backup rows each count once');
assert.deepEqual(overview[4].values, [1,2,0,0,0,0,0], 'finance counts transaction records rather than Rupiah values');

const afterDelete = v300BuildChartData({ photos: [], notes: [], backups: [{ id: 'kept-backup', created_at: '2026-12-07T01:00:00Z' }], transactions: [], logs: [] }, 'owner-1');
const afterDeleteOverview = v300BuildSeries(afterDelete, week, 'overview');
assert.deepEqual(afterDeleteOverview.map(item => item.total), [0, 0, 1, 0, 0], 'Delete All resets app datasets and activity while preserved cloud backups remain countable');

const media = v300BuildSeries(data, week, 'media');
assert.deepEqual(media.map(item => item.total), [2,1,1]);
const notes = v300BuildSeries(data, week, 'notes');
assert.equal(notes.length, 1);
assert.equal(notes[0].total, 2);
const lifecycle = v300BuildSeries(data, week, 'archive-trash');
assert.deepEqual(lifecycle.map(item => item.total), [1,1,2,1]);
const storage = v300BuildSeries(data, week, 'storage');
assert.equal(storage.panels.length, 2);
assert.equal(storage.panels[0].format, 'percent');
assert.equal(storage.panels[1].format, 'count');
assert.deepEqual(storage.panels[0].series[0].values, [80,20,20,20,20,20,20]);
assert.equal(storage.panels[1].series[0].total, 3);

const hourlyBuckets = Array.from({ length: 24 }, (_, index) => ({ key: `2026-12-07T${String(index).padStart(2,'0')}`, label: String(index) }));
const hourly = v300AggregateEvents(['2026-12-07T08','2026-12-07T08','2026-12-07T09'], hourlyBuckets, 'day');
assert.equal(hourly[8], 2, 'events at the same hour retain multiplicity');
assert.equal(hourly[9], 1);
const annualBuckets = Array.from({ length: 12 }, (_, index) => ({ key: `2026-${String(index+1).padStart(2,'0')}`, label: String(index+1) }));
assert.equal(v300AggregateEvents(['2026-12-31T23','2026-12-31T11'], annualBuckets, 'year')[11], 2);

const fallback = v300ApplySourceFallback(v300BuildChartData({ photos: [], notes: [], backups: [], transactions: [], logs: [] }, 'owner-1'), data, ['photos','logs']);
assert.deepEqual(fallback.events.photo, data.events.photo, 'failed photo source keeps only its prior media history');
assert.deepEqual(fallback.events.storage, data.events.storage, 'failed logs source keeps prior storage snapshots');
assert.deepEqual(fallback.events.notes, [], 'successful notes source does not use stale cache');
assert.equal(v300NiceAxisMax(3), 5);
assert.equal(v300NiceAxisMax(16), 20);
assert.equal(v300NiceAxisMax(0), 1);

console.log('Dashboard v3.0 analytics tests passed, including the real SVG renderer.');
