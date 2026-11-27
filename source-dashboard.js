"use strict";
window.SourceDashboard = (() => {
 const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt = value => Number(value).toLocaleString('zh-TW');
 let context, category = '', previousPage = '', offset = 0, searchKey = '', history = false;
 const displayed = new Map(), sourceCache = new Map();
 const $ = id => document.getElementById(id);
 const badge = value => `<span class="view-badge ${/完成|已付|已持有/.test(value) ? 'is-done' : /暫停|未付|待/.test(value) ? 'is-pending' : ''}">${esc(value)}</span>`;
 const section = (title, body, link = '') => `<section class="view-section"><div class="view-section-head"><h2>${esc(title)}</h2>${link}</div>${body}</section>`;
 const jump = (page, label) => `<button type="button" class="view-link" data-view-jump="${esc(page)}">${esc(label)}</button>`;
 const empty = text => `<div class="view-empty">${esc(text)}</div>`;
 const fields = row => Object.entries(row.fields || {});
 const extra = row => row.day ? `第${row.day}日 ${row.time || ''}` : row.progress != null ? `${row.progress}% · ${row.due || ''}` : row.due || fields(row).find(([key]) => /位置|保管|職責|土地|數量|容量|車隊|階級/.test(key))?.[1] || '';
 function name(row) { displayed.set(row.id,row); return `<button type="button" class="view-name" data-view-detail="${esc(row.id)}">${esc(row.name)}</button>`; }
 function list(rows) { return `<div class="view-list">${rows.map(row => `<article class="view-row"><div class="view-row-name">${name(row)}<small>${esc(row.category || row.id)}</small></div><div class="view-row-meta">${esc(extra(row))}</div><div>${badge(row.status)}</div></article>`).join('')}</div>`; }
 function cards(rows) { return `<div class="view-cards">${rows.map(row => `<article class="view-card"><div class="view-card-top">${badge(row.status)}${row.category ? `<small>${esc(row.category)}</small>` : ''}</div><h3>${name(row)}</h3>${row.id.startsWith('VL-')?`<code class="view-card-id">${esc(row.id)}</code>`:''}${row.progress != null ? `<div class="view-progress"><strong>${row.progress}<small>%</small></strong><progress max="100" value="${row.progress}" aria-label="${esc(row.name)}進度"></progress></div>` : ''}${(row.id.startsWith('VL-') ? fields(row).filter(([key])=>['階級','報酬','完成／歸檔','完成'].includes(key)) : fields(row).slice(0,3)).map(([key,value])=>`<p class="view-card-field"><span>${esc(key)}</span><b>${esc(value)}</b></p>`).join('')}<span class="view-detail-hint">點名稱查看完整明細</span></article>`).join('')}</div>`; }
 function calendar(rows) { return `<div class="view-agenda">${rows.map(row=>`<article class="view-agenda-row"><div class="view-date"><strong>${esc(row.day || '—')}</strong><small>${esc(row.time || '未定時間')}</small></div><div>${name(row)}<p>${esc(row.fields['內容'] || '')}</p></div></article>`).join('')}</div>`; }
 function overview(data, v) {
  const h=data.hero;
  return `<div class="view-stats"><div><span>可支配銅幣・艾瑟蘭</span><strong>${fmt(h.availableCopper)}</strong><small>現金 ${fmt(h.cashCopper)} · 預留 ${fmt(h.reservedCopper)}</small></div><div><span>公會階級</span><strong>A <em>級</em></strong><small>兩界公會分開記錄</small></div><div><span>執行中公會任務</span><strong>0 <em>件</em></strong><small>維蘭蒂亞 S 級已完成結算 2 件</small></div></div>`+
  `<article class="view-scene"><div><span class="view-kicker">目前接續點</span><h2>${esc(v.scene.title)}</h2><p>${esc(v.scene.summary)}</p><small>在場：${esc(v.scene.people.join('、'))}</small></div><div class="view-scene-note">${esc(v.scene.note)}${jump('inventory','查看物品')}</div></article>`+
  `<div class="view-two-col">${section('下一個行程',calendar(v.commitments.filter(r=>r.day).slice(0,5)),jump('commitments','全部待辦'))}${section('工程與研究',list(v.research.filter(r=>['FLAGSHIP','PLANT','LIFE-V3','U11','MANOR'].includes(r.id))),jump('research','全部研究'))}</div>`+
  section('最新取得・洛蘭拍賣',list(v.inventory.filter(r=>/最後位置商會包廂/.test(JSON.stringify(r.fields)))),jump('inventory','全部物品'))+
  `<div class="view-two-col">${section('待支付與待受領',list(v.commitments.filter(r=>['TODO-LAKE','TODO-MANOR-MID','TODO-HONOR','TODO-GRAY'].includes(r.id))))}${section('最近事件',list(v.timeline.slice(-4).reverse()),jump('timeline','查看時間軸'))}</div>`;
 }
 function rowsFor(data,page) {
  const v=data.dashboard;
  if(page==='travel')return v.inventory;
  if(page==='equipment')return v.inventory.filter(r=>/空間道具|魔導器物|首飾/.test(r.category));
  if(page==='player-commissions')return v.commitments.filter(r=>/RESEARCHERS|MANOR|REPORT|CLOTHES|DELIVERY/.test(r.id));
  if(page==='timeline')return history?(data.timeline||[]).filter(r=>!r.id.startsWith('EV-SOURCE-')).map(r=>({id:r.id,name:r.title||r.name||r.id,status:'歷史紀錄',day:r.day,time:r.time,category:'早期事件',fields:Object.fromEntries(Object.entries(r).filter(([k])=>!['id','title','name','day','time'].includes(k)).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):v])),source:r.source})):[...v.timeline].reverse();
  return v[page]||[];
 }
 function showDetail(row) {
  $('inventory-dialog-title').textContent=row.name;
  const doc=context.data.sourceManifest.documents.find(d=>d.id===row.source);
  $('inventory-dialog-body').innerHTML=`<div class="view-dialog-meta">${badge(row.status)}<code>${esc(row.id)}</code></div><dl class="view-fields">${fields(row).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${row.owner?`<p class="view-footnote">權屬口徑：${esc(row.owner)}</p>`:''}<p class="view-footnote">核對時點：第${context.data.dashboard.gameDay}日 ${esc(context.data.dashboard.gameTime)}${doc?` · 來源${doc.id} ${esc(doc.title)}${row.line?`，第${row.line}行`:''}`:''}</p>${doc?`<button type="button" class="small-btn" data-source-view="${doc.id}" ${row.line?`data-source-line="${row.line}"`:''}>查閱來源原文</button>`:''}`;
  $('inventory-dialog').showModal();
 }
 async function loadSource(doc) {
  if(!sourceCache.has(doc.path))sourceCache.set(doc.path,(async()=>{const r=await fetch(doc.path,{cache:'no-store'});if(!r.ok)throw Error('來源讀取失敗');const p=await r.json();return await new Response(new Blob([Uint8Array.from(atob(p.text),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();})());
  try{return await sourceCache.get(doc.path);}catch(e){sourceCache.delete(doc.path);throw e;}
 }
 function sources(data) { return '<p class="view-intro">九份完整原文與歷史附錄保留在這裡，供核對與下載。</p><div class="view-cards">'+data.sourceManifest.documents.map(d=>`<article class="view-card"><span class="view-kicker">來源 ${d.id}</span><h3>${esc(d.title)}</h3><p class="view-footnote">${esc(d.name)}</p><div class="view-actions"><button class="small-btn" data-source-view="${d.id}">查閱原文</button><button class="small-btn" data-source-download="${d.id}">下載MD</button></div></article>`).join('')+'</div>'; }
 function render(next) {
  context=next;const {data,page,query}=next,v=data.dashboard;
  $('quest-category-filter').hidden=true;$('quest-priority').hidden=true;$('notice').hidden=true;
  $('dashboard-toolbar').hidden=['overview','sources','characters'].includes(page);
  if(!v||v.sourceHash!==data.sourceManifest.contentHash){$('content').innerHTML=empty('現況清單尚未完成核對，請先查閱來源檔案。')+sources(data);return;}
  if(previousPage!==page){category='';offset=0;history=false;$('status-filter').value='';previousPage=page;}
  if(page==='overview'){$('content').innerHTML=overview(data,v);return;}
  if(page==='sources'){$('content').innerHTML=sources(data);return;}
  if(page==='characters'){$('content').innerHTML=section('澈・角色現況',cards([{id:'HERO',name:'澈',status:'健康無傷',source:'06',fields:{'身分':data.hero.identity,'公會階級':'艾瑟蘭A／維蘭蒂亞A','身體狀態':'整夜未眠；已午餐','爵位':'世襲赤狼伯爵；東境榮譽伯爵未受領'}},{id:'ABILITY',name:'既有能力',status:'歷史能力延續',source:'06',fields:{'能力':'現代網購、異世界收購、無限空間、任何武器完美駕馭','其他能力':'深度鑑定與其他已確立能力依來源06；不新增或重置','魔法成果':'已解析知識不等於已學會術式'}}]))+section('A → S 晉升',cards([{id:'ADV',name:'艾瑟蘭晉升進度',status:'確認下限',source:'06',fields:{'合格任務':'11／90','困難任務':'9／25','跨界任務':'維蘭蒂亞兩件S級分開記錄，不混算'}}]));return;}
  const all=rowsFor(data,page),statuses=[...new Set(all.map(r=>r.status))],select=$('status-filter'),value=select.value;
  select.innerHTML='<option value="">所有狀態</option>'+statuses.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');select.value=statuses.includes(value)?value:'';
  const groups=[...new Set(all.map(r=>r.category).filter(Boolean))];
  let chips=groups.length>1?`<div class="view-chips" role="group" aria-label="分類篩選"><button type="button" data-view-category="" aria-pressed="${!category}">全部 <small>${all.length}</small></button>${groups.map(g=>`<button type="button" data-view-category="${esc(g)}" aria-pressed="${category===g}">${esc(g)} <small>${all.filter(r=>r.category===g).length}</small></button>`).join('')}</div>`:'';
  let pre='';
  if(page==='quests'){chips='<div class="view-chips" role="group" aria-label="任務四區篩選"><button data-view-category="" aria-pressed="'+!category+'">全部</button>'+['一般公會委託','夢想小隊專屬委託','夢想飛天號專屬急件運輸','隊伍招募／遠征徵人'].map(n=>`<button data-view-category="${n}" aria-pressed="${category===n}">${n} <small>${all.filter(r=>r.category===n).length}</small></button>`).join('')+'</div>';pre='<div class="view-two-col"><section class="view-focus"><h2>正在進行 <strong>0</strong></h2><p>目前沒有已接取、未完成的公會任務。</p></section><section class="view-focus"><h2>正在接洽 <strong>0</strong></h2><p>最新來源未列新的接洽中公會任務。</p></section></div>';}
  if(['inventory','equipment','travel'].includes(page))pre='<p class="view-intro">依物品名稱查找；點名稱查看數量、規格、權屬與位置。同名不同批次分列，容器與內容不重複加總。</p>';
  if(page==='research')pre='<p class="view-intro">每案獨立追蹤；完成、暫停及未委託分開顯示。</p>';
  if(['logistics','workforce'].includes(page))pre='<p class="view-intro">營運配置與最後可核報表分開；較早報表保留原日期，不推算當日收入。</p>';
  if(page==='player-commissions')pre='<p class="view-intro">來源已記錄的受託工作與交付安排；公會正式任務另列。</p>';
  if(page==='timeline')pre=`<div class="view-chips"><button data-view-history="false" aria-pressed="${!history}">第${v.gameDay}日重點事件</button><button data-view-history="true" aria-pressed="${history}">早期已建事件</button></div><p class="view-intro">點事件查看經過、結果與交易資料。更早逐字歷史可至「來源全文」查閱。</p>`;
  const key=[page,query,category,select.value,history].join('|');if(key!==searchKey){offset=0;searchKey=key;}
  const rows=all.filter(r=>(!category||r.category===category)&&(!select.value||r.status===select.value)&&(!query||JSON.stringify(r).toLocaleLowerCase().includes(query.toLocaleLowerCase()))),shown=rows.slice(offset,offset+48);
  const content=['research','properties','logistics','workforce','sidelines','player-commissions','quests'].includes(page)?cards(shown):page==='commitments'?calendar(shown):list(shown);
  const pagination=rows.length>48?`<div class="view-pagination"><button class="small-btn" data-view-page="-48" ${offset===0?'disabled':''}>上一頁</button><span>${offset+1}–${Math.min(offset+48,rows.length)} / ${rows.length}</span><button class="small-btn" data-view-page="48" ${offset+48>=rows.length?'disabled':''}>下一頁</button></div>`:'';
  $('content').innerHTML=pre+chips+`<div class="view-result-count">${rows.length} 項${category?' · '+esc(category):''}</div>`+(rows.length?content:empty('此分類目前沒有符合條件的項目。'))+pagination;
 }
 document.addEventListener('click',async event=>{
  if(event.target.closest('#clear-filters')&&context){category='';offset=0;context={...context,query:''};render(context);return;}
  const t=event.target.closest('[data-view-detail],[data-view-category],[data-view-page],[data-view-jump],[data-view-history],[data-source-view],[data-source-download]');if(!t||!context)return;
  if(t.hasAttribute('data-view-detail')){const r=displayed.get(t.dataset.viewDetail);if(r)showDetail(r);}
  if(t.hasAttribute('data-view-category')){category=t.dataset.viewCategory;render(context);}
  if(t.hasAttribute('data-view-page')){offset=Math.max(0,offset+Number(t.dataset.viewPage));render(context);$('content').scrollIntoView({block:'start'});}
  if(t.hasAttribute('data-view-jump'))document.querySelector(`#nav [data-page="${t.dataset.viewJump}"]`)?.click();
  if(t.hasAttribute('data-view-history')){history=t.dataset.viewHistory==='true';category='';render(context);}
  if(t.hasAttribute('data-source-view')||t.hasAttribute('data-source-download')){
   const doc=context.data.sourceManifest.documents.find(d=>d.id===(t.dataset.sourceView||t.dataset.sourceDownload));if(!doc)return;t.disabled=true;
   try{const text=await loadSource(doc);if(t.hasAttribute('data-source-download')){const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=doc.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}else{const line=Number(t.dataset.sourceLine||0);$('inventory-dialog-title').textContent=doc.title;$('inventory-dialog-body').innerHTML=`<p class="view-footnote">${esc(doc.name)}${line?` · 第${line}行附近`:''}</p><pre class="view-original">${esc(line?text.split('\n').slice(Math.max(0,line-4),line+12).join('\n'):text)}</pre>`;if(!$('inventory-dialog').open)$('inventory-dialog').showModal();}}catch(e){$('notice').hidden=false;$('notice').textContent=e.message;}finally{t.disabled=false;}
  }
 });
 return {render};
})();
