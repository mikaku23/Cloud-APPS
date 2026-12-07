import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const js = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
let checks = 0;
function test(name, fn) {
  try { fn(); checks += 1; console.log(`  ✓ ${name}`); }
  catch (error) { error.message = `${name}: ${error.message}`; throw error; }
}
function source(name) {
  const match = js.match(new RegExp(`function ${name}\\([^]*?\\n\\}`));
  assert.ok(match, `function ${name} must exist`);
  return match[0];
}
function extractConst(name) {
  const match = js.match(new RegExp(`const ${name}=\\[[^]*?\\];`));
  assert.ok(match, `const ${name} must exist`);
  return match[0];
}
const keys = ['photo','video','encrypted','notes','backup','backup_export','archive','archive_restore','trash','trash_restore','trash_permanent','income','expense','finance_other','storage_pct'];
const hourKey = new Function(source('v226HourKey') + '\nreturn v226HourKey;')();
const build = new Function('V226_SERIES_KEYS','v226HourKey',source('v226BuildChartSeries')+'\nreturn v226BuildChartSeries;')(keys,hourKey);
const rangeFn = new Function('V226_CHART_PERIODS','dateKeyFromDate',source('v226DateKeyParts')+'\n'+source('v226UtcDateKey')+'\n'+source('v226RangeBuckets')+'\nreturn v226RangeBuckets;')(new Set(['day','week','month','year']),()=> '2026-12-09');
const aggregateEvents = new Function(source('v226AggregateEvents')+'\nreturn v226AggregateEvents;')();
const aggregateSnapshots = new Function(source('v226AggregateSnapshots')+'\nreturn v226AggregateSnapshots;')();
const make = new Function('V226_CHART_PERIODS','v226AggregateEvents','v226AggregateSnapshots',source('v226MakeChartSeries')+'\nreturn v226MakeChartSeries;')(new Set(['day','week','month','year']),aggregateEvents,aggregateSnapshots);
const sharedIndex = new Function(source('v226SharedIndex')+'\nreturn v226SharedIndex;')();
const sharedIndexTick = new Function(source('v226SharedIndexTick')+'\nreturn v226SharedIndexTick;')();
const chartDash = new Function(source('v226ChartDashPattern')+'\nreturn v226ChartDashPattern;')();
const chartPoint = new Function(source('v226ChartPointMarkup')+'\nreturn v226ChartPointMarkup;')();
const render = new Function('escapeHTML','v226FormatMetric','v226SharedIndex','v226SharedIndexTick','v226ChartDashPattern','v226ChartPointMarkup',source('v226RenderSvgChart')+'\nreturn v226RenderSvgChart;')(
  value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
  value=>String(Math.round(Number(value)||0)),
  sharedIndex,
  sharedIndexTick,
  chartDash,
  chartPoint
);
const date = (day,hour='04:00:00') => `2026-12-${String(day).padStart(2,'0')}T${hour}+07:00`;
const log = (id,action,entity_type,entity_id,created_at,metadata={})=>({id,action,entity_type,entity_id,created_at,metadata});

const raw = {
  photos:[
    {id:'p1',media_type:'image',is_encrypted:false,created_at:date(6)},
    {id:'p2',media_type:'image',is_encrypted:false,created_at:date(7)},
    {id:'p3',media_type:'video',is_encrypted:false,created_at:date(9)},
    {id:'e1',media_type:'image',is_encrypted:true,created_at:date(10)}
  ],
  notes:[
    {id:'n1',created_at:date(6),is_archived:false,deleted_at:null},
    {id:'n2',created_at:date(9),is_archived:false,deleted_at:null}
  ],
  backups:[{id:'b1',created_at:date(6),size_bytes:900000000}],
  transactions:[
    {id:'t1',type:'income',transaction_at:date(6),created_at:date(6),amount:999999999},
    {id:'t2',type:'expense',transaction_at:date(7),created_at:date(7),amount:2},
    {id:'t3',type:'transfer',transaction_at:date(8),created_at:date(8),amount:500000000},
    {id:'t4',type:'income',transaction_at:date(9),created_at:date(9),amount:1}
  ],
  logs:[
    log('l1','chart.created','media','p1',date(6),{kind:'photo',createdAt:date(6)}),
    log('l2','chart.created','note','n1',date(6),{kind:'note',createdAt:date(6)}),
    log('l3','chart.created','note','n3',date(7),{kind:'note',createdAt:date(7)}),
    log('l4','chart.permanent_delete','note','n3',date(10),{kind:'note'}),
    log('l5','chart.created','media','e1',date(10),{kind:'encrypted',createdAt:date(10)}),
    log('l6','chart.status','note','n2',date(7),{status:'archive',previousStatus:'active'}),
    log('l7','chart.status','note','n2',date(8),{status:'active',previousStatus:'archive'}),
    log('l8','chart.status','media','p2',date(8),{status:'trash',previousStatus:'active'}),
    log('l9','chart.status','media','p2',date(9),{status:'active',previousStatus:'trash'}),
    log('l10','chart.storage.snapshot','storage',null,date(6),{remainingPct:90,quotaBytes:1000,usedBytes:100}),
    log('l11','chart.storage.snapshot','storage',null,date(9),{remainingPct:80,quotaBytes:1000,usedBytes:200}),
    log('l12','backup.export','backup',null,date(7),{})
  ]
};
const built = build(raw, 'owner-test');

