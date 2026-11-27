import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { buildCurrentView } from './build-current-view.mjs';
const file = resolve(process.argv[2] || 'data/latest.json');
const data = JSON.parse(await readFile(file, 'utf8'));
if (!data.sourceManifest) { console.log('既有結構化快照，沿用既有驗證。'); process.exit(0); }
const manifest = data.sourceManifest;
const expected = ['03', '06', '07', '08', '12', '20', '21', '22', '23'];
const texts = {};
if (manifest.documents.length !== 9 || expected.some(id => manifest.documents.filter(doc => doc.id === id).length !== 1)) throw new Error('九份來源缺漏或重複');
if (manifest.gameDay !== data.snapshot.gameDay || manifest.gameTime !== data.snapshot.gameTime || manifest.saveVersion !== data.snapshot.officialSave) throw new Error('來源manifest與全站時點不符');
for (const doc of manifest.documents) {
 if (!/^data\/sources\/\d{2}-[a-f0-9]{64}\.json$/.test(doc.path)) throw new Error('來源路徑不符');
 const packet = JSON.parse(await readFile(resolve(dirname(file), '..', doc.path), 'utf8'));
 if (packet.encoding !== 'gzip-base64') throw new Error('未知來源編碼');
 const bytes = gunzipSync(Buffer.from(packet.text, 'base64'));
 texts[doc.id] = bytes.toString('utf8');
 if (createHash('sha256').update(bytes).digest('hex') !== doc.sha256 || packet.sha256 !== doc.sha256 || bytes.toString('utf8').length !== doc.characters) throw new Error('來源內容損毀或雜湊不符：' + doc.id);
}
const actual = createHash('sha256').update(manifest.documents.map(doc => doc.sha256).join('|')).digest('hex');
if (actual !== manifest.contentHash) throw new Error('全批雜湊不符');
const review=JSON.parse(await readFile(new URL('./dashboard-review.json',import.meta.url),'utf8'));
if (!data.dashboard || JSON.stringify(data.dashboard) !== JSON.stringify(buildCurrentView(texts,manifest,review))) throw new Error('現況看板與本批來源的核對結果不符；不能只換日期或原文。');
for (const [section, rows] of Object.entries(data.dashboard)) {
 if (!Array.isArray(rows)) continue;
 if (new Set(rows.map(row=>row.id)).size !== rows.length) throw new Error('現況條目ID重複：'+section);
 if (rows.some(row=>!row.name || !row.status || !row.source || !Object.keys(row.fields).length)) throw new Error('現況欄位不完整：'+section);
}
const view=data.dashboard;
if(manifest.saveVersion==='V251'){
 if(view.inventory.some(row=>/自適應魔力轉換核心|多層術式運算晶體|局部法則穩定理論石板/.test(row.name))) throw new Error('已出售古物混入現物');
 if(view.inventory.filter(row=>/最後位置商會包廂/.test(JSON.stringify(row.fields))).length!==8) throw new Error('拍賣8批物品缺漏');
 if(view.quests.some(row=>row.status!=='完成已領款')) throw new Error('兩件已領款任務狀態回退');
}
console.log(`現況分類校驗通過：物品${view.inventory.length}、研究${view.research.length}、待辦${view.commitments.length}。`);
console.log(`來源全量校驗通過：${manifest.saveVersion} 第${manifest.gameDay}日 ${manifest.gameTime}，9份完整原文。`);
