'use strict';
/* Renderer only. All prices, promotion rules and source extracts arrive after authentication. */
(() => {
  const serial = value => JSON.stringify(value).replace(/</g, '\\u003c');
  function runtime(payload) {
    const db = payload.currentPromotions;
    const channels = payload.channelData || {};
    const period = db.period;
    const month = Number(period.slice(5));
    const periodLabel = period.slice(0,4) + ' 年 ' + month + ' 月';
    const firstDay = channels.effectiveDate || period + '-01';
    const lastDay = new Date(Number(period.slice(0,4)), month, 0).getDate();
    const endOfMonth = period + '-' + String(lastDay).padStart(2, '0');
    const rows = db.promotions.filter(p => p.current_period === true && p.source_status !== '關閉' && (!p.end || p.end >= firstDay) && (!p.start || p.start <= endOfMonth));
    const opItems = (channels.opItems || []).filter(p => p.status === 'active');
    const el = id => document.getElementById(id);
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const norm = v => String(v ?? '').normalize('NFKC').toLowerCase().replace(/[\s_－-]/g, '');
    const list = v => Array.isArray(v) ? v.filter(x => x !== null && x !== '') : v == null ? [] : [v];
    const money = n => typeof n === 'number' && Number.isFinite(n) ? '$' + n.toLocaleString('zh-TW') : '原表未列';
    const dateLabel = s => s ? s.replaceAll('-', '/') : '原稿未列';
    const sourceLabel = p => p.source?.filename + '・第 ' + p.source?.page + ' 頁' + (p.source?.table_row ? '・表列 ' + p.source.table_row : '');
    const pageLabel = nums => (nums || []).length ? '來源：' + (db.source?.filename || '本期簡報') + ' 第 ' + nums.join('、') + ' 頁' : '';
    const todayParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
    const today = [todayParts.year,todayParts.month,todayParts.day].join('-');
    const promoCard = p => {
      const status = p.start && today < p.start ? dateLabel(p.start) + ' 生效' : p.end && today > p.end ? '已超過活動期間' : '依資格受理';
      const issue = list(p.source_issue);
      const cells = (title, values, fallback) => '<div class="cp-field"><dt>' + esc(title) + '</dt><dd>' + (list(values).length ? list(values).map(esc).join('<br>') : esc(fallback || '原稿未列')) + '</dd></div>';
      const tiers = list(p.monthly_fee_tiers).map(t => {
        const label = t.min_monthly_fee != null && t.max_monthly_fee != null && t.min_monthly_fee === t.max_monthly_fee ? t.min_monthly_fee + ' 資費' : t.min_monthly_fee != null && t.max_monthly_fee == null ? t.min_monthly_fee + ' 以上' : t.min_monthly_fee == null && t.max_monthly_fee != null ? t.max_monthly_fee + ' 以下' : [t.min_monthly_fee,t.max_monthly_fee].join('–') + ' 資費';
        return label + '：' + money(t.amount);
      });
      return '<article class="cp-offer" data-cp-id="' + esc(p.id) + '"><header><span class="cp-tag">' + esc(p.category_label) + '</span><span class="cp-status">' + esc(status) + '</span></header><h3>' + esc(p.model) + '</h3><p class="cp-benefit">' + esc(p.benefit) + '</p><p class="cp-dates">' + dateLabel(p.start) + ' — ' + dateLabel(p.end) + '｜' + esc(p.source_status) + '</p>' + (issue.length ? '<div class="cp-warning"><b>受理前需確認</b><p>' + issue.map(esc).join('<br>') + '</p></div>' : '') + '<dl class="cp-facts">' + cells('適用對象', p.audience) + cells('專案／資費', [p.plan,...tiers].filter(Boolean), '依原專案資格核對') + cells('約期', list(p.term_months).map(n=>n+' 個月'), '原稿未列限定約期；仍須核對專案') + cells('必要條件', p.conditions, '依原專案資格與 FE 核對') + cells('併用／互斥', p.stacking, '未明列可併用，不自行相加') + (list(p.exclusions).length ? cells('排除',p.exclusions) : '') + '</dl><details class="cp-more"><summary>屬性代碼、通路與來源</summary><p><b>通路：</b>' + esc(list(p.channels).join('／') || '原稿未列') + '</p><p><b>屬性：</b><br>' + (list(p.codes).map(esc).join('<br>') || '原稿未列') + '</p>' + (list(p.stacking_codes).length ? '<p><b>組合屬性：</b><br>' + list(p.stacking_codes).map(esc).join('<br>') + '</p>' : '') + (list(p.notes).length ? '<p>' + list(p.notes).map(esc).join('<br>') + '</p>' : '') + '<p class="cp-source">' + esc(sourceLabel(p)) + '</p><button type="button" data-cp-source="' + esc(p.id) + '">對照來源文字</button></details></article>';
    };
    let page = 0;
    function filtered() {
      const term = norm(el('cpQuery').value);
      const category = el('cpCategory').value;
      const rate = el('cpRate').value === '' ? null : Number(el('cpRate').value);
      const months = el('cpMonths').value === '' ? null : Number(el('cpMonths').value);
      return rows.filter(p => (!category || p.category === category) && (!term || norm([p.model,p.category_label,p.benefit,p.plan,...list(p.audience),...list(p.codes),...list(p.stacking_codes),...list(p.conditions),...list(p.notes)].join(' ')).includes(term)) && (rate == null || !p.monthly_fee_tiers?.length || p.monthly_fee_tiers.some(t => (t.min_monthly_fee == null || rate >= t.min_monthly_fee) && (t.max_monthly_fee == null || rate <= t.max_monthly_fee))) && (months == null || !list(p.term_months).length || list(p.term_months).includes(months)));
    }
    function renderRules(reset = false) {
      if(reset)page=0;
      const results=filtered(), size=12, pages=Math.max(1,Math.ceil(results.length/size));
      page=Math.min(page,pages-1);
      el('cpCount').textContent=results.length+' 筆來源分組促案｜第 '+(page+1)+' / '+pages+' 頁';
      el('cpResults').innerHTML=results.length ? results.slice(page*size,(page+1)*size).map(promoCard).join('') : '<div class="cp-empty">本期資料沒有符合的促案。可清除條件重新查詢；未列不代表有 0 元優惠。</div>';
      el('cpPrev').disabled=page===0;el('cpNext').disabled=page+1>=pages;
      el('cpSelectionNote').hidden=el('cpRate').value===''&&el('cpMonths').value==='';
    }
    function go(tab){window.activate(tab);}
    function openSource(id) {
      const p=rows.find(r=>r.id===id);if(!p)return;
      el('cpSourceTitle').textContent=sourceLabel(p);
      const text=p.source_excerpt || p.source_text || (p.raw_cells ? p.raw_cells.map((x,i)=>'原欄 '+(i+1)+'｜'+x).join('\n') : ['機款｜'+p.model,'優惠原文｜'+p.benefit,p.qualification_text?'資格／屬性原文｜'+p.qualification_text:'',...list(p.codes).map(x=>'屬性｜'+x),...list(p.notes).map(x=>'備註｜'+x)].filter(Boolean).join('\n\n'));
      el('cpSourceText').textContent=text;
      el('cpSourceWarning').textContent=list(p.source_issue).join('；');
      el('cpSourceWarning').hidden=!list(p.source_issue).length;
      el('cpSourceDialog').showModal();
    }
    function openSheet(name,cell='A1') {
      const d=window.priceDesk?.getData(), index=d?.sheets.findIndex(s=>s.name===name);
      if(index == null || index < 0){el('cpNotice').textContent='本期原表尚未載入，請稍候再試。';return;}
      if(typeof window.sourceGo==='function')window.sourceGo(index,cell);
      else {go('raw');el('rawSheet').value=String(index);el('rawSheet').dispatchEvent(new Event('change',{bubbles:true}));}
    }
    function lookup(text) {
      el('resetSearch')?.click();
      el('searchQuery').value=text;
      el('searchQuery').dispatchEvent(new Event('input',{bubbles:true}));
      go('search');
    }
    function opCard(p) {
      return '<article class="cp-op-item"><div><span class="cp-tag">' + esc(p.category) + '</span><span class="cp-op-state '+(p.canBundle?'':'cp-single')+'">' + (p.canBundle?'原表可搭專案':'不搭專案') + '</span></div><h3>' + esc(p.name) + '</h3><p class="cp-sku">' + esc(p.sku) + '</p><div class="cp-actions"><button type="button" data-cp-op="' + esc(p.sku) + '">' + (p.canBundle?'查此料號價格':'查單機價') + '</button><button type="button" data-cp-op-source="' + esc(p.sku) + '">核對原表 ' + esc(p.source?.cell || '') + '</button></div></article>';
    }
    let opPage=0;
    function renderOp(reset=false){
      if(reset)opPage=0;
      const term=norm(el('cpOpQuery').value),category=el('cpOpCategory').value,bundled=el('cpOpBundle').value;
      const found=opItems.filter(p=>(!term||norm(p.name+' '+p.sku+' '+p.brand).includes(term))&&(!category||p.category===category)&&(!bundled||(bundled==='yes')===!!p.canBundle));
      const size=12,pages=Math.max(1,Math.ceil(found.length/size));opPage=Math.min(opPage,pages-1);
      el('cpOpCount').textContent=found.length+' 筆有效料號｜第 '+(opPage+1)+' / '+pages+' 頁';
      el('cpOpResults').innerHTML=found.length?found.slice(opPage*size,(opPage+1)*size).map(opCard).join(''):'<div class="cp-empty">本期 OP 清單沒有符合的有效料號。</div>';
      el('cpOpPrev').disabled=opPage===0;el('cpOpNext').disabled=opPage+1>=pages;
    }
    function singlePrice(p) {
      const d=window.priceDesk?.getData(), product=d?.products.get(p.sku);
      el('cpSourceTitle').textContent=p.name+'｜不搭專案';
      el('cpSourceText').textContent='料號：'+p.sku+'\n本期單機價：'+money(product?.price)+'\nOP 原表註記：'+p.rawCanBundle+'（不搭專案）\n來源：'+(channels.priceSource||'本期價格表')+'｜'+p.source.sheet+'!'+p.source.cell+(product?'\n單機價來源：'+d.sheets[product.sheet].name+'!'+product.priceCell:'\n本期商品主檔沒有此料號價格，請先確認。');
      el('cpSourceWarning').hidden=true;el('cpSourceDialog').showModal();
    }
    function copyText() {
      const q=db.quick_read||{};
      return ['【'+(channels.periodCode||period)+'｜OP／SMG／CBG 速讀】',periodLabel+'｜'+dateLabel(firstDay)+' 生效','','OP｜'+(q.op?.body||''),'SMG｜依本期企客員工眷案原表，核對資費、約期與方案版本。',...(q.cbg||[]).map(x=>x.title+'：'+x.body),'','本期價格不自動再扣促案。資格、併用條件與屬性需依 FE 核對。'].join('\n');
    }
    async function copyGuide() {
      const text=copyText();
      try{await navigator.clipboard.writeText(text);el('cpNotice').textContent='已複製速讀內容。';}
      catch{el('cpSourceTitle').textContent='複製本期速讀';el('cpSourceWarning').hidden=true;el('cpSourceText').textContent=text;el('cpSourceDialog').showModal();}
    }
    const q=db.quick_read||{};
    const activeCount=opItems.length,bundleCount=opItems.filter(p=>p.canBundle).length;
    const guide=el('pane-current-guide');
    guide.innerHTML='<header class="cp-hero"><div><p class="cp-eyebrow">'+esc(channels.periodCode||period)+' · 北一二C</p><h2>OP／SMG／CBG 一頁速讀</h2><p>'+esc(periodLabel)+'｜'+dateLabel(firstDay)+' 生效</p></div><button type="button" id="cpCopyGuide">複製群組速讀</button></header><div class="cp-notice">只使用本期價格與促案。價格表金額保留原值，優惠不自動再次扣除。</div><div id="cpNotice" role="status" aria-live="polite"></div><div class="cp-channel-grid"><section class="cp-channel"><span class="cp-channel-label">OP</span><h3>'+esc(q.op?.heading||'OP 商品')+'</h3><p>'+esc(q.op?.body||'依本期 OP 料號清單查詢。')+'</p><div class="cp-metrics"><b>'+activeCount+'</b>有效料號 · <b>'+bundleCount+'</b>可搭專案</div><p class="cp-small">另 '+(activeCount-bundleCount)+' 筆原表註記不搭專案；上架狀態依 '+dateLabel(firstDay)+' 核對。</p><button type="button" data-cp-open-op>查看 OP 分類清單</button><small>'+esc(pageLabel(q.op?.source_pages))+'</small></section><section class="cp-channel"><span class="cp-channel-label">SMG</span><h3>企客員工眷案</h3><p>先確認員眷申辦資格，再依本期專案原欄名選擇資費、約期及方案版本。</p><p class="cp-small">本次促案簡報沒有 SMG 額外優惠；CBG 活動不能直接套用。</p>'+list(channels.smgSheets).map(s=>'<button type="button" data-cp-sheet="'+esc(s)+'">開啟 SMG 價格原表</button><small>'+esc(s)+'</small>').join('')+'</section><section class="cp-channel"><span class="cp-channel-label">CBG</span><h3>一般專案與適用優惠</h3><p>先查本期購機價，再核對老客戶、舊換新、回娘家／新朋友、升轉／4升5等資格。</p><p class="cp-small">不同規格、專案、申辦類型及互斥優惠分開核對。</p><div class="cp-actions"><button type="button" data-cp-tab="search">快速查價</button><button type="button" data-cp-tab="current-promos">查當月促案</button></div></section></div><section class="cp-highlight"><div class="cp-section-head"><h2>本期門市重點</h2><span>讀重點，再查資格</span></div><div class="cp-note-grid">'+(q.cbg||[]).map((item,i)=>'<article><span class="cp-order">'+String(i+1).padStart(2,'0')+'</span><div><h3>'+esc(item.title)+'</h3><p>'+esc(item.body)+'</p><small>'+esc(pageLabel(item.source_pages))+'</small></div></article>').join('')+'</div></section><details class="cp-priority"><summary>本期重點 Device</summary><ul>'+(db.priority_devices||[]).map(item=>'<li><b>'+esc(item.category)+'</b> '+esc(item.text.replace(/^\d+\.\s*/,''))+'</li>').join('')+'</ul><small>'+esc(pageLabel([11]))+'</small></details><section id="cpOpSection" class="cp-op-section" hidden><div class="cp-section-head"><h2>OP 有效料號</h2><span>依原表上下架日</span></div><div class="cp-filters"><label>品名／料號<input type="search" id="cpOpQuery" placeholder="例如：Mac、PS5、料號"></label><label>OP 系列<select id="cpOpCategory"><option value="">全部系列</option>'+[...new Set(opItems.map(p=>p.category))].map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label>搭專案<select id="cpOpBundle"><option value="">全部</option><option value="yes">可搭專案</option><option value="no">不搭專案</option></select></label></div><p id="cpOpCount" class="cp-small" role="status"></p><div class="cp-op-grid" id="cpOpResults"></div><div class="cp-pager"><button type="button" id="cpOpPrev">上一頁</button><button type="button" id="cpOpNext">下一頁</button></div></section><footer class="cp-footer">機密・限門市內部使用｜價格來源：'+esc(channels.priceSource||'本期價格表')+'｜促案來源：'+esc(db.source?.filename||'本期簡報')+'</footer>';
    const cats=[...new Map(rows.map(p=>[p.category,p.category_label]))];
    const rates=channels.rates||[199,398,399,499,599,699,799,999,1199,1399,1599,1899,2699];
    const terms=channels.terms||[24,30,36,48];
    el('pane-current-promos').innerHTML='<header class="cp-hero"><div><p class="cp-eyebrow">'+esc(channels.periodCode||period)+' · 促案查詢</p><h2>'+month+' 月促案與屬性</h2><p>'+esc(q.validity||periodLabel)+'</p></div><button type="button" data-cp-tab="current-guide">回到一頁速讀</button></header><div class="cp-notice">各項金額保留原稿條件；「最高」與組合總額不是額外折扣。未明列的疊加不自行相加。</div><div class="cp-filters cp-rule-filters"><label>機款／屬性代碼／關鍵字<input type="search" id="cpQuery" placeholder="例如：Reno17、Pixel 11、833"></label><label>促案類別<select id="cpCategory"><option value="">全部類別</option>'+cats.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label><label>資費<select id="cpRate"><option value="">全部資費</option>'+rates.map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label><label>約期<select id="cpMonths"><option value="">全部約期</option>'+terms.map(n=>'<option value="'+n+'">'+n+' 個月</option>').join('')+'</select></label><button type="button" id="cpReset">清除條件</button></div><p class="cp-small" id="cpSelectionNote" hidden>已篩選原稿明列的資費／約期；未列門檻者仍會顯示，請逐筆確認申辦資格。</p><p id="cpCount" class="cp-small" role="status" aria-live="polite"></p><div class="cp-offers" id="cpResults"></div><div class="cp-pager"><button type="button" id="cpPrev">上一頁</button><button type="button" id="cpNext">下一頁</button></div><details class="cp-priority"><summary>原稿需確認事項</summary>'+list(db.source_issues).map(i=>'<p><b>第 '+esc(i.page)+' 頁：</b>'+esc(i.issue)+'<br>'+esc(i.handling)+'</p>').join('')+'</details><footer class="cp-footer">來源：'+esc(db.source?.filename||'本期簡報')+'｜僅列本期 '+rows.length+' 筆來源分組促案；實際受理依活動起訖與 FE 資格。</footer>';
    const dialog=document.createElement('dialog');dialog.id='cpSourceDialog';dialog.className='cp-dialog';dialog.innerHTML='<div class="cp-section-head"><h2 id="cpSourceTitle"></h2><button type="button" id="cpSourceClose">關閉</button></div><p id="cpSourceWarning" class="cp-warning" hidden></p><pre id="cpSourceText"></pre>';document.body.append(dialog);
    el('cpSourceClose').onclick=()=>dialog.close();el('cpCopyGuide').onclick=copyGuide;
    el('cpQuery').oninput=()=>renderRules(true);['cpCategory','cpRate','cpMonths'].forEach(id=>el(id).onchange=()=>renderRules(true));
    el('cpReset').onclick=()=>{['cpQuery','cpCategory','cpRate','cpMonths'].forEach(id=>el(id).value='');renderRules(true);};
    el('cpPrev').onclick=()=>{page--;renderRules();el('cpCount').scrollIntoView({block:'nearest'});};el('cpNext').onclick=()=>{page++;renderRules();el('cpCount').scrollIntoView({block:'nearest'});};
    el('cpOpQuery').oninput=()=>renderOp(true);['cpOpCategory','cpOpBundle'].forEach(id=>el(id).onchange=()=>renderOp(true));
    el('cpOpPrev').onclick=()=>{opPage--;renderOp();};el('cpOpNext').onclick=()=>{opPage++;renderOp();};
    const previous=window.activate;
    window.activate=function(tab){if(tab==='promos'||tab==='november')tab='current-promos';if(tab==='channel-guide')tab='current-guide';if(['current-guide','current-promos'].includes(tab)){document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('active',p.id==='pane-'+tab));document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));el('ratePanel').hidden=true;return;}return previous(tab);};
    el('nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b&&['current-guide','current-promos','promos','november','channel-guide'].includes(b.dataset.tab)){e.preventDefault();e.stopImmediatePropagation();go(b.dataset.tab);}},true);
    document.addEventListener('click',e=>{
      const source=e.target.closest('[data-cp-source]');if(source){openSource(source.dataset.cpSource);return;}
      const nav=e.target.closest('[data-cp-tab]');if(nav){go(nav.dataset.cpTab);return;}
      const sheet=e.target.closest('[data-cp-sheet]');if(sheet){openSheet(sheet.dataset.cpSheet);return;}
      const open=e.target.closest('[data-cp-open-op]');if(open){el('cpOpSection').hidden=false;renderOp();el('cpOpSection').scrollIntoView({block:'start',behavior:'smooth'});return;}
      const op=e.target.closest('[data-cp-op]');if(op){const item=opItems.find(p=>p.sku===op.dataset.cpOp);if(item){if(item.canBundle)lookup(item.sku);else singlePrice(item);}return;}
      const opSource=e.target.closest('[data-cp-op-source]');if(opSource){const item=opItems.find(p=>p.sku===opSource.dataset.cpOpSource);if(item)openSheet(item.source.sheet,item.source.cell);}
    });
    renderRules();renderOp();
    window.cayaCurrentPromotions={period,rows:()=>rows.slice(),filter:filtered,openSource,open:()=>go('current-promos'),openFiltered:(query='',category='')=>{el('cpQuery').value=query;el('cpCategory').value=category;el('cpRate').value='';el('cpMonths').value='';renderRules(true);go('current-promos');},lookup,copyText};
  }
  const style=`
#pane-current-guide,#pane-current-promos{color:#173e3b;--cp-line:#d5e4dd;--cp-green:#11695f;--cp-muted:#5c746e;font-size:16px;line-height:1.7}
#pane-current-guide *,#pane-current-promos *{box-sizing:border-box}.cp-hero{background:linear-gradient(120deg,#103f3b,#197566);color:#fff;border-radius:18px;padding:24px 26px;display:flex;justify-content:space-between;align-items:center;gap:18px}.cp-hero h2{color:#fff;font-size:27px;margin:3px 0 8px;line-height:1.35}.cp-hero p{margin:0}.cp-eyebrow{font-size:11px;letter-spacing:1.7px;opacity:.8}.cp-hero button{flex-shrink:0;background:#fff;color:#0e5149;border:0}.cp-notice{padding:11px 15px;margin:14px 0;background:#edf5ef;border:1px solid var(--cp-line);border-radius:10px;font-size:14px}.cp-channel-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.cp-channel{padding:22px;background:#fff;border:1px solid var(--cp-line);border-radius:14px}.cp-channel-label{display:inline-block;font-size:12px;font-weight:850;letter-spacing:1px;color:var(--cp-green);background:#e7f3ed;border-radius:7px;padding:3px 10px}.cp-channel h3{font-size:20px;margin:10px 0}.cp-channel p{margin:8px 0}.cp-channel small{display:block;margin-top:10px;font-size:11px;color:var(--cp-muted);overflow-wrap:anywhere}.cp-metrics{margin-top:12px;padding-top:10px;border-top:1px solid var(--cp-line);font-size:13px}.cp-metrics b{font-size:21px;color:var(--cp-green)}.cp-small{font-size:13px;color:var(--cp-muted);line-height:1.6}.cp-actions{display:flex;flex-wrap:wrap;gap:8px}.cp-highlight,.cp-op-section{margin-top:24px}.cp-section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.cp-section-head h2{font-size:21px;margin:0}.cp-section-head span{font-size:12px;color:var(--cp-muted)}.cp-note-grid{background:#fff;border:1px solid var(--cp-line);border-radius:14px;overflow:hidden}.cp-note-grid article{padding:17px 20px;display:flex;gap:16px;border-bottom:1px solid var(--cp-line)}.cp-note-grid article:last-child{border-bottom:0}.cp-order{font-size:22px;font-weight:850;color:#7bad99;line-height:1.4}.cp-note-grid h3{font-size:17px;margin:0 0 4px}.cp-note-grid p{margin:0}.cp-note-grid small{font-size:11px;color:var(--cp-muted)}.cp-priority{border:1px solid var(--cp-line);background:#fff;padding:15px 19px;border-radius:12px;margin-top:18px}.cp-priority summary{font-weight:700;cursor:pointer}.cp-priority li{padding:3px 0;font-size:14px}.cp-priority p{font-size:14px}.cp-priority small{font-size:11px;color:var(--cp-muted)}.cp-filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px;padding:15px;background:#fff;border:1px solid var(--cp-line);border-radius:12px;margin:14px 0}.cp-rule-filters{grid-template-columns:2fr 1fr .8fr .8fr auto;align-items:end}.cp-filters label{font-size:12px;font-weight:700;display:block;min-width:0}.cp-filters input,.cp-filters select{display:block;width:100%;min-height:42px;padding:8px 10px;margin-top:5px;border:1px solid #c3d7cd;border-radius:8px;color:#173e3b;background:#fff;font:inherit;font-size:14px}.cp-filters button{min-height:42px}.cp-offers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;align-items:start}.cp-offer{border:1px solid var(--cp-line);background:#fff;border-radius:13px;padding:18px;min-width:0}.cp-offer header{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}.cp-tag{font-size:11px;padding:3px 8px;border-radius:5px;background:#e8f3ed;color:#1d685a;font-weight:700}.cp-status{font-size:11px;color:#705529}.cp-offer h3{font-size:19px;line-height:1.4;margin:12px 0 8px}.cp-benefit{font-size:18px;font-weight:750;color:#126256;line-height:1.55;white-space:pre-line;margin:8px 0}.cp-dates{font-size:11px;color:var(--cp-muted);margin:8px 0}.cp-facts{margin:12px 0;font-size:13px;line-height:1.7}.cp-field{display:grid;grid-template-columns:80px 1fr;gap:10px;border-top:1px solid #e8eeea;padding:7px 0}.cp-field dt{font-weight:700;color:#60756d}.cp-field dd{margin:0;min-width:0;overflow-wrap:anywhere}.cp-more{font-size:13px;border-top:1px solid var(--cp-line);padding-top:10px}.cp-more summary{font-weight:700;cursor:pointer}.cp-more p{overflow-wrap:anywhere;white-space:pre-line}.cp-source{font-size:11px;color:var(--cp-muted)}.cp-warning{background:#fff5e5;color:#76521f;border:1px solid #ecd5a7;padding:10px 12px;border-radius:8px;font-size:12px}.cp-warning p{margin:4px 0 0}.cp-empty{padding:26px;background:#fff;border:1px solid var(--cp-line);border-radius:12px;grid-column:1/-1}.cp-pager{display:flex;justify-content:center;gap:10px;margin:16px 0}.cp-pager button:disabled{opacity:.4;cursor:default}.cp-footer{font-size:11px;color:var(--cp-muted);border-top:1px solid var(--cp-line);padding:15px 0;margin-top:22px;overflow-wrap:anywhere}.cp-op-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.cp-op-item{background:#fff;border:1px solid var(--cp-line);padding:16px;border-radius:12px;min-width:0}.cp-op-item h3{font-size:15px;line-height:1.6;margin:12px 0 5px}.cp-op-item button{font-size:12px;padding:7px 10px}.cp-op-state{display:inline-block;font-size:10px;margin-left:5px;color:#18624d}.cp-op-state.cp-single{color:#8a5729}.cp-sku{font-size:11px;color:var(--cp-muted);overflow-wrap:anywhere}.cp-dialog{width:min(820px,94vw);max-height:90dvh;border:1px solid #b8cfc4;border-radius:15px;padding:22px;color:#173e3b}.cp-dialog::backdrop{background:#0a302b88}.cp-dialog h2{font-size:18px}.cp-dialog pre{font:14px/1.9 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}.cp-dialog .cp-section-head{position:sticky;top:-22px;background:#fff;padding:8px 0}.cp-dialog button{flex-shrink:0}#cpNotice:empty{display:none}#cpNotice{padding:8px 0;color:#286d53;font-size:13px}
@media(max-width:1100px){.cp-channel-grid{grid-template-columns:1fr}.cp-rule-filters{grid-template-columns:2fr 1fr 1fr 1fr}.cp-rule-filters>button{grid-column:4}.cp-op-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cp-channel{padding:18px}.cp-channel-grid .cp-channel p{font-size:14px}}
@media(max-width:650px){.cp-hero{padding:20px;display:block}.cp-hero h2{font-size:23px}.cp-hero button{margin-top:13px;font-size:13px}.cp-offers,.cp-op-grid{grid-template-columns:1fr}.cp-filters,.cp-rule-filters{grid-template-columns:1fr 1fr;gap:9px;padding:12px}.cp-filters label:first-child{grid-column:1/-1}.cp-rule-filters>button{grid-column:auto}.cp-note-grid article{padding:15px;gap:10px}.cp-note-grid h3{font-size:16px}.cp-note-grid p{font-size:14px}.cp-order{font-size:18px}.cp-section-head h2{font-size:19px}.cp-channel-grid{gap:11px}.cp-field{grid-template-columns:72px 1fr;gap:8px}.cp-benefit{font-size:17px}.cp-offer{padding:16px}.cp-offer h3{font-size:18px}.cp-channel small{font-size:10px}.cp-dialog{padding:18px}.cp-dialog .cp-section-head{top:-18px}}
@media print{.cp-filters,.cp-pager,.cp-actions,.cp-hero button,.cp-more button{display:none!important}.cp-hero{background:#fff;color:#173e3b;border:1px solid #173e3b}.cp-hero h2{color:#173e3b}.cp-channel-grid{grid-template-columns:repeat(3,1fr)}.cp-offer{break-inside:avoid}.cp-offers{grid-template-columns:1fr 1fr}}
`;
  window.cayaApplyCurrentPromotions = function(doc, bundle) {
    const p=bundle?.currentPromotions;
    if(!p || !/^\d{4}-\d{2}$/.test(p.period) || !Array.isArray(p.promotions) || !p.promotions.length)throw Error('本期促案資料不完整，已停止載入。');
    if(p.promotions.some(r=>r.current_period!==true || r.source_status==='關閉'))throw Error('本期促案包包含非當期記錄，已停止載入。');
    const nav=doc.getElementById('nav'), workspace=doc.querySelector('.workspace');
    if(!nav || !workspace)throw Error('工作台版型不相容，請重新載入。');
    ['pane-november','pane-channel-guide','novemberRuntime','novemberSourceDialog','currentPromotionsRuntime','pane-current-guide','pane-current-promos','currentPromotionsStyle'].forEach(id=>doc.getElementById(id)?.remove());
    nav.querySelectorAll('[data-tab="november"],[data-tab="channel-guide"],[data-tab="current-guide"],[data-tab="current-promos"]').forEach(x=>x.remove());
    const old=nav.querySelector('[data-tab="promos"]');if(old)old.hidden=true;
    for(const [tab,title] of [['current-guide','OP／SMG／CBG 速讀'],['current-promos',Number(p.period.slice(5))+' 月促案']]) {
      const button=doc.createElement('button');button.type='button';button.dataset.tab=tab;button.textContent=title;nav.append(button);
      const pane=doc.createElement('section');pane.id='pane-'+tab;pane.className='pane';workspace.append(pane);
    }
    const css=doc.createElement('style');css.id='currentPromotionsStyle';css.textContent=style;doc.head.append(css);
    const boot=doc.createElement('script');boot.id='currentPromotionsRuntime';boot.textContent='('+runtime.toString()+')('+serial({currentPromotions:p,channelData:bundle.channelData||{}})+');';doc.body.append(boot);
    doc.documentElement.dataset.cayaCurrentPeriod=p.period;
    return doc;
  };
})();
