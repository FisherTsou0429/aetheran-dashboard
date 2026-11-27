import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { buildCurrentView } from './build-current-view.mjs';

const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const sourceDirectory = resolve(option('--sources', '.'));
const destination = resolve(option('--output', 'data/latest.json'));
const previousPath = resolve(option('--previous', destination));
const numbers = ['03', '06', '07', '08', '12', '20', '21', '22', '23'];
const titles = { '03': '人物與地區名冊', '06': '角色與固定詳細資訊', '07': '產權與管家', '08': '工程與研究', '12': 'NPC與場所永久索引', '20': '物品進出及交易', '21': '營業項目', '22': '第二船塢與雙界域', '23': '旅行收穫分類' };
const digest = value => createHash('sha256').update(value).digest('hex');
const files = await readdir(sourceDirectory);
const batches = new Map();
for (const name of files) {
  if (/人工審閱稿|候選|草稿|待核/.test(name)) continue;
  const match = /^(03|06|07|08|12|20|21|22|23)_.+第(\d+)日(\d{2})時(\d{2})分.*\.md$/.exec(name);
  if (!match) continue;
  const [, number, day, hour, minute] = match;
  const stamp = Number(day) * 1440 + Number(hour) * 60 + Number(minute);
  if (!batches.has(stamp)) batches.set(stamp, { day: Number(day), time: `${hour}:${minute}`, files: {} });
  const batch = batches.get(stamp);
  if (!batch.files[number]) batch.files[number] = [];
  batch.files[number].push(name);
}
const newest = [...batches.keys()].sort((a, b) => b - a)[0];
const batch = batches.get(newest);
if (!batch || numbers.some(number => !batch.files[number])) throw new Error('最新批次必須同時提供03、06、07、08、12、20、21、22、23，不混用不同時點。');
for (const number of numbers) {
  const candidates = batch.files[number];
  const contents = await Promise.all(candidates.map(name => readFile(join(sourceDirectory, name))));
  if (new Set(contents.map(digest)).size !== 1) throw new Error(`最新批次來源${number}有內容相異的重複檔，請明確指定來源資料夾。`);
  batch.files[number] = candidates[0];
}
const previous = JSON.parse((await readFile(previousPath, 'utf8')).replace(/^\uFEFF/, ''));
const publishedPath = resolve(option('--published-baseline', previousPath));
const published = JSON.parse((await readFile(publishedPath, 'utf8')).replace(/^\uFEFF/, ''));
const earlierPoint = previous.snapshot.gameDay * 1440 + Number(previous.snapshot.gameTime.slice(0, 2)) * 60 + Number(previous.snapshot.gameTime.slice(3));
if (newest < earlierPoint) throw new Error('來源時點早於已發布快照，已中止。');
const data = structuredClone(previous);
const documents = [];
const texts = {};
for (const number of numbers) {
  const name = batch.files[number];
  const text = (await readFile(join(sourceDirectory, name), 'utf8')).replace(/^\uFEFF/, '');
  if (!text.includes(`第${batch.day}日${batch.time.replace(':', '時')}分`) && !text.includes(`第${batch.day}日${batch.time}`)) throw new Error(`${name}內文時點不符。`);
  const sha256 = digest(text);
  const path = `data/sources/${number}-${sha256}.json`;
  await mkdir(dirname(join(dirname(destination), '..', path)), { recursive: true });
  const packet = { encoding: 'gzip-base64', sha256, text: gzipSync(Buffer.from(text), { level: 9 }).toString('base64') };
  await writeFile(join(dirname(destination), '..', path), JSON.stringify(packet));
  documents.push({ id: number, name, title: titles[number], path, sha256, characters: text.length });
  texts[number] = text;
}
const top = text => text.split(/^# (?:V\d+及更早|前版歷史|《.*?》V\d+.*最新有效覆蓋)/m)[0];
const current = top(texts['06']);
const version = /^# .*?\b(V\d+)\b/m.exec(texts['06'])?.[1];
if (!version) throw new Error('06來源缺少存檔版本。');
const numberFrom = expression => {
  const value = expression.exec(current)?.[1];
  if (value == null) throw new Error(`06最新覆蓋層缺必要欄位：${expression}`);
  return Number(value.replaceAll(',', ''));
};
const cash = numberFrom(/艾瑟蘭現金([\d,]+)銅/);
const reserve = numberFrom(/預留([\d,]+)（/);
const available = numberFrom(/自由([\d,]+)\。/);
if (cash - reserve !== available) throw new Error('現金、預留與自由金額無法對帳。');
const progress = /A→S合格(\d+)\/(\d+)、困難(\d+)\/(\d+)/.exec(current);
if (!progress) throw new Error('06缺少階級與晉升基準。');
const scene = /第\d+日\d{2}:\d{2}，([^。]+)。/.exec(current)?.[1];
if (!scene) throw new Error('06缺少最新場景。');
data.snapshot = { ...data.snapshot, gameDay: batch.day, gameTime: batch.time, location: scene, officialSave: version, baseline: `第${batch.day}日${batch.time}`, scope: '指定九份MD完整原文；最新覆蓋層優先，歷史分區查閱', detailIndex: documents[1].name, npcIndex: documents[4].name, incrementalCounter: null, fullCounter: null };
data.hero = { name: '澈', gender: '男性', identity: '25歲穿越者／非勇者／世襲赤狼伯爵', rank: 'A', cashCopper: cash, reservedCopper: reserve, availableCopper: available, advancement: { qualified: Number(progress[1]), qualifiedTarget: Number(progress[2]), hard: Number(progress[3]), hardTarget: Number(progress[4]), note: '來源標為確認下限；兩界公會分開記錄' }, abilities: [], chips: [], currentLocation: scene, status: '健康無傷、整夜未眠、已午餐。完整能力與裝備依來源06查閱。' };
data.sourceManifest = { version: 1, importedAt: new Date().toISOString(), gameDay: batch.day, gameTime: batch.time, saveVersion: version, documents, contentHash: digest(documents.map(row => row.sha256).join('|')), formalSaveReceipt: '來源註明全批上傳成功後生效，本次未獨立取得檔案庫回執。', summary: current };
const reviewPath = option('--review', new URL('./dashboard-review.json', import.meta.url));
data.dashboard = buildCurrentView(texts, data.sourceManifest, JSON.parse(await readFile(reviewPath,'utf8')));
data.currentScene = { location: scene, details: current, source: documents[1].name };
data.latestEvents = [];
const event = { id: `EV-SOURCE-${version}-${batch.day}-${batch.time.replace(':', '')}`, day: batch.day, time: batch.time, title: `${version}最新接續與九類來源更新`, summary: `最新場景：${scene}`, details: current, source: documents[1].name };
data.timeline = [...(data.timeline || []).filter(row => row.id !== event.id), event];
data.sync = { ...data.sync, lastGameDay: batch.day, lastGameTime: batch.time, lastSourceSave: version, status: '來源資料已匯入，發布結果以GitHub部署回執為準', turnsSinceSuccessfulSync: 0, triggerOnFormalSave: true, intervalTurns: 20, note: '網站維護同步；正式遊戲計數依原存檔回執，本次不推斷歸零。', timelineVerifiedThrough: { gameDay: batch.day, gameTime: batch.time }, commitmentsVerifiedThrough: { gameDay: batch.day, gameTime: batch.time, source: documents[1].name }, researchVerifiedThrough: { gameDay: batch.day, gameTime: batch.time, source: documents[3].name } };
const pages = ['overview', 'characters', 'equipment', 'inventory', 'prices', 'quests', 'player-commissions', 'research', 'logistics', 'workforce', 'sidelines', 'npcs', 'commitments', 'timeline', 'properties', 'travel', 'sources'];
data.sync.dashboardReview = { id: `VIEW-${version}-${data.sourceManifest.contentHash.slice(0, 12)}-${Date.now()}`, gameDay: batch.day, gameTime: batch.time, sections: Object.fromEntries(pages.map(page => [page, '分類現況清單與來源錨點已整理；歷史交易及來源全文獨立；不把原文段落當作現況項目。'])) };
const arrays = { timeline: 'timelineIds', quests: 'questIds', inventory: 'inventoryIds', commitments: 'commitmentIds', research: 'researchIds', characters: 'characterIds', equipment: 'equipmentIds', prices: 'priceIds', logistics: 'logisticsIds', workforce: 'workforceIds', sidelines: 'sidelineIds', npcs: 'npcIds' };
const changeSet = {};
for (const [key, receipt] of Object.entries(arrays)) {
  const old = new Map((published[key] || []).map(row => [row.id, JSON.stringify(row)]));
  changeSet[receipt] = (data[key] || []).filter(row => JSON.stringify(row) !== old.get(row.id)).map(row => row.id);
}
const oldMovements = new Map((published.inventoryLedger?.movements || []).map(row => [row.id, JSON.stringify(row)]));
changeSet.movementIds = (data.inventoryLedger?.movements || []).filter(row => JSON.stringify(row) !== oldMovements.get(row.id)).map(row => row.id);
if (!changeSet.timelineIds.length) changeSet.noImportantEvents = true;
changeSet.overviewFields = [...new Set([...Object.keys(published.hero || {}), ...Object.keys(data.hero)])].filter(key => JSON.stringify(published.hero?.[key]) !== JSON.stringify(data.hero[key])).map(key => `hero.${key}`);
if (JSON.stringify(published.currentScene) !== JSON.stringify(data.currentScene)) changeSet.overviewFields.push('currentScene');
data.sync.changeSet = changeSet;
await writeFile(destination, JSON.stringify(data, null, 2) + '\n');
console.log(`已匯入 ${version} 第${batch.day}日 ${batch.time}，九份來源完整保留；來源內容雜湊 ${data.sourceManifest.contentHash}`);
