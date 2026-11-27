import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
const file = resolve(process.argv[2] || 'data/latest.json');
const data = JSON.parse(await readFile(file, 'utf8'));
if (!data.sourceManifest) { console.log('既有結構化快照，沿用既有驗證。'); process.exit(0); }
const manifest = data.sourceManifest;
const expected = ['03', '06', '07', '08', '12', '20', '21', '22', '23'];
if (manifest.documents.length !== 9 || expected.some(id => manifest.documents.filter(doc => doc.id === id).length !== 1)) throw new Error('九份來源缺漏或重複');
if (manifest.gameDay !== data.snapshot.gameDay || manifest.gameTime !== data.snapshot.gameTime || manifest.saveVersion !== data.snapshot.officialSave) throw new Error('來源manifest與全站時點不符');
for (const doc of manifest.documents) {
 if (!/^data\/sources\/\d{2}-[a-f0-9]{64}\.json$/.test(doc.path)) throw new Error('來源路徑不符');
 const packet = JSON.parse(await readFile(resolve(dirname(file), '..', doc.path), 'utf8'));
 if (packet.encoding !== 'gzip-base64') throw new Error('未知來源編碼');
 const bytes = gunzipSync(Buffer.from(packet.text, 'base64'));
 if (createHash('sha256').update(bytes).digest('hex') !== doc.sha256 || packet.sha256 !== doc.sha256 || bytes.toString('utf8').length !== doc.characters) throw new Error('來源內容損毀或雜湊不符：' + doc.id);
}
const actual = createHash('sha256').update(manifest.documents.map(doc => doc.sha256).join('|')).digest('hex');
if (actual !== manifest.contentHash) throw new Error('全批雜湊不符');
console.log(`來源全量校驗通過：${manifest.saveVersion} 第${manifest.gameDay}日 ${manifest.gameTime}，9份完整原文。`);
