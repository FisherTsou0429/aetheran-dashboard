import { createHash } from 'node:crypto';

const clean = value => value.replace(/\*\*|`/g, '').trim();
export function catalogue(text) {
 const inventory = [], properties = [];
 let category = '', heading = '', headers = [], chapter = 0;
 const lines = text.replace(/\r/g, '').split('\n');
 const add = (name, fields, line, extra = {}) => {
  name = clean(name);
  if (!name || name.length > 76) return;
  const body = Object.values(fields).join('；');
  const owner = /艾妲所有|艾妲私人空間|不屬澈/.test(body + name) ? '艾妲所有' : /博物館|館藏/.test(body) ? '博物館館藏' : '澈／私人或營業資產';
  const status = /原物全售|現物0/.test(body) ? '知識保留／原物已售' : owner === '艾妲所有' ? '他人所有' : /代管|保管，未明示|佩戴／保管/.test(body) ? '他人保管' : /最後歷史|最後可核|最後核實|原私人收藏紀錄|最後購入批次/.test(body + heading) ? '最後核實' : /未修復|未開|未拆|未逐件|未辨/.test(body) ? '待整理／鑑定' : '已持有';
  const id = 'CAT-' + createHash('sha256').update([category,heading,name,fields['酒齡（年）']||'',fields['存放位置／權屬']||''].join('|')).digest('hex').slice(0, 12);
  const row = { id, name, category, group: heading, status, fields, source: '23', line, owner, ...extra };
  (chapter === 1 ? properties : inventory).push(row);
 };
 for (let index = 0; index < lines.length; index++) {
  const line = lines[index];
  const section = /^## (\d+)｜(.+)/.exec(line);
  if (section) { chapter = Number(section[1]); category = section[2]; heading = category; headers = []; continue; }
  const sub = /^### (.+)/.exec(line);
  if (sub) { heading = sub[1]; headers = []; continue; }
  if (!chapter) continue;
  if (line.startsWith('|')) {
   const cells = line.replace(/^\||\|$/g, '').split('|').map(clean);
   if (cells.every(cell => /^:?-+:?$/.test(cell))) continue;
   if (!headers.length || /^(品項|物品|酒名／批次|產權|類別|母體|名稱|區域)$/.test(cells[0])) { headers = cells; continue; }
   if (/不另行加總/.test(heading)) continue;
   let name = cells[0];
   if (headers[0] === '區域') name = (heading.includes('新增') ? '萬象私人珍藏庫' : heading) + '・' + name;
   if (headers[0] === '類別') name = '博物館・' + name;
   const fields = Object.fromEntries(cells.slice(1).map((value, i) => [headers[i + 1] || `補充${i + 1}`, value]));
   if (chapter === 7 && /部署／備存/.test(heading)) fields['數量口徑'] = '最後可核購入批次；不是未使用結餘';
   if (chapter === 9) fields['酒種'] = heading;
   add(name, fields, index + 1);
   continue;
  }
  headers = [];
  const newItem = /^- (.+?)×(\d+)（([^）]+)）；(.+)/.exec(line);
  if (newItem) { add(newItem[1], {'數量':newItem[2],'階級':newItem[3],'規格與狀態':newItem[4]},index+1,{status:'已交付／待解析修復'}); continue; }
  const plantBox = /^- 翠星植物保存箱1（(.+)）/.exec(line);
  if (plantBox) { add('翠星植物保存箱',{'數量':'1','規格與內容':plantBox[1]},index+1); continue; }
  if (/^- S星銀旅行手環1/.test(line)) {
   const parts=line.slice(2).split('；');
   add('星銀旅行手環',{'數量':'1','規格與狀態':parts[0],'權屬':'澈所有；未解封、修復或充能'},index+1,{status:'待整理／鑑定'});
   add('古代空間收藏匣',{'數量':'1','規格與狀態':parts[1],'權屬':'澈所有；未解封、修復或充能'},index+1,{status:'待整理／鑑定'});continue;
  }
  if (/^- 七環星域觀測儀1/.test(line)) {
   const parts=line.slice(2).split('；');
   ['七環星域觀測儀','遠星界域觀測鏡','星環紀元微型界域構築核心'].forEach((name,i)=>add(name,{'數量':'1','規格與狀態':parts[i],'權屬／位置':'瑟爾維昂贈；澈無限空間'},index+1));continue;
  }
  const supplements=[
   ['精靈自然調溫寢具四件套','精靈自然調溫寢具四件套／矮人恆溫酒櫃'],
   ['SS七相界域航向羅盤','七相界域航向羅盤'],['S蒼穹雷翼獸屍體','蒼穹雷翼獸屍體（含完整魔核）'],
   ['瑟爾維昂贈項鍊','瑟爾維昂贈首飾與藝術收藏'],['D11-07箱','D11-07服裝箱（艾妲所有）'],
   ['白塔文明學院教材','白塔文明學院教材／文獻複本'],['《艾維蘭自然學派','艾維蘭自然學派研究譯本／瑟琳娜掃描文獻'],
   ['63冊私人研究使用權','63冊私人研究使用權／數位副本'],['艾爾維斯收藏','艾爾維斯收藏研究掃描資料'],
   ['瑟爾維昂贈古代結晶石板','瑟爾維昂贈古代文獻'],['024數位館藏','024數位館藏（授權副本）'],
   ['靈魂術式筆記','靈魂術式筆記／觀測資料'],['《自然生命循環論》','自然生命循環論譯本／化形教材與領域研究水晶'],
   ['三相界律觀測研究資料','三相界律研究資料／巴洛克古物數位知識'],
   ['洛蘭商會056銀色競標牌','洛蘭商會拍賣憑證與來函'],['奧德蘭來源證','來源證、地契與任務文書']
  ];
  const supplement=supplements.find(([prefix])=>line.startsWith('- '+prefix));
  if(supplement){ add(supplement[1],{'內容與權屬':line.slice(2)},index+1);continue; }
  const bullet = /^- ([^：:]+)[：:](.+)/.exec(line);
  if (bullet && !/^(口徑|注意|來源|私人合計|全域|歷史|已贈|未取得|本次|其餘)/.test(bullet[1])) {
   add(bullet[1], { '規格與狀態': clean(bullet[2]) }, index + 1); continue;
  }
  if (chapter === 2 && /^(白金王冠收藏箱|翡翠王庭收藏箱|黑曜星辰收藏箱|無名王室私人金庫|收藏家的世界之匣|千年王室酒窖之門|沒有結局的世界)$/.test(heading) && line.trim() && !/^[>#|-]/.test(line)) {
   add(heading, { '規格與內容': clean(line) }, index + 1);
  }
 }
 // The old device specification is retained in the source, but the latest world index supersedes it.
 for (const row of inventory.filter(row => row.name.includes('PC05空間相位記錄墜'))) row.fields['容量／規格'] = 'S／4380年；42.8g；修復100%；目前125項座標，已訪5項';
 for (const row of properties.filter(row => row.name.startsWith('024、085'))) { row.status='管理權／非私有土地'; row.fields['權利類型']='最高管理權，非土地所有權或私人庫存'; }
 return { inventory, properties };
}

export function buildCurrentView(texts, manifest, review) {
 if (!review || review.schemaVersion !== 2 || review.sourceHash !== manifest.contentHash || review.saveVersion !== manifest.saveVersion || review.gameDay !== manifest.gameDay || review.gameTime !== manifest.gameTime) throw new Error('分類現況尚未與本批來源核對，禁止沿用舊清單卻換上新時間。請更新 scripts/dashboard-review.json 的各頁現況及來源依據。');
 const derived = catalogue(texts['23']);
 const index = new Map(review.inventory.map(row=>[row.id,JSON.stringify(row)]));
 if (derived.inventory.some(row=>index.get(row.id)!==JSON.stringify(row))) throw new Error('分類現況與來源23物品清冊不一致；請逐項合併最新數量、位置與權屬。');
 return structuredClone(review);
}
