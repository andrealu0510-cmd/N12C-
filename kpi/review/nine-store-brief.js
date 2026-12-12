import {readReportFile} from './import-source.js';
import {escapeHtml as esc} from './core.js';

const stores={
 DNB10002:'台北忠孝東',DNB10025:'台北天母',DNB10043:'台北公館',DNB10138:'台北後山埤',
 DNB10151:'台北東區',DNB10162:'士林夜市',DNB10169:'天母德行東',DNB10189:'台北南京東',DNB10316:'台北新站前'
};
const metrics=[
 ['aq','AQ','點',.25,/^TTLAQ上線點數$/],['a999','A999','筆',1,/^AQV\+D999/],
 ['a1399','A1399','筆',1,/^AQV\+D1399/],['rt','RT','點',.05,/^RT上線點數$/],
 ['r999','R999','筆',1,/^RTV\+D999/],['r1399','R1399','筆',1,/^RTV\+D1399/],
 ['bb','好速','點',.25,/^好速案銷售點數$/],['net','換約淨新增','元',1,/^換約淨新增金額$/],
 ['acc','配件','元',1,/^配件及其他營收$/],['film','包膜與保貼','元',1,/^包膜與保貼營收$/],
 ['insurance','保險服務點','點',.5,/^手機保險服務點數$/],['max','HBO 等','筆',1,/^HBOMax.*PrimeVideo銷售數$/i],
 ['netflix','Netflix','筆',1,/^Netflix多享組銷售數$/i],['vkk','V+K','筆',.5,/^MyVideo&KKBOX$/i],
 ['ret','特維','筆',1,/^特殊維繫用戶續約數$/],['high','高高特維','筆',1,/^高高特維用戶續約數$/],
 ['5g','5G','筆',1,/^5G銷售數$/],['cash','空機／3C','元',1,/^空機.*3C.*營收$/i],
 ['sd','重點設備','台',1,/^重點Device銷售量$/i],['device','設備專案','台',1,/^Device專案銷售數$/i]
].map(([key,label,unit,step,pattern])=>({key,label,unit,step,pattern}));
const attach=new Set(['insurance','max','netflix','vkk','acc','film']);
const txt=v=>String(v??'').normalize('NFKC').replace(/\s+/g,'');
const num=v=>{if(v==null||!txt(v)||typeof v==='boolean')return null; const s=txt(v).replaceAll(',','');return /^[-+]?\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;};
const rate=v=>typeof v==='number'&&Number.isFinite(v)?Number((v*100).toFixed(8)):txt(v).endsWith('%')?num(txt(v).slice(0,-1)):null;
const finite=Number.isFinite;
const roundUp=(n,step)=> Number((Math.ceil((Math.max(0,n)-1e-9)/step)*step).toFixed(2));
const iso=d=>d.toISOString().slice(0,10);
function calendar(cutoff){
 if(!/^\d{4}-\d\d-\d\d$/.test(cutoff))throw Error('無法確認報表日期。');
 const [y,m,d]=cutoff.split('-').map(Number), at=new Date(Date.UTC(y,m-1,d));
 if(!finite(+at)||iso(at)!==cutoff)throw Error('報表日期無效。');
 return {d,days:new Date(Date.UTC(y,m,0)).getUTCDate(),next:iso(new Date(+at+86400000))};
}
const originalDate=rows=>{
 const header=rows.slice(0,7).flat().map(txt).join(' ');
 const a=header.match(/(20\d\d)[/.-](\d{1,2})[/.-]0?1\s*[~～至-]\s*(?:(20\d\d)[/.-])?(\d{1,2})[/.-](\d{1,2})(?!\d)/);
 if(!a||Number(a[2])!==Number(a[4])||(a[3]&&a[3]!==a[1]))throw Error('請保留同月份、從 1 日起算的原始報表日期。');
 const date=a[1]+'-'+a[4].padStart(2,'0')+'-'+a[5].padStart(2,'0');
 calendar(date);return date;
};
const sameMetric=(d,s)=>d.pattern.test(txt(s));
export function parseBriefWorkbook(wb,X){
 const candidates=[];
 for(const sheet of wb.SheetNames??[]){
  const rows=X.utils.sheet_to_json(wb.Sheets[sheet],{header:1,raw:true,defval:null,blankrows:true});
  const matched=[];let region=null, weights={};
  for(let i=0;i<rows.length-1;i++){
   const h=rows[i],rank=h.findIndex((v,c)=>txt(v)==='排名'&&/總進度/.test(txt(h[c+1])));
   if(rank<2)continue;
   const fields={};
   for(const d of metrics){
    const cols=h.flatMap((v,j)=>sameMetric(d,v)&&/^實際數?$/.test(txt(rows[i+1][j]))&&/^目標數?$/.test(txt(rows[i+1][j+1]))&&txt(rows[i+1][j+2])==='權重'&&/進度/.test(txt(rows[i+1][j+3]))?[j]:[]);
    if(cols.length===1)fields[d.key]=cols[0];
   }
   for(let k=i+2;k<rows.length;k++){
    const row=rows[k], p=row.slice(0,rank).map(txt);
    if(row.some(x=>txt(x)==='排名'))break;
    if(!p.includes('北一二C'))continue;
    const code=p.find(x=>Object.hasOwn(stores,x));
    const item={name:code?stores[code]:'北一二C',code,rank:num(row[rank]),overall:rate(row[rank+1]),values:{}};
    for(const [key,j] of Object.entries(fields)){
     item.values[key]={actual:num(row[j]),target:num(row[j+1]),progress:rate(row[j+3]),ownWeight:rate(row[j+2])};
    }
    if(code&&p.includes(stores[code]))matched.push(item);
    else if(!code&&p.filter(Boolean).at(-1)==='北一二C'&&p.filter(Boolean).length===3){
     if(region)throw Error('報表有重複的北一二C區總列。');
     region=item; weights=Object.fromEntries(Object.entries(item.values).map(([key,v])=>[key,v.ownWeight]));
    }
   }
  }
  if(matched.length){
   if(matched.length!==9||new Set(matched.map(r=>r.code)).size!==9)throw Error('不是完整且不重複的北一二C九店報表。');
   const date=originalDate(rows), {d,days}=calendar(date);
   // Verify monthly denominators against non-capped source rates. Do not
   // infer quantities for non-linear/unsupported metrics from percentages.
   const linear={};
   for(const {key} of metrics){
    const items=matched.map(r=>r.values[key]).filter(v=>v&&finite(v.actual)&&v.target>0&&v.progress>0&&v.progress<250);
    linear[key]=items.length>=2&&items.every(v=>Math.abs(v.actual/v.target*days/d*100-v.progress)<.12);
   }
   if(!['a999','r999','rt'].every(k=>linear[k]))throw Error('報表月目標與原始達成率無法對合，已停止試算；請使用完整01-01-03。');
   for(const row of matched)for(const [key,v] of Object.entries(row.values))v.monthly=!!linear[key];
   candidates.push({date,rows:matched,region,weights,source:'01-01-03 原始店點報表'});
  }
 }
 if(candidates.length!==1)throw Error('請選擇單一、完整的 01-01-03 店點達成率 Excel，不使用個人報表或其他區。');
 return candidates[0];
}
export function fromCloud(snapshot){
 if(!snapshot?.cutoffDate)return null;
 calendar(snapshot.cutoffDate);
 const rows=snapshot.rows.filter(r=>Object.hasOwn(stores,r.storeCode)&&stores[r.storeCode]===r.store)
  .map(r=>({name:r.store,code:r.storeCode,rank:r.rank,overall:r.overallProgress,values:Object.fromEntries(metrics.flatMap(d=>{
    const defs=snapshot.metricDefinitions.filter(x=>sameMetric(d,x.sourceLabel??x.label));
    if(defs.length!==1)return [];
    const def=defs[0], v=r.metrics?.[def.key];
    return v?[[d.key,{...v,monthly:def.targetBasis==='month'&&def.calculation==='linear'}]]:[];
   }))}));
 if(rows.length!==9||new Set(rows.map(x=>x.code)).size!==9)return null;
 return {date:snapshot.cutoffDate,rows,region:null,weights:{},source:'01-01-03 雲端九店快照'};
}
export function makeBrief(current,previous=null,goal=100){
 const {d,days,next}=calendar(current.date),remaining=days-d;
 if(![100,130].includes(goal))throw Error('追平進度僅支援 100%／130%。');
 const compare=previous&&previous.date.slice(0,7)===current.date.slice(0,7)&&calendar(previous.date).next===current.date;
 const rows=current.rows.map(r=>{
  const p=compare?previous.rows.find(x=>x.code===r.code):null;
  const change=finite(p?.overall)&&finite(r.overall)?Number((r.overall-p.overall).toFixed(2)):null;
  const entries=metrics.flatMap(x=>{
   const v=r.values[x.key];if(!v)return [];
   const w=current.weights[x.key], weight=finite(w)?w:null;
   const score=weight>0&&finite(v.progress)?weight*Math.max(0,goal-v.progress):0;
   const basis=v.monthly&&remaining>0&&finite(v.actual)&&v.target>0;
   return [{...x,progress:v.progress,weight,score,
    daily:basis?roundUp((v.target-v.actual)/remaining,x.step):null,
    catchup:basis?roundUp(v.target*(d+1)/days*(goal/100)-v.actual,x.step):null}];
  }).sort((a,b)=>b.score-a.score||(b.weight??0)-(a.weight??0));
  return {...r,change,entries,
   day:entries.filter(x=>x.daily>0&&x.weight!==0).slice(0,4),
   gap:entries.filter(x=>x.catchup>0&&x.weight!==0).slice(0,3),
   attach:entries.filter(x=>attach.has(x.key)&&finite(x.progress)&&x.progress<100&&x.weight!==0).slice(0,3)};
 });
 const ranked=rows.filter(r=>finite(r.overall)).sort((a,b)=>b.overall-a.overall||(a.rank??Infinity)-(b.rank??Infinity));
 return {current,rows,goal,next:remaining?next:null,remaining,compare:!!compare,
  top:ranked.length===9?ranked.slice(0,3):[],bottom:ranked.length===9?ranked.slice(-3).reverse():[]};
}
const fmt=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n);
const pct=n=>finite(n)?n.toFixed(2)+'%':'待核對';
const qty=(arr,k)=>arr.map(e=>e.label+' '+fmt(e[k])+e.unit).join('／');
const changes=(rows,sign)=>rows.filter(x=>sign*x.change>0).sort((a,b)=>sign*(b.change-a.change)).map(x=>x.name+' '+(x.change>0?'+':'')+x.change.toFixed(2)+' 個百分點');
export function briefLines(b){
 const {current,rows,goal}=b;
 const name=r=>r.name+' '+pct(r.overall);
 const rank=finite(current.region?.rank)?'｜公司第 '+current.region.rank+' 名':'';
 return [
 '📣 '+(b.next?.slice(5).replace('-','/')??'月底')+' 北一二C九店業績提醒｜KPI 截至 '+current.date,
 (current.region?'全區 '+pct(current.region.overall)+rank:'全區達成率／公司排名待原表區總列'),
 'TOP3：'+(b.top.map(name).join('、')||'待核對'),
 'BOT3：'+(b.bottom.map(name).join('、')||'待核對'),
 ...(b.compare?['DOD 成長：'+(changes(rows,1).join('、')||'無'),'DOD 衰退：'+(changes(rows,-1).join('、')||'無')]:['DOD：須有前一日同月店點累計報表']),
 '🎯 日目標＝月底100%剩餘日均；🔧 今日補＝追平'+goal+'%進度試算。兩者不相加，非公司折分。A999含A1399，R999含R1399，筆數也不相加。',
 Object.keys(current.weights).length?'缺口排序參考原表全區權重及達成率差距。':'此快照沒有全區權重；上傳原始店點報表後才按全區權重排序。',
 ...rows.flatMap(r=>['','【'+r.name+'｜'+pct(r.overall)+'】',
 '🎯 日目標：'+(qty(r.day,'daily')||'無可列數值／待核對'),
 '🔧 今日補：'+(qty(r.gap,'catchup')||'無可列數值／待核對'),
 '🔥 附掛落後：'+(r.attach.map(e=>e.label+' '+pct(e.progress)).join('／')||'無另列')])
 ];
}