// Runtime fixture: every category has deliberately different dates, units and quantities.
// The assertions verify actual app functions, not a separate chart mock.
const range = rangeFn('week','2026-12-09');
const series = built.series;
const dayValues = Object.fromEntries(keys.map(key=>[key,aggregateEvents(series[key],range.buckets,'week')]));
const summary = make({series},range,'overview');

test('week range uses Sunday through Saturday in the Asia/Jakarta calendar',()=>{
  assert.deepEqual(range.buckets.map(item=>item.key),['2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12']);
});
test('media rows and creation logs are deduplicated while photo, video and encrypted counts remain separate',()=>{
  assert.equal(dayValues.photo.reduce((a,b)=>a+b,0),2);
  assert.equal(dayValues.video.reduce((a,b)=>a+b,0),1);
  assert.equal(dayValues.encrypted.reduce((a,b)=>a+b,0),1);
});
test('notes count is based on note records/creation events, including an item later permanently deleted',()=>{
  assert.equal(dayValues.notes.reduce((a,b)=>a+b,0),3);
});
test('backup count combines cloud backup rows and successful local ZIP exports without counting bytes or duplicating cloud rows',()=>{
  assert.equal(dayValues.backup.reduce((a,b)=>a+b,0),1);
  assert.equal(dayValues.backup_export.reduce((a,b)=>a+b,0),1);
  const storage=summary.find(item=>item.key==='storage');
  assert.equal(storage.backupTotal,2);
  assert.equal(storage.values.length,7);
  const cloudLog=log('cloud-log','backup.cloud','backup','owner/cloud-backup.zip',date(6),{});
  const withCloudLog=build({photos:[],notes:[],backups:[{id:'cloud-row',object_path:'owner/cloud-backup.zip',created_at:date(6)}],transactions:[],logs:[cloudLog]},'owner-test');
  assert.equal(withCloudLog.series.backup.reduce((a,b)=>a+b[1],0),1,'row and creation log are one event');
  const deletedRow=build({photos:[],notes:[],backups:[],transactions:[],logs:[cloudLog]},'owner-test');
  assert.equal(deletedRow.series.backup.reduce((a,b)=>a+b[1],0),1,'cloud backup creation remains historical after the ZIP row is deleted');
});
test('archive and trash detail counts entry, restoration and permanent deletion as five separate event series',()=>{
  for(const key of ['archive','archive_restore','trash','trash_restore','trash_permanent'])assert.equal(dayValues[key].reduce((a,b)=>a+b,0),1,key);
});
test('finance series count transaction rows by type and ignore monetary values',()=>{
  assert.equal(dayValues.income.reduce((a,b)=>a+b,0),2);
  assert.equal(dayValues.expense.reduce((a,b)=>a+b,0),1);
  assert.equal(dayValues.finance_other.reduce((a,b)=>a+b,0),1);
  assert.equal(summary.find(item=>item.key==='finance').total,4);
});
test('storage snapshots use last known remaining percentage per calendar bucket and never invent zero',()=>{
  assert.deepEqual(aggregateSnapshots(series.storage_pct,range.buckets,'week'),[90,90,90,80,80,80,80]);
  const empty=make({series:{...series,storage_pct:[]}},range,'overview').find(item=>item.key==='storage');
  assert.equal(empty.total,null);
});
test('overview always produces exactly five groups with a shared seven-bucket calendar',()=>{
  assert.equal(summary.length,5);
  for(const group of summary)assert.equal(group.values.length,range.buckets.length,group.key);
  assert.deepEqual(summary.map(item=>item.key),['media','notes','storage','archive-trash','finance']);
});
test('all detail selectors produce the intended number of real series',()=>{
  assert.equal(make({series},range,'media').length,3);
  assert.equal(make({series},range,'notes').length,1);
  assert.equal(make({series},range,'storage').length,2);
  assert.equal(make({series},range,'archive-trash').length,5);
  assert.equal(make({series},range,'finance').length,3);
});
test('all chart groups preserve their real units and totals',()=>{
  const media=make({series},range,'media');
  const storage=make({series},range,'storage');
  const archive=make({series},range,'archive-trash');
  const finance=make({series},range,'finance');
  assert.deepEqual(media.map(item=>item.total),[2,1,1]);
  assert.equal(storage[0].total,80);
  assert.equal(storage[1].total,2);
  assert.deepEqual(archive.map(item=>item.total),[1,1,1,1,1]);
  assert.deepEqual(finance.map(item=>item.total),[2,1,1]);
});
test('the same raw numeric value maps to the same shared index regardless of category',()=>{
  const index=sharedIndex(20,100);
  assert.equal(index,Math.log1p(20)/Math.log1p(100));
  assert.equal(sharedIndex(20,100),index);
  assert.ok(sharedIndex(30,100)>index);
});
test('initial dashboard year selects the most active data year and ignores storage snapshots when scoring',()=>{
  const choose=new Function('dateKeyFromDate',source('v226MostActiveYear')+'\nreturn v226MostActiveYear;')(()=> '2026-12-07');
  const picked=choose({photo:[['2024-02-01T05',3]],notes:[['2025-03-01T06',3]],income:[['2025-04-01T06',2]],backup:[['2026-12-01T06',2]],storage_pct:[['2026-12-07T06',99]]},'2026-12-07');
  assert.equal(picked,'2025');
});
test('today calculation uses the Asia/Jakarta calendar even when UTC is still on the previous date',()=>{
  const getDateKey=new Function(source('dateKeyFromDate')+'\nreturn dateKeyFromDate;')();
  assert.equal(getDateKey(new Date('2026-12-06T17:30:00.000Z')),'2026-12-07');
});
test('selecting Hari anchors the chart to today in Asia/Jakarta',()=>{
  const store=new Map();const storage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value))};
  const state={v226ChartPeriod:'week',v226ChartAnchor:'2026-12-06'};
  const setPeriod=new Function('V226_CHART_PERIODS','state','localStorage','dateKeyFromDate',source('v226SetChartPeriod')+'\nreturn v226SetChartPeriod;')(new Set(['day','week','month','year']),state,storage,()=> '2026-12-07');
  assert.equal(setPeriod('day','2026-12-07'),true);
  assert.equal(state.v226ChartPeriod,'day');assert.equal(state.v226ChartAnchor,'2026-12-07');
  assert.equal(storage.getItem('cloudin-chart-range-v300'),'manual');
  assert.equal(storage.getItem('cloudin-chart-anchor-v300'),'2026-12-07');
});
test('manual date selection remains available after selecting Hari and survives refresh state',()=>{
  const store=new Map();const storage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value))};
  const state={v226ChartAnchor:'2026-12-07'};
  const setDate=new Function('state','localStorage',source('v226SetChartDateAnchor')+'\nreturn v226SetChartDateAnchor;')(state,storage);
  assert.equal(setDate('2026-11-30'),true);
  assert.equal(state.v226ChartAnchor,'2026-11-30');
  assert.equal(storage.getItem('cloudin-chart-range-v300'),'manual');
  assert.equal(storage.getItem('cloudin-chart-anchor-v300'),'2026-11-30');
  assert.equal(setDate('not-a-date'),false);
  assert.equal(state.v226ChartAnchor,'2026-11-30');
});
test('changing to non-daily periods preserves the currently chosen anchor date',()=>{
  const store=new Map();const storage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value))};
  const state={v226ChartPeriod:'day',v226ChartAnchor:'2026-11-30'};
  const setPeriod=new Function('V226_CHART_PERIODS','state','localStorage','dateKeyFromDate',source('v226SetChartPeriod')+'\nreturn v226SetChartPeriod;')(new Set(['day','week','month','year']),state,storage,()=> '2026-12-07');
  assert.equal(setPeriod('week','2026-12-07'),true);
  assert.equal(state.v226ChartPeriod,'week');assert.equal(state.v226ChartAnchor,'2026-11-30');
});
test('automatic chart range yields to a user-selected manual period/date',()=>{
  const sourceAuto=source('v226ApplyAutomaticChartRange');
  const store=new Map();const storage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value))};
  const state={v226ChartPeriod:'week',v226ChartAnchor:'2026-12-09'};
  const choose=new Function('localStorage','state','v226MostActiveYear',sourceAuto+'\nreturn v226ApplyAutomaticChartRange;')(storage,state,()=> '2025');
  assert.equal(choose({series:{photo:[['2025-03-01T04',2]]}}),true);
  assert.equal(state.v226ChartPeriod,'year');assert.equal(state.v226ChartAnchor,'2025-01-01');
  storage.setItem('cloudin-chart-range-v300','manual');state.v226ChartPeriod='week';state.v226ChartAnchor='2026-12-09';
  assert.equal(choose({series:{photo:[['2024-01-01T04',10]]}}),false);
  assert.equal(state.v226ChartPeriod,'week');assert.equal(state.v226ChartAnchor,'2026-12-09');
});
test('SVG renderer draws five independently identified and differently colored overview series',()=>{
  const svg=render(summary,range.buckets,'overview');
  assert.equal((svg.match(/class="v226-chart-series-group/g)||[]).length,5);
  for(const key of ['media','notes','storage','archive-trash','finance'])assert.ok(svg.includes(`data-v226-chart-group="${key}"`),key);
  const colors=[...svg.matchAll(/<path d="[^"]*" fill="none" stroke="(#[0-9a-f]{6})"/g)].map(match=>match[1]);
  assert.equal(new Set(colors).size,5);
  assert.ok(svg.includes('v226-chart-hit-target'));
  const dashValues=[...svg.matchAll(/data-v226-series=\"([^\"]+)\"[\s\S]*?<path[^>]*stroke-dasharray=\"([^\"]*)\"/g)].map(match=>match[2]);
  assert.equal(new Set(dashValues).size,5,'overlapping or zero-valued overview series must remain visually distinguishable');
  assert.ok(svg.includes('v226ChartPointMarkup')===false,'renderer emits marker markup, not source code');
});
test('zero-valued groups stay separately identifiable when only backup or one other group has activity',()=>{
  const emptySeries=Object.fromEntries(keys.map(key=>[key,[]]));
  emptySeries.storage_pct=[['2026-12-06T04',20]];
  emptySeries.backup=[['2026-12-07T04',1]];
  const zeroSummary=make({series:emptySeries},range,'overview');
  const svg=render(zeroSummary,range.buckets,'overview');
  assert.equal((svg.match(/class="v226-chart-series-group/g)||[]).length,5);
  const patterns=[...svg.matchAll(/data-v226-series="([^"]+)"[\s\S]*?<path[^>]*stroke-dasharray="([^"]*)"/g)].map(match=>match[2]);
  assert.equal(new Set(patterns).size,5);
  for(const marker of ['<circle','<rect','<polygon','<path'])assert.ok(svg.includes(marker));
});
test('renderer uses a single overview maximum and one shared logarithmic transform, not per-series normalization',()=>{
  const fn=source('v226RenderSvgChart');
  assert.ok(fn.includes('const maxValue=Math.max(0,...all)'));
  assert.ok(fn.includes('v226SharedIndex(value,maxValue)'));
  assert.ok(fn.includes('v226SharedIndexTick(ratio,maxValue)'));
  assert.ok(!fn.includes('series.map(item=>normalize'));
});
test('per-event aggregation is not cumulative and ignores events outside the selected bucket range',()=>{
  const events=[['2026-12-05T04',9],['2026-12-06T04',2],['2026-12-07T04',1]];
  assert.deepEqual(aggregateEvents(events,range.buckets,'week'),[2,1,0,0,0,0,0]);
});
test('calendar aggregation maps annual events to months and daily events to Jakarta hours',()=>{
  const annual=rangeFn('year','2026-12-09');
  assert.equal(aggregateEvents([['2026-02-13T04',3],['2026-12-01T14',2]],annual.buckets,'year')[1],3);
  assert.equal(aggregateEvents([['2026-02-13T04',3],['2026-12-01T14',2]],annual.buckets,'year')[11],2);
  const daily=rangeFn('day','2026-12-09');
  const hourly=aggregateEvents([['2026-12-09T04',1],['2026-12-09T11',2]],daily.buckets,'day');
  assert.equal(hourly[4],1);assert.equal(hourly[11],2);
});
test('a cleared workspace resets media, notes, finance and lifecycle counts while preserving cloud backup count',()=>{
  const reset=build({photos:[],notes:[],backups:[{id:'kept-backup',created_at:date(6)}],transactions:[],logs:[]},'owner-test');
  const rows=make(reset,range,'overview');
  assert.equal(rows.find(item=>item.key==='media').total,0);
  assert.equal(rows.find(item=>item.key==='notes').total,0);
  assert.equal(rows.find(item=>item.key==='archive-trash').total,0);
  assert.equal(rows.find(item=>item.key==='finance').total,0);
  assert.equal(rows.find(item=>item.key==='storage').backupTotal,1);
  assert.equal(rows.find(item=>item.key==='storage').total,null);
});
test('legacy rows without chart events still appear once using their creation timestamps',()=>{
  const legacy=build({photos:[{id:'legacy-photo',media_type:'image',created_at:date(8)}],notes:[{id:'legacy-note',created_at:date(9)}],backups:[],transactions:[],logs:[]},'owner-test');
  assert.equal(aggregateEvents(legacy.series.photo,range.buckets,'week').reduce((a,b)=>a+b,0),1);
  assert.equal(aggregateEvents(legacy.series.notes,range.buckets,'week').reduce((a,b)=>a+b,0),1);
});
test('private metadata and encrypted payload sentinels are never copied into chart output',()=>{
  const privateRaw={photos:[{id:'private',media_type:'image',is_encrypted:true,created_at:date(10),private_metadata:{file_name:'DO_NOT_COPY_PRIVATE',payload:'SECRET_PAYLOAD_SENTINEL'}}],notes:[],backups:[],transactions:[],logs:[log('pl','chart.created','media','private',date(10),{kind:'encrypted'})]};
  const output=JSON.stringify(build(privateRaw,'owner-test'));
  assert.ok(!output.includes('DO_NOT_COPY_PRIVATE'));
  assert.ok(!output.includes('SECRET_PAYLOAD_SENTINEL'));
});
test('source fallback preserves only groups dependent on the failed Supabase source',()=>{
  const depSource=js.match(/const V226_CHART_SERIES_DEPENDENCIES=\{[\s\S]*?\n\};/)?.[0];
  assert.ok(depSource);
  const fallback= new Function(depSource+'\n'+source('v226ApplyChartSourceFallback')+'\nreturn v226ApplyChartSourceFallback;')();
  const fresh={series:Object.fromEntries(keys.map(key=>[key,[]]))};
  const previous={series:Object.fromEntries(keys.map(key=>[key,[['2026-12-01T00',7]]]))};
  const result=fallback({series:Object.fromEntries(keys.map(key=>[key,[]]))},previous,['transactions']);
  assert.deepEqual(result.series.income,[['2026-12-01T00',7]]);
  assert.deepEqual(result.series.photo,[]);
  assert.deepEqual(result.series.notes,[]);
  assert.ok(result.preservedSeries.includes('income'));
  const backupPartial=fallback({series:Object.fromEntries(keys.map(key=>[key,[]]))},previous,['backups']);
  assert.deepEqual(backupPartial.series.backup,[],'fresh cloud-backup activity logs should survive a failed backup-row query');
  const backupUnavailable=fallback({series:Object.fromEntries(keys.map(key=>[key,[]]))},previous,['backups','logs']);
  assert.deepEqual(backupUnavailable.series.backup,[['2026-12-01T00',7]],'preserve backup cache only when both source paths fail');
});

test('analytics table reads are independent; one table error cannot drop every other series',()=>{
  assert.ok(js.includes('Promise.allSettled(tasks.map(([name,load])=>v229RunChartSource(name,load,12000)))'));
  assert.ok(js.includes('data.source=failed.length?\'supabase-confirmed-partial\':\'supabase-confirmed\';'));
});
test('photo analytics query selects only columns that exist in the v2.2.10 photos schema',()=>{
  const match=js.match(/v226FetchRows\('photos','([^']+)'/);
  assert.ok(match,'photos source query exists');
  const columns=match[1].split(',');
  assert.ok(columns.includes('created_at')&&columns.includes('taken_at')&&columns.includes('is_encrypted'));
  assert.ok(!columns.includes('updated_at'),'photos.updated_at is not present in the v2.2.10 schema');
  const schema=fs.readFileSync(path.join(root,'supabase/schema.sql'),'utf8')+fs.readFileSync(path.join(root,'supabase/migrations/20261205_cloudin_v20.sql'),'utf8');
  assert.ok(schema.includes('create table if not exists public.photos'));
  assert.ok(!/alter table public\.photos add column if not exists updated_at/.test(schema));
});

test('fresh v3 cache never imports the previous mixed-unit cache schema',()=>{
  assert.ok(js.includes('cloudin-dashboard-chart-v300:'));
  assert.ok(js.includes('value?.schema===30'));
  assert.ok(!js.includes('cloudin-dashboard-chart-v229:'));
});

console.log(`Dashboard v3.0 analytics runtime checks passed: ${checks}`);
