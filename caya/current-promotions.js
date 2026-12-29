'use strict';
/* Renderer only. All prices, promotion rules and source extracts arrive after authentication. */
(() => {
  const serial = value => JSON.stringify(value).replace(/</g, '\\u003c');
  function runtime(payload) {
    const db = payload.currentPromotions;
    const channels = payload.channelData || {};
    const designated = payload.designatedDiscounts || null;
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

    const sourceById=new Map(rows.map(r=>[r.id,r]));
    const groupMeta=payload.stackGuide?.period===period ? payload.stackGuide.groups : [];
    const guidePack=JSON.parse(el('promotionData')?.textContent||'{}');
    const rules=guidePack.rules||[];
    const names={trade_in:'舊換新',loyalty:'老客戶',homecoming:'回娘家',new_friend:'新朋友',upgrade_or_4g5g:'升轉或4升5',base:'5G 購機',upgrade:'升轉'};
    function calc(g,rate,months){
      const promos=g.ids.map(id=>sourceById.get(id));
      const parts=[],base=g.base.map(id=>designated?.rows.find(d=>d.id===id));
      if(promos.some(p=>!p)||base.some(p=>!p))return;
      if(base.length){
        const vs=base.flatMap(b=>matchingDiscountVariants(b,{rate,months}));
        if(!vs.length || new Set(vs.map(v=>v.amount)).size!==1)return;
        parts.push(['base',vs[0].amount]);
      }
      for(const p of promos){
        if(months&&list(p.term_months).length&&!list(p.term_months).includes(months))return;
        const ts=list(p.monthly_fee_tiers).filter(t=>!rate||((t.min_monthly_fee==null||t.min_monthly_fee<=rate)&&(t.max_monthly_fee==null||t.max_monthly_fee>=rate)));
        const amount=p.monthly_fee_tiers?.length?Math.max(...ts.map(t=>t.amount)):p.amount;
        if(!Number.isFinite(amount))return;
        parts.push([p.category,amount]);
      }
      const sum=parts.reduce((a,b)=>a+b[1],0);
      if(sum>g.ceiling||(!rate&&sum!==g.ceiling))return;
      const has=k=>parts.some(([key])=>key===k);
      const subtotal=has('trade_in')&&has('loyalty')?parts.filter(([k])=>k==='trade_in'||k==='loyalty').reduce((s,p)=>s+p[1],0):null;
      const limits=[has('loyalty')||has('homecoming')||has('new_friend')?'5G CBG 續約':'5G 指定專案',base.length?'999H（含）以上':'',g.flavor?(rate?rate+' 資費':'1399 以上'):'',has('trade_in')?'完成舊換新':'',has('loyalty')?'特維且租期滿 5 年':'',promos[0].channels.filter(c=>promos.every(p=>p.channels.includes(c))).join('／')].filter(Boolean).join(' · ');
      return {...g,parts,sum,limits,subtotal};
    }
    function findStack(id,rate,months){
      const v=groupMeta.filter(g=>g.ids.includes(id)||g.base.includes(id)).map(g=>calc(g,rate,months)).filter(Boolean);
      if(new Set(v.map(x=>x.model)).size>1)return null;
      return v.sort((a,b)=>b.sum-a.sum)[0];
    }
    function stackHTML(s,withName=false){
      if(!s)return '';
      const pieces=s.parts.map(([k,v])=>'<span class="sq-'+esc(k)+'"><small>'+esc(names[k])+'</small><b>'+money(v)+'</b></span>').join('<i>＋</i>');
      return '<section class="sq-total">'+(withName?'<h3>'+esc(s.model)+'</h3>':'')+'<div class="sq-sum"><b>最高疊加試算</b><strong>'+money(s.sum)+'</strong></div><div class="sq-parts">'+pieces+'</div><p>'+esc(s.limits)+'</p><p class="sq-codes">屬性 '+esc(s.code)+(s.subtotal?'　舊換新＋老客戶小計 '+money(s.subtotal)+' 已計入':'')+'</p>'+(s.extra?'<p>'+esc(s.extra)+'</p>':'')+'<p class="sq-check">請先核對 FE 資格'+(s.base.length?'、併用及購機價是否已含折價':'及併用條件')+'，勿重複扣價。</p></section>';
    }
    const readNum=id=>Number(el(id)?.value)||null;
    function pairLine(p){
      const s=findStack(p.id,null,null);
      if(s?.subtotal && s.base.length){
        const active=findStack(p.id,readNum('cpRate'),readNum('cpMonths'));
        return ['舊換新＋老客戶小計 '+money(s.subtotal)+'（'+s.code+'）',active?'含指定購機折價，最高疊加試算 '+money(active.sum):'所選條件未列指定購機折價，不列三項合計。'];
      }
      return p.stacking;
    }
    function searchable(value){return norm(value).replace(/(\d+)gb?(?=\/|\)|$|電信)/g,'$1').replace(/[()／/]/g,'');}
    function matchAll(hay,q){const str=searchable(hay);return String(q||'').normalize('NFKC').trim().split(/\s+/).every(v=>str.includes(searchable(v)));}
    function beginQuick(){
      const pane=el('pane-quick');
      const labelMap=guidePack.models||{}, aliases=guidePack.modelAliases||{};
      const sd=payload.sdGuide?.period===period?payload.sdGuide:null;
      const tiers=['high','mid','other'];
      const tierLabels={high:'高 SD',mid:'中 SD',other:'其他機款'};
      const tierOf=k=>sd?.high.includes(k)?'high':sd?.mid.includes(k)?'mid':'other';
      const byKey=new Map();
      function ensure(key,label){
        if(!byKey.has(key))byKey.set(key,{key,label,items:[],rules:[],search:[label,...(aliases[key]||[])]});
        return byKey.get(key);
      }
      for(const r of rules){
        const item=ensure(r.model,labelMap[r.model]||r.modelLabel);
        item.rules.push(r);item.search.push(r.categoryLabel,r.rawLabel,...r.codes,...r.stackCodes);
      }
      const pack=window.promoDesk,products=window.colorView.getGroups();
      for(const group of products){
        const p=group.products[0];if(!p)continue;
        const m=pack.engine.classify(p.name,p.sku);
        const label=p.name.split('_')[0];
        let key=m.key||'sku-'+norm(label);
        const spec=sd?.spec?.[key];
        if((spec&&(m.ram!==spec[0]||m.storage!==spec[1]))||(!m.key&&m.blocked&&tierOf(key)!=='other'))key='variant-'+norm(p.name);
        const item=ensure(key,labelMap[key]||label);
        item.items.push(group);item.search.push(p.brand,p.name,...group.products.map(x=>x.sku));
      }
      const quickModel=id=>rules.find(r=>r.originId===id)?.model;
      for (const g of groupMeta){const key=quickModel(g.ids[0]);if(byKey.has(key))byKey.get(key).search.push(g.model,g.code);}
      const options=(xs,suffix)=>xs.map(n=>'<option value="'+n+'">'+n+suffix+'</option>').join('');
      const shortcuts=groupMeta.filter(g=>g.base.length).sort((a,b)=>b.ceiling-a.ceiling);
      const headline=shortcuts[0];
      pane.innerHTML='<div class="sq-intro"><h2>快速找優惠</h2><span>'+esc(channels.periodCode)+'　'+dateLabel(firstDay)+' 生效</span></div><div class="sq-controls"><label class="sq-query">機款、料號或屬性碼<input type="search" id="sqQ" autocomplete="off" placeholder="搜尋品牌、機款、容量或屬性碼"></label><label>月租<select id="sqFee"><option value="">全部資費</option>'+options(rates,' 元')+'</select></label><label>約期<select id="sqTerm"><option value="">全部約期</option>'+options(terms,' 月')+'</select></label><button id="sqReset" type="button">清除</button></div><div id="sqFast">'+[999,1399,1599].filter(n=>rates.includes(n)).map(n=>'<button type="button" data-sq-fee="'+n+'">'+n+'</button>').join('')+'<button type="button" id="sqOnly" aria-pressed="false">只看疊加試算</button></div><div class="sq-jumps"><button data-cp-tab="designated-discounts">5G 購機折價</button><button data-cp-tab="current-promos">當月促案</button><button data-cp-tab="current-guide">OP／SMG／CBG</button><button data-cp-tab="matrix">橫向比價</button></div><div id="sqCount" aria-live="polite"></div><div id="sqCards"></div><button type="button" id="sqMore">顯示更多</button>';
      if(headline){
        const lead=calc(headline,null,null);
        if(lead)el('pane-current-guide').querySelector('.cp-notice').insertAdjacentHTML('afterend',stackHTML(lead,true));
      }
      // Keep the existing assistant button reachable without covering the ranked cards.
      const launch=el('cayaLaunch'),intro=pane.querySelector('.sq-intro');
      if(launch&&intro){
        const home=document.createComment('assistant position');
        launch.before(home);
        const syncLauncher=()=>{
          if(pane.classList.contains('active'))intro.append(launch);
          else if(launch.parentNode===intro)home.after(launch);
        };
        new MutationObserver(syncLauncher).observe(pane,{attributes:true,attributeFilter:['class']});
        syncLauncher();
      }
      let limit=10,only=false,selectedTier='';
      const sdPanel=document.createElement('div');sdPanel.id='sdPanel';
      el('sqFast').after(sdPanel);
      const sdFilters=document.createElement('div');sdFilters.id='sdFilters';
      sdFilters.setAttribute('role','group');sdFilters.setAttribute('aria-label','機款分類');
      sdFilters.hidden=!sd;
      if(sd)sdFilters.innerHTML=['',...tiers].map(t=>'<button type="button" data-tier="'+t+'" aria-pressed="'+(!t)+'">'+(tierLabels[t]||'全部')+'</button>').join('');
      el('sqCount').before(sdFilters);
      function amounts(id,rate,months){
        const d=discountRows.find(r=>r.id===id),p=sourceById.get(id);
        const vals=d?matchingDiscountVariants(d,{rate,months}).map(v=>v.amount):p?.monthly_fee_tiers?.length?p.monthly_fee_tiers.filter(t=>!rate||((t.min_monthly_fee==null||rate>=t.min_monthly_fee)&&(t.max_monthly_fee==null||rate<=t.max_monthly_fee))).map(t=>t.amount):[p?.amount];
        return [...new Set(vals.filter(Number.isFinite))].sort((a,b)=>a-b);
      }
      const groupList=Array.from(byKey.values());
      for(const i of groupList){
        i.tier=tierOf(i.key);
        if(i.tier!=='other')i.search.push(tierLabels[i.tier]);
        i.lookup=i.search.join(' ');
      }
      const condition=(i,rate,months)=>i.rules.filter(r=>pack.engine.resolveAmount(r,{rate,months}).state!=='no');
      function renderQuick(reset=true){
        if(reset)limit=10;
        const q=el('sqQ').value.trim(),rate=readNum('sqFee'),months=readNum('sqTerm');
        pane.querySelectorAll('[data-sq-fee]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.sqFee===rate)));
        const hits=[];
        for(const i of groupList){
          if(!q&&i.tier==='other'&&!i.rules.length)continue;
          if(q&&!matchAll(i.lookup,q))continue;
          const cap=q.normalize('NFKC').match(/(?:^|[^0-9])(?:(\d{1,2})\s*(?:gb?)?\s*\/\s*)?(64|128|256|512|1024)(?:gb?)?(?!\d)/i);
          const fits=v=>{
            if(!cap)return true;
            const specs=Array.from(String(v).matchAll(/(?:(\d{1,2})G?B?\s*\/\s*)?(64|128|256|512|1024)G\b/ig));
            return !specs.length||specs.some(x=>x[2]===cap[2]&&(!cap[1]||!x[1]||cap[1]===x[1]));
          };
          const relevant=condition(i,rate,months).filter(r=>fits((sourceById.get(r.originId)||discountRows.find(d=>d.id===r.originId))?.model));
          const sets=groupMeta.filter(g=>quickModel(g.ids[0])===i.key&&(!cap||g.ids.every(id=>fits(sourceById.get(id)?.model))&&(!g.base.length||g.base.some(id=>fits(discountRows.find(d=>d.id===id)?.model))))).map(g=>calc(g,rate,months)).filter(Boolean).sort((a,b)=>b.sum-a.sum);
          const best=sets[0];
          if(only&&!best)continue;
          const inStock=i.items.filter(g=>!q||matchAll([i.label,g.products[0].name,...g.products.map(x=>x.sku),g.products[0].brand].join(' '),q));
          const matches=(inStock.length?inStock:i.items).filter(g=>fits(g.products[0].name));
          const products=matches.filter(g=>!rate&&!months||window.priceDesk.getData().quoteBySKU.get(g.products[0].sku)?.some(x=>(!rate||rate===x.plan.rate)&&(!months||months===x.plan.months)&&Number.isFinite(x.price)));
          if((!q&&!relevant.length&&i.tier==='other')||(!relevant.length&&!products.length))continue;
          const single=relevant.flatMap(r=>amounts(r.originId,rate,months));
          const value=best?.sum??(single.length?Math.max(...single):null);
          hits.push({i,best,sets,relevant,products,value,tier:i.tier});
        }
        hits.sort((a,b)=>tiers.indexOf(a.tier)-tiers.indexOf(b.tier)||
          (b.value??-1)-(a.value??-1)||
          (sd?.[a.tier]?.indexOf(a.i.key)??0)-(sd?.[b.tier]?.indexOf(b.i.key)??0)||
          Number(searchable(b.i.label)===searchable(q))-Number(searchable(a.i.label)===searchable(q))||
          b.relevant.length-a.relevant.length);
        const counts={high:0,mid:0,other:0};
        hits.forEach(h=>{h.rank=++counts[h.tier];});
        const filtered=selectedTier?hits.filter(h=>h.tier===selectedTier):hits;
        const summary=sd&&!q&&!selectedTier?['high','mid'].map(t=>{
          const top=hits.filter(h=>h.tier===t&&h.value!=null).slice(0,2);
          if(!top.length)return '';
          return '<section class="sd-peek sd-'+t+'"><div class="sd-head"><strong>'+tierLabels[t]+' 優先推薦</strong><span>最高試算</span></div>'+top.map(h=>'<button type="button" data-sd-go="'+h.tier+'-'+h.rank+'"><span>'+esc(h.i.label)+'</span><b>'+money(h.value)+' ›</b></button>').join('')+'</section>';
        }).join(''):'';
        sdPanel.hidden=!summary;sdPanel.innerHTML=summary;
        sdFilters.querySelectorAll('button').forEach(b=>{
          const t=b.dataset.tier;
          b.setAttribute('aria-pressed',String(selectedTier===t));
          b.textContent=(tierLabels[t]||'全部')+' '+(t?counts[t]:hits.length);
        });
        el('sqCount').textContent=filtered.length?(q?'搜尋結果':'本月優惠')+' '+filtered.length+' 款 · 各組依最高試算由高到低':'未找到機款，請改選分類或清除篩選';
        const shown=Math.max(limit,filtered.filter(h=>h.tier!=='other').length+(selectedTier?0:4));
        el('sqCards').innerHTML=filtered.slice(0,shown).map(({i,best,sets,relevant,products,tier,rank,value})=>{
          const heading=sd&&rank===1?'<div class="sd-section sd-'+tier+'"><strong>'+tierLabels[tier]+'</strong><span>'+counts[tier]+' 款</span></div>':'';
          const badge=tier==='other'?'':'<span class="sd-badge">'+tierLabels[tier]+' · '+rank+'</span>';
          const singleLine=best?'':value!=null?'<div class="sd-single">單項最高折價 <strong>'+money(value)+'</strong></div>':relevant.length?'<p>折價請核對專案條件</p>':'<p>僅查購機價　目前條件未列折價</p>';
          const ids=[...new Set(relevant.map(r=>r.originId))];
          const tags=ids.map(id=>{const r=relevant.find(r=>r.originId===id),p=sourceById.get(id),d=discountRows.find(d=>d.id===id);if(!p&&!d)return '';
            const nums=amounts(id,rate,months);
            return '<button type="button" class="sq-link sq-'+esc(p?.category||'base')+'" data-sq-src="'+esc(id)+'">'+esc(d?d.model:p.category_label+(p.stacking?.some(x=>x.includes('不與其他優惠併用'))?'（限 '+p.model+'・不可併用）':''))+' '+(nums.length?(nums.length>1?'最高 ':'')+money(nums.at(-1)):esc(r.amountLabel))+' ↗</button>';}).join('');
          return heading+'<article id="sd-'+tier+'-'+rank+'" tabindex="-1" class="sq-result sd-'+tier+'" data-value="'+(value??'')+'">'+badge+'<h3>'+esc(i.label)+'</h3>'+singleLine+stackHTML(best)+(sets.length>1?'<details><summary>另一種組合 · '+money(sets[1].sum)+'</summary>'+stackHTML(sets[1])+'</details>':'')+(tags?'<details '+(best?'':'open')+'><summary>各項折價與條件</summary><div class="sq-tags">'+tags+'</div></details>':'')+(products.length?'<details><summary>查購機價 · '+products.length+' 組規格與顏色</summary><div class="sq-price">'+products.map(g=>'<button type="button" data-sq-sku="'+esc(g.products[0].sku)+'">'+esc(g.name||g.products[0].name)+' '+esc([...new Set(g.products.map(p=>p.color).filter(Boolean))].join('／'))+' ↗</button>').join('')+'</div></details>':'<small>目前條件未找到對應購機價</small>')+'</article>';
        }).join('');
        limit=shown;el('sqMore').hidden=filtered.length<=shown;
      }
      el('sqQ').oninput=()=>renderQuick();el('sqFee').onchange=el('sqTerm').onchange=()=>renderQuick();
      el('sqReset').onclick=()=>{['sqQ','sqFee','sqTerm'].forEach(id=>el(id).value='');only=false;selectedTier='';el('sqOnly').setAttribute('aria-pressed','false');renderQuick();};
      el('sqOnly').onclick=()=>{only=!only;el('sqOnly').setAttribute('aria-pressed',String(only));renderQuick();};
      el('sqMore').onclick=()=>{limit+=10;renderQuick(false);};
      pane.addEventListener('click',e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.tier!=null){
          selectedTier=b.dataset.tier;renderQuick();
          sdFilters.scrollIntoView({block:'start'});return;
        }
        if(b.dataset.sdGo){
          const result=el('sd-'+b.dataset.sdGo);
          if(result){result.focus({preventScroll:true});result.scrollIntoView({block:'start'});}
          return;
        }
        if(b.dataset.sqFee){el('sqFee').value=el('sqFee').value===b.dataset.sqFee?'':b.dataset.sqFee;renderQuick();}
        if(b.dataset.sqSrc){
          const id=b.dataset.sqSrc;
          if(sourceById.has(id))openSource(id);
          else{const item=discountRows.find(r=>r.id===id);window.cayaCurrentPromotions.openDiscounts(item.model,el('sqFee').value,el('sqTerm').value);el('cpDiscountResults').scrollIntoView({block:'start'});}
        }
        if(b.dataset.sqSku){
          const rate=el('sqFee').value,term=el('sqTerm').value;
          window.setRates(rate?[rate]:[]);
          const btn=document.createElement('button');btn.dataset.product=b.dataset.sqSku;btn.hidden=true;document.body.append(btn);btn.click();btn.remove();
          el('showBlanks').checked=false;el('quoteMonths').value=term;el('quoteMonths').dispatchEvent(new Event('change',{bubbles:true}));window.renderQuotes();el('pane-compare').scrollIntoView({block:'start'});
        }
      });
      renderQuick();
      const host=el('promoQuoteSummary');
      if(host){const out=document.createElement('div');host.after(out);
        new MutationObserver(()=>{
          out.replaceChildren();const ck=pack.getCheck(),c=ck?.context;
          if(!c||c.pricePeriod!==period||c.date?.slice(0,7)!==period||c.is4G||c.enterprise||c.selectT||c.cbg==='no'||c.model?.special||(c.quoteSelected&&!c.quoteNumeric))return;
          const valid=new Set(ck.evals.filter(e=>e.variant==='match'&&e.state!=='blocked').map(e=>e.rule.originId));
          const best=groupMeta.filter(g=>g.ids.every(id=>valid.has(id))&&(!g.base.length||g.base.some(id=>valid.has(id)))).map(g=>calc(g,c.rate,c.months)).filter(Boolean).sort((a,b)=>b.sum-a.sum)[0];
          if(best)out.innerHTML=stackHTML(best,true);
        }).observe(host,{childList:true});
      }
    }

    const promoCard = p => {
      const status = p.start && today < p.start ? dateLabel(p.start) + ' 生效' : p.end && today > p.end ? '已超過活動期間' : '依資格受理';
      const issue = list(p.source_issue);
      const cells = (title, values, fallback) => '<div class="cp-field"><dt>' + esc(title) + '</dt><dd>' + (list(values).length ? list(values).map(esc).join('<br>') : esc(fallback || '原稿未列')) + '</dd></div>';
      const tiers = list(p.monthly_fee_tiers).map(t => {
        const label = t.min_monthly_fee != null && t.max_monthly_fee != null && t.min_monthly_fee === t.max_monthly_fee ? t.min_monthly_fee + ' 資費' : t.min_monthly_fee != null && t.max_monthly_fee == null ? t.min_monthly_fee + ' 以上' : t.min_monthly_fee == null && t.max_monthly_fee != null ? t.max_monthly_fee + ' 以下' : [t.min_monthly_fee,t.max_monthly_fee].join('–') + ' 資費';
        return label + '：' + money(t.amount);
      });
      return '<article class="cp-offer" data-cp-id="' + esc(p.id) + '"><header><span class="cp-tag">' + esc(p.category_label) + '</span><span class="cp-status">' + esc(status) + '</span></header><h3>' + esc(p.model) + '</h3><p class="cp-benefit">' + esc(p.category_label)+'單項 · '+esc(p.benefit) + '</p>'+stackHTML(findStack(p.id,readNum('cpRate'),readNum('cpMonths')))+'<p class="cp-dates">' + dateLabel(p.start) + ' — ' + dateLabel(p.end) + '｜' + esc(p.source_status) + '</p>' + (issue.length ? '<div class="cp-warning"><b>受理前需確認</b><p>' + issue.map(esc).join('<br>') + '</p></div>' : '') + '<dl class="cp-facts">' + cells('適用對象', p.audience) + cells('專案／資費', [p.plan,...tiers].filter(Boolean), '依原專案資格核對') + cells('約期', list(p.term_months).map(n=>n+' 個月'), '原稿未列限定約期；仍須核對專案') + cells('必要條件', p.conditions, '依原專案資格與 FE 核對') + cells('併用／互斥', pairLine(p), '未明列可併用，不自行相加') + (list(p.exclusions).length ? cells('排除',p.exclusions) : '') + '</dl><details class="cp-more"><summary>屬性代碼、通路與來源</summary><p><b>通路：</b>' + esc(list(p.channels).join('／') || '原稿未列') + '</p><p><b>屬性：</b><br>' + (list(p.codes).map(esc).join('<br>') || '原稿未列') + '</p>' + (list(p.stacking_codes).length ? '<p><b>組合屬性：</b><br>' + list(p.stacking_codes).map(esc).join('<br>') + '</p>' : '') + (list(p.notes).length ? '<p>' + list(p.notes).map(esc).join('<br>') + '</p>' : '') + '<p class="cp-source">' + esc(sourceLabel(p)) + '</p><button type="button" data-cp-source="' + esc(p.id) + '">對照來源文字</button></details></article>';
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
    const discountRows = designated && Array.isArray(designated.rows) ? designated.rows : [];
    const discountColumns = designated?.columns?.length ? designated.columns : [{key:'lowText',label:'資費區間一折價'},{key:'highText',label:'資費區間二折價'}];
    const imageData = designated?.source?.dataUrl;
    const validImageData = typeof imageData === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(imageData);
    function discountSelection() {
      return {query:norm(el('cpDiscountQuery').value),brand:el('cpDiscountBrand').value,rate:el('cpDiscountRate').value===''?null:Number(el('cpDiscountRate').value),months:el('cpDiscountMonths').value===''?null:Number(el('cpDiscountMonths').value)};
    }
    function matchingDiscountVariants(row, selection) {
      return list(row.variants).filter(v => Number.isFinite(v.amount) && (selection.rate == null || (list(v.tariffs).length ? list(v.tariffs).map(Number).includes(selection.rate) : (v.tariffMin==null||selection.rate>=v.tariffMin)&&(v.tariffMax==null||selection.rate<=v.tariffMax))) && (selection.months==null || !list(v.terms).length || list(v.terms).map(Number).includes(selection.months)) && !list(v.exclude).some(x => selection.rate!=null && selection.months!=null && Number(x.tariff)===selection.rate && Number(x.term)===selection.months));
    }
    function filteredDiscounts() {
      const selected=discountSelection();
      return discountRows.filter(r => (!selected.brand || r.brand===selected.brand) && (!selected.query || norm([r.brand,r.model,r.lookupName,...list(r.notes)].join(' ')).includes(selected.query)) && (selected.rate==null&&selected.months==null || matchingDiscountVariants(r,selected).length));
    }
    function discountVariantText(v, selected) {
      const tariffs=selected.rate!=null ? selected.rate+' 資費' : list(v.tariffs).length ? list(v.tariffs).join('／')+' 資費' : v.tariffMin!=null&&v.tariffMax!=null ? v.tariffMin+'–'+v.tariffMax+' 資費' : v.tariffMin!=null ? v.tariffMin+' 以上資費' : v.tariffMax!=null ? v.tariffMax+' 以下資費' : '依指定資費';
      const terms=selected.months!=null ? selected.months+' 個月' : list(v.terms).length ? list(v.terms).join('／')+' 個月' : '原圖未列約期限制';
      const excluded=list(v.exclude).map(x=>x.tariff+' 資費／'+x.term+' 個月除外').join('；');
      return tariffs+'｜'+terms+'：'+money(v.amount)+(excluded?'（'+excluded+'）':'');
    }
    function discountCard(row, selected) {
      const matched=matchingDiscountVariants(row,selected);
      const selection=(selected.rate!=null||selected.months!=null) ? '<div class="cp-discount-selected"><b>符合所選條件的折價</b>'+[...new Set(matched.map(v=>discountVariantText(v,selected)))].map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>' : '';
      return '<article class="cp-offer cp-discount-card" data-cp-discount-id="'+esc(row.id)+'"><header><span class="cp-tag">'+esc(row.brand)+'</span>'+(row.badge?'<span class="cp-status">'+esc(row.badge)+'</span>':'')+'</header><h3>'+esc(row.model)+'</h3>'+stackHTML(findStack(row.id,selected.rate,selected.months))+'<dl class="cp-discount-amounts">'+discountColumns.map(c=>'<div><dt>'+esc(c.label)+'</dt><dd>'+esc(row[c.key]||'原圖未列')+'</dd></div>').join('')+'</dl>'+selection+(list(row.notes).length?'<div class="cp-warning">'+list(row.notes).map(esc).join('<br>')+'</div>':'')+'<div class="cp-actions"><button type="button" data-cp-discount-lookup="'+esc(row.id)+'">查此機款購機價</button><button type="button" data-cp-discount-source>對照原始附圖</button></div></article>';
    }
    function renderDiscounts() {
      if(!designated)return;
      const selected=discountSelection(), found=filteredDiscounts();
      el('cpDiscountCount').textContent=found.length+' 筆符合條件／共 '+discountRows.length+' 筆原圖機型規格';
      el('cpDiscountResults').innerHTML=found.length?found.map(r=>discountCard(r,selected)).join(''):'<div class="cp-empty">原圖沒有符合所選條件的折價資料。請清除條件或對照原始附圖；未列不代表 0 元折價。</div>';
      el('cpDiscountSelectionNote').hidden=selected.rate==null&&selected.months==null;
    }
    function openDiscountImage() {
      if(!designated)return;
      el('cpDiscountSourceTitle').textContent=designated.source?.name||designated.title||'購機折價原始附圖';
      el('cpDiscountSourceImage').hidden=!validImageData;
      el('cpDiscountSourceMissing').hidden=validImageData;
      if(validImageData)el('cpDiscountSourceImage').src=imageData;
      el('cpDiscountSourceNotes').textContent=list(designated.notes).join('\n');
      el('cpDiscountSourceDialog').showModal();
    }
    function mountDiscounts(rates, terms) {
      if(!designated)return;
      const brands=[...new Set(discountRows.map(r=>r.brand))];
      const availableRates=[...new Set([...rates,...discountRows.flatMap(r=>list(r.variants).flatMap(v=>[...list(v.tariffs),v.tariffMin,v.tariffMax]))].filter(x=>x!=null&&Number.isFinite(Number(x))).map(Number))].sort((a,b)=>a-b);
      const availableTerms=[...new Set([...terms,...discountRows.flatMap(r=>list(r.variants).flatMap(v=>list(v.terms)))].filter(x=>x!=null&&Number.isFinite(Number(x))).map(Number))].sort((a,b)=>a-b);
      const status=designated.start&&today<designated.start?dateLabel(designated.start)+' 生效':designated.end&&today>designated.end?'已超過活動期間':'活動期間內依資格受理';
      el('pane-designated-discounts').innerHTML='<header class="cp-hero cp-discount-hero"><div><p class="cp-eyebrow">'+esc(designated.periodCode||channels.periodCode||period)+' · '+esc(status)+'</p><h2>'+esc(designated.title||'5G 指定專案購機折價')+'</h2><p>'+dateLabel(designated.start)+' — '+dateLabel(designated.end)+'</p></div><button type="button" data-cp-discount-source>對照原始附圖</button></header><div class="cp-discount-summary"><p><b>適用對象</b>'+esc(list(designated.applications).join('／')||'依原圖')+'</p><p><b>適用通路</b>'+esc(designated.channels||'依原圖')+'</p><p><b>適用專案</b>'+esc(designated.plan||'依原圖')+'</p></div><div class="cp-notice">此頁呈現原圖折價金額，購機售價請另查本期價格表；受理前核對是否已含折價、指定專案資格及其他優惠併用條件。</div><div class="cp-filters cp-rule-filters"><label>機款／規格／關鍵字<input type="search" id="cpDiscountQuery" placeholder="輸入機款或記憶體規格"></label><label>品牌<select id="cpDiscountBrand"><option value="">全部品牌</option>'+brands.map(b=>'<option>'+esc(b)+'</option>').join('')+'</select></label><label>資費<select id="cpDiscountRate"><option value="">全部資費</option>'+availableRates.map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label><label>約期<select id="cpDiscountMonths"><option value="">全部約期</option>'+availableTerms.map(n=>'<option value="'+n+'">'+n+' 個月</option>').join('')+'</select></label><button type="button" id="cpDiscountReset">清除條件</button></div><p class="cp-small" id="cpDiscountSelectionNote" hidden>篩選依原圖明列條件，並保留兩欄原文供核對。未列約期限制的機款仍會顯示，請再確認實際專案；「全通路」不代表所有專案均適用。</p><p class="cp-small" id="cpDiscountCount" role="status" aria-live="polite"></p><div class="cp-offers" id="cpDiscountResults"></div>'+(list(designated.notes).length?'<section class="cp-priority"><h3>原圖與受理提醒</h3>'+list(designated.notes).map(n=>'<p>'+esc(n)+'</p>').join('')+'</section>':'')+'<footer class="cp-footer">機密・限門市內部使用｜來源：'+esc(designated.source?.name||'使用者補充附圖')+'｜本頁折價與其他促案分開核對。</footer>';
      const imageDialog=document.createElement('dialog');imageDialog.id='cpDiscountSourceDialog';imageDialog.className='cp-dialog cp-image-dialog';imageDialog.innerHTML='<div class="cp-section-head"><h2 id="cpDiscountSourceTitle"></h2><button type="button" id="cpDiscountSourceClose">關閉</button></div><div class="cp-image-actions"><button type="button" id="cpDiscountSourceZoom">放大附圖</button><p>放大後可左右滑動，逐列核對。</p></div><div class="cp-source-image-wrap" id="cpDiscountSourceImageWrap"><img id="cpDiscountSourceImage" alt="使用者提供的購機折價促案原始附圖"><p id="cpDiscountSourceMissing" class="cp-warning" hidden>本次資料包沒有可顯示的原始附圖，請向管理員確認。</p></div><p id="cpDiscountSourceNotes" class="cp-small"></p>';document.body.append(imageDialog);
      el('cpDiscountSourceClose').onclick=()=>imageDialog.close();
      el('cpDiscountSourceZoom').onclick=()=>{const zoomed=el('cpDiscountSourceImageWrap').classList.toggle('cp-image-zoom');el('cpDiscountSourceZoom').textContent=zoomed?'縮小附圖':'放大附圖';};
      el('cpDiscountQuery').oninput=renderDiscounts;
      ['cpDiscountBrand','cpDiscountRate','cpDiscountMonths'].forEach(id=>el(id).onchange=renderDiscounts);
      el('cpDiscountReset').onclick=()=>{['cpDiscountQuery','cpDiscountBrand','cpDiscountRate','cpDiscountMonths'].forEach(id=>el(id).value='');renderDiscounts();};
      renderDiscounts();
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
    guide.innerHTML='<header class="cp-hero"><div><p class="cp-eyebrow">'+esc(channels.periodCode||period)+' · 北一二C</p><h2>OP／SMG／CBG 一頁速讀</h2><p>'+esc(periodLabel)+'｜'+dateLabel(firstDay)+' 生效</p></div><button type="button" id="cpCopyGuide">複製群組速讀</button></header><div class="cp-notice">只使用本期價格與促案。價格表金額保留原值，優惠不自動再次扣除。</div><div id="cpNotice" role="status" aria-live="polite"></div><div class="cp-channel-grid"><section class="cp-channel"><span class="cp-channel-label">OP</span><h3>'+esc(q.op?.heading||'OP 商品')+'</h3><p>'+esc(q.op?.body||'依本期 OP 料號清單查詢。')+'</p><div class="cp-metrics"><b>'+activeCount+'</b>有效料號 · <b>'+bundleCount+'</b>可搭專案</div><p class="cp-small">另 '+(activeCount-bundleCount)+' 筆原表註記不搭專案；上架狀態依 '+dateLabel(firstDay)+' 核對。</p><button type="button" data-cp-open-op>查看 OP 分類清單</button><small>'+esc(pageLabel(q.op?.source_pages))+'</small></section><section class="cp-channel"><span class="cp-channel-label">SMG</span><h3>企客員工眷案</h3><p>先確認員眷申辦資格，再依本期專案原欄名選擇資費、約期及方案版本。</p><p class="cp-small">'+esc(designated?'屬性簡報未列 SMG 專屬加碼；另有全通路指定 5G 購機折價，仍須確認所選專案資格。':'屬性簡報未列 SMG 專屬加碼；其他活動仍須核對所選專案資格。')+'</p>'+list(channels.smgSheets).map(s=>'<button type="button" data-cp-sheet="'+esc(s)+'">開啟 SMG 價格原表</button><small>'+esc(s)+'</small>').join('')+'</section><section class="cp-channel"><span class="cp-channel-label">CBG</span><h3>一般專案與適用優惠</h3><p>先查本期購機價，再核對老客戶、舊換新、回娘家／新朋友、升轉／4升5等資格。</p><p class="cp-small">不同規格、專案、申辦類型及互斥優惠分開核對。</p><div class="cp-actions"><button type="button" data-cp-tab="search">快速查價</button><button type="button" data-cp-tab="current-promos">查當月促案</button></div></section></div><section class="cp-highlight"><div class="cp-section-head"><h2>本期門市重點</h2><span>讀重點，再查資格</span></div><div class="cp-note-grid">'+(q.cbg||[]).map((item,i)=>'<article><span class="cp-order">'+String(i+1).padStart(2,'0')+'</span><div><h3>'+esc(item.title)+'</h3><p>'+esc(item.body)+'</p><small>'+esc(pageLabel(item.source_pages))+'</small></div></article>').join('')+'</div></section><details class="cp-priority"><summary>本期重點 Device</summary><ul>'+(db.priority_devices||[]).map(item=>'<li><b>'+esc(item.category)+'</b> '+esc(item.text.replace(/^\d+\.\s*/,''))+'</li>').join('')+'</ul><small>'+esc(pageLabel([11]))+'</small></details><section id="cpOpSection" class="cp-op-section" hidden><div class="cp-section-head"><h2>OP 有效料號</h2><span>依原表上下架日</span></div><div class="cp-filters"><label>品名／料號<input type="search" id="cpOpQuery" placeholder="例如：Mac、PS5、料號"></label><label>OP 系列<select id="cpOpCategory"><option value="">全部系列</option>'+[...new Set(opItems.map(p=>p.category))].map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label>搭專案<select id="cpOpBundle"><option value="">全部</option><option value="yes">可搭專案</option><option value="no">不搭專案</option></select></label></div><p id="cpOpCount" class="cp-small" role="status"></p><div class="cp-op-grid" id="cpOpResults"></div><div class="cp-pager"><button type="button" id="cpOpPrev">上一頁</button><button type="button" id="cpOpNext">下一頁</button></div></section><footer class="cp-footer">機密・限門市內部使用｜價格來源：'+esc(channels.priceSource||'本期價格表')+'｜促案來源：'+esc(db.source?.filename||'本期簡報')+'</footer>';
    const cats=[...new Map(rows.map(p=>[p.category,p.category_label]))];
    const rates=channels.rates||[199,398,399,499,599,699,799,999,1199,1399,1599,1899,2699];
    const terms=channels.terms||[24,30,36,48];
    el('pane-current-promos').innerHTML='<header class="cp-hero"><div><p class="cp-eyebrow">'+esc(channels.periodCode||period)+' · 促案查詢</p><h2>'+month+' 月促案與屬性</h2><p>'+esc(q.validity||periodLabel)+'</p></div><button type="button" data-cp-tab="current-guide">回到一頁速讀</button></header><div class="cp-notice">各項金額保留原稿條件；「最高」與組合總額不是額外折扣。未明列的疊加不自行相加。</div><div class="cp-filters cp-rule-filters"><label>機款／屬性代碼／關鍵字<input type="search" id="cpQuery" placeholder="例如：Reno17、Pixel 11、833"></label><label>促案類別<select id="cpCategory"><option value="">全部類別</option>'+cats.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label><label>資費<select id="cpRate"><option value="">全部資費</option>'+rates.map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label><label>約期<select id="cpMonths"><option value="">全部約期</option>'+terms.map(n=>'<option value="'+n+'">'+n+' 個月</option>').join('')+'</select></label><button type="button" id="cpReset">清除條件</button></div><p class="cp-small" id="cpSelectionNote" hidden>已篩選原稿明列的資費／約期；未列門檻者仍會顯示，請逐筆確認申辦資格。</p><p id="cpCount" class="cp-small" role="status" aria-live="polite"></p><div class="cp-offers" id="cpResults"></div><div class="cp-pager"><button type="button" id="cpPrev">上一頁</button><button type="button" id="cpNext">下一頁</button></div><details class="cp-priority"><summary>原稿需確認事項</summary>'+list(db.source_issues).map(i=>'<p><b>第 '+esc(i.page)+' 頁：</b>'+esc(i.issue)+'<br>'+esc(i.handling)+'</p>').join('')+'</details><footer class="cp-footer">來源：'+esc(db.source?.filename||'本期簡報')+'｜僅列本期 '+rows.length+' 筆來源分組促案；實際受理依活動起訖與 FE 資格。</footer>';
    if(designated) {
      const entry='<div class="cp-discount-entry"><div><span class="cp-tag">補充促案</span><h3>'+esc(designated.title||'5G 指定專案購機折價')+'</h3><p>'+esc(designated.plan||'依原圖指定專案')+'｜'+discountRows.length+' 筆機型規格，依資費與約期查折價。</p></div><button type="button" data-cp-tab="designated-discounts">查看 5G 購機折價</button></div>';
      guide.querySelector('.cp-notice').insertAdjacentHTML('afterend',entry);
      el('pane-current-promos').querySelector('.cp-notice').insertAdjacentHTML('afterend',entry);
      mountDiscounts(rates,terms);
    }
    const dialog=document.createElement('dialog');dialog.id='cpSourceDialog';dialog.className='cp-dialog';dialog.innerHTML='<div class="cp-section-head"><h2 id="cpSourceTitle"></h2><button type="button" id="cpSourceClose">關閉</button></div><p id="cpSourceWarning" class="cp-warning" hidden></p><pre id="cpSourceText"></pre>';document.body.append(dialog);
    el('cpSourceClose').onclick=()=>dialog.close();el('cpCopyGuide').onclick=copyGuide;
    el('cpQuery').oninput=()=>renderRules(true);['cpCategory','cpRate','cpMonths'].forEach(id=>el(id).onchange=()=>renderRules(true));
    el('cpReset').onclick=()=>{['cpQuery','cpCategory','cpRate','cpMonths'].forEach(id=>el(id).value='');renderRules(true);};
    el('cpPrev').onclick=()=>{page--;renderRules();el('cpCount').scrollIntoView({block:'nearest'});};el('cpNext').onclick=()=>{page++;renderRules();el('cpCount').scrollIntoView({block:'nearest'});};
    el('cpOpQuery').oninput=()=>renderOp(true);['cpOpCategory','cpOpBundle'].forEach(id=>el(id).onchange=()=>renderOp(true));
    el('cpOpPrev').onclick=()=>{opPage--;renderOp();};el('cpOpNext').onclick=()=>{opPage++;renderOp();};
    const previous=window.activate;
    window.activate=function(tab){if(tab==='promos'||tab==='november')tab='current-promos';if(tab==='channel-guide')tab='current-guide';if(['quick','current-guide','current-promos','designated-discounts'].includes(tab)){document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('active',p.id==='pane-'+tab));document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));el('ratePanel').hidden=true;return;}return previous(tab);};
    el('nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b&&['quick','current-guide','current-promos','designated-discounts','promos','november','channel-guide'].includes(b.dataset.tab)){e.preventDefault();e.stopImmediatePropagation();go(b.dataset.tab);}},true);
    document.addEventListener('click',e=>{
      const discountSource=e.target.closest('[data-cp-discount-source]');if(discountSource){openDiscountImage();return;}
      const discountLookup=e.target.closest('[data-cp-discount-lookup]');if(discountLookup){const item=discountRows.find(p=>p.id===discountLookup.dataset.cpDiscountLookup);if(item)lookup(item.lookupQuery||item.lookupName||item.model);return;}
      const source=e.target.closest('[data-cp-source]');if(source){openSource(source.dataset.cpSource);return;}
      const nav=e.target.closest('[data-cp-tab]');if(nav){go(nav.dataset.cpTab);return;}
      const sheet=e.target.closest('[data-cp-sheet]');if(sheet){openSheet(sheet.dataset.cpSheet);return;}
      const open=e.target.closest('[data-cp-open-op]');if(open){el('cpOpSection').hidden=false;renderOp();el('cpOpSection').scrollIntoView({block:'start',behavior:'smooth'});return;}
      const op=e.target.closest('[data-cp-op]');if(op){const item=opItems.find(p=>p.sku===op.dataset.cpOp);if(item){if(item.canBundle)lookup(item.sku);else singlePrice(item);}return;}
      const opSource=e.target.closest('[data-cp-op-source]');if(opSource){const item=opItems.find(p=>p.sku===opSource.dataset.cpOpSource);if(item)openSheet(item.source.sheet,item.source.cell);}
    });
    renderRules();renderOp();
    let started=false;
    const oldActivate=window.activate;
    window.activate=function(tab){
      const result=oldActivate(tab);
      const selectedTab=document.querySelector('#nav button.active');
      if(selectedTab&&innerWidth<=760) el('nav').scrollLeft=selectedTab.offsetLeft>el('nav').clientWidth-80?selectedTab.offsetLeft-65:0;
      if(started&&['quick','current-guide','current-promos','designated-discounts','search','matrix','compare'].includes(tab))window.scrollTo(0,0);
      return result;
    };
    const bootQuick=()=>{
      if(window.__appError)return;
      if(!window.__appReady||!window.matrixDesk?.getView()){setTimeout(bootQuick,80);return;}
      beginQuick();started=true;window.activate('quick');
    };
    bootQuick();
    window.cayaCurrentPromotions={period,rows:()=>rows.slice(),filter:filtered,openSource,open:()=>go('current-promos'),openFiltered:(query='',category='')=>{el('cpQuery').value=query;el('cpCategory').value=category;el('cpRate').value='';el('cpMonths').value='';renderRules(true);go('current-promos');},lookup,copyText,discounts:()=>discountRows.slice(),filterDiscounts:()=>designated?filteredDiscounts():[],openDiscountSource:openDiscountImage,openDiscounts:(query='',rate='',months='')=>{if(!designated)return;el('cpDiscountQuery').value=query;el('cpDiscountBrand').value='';el('cpDiscountRate').value=String(rate??'');el('cpDiscountMonths').value=String(months??'');renderDiscounts();go('designated-discounts');}};
  }
  const style=`
#pane-quick .sq-intro #cayaLaunch{position:static;display:flex;padding:0 10px;min-height:44px;gap:4px;box-shadow:none;align-items:center}
#pane-quick .sq-intro #cayaLaunch img{width:38px;height:40px}
#pane-quick .sq-intro>span{margin-left:auto}
@media(max-width:760px){#pane-quick .sq-intro #cayaLaunch{padding:0;width:44px}#pane-quick .sq-intro>span{font-size:11px}}
.sd-high{--sd-ink:#a5330d;--sd-fill:#fff0e5;--sd-line:#e56728}
.sd-mid{--sd-ink:#154e9d;--sd-fill:#eaf3ff;--sd-line:#3977cf}
.sd-other{--sd-ink:#3e5c5a;--sd-fill:#e9f1ef;--sd-line:#94aca9}
#sdPanel:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:10px 0 14px}
.sd-peek{background:white;border:1px solid #d7e2df;border-radius:13px;overflow:hidden}
.sd-head,.sd-section,.sd-single,#pane-quick .sd-peek button{display:flex;align-items:center;justify-content:space-between;gap:6px}
.sd-head,.sd-section{background:var(--sd-fill);color:var(--sd-ink);padding:8px 12px;font-size:16px;border-left:4px solid var(--sd-line)}
.sd-head span,.sd-section span{font-size:13px;font-weight:600}
#pane-quick .sd-peek button{width:100%;border:0;border-bottom:1px solid #edf1ef;background:white;color:#173d37;text-align:left;border-radius:0;padding:6px 12px;font-size:15px}
#pane-quick .sd-peek button:hover{background:var(--sd-fill)}
.sd-peek button b{color:var(--sd-ink);white-space:nowrap;font-variant-numeric:tabular-nums}
#sdFilters:not([hidden]){display:flex;gap:6px;margin:14px 0 8px;flex-wrap:wrap;scroll-margin-top:68px}
#pane-quick #sdFilters button{font-size:14px;min-height:42px;padding:7px 11px}
#sdFilters [data-tier=high]{color:#a5330d;background:#fff0e5;border-color:#f5b697}
#sdFilters [data-tier=mid]{color:#154e9d;background:#eaf3ff;border-color:#96bce9}
#sdFilters button[aria-pressed=true]{background:#105b52;color:white;border-color:#105b52}
#sdFilters [data-tier=high][aria-pressed=true]{background:#a5330d;border-color:#a5330d}
#sdFilters [data-tier=mid][aria-pressed=true]{background:#154e9d;border-color:#154e9d}
.sd-section{grid-column:1/-1;border-radius:8px}
.sd-badge{display:inline-block;font-weight:800;font-size:14px;padding:4px 9px;background:var(--sd-fill);color:var(--sd-ink);border-radius:7px;margin-bottom:7px}
#sqCards .sq-result:not(.sd-other){border-top:4px solid var(--sd-line)}
#sqCards .sq-result:focus-visible{outline:3px solid var(--sd-line)}
.sd-single{padding:12px 0;font-size:15px;font-weight:600;color:var(--sd-ink)}
.sd-single strong{font-size:24px;font-variant-numeric:tabular-nums}
@media(max-width:850px){#sdPanel:not([hidden]){grid-template-columns:minmax(0,1fr);gap:8px}.sd-head{padding:5px 10px;font-size:15px}#pane-quick .sd-peek button{font-size:14px;min-height:42px;padding:6px 10px}#sdFilters button{flex:1 1 auto}#pane-quick #sdFilters button{padding:6px;font-size:13px}}

#pane-current-guide,#pane-current-promos,#pane-designated-discounts{color:#173e3b;--cp-line:#d5e4dd;--cp-green:#11695f;--cp-muted:#5c746e;font-size:16px;line-height:1.7}
#pane-current-guide *,#pane-current-promos *,#pane-designated-discounts *{box-sizing:border-box}.cp-hero{background:linear-gradient(120deg,#103f3b,#197566);color:#fff;border-radius:18px;padding:24px 26px;display:flex;justify-content:space-between;align-items:center;gap:18px}.cp-hero h2{color:#fff;font-size:27px;margin:3px 0 8px;line-height:1.35}.cp-hero p{margin:0}.cp-eyebrow{font-size:11px;letter-spacing:1.7px;opacity:.8}.cp-hero button{flex-shrink:0;background:#fff;color:#0e5149;border:0}.cp-notice{padding:11px 15px;margin:14px 0;background:#edf5ef;border:1px solid var(--cp-line);border-radius:10px;font-size:14px}.cp-channel-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.cp-channel{padding:22px;background:#fff;border:1px solid var(--cp-line);border-radius:14px}.cp-channel-label{display:inline-block;font-size:12px;font-weight:850;letter-spacing:1px;color:var(--cp-green);background:#e7f3ed;border-radius:7px;padding:3px 10px}.cp-channel h3{font-size:20px;margin:10px 0}.cp-channel p{margin:8px 0}.cp-channel small{display:block;margin-top:10px;font-size:11px;color:var(--cp-muted);overflow-wrap:anywhere}.cp-metrics{margin-top:12px;padding-top:10px;border-top:1px solid var(--cp-line);font-size:13px}.cp-metrics b{font-size:21px;color:var(--cp-green)}.cp-small{font-size:13px;color:var(--cp-muted);line-height:1.6}.cp-actions{display:flex;flex-wrap:wrap;gap:8px}.cp-highlight,.cp-op-section{margin-top:24px}.cp-section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.cp-section-head h2{font-size:21px;margin:0}.cp-section-head span{font-size:12px;color:var(--cp-muted)}.cp-note-grid{background:#fff;border:1px solid var(--cp-line);border-radius:14px;overflow:hidden}.cp-note-grid article{padding:17px 20px;display:flex;gap:16px;border-bottom:1px solid var(--cp-line)}.cp-note-grid article:last-child{border-bottom:0}.cp-order{font-size:22px;font-weight:850;color:#7bad99;line-height:1.4}.cp-note-grid h3{font-size:17px;margin:0 0 4px}.cp-note-grid p{margin:0}.cp-note-grid small{font-size:11px;color:var(--cp-muted)}.cp-priority{border:1px solid var(--cp-line);background:#fff;padding:15px 19px;border-radius:12px;margin-top:18px}.cp-priority summary{font-weight:700;cursor:pointer}.cp-priority li{padding:3px 0;font-size:14px}.cp-priority p{font-size:14px}.cp-priority small{font-size:11px;color:var(--cp-muted)}.cp-filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px;padding:15px;background:#fff;border:1px solid var(--cp-line);border-radius:12px;margin:14px 0}.cp-rule-filters{grid-template-columns:2fr 1fr .8fr .8fr auto;align-items:end}.cp-filters label{font-size:12px;font-weight:700;display:block;min-width:0}.cp-filters input,.cp-filters select{display:block;width:100%;min-height:42px;padding:8px 10px;margin-top:5px;border:1px solid #c3d7cd;border-radius:8px;color:#173e3b;background:#fff;font:inherit;font-size:14px}.cp-filters button{min-height:42px}.cp-offers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;align-items:start}.cp-offer{border:1px solid var(--cp-line);background:#fff;border-radius:13px;padding:18px;min-width:0}.cp-offer header{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}.cp-tag{font-size:11px;padding:3px 8px;border-radius:5px;background:#e8f3ed;color:#1d685a;font-weight:700}.cp-status{font-size:11px;color:#705529}.cp-offer h3{font-size:19px;line-height:1.4;margin:12px 0 8px}.cp-benefit{font-size:18px;font-weight:750;color:#126256;line-height:1.55;white-space:pre-line;margin:8px 0}.cp-dates{font-size:11px;color:var(--cp-muted);margin:8px 0}.cp-facts{margin:12px 0;font-size:13px;line-height:1.7}.cp-field{display:grid;grid-template-columns:80px 1fr;gap:10px;border-top:1px solid #e8eeea;padding:7px 0}.cp-field dt{font-weight:700;color:#60756d}.cp-field dd{margin:0;min-width:0;overflow-wrap:anywhere}.cp-more{font-size:13px;border-top:1px solid var(--cp-line);padding-top:10px}.cp-more summary{font-weight:700;cursor:pointer}.cp-more p{overflow-wrap:anywhere;white-space:pre-line}.cp-source{font-size:11px;color:var(--cp-muted)}.cp-warning{background:#fff5e5;color:#76521f;border:1px solid #ecd5a7;padding:10px 12px;border-radius:8px;font-size:12px}.cp-warning p{margin:4px 0 0}.cp-empty{padding:26px;background:#fff;border:1px solid var(--cp-line);border-radius:12px;grid-column:1/-1}.cp-pager{display:flex;justify-content:center;gap:10px;margin:16px 0}.cp-pager button:disabled{opacity:.4;cursor:default}.cp-footer{font-size:11px;color:var(--cp-muted);border-top:1px solid var(--cp-line);padding:15px 0;margin-top:22px;overflow-wrap:anywhere}.cp-op-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.cp-op-item{background:#fff;border:1px solid var(--cp-line);padding:16px;border-radius:12px;min-width:0}.cp-op-item h3{font-size:15px;line-height:1.6;margin:12px 0 5px}.cp-op-item button{font-size:12px;padding:7px 10px}.cp-op-state{display:inline-block;font-size:10px;margin-left:5px;color:#18624d}.cp-op-state.cp-single{color:#8a5729}.cp-sku{font-size:11px;color:var(--cp-muted);overflow-wrap:anywhere}.cp-dialog{width:min(820px,94vw);max-height:90dvh;border:1px solid #b8cfc4;border-radius:15px;padding:22px;color:#173e3b}.cp-dialog::backdrop{background:#0a302b88}.cp-dialog h2{font-size:18px}.cp-dialog pre{font:14px/1.9 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}.cp-dialog .cp-section-head{position:sticky;top:-22px;background:#fff;padding:8px 0}.cp-dialog button{flex-shrink:0}#cpNotice:empty{display:none}#cpNotice{padding:8px 0;color:#286d53;font-size:13px}
.cp-discount-hero{background:linear-gradient(120deg,#68370d,#b75a0b)}.cp-discount-entry{display:flex;justify-content:space-between;align-items:center;gap:16px;background:#fff9ee;border:1px solid #e4c79d;border-radius:12px;padding:18px 20px;margin:14px 0}.cp-discount-entry h3{font-size:18px;margin:5px 0}.cp-discount-entry p{font-size:13px;margin:0}.cp-discount-entry button{flex-shrink:0}.cp-discount-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;background:#fff;border:1px solid var(--cp-line);border-radius:12px;padding:14px 18px;margin-top:14px}.cp-discount-summary p{margin:0;font-size:14px;overflow-wrap:anywhere}.cp-discount-summary b{display:block;font-size:11px;color:var(--cp-muted)}.cp-discount-amounts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}.cp-discount-amounts>div{background:#f4f8f5;border:1px solid #deeadf;border-radius:9px;padding:12px;min-width:0}.cp-discount-amounts dt{font-size:11px;line-height:1.5;color:var(--cp-muted);margin-bottom:8px}.cp-discount-amounts dd{font-size:17px;line-height:1.65;color:#7c410c;font-weight:750;white-space:pre-line;overflow-wrap:anywhere;margin:0}.cp-discount-selected{padding:12px;background:#e9f4ee;border:1px solid #c7e1d0;border-radius:9px;font-size:13px;margin:12px 0}.cp-discount-selected b{font-size:11px;color:var(--cp-green)}.cp-discount-selected p{margin:3px 0;white-space:pre-line;overflow-wrap:anywhere}.cp-discount-card .cp-actions{margin-top:14px}.cp-discount-card .cp-actions button{font-size:12px}.cp-image-dialog{width:min(1320px,96vw)}.cp-source-image-wrap{overflow:auto;max-height:70dvh;background:#f6f7f6;border:1px solid #d5e4dd}.cp-source-image-wrap img{display:block;width:100%;height:auto;max-width:none}.cp-source-image-wrap img[hidden]{display:none}.cp-source-image-wrap.cp-image-zoom img{width:1280px;max-width:none}#cpDiscountSourceNotes{white-space:pre-line}.cp-image-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.cp-image-actions p{margin:0;font-size:12px;color:#5c746e}
@media(max-width:1100px){.cp-channel-grid{grid-template-columns:1fr}.cp-rule-filters{grid-template-columns:2fr 1fr 1fr 1fr}.cp-rule-filters>button{grid-column:4}.cp-op-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cp-channel{padding:18px}.cp-channel-grid .cp-channel p{font-size:14px}}
@media(max-width:650px){.cp-hero{padding:20px;display:block}.cp-hero h2{font-size:23px}.cp-hero button{margin-top:13px;font-size:13px}.cp-offers,.cp-op-grid{grid-template-columns:1fr}.cp-filters,.cp-rule-filters{grid-template-columns:1fr 1fr;gap:9px;padding:12px}.cp-filters label:first-child{grid-column:1/-1}.cp-rule-filters>button{grid-column:auto}.cp-note-grid article{padding:15px;gap:10px}.cp-note-grid h3{font-size:16px}.cp-note-grid p{font-size:14px}.cp-order{font-size:18px}.cp-section-head h2{font-size:19px}.cp-channel-grid{gap:11px}.cp-field{grid-template-columns:72px 1fr;gap:8px}.cp-benefit{font-size:17px}.cp-offer{padding:16px}.cp-offer h3{font-size:18px}.cp-channel small{font-size:10px}.cp-dialog{padding:18px}.cp-dialog .cp-section-head{top:-18px}}
@media(max-width:650px){.cp-discount-entry{display:block;padding:16px}.cp-discount-entry button{margin-top:12px}.cp-discount-summary{grid-template-columns:1fr 1fr;gap:10px}.cp-discount-summary p:last-child{grid-column:1/-1}.cp-discount-amounts{gap:8px}.cp-discount-amounts>div{padding:10px}.cp-discount-amounts dd{font-size:16px}.cp-image-dialog{padding:14px}.cp-image-dialog .cp-section-head{top:-14px}}

.sq-total{background:#fff7f5;border:1px solid #f2d4ca;border-radius:14px;padding:14px 16px;margin:12px 0;color:#303f42;line-height:1.45;text-align:left;overflow-wrap:anywhere}
.sq-total .sq-sum{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:3px;color:#ab1832;font-size:15px}
.sq-sum strong{font:900 clamp(28px,3vw,36px)/1.2 system-ui;letter-spacing:-1px;font-variant-numeric:tabular-nums;color:#b41130}
.sq-parts{display:flex;align-items:center;gap:4px;margin:12px 0;flex-wrap:wrap}.sq-parts span{flex:1;min-width:64px;text-align:center;border-radius:9px;padding:8px 2px;line-height:1.4}
.sq-parts i{font:700 13px system-ui;color:#6f6660}.sq-parts small{display:block;font-size:12px;color:inherit;font-weight:650}.sq-parts b{font:800 clamp(16px,1.5vw,19px) system-ui;white-space:nowrap;color:inherit}
.sq-base,.sq-tags .sq-base{background:#e2edff;color:#144985}.sq-trade_in,.sq-tags .sq-trade_in{background:#d9f4e8;color:#05604c}.sq-loyalty,.sq-tags .sq-loyalty{background:#eee5ff;color:#663399}.sq-homecoming,.sq-new_friend,.sq-tags .sq-homecoming,.sq-tags .sq-new_friend{background:#ffebc9;color:#814300}.sq-upgrade_or_4g5g,.sq-tags .sq-upgrade_or_4g5g{background:#e4ebff;color:#394786}
.sq-total p{margin:4px 0;font-size:14px}.sq-total .sq-check{font-size:13px;color:#764833}.sq-total .sq-codes{font-weight:700}
.sq-intro{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-bottom:14px}.sq-intro h2{font-size:26px;margin:0}.sq-intro span,#sqCount{font-size:14px;color:#365d55}
.sq-controls{display:grid;grid-template-columns:minmax(160px,2fr) 1fr 1fr auto;gap:10px;align-items:end}.sq-controls label{display:grid;gap:4px;font:650 14px system-ui;min-width:0}
.sq-controls input,.sq-controls select{font:500 16px system-ui;color:#173d37;min-width:0;width:100%;background:#fff;padding:0 10px;height:46px;border:1px solid #90ada7;border-radius:10px}
#pane-quick button{min-height:44px;font-size:15px;padding:8px 12px;line-height:1.45}
#sqFast,.sq-jumps,.sq-tags,.sq-price{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.sq-jumps button,#sqFast button[aria-pressed=true]{background:#105b52;color:white;border:1px solid #105b52}
#sqCards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:15px;margin:10px 0 40px}
.sq-result{min-width:0;background:#fff;padding:18px;border:1px solid #d0e0db;border-radius:16px;overflow-wrap:anywhere}
.sq-result h3,.sq-total h3{margin:0;font-size:21px;line-height:1.3;color:#113f3a}
.sq-result details{border-top:1px solid #dfebe7}.sq-result summary{padding:12px 0;font-size:15px;color:#105b52;font-weight:700;cursor:pointer}.sq-price button{width:100%;text-align:left;white-space:normal}
#sqMore{display:block;margin:0 auto 80px}#sqMore[hidden]{display:none}
#nav button[hidden]{display:none!important}
body:has(#pane-quick.active) .workspace>:is(.topline,#fileVersionBar,#datasetStats,#currentEditionNotice,#compactSettingsToggle){display:none!important}
.sidebar{overflow-y:auto}#nav button[data-tab="quick"]{font-weight:800}
.cp-offer .cp-benefit{font-weight:800;color:#144985}.cp-offer .cp-field dd{overflow-wrap:anywhere}
@media(max-width:1000px){#sqCards{grid-template-columns:minmax(0,1fr)}}
@media(max-width:760px){
body #cayaLaunch{width:46px;min-height:46px;padding:0;justify-content:center;border-radius:50%}body #cayaLaunch span{display:none}body #cayaLaunch img{width:40px;height:42px}
body .sidebar{position:sticky;top:0;z-index:29;padding:6px 8px;background:#fff;border-bottom:1px solid #cdded8}
body .sidebar .brand,body .sidebar .sidebarfoot{display:none}body .sidebar #nav{display:flex;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin;padding:0;gap:4px}body .sidebar #nav button{min-height:42px;font-size:14px;padding:6px 10px;flex:0 0 auto;color:#174a43;background:#f0f6f3}body .sidebar #nav button.active{background:#10564b;color:white}
body .workspace{padding:12px 10px 72px;min-width:0}.sq-intro h2{font-size:20px}.sq-intro span{font-size:12px}.sq-intro{margin:0 0 10px}
.sq-controls{grid-template-columns:1fr 1fr auto;gap:8px}.sq-query{grid-column:1/-1}.sq-controls label{font-size:13px}.sq-controls select,.sq-controls input{padding:0 8px}
.sq-jumps{display:grid;grid-template-columns:1fr 1fr;gap:6px}#pane-quick .sq-jumps button,#pane-quick #sqFast button{font-size:14px;padding:7px 8px}
#sqFast{gap:5px;justify-content:space-between}#sqFast button{flex:auto}.sq-result{padding:13px}.sq-total{padding:10px;margin:9px 0}.sq-parts{gap:2px}.sq-parts i{font-size:11px}.sq-parts small{font-size:11px}.sq-total p{font-size:13px}.sq-result h3{font-size:19px}.sq-total .sq-sum{font-size:14px}
#pane-current-promos .cp-offer,#pane-designated-discounts .cp-offer{padding:12px}
.cp-filters input,.cp-filters select{font-size:16px}.cp-filters button,.cp-actions button,.cp-entry button{min-height:44px}
body .pane,body .cp-offer,body .sq-result,body #cpDiscountResults{scroll-margin-top:66px}#pane-quick{padding-bottom:54px}
}

@media print{.cp-filters,.cp-pager,.cp-actions,.cp-hero button,.cp-more button,.cp-discount-entry button{display:none!important}.cp-hero{background:#fff;color:#173e3b;border:1px solid #173e3b}.cp-hero h2{color:#173e3b}.cp-channel-grid{grid-template-columns:repeat(3,1fr)}.cp-offer{break-inside:avoid}.cp-offers{grid-template-columns:1fr 1fr}}
`;
  window.cayaApplyCurrentPromotions = function(doc, bundle) {
    const p=bundle?.currentPromotions;
    if(!p || !/^\d{4}-\d{2}$/.test(p.period) || !Array.isArray(p.promotions) || !p.promotions.length)throw Error('本期促案資料不完整，已停止載入。');
    if(p.promotions.some(r=>r.current_period!==true || r.source_status==='關閉'))throw Error('本期促案包包含非當期記錄，已停止載入。');
    const designated=bundle.designatedDiscounts||null;
    if(designated && (!Array.isArray(designated.rows)||!designated.rows.length))throw Error('購機折價資料不完整，已停止載入。');
    const periodStart=p.period+'-01',periodEnd=p.period+'-'+String(new Date(Number(p.period.slice(0,4)),Number(p.period.slice(5)),0).getDate()).padStart(2,'0');
    if(designated && (designated.period!==p.period || !/^\d{4}-\d{2}-\d{2}$/.test(designated.start||'') || !/^\d{4}-\d{2}-\d{2}$/.test(designated.end||'') || designated.start<periodStart || designated.end>periodEnd || designated.start>designated.end))throw Error('購機折價與本期月份或活動期間不一致，已停止載入。');
    const nav=doc.getElementById('nav'), workspace=doc.querySelector('.workspace');
    if(!nav || !workspace)throw Error('工作台版型不相容，請重新載入。');
    ['pane-november','pane-channel-guide','novemberRuntime','novemberSourceDialog','currentPromotionsRuntime','pane-current-guide','pane-current-promos','pane-designated-discounts','cpSourceDialog','cpDiscountSourceDialog','currentPromotionsStyle'].forEach(id=>doc.getElementById(id)?.remove());
    nav.querySelectorAll('[data-tab="november"],[data-tab="channel-guide"],[data-tab="current-guide"],[data-tab="current-promos"],[data-tab="designated-discounts"]').forEach(x=>x.remove());
    const old=nav.querySelector('[data-tab="promos"]');if(old)old.hidden=true;
    for(const [tab,title] of [['current-guide','OP／SMG／CBG 速讀'],['current-promos',Number(p.period.slice(5))+' 月促案'],...(designated?[['designated-discounts','5G購機折價']]:[])]) {
      const button=doc.createElement('button');button.type='button';button.dataset.tab=tab;button.textContent=title;nav.append(button);
      const pane=doc.createElement('section');pane.id='pane-'+tab;pane.className='pane';workspace.insertBefore(pane,workspace.querySelector(":scope > footer"));
    }
    const foot=workspace.querySelector('footer');
    if(foot)foot.textContent='內部工作工具｜限同仁使用。價格與優惠依原專案及 FE 核對，實際庫存請洽門市。';
    const info=workspace.querySelector('.mx-only-info');
    if(info)info.textContent='本期價格與促案已載入。機型、金額、期間與屬性請依原始來源及 FE 核對。';
    const quick=doc.createElement('button');quick.type='button';quick.dataset.tab='quick';quick.textContent='快速找優惠';nav.prepend(quick);
    const pane=doc.createElement('section');pane.id='pane-quick';pane.className='pane';workspace.insertBefore(pane,workspace.querySelector(":scope > footer"));
    const css=doc.createElement('style');css.id='currentPromotionsStyle';css.textContent=style;doc.head.append(css);
    const boot=doc.createElement('script');boot.id='currentPromotionsRuntime';boot.textContent='('+runtime.toString()+')('+serial({currentPromotions:p,channelData:bundle.channelData||{},designatedDiscounts:designated,stackGuide:bundle.stackGuide||null,sdGuide:bundle.sdGuide||null})+');';doc.body.append(boot);
    doc.documentElement.dataset.cayaCurrentPeriod=p.period;
    return doc;
  };
})();