export function installNineStoreBrief(panel,doc=document,win=window){
 const root=doc.createElement('section');root.id='nineStoreBrief';root.hidden=true;
 root.innerHTML=`
 <style>
 #nineStoreBrief[hidden]{display:none!important}
 #nineStoreBrief .nb-controls{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
 #nineStoreBrief .nb-controls label{display:flex;gap:5px;align-items:center}
 #nineStoreBrief .nb-card,#nineStoreBrief .nb-head{background:#f5f8fb;border:1px solid #d6e3ee;border-radius:12px;padding:14px;line-height:1.7;min-width:0;overflow-wrap:anywhere}
 #nineStoreBrief .nb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px;margin-top:12px}
 #nineStoreBrief h3{margin:0 0 7px} #nineStoreBrief p{margin:5px 0} #nineStoreBrief .nb-head{margin-top:12px;background:#eaf4f4}
 #nineStoreBrief .nb-neg{color:#a12e39}#nineStoreBrief .nb-pos{color:#085c48}
 #nineStoreBrief details{margin-top:10px}#nineStoreBrief table{width:100%;border-collapse:collapse;font-size:14px}
 #nineStoreBrief td,#nineStoreBrief th{padding:6px 3px;border-bottom:1px solid #dce6ee;text-align:right}#nineStoreBrief td:first-child,#nineStoreBrief th:first-child{text-align:left}
 </style>
 <h2>北一二C｜九店業績提醒</h2>
 <p>使用店點 01-01-03，不加總個人成績。可直接用雲端快照；若要看全區排名、原表權重及 DOD，請讀取原始報表。</p>
 <div class="nb-controls">
 <label class="button">讀取本期原表<input id="nbCurrent" class="visually-hidden" type="file" accept=".xls,.xlsx"></label>
 <label class="button">讀取前日原表<input id="nbPrevious" class="visually-hidden" type="file" accept=".xls,.xlsx"></label>
 <label>追平門檻<select id="nbGoal"><option value="100">100%</option><option value="130">130%</option></select></label>
 <button class="button" type="button" id="nbReset">回到雲端資料</button></div>
 <p id="nbStatus" role="status" aria-live="polite"></p>
 <label for="nbLead">今日開場（選填，不影響數字）</label>
 <input id="nbLead" type="text" maxlength="200" placeholder="例如：今天雙12，善用話題把握每一次接待。">
 <div class="nb-controls" style="margin:10px 0">
 <button type="button" id="nbCopy" class="button button-primary" disabled>複製群組文字</button>
 <button type="button" id="nbDownload" class="button" disabled>下載群組文字</button></div>
 <div id="nbContent"></div>`;
 panel.append(root);
 const $=id=>doc.getElementById(id);
 let current=null,previous=null,active=null,cloud=null,dates='',sequence=0,identity=null;
 const status=s=>{$('nbStatus').textContent=s;};
 const result=()=>active?makeBrief(active,previous,Number($('nbGoal').value)):null;
 const unit=(x,v)=>finite(v)?fmt(v)+x.unit:'待核';
 const copyText=()=>[$('nbLead').value.trim(),...briefLines(result())].filter((v,i)=>i!==0||v).join('\n');
 function render(){
  try{active=current||fromCloud(cloud);}catch{active=current;}
  const b=result();$('nbCopy').disabled=$('nbDownload').disabled=!b;
  if(!b){$('nbContent').textContent='目前沒有可核對的完整九店資料。可直接讀取原始 01-01-03，不會上傳、覆蓋或發布。';return;}
  const ls=briefLines(b), summary=ls.slice(0,ls.indexOf(''));
  const prior=previous?'｜前日檔 '+esc(previous.date)+(b.compare?'':'（非同月連續日期，未比較）'):'';
  const rowHtml=(x,k)=>esc(qty(x,k)||'無可列數值／待核對');
  $('nbContent').innerHTML='<div class="nb-head"><small>'+esc(active.source)+prior+'</small>'+
   summary.map((x,i)=>i===0?'<h3>'+esc(x)+'</h3>':'<p>'+esc(x)+'</p>').join('')+
   '</div><div class="nb-grid">'+b.rows.map(x=>'<article class="nb-card"><h3>'+esc(x.name)+'｜'+pct(x.overall)+'</h3>'+
   (finite(x.change)?'<p class="'+(x.change<0?'nb-neg':'nb-pos')+'">DOD '+(x.change>0?'+':'')+x.change.toFixed(2)+' 個百分點</p>':'')+
   '<p>🎯 日目標：'+rowHtml(x.day,'daily')+'</p><p>🔧 今日補：'+rowHtml(x.gap,'catchup')+'</p>'+
   '<p class="nb-neg">🔥 附掛落後：'+esc(x.attach.map(e=>e.label+' '+pct(e.progress)).join('／')||'無另列')+'</p>'+
   '<details><summary>檢視完整指標</summary><table><thead><tr><th>指標</th><th>原表進度</th><th>日目標</th><th>今日補</th></tr></thead><tbody>'+
   x.entries.map(e=>'<tr><td>'+esc(e.label)+'</td><td>'+pct(e.progress)+'</td><td>'+unit(e,e.daily)+'</td><td>'+unit(e,e.catchup)+'</td></tr>').join('')+
   '</tbody></table></details></article>').join('')+'</div>';
 }
 for(const [id,isCurrent] of [['nbCurrent',true],['nbPrevious',false]])$(id).onchange=async e=>{
  const input=e.currentTarget,file=input.files?.[0];input.value='';if(!file||!identity)return;
  const request=++sequence;status('正在本機讀取報表，不會上傳。');
  try{
   if(!win.XLSX)throw Error('Excel 元件尚未載入，請重新整理。');
   const wb=await readReportFile(file,win.XLSX), data=parseBriefWorkbook(wb,win.XLSX);
   if(request!==sequence||!identity)return;
   if(isCurrent)current=data;else previous=data;
   render();status('已讀取'+(isCurrent?'本期':'前期')+' '+data.date+'；原有雲端報表未變更。');
  }catch(err){if(request===sequence)status(err.message+' 已顯示的資料未變更。');}
 };
 $('nbReset').onclick=()=>{sequence++;current=previous=null;status('已清除本機試算。');render();};
 $('nbGoal').onchange=render;
 $('nbCopy').onclick=async()=>{try{await win.navigator.clipboard.writeText(copyText());status('群組文字已複製。');}catch{status('瀏覽器未授權複製，請改用「下載群組文字」。');}};
 $('nbDownload').onclick=()=>{
  const url=URL.createObjectURL(new Blob([copyText()],{type:'text/plain;charset=utf-8'}));
  const a=doc.createElement('a');a.href=url;a.download='北一二C_九店業績提醒_'+active.date+'.txt';a.click();win.setTimeout(()=>URL.revokeObjectURL(url),10000);
 };
 return {set(allowed,opened,snapshot,key){
  const nextIdentity=allowed?key:null;
  if(identity!==nextIdentity){identity=nextIdentity;sequence++;current=previous=null;$('nbLead').value='';status('');dates='';}
  cloud=allowed?snapshot:null;
  root.hidden=!allowed||!opened;
  const date=cloud?.cutoffDate??'';
  // A newly published snapshot must not silently keep an older imported report in view.
  if(date!==dates&&current&&date>current.date){current=null;status('已切換較新的雲端報表。');}
  dates=date;
  if(allowed&&opened)render();
  else if(!allowed){active=null;$('nbContent').replaceChildren();$('nbCopy').disabled=$('nbDownload').disabled=true;}
 }};
}
