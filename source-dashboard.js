/* Source-backed archive. Displayed facts always retain their source layer. */
"use strict";
window.SourceDashboard = (() => {
 const cache = new Map();
 let generation = 0;
 let scope = 'latest';
 let offset = 0;
 let lastKey = '';
 let selectedSection = '';
 let selectedQuest = '';
 let previousPage = '';
 const PAGE_SIZE = 40;
 const routing = {
  overview: ['06'], characters: ['06', '03'], equipment: ['23', '06'], inventory: ['23', '20'],
  prices: ['20'], quests: ['06', '20'], 'player-commissions': ['06', '08'], research: ['08'],
  logistics: ['21'], workforce: ['21'], sidelines: ['22'], npcs: ['12', '03'],
  commitments: ['06', '08', '22'], timeline: ['20', '06'], properties: ['07'], travel: ['23'],
  sources: ['03', '06', '07', '08', '12', '20', '21', '22', '23']
 };
 const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
 const number = value => Number(value).toLocaleString('zh-TW');
 const markdownText = value => escape(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');

 function splitRecords(text, document) {
  const lines = text.replace(/\r/g, '').split('\n');
  const records = [];
  let heading = document.title;
  let version = '';
  let historical = false;
  let headers = [];
  let paragraph = [];
  let startLine = 1;
  const add = (body, line, cells = null) => {
   if (!body.trim()) return;
   let title = body.replace(/^[-*>\s]+/, '').split(/[。\n]/)[0];
   if (cells) title = cells.length > 1 && /^[\dA-Z_-]+$/.test(cells[0]) ? cells.slice(0, 2).join(' · ') : cells[0];
   records.push({ id: `${document.id}-${line}`, title: title.slice(0, 100), body, heading, version, historical, line, cells, headers: [...headers], document });
  };
  const flush = () => { add(paragraph.join('\n'), startLine); paragraph = []; };
  for (let index = 0; index < lines.length; index++) {
   const line = lines[index];
   if (/^# (?:V\d+及更早|前版歷史|《.*?》V\d+)/.test(line) && index > 0) historical = true;
   const header = /^(#{1,6})\s+(.+)/.exec(line);
   if (header) {
    flush();
    if (header[1].length === 1) version = /V\d+/.exec(header[2])?.[0] || version;
    heading = header[2]; headers = [];
    continue;
   }
   if (/^\s*\|/.test(line)) {
    flush();
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
    if (cells.every(cell => /^:?-+:?$/.test(cell))) continue;
    if (!headers.length) { headers = cells; continue; }
    add(line, index + 1, cells);
   } else if (/^\s*[-*]\s/.test(line)) {
    flush(); add(line, index + 1);
   } else if (!line.trim()) {
    flush();
   } else {
    if (!paragraph.length) startLine = index + 1;
    paragraph.push(line);
   }
  }
  flush();
  return records;
 }

 async function loadSource(document) {
  if (!cache.has(document.sha256)) {
   const pending = (async () => {
    const response = await fetch(document.path, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`來源${document.id} HTTP ${response.status}`);
    const packet = await response.json();
    if (packet.encoding !== 'gzip-base64' || packet.sha256 !== document.sha256) throw new Error(`來源${document.id}封包格式或版本不符`);
    const compressed = Uint8Array.from(atob(packet.text), char => char.charCodeAt(0));
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== document.sha256) throw new Error(`來源${document.id}內容校驗失敗`);
    const text = new TextDecoder().decode(bytes);
    if (text.length !== document.characters) throw new Error(`來源${document.id}內容長度不符`);
    return { text, records: splitRecords(text, document) };
   })();
   cache.set(document.sha256, pending);
   pending.catch(() => cache.delete(document.sha256));
  }
  return cache.get(document.sha256);
 }

 function bodyHTML(row) {
  if (row.cells) return '<dl class="source-fields">' + row.cells.map((cell, index) => '<div><dt>' + markdownText(row.headers[index] || `欄位${index + 1}`) + '</dt><dd>' + markdownText(cell) + '</dd></div>').join('') + '</dl>';
  return '<p class="source-text">' + markdownText(row.body) + '</p>';
 }
 function card(row) {
  return '<article class="source-record"><button type="button" class="source-record-title" data-source-record="' + escape(row.id) + '">' + markdownText(row.title) + '</button><div class="source-record-meta">' + escape(row.heading) + ' · 來源' + row.document.id + ' · ' + escape(row.version || 'V251') + (row.historical ? ' · 沿用／歷史原文' : ' · 本批資料') + '</div></article>';
 }
 function sourceSelector(manifest, ids) {
  return '<div class="source-links">' + ids.map(id => {
   const doc = manifest.documents.find(row => row.id === id);
   return '<button type="button" class="small-btn" data-source-download="' + id + '">下載來源' + id + ' · ' + escape(doc.title) + '</button>';
  }).join('') + '</div>';
 }
 function overview(data) {
  const hero = data.hero;
  const summary = data.sourceManifest.summary.split(/^## 最新接續[^\n]*\n/m)[1]?.split(/^## /m)[0] || data.currentScene.details;
  return '<div class="kpi-grid">' + [
   ['艾瑟蘭現金', number(hero.cashCopper), '銅幣，包含預留款'],
   ['自由支配', number(hero.availableCopper), '預留 ' + number(hero.reservedCopper)],
   ['A→S 合格進度', hero.advancement.qualified + '/' + hero.advancement.qualifiedTarget, '困難 ' + hero.advancement.hard + '/' + hero.advancement.hardTarget + '，來源為確認下限'],
   ['完整來源', '9 份', data.snapshot.officialSave + ' · 第' + data.snapshot.gameDay + '日 ' + data.snapshot.gameTime]
  ].map(([label, value, note]) => '<div class="kpi"><small>' + escape(label) + '</small><strong>' + escape(value) + '</strong><em>' + escape(note) + '</em></div>').join('') + '</div>' +
  '<section class="panel"><h2>最新接續</h2><p class="source-text">' + markdownText(summary) + '</p></section>' +
  '<div class="source-shortcuts">' + [['inventory','物品與庫存'],['research','工程與研究'],['properties','產權與管家'],['sidelines','第二船塢與雙界域'],['travel','旅行收穫'],['sources','九份來源全文']].map(([id,label]) => '<button class="small-btn" type="button" data-goto="' + id + '">' + label + '</button>').join('') + '</div>' +
  '<p class="source-coverage">來源原文完整保存，最新覆蓋優先。維蘭蒂亞與PC05-002現金各0銅，跨界帳戶各自記錄。正式存檔上傳回執及遊戲計數未在本次網站維護中重設。</p>';
 }

 let displayed = new Map();
 let context;
 async function render(next) {
  context = next;
  if (previousPage !== next.page) { selectedSection = ''; selectedQuest = ''; previousPage = next.page; }
  const ticket = ++generation;
  const key = next.page + '|' + next.query + '|' + scope + '|' + selectedSection + '|' + selectedQuest;
  if (key !== lastKey) { offset = 0; lastKey = key; }
  const content = document.getElementById('content');
  document.getElementById('quest-category-filter').hidden = true;
  document.getElementById('quest-priority').hidden = true;
  document.getElementById('status-filter').hidden = true;
  document.getElementById('dashboard-toolbar').hidden = false;
  const search = document.getElementById('search');
  search.disabled = false;
  search.placeholder = '搜尋本頁完整來源，含歷史、ID、物品與人物…';
  document.getElementById('clear-filters').disabled = false;
  const manifest = next.data.sourceManifest;
  const ids = next.page === 'overview' && next.query ? routing.sources : routing[next.page] || routing.sources;
  if (next.page === 'overview' && !next.query) {
   content.innerHTML = overview(next.data);
   return;
  }
  content.innerHTML = '<p class="loading" role="status">正在讀取來源全文…</p>';
  try {
   const docs = await Promise.all(ids.map(id => {
    const document = manifest.documents.find(row => row.id === id);
    if (!document) throw new Error('來源' + id + '未列入本次同步');
    return loadSource(document);
   }));
   if (ticket !== generation) return;
   const words = next.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
   let rows = docs.flatMap(doc => doc.records).filter(row => words.length ? words.every(word => (row.body + ' ' + row.heading).toLocaleLowerCase().includes(word)) : scope === 'all' || !row.historical);
   const seen = new Set();
   rows = rows.filter(row => { const value = row.heading + '|' + row.body; if (seen.has(value)) return false; seen.add(value); return true; });
   const headings = [...new Set(rows.map(row => row.heading))];
   if (!headings.includes(selectedSection)) selectedSection = '';
   if (selectedSection) rows = rows.filter(row => row.heading === selectedSection);
   const classifyQuest = row => /飛天號.*急件|AIR-/.test(row.body) ? 'air' : /夢想.*專屬/.test(row.body) ? 'team' : /招募|REC-|TMP-R/.test(row.body) ? 'recruitment' : 'guild';
   if (next.page === 'quests' && selectedQuest) rows = rows.filter(row => classifyQuest(row) === selectedQuest);
   displayed = new Map(rows.map(row => [row.id, row]));
   const visible = rows.slice(offset, offset + PAGE_SIZE);
   const questControls = next.page === 'quests' ? '<div class="quest-category-filter">' + [['','全部'],['guild','一般委託'],['team','小隊專屬'],['air','飛行急件'],['recruitment','隊伍招募']].map(([id,label]) => '<button type="button" data-source-quest="' + id + '" aria-pressed="' + (selectedQuest === id) + '">' + label + '</button>').join('') + '</div><p class="info-banner">' + escape(/公會執行中\d+/.exec(manifest.summary)?.[0] || '正在進行與接洽狀態依本批各筆來源記錄') + '。本批未重列的舊任務可搜尋ID或切換歷史查閱。</p>' : '';
   content.innerHTML = sourceSelector(manifest, ids) + questControls +
    '<div class="source-controls"><label>查閱範圍 <select id="source-scope"><option value="latest">本批最新覆蓋</option><option value="all">全部沿用及歷史</option></select></label><span>' + (words.length ? '搜尋涵蓋完整來源原文 · ' : '') + number(rows.length) + ' 筆 · 點標題查看詳細</span></div>' +
    '<label class="source-category-label">來源章節 <select id="source-section"><option value="">全部章節</option>' + headings.map(heading => '<option value="' + escape(heading) + '">' + escape(heading) + '</option>').join('') + '</select></label>' +
    '<p class="source-coverage">本頁依來源原文呈現，歷史條目保留其版本。未在本批覆蓋段提及的舊資料可在「全部沿用及歷史」或搜尋中查閱；歷史收取及估價紀錄各保留原狀態。</p>' +
    (next.page === 'inventory' ? '<p class="info-banner">來源23為分類現況清冊，來源20為進出與成交流水。已售出、移交、代管及估價以各筆原文辨識。點標題查看完整數量、地點與權屬。</p>' : '') +
    '<div class="source-records">' + (visible.map(card).join('') || '<p class="empty">這個範圍沒有符合條件的紀錄。</p>') + '</div>' +
    '<div class="source-pagination"><button class="small-btn" data-source-page="previous" ' + (offset === 0 ? 'disabled' : '') + '>上一頁</button><span>' + (rows.length ? offset + 1 : 0) + '–' + Math.min(offset + PAGE_SIZE, rows.length) + ' / ' + number(rows.length) + '</span><button class="small-btn" data-source-page="next" ' + (offset + PAGE_SIZE >= rows.length ? 'disabled' : '') + '>下一頁</button></div>';
   document.getElementById('source-scope').value = scope;
   document.getElementById('source-section').value = selectedSection;
  } catch (error) {
   if (ticket === generation) content.innerHTML = '<p class="empty" role="alert">來源載入失敗，請點選左側分頁重試。' + escape(error.message) + '</p>';
  }
 }
 document.addEventListener('change', event => {
  if (event.target.id === 'source-scope') { scope = event.target.value; render(context); }
  if (event.target.id === 'source-section') { selectedSection = event.target.value; render(context); }
 });
 document.addEventListener('click', async event => {
  const quest = event.target.closest('[data-source-quest]');
  if (quest) { selectedQuest = quest.dataset.sourceQuest; render(context); }
  const detail = event.target.closest('[data-source-record]');
  if (detail) {
   const row = displayed.get(detail.dataset.sourceRecord);
   if (!row) return;
   document.getElementById('inventory-dialog-title').textContent = row.title;
   document.getElementById('inventory-dialog-body').innerHTML = '<p class="source-record-meta">' + escape(row.document.name) + ' · 第' + row.line + '行 · ' + escape(row.version) + (row.historical ? ' · 沿用／歷史' : ' · 本批') + '</p><h3>' + escape(row.heading) + '</h3>' + bodyHTML(row);
   document.getElementById('inventory-dialog').showModal();
  }
  const pager = event.target.closest('[data-source-page]');
  if (pager) { offset = Math.max(0, offset + (pager.dataset.sourcePage === 'next' ? PAGE_SIZE : -PAGE_SIZE)); render(context); document.getElementById('content').scrollIntoView({ block: 'start' }); }
  const download = event.target.closest('[data-source-download]');
  if (download) {
   const doc = context.data.sourceManifest.documents.find(row => row.id === download.dataset.sourceDownload);
   download.disabled = true;
   try {
    const result = await loadSource(doc);
    const url = URL.createObjectURL(new Blob([result.text], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = doc.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
   } catch (error) { document.getElementById('notice').textContent = '下載失敗：' + error.message; }
   finally { download.disabled = false; }
  }
 });
 return { render, splitRecords };
})();
