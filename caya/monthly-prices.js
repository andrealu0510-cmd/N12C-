'use strict';
(() => {
  const serialize = value => JSON.stringify(value).replace(/</g, '\\u003c');
  const money = value => '$' + value.toLocaleString('zh-TW');

  function element(doc, tag, text) {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function addOverview(doc, edition, date) {
    const pane = doc.getElementById('pane-changes');
    const card = element(doc, 'section');
    card.className = 'card monthly-card';
    card.append(element(doc, 'h2', '12 月價格異動重點'));
    card.append(element(doc, 'p', '依商品總表的異動標記合併同價顏色。單機價差以 11/2 與 12/1 同料號比較。'));
    const table = element(doc, 'table');
    const head = table.createTHead().insertRow();
    for (const label of ['機型／品項', '11/2 單機價', '12/1 單機價', '價差', '12/1 原表']) {
      const th = element(doc, 'th', label); th.scope = 'col'; head.append(th);
    }
    const body = table.createTBody();
    const ordered = edition.changes.slice().sort((a,b) => Number(b.previous !== null) - Number(a.previous !== null) || b.price - a.price);
    for (const item of ordered) {
      const tr = body.insertRow();
      const delta = item.previous === null ? null : item.price - item.previous;
      const th = element(doc, 'th', item.model.replace('_',' ')); th.scope = 'row'; tr.append(th);
      tr.insertCell().textContent = item.previous === null ? '同料號未列' : money(item.previous);
      tr.insertCell().textContent = money(item.price);
      tr.insertCell().textContent = delta === null ? '—' : (delta > 0 ? '+' : '') + delta.toLocaleString('zh-TW');
      const cell = tr.insertCell();
      const button = element(doc,'button',item.rows.length + ' 筆・I' + item.rows[0]);
      button.type = 'button'; button.className = 'sourcebtn';
      button.dataset.source = '1|I' + item.rows[0];
      button.title = edition.sourceSheet + '!I' + item.rows[0];
      cell.append(button);
    }
    const scroll = element(doc, 'div'); scroll.className = 'monthly-scroll'; scroll.append(table);
    card.append(scroll);
    pane.prepend(card);
    const detail = element(doc,'aside'); detail.className = 'monthly-intro';
    const count = ordered.reduce((n,item) => n + item.rows.length, 0);
    detail.append(element(doc,'strong',date.replaceAll('-','/') + ' 價格表'),element(doc,'span',count+' 個料號標記異動'));
    const link = element(doc,'button','查看本月異動'); link.type='button'; link.dataset.monthlyChanges=''; detail.append(link);
    doc.getElementById('pane-search').prepend(detail);
  }

  function addArchive(doc, bundle) {
    if (!bundle.lookupHtml || bundle.month !== '2026-11') return;
    const area = element(doc, 'details');
    area.className = 'card monthly-card';
    area.append(element(doc, 'summary', '歷史資料｜11 月促案與通路速讀'));
    area.append(element(doc, 'p', '以下為 11 月公告。12 月的購機折價與併用條件請依 12 月正式公告確認。'));
    if (window.cayaArchivedGuide) {
      const guide = element(doc,'details');
      guide.append(element(doc,'summary','11 月 OP／SMG／CBG 通路速讀'));
      const frame = element(doc,'iframe'); frame.title = '11 月通路速讀（歷史）';
      frame.setAttribute('sandbox',''); frame.setAttribute('loading','lazy'); frame.srcdoc=window.cayaArchivedGuide;
      guide.append(frame);area.append(guide);
    }
    const frame = element(doc,'iframe'); frame.title = '11 月促案快查（歷史）';
    frame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals');
    frame.setAttribute('loading','lazy'); frame.srcdoc=bundle.lookupHtml; area.append(frame);
    doc.getElementById('pane-promos').prepend(area);
  }

  function priceOnlyView(doc, date, bundle) {
    const period = date.slice(0, 7), month = Number(period.slice(5));
    const data = doc.getElementById('promotionData'), previous = JSON.parse(data.textContent);
    // A separately published promotion pack for this edition takes precedence.
    if (previous.period === period && previous.rules?.length) return false;
    const pack = {schema:'twm-price-promotion-pack/1.0', priceOnly:true, period,
      version:month+' 月促案待公告', prepared:date, currency:'TWD', confidential:true,
      models:{...previous.models,...bundle.pack?.models}, categories:previous.categories || {},
      reviewStatus:'僅有當期價格表', codeLabels:{}, sources:[], rules:[], issues:[], stackPolicies:[]};
    data.textContent = serialize(pack);
    const heading = month+' 月手機價格查詢';
    const notice = month+' 月購機折價與疊加條件待正式公告確認。';
    const scripts = [...doc.querySelectorAll('script:not([src]):not([type="application/json"])')];
    function patch(needle, replacement) {
      const matches = scripts.filter(s=>s.textContent.includes(needle));
      if (matches.length!==1) throw Error('價格工作台格式已更新，請重新載入確認。');
      matches[0].textContent = matches[0].textContent.replace(needle,()=>replacement);
    }
    patch('!pack.rules.length||pack.rules.length>10000',
      '(!pack.rules.length && pack.priceOnly!==true)||pack.rules.length>10000');
    patch('function renderLibrary(){','function renderLibrary(){if(pack.priceOnly){document.title='+serialize(heading)+';document.querySelector(".topline h1").textContent=document.title;return;}');
    for (const fn of ['function promoAnswer(q){','function codeAnswer(q){']) {
      patch(fn, fn+'if(pack().priceOnly)return '+serialize('<h3>當期促案待確認</h3><p>'+notice+'</p>')+';');
    }
    doc.title = heading; doc.querySelector('.topline h1').textContent = heading;
    doc.getElementById('promotionHeading').textContent = '專案價與促案';
    doc.getElementById('promotionHeading').previousElementSibling.textContent = period;
    doc.querySelector('#promotionPanel .promo-safe-note').textContent=notice;
    const rulePane=doc.getElementById('pane-promos');
    for (const stale of [...rulePane.children]) stale.hidden=true;
    const current=element(doc,'section'); current.className='card monthly-card';
    current.append(element(doc,'h2',month+' 月通路查價'),element(doc,'p',notice));
    for(const txt of ['CBG 一般案｜依機型、資費與約期，在一般 5G 或 iPhone 專案表核價。','SMG 員眷案｜使用「企客員工眷案」頁籤，核對欄名與適用條件。','OP 商品｜在「OP料號清單」查看上架日、下架日及是否搭專案，依料號核對價格。']) current.append(element(doc,'p',txt));
    addArchive(doc,bundle);rulePane.prepend(current);
    const nav=doc.querySelector('[data-tab="promos"]');nav.textContent='通路查價與歷史促案';
    const style=element(doc,'style');
    style.textContent='.monthly-card{padding:18px;margin-bottom:14px}.monthly-card h2{margin:0}.monthly-card p{margin:.6em 0;color:#37545b}.monthly-card summary{cursor:pointer;font-weight:700;padding:.6em 0}.monthly-card iframe{width:100%;height:70vh;border:1px solid #cfddd8;border-radius:10px}.monthly-scroll{overflow-x:auto}.monthly-scroll table{width:100%;min-width:540px}.monthly-scroll td,.monthly-scroll th{padding:8px;text-align:left}.monthly-intro{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#e9f5ef;border:1px solid #c7ddd3;padding:12px 16px;border-radius:12px;margin-bottom:12px}.monthly-intro button{margin-left:auto}#promotionPanel .promo-context,#promotionPanel .promo-eligibility,#promotionPanel .promo-stack-expand,#promoCombos,#promoImportant,#clearPromoCustomer,#promoOtherWrap{display:none!important}';
    doc.head.append(style);
    return true;
  }

  window.cayaMonthlyWorkspace = async function(html, bundle, release) {
    const {priceEdition, ...archive} = bundle;
    const doc = new DOMParser().parseFromString(html,'text/html');
    const seedNode = doc.getElementById('seed'), seed = JSON.parse(seedNode.textContent);
    const matched = priceEdition && priceEdition.appliesTo === release.sha256;
    if (matched) {
      const bytes = Uint8Array.from(atob(priceEdition.base64), c=>c.charCodeAt(0));
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!==priceEdition.sha256)throw Error('本期 Excel 核對未通過，請重新載入。');
      Object.assign(seed,{name:priceEdition.name,version:priceEdition.date,base64:priceEdition.base64});
      seedNode.textContent=serialize(seed);
    }
    const date=seed.version || '', period=date.slice(0,7);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || period<=archive.month) {
      return {html:window.cayaApplyNovember(html,archive),label:release.version+' · 促案 '+archive.month};
    }
    const awaiting = priceOnlyView(doc,date,archive);
    if(matched){
      addOverview(doc,priceEdition,date);
      const init=element(doc,'script',"document.querySelector('[data-monthly-changes]').addEventListener('click',()=>window.activate('changes'));");
      doc.body.append(init);
    }
    return {html:'<!doctype html>\n'+doc.documentElement.outerHTML,label:date+' 價格表 · '+(awaiting?'當期促案待公告':'當期促案')};
  };
})();
