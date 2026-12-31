/* January store rankings and manager award tiers, read from the signed-in report. */
const JanuaryStoreBoard = (() => {
  const $ = id => document.getElementById(id);
  const levels = [50, 80, 100];
  // Monthly award schedule names paired with their 01-08-03 report keys.
  const modelKeys = new Map();
  const colors = {ink:'#17343d',muted:'#52656a',red:'#a32337',pink:'#fff0f2',green:'#086345',mint:'#e0f4e9',line:'#d5e1df'};
  const number = n => Number.isFinite(n) ? n.toLocaleString('zh-TW') : '—';
  const money = n => Number.isFinite(n) ? '$' + number(n) : '—';
  const percent = (n,d) => Number.isFinite(n) && d > 0 ? (100*n/d).toFixed(1)+'%' : '—';
  const validCount = n => Number.isSafeInteger(n) && n >= 0;
  const awardLabel = flag => flag === 'N' ? 'N｜未達領獎' : flag === 'Y' ? 'Y｜可領獎' : '—｜未提供';
  const boardHeaders = ['店點','領獎提醒','排名','SD 上線／目標','SD 月達成率','實際總獎金','推估原始總獎金'];
  const boardFoot = 'SD 進度採重點系列上線台數。總獎金與領獎 Y／N 採日報全部競賽項目，最終以營管 D+30 結算為準。';
  let report, models, boardRows, imageURL, storeURL;
  function node(tag,text) {
    const element=document.createElement(tag);
    if(text!==undefined) element.textContent=text;
    return element;
  }
  function gap(actual,target,level) {
    if(!validCount(actual)||!validCount(target)||target===0) return null;
    return Math.max(0,Math.ceil(target*level/100)-actual);
  }
  function totals(row) {
    return [0,1].map(column=>{
      const values=models.map(m=>row.line[m.index]?.[column]);
      return values.every(validCount) ? values.reduce((a,b)=>a+b,0) : null;
    });
  }
  function boardValues(row) {
    const [actual,target]=totals(row);
    return [row.name||'北一二C',awardLabel(row.award),number(row.rank),number(actual)+'／'+number(target),percent(actual,target),money(row.actualBonus),money(row.projectedBonus)];
  }
  function urgency(row) { return row.award==='N'?0:row.award==='Y'?1:2; }
  function summary() {
    const stores=report.stores, no=stores.filter(s=>s.award==='N'), yes=stores.filter(s=>s.award==='Y').length;
    const unknown=stores.length-yes-no.length;
    return {count:'Y '+yes+' 店　／　N '+no.length+' 店'+(unknown?'　／　未提供 '+unknown+' 店':''),
      alert:no.length?'N｜優先追分　'+no.map(s=>s.name).join('、'):'本期日報無 N 店點'};
  }
  function renderBoard() {
    const table=node('table'), head=table.createTHead().insertRow(), body=table.createTBody();
    for(const title of boardHeaders){const th=node('th',title);th.scope='col';head.append(th);}
    for(const row of boardRows){
      const tr=body.insertRow();tr.className=row===report.region?'district':'';
      tr.setAttribute('data-award',row.award||'');
      boardValues(row).forEach((v,i)=>{
        const cell=node(i===0?'th':'td');
        if(i===0)cell.scope='row';
        if(i===1){const badge=node('strong',v);badge.className='sd-award-badge';cell.append(badge);}
        else cell.textContent=v;
        tr.append(cell);
      });
    }
    const info=summary();
    $('sdBoardGrid').replaceChildren(table);
    $('sdBoardDate').textContent='日報截至 '+report.asOf.replaceAll('-','/');
    $('sdBoardCounts').textContent=info.count;
    $('sdBoardAlert').textContent=info.alert;
    $('sdBoardFoot').textContent=boardFoot;
  }
  function currentStore() { return report.stores.find(s=>s.name===$('sdGapStore').value); }
  function byMonthlyTarget(a,b) {
    const count=n=>validCount(n)?n:-1;
    return count(b.target)-count(a.target);
  }
  function chaseRows(store,focus) {
    return models.map(m=>{
      const [actual,target]=store.line[m.index]||[];
      const gaps=levels.map(level=>gap(actual,target,level));
      const outstanding=gaps.filter(n=>n>0);
      const distance=focus==='next' ? (outstanding.length?Math.min(...outstanding):null) : gaps[levels.indexOf(Number(focus))];
      const nextLevel=focus==='next' ? levels[gaps.lastIndexOf(distance)] : Number(focus);
      return {...m,actual,target,gaps,distance,nextLevel};
    }).sort(byMonthlyTarget);
  }
  const gapText=n=>n===null?'—':n===0?'已達':'差 '+n+' 台';
  function renderChase() {
    const store=currentStore();if(!store)return;
    const rows=chaseRows(store,$('sdGapFocus').value);
    const minDistance=Math.min(...rows.map(r=>r.distance).filter(n=>n>0));
    const nearest=rows.filter(r=>r.distance===minDistance);
    $('sdChaseAward').textContent=store.name+'　'+awardLabel(store.award);
    $('sdChaseAward').setAttribute('data-award',store.award||'');
    $('sdNear').textContent=nearest.length?'最少再 '+nearest[0].distance+' 台　'+nearest.slice(0,3).map(r=>r.name+' → '+r.nextLevel+'%').join('、')+
      (nearest.length>3?'，另有 '+(nearest.length-3)+' 組同差距。':'。'):
      rows.some(r=>r.gaps[0]===null)?'有機款缺少有效目標或實績，請見下表。':'各組均已達所選級距。';
    const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of ['機款組','實績／月目標 ↓','月達成率',...levels.map(n=>n+'% 級距')]){
      const th=node('th',label);th.scope='col';head.append(th);
    }
    for(const r of rows){
      const tr=body.insertRow(),name=node('th',r.name);name.scope='row';tr.append(name);
      tr.append(node('td',number(r.actual)+'／'+number(r.target)),node('td',percent(r.actual,r.target)));
      r.gaps.forEach((n,i)=>{
        const td=node('td'),strong=node('strong',gapText(n));
        strong.className=n===1?'sd-one-away':n===0?'sd-reached':'';
        td.append(strong,node('small',money(r.amounts[i])));tr.append(td);
      });
    }
    $('sdGapGrid').replaceChildren(table);
  }
  function drawing(width,height,scale=2){
    const canvas=node('canvas');canvas.width=width*scale;canvas.height=height*scale;
    const c=canvas.getContext('2d');c.scale(scale,scale);c.textBaseline='middle';
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const text=(s,x,y,size,weight,color,max,align='left')=>{
      const family='"Noto Sans CJK TC","Microsoft JhengHei","PingFang TC",sans-serif';
      const label=String(s);
      const bold=weight>=650?'bold':'normal';
      c.font=bold+' '+size+'px '+family;
      const measured=c.measureText(label).width;
      if(measured>max)c.font=bold+' '+Math.floor(size*max/measured)+'px '+family;
      c.textAlign=align;c.fillStyle=color;c.fillText(label,x,y);
    };
    rect(0,0,width,height,'#ffffff');
    return {canvas,rect,text};
  }
  function drawBoard(){
    const {canvas,rect,text}=drawing(1920,1080),c=colors,info=summary();
    rect(0,0,1920,140,'#133d40');
    text('北一二C｜九店台獎領獎提醒',60,59,54,800,'#ffffff',1190);
    text('日報截至 '+report.asOf.replaceAll('-','/'),62,113,26,500,'#d3e8e3',750);
    text(info.count,1860,72,44,800,'#ffffff',590,'right');
    rect(40,159,1840,66,c.pink);rect(40,159,10,66,c.red);
    text(info.alert,70,192,33,750,c.red,1760);
    const start=244, headH=53, rowH=Math.min(70,Math.floor(704/boardRows.length));
    const col=[64,370,668,954,1190,1488,1850];
    const max=[270,230,108,246,215,260,320];
    rect(40,start,1840,headH,'#e9f0ef');
    boardHeaders.forEach((v,i)=>text(v,col[i],start+headH/2,25,650,c.muted,max[i],i<2?'left':'right'));
    boardRows.forEach((row,j)=>{
      const y=start+headH+j*rowH,mid=y+rowH/2,isNo=row.award==='N';
      rect(40,y,1840,rowH,row===report.region?'#e1eeec':isNo?'#fff4f5':j%2?'#f6f9f8':'#ffffff');
      rect(40,y+rowH-1,1840,1,c.line);
      if(isNo)rect(40,y,7,rowH,c.red);
      const vals=boardValues(row);
      vals.forEach((v,i)=>{
        if(i===1){
          const fg=isNo?c.red:row.award==='Y'?c.green:c.muted;
          rect(col[i],mid-21,215,42,fg);text(v,col[i]+107,mid,26,750,'#ffffff',203,'center');
        }else text(v,col[i],mid,31,i===0?750:600,c.ink,max[i],i<2?'left':'right');
      });
    });
    text(boardFoot,60,1041,23,500,c.muted,1800);
    return canvas;
  }
  function drawStore(){
    const store=currentStore(), focus=$('sdGapFocus').value, rows=chaseRows(store,focus), c=colors;
    const rowH=60, start=194, h=start+rows.length*rowH+75;
    const {canvas,rect,text}=drawing(1400,h);
    rect(0,0,1400,134,'#133d40');
    text(store.name+'｜重點 SD 追分',38,48,42,800,'#fff',960);
    text(report.asOf.replaceAll('-','/')+'　店長上線級距　｜　機款依本店月目標由高到低',40,100,22,550,'#d9ebe8',930);
    rect(1050,27,311,70,store.award==='N'?c.red:store.award==='Y'?c.green:c.muted);
    text(awardLabel(store.award),1205,63,34,800,'white',295,'center');
    const col=[40,587,755,937,1133,1343], max=[445,146,145,165,165,165];
    rect(0,134,1400,60,'#e9f0ef');
    ['機款組','實績／目標','月達成率','追 50%','追 80%','追 100%'].forEach((v,i)=>text(v,col[i],164,24,700,c.muted,max[i],i?'right':'left'));
    rows.forEach((r,i)=>{
      const y=start+i*rowH;
      if(i%2===0)rect(0,y,1400,rowH,'#f5f8f7');
      rect(36,y+rowH-1,1328,1,c.line);
      const breaks={'Google Pixel 10a/11 Pro/11 Pro XL/11 Pro Fold':['Google Pixel 10a / 11 Pro','11 Pro XL / 11 Pro Fold'],
        'Samsung S26 Ultra/Fold8 Ultra/Fold8/Flip8':['Samsung S26 Ultra / Fold8 Ultra','Fold8 / Flip8']};
      const lines=breaks[r.name];
      if(lines){
        text(lines[0],col[0],y+18,22,700,c.ink,max[0]);
        text(lines[1],col[0],y+43,21,600,c.ink,max[0]);
      }else text(r.name,col[0],y+rowH/2,24,700,c.ink,max[0]);
      text(number(r.actual)+'／'+number(r.target),col[1],y+rowH/2,25,600,c.ink,max[1],'right');
      text(percent(r.actual,r.target),col[2],y+rowH/2,24,600,c.ink,max[2],'right');
      r.gaps.forEach((n,j)=>{
        text(gapText(n),col[3+j],y+20,24,750,n===1?c.red:n===0?c.green:c.ink,max[3+j],'right');
        text(money(r.amounts[j]),col[3+j],y+44,18,550,c.muted,max[3+j],'right');
      });
    });
    text('以累計上線量計算，門檻進位至整台。金額為店長該級距每組獎金。領獎 Y／N 依日報排名，D+30 結算。',40,h-35,20,500,c.muted,1320);
    return canvas;
  }
  function forgetImage(kind){
    const link=$(kind==='board'?'sdBoardImage':'sdStoreImage');
    const url=kind==='board'?imageURL:storeURL;
    if(url)URL.revokeObjectURL(url);
    link.removeAttribute('href');link.hidden=true;
    if(kind==='board')imageURL=null;else storeURL=null;
  }
  async function download(kind) {
    if(!report)return;
    const source=report,isBoard=kind==='board',button=$(isBoard?'sdBoardDownload':'sdStoreDownload');
    const storeName=currentStore()?.name,focus=$('sdGapFocus').value;
    const status=$(isBoard?'sdBoardMessage':'sdStoreMessage');
    button.disabled=true;status.textContent='';
    try{
      await document.fonts?.ready;
      if(source!==report||(!isBoard&&(storeName!==currentStore()?.name||focus!==$('sdGapFocus').value)))return;
      const canvas=isBoard?drawBoard():drawStore();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(source!==report||(!isBoard&&(storeName!==currentStore()?.name||focus!==$('sdGapFocus').value)))return;
      if(!blob)throw Error();
      forgetImage(kind);
      const url=URL.createObjectURL(blob);
      if(isBoard)imageURL=url;else storeURL=url;
      const link=$(isBoard?'sdBoardImage':'sdStoreImage');link.href=url;link.hidden=false;
      const a=node('a');a.href=url;a.download='北一二C_'+(isBoard?'九店領獎提醒_4K':storeName+'_機款追分')+'_'+report.asOf+'.png';a.click();
    }catch{if(source===report)status.textContent='圖片建立失敗，請再按一次下載。';}
    finally{button.disabled=false;}
  }
  function bind(data,schedule){
    clear();report=data;modelKeys.clear();for(const r of schedule.rows)modelKeys.set(r.name,r.key);
    models=schedule.rows.map(r=>({name:r.name,key:modelKeys.get(r.name)||r.name,index:data.models.indexOf(modelKeys.get(r.name)),amounts:r.amounts}));
    const ordered=[...data.stores].sort((a,b)=>urgency(a)-urgency(b));
    boardRows=[...ordered,data.region];
    const storeTargets=data.stores.map(store=>({name:store.name,target:totals(store)[1]})).sort(byMonthlyTarget);
    $('sdGapStore').replaceChildren(...storeTargets.map(({name,target})=>
      new Option(name+'（'+(target===null?'目標未提供':number(target)+' 台')+'）',name)));
    $('sdGapFocus').value='next';
    $('sdGapStore').onchange=$('sdGapFocus').onchange=()=>{forgetImage('store');$('sdStoreMessage').textContent='';renderChase();};
    $('sdBoardDownload').onclick=()=>download('board');
    $('sdStoreDownload').onclick=()=>download('store');
    renderBoard();renderChase();
  }
  function clear(){
    report=null;models=null;boardRows=null;
    for(const kind of ['board','store'])forgetImage(kind);
    for(const id of ['sdBoardGrid','sdBoardDate','sdBoardCounts','sdBoardAlert','sdBoardFoot','sdGapStore','sdChaseAward','sdNear','sdGapGrid','sdBoardMessage','sdStoreMessage'])$(id).replaceChildren();
  }
  return {bind,clear,drawing,modelKey:name=>modelKeys.get(name)};
})();


;
const JanuaryPersonalChase = (() => {
  const goals = [5000, 9000];
  const $ = id => document.getElementById(id);
  const cash = v => Number.isFinite(v) ? '$' + v.toLocaleString('zh-TW') : '—';
  const gap = (p, goal) => Number.isFinite(p.projectedBonus) ? Math.max(0,goal-p.projectedBonus) : null;
  const gapLabel = v => v === null ? '—' : v === 0 ? '已達' : '差 '+cash(v);
  const rank = p => Number.isInteger(p.rank) && p.rank>0 ? p.rank : Infinity;
  const rankLabel = p => p.rank===0?'0（原表）':Number.isFinite(p.rank)?String(p.rank):'—';
  const yn = p => p.award==='N'?'N｜未達領獎':p.award==='Y'?'Y｜可領獎':'—｜未提供';
  const modeLabels = {all:'全部同仁',no:'領獎 N',first:'追 5,000 元',second:'追 9,000 元',zero:'推估 0 元'};
  let imageURL, revision=0;
  function el(tag,value) {
    const n=document.createElement(tag);
    if(value!==undefined)n.textContent=value;
    return n;
  }
  function compareRank(a,b) {
    return rank(a)-rank(b)||(b.projectedBonus??-1)-(a.projectedBonus??-1);
  }
  function goalOrder(goal) {
    return (a,b)=>gap(a,goal)-gap(b,goal)||compareRank(a,b);
  }
  function roster(people,mode) {
    switch(mode){
      case 'no': return people.filter(p=>p.award==='N').sort(compareRank);
      case 'first': return people.filter(p=>gap(p,goals[0])>0).sort(goalOrder(goals[0]));
      case 'second': return people.filter(p=>gap(p,goals[0])===0 && gap(p,goals[1])>0).sort(goalOrder(goals[1]));
      case 'zero': return people.filter(p=>p.projectedBonus===0);
      default: return [...people].sort((a,b)=>Number(b.award==='N')-Number(a.award==='N')||compareRank(a,b));
    }
  }
  function makeBadge(p) {
    const badge=el('strong',yn(p));badge.className='personal-yn';badge.setAttribute('data-award',p.award||'');return badge;
  }
  function personButton(p,label,select) {
    const btn=el('button',label);btn.type='button';btn.className='personal-link';btn.onclick=()=>select(p);return btn;
  }
  function forgetImage() {
    revision++;
    if(imageURL)URL.revokeObjectURL(imageURL);
    imageURL=null;$('personalImage').removeAttribute('href');$('personalImage').hidden=true;
    $('personalExportStatus').textContent='';
  }
  function renderList(people,shown,report,select) {
    forgetImage();
    const cards=[];
    for(const [mode,title] of [['no','N 優先追排名'],['first','最接近 5,000 元'],['second','最接近 9,000 元']]){
      const group=roster(people,mode),card=el('article');card.className='personal-card '+mode;
      card.append(el('h3',title));
      for(const p of group.slice(0,3)){
        const line=el('div');line.className='personal-pick';
        line.append(personButton(p,p.store+' '+p.name,select),makeBadge(p));
        const note=mode==='no'?'排名 '+rankLabel(p)+' ／ 推估 '+cash(p.projectedBonus):gapLabel(gap(p,mode==='first'?goals[0]:goals[1]));
        line.append(el('small',note));card.append(line);
      }
      if(!group.length)card.append(el('p','本店點範圍無此名單'));
      cards.push(card);
    }
    $('personalCards').replaceChildren(...cards);
    const headers=['同仁','店點','領獎 Y／N','距 5,000 元','距 9,000 元','推估原始總獎金','排名','實際總獎金','職務'];
    const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of headers){const th=el('th',label);th.scope='col';head.append(th);}
    for(const p of shown){
      const tr=body.insertRow();tr.setAttribute('data-award',p.award||'');
      const name=el('th');name.scope='row';name.append(personButton(p,p.name,select));
      const status=el('td');status.append(makeBadge(p));
      tr.append(name,el('td',p.store),status);
      for(const goal of goals){const value=gap(p,goal),td=el('td',gapLabel(value));td.className=value===0?'personal-met':'personal-gap';tr.append(td);}
      tr.append(el('td',cash(p.projectedBonus)),el('td',rankLabel(p)),el('td',cash(p.actualBonus)),el('td',p.job));
    }
    $('sdAwards').replaceChildren(shown.length?table:el('p','此篩選沒有符合的同仁。'));
    const total=people.length, yes=people.filter(p=>p.award==='Y').length,no=people.filter(p=>p.award==='N').length;
    $('sdAwardCount').textContent='共 '+total+' 人　｜　Y '+yes+' 人　／　N '+no+' 人　｜　推估達 5,000 元 '+people.filter(p=>gap(p,5000)===0).length+' 人，達 9,000 元 '+people.filter(p=>gap(p,9000)===0).length+' 人';
    $('personalExport').disabled=!shown.length;
    $('personalExport').onclick=()=>download(shown,report.asOf,$('sdStoreFilter').value||'全區',$('personalFocus').value);
  }
  function modelOptions(report,p,schedule,need) {
    const store=report.stores.find(s=>s.name===p.store);
    const options=[];
    for(const r of schedule.rows){
      const index=report.models.indexOf(JanuaryStoreBoard.modelKey(r.name));
      if(index<0)continue;
      const [a,t]=store?.line[index]||[];
      const [low,mid,high,device]=r.amounts;
      const usable=Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(t)&&t>0;
      const nextTier=usable?((a+1)>=2*t?2:2*(a+1)>=t?1:0):null;
      function add(kind,unit,qty,basis) {
        if(!Number.isFinite(unit)||unit<=0)return;
        options.push({name:r.name,kind,unit,history:Number.isFinite(qty)?qty:null,basis,
          count:Math.ceil(need/unit)});
      }
      if(usable)add('上線',[low,mid,high][nextTier],p.line[index]?.[0],
        '店 '+a+'／'+t+' 台 → 再 1 門適用 '+['未滿 50%','50%～未滿 200%','200% 以上'][nextTier]);
      add('空機',device,p.device[index]?.[0],'依空機每台獎金');
    }
    options.sort((a,b)=>a.count-b.count||Number(b.history>0)-Number(a.history>0)||b.unit-a.unit||(b.history??-1)-(a.history??-1));
    return [...options.filter(o=>o.kind==='上線').slice(0,2),...options.filter(o=>o.kind==='空機').slice(0,1)];
  }
  function renderPlan(report,p,schedule) {
    const box=$('personalPlan');
    if(!p){box.replaceChildren();return;}
    const title=el('h3',p.store+' '+p.name+'｜個人追分');title.append(makeBadge(p));box.replaceChildren(title);
    const first=gap(p,goals[0]),second=gap(p,goals[1]);
    box.append(el('p','日報推估 '+cash(p.projectedBonus)+'　｜　5,000 元 '+gapLabel(first)+'　｜　9,000 元 '+gapLabel(second)));
    if(first===null || second===0){
      box.append(el('p',first===null?'原表未提供個人推估金額。':p.award==='N'?'兩檻皆達，日報仍列 N，優先追蹤排名。':'兩檻皆達，持續追蹤日報排名與 Y／N。'));return;
    }
    const need=first||second, goal=first?goals[0]:goals[1],options=modelOptions(report,p,schedule,need);
    if(!options.length){box.append(el('p','本店缺少可比對的機款獎勵資料。'));return;}
    box.append(el('h4','主攻機款｜追 '+cash(goal)+'，差 '+cash(need)));
    const list=el('ul');list.className='personal-models';
    for(const o of options){
      const item=el('li'),measure=o.kind==='空機'?'台':'門';
      item.append(el('strong',o.kind+'｜'+o.name),el('b','約 '+o.count+' '+measure+' × '+cash(o.unit)),el('small',o.basis+'。個人已做 '+(o.history??'—')+' '+measure+'。'));list.append(item);
    }
    box.append(list,el('p','台數以差額除以參考單價後進位。上線採本店新增一門後的級距，空機按每台計。試算固定此單價，日報更新時再核對推估金額與排名。'));
  }
  async function download(records,asOf,scope,mode) {
    const button=$('personalExport');button.disabled=true;const version=revision;
    try{
      await document.fonts?.ready;
      if(version!==revision)return;
      const width=1460,rowH=52,top=172,height=top+records.length*rowH+65;
      const {canvas,rect,text}=JanuaryStoreBoard.drawing(width,height,2);
      rect(0,0,width,118,'#133d40');
      text(scope+'｜個人台獎追分',35,38,38,700,'white',940);
      text('北一二C　'+asOf.replaceAll('-','/')+'　／　'+(modeLabels[mode]||modeLabels.all)+'　'+records.length+' 人',36,87,22,500,'#e2f2ed',1120);
      const cols=[35,231,430,651,841,1042,1232,1420],limit=[172,185,140,98,162,172,169,170];
      const headings=['店點','同仁','領獎 Y／N','排名','實際總獎金','推估原始總獎金','距 5,000 元','距 9,000 元'];
      rect(0,118,width,54,'#e8f1ef');
      headings.forEach((v,i)=>text(v,cols[i],145,21,700,'#3c595b',limit[i],i<3?'left':'right'));
      records.forEach((p,j)=>{
        const y=top+j*rowH,mid=y+rowH/2;
        rect(0,y,width,rowH,p.award==='N'?'#fff0f2':j%2?'#f3f7f6':'white');
        rect(0,y+rowH-1,width,1,'#cfdeda');
        const vals=[p.store,p.name,yn(p),rankLabel(p),cash(p.actualBonus),cash(p.projectedBonus),gapLabel(gap(p,5000)),gapLabel(gap(p,9000))];
        vals.forEach((v,i)=>{
          if(i===2){const color=p.award==='N'?'#a32337':p.award==='Y'?'#086345':'#52656a';rect(cols[i],mid-17,136,34,color);text(v,cols[i]+68,mid,19,700,'white',127,'center');}
          else text(v,cols[i],mid,23,i===1||i>=6?700:500,'#17343d',limit[i],i<2?'left':'right');
        });
      });
      text('差額依個人日報推估原始總獎金。領獎 Y／N 及排名依日報，最終以營管 D+30 結算為準。',35,height-32,19,500,'#52656a',1380);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(version!==revision)return;
      if(!blob)throw Error();
      if(imageURL)URL.revokeObjectURL(imageURL);imageURL=URL.createObjectURL(blob);
      const link=$('personalImage');link.href=imageURL;link.hidden=false;
      const a=el('a');a.href=imageURL;a.download='北一二C_'+scope+'_個人台獎_'+(modeLabels[mode]||modeLabels.all)+'_'+asOf+'.png';a.click();
    }catch{if(version===revision)$('personalExportStatus').textContent='圖片建立失敗，請再試一次。';}
    finally{if(version===revision)button.disabled=false;}
  }
  function clear(){
    forgetImage();$('personalCards').replaceChildren();$('personalPlan').replaceChildren();$('personalExport').onclick=null;
  }
  return {roster,renderList,renderPlan,clear};
})();


;
/* January store award planner. Only the signed-in report supplies amounts and targets. */
(function(root){
  'use strict';
  const cuts=[50,80,100,120,200], target=9000, upperTarget=11000;
  const districtCuts=[80,90,100,120,200], a57Key='A57';
  const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000;
  const money=n=>Number.isFinite(n)&&n>=0;
  // Use the published projection for both modes. Changing the deadline or
  // entering a tentative order must not move the goal for the current report.
  function targetFor(projected){
    if(!money(projected))return null;
    return projected>target?upperTarget:target;
  }
  function tier(x,g,d,levels=cuts){
    return levels.reduce((k,c)=>k+Number(x*3100>=g*d*c),0);
  }
  function linePay(r,n,day){return r.prices[tier(n,r.goal,day,r.levels)-1]||0;}
  function pay(r,n,u,day){
    return linePay(r,n,day)+Math.round(u*31/day)*r.prices[5];
  }
  function prepare(report,store,schedule,keyOf,district=false){
    const last=Number(report.asOf?.slice(-2));
    if(report.period!=='2027-01'||!/^2027-01-(0[1-9]|[12]\d|3[01])$/.test(report.asOf))
      throw Error('請重讀 1 月店點日報。');
    if(!store||![store.actualBonus,store.projectedBonus].every(money))
      throw Error('缺少'+(district?'督導區':'店點')+'獎金，請核對 01-08-03 店點日報。');
    const levels=district?districtCuts:cuts;
    if(schedule.tiers&&schedule.tiers.map(v=>parseInt(String(v).match(/\d+/)?.[0])).join()!==levels.join())
      throw Error('角色獎勵級距不符，請核對 1 月辦法。');
    const sd=new Map(schedule.rows.map(row=>[row.key||keyOf(row.name),row]));
    const others=schedule.otherAmounts||{};
    const keys=new Set(report.models);
    if(sd.size!==21||keys.size!==report.models.length||[...sd.keys()].some(k=>!keys.has(k))||
        Object.keys(others).length!==28||Object.keys(others).some(k=>!keys.has(k)||sd.has(k)))
      throw Error('機款或級距資料不完整，請重新整理登入後再試。');
    const rows=report.models.map((key,i)=>{
      const rule=sd.get(key),prices=rule?.amounts||others[key];
      const [sold,goal]=store.line?.[i]||[],units=store.device?.[i]?.[0];
      if(!Array.isArray(prices)||prices.length!==6||!prices.every(money)||!count(sold)||
         !count(units)||!count(goal)||!goal)throw Error(key+' 缺少有效台數、月目標或獎勵級距，請核對日報。');
      return {key,prices,sold,goal,units,levels,sd:!!rule,name:rule?.name||key};
    });
    const raw=d=>rows.reduce((a,r)=>a+pay(r,r.sold,r.units,d),0);
    const actualDiff=store.actualBonus-raw(31),projectedDiff=store.projectedBonus-raw(last);
    if(actualDiff!==0||projectedDiff!==0)
      throw Error('日報總獎金和級距重算結果不同，請核對報表再派工。實績差 '+actualDiff+' 元，推估差 '+projectedDiff+' 元。');
    return {last,rows,store};
  }
  function a57Status(data,day,mode,planned=0){
    const r=data.rows.find(r=>r.key===a57Key);
    if(!r||!count(planned))return null;
    const d=mode==='actual'?31:day,{sold,goal,levels}=r;
    const first=levels.find(c=>sold*3100<goal*d*c);
    const need=first?Math.ceil(goal*d*first/3100)-sold:0;
    const level=need?levels[tier(sold+need,goal,d,levels)-1]:null;
    return {sold,goal,planned,level,need,remaining:Math.max(0,need-planned),
      gain:linePay(r,sold+need,d)-linePay(r,sold,d)};
  }

  // One option per reachable tier, including skipping the group. Keep only
  // non-dominated states. Minimum extra activations first, then highest award.
  function choose(groups,need){
    let states=[{qty:0,gain:0,choices:[]}];
    if(need<=0)return states[0];
    for(const group of groups){
      const best=new Map();
      for(const state of states){
        for(const opt of group){
          const qty=state.qty+opt.qty,gain=state.gain+opt.gain;
          if(best.has(qty)&&best.get(qty).gain>=gain)continue;
          best.set(qty,{qty,gain,choices:opt.qty?[...state.choices,opt]:state.choices});
        }
      }
      states=[];
      for(const s of [...best.values()].sort((a,b)=>a.qty-b.qty)){
        if(states.length&&s.gain<=states[states.length-1].gain)continue;
        states.push(s);
        if(s.gain>=need)break;
      }
    }
    return states[states.length-1];
  }
  function solve(data,day,mode,edits=new Map(),assigned=null){
    if(!Number.isInteger(day)||day<data.last||day>31||!['actual','projected'].includes(mode))throw Error('請確認目標日期。');
    const target=targetFor(data.store.projectedBonus);
    if(target===null)throw Error('請確認日報推估原始總獎金。');
    const d=mode==='actual'?31:day;
    let fixed=0,baseline=0,manualLine=0,manualDevice=0;
    const byKey=new Map(),groups=[];
    for(const r of data.rows){
      const e=(r.sd&&edits.get(r.key))||{};
      const l=e.line??0,u=e.device??0;
      if(!count(l)||!count(u)||l>999||u>999)throw Error('請填入 0 至 999 的整數台數。');
      const start=r.sold+l,units=r.units+u;
      manualLine+=l;manualDevice+=u;
      const base=pay(r,r.sold,r.units,d),scheduled=pay(r,start,units,d);
      baseline+=base;fixed+=scheduled;
      byKey.set(r.key,{r,start,units,base,scheduled,l,u});
      if(!r.sd||e.skip)continue;
      const options=[{qty:0,gain:0}];
      for(const c of cuts){
        const n=Math.ceil(r.goal*d*c/3100);
        if(n<=start)continue;
        const gain=pay(r,n,units,d)-scheduled;
        if(gain>options[options.length-1].gain)options.push({key:r.key,qty:n-start,gain});
      }
      if(options.length>1)groups.push(options);
    }
    let pick;
    if(assigned){
      if(mode!=='projected'||edits.size||!Array.isArray(assigned)||
         assigned.some(x=>!byKey.get(x.key)?.r.sd||!count(x.qty))||
         new Set(assigned.map(x=>x.key)).size!==assigned.length)throw Error('請重新開啟九店派工。');
      pick={choices:assigned,qty:assigned.reduce((s,x)=>s+x.qty,0)};
    }else pick=choose(groups,target-fixed);
    const added=new Map(pick.choices.map(o=>[o.key,o.qty]));
    const details=[],steps=[];
    let actual=0,projected=0;
    for(const {r,start,units,base,scheduled,l,u} of byKey.values()){
      const qty=added.get(r.key)||0,end=start+qty;
      actual+=pay(r,end,units,31);projected+=pay(r,end,units,day);
      if(!(qty||l||u))continue;
      const gain=pay(r,end,units,d)-scheduled;
      details.push({...r,qty,l,u,end,gain,manualGain:scheduled-base,cut:cuts[tier(end,r.goal,d)-1]||0});
      let from=start;
      while(from<end){
        const threshold=cuts.find(c=>c*r.goal*d>from*3100);
        const next=threshold?Math.min(end,Math.ceil(threshold*r.goal*d/3100)):end;
        steps.push({key:r.key,name:r.name,qty:next-from,gain:linePay(r,next,d)-linePay(r,from,d),from,end:next});
        from=next;
      }
    }
    // Rank first attainable milestones without putting a later tier before an earlier one.
    const first=[];
    while(steps.length){
      const seen=new Set();
      let best=-1;
      steps.forEach((s,i)=>{
        if(seen.has(s.key))return;
        seen.add(s.key);
        if(best<0||s.gain*steps[best].qty>steps[best].gain*s.qty)best=i;
      });
      first.push(...steps.splice(best,1));
    }
    const order=new Map();
    first.forEach((s,i)=>{if(!order.has(s.key))order.set(s.key,i);});
    details.sort((a,b)=>(order.get(a.key)??999)-(order.get(b.key)??999));
    const amount=mode==='actual'?actual:projected;
    return {target,baseline,fixed,day,mode,actual,projected,manualLine,manualDevice,details,steps:first,
      qty:pick.qty,amount,gain:amount-fixed,short:Math.max(0,target-amount),need:Math.max(0,target-fixed)};
  }
  const api={target,upperTarget,targetFor,tier,choose,prepare,solve,a57Key,a57Status,pay,linePay};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.JanuaryTarget=api;
})(globalThis);


;
/* Admin-only view. Planning inputs are discarded when a report is bound or on logout. */
(function(root){
  'use strict';
  const $=id=>document.getElementById('goal'+id);
  const C=root.JanuaryTarget;
  const fmt=n=>n.toLocaleString('zh-TW');
  const cash=n=>'$'+fmt(n);
  const gap=n=>n>0?'差 '+cash(n):'已達金額';
  const node=(tag,txt,cls)=>{
    const el=document.createElement(tag);
    if(txt!==undefined)el.textContent=txt;
    if(cls)el.className=cls;
    return el;
  };
  const shortName=r=>r.name.replace('Google Pixel 10a/11 Pro/11 Pro XL/11 Pro Fold','Pixel 10a／11 Pro／11 Pro XL／11 Pro Fold')
    .replace('vivo V80/vivo V80 Lite','vivo V80／V80 Lite').replaceAll('/','／').replace(' & ','／');
  let report=null,schedule=null,keyOf=null,data=null,fields=[],drafts=new Map(),copyText='',version=0;
  function resetResult(){
    version++;copyText='';
    for(const k of ['Warn','Outcome','List','Order','Message','Custom'])$(k).replaceChildren();
    $('Steps').hidden=true;$('Copy').disabled=true;
    $('Text').hidden=true;$('Text').value='';
  }
  function clear(){
    resetResult();
    for(const k of ['Store','Date','Source','Inputs','Info'])$(k).replaceChildren();
    $('Adjust').open=false;$('Adjust').hidden=true;$('Steps').open=false;
    $('Basis').value='actual';
    $('Title').textContent='店點追分試算';
    report=null;schedule=null;keyOf=null;data=null;drafts.clear();fields=[];
  }
  function values(){
    const edits=new Map();
    for(const f of fields){
      const read=input=>{
        if(input.validity?.badInput||!/^\d{0,3}$/.test(input.value))throw Error('「'+f.r.name+'」請填入 0 至 999 的整數台數。');
        return Number(input.value);
      };
      const e={line:read(f.line),device:read(f.device),skip:f.skip.checked};
      if(e.line||e.device||e.skip)edits.set(f.r.key,e);
    }
    return edits;
  }
  function makeInputs(joint){
    const saved=joint?null:drafts.get(data.store.name);
    const nodes=[];
    const heading=node('div',undefined,'goal-input-row goal-input-labels');
    for(const txt of ['重點 SD 機款','專案','空機','不再推薦'])heading.append(node('span',txt));
    nodes.push(heading);
    fields=data.rows.filter(r=>r.sd).map(r=>{
      const box=node('div',undefined,'goal-input-row');
      box.append(node('span',shortName(r)));
      const f={r},e=saved?.get(r.key)||{};
      for(const [k,label] of [['line','專案'],['device','空機'],['skip','不再推薦']]){
        const input=node('input');
        input.setAttribute('aria-label',r.name+' '+label);
        if(k==='skip'){
          input.type='checkbox';input.checked=!!e.skip;input.onchange=()=>update();
        }else{
          input.type='number';input.min='0';input.max='999';input.step='1';
          input.inputMode='numeric';input.placeholder='0';input.value=e[k]?String(e[k]):'';
          input.oninput=()=>update();
        }
        f[k]=input;box.append(input);
      }
      nodes.push(box);return f;
    });
    $('Inputs').replaceChildren(...nodes);
  }
  function selectStore(joint=null){
    resetResult();data=null;fields=[];
    $('Info').replaceChildren();$('Inputs').replaceChildren();$('Adjust').hidden=true;
    const s=report?.stores.find(x=>x.name===$('Store').value);
    if(!s)return;
    const badge=node('span',s.award==='Y'?'Y 可領獎':s.award==='N'?'N 未領獎':'資格未提供','goal-badge');
    badge.dataset.yn=s.award;
    const badgeValue=v=>Number.isFinite(v)?cash(v):'—';
    const target=C.targetFor(s.projectedBonus);
    $('Title').textContent=s.name+'｜目標 '+badgeValue(target);
    $('Info').append(badge,node('span',Number.isFinite(s.rank)?'排名 '+fmt(s.rank):'排名未提供'),
      node('span','日報實績 '+badgeValue(s.actualBonus)),node('span','日報推估 '+badgeValue(s.projectedBonus)),
      node('strong',target===null?'缺推估金額':'推估'+gap(target-s.projectedBonus)));
    try{
      data=C.prepare(report,s,schedule,keyOf);
      if(data.last===31){
        $('Outcome').append(node('strong','1 月已結束，實績'+gap(target-s.actualBonus)+'。請以最終結算為準。'));
        showA57(null);
        return;
      }
      makeInputs(joint);$('Adjust').hidden=false;update(joint);
    }catch(e){$('Warn').textContent=e.message;}
  }
  function metric(label,value,sub){
    const div=node('div');
    div.append(node('span',label),node('strong',value),node('small',sub));
    return div;
  }
  function showA57(plan,edits){
    const key='A57',entry=plan?.details.find(z=>z.key===key);
    const manual=entry?.l||0,auto=entry?.qty||0,skip=edits?.get(key)?.skip;
    const a=C.a57Status?.(data,plan?.day??31,plan?.mode??'actual',manual+auto);
    if(!a){
      const hint='A57待核對，請重新整理並確認日報。';
      $('Outcome').append(node('div',hint,'goal-a57'));
      return [hint];
    }
    const title='A57｜上線 '+a.sold+'／月目標 '+a.goal+' 台';
    const group='A57 獨立計算，不併 S26、Fold8 或 Flip8。';
    const lines=[title];
    if(plan){
      const basis=plan.mode==='actual'?'實績':'1/'+plan.day+' 推估';
      lines.push(a.level?basis+' '+a.level+'% 級｜需增 '+a.need+' 台（跨級 +'+cash(a.gain)+'）':basis+'已達最高級距');
      const counted='已計自填 '+manual+' 台、主攻 '+auto+' 台';
      const rest=skip?'已排除推薦':a.remaining?'可另追 '+a.remaining+' 台（不列入合計）':'無須另補';
      lines.push(counted+'｜'+rest);
    }
    lines.push(group);
    const panel=node('div',undefined,'goal-a57');
    lines.forEach((line,i)=>panel.append(node(!i?'strong':i===lines.length-1?'small':'span',line)));
    $('Outcome').append(panel);
    return lines;
  }
  function update(joint=null){
    resetResult();
    if(!data||data.last===31)return;
    try{
      const e=values(),s=data.store;
      if(!joint)drafts.set(s.name,e);
      const r=C.solve(data,Number($('Date').value),$('Basis').value,e,joint);
      const act=r.mode==='actual',which=act?'實績':'推估',date='1/'+r.day;
      const days=r.day-data.last,planned=r.manualLine+r.manualDevice;
      const skipped=[...e.values()].filter(x=>x.skip).length;
      $('Custom').textContent='已填專案 '+r.manualLine+' 台、空機 '+r.manualDevice+' 台，排除 '+skipped+' 組';
      $('Adjust').querySelector('summary').textContent='調整預計成交、空機與缺貨機款'+(e.size?'（已調整 '+e.size+' 組）':'');
      const box=node('div',undefined,'goal-summary');
      box.append(metric(act?'目前實績':date+' 無新增推估',cash(r.baseline),gap(r.target-r.baseline)),
        metric(r.short?'可補專案上線':planned?'另補專案上線':'需補專案上線',r.qty+' 台',
          r.qty?'共 '+days+' 天，日均 '+Number((r.qty/days).toFixed(1))+' 台':'無須再補專案'),
        metric('完成後'+which,cash(r.amount),r.short?'仍差 '+cash(r.short):'達標餘額 '+cash(r.amount-r.target)));
      const status=node('p','完成後原始實績 '+cash(r.actual)+'　／　'+date+' 推估 '+cash(r.projected),'goal-totals');
      if(joint){
        const note=node('div',undefined,'goal-first');
        const single=node('button','改看單店試算');single.type='button';single.onclick=()=>selectStore();
        note.append(node('strong','九店派工已含督導區任務'),node('span','調整日期、方式或機款後，會改算單店目標。'),single);
        $('Outcome').append(note);
      }
      $('Outcome').append(box,status);
      if(planned)$('Outcome').append(node('p','另含自填專案 '+r.manualLine+' 台、空機 '+r.manualDevice+' 台。計入後'+which+' '+cash(r.fixed)+'，'+gap(r.need)+'。'));
      if(r.short){
        $('Warn').textContent='可推薦機款加到最高級距後仍差 '+cash(r.short)+'，請調整缺貨選項或填入可確認的空機成交。';
      }else if(!r.qty){
        $('Outcome').append(node('p',(planned?'計入自填成交後已達標':'依此條件已達標')+'，不用再補台數。','goal-good'));
      }
      const a57=showA57(r,e);
      $('Outcome').append(node('p','金額達標不保證領獎。Y／N 依日報排名，店長須進入前 80%，實領另計權重。','goal-legal'));
      const list=$('List'),top=r.steps[0];
      if(top){
        const tip=node('div',undefined,'goal-first');
        tip.append(node('strong',(joint&&!top.gain?'支援全區 ':'優先補 ')+shortName(top)+' '+top.qty+' 台'),
          node('span','累計 '+top.from+' → '+top.end+' 台，'+which+'增加 '+cash(top.gain)));
        list.append(tip);
        const head=node('div',undefined,'goal-list-head');
        head.append(node('h3','主攻機款 · '+r.details.filter(z=>z.qty).length+' 組'),node('span','合計 +'+cash(r.gain)));
        list.append(head,node('p','優先補的台數已包含在下方總數。每組增額採跨級差額。','goal-legal'));
        const container=node('div',undefined,'goal-lines');
        for(const z of r.details.filter(x=>x.qty)){
          const item=node('div',undefined,'goal-line');
          const desc=node('div');
          desc.append(node('strong',shortName(z)),node('small','日報 '+z.sold+'／目標 '+z.goal+
            (z.l?' · 已填 '+z.l:'')+' → 累計 '+z.end+' 台 · '+(z.cut?which+'達 '+z.cut+'% 級':'未跨店獎門檻')));
          const amount=node('div');
          amount.append(node('strong','+'+z.qty+' 台'),node('small','+'+cash(z.gain)));
          const exclude=node('button','缺貨');
          exclude.type='button';exclude.setAttribute('aria-label',z.name+' 缺貨，改推其他機款');
          exclude.onclick=()=>{fields.find(f=>f.r.key===z.key).skip.checked=true;update();};
          item.append(desc,amount,exclude);container.append(item);
        }
        list.append(container);
        $('Order').replaceChildren(...r.steps.map(o=>node('li',shortName(o)+'　+'+o.qty+' 台（'+o.from+' → '+o.end+'）　+'+cash(o.gain))));
        $('Steps').hidden=false;
      }
      if(skipped){
        const line=node('div',undefined,'goal-skip');
        line.append(node('span','不再推薦'));
        for(const f of fields.filter(f=>f.skip.checked)){
          const restore=node('button','恢復 '+shortName(f.r));restore.type='button';
          restore.onclick=()=>{f.skip.checked=false;update();};line.append(restore);
        }
        list.append(line);
      }
      const text=['【'+s.name+'｜台獎追分】','日報截至 1/'+data.last+'，領獎 '+(s.award||'—')+'，實績 '+cash(s.actualBonus)+'，推估 '+cash(s.projectedBonus),
        '目標 '+date+' 前（含當日）'+which+' '+cash(r.target)];
      if(joint)text.push('以下已含督導區派工。');
      if(planned){
        text.push('自填新增量（已列入試算）');
        for(const z of r.details.filter(x=>x.l||x.u))text.push('・'+shortName(z)+' '+[z.l?'專案 '+z.l+' 台':'',z.u?'空機 '+z.u+' 台':''].filter(Boolean).join('、'));
      }
      text.push(r.qty?'另補專案 '+r.qty+' 台，依序主攻':r.short?'已無可補的指定機款':'金額已達標，請持續追蹤排名');
      for(const z of r.details.filter(x=>x.qty))text.push('・'+shortName(z)+' +'+z.qty+' 台');
      text.push(...a57);
      text.push('完成後實績 '+cash(r.actual)+'，'+date+' 推估 '+cash(r.projected)+(r.short?'，仍差 '+cash(r.short):''),
        '以上為未加權試算，領獎仍依排名與結算。');
      copyText=text.join('\n');$('Copy').disabled=false;
    }catch(e){$('Warn').textContent=e.message;}
  }
  async function copy(){
    const current=version,txt=copyText;if(!txt)return;
    try{await navigator.clipboard.writeText(txt);if(version===current)$('Message').textContent='已複製本店追分提醒。';}
    catch{
      if(version!==current)return;
      $('Message').textContent='請選取下方文字複製。';
      const t=$('Text');t.value=txt;t.hidden=false;t.focus();t.select();
    }
  }
  function bind(latest,manager,lookup,requested){
    try{
      const previous=$('Store').value||requested,mode=$('Basis').value,day=Number($('Date').value);
      clear();report=latest;schedule=manager;keyOf=lookup;
      const last=Number(latest.asOf.slice(-2));
      const stores=[...report.stores].sort((a,b)=>Number(b.award==='N')-Number(a.award==='N')||a.actualBonus-b.actualBonus);
      $('Store').replaceChildren(...stores.map(s=>new Option(s.name+' · '+(s.award||'—'),s.name)));
      $('Store').value=stores.some(x=>x.name===previous)?previous:stores[0].name;
      $('Basis').value=mode==='projected'?mode:'actual';
      const dates=[];
      for(let i=Math.min(31,last+1);i<=31;i++)dates.push(new Option('1/'+i,String(i)));
      $('Date').replaceChildren(...dates);
      $('Date').value=String(day>last?day:last<26?26:31);
      $('Source').textContent='01-08-03 店點日報 · 截至 '+latest.asOf.replaceAll('-','/')+' · '+stores.length+' 店';
      $('Store').onchange=()=>selectStore();$('Basis').onchange=$('Date').onchange=()=>update();
      $('Clear').onclick=()=>{drafts.delete($('Store').value);selectStore();};
      $('Copy').onclick=copy;
      selectStore();
    }catch{
      resetResult();$('Warn').textContent='追分試算暫時無法載入，請重讀已發布的 1 月店點日報。';
    }
  }
  root.JanuaryTargetUI={bind,clear,showJoint:items=>selectStore(items)};
})(window);


;
/* January supervisor award. Always use the region row, never the sum of store bonuses.
   The report and all price tables come from the existing signed-in response. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const C=node?require('./january-target.js'):root.JanuaryTarget;
  const A=C.a57Key;
  const total=q=>Object.values(q).reduce((a,b)=>a+b,0);
  const floorPay=raw=>Math.floor(raw*9/10);
  function quote(data,day,counts={}){
    return data.rows.reduce((sum,r)=>sum+C.pay(r,r.sold+(counts[r.key]||0),r.units,day),0);
  }
  function fromPlan(p){
    const units=Object.fromEntries(p.details.filter(z=>z.qty+z.l).map(z=>[z.key,z.qty+z.l]));
    return {units,qty:total(units),after:p.projected};
  }
  function sumUnits(stores){
    const all={};
    for(const s of stores)for(const [key,n] of Object.entries(s.units))all[key]=(all[key]||0)+n;
    return all;
  }
  // Compare alternate ways to meet the same store targets while contributing to
  // the region's A57 group. Only whole tiers change the award at a store.
  function alternatives(entries,day,minA){
    let states=new Map([[0,{list:[],qty:0,coverage:0,award:0}]]);
    for(const {data,base} of entries){
      const r=data.rows.find(z=>z.key===A), initial=base.units[A]||0;
      const options=[base];
      if(minA>initial){
        const steps=new Set(r.levels.map(t=>Math.ceil(r.goal*day*t/3100)-r.sold));
        for(const n of steps){
          if(n<=initial||n>minA||n>999)continue;
          const p=C.solve(data,day,'projected',new Map([[A,{line:n,skip:true}]]));
          if(!p.short)options.push(fromPlan(p));
        }
      }
      const next=new Map();
      for(const [a,s] of states)for(const opt of options){
        const count=a+(opt.units[A]||0),qty=s.qty+opt.qty;
        const old=next.get(count),coverage=s.coverage+Number(!!opt.units[A]),award=s.award+opt.after;
        if(old&&(old.qty<qty||old.qty===qty&&(old.coverage>coverage||
            old.coverage===coverage&&old.award>=award)))continue;
        next.set(count,{list:[...s.list,opt],qty,coverage,award});
      }
      states=next;
    }
    return [...states.values()];
  }
  // Additional district-only activations are considered after all store orders.
  function complete(region,day,choice,rawGoal,minA){
    const units=sumUnits(choice.list),extra={};
    const top=Math.max(0,minA-(units[A]||0));
    if(top){extra[A]=top;units[A]=minA;}
    const subtotal=quote(region,day,units);
    if(subtotal<rawGoal){
      const groups=[];
      for(const r of region.rows.filter(r=>r.sd)){
        const start=r.sold+(units[r.key]||0),options=[{qty:0,gain:0}];
        for(const cut of r.levels){
          const n=Math.ceil(r.goal*day*cut/3100);
          if(n<=start)continue;
          const gain=C.linePay(r,n,day)-C.linePay(r,start,day);
          if(gain>options.at(-1).gain)options.push({key:r.key,qty:n-start,gain});
        }
        if(options.length>1)groups.push(options);
      }
      for(const x of C.choose(groups,rawGoal-subtotal).choices){
        extra[x.key]=(extra[x.key]||0)+x.qty;
        units[x.key]=(units[x.key]||0)+x.qty;
      }
    }
    const after=quote(region,day,units);
    return {...choice,extra,units,after,qty:total(units),short:Math.max(0,rawGoal-after)};
  }
  // Keep each extra activation in exactly one store. Prefer the next reachable
  // local award per unit, then a store with fewer extra tasks. Input order is N first.
  function allocate(entries,best,day){
    const stores=best.list.map((p,i)=>({data:entries[i].data,units:{...p.units},extra:{},added:0}));
    for(const [key,qty] of Object.entries(best.extra)){
      let rest=qty;
      while(rest){
        let pick;
        for(const s of stores){
          const r=s.data.rows.find(z=>z.key===key),start=r.sold+(s.units[key]||0);
          const n=r.levels.map(c=>Math.ceil(r.goal*day*c/3100)).find(n=>n>start);
          const need=n?n-start:Infinity;
          const gain=n&&need<=rest?(C.linePay(r,n,day)-C.linePay(r,start,day))/need:0;
          const load=s.added+(s.units[key]||0);
          if(!pick||gain>pick.gain||gain===pick.gain&&(load<pick.load||load===pick.load&&need<pick.need))
            pick={s,need,gain,load};
        }
        const {s,need,gain}=pick,n=gain>0?need:Math.max(1,Math.floor(rest/stores.length));
        s.units[key]=(s.units[key]||0)+n;s.extra[key]=(s.extra[key]||0)+n;s.added+=n;rest-=n;
      }
    }
    return stores;
  }
  function plan(report,schedule,keyOf,day,entries,goal=10000,focus=true){
    if(![9000,10000].includes(goal)||!Number.isInteger(day)||day<Number(report.asOf.slice(-2))||day>31)
      throw Error('請確認督導目標或日期。');
    if(!schedule?.otherAmounts)throw Error('請重新登入讀取完整督導級距。');
    if(entries.length!==9||entries.some(x=>!x.data||!x.plan||x.plan.short)||new Set(entries.map(x=>x.data.store.name)).size!==9)
      throw Error('請先核對九店日報與各店目標。');
    const region=C.prepare(report,report.region,schedule,keyOf,true);
    const shops=entries.map(e=>({data:e.data,base:fromPlan(e.plan)}));
    for(const [i,r] of region.rows.entries()){
      if(shops.reduce((a,e)=>a+e.data.rows[i].sold,0)!==r.sold||
          shops.reduce((a,e)=>a+e.data.rows[i].units,0)!==r.units)
        throw Error(r.key+' 九店台數與督導區日報不符，請核對。');
    }
    const a=region.rows.find(r=>r.key===A&&r.sd);
    if(!a)throw Error('日報缺少 A57。');
    const to100=Math.max(0,Math.ceil(a.goal*day/31)-a.sold);
    const minA=focus?to100:0,rawGoal=Math.ceil(goal*10/9);
    const options=alternatives(shops,day,minA).map(s=>complete(region,day,s,rawGoal,minA));
    options.sort((l,r)=>l.short-r.short||l.qty-r.qty||r.after-l.after||r.coverage-l.coverage||r.award-l.award);
    const best=options[0],stores=allocate(shops,best,day),units=sumUnits(stores);
    const after=quote(region,day,units);
    if(after!==best.after||total(units)!==best.qty||Object.keys(best.units).some(k=>units[k]!==best.units[k]))
      throw Error('全區台數檢核失敗。');
    const rows=stores.map(s=>{
      const amount=quote(s.data,day,s.units);
      if(amount<C.targetFor(s.data.store.projectedBonus))throw Error('門市試算未達目標，請核對。');
      return {units:s.units,qty:total(s.units),after:amount,extra:s.extra,
        a57:C.a57Status(s.data,day,'projected',s.units[A]||0)};
    });
    const {rank,award,actualBonus:actual,projectedBonus:projected}=region.store;
    const baseline=quote(region,day),conservative=floorPay(after);
    // A possible one-unit buffer is quoted separately, never folded into dispatch.
    let buffer=null;
    for(const [i,r] of region.rows.entries()){
      if(!r.sd)continue;
      const n=r.sold+(units[r.key]||0),gain=C.linePay(r,n+1,day)-C.linePay(r,n,day);
      if(gain<=0||gain< (buffer?.gain||0))continue;
      for(const s of stores){
        const z=s.data.rows[i],u=z.sold+(s.units[r.key]||0);
        const own=C.linePay(z,u+1,day)-C.linePay(z,u,day);
        if(!buffer||gain>buffer.gain||own>buffer.own)
          buffer={key:r.key,name:r.name,store:s.data.store.name,gain,own,conservative:floorPay(after+gain)};
      }
    }
    return {rows,summary:{rank,award,actual,projected,baseline,goal,rawGoal,focus,to100,after,units,
      conservative,buffer,short:best.short,currentFloor:floorPay(projected),qty:best.qty,extra:best.extra,
      a57:C.a57Status(region,day,'projected',units[A]||0),
      rate:(a.sold+(units[A]||0))*3100/(a.goal*day),actualAfter:quote(region,31,units)}};
  }
  const api={plan,quote};
  if(node)module.exports=api;else root.JanuaryDistrict=api;
})(globalThis);


;
/* One snapshot for the admin view, phone image and LINE reminder. No stored sales data. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const core=node?require('./january-target.js'):root.JanuaryTarget;
  const district=node?require('./january-district.js'):root.JanuaryDistrict;
  const A=core.a57Key;
  const models={
    'Pixel11Pro/11ProXL/11ProFold/10a':['10a組','Pixel 10a、11 Pro、11 Pro XL、11 Pro Fold'],
    Pixel11:['Pixel11'],'X10/Reno17':['Reno17組','Reno17、Find X10'],X500:['X500'],
    '18Pro/1VIII':['18P組','小米 18 Pro、Sony 1 VIII'],
    'V80/V80Lite':['V80組','V80、V80 Lite'],Reno17F:['Reno17F'],
    '10VIII':['Sony 10 VIII'],S26256G:['S26 256G'],
    'A57':['A57'],'S26Ultra/Fold8Ultra/Fold8/Flip8':['S26U組','S26 Ultra、Fold8 Ultra、Fold8、Flip8'],'S26512G/S26+':['S26+組','S26 512G、S26+'],
    Y32:['Y32'],'A6x/A7Pro':['A6組','A6x 6G/128G、A7 Pro'],
    'Note17Pro/Note17':['Note17組','Redmi Note 17、17 Pro'],
    A27:['A27'],A17:['A17'],Y21:['Y21'],Streamer:['Streamer'],
    Watch5:['Pixel Watch 5'],'myFirst/TCL':['兒錶組','myFirst、咖波 TCL']
  };
  const valid=n=>Number.isFinite(n)&&n>=0;
  const money=n=>valid(n)?'$'+n.toLocaleString('zh-TW'):'—';
  const order=a=>a==='N'?0:a==='Y'?2:1;
  function build(report,schedule,keyOf,day,supervisor,goal=10000,focus=true){
    const last=Number(report?.asOf?.slice(-2));
    if(!/^2027-01-(0[1-9]|[12]\d|3[01])$/.test(report?.asOf)||!report.stores?.length||
       !Number.isInteger(day)||day<last||day>31)throw Error('請確認 1 月店點日報與目標日。');
    const entries=new Map();
    const rows=report.stores.map(s=>{
      const projected=valid(s.projectedBonus)?s.projectedBonus:null;
      const target=core.targetFor(projected);
      const row={name:s.name,award:['Y','N'].includes(s.award)?s.award:'—',projected,target,
        gap:projected===null?null:Math.max(0,target-projected),items:[],qty:0,shortfall:0,error:''};
      const ai=report.models.indexOf(A),[asold,agoal]=s.line?.[ai]||[];
      if(Number.isInteger(asold)&&agoal>0)row.a57={sold:asold,goal:agoal,planned:0,pending:true};
      try{
        const data=core.prepare(report,s,schedule,keyOf);
        row.a57=core.a57Status(data,day,'projected');
        if(last===31)return {...row,closed:true};
        const plan=core.solve(data,day,'projected');
        entries.set(row,{data,plan});
        row.qty=plan.qty;
        row.items=plan.details.filter(x=>x.qty>0).map(x=>({
          key:x.key,name:x.name,short:models[x.key]?.[0]||x.name,qty:x.qty
        }));
        row.shortfall=plan.short;
        row.after=plan.projected;
        row.baseline=plan.baseline;
        row.a57=core.a57Status(data,day,'projected',row.items.find(x=>x.key===A)?.qty||0);
      }catch(error){row.error=error.message||'級距或日報資料有缺漏';}
      return row;
    });
    rows.sort((a,b)=>order(a.award)-order(b.award)||(a.target??Infinity)-(b.target??Infinity)||
      (b.gap??-1)-(a.gap??-1)||
      (a.projected??Infinity)-(b.projected??Infinity));
    let region=null,regionError='';
    if(last!==31&&(report.region||supervisor)){
      try{
        if(!district)throw Error('請重新整理載入督導試算。');
        const jobs=rows.map(r=>entries.get(r)||{});
        const result=district.plan(report,supervisor,keyOf,day,jobs,goal,focus);
        region=result.summary;
        if(region.buffer)region.buffer.short=models[region.buffer.key]?.[0]||region.buffer.name;
        result.rows.forEach(({units,qty,after,a57,extra},i)=>{
          const r=rows[i],items=Object.entries(units).map(([key,qty])=>{
            const name=jobs[i].data.rows.find(z=>z.key===key).name;
            return {key,name,qty,short:models[key]?.[0]||name};
          });
          Object.assign(r,{qty,after,items,a57,extra,shortfall:Math.max(0,r.target-after)});
        });
      }catch(e){regionError=e.message;region=null;}
    }
    const used=new Set(rows.flatMap(r=>r.items.map(x=>x.key)));
    if(rows.some(r=>r.a57))used.add(A);
    if(region?.buffer)used.add(region.buffer.key);
    const legend=Object.entries(models).filter(([k,v])=>v[1]&&used.has(k)).map(([,v])=>v.join('＝'));
    return {rows,last,day,asOf:report.asOf,legend,region,regionError,
      goals:[core.target,core.upperTarget].map(target=>{
        const group=rows.filter(r=>r.target===target);
        return {target,count:group.length,qty:group.reduce((n,r)=>n+r.qty,0)};
      }),
      no:rows.filter(r=>r.award==='N').length,
      under:rows.filter(r=>r.gap>0).length,
      total:rows.reduce((v,r)=>v+r.qty,0),
      errors:rows.filter(r=>r.error).length};
  }
  function action(r){
    if(r.error)return '待核對';
    if(r.closed)return '已結束';
    if(r.qty)return (r.shortfall?'可補':r.gap?'補':r.baseline>=r.target?'助':'守')+r.qty+'台';
    if(r.shortfall)return '仍不足';
    return r.award==='N'?'追排名':'免補';
  }
  function tags(r){
    const t=r.items.filter(x=>!r.a57||x.key!==A).map(x=>x.short+'×'+x.qty);
    if(r.a57){
      const a=r.a57;
      t.unshift('A57 '+a.sold+'/'+a.goal+(r.closed?'':a.pending?' 待核':a.planned?' 派'+a.planned:a.need?' 備'+a.need:' 滿級'));
    }
    if(!r.a57)t.unshift('A57 待補資料');
    if(r.shortfall)t.push('補後仍差'+money(r.shortfall));
    if(r.error)t.push('日報或級距需核對');
    return t;
  }
  const gapText=r=>r.gap===null?'—':r.gap?'差'+money(r.gap):'達標';
  function districtLines(m){
    const d=m.region;
    if(m.regionError)return ['督導試算待核對，以下僅列門市方案。'];
    if(!d)return [];
    const lines=[
      '督導 '+(d.award||'—')+'｜第 '+(d.rank??'—')+' 名｜折算目標 '+money(d.goal)+'（×0.9）',
      '原始推估 '+money(d.projected)+' → '+money(d.after)+'｜折算 '+money(d.conservative),
      'A57 '+d.a57.sold+'/'+d.a57.goal+'｜已含 '+d.a57.planned+' 台，推估 '+d.rate.toFixed(1)+'%'
    ];
    if(d.award!=='Y')lines.push('尚未確認領獎資格，折算金額僅供入榜後參考。');
    if(d.short)lines.push('原始獎金仍差 '+money(d.short)+'，需另評估。');
    else if(d.buffer){
      const b=d.buffer;
      lines.push('可選加碼｜'+b.store+' '+b.short+' +1 → 折算 '+money(b.conservative));
    }
    return lines;
  }
  function reminder(m){
    const out=['【北一二C｜1 月九店追分】',
      '1/'+m.last+' 推估｜N '+m.no+' 店｜'+(m.last===31?'本月結束':'至 1/'+m.day+' 共補 '+m.total+' 台')];
    out.push(...districtLines(m));
    let previous;
    for(const r of m.rows){
      if(previous!==r.target){
        out.push(r.target===null?'【待核對】':'【目標 '+money(r.target)+'】');
        previous=r.target;
      }
      const tail=action(r);
      out.push(r.award+' '+r.name+' '+money(r.projected)+' '+gapText(r)+(tail==='免補'?'':'｜'+tail));
      if(tags(r).length)out.push(' ↳ '+tags(r).join('、'));
    }
    out.push(...m.legend);
    if(m.errors)out.push('合計不含 '+m.errors+' 家待核對門市。');
    if(m.rows.some(r=>r.gap===0&&r.qty))out.push('守＝維持店獎，助＝支援全區。');
    if(m.rows.some(r=>r.a57))out.push('A57 為上線／月目標。派＝已含，備＝跨級參考。備選和加碼不計入合計。');
    out.push('專案上線含目標日。領獎須進前 80%，實領依排名與結算。');
    return out.join('\n');
  }

  // Measure each whole model token before wrapping. No clipping or omitted groups.
  function draw(m,canvas){
    const width=390,scale=3,ink='#15343c',muted='#49646c',green='#086449',red='#a3223a',orange='#994609';
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('此瀏覽器不支援繪圖。');
    const font=(n,w=500)=>{ctx.font=w+' '+n+'px "PingFang TC","Microsoft JhengHei","Noto Sans CJK TC",sans-serif';};
    function wrap(words,max,size,weight,sep){
      font(size,weight);
      const lines=[];let line='';
      for(const word of words){
        const next=line?line+sep+word:word;
        if(line&&ctx.measureText(next).width>max){lines.push(line);line=word;}
        else line=next;
      }
      if(line)lines.push(line);
      return lines;
    }
    const layout=m.rows.map(r=>{
      const lines=wrap(tags(r),358,12.5,600,'  ');
      return {r,lines,h:lines.length?29+lines.length*17:35};
    });
    const legend=m.legend.flatMap(line=>wrap(Array.from(line),360,12,500,''));
    if(m.errors)legend.push('合計不含 '+m.errors+' 家待核對門市。');
    const districtText=districtLines(m).flatMap(line=>wrap(line.split('｜'),360,13,700,'｜'));
    const top=districtText.length?districtText.length*18+10:0;
    const h=118+top+layout.reduce((a,x)=>a+x.h,0)+legend.length*17+53;
    canvas.width=width*scale;canvas.height=h*scale;
    ctx.scale(scale,scale);
    const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    function text(s,x,y,n,w,color,align='left',limit=360){
      font(n,w);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
      ctx.fillText(s,x,y,limit);
    }
    rect(0,0,width,h,'#ffffff');
    rect(0,0,width,89,'#103f43');
    text('北一二C   /   1 月台獎',15,17,12,600,'#d4ebe6');
    text('1/'+m.last+' 日報',375,17,12,600,'#d4ebe6','right');
    text('九店追分總覽',14,44,23,800,'#ffffff');
    text(m.goals.map(g=>money(g.target)+' × '+g.count+'店').join('   '),375,44,14,700,'#ffe4aa','right',211);
    text('未領獎 '+m.no+' 店   ·   低於目標 '+m.under+' 店',15,73,13,600,'#ffffff','left',190);
    text(m.last===31?'本月已結束':'至 1/'+m.day+' 共補 '+m.total+' 台',375,73,13,700,'#ffe4aa','right',165);
    rect(0,89,width,top,'#e3f2ec');
    districtText.forEach((v,i)=>text(v,15,103+i*18,13,700,m.regionError||v.includes('仍差')||v.includes('尚未')?red:v.startsWith('A57')?'#12598b':v.startsWith('可選')?orange:green));
    rect(0,89+top,width,29,'#e6efee');
    text('店點 / 領獎',15,103+top,12,700,muted);
    text('目前推估',179,103+top,12,700,muted,'right');
    text('目標',247,103+top,12,700,muted,'right');
    text('差額',311,103+top,12,700,muted,'right');
    text('主攻',374,103+top,12,700,muted,'right');
    let y=118+top;
    layout.forEach(({r,lines,h},idx)=>{
      const no=r.award==='N',flag=no?red:r.award==='Y'?green:muted;
      const base=y+(lines.length?16:18);
      rect(0,y,width,h,no?'#fff0f1':idx%2?'#ffffff':'#f6f9f9');
      if(no)rect(0,y,4,h,red);
      rect(13,base-10,20,20,flag);
      text(r.award,23,base,13,800,'#ffffff','center',18);
      text(r.name,39,base,14,700,no?red:ink,'left',71);
      text(money(r.projected),179,base,14,700,ink,'right',65);
      text(money(r.target),247,base,14,700,r.target===core.upperTarget?'#115a8a':ink,'right',64);
      text(r.gap===0?'達標':money(r.gap),311,base,14,700,r.gap?orange:muted,'right',58);
      text(action(r),376,base,14,700,r.error||r.shortfall?red:r.qty?green:muted,'right',60);
      lines.forEach((l,i)=>{
        const first=!i&&r.a57?tags(r)[0]:'';
        const yy=y+33+17*i;
        if(!first){text(l,15,yy,12.5,600,r.error?red:ink,'left',358);return;}
        text(first,15,yy,12.5,600,r.a57.planned?'#075fa1':muted);
        const w=ctx.measureText(first).width;
        if(l.length>first.length)text(l.slice(first.length),15+w,yy,12.5,600,ink,'left',359-w);
      });
      y+=h;
      rect(12,y-0.65,width-24,0.65,'#d5e4e2');
    });
    rect(0,y,width,h-y,'#edf4f3');y+=16;
    legend.forEach(l=>{text(l,15,y,12,500,muted);y+=17;});
    text('A57上線／月目標。派已計入，備與加碼不計入。',15,y+2,12,500,muted);
    text('守＝維持，助＝支援。須排前 80%，實領依結算。',15,y+20,12,500,muted);
    return canvas;
  }
  const api={build,money,tags,action,gapText,reminder,draw,districtLines};
  if(node)module.exports=api;else root.JanuaryOverview=api;
})(globalThis);


;
/* The overview always reflects published data, independent of single-store drafts. */
(function(root){
  'use strict';
  const $=key=>document.getElementById('nine'+key), O=root.JanuaryOverview;
  const el=(tag,txt,cls)=>{
    const n=document.createElement(tag);
    if(txt!=null)n.textContent=txt;
    if(cls)n.className=cls;
    return n;
  };
  let snapshot=null,imageURL='',generation=0,chosen=null;
  function forgetImage(){
    $('Image').hidden=true;$('Image').removeAttribute('href');
    if(imageURL)URL.revokeObjectURL(imageURL);
    imageURL='';
  }
  function reset(){
    generation++;snapshot=null;forgetImage();
    for(const key of ['Grid','Meta','Status','Issues','Legend','District','Analysis'])$(key).replaceChildren();
    $('Text').value='';$('Text').hidden=true;
    $('Copy').disabled=$('Download').disabled=true;
  }
  function clear(){
    reset();chosen=null;
    $('Date').onchange=null;$('Date').replaceChildren();$('Source').replaceChildren();
    $('Focus').onchange=$('Goal').onchange=null;
    $('Focus').checked=true;$('Goal').value='10000';$('Breakdown').open=false;
    $('Download').onclick=$('Copy').onclick=null;
  }
  function row(r,m,inspect){
    const box=el('div',null,'nine-row');box.setAttribute('role','listitem');
    box.dataset.yn=r.award;box.dataset.missing=String(!!r.error||r.shortfall>0);
    const shop=el('button',null,'nine-shop');shop.type='button';
    shop.append(el('span',r.award,'nine-flag'),el('span',r.name));
    shop.setAttribute('aria-label',r.name+' 領獎 '+r.award+'，查看單店試算');
    shop.onclick=()=>inspect(r.name,m.day,m.region?r.items:null);
    const gap=el('span',r.gap===0?'達標':O.money(r.gap),r.gap?'nine-gap':'nine-met');
    const target=el('strong',O.money(r.target),'nine-target');
    if(r.target===root.JanuaryTarget.upperTarget)target.classList.add('nine-upper');
    const qty=el('strong',O.action(r),r.qty?'nine-qty':'nine-met');
    box.append(shop,el('strong',O.money(r.projected),'nine-money'),target,gap,qty);
    const chips=O.tags(r);
    if(chips.length){
      const models=el('div',null,'nine-models');
      chips.forEach((t,i)=>models.append(el('span',t,!i&&r.a57?
        (r.a57.planned?'nine-a57 active':'nine-a57'):'')));
      box.append(models);
    }
    return box;
  }
  function district(m){
    const box=$('District'),details=$('Analysis'),d=m.region,$m=O.money;
    $('Breakdown').hidden=!d;
    if(!d){
      if(m.regionError)box.append(el('strong','督導試算待核對，僅列門市方案。'+m.regionError,'nine-risk'));
      return;
    }
    O.districtLines(m).forEach((s,i)=>box.append(el(i===1?'strong':'span',s,s.startsWith('可選')?'nine-buffer':i>=3?'nine-risk':'')));
    const gap=n=>n>0?'差 '+$m(n):'已達金額';
    details.append(el('p','日報實績 '+$m(d.actual)+'，原始推估 '+$m(d.projected)+'。若在領獎區，按最低權重折算 '+$m(d.currentFloor)+'。'),
      el('p','守 $9,000（原始 $10,000）'+gap(10000-d.projected)+' ｜ 穩 $10,000（原始 $11,112）'+gap(11112-d.projected)),
      el('p','至 1/'+m.day+' 若無新增，原始推估 '+$m(d.baseline)+'，距 '+$m(d.rawGoal)+' '+gap(d.rawGoal-d.baseline)+'。完成後原始實績 '+$m(d.actualAfter)+'，推估 '+$m(d.after)+'。'));
    const groups=new Map();
    for(const r of m.rows)for(const x of r.items)groups.set(x.short,(groups.get(x.short)||0)+x.qty);
    const tasks=[...groups].sort((a,b)=>b[1]-a[1]).map(([s,n])=>s+'×'+n);
    details.append(el('strong','全區主攻共 '+m.total+' 台，已分配至九店'),el('p',tasks.join('、')||'免補'),
      el('strong','A57 推估 100% 需新增 '+d.to100+' 台，已派 '+d.a57.planned+' 台'),
      el('p','下表按目標日計算。「跨級需補」是從日報起算的參考量，僅「已派」計入主攻。'));
    const list=el('div',null,'nine-levels');
    for(const h of ['店點','上線／目標','跨級需補','已派'])list.append(el('strong',h));
    for(const r of m.rows){
      const a=r.a57;
      list.append(el('span',r.name),el('span',a.sold+' / '+a.goal),
        el('span',a.level?'+'+a.need+' 至 '+a.level+'%':'已滿級'),el('strong',a.planned+' 台'));
    }
    details.append(list);
  }
  function render(m,inspect){
    district(m);
    $('Source').textContent='1/'+m.last+' 日報 · '+m.goals.map(g=>O.money(g.target)+'×'+g.count+'店').join('／');
    $('Meta').append(el('span','未領獎 '+m.no+' 店'),el('span','低於目標 '+m.under+' 店'),
      el('strong',m.last===31?'本月已結束':'合計補 '+m.total+' 台'));
    const head=el('div',null,'nine-head');head.setAttribute('role','presentation');
    for(const s of ['店點 / 領獎','目前推估','目標','差額','主攻'])head.append(el('span',s));
    $('Grid').replaceChildren(head,...m.rows.map(r=>row(r,m,inspect)));
    $('Legend').replaceChildren(...m.legend.map(l=>el('span',l)));
    for(const r of m.rows.filter(r=>r.error))$('Issues').append(el('p',r.name+'｜'+r.error));
    if(m.errors)$('Status').textContent='待核對 '+m.errors+' 店，合計未含這些門市。';
    $('Copy').disabled=$('Download').disabled=false;
    snapshot=m;
  }
  function bind(report,schedule,keyOf,inspect,supervisor){
    try{
      reset();
      const last=Number(report.asOf.slice(-2));
      const dates=[];
      for(let d=Math.min(31,last+1);d<=31;d++)dates.push(new Option('1/'+d,String(d)));
      $('Date').replaceChildren(...dates);
      if(chosen!==null&&chosen<=last)chosen=null;
      $('Date').value=String(chosen||Math.min(last+1,31));
      $('Date').disabled=last===31;
      $('Goal').disabled=$('Focus').disabled=last===31;
      if(!$('Goal').value)$('Goal').value='10000';
      function calculate(){
        reset();
        try{render(O.build(report,schedule,keyOf,Number($('Date').value),supervisor,Number($('Goal').value),$('Focus').checked),inspect);}
        catch(e){$('Status').textContent='無法計算，請核對日報日期與機款資料後重讀。';}
      }
      $('Date').onchange=()=>{chosen=Number($('Date').value);calculate();};
      $('Goal').onchange=$('Focus').onchange=calculate;
      $('Copy').onclick=copy;$('Download').onclick=download;
      calculate();
    }catch{clear();$('Status').textContent='總覽載入失敗，請重讀店點日報。';}
  }
  async function copy(){
    if(!snapshot)return;
    const current=generation,text=O.reminder(snapshot);
    $('Text').hidden=true;$('Text').value='';
    try{
      await navigator.clipboard.writeText(text);
      if(current===generation)$('Status').textContent='已複製九店群組提醒。';
    }catch{
      if(current!==generation)return;
      $('Status').textContent='請長按下方已選取的文字複製。';
      const field=$('Text');field.value=text;field.hidden=false;field.focus();field.select();
    }
  }
  async function download(){
    if(!snapshot)return;
    const m=snapshot,current=generation;
    $('Download').disabled=true;$('Status').textContent='正在製作九店圖片…';
    forgetImage();
    try{
      if(document.fonts?.ready)await document.fonts.ready;
      if(generation!==current)return;
      const canvas=O.draw(m,el('canvas'));
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(generation!==current)return;
      if(!blob)throw Error('PNG');
      imageURL=URL.createObjectURL(blob);
      const link=$('Image');link.href=imageURL;link.hidden=false;
      const a=el('a');a.download='北一二C_九店'+(m.region?'督導'+m.region.goal+'_A57':'追分')+'_'+m.asOf+'_主攻01'+String(m.day).padStart(2,'0')+'.png';
      a.href=imageURL;document.body.append(a);a.click();a.remove();
      $('Status').textContent='圖片已產生。若未自動下載，可開啟原圖儲存。';
    }catch{
      if(generation===current)$('Status').textContent='圖片下載失敗，請重試或複製群組提醒。';
    }finally{if(generation===current)$('Download').disabled=false;}
  }
  root.JanuaryOverviewUI={bind,clear};
})(window);


;
/* Y2701 · import by verified labels, never by inferred model position. */
const JanuaryImport = (() => {
  'use strict';
  const clean = v => String(v ?? '').normalize('NFKC').replace(/[\s\u200b\ufeff]+/g,'');
  function cell(v) {
    if (v && typeof v === 'object' && v.formula) {
      if (v.cached === '' || v.cached == null) throw Error('公式缺少已儲存的值，請先在 Excel 重算並存檔。');
      return v.cached;
    }
    return v;
  }
  function numeric(v,kind,label) {
    let text=String(cell(v)??'').normalize('NFKC').trim();
    if(!text || text==='—' || text==='-')return null;
    if(kind==='money')text=text.replace(/^(?:NT)?\$\s*/i,'');
    const percent=kind==='rate'&&text.endsWith('%');
    if(percent)text=text.slice(0,-1).trim();
    const valid=/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text);
    const value=Number(text.replace(/,/g,''))/(percent?100:1);
    if(!valid||!Number.isFinite(value)||value<0||(kind==='count'&&!Number.isSafeInteger(value)))throw Error(label+' 欄位數字無法辨識。');
    return value;
  }
  function readDate(rows) {
    const first=rows.slice(0,12), stop=first.findIndex(row=>row.some(v=>/^(上線數|空機數)_\d+_/.test(clean(v?.formula?v.cached:v))));
    const header=first.slice(0,stop<0?12:stop).flat().map(v=>clean(v?.formula?v.cached:v));
    const dates=header.map(v=>v.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[~至–—-](?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})$/)).filter(Boolean);
    const periods=header.filter(v=>/^20\d\d(?:0[1-9]|1[012])$/.test(v));
    if(!periods.length||periods.some(v=>v!=='202701')||!dates.length||dates.some(d=>d[1]!=='2027'||+d[2]!==1||+d[3]!==1||
       (d[4]&&d[4]!=='2027')||+d[5]!==1||+d[6]<1||+d[6]>31||+d[6]!==+dates[0][6]))
      throw Error('請選用 2027 年 1 月、從 1/1 起算的手機競賽月累計日報。');
    return '2027-01-'+dates[0][6].padStart(2,'0');
  }
  // Accept the source full names and report abbreviations. Keep +, FE,
  // Ultra, storage size and OPPO Watch 5 distinct. Never use substring matching.
  const aliases=[
    ["Pixel11Pro/11ProXL/11ProFold/10a", "Google Pixel 10a/11 Pro/11 Pro XL/11 Pro Fold", "Pixel 11 Pro系列/10a", "11Pro/11ProXL/11ProFold/Pixel10a", "Pixel 11Pro/XL/Fold/10a"],
    ["X10/Reno17", "OPPO Find X10/OPPO Reno17", "X10/R17"],
    ["S26Ultra/Fold8Ultra/Fold8/Flip8", "Samsung S26 Ultra/Fold8 Ultra/Fold8/Flip8", "S26U/Fold8Ultra/Fold8/Flip8", "S26Ultra/Fold8系列/Flip8", "S26U/Fold8U/Fold8/Flip8", "S26Ultra/Fold8U/Fold8/Flip8", "S26Ultra/Fold8/Flip8", "S26U/Fold8/Flip8"],
    ["X500", "vivo X500"],
    ["18Pro/1VIII", "Xiaomi 18 Pro/SONY Xperia 1 VIII", "18Pro/Sony1VIII"],
    ["Pixel11", "Google Pixel 11"],
    ["S26256G", "Samsung S26 256G"],
    ["S26512G/S26+", "Samsung S26 512G/S26+", "S26512G/26+", "S26512G/S26Plus"],
    ["V80/V80Lite", "vivo V80/vivo V80 Lite", "V80/V80L", "V80/Lite"],
    ["Reno17F", "OPPO Reno17 F", "R17F"],
    ["A57", "Samsung Galaxy A57"],
    ["10VIII", "SONY Xperia 10 VIII", "Sony10VIII"],
    ["Y32", "vivo Y32"],
    ["A6x/A7Pro", "OPPO A6x(6G/128G)/A7 Pro", "A6x6G/128G/A7Pro"],
    ["Note17Pro/Note17", "Redmi Note 17 Pro/Redmi Note 17 5G", "Note17Pro/Note175G", "Note17Pro/17", "Note17Pro/175G", "Note17Pro5G/Note175G"],
    ["A27", "Samsung Galaxy A27"],
    ["A17", "Samsung Galaxy A17"],
    ["Y21", "vivo Y21"],
    ["Streamer", "Google TV Streamer 4K", "TVStreamer", "Streamer4K"],
    ["Watch5", "Google Pixel Watch 5", "PixelWatch5", "GoogleWatch5", "Watch5(Pixel)"],
    ["myFirst/TCL", "myFirst兒錶/咖波TCL兒錶", "myFirst兒錶/TCL兒錶", "myFirst/咖波TCL"],
    ["X500ProMax", "vivo X500 Pro Max"],
    ["18ProMax", "Xiaomi 18 Pro Max"],
    ["TabS10FE", "Samsung Galaxy Tab S10 FE (5G)(WiFI)", "S10FE", "TabS10FE(5G/WiFi)"],
    ["TabS12+", "Samsung Galaxy Tab S12+ (5G)(WiFI)", "S12+", "TabS12+(5G/WiFi)", "TabS12Plus"],
    ["R11", "SHARP AQUOS R11"],
    ["Poketomo", "SHARP Poketomo"],
    ["XREALR1", "ASUS ROG XREAL R1 電競AR眼鏡", "ROGXREALR1", "ASUSROGXREALR1"],
    ["Watch9", "Samsung Galaxy Watch9"],
    ["HL268", "TrueOpen HL 268聽不累藍牙聽力擴增器", "TrueOpenHL268"],
    ["Xiaomi17T", "Xiaomi 17T", "17T"],
    ["WatchUltra2", "Samsung Galaxy Watch Ultra2"],
    ["wish6", "SHARP AQUOS Wish6"],
    ["BudsPro2", "Google Pixel Buds Pro 2", "PixelBudsPro2"],
    ["Tab", "Lenovo Tab"],
    ["Clip2", "OPPO Enco Clip2 開放式耳夾耳機", "EncoClip2", "OPPOClip2", "OPPOEncoClip2"],
    ["OPPOWatch5", "OPPO Watch 5", "Watch5(OPPO)", "Watch5OPPO"],
    ["BudsClip", "vivo Buds Clip"],
    ["REDMIPad3", "REDMI Pad 3", "Pad3"],
    ["BudsOn", "Samsung Galaxy Buds On"],
    ["Buds4Pro", "Samsung Galaxy Buds4 Pro 真無線藍牙耳機"],
    ["Buds4", "Samsung Galaxy Buds4 真無線藍牙耳機"],
    ["SoundLink", "Bose SoundLink Home藍牙揚聲器", "SoundLinkHome", "BoseSoundLinkHome"],
    ["Buds2a", "Google Pixel Buds 2a", "PixelBuds2a"],
    ["REDMI17", "REDMI 17 5G", "REDMI175G"],
    ["Buds3FE", "Samsung Galaxy Buds3 FE"],
    ["GalaxyFit3", "Samsung Galaxy Fit 3 健康智慧手環", "Fit3"],
    ["VIVEE", "HTC VIVEE"],
    ["MobiMouse", "羅技Mobi Mouse無線摺疊滑鼠", "羅技MobiMouse"],
  ];
  function signature(raw){
    return clean(raw).toLowerCase().replace(/[&、,]/g,'/').replace(/(\d)gb/g,'$1g')
      .replace(/a6x\(6g\/128g\)/g,'a6x').replace(/\(5g\)\(wifi\)$/,'').replace(/\(wifi\)\(5g\)$/,'')
      .replace(/真無線藍牙耳機$/,'').split('/').map(part=>part
        .replace(/^(?:samsung(?:galaxy)?|galaxy)(?=a57|a27|a17|s26|z?(?:flip8|fold8)|tabs|buds(?:3fe|4|on)|fit3|watch(?:9|ultra2))/,'')
        .replace(/^z(?=flip8|fold8)/,'').replace(/^vivo(?=x500|v80|y32|y21|budsclip)/,'')
        .replace(/^google(?=pixel|tvstreamer|watch5)/,'').replace(/^pixel(?=10a|11)/,'')
        .replace(/^xiaomi(?=18pro|17t)/,'').replace(/^redmi(?=note)/,'')
        .replace(/^oppo(?=a6x|a7pro|findx10|reno17|x10)/,'').replace(/^find(?=x10)/,'')
        .replace(/^(?:(?:sony)?xperia|sony)(?=1viii|10viii)/,'')
        .replace(/^(?:sharp(?:aquos)?|aquos)(?=r11|poketomo|wish6)/,'')
      ).sort().join('/');
  }
  const canonical=new Map();
  for(const group of aliases)for(const value of group){
    const key=signature(value);
    if(canonical.has(key)&&canonical.get(key)!==group[0])throw Error('1 月機款別名衝突，請重讀。');
    canonical.set(key,group[0]);
  }
  const model=v=>canonical.get(signature(v));
  function columns(row,labels,models,kind) {
    const keys=new Map(),groups=[];
    row.forEach((v,i)=>{
      const m=clean(cell(v)).match(/^(上線數|空機數)_(\d+)_(.+)$/);
      if(!m)return;
      const name=m[3],excluded=m[2]==='00' && /\(不(?:計算在|計入)報表獎金\)$/.test(name);
      const key=model(name);
      if(!excluded&&!key)throw Error('1 月日報有無法比對的機款「'+name.slice(0,80)+'」，請確認分組。');
      groups.push({key:m[1]+'|'+key,col:i,excluded});
    });
    const summary={};
    labels.forEach((v,i)=>{
      const h=clean(cell(v));
      const key=h==='實際總獎金'?'actualBonus':h.startsWith('推估原始總獎金')?'projectedBonus':h==='排名'?'rank':h.startsWith('領獎與否')?'award':null;
      if(!key)return;
      if(summary[key]!==undefined)throw Error('日報中有重複的獎金或排名欄位。');
      summary[key]=i;
    });
    if(Object.keys(summary).length!==4)throw Error('報表缺少總獎金、排名或領獎與否欄。');
    for(let n=0;n<groups.length;n++){
      if(groups[n].excluded)continue;
      const {key,col}=groups[n],end=groups[n+1]?.col??Math.min(...Object.values(summary)),head=labels.slice(col,end).map(v=>clean(cell(v)));
      const positions=['實際數',kind==='personal'?'店目標數':'目標數',kind==='personal'?'店推估達成率':'推估達成率'].map(h=>head.indexOf(h)===head.lastIndexOf(h)?head.indexOf(h):-1);
      if(positions[0]===-1||head.filter(v=>v===(kind==='personal'?'店目標數':'目標數')).length>1||head.filter(v=>v===(kind==='personal'?'店推估達成率':'推估達成率')).length>1||keys.has(key))throw Error(key+' 欄位重複或缺少實際數、目標、推估達成率。');
      keys.set(key,positions.map(i=>i<0?-1:i+col));
    }
    const byType=type=>models.map(m=>{
      const cols=keys.get(type+'|'+model(m));
      if(!cols)throw Error('日報缺少機款欄 '+m+'（'+type+'）。');
      return cols;
    });
    const line=byType('上線數'),device=byType('空機數');
    if(keys.size!==models.length*2)throw Error('本期機款與 1 月看板不一致，請核對報表。');
    return {first:groups[0].col,line,device,summary};
  }
  function record(row,cols,label) {
    const metrics=type=>cols[type].map(idx=>idx.map((c,j)=>{
      const v=c<0?null:row[c],cache=v?.formula?v.cached:v;
      if(j>0&&(cache==null||cache===''||['#DIV/0!','#N/A'].includes(cache)))return null;
      return numeric(v,j===2?'rate':'count',label);
    }));
    const s=cols.summary,award=clean(cell(row[s.award])).toUpperCase();
    if(award&&!['Y','N'].includes(award))throw Error(label+' 的領獎欄無法辨識。');
    return {actualBonus:numeric(row[s.actualBonus],'money',label),projectedBonus:numeric(row[s.projectedBonus],'money',label),
      rank:numeric(row[s.rank],'count',label),award:award||null,line:metrics('line'),device:metrics('device')};
  }
  function parse(sheets,modelNames,storeNames) {
    const known=modelNames.map(model);
    if(known.length!==49||known.includes(undefined)||new Set(known).size!==49)throw Error('1 月看板需包含完整的 49 組機款，請重讀資料。');
    if(storeNames.length!==9||new Set(storeNames).size!==9)throw Error('請先重讀北一二C九店名單。');
    const candidates=[];
    for(const sheet of sheets){
      const header=sheet.rows.slice(0,9).flat().map(v=>clean(v?.formula?v.cached:v));
      const kinds=[['personal','個人上線數'],['store','店點達成率']];
      for(const [kind,label] of kinds)if(header.some(h=>h.includes('手機競賽')&&h.includes(label))){
        candidates.push({kind,rows:sheet.rows});
      }
    }
    if(candidates.length!==1)throw Error('請選原始 01-08-03 店點或 01-08-04 個人 Excel 日報。');
    const {kind,rows}=candidates[0],asOf=readDate(rows),stores=[],people=[],seen=new Set();let region=null,cols=null;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.some(v=>/^(上線數|空機數)_\d+_/.test(clean(v?.formula?v.cached:v)))){
        cols=columns(row,rows[++i]||[],modelNames,kind);continue;
      }
      if(!cols)continue;
      const ids=row.slice(0,cols.first).map(v=>clean(cell(v)));
      if(!ids.includes('北一二C'))continue;
      const codes=ids.filter(s=>/^DNB\d+$/i.test(s));
      const names=ids.filter(s=>storeNames.includes(s));
      if(!codes.length&&!names.length){
        if(kind==='store'){
          if(region)throw Error('北一二C區彙總列重複。');
          region=record(row,cols,'北一二C');
        }
        continue;
      }
      if(codes.length!==1||names.length!==1)throw Error('北一二C日報中有無法對應到九店的店點。');
      const store=names[0];
      if(kind==='store'){
        if(seen.has(store))throw Error(store+' 重複，請核對檔案。');
        seen.add(store);stores.push({name:store,...record(row,cols,store)});
      }else{
        const emp=ids.indexOf(store)+2;
        if(!/^[A-Z0-9]+$/i.test(ids[emp]||'')||!ids[emp+1]||!ids[emp-1])throw Error(store+' 個人列缺少人員識別或職務。');
        const key=store+'|'+ids[emp];
        if(seen.has(key))throw Error(store+' 有重複的人員列。');
        seen.add(key);
        people.push({name:ids[emp+1],job:String(cell(row[emp-1])).trim(),store,...record(row,cols,store)});
      }
    }
    if(kind==='store'&&(!region||stores.length!==storeNames.length))throw Error('店點檔需含北一二C區彙總及完整九店。');
    if(kind==='personal'&&(!people.length||new Set(people.map(p=>p.store)).size!==storeNames.length))throw Error('個人檔未涵蓋北一二C九店，請核對下載範圍。');
    return {kind,models:modelNames,asOf,...(kind==='store'?{region,stores}:{people})};
  }
  return {parse};
})();

;
(()=>{
  const $=id=>document.getElementById(id);
  const p=new URLSearchParams(location.search);
  const base='https://zgpuuliqtrpdjerniyio.supabase.co/functions/v1/';
  const key='n12c-bonus-session', names=['manager','supervisor','sales'];
  const cash=new Intl.NumberFormat('zh-TW');
  const roleButtons={manager:$('sdManager'),supervisor:$('sdSupervisor'),sales:$('sdSales')};
  const firstRole={people:'sales',supervisor:'supervisor',manager:'manager'}[p.get('view')];
  let activePanel=['plan','overview','rules','other','wan'].includes(p.get('view'))?p.get('view'):firstRole?'regular':'auto';
  let token=null, rules=null, report=null, attempt=0, selectedRole=names.includes(firstRole)?firstRole:'manager';
  async function get(path,body){
    const headers={...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})};
    const r=await fetch(base+path,{method:body===undefined?'GET':'POST',cache:'no-store',headers,body:body===undefined?undefined:JSON.stringify(body)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok){const error=Error(data.error||'暫時無法讀取，請再試一次。');error.status=r.status;throw error;}
    return data;
  }
  function reset(msg=''){
    attempt++;token=null;rules=null;report=null;revision=null;cancelImport();
    aux=[];wan.clear();
    for(const id of ['guideTotals','guideTable','guideTip','ruleTable','ruleExplain','ruleCount','rankRule','rankResult','testResult','testModel','auxList','auxCount','janNote','janWaitShops'])$(id).replaceChildren();
    for(const id of ['testActual','testPersonal','testTarget','testDevice','rankBase','rankTotal','rankPlace','rankMoto','auxSearch','ruleSearch'])$(id).value='';
    $('rankHalf').checked=false;
    toggleUpload(false);
    JanuaryPersonalChase.clear();
    JanuaryStoreBoard.clear();
    window.JanuaryTargetUI?.clear();
    window.JanuaryOverviewUI?.clear();
    for(const id of ['sdAwards','sdProgress','sdSubject','sdStoreFilter','sdReportDate','sdAwardCount','sdSupervisorPlan','sdHighAwardList'])$(id).replaceChildren();
    try{const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved?.role==='admin')sessionStorage.removeItem(key);}catch{}
    $('sdWorkspace').hidden=true;$('login').hidden=false;$('logout').hidden=true;
    $('password').value='';$('sdTable').replaceChildren();$('sdScope').textContent='';$('sdNotes').textContent='';$('loginError').textContent=msg;
  }
  function el(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;}
  const percent=new Intl.NumberFormat('zh-TW',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1});
  const fmt=v=>typeof v==='number'?cash.format(v):'—';
  const money=v=>typeof v==='number'?'$'+fmt(v):'—';
  const rate=v=>typeof v==='number'?percent.format(v):'—';
  function fillSelect(select,options){
    select.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
  }
  function makeTable(labels,rows){
    const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();
    for(const label of labels){const th=el('th',label);th.scope='col';head.append(th);}
    for(const values of rows){
      const tr=body.insertRow();
      values.forEach((value,i)=>{
        const cell=el(i===0?'th':'td',value);
        if(i===0)cell.scope='row';
        tr.append(cell);
      });
    }
    return t;
  }
  function scopedPeople(){
    return report.people.filter(person=>!$('sdStoreFilter').value||person.store===$('sdStoreFilter').value);
  }
  function currentRows(){
    if(selectedRole==='supervisor')return [report.region];
    if(selectedRole==='manager')return report.stores;
    return JanuaryPersonalChase.roster(scopedPeople(),$('personalFocus').value);
  }
  function supervisorPlan(metric){
    const schedule=rules.supervisor;
    const byKey=new Map(schedule.rows.map(item=>[item.key,item]));
    const levels=schedule.tiers.map(label=>Number(label.match(/\d+/)[0]));
    const [year,month,day]=report.asOf.split('-').map(Number);
    const monthDays=new Date(Date.UTC(year,month,0)).getUTCDate();
    const paceDay=Math.min(day+1,monthDays);
    const rows=report.models.map((key,i)=>{
      const [actual,target,projected]=report.region[metric]?.[i]||[];
      const award=byKey.get(key);
      const measured=Number.isSafeInteger(target)&&target>0&&Number.isSafeInteger(actual)&&actual>=0;
      const tiered=metric==='line'&&award&&measured;
      const thresholds=tiered?levels.map(level=>Math.ceil(target*level/100)):[];
      const firstHigher=thresholds.find(units=>units>actual);
      // When one more unit clears multiple tiers, use the award actually reached.
      const nextIndex=thresholds.lastIndexOf(firstHigher);
      const next=nextIndex>=0?levels[nextIndex]:null;
      const gap=next?firstHigher-actual:null;
      const nextAmount=next?award.amounts[nextIndex]:null;
      const currentIndex=thresholds.findLastIndex(units=>units<=actual);
      const currentAmount=currentIndex>=0?award.amounts[currentIndex]:0;
      const pace=metric==='line'&&measured?Math.max(0,Math.ceil(target*paceDay/monthDays)-actual):null;
      return {key,award,actual,target,projected,next,gap,pace,tiered,nextAmount,currentAmount};
    }).sort((a,b)=>(b.target??-1)-(a.target??-1));
    return {rows,paceDate:month+'/'+paceDay};
  }
  function showHighAwards(rows){
    const box=$('sdHighAwardList');
    const ranked=rows.filter(r=>r.next&&Number.isFinite(r.nextAmount))
      .sort((a,b)=>b.nextAmount-a.nextAmount||a.gap-b.gap);
    if(!ranked.length){
      const measured=rows.filter(r=>r.tiered);
      box.textContent=measured.length&&measured.every(r=>!r.next)?
        '有完整上線實績與目標的機款均已達最高級距。':'目前缺少可計算下一級獎金的上線或級距資料。';
      return;
    }
    const cards=el('div');cards.className='sd-high-cards';
    for(const r of ranked.slice(0,3)){
      const card=el('div');card.className='sd-high-card';
      card.append(el('h3',r.award.name),el('strong',money(r.nextAmount)+'／組'),
        el('p','再補 '+r.gap+' 台達 '+r.next+'%'),el('small','已上線 '+r.actual+'／'+r.target+' 台'));
      if(r.currentAmount>0)card.append(el('small','　跨級多 '+money(r.nextAmount-r.currentAmount)));
      cards.append(card);
    }
    box.replaceChildren(cards);
    if(ranked.length>3){
      const details=el('details'),wrapper=el('div');wrapper.className='tablewrap';
      const rest=ranked.slice(3).map(r=>[r.award.name,money(r.nextAmount),r.actual+'／'+r.target,r.next+'%','差 '+r.gap+' 台']);
      wrapper.append(makeTable(['機款組','下一級獎金／組','已上線／目標','下一級距','還差台數'],rest));
      details.append(el('summary','查看其餘 '+rest.length+' 組，依台獎金額排序'),wrapper);box.append(details);
    }
  }
  function showSupervisorPlan({rows,paceDate}){
    const box=$('sdSupervisorPlan');
    const sd=rows.filter(r=>r.tiered);
    const projected=sd.filter(r=>Number.isFinite(r.projected));
    const behind=projected.filter(r=>r.projected<1).slice(0,3);
    box.replaceChildren(el('h3','優先追｜推估未達 100% 的前三大目標'));
    if(behind.length){
      const list=el('ol');
      for(const r of behind){
        const li=el('li');
        li.append(el('strong',r.award.name+'　'),document.createTextNode(
          r.actual+'／'+r.target+' 台，推估 '+rate(r.projected)+'。'+
          (r.pace?'補 '+r.pace+' 台可追上 '+paceDate+' 進度。':'已達 '+paceDate+' 應有進度。')));
        list.append(li);
      }
      box.append(list);
    }else box.append(el('p',projected.length?'有推估值的機款均已達 100% 月底推估。':'日報尚無可判讀的機款推估。'));
    const nearest=Math.min(...sd.filter(r=>r.next).map(r=>r.gap));
    const close=sd.filter(r=>r.gap===nearest);
    if(close.length){
      box.append(el('p','最接近跨級｜'+close.map(r=>r.award.name+' → '+r.next+'%').join('、')+'，再補 '+nearest+' 台即可跨級'+(close.length>1?'（各組分別計算）。':'。')));
    }else if(sd.length)box.append(el('p','有完整實績與目標的機款均已達最高級距。'));
  }
  function showProgress(){
    const personal=selectedRole==='sales',regional=selectedRole==='supervisor';
    const metric=$('sdMetric').value;
    $('sdSupervisorPlan').hidden=!regional||metric!=='line';
    const record=currentRows()[Number($('sdSubject').value)||0];
    if(personal){
      if(record && (!report.asOf||report.personalAsOf!==report.asOf)){
        $('personalPlan').textContent='店點與個人日報截至日不同。兩份更新至同一天後，即可查看主攻機款。';
      }else JanuaryPersonalChase.renderPlan(report,record,rules.sales);
    }
    if(!record){
      $('sdProgress').replaceChildren();
      $('sdMetricNote').textContent='此店本期未列同仁資料。';
      return;
    }
    const unit=metric==='line'?'上線':'空機';
    if(regional){
      const plan=supervisorPlan(metric),line=metric==='line';
      const labels=['競賽機款',unit+'實際數','全區月目標 ↓','月達成率','日報推估達成率'];
      if(line){
        showSupervisorPlan(plan);
        labels.push('補至 '+plan.paceDate+' 進度','下一領獎級距');
      }
      const rows=plan.rows.map(r=>{
        const values=[r.key,fmt(r.actual),fmt(r.target),rate(Number.isFinite(r.actual)&&r.target>0?r.actual/r.target:null),rate(r.projected)];
        if(line)values.push(r.pace===null?'—':r.pace?'差 '+r.pace+' 台':'已達進度',
          r.next?r.next+'%｜差 '+r.gap+' 台':r.tiered?'已達最高級距':'—');
        return values;
      });
      $('sdProgress').replaceChildren(makeTable(labels,rows));
      $('sdMetricNote').textContent=line?
        '按全區月目標由高到低排列。應有進度按當月天數均分，進位到整台。下一領獎級距依督導重點 SD 辦法，實際領獎仍依日報排名。':
        '空機按台計獎。有月目標的機款由高到低排列，「—」表示日報未提供。';
      return;
    }
    const labels=personal?['競賽機款','個人'+unit+'數','個人目標','個人達成率','店目標','店推估達成率']:
      ['競賽機款',unit+'實際數','門市目標','月目標達成率','日報推估達成率'];
    const rows=report.models.map((name,i)=>{
      const [actual,target,projected]=record[metric][i];
      if(personal)return [name,fmt(actual),'—','—',fmt(target),rate(projected)];
      return [name,fmt(actual),fmt(target),rate(typeof actual==='number'&&target>0?actual/target:null),rate(projected)];
    });
    $('sdProgress').replaceChildren(makeTable(labels,rows));
    $('sdMetricNote').textContent=personal?'個人日報列出個人實績，目標與推估達成率採店點口徑。原表未提供個人獨立目標，個人目標與達成率以「—」顯示。':
      '月目標達成率＝累計實際數 ÷ 月目標。推估達成率取自日報。「—」代表原表未提供或無法計算。';
  }
  function showAwards(){
    const regional=selectedRole==='supervisor',personal=selectedRole==='sales',records=currentRows();
    const names=records.map(r=>regional?'北一二C':r.name);
    if(personal){
      JanuaryPersonalChase.renderList(scopedPeople(),records,{...report,asOf:report.personalAsOf},selectPerson);
    }else{
      const labels=[regional?'區域':'店點','實際總獎金','推估原始總獎金','排名','領獎與否'];
      const rows=records.map((r,i)=>[names[i],money(r.actualBonus),money(r.projectedBonus),fmt(r.rank),r.award==='Y'?'Y｜可領獎':r.award==='N'?'N｜未達領獎':'—']);
      $('sdAwards').replaceChildren(makeTable(labels,rows));
      const yes=records.filter(r=>r.award==='Y').length,no=records.filter(r=>r.award==='N').length;
      $('sdAwardCount').textContent=regional?'北一二C｜依區域列的獎金、排名及領獎狀態':'共 '+records.length+' 店｜可領獎 '+yes+' 店，未達領獎 '+no+' 店';
    }
    $('personalTools').hidden=!personal;
    $('personalPlan').hidden=!personal;
    $('sdAwardsHeading').textContent=personal?'個人台獎追分':'領獎進度';
    $('sdFilterWrap').hidden=!personal;
    $('sdSubjectWrap').hidden=regional;
    $('sdSubjectLabel').textContent=personal?'同仁':'店點';
    fillSelect($('sdSubject'),records.map((r,i)=>[String(i),personal?r.store+'｜'+r.name:names[i]]));
    showProgress();
  }
  function selectPerson(person){
    if(!currentRows().includes(person)){
      $('personalFocus').value='all';
      showAwards();
    }
    const position=currentRows().indexOf(person);
    if(position<0)return;
    $('sdSubject').value=String(position);
    showProgress();
    $('personalPlan').scrollIntoView({block:'start'});
  }
  $('personalFocus').onchange=showAwards;
  $('sdSubject').onchange=showProgress;
  $('sdMetric').onchange=showProgress;
  $('sdStoreFilter').onchange=showAwards;
  function render(role){
    if(!rules||!names.includes(role))return;
    if(selectedRole==='sales' && role!=='sales')JanuaryPersonalChase.clear();
    selectedRole=role;
    const ready=role==='sales'?!!report.personalAsOf:!!report.asOf;
    $('sdProgressBlock').hidden=!ready;
    $('sdStoreTools').hidden=role!=='manager'||!ready;
    $('sdStandardAwards').hidden=role==='manager'||!ready;
    if(ready)showAwards();
    showPanel(activePanel);
    const d=rules[role], table=el('table'), head=el('thead'), row=el('tr'), body=el('tbody');
    const unit=role==='sales'?'（元／門）':'（元／組）';
    const regional=role==='supervisor'&&ready;
    $('sdHighAwards').hidden=!regional;
    const lineRows=regional?supervisorPlan('line').rows:[];
    if(regional)showHighAwards(lineRows);
    for(const label of ['類別','競賽機型',...(regional?['全區上線月目標 ↓']:[]),...d.tiers.map(t=>t+unit),'空機（元／台）']){
      const th=el('th',label);th.scope='col';row.append(th);
    }
    head.append(row);table.append(head);
    const targets=regional?new Map(lineRows.filter(r=>r.award).map(r=>[r.award.name,r.target])):null;
    const items=regional?[...d.rows].sort((a,b)=>(targets.get(b.name)??-1)-(targets.get(a.name)??-1)):d.rows;
    for(const item of items){
      const tr=el('tr');
      tr.append(el('td',item.category));
      const name=el('th',item.name);name.scope='row';tr.append(name);
      if(regional)tr.append(el('td',fmt(targets.get(item.name))));
      for(const amount of item.amounts)tr.append(el('td','NT\u0024'+cash.format(amount)));
      body.append(tr);
    }
    table.append(body);
    $('sdScope').textContent=d.label+'｜'+d.unit;
    $('sdTable').replaceChildren(table);
    $('sdNotes').textContent='依 1 月 DS 手機銷售獎勵辦法第 '+d.source+' 頁。D+30 結算，依各角色原辦法取競賽總獎金前 80%。同額時依 KPI 總達成率排名。'+d.note;
  }
  let aux=[];
  const cleanText=x=>String(x).normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const currentRule=()=>rules[$('ruleRole').value];
  const allRows=d=>[...d.rows,...d.extraRows];
  const isSales=()=>$('ruleRole').value==='sales';
  const safeN=(id,def=null)=>{
    const e=$(id);
    if(e.validity?.badInput)return null;
    if(e.value==='')return def;
    return /^\d{1,6}$/.test(e.value)?Number(e.value):null;
  };
  function estimate(){
    const d=currentRule(),k=$('testModel').value,r=allRows(d).find(x=>x.key===k);
    const t=safeN('testTarget'),a=safeN('testActual'),p=safeN('testPersonal'),u=safeN('testDevice',0);
    const out=$('testResult');
    if(!r||!t||a===null||u===null||(isSales()&&(p===null||p>a))){
      out.textContent=isSales()?'請填店目標、全店上線數及個人上線數。個人上線不能高於全店。':'請填正整數月目標及累計上線台數。空機未填以 0 台試算。';return;
    }
    const levels=isSales()?[0,50,200]:d.tiers.map(x=>parseInt(x,10));
    const i=levels.findLastIndex(c=>a*100>=c*t),price=r.amounts[i]||0;
    const line=price*(isSales()?p:1),device=u*r.amounts.at(-1);
    const need=levels.find(c=>a*100<c*t);
    out.textContent='達成 '+rate(a/t)+'，'+(i<0?'未達起獎門檻':d.tiers[i]+' 級距')+'。專案 '+money(line)+' ＋ 空機 '+money(device)+' ＝ 加權前 '+money(line+device)+'。'+(need?'再補 '+(Math.ceil(t*need/100)-a)+' 台達 '+need+'%。':'已達最高級距。');
  }
  function rankEstimate(){
    const d=currentRule(),out=$('rankResult'),n=safeN('rankTotal'),k=safeN('rankPlace'),m=safeN('rankMoto',0),base=$('rankBase').value;
    const half=$('ruleRole').value==='manager'&&$('rankHalf').checked?2:1;
    const moto=m===null?null:m*d.moto/half;
    if(m===null||!n||!k||k>n||!/^\d{1,9}(\.\d{1,2})?$/.test(base)||Number(base)<=0){
      out.textContent='請填正數原始獎金、有效總人數與名次。'+(moto===null?'另案台數須為非負整數。':'moto 另案 '+money(moto)+'，不受排名限制。');return;
    }
    const idx=[20,50,70,80].findIndex(x=>k<=Math.ceil(x*n/100));
    const factor=(d.weights[idx]||0)/100;
    const subtotal=Number(base)*factor/half;
    out.textContent=(idx<0?'排名未入獎':'第 '+(idx+1)+' 級 × '+factor)+(half===2?'，共店折半':'')+'。手機競賽 '+money(subtotal)+' ＋ moto 另案 '+money(moto)+' ＝ 試算 '+money(subtotal+moto)+'。';
  }
  function renderGuide(){
    if(!rules)return;
    const n=Number($('guideN').value)||8;
    const sr=new Map(rules.supervisor.rows.map(r=>[r.key,r.amounts[2]]));
    const order=rules.manager.rows.slice().sort((a,b)=>b.amounts[2]-a.amounts[2]);
    const selected=order.slice(0,n),next=order[n];
    const store=selected.reduce((v,r)=>v+r.amounts[2],0);
    const district=selected.reduce((v,r)=>v+sr.get(r.key),0);
    const floor=Math.floor(district*9/10);
    $('guideTotals').replaceChildren(...[['店長原始',store],['督導原始',district],['督導 × 0.9',floor]].map(([key,value])=>{
      const box=el('div',key);box.append(el('strong',money(value)));return box;
    }));
    $('guideTable').replaceChildren(makeTable(['主攻機款組','店長','督導'],selected.map(r=>[r.name,money(r.amounts[2]),money(sr.get(r.key))])));
    const storeGap=store>9000?11000-store:9000-store;
    const gap=(g)=>g>0?'還差 '+money(g):'已達標';
    $('guideTip').textContent='店長追 '+money(store>9000?11000:9000)+' '+gap(storeGap)+'，督導折算追 $10,000 '+gap(10000-floor)+'。'+
      (n<9?'若再加上 '+next.name+' 達 100%，店長原始可達 '+money(store+next.amounts[2])+'，督導折算可達 '+money(Math.floor((district+sr.get(next.key))*9/10))+'。':'請依各店目標及每組跨級差額調整主攻順序。');
  }
  $('guideN').onchange=renderGuide;
  function renderRules(){
    if(!rules)return;
    renderGuide();
    const role=$('ruleRole').value,d=currentRule(),query=cleanText($('ruleSearch').value),cat=$('ruleCategory').value;
    const rows=allRows(d),shown=rows.filter(x=>query?cleanText(x.name+' '+x.key).includes(query):cat==='all'||(cat==='sd'?x.category!=='非KPI':x.category===cat));
    const unit=isSales()?'元／門':'元／組';
    $('ruleExplain').textContent=d.unit+d.note;
    $('ruleCount').textContent=(query?'全部分類搜尋':'顯示')+' '+shown.length+' 組　·　專案 '+unit+'，空機元／台';
    const box=$('ruleTable');box.replaceChildren();
    if(!shown.length)box.append(el('p','查無此機款。moto razr fold 等獨立競賽請見「競賽速查」。'));
    else{
      const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
      for(const name of ['競賽機型',...d.tiers,'空機／台']){const h=el('th',name);h.scope='col';head.append(h)}
      for(const r of shown){
        const tr=body.insertRow(),h=el('th'),b=el('button',r.name);
        h.scope='row';b.type='button';
        b.onclick=()=>{$('testModel').value=r.key;$('modelBox').open=true;estimate();$('modelBox').scrollIntoView({block:'center'})};
        h.append(el('small',r.category),b);tr.append(h);
        for(const v of r.amounts)tr.append(el('td',money(v)));
      }
      box.append(table);
    }
    $('janNote').textContent='依第 '+d.source+'、'+(d.source+1)+' 及第 16–17 頁。A57 單獨計獎，Reno17 與 Find X10 合計，Reno17 F 另列。主管親銷符合規定可領顧問獎。';
    const prev=$('testModel').value;
    fillSelect($('testModel'),rows.map(x=>[x.key,x.name]));
    $('testModel').value=prev||'A57';
    $('testTargetLabel').textContent=isSales()?'店目標':'月目標';
    $('testActualLabel').textContent=isSales()?'全店上線':'累計上線';
    $('testPersonalWrap').hidden=!isSales();
    $('rankHalfLabel').hidden=role!=='manager';
    $('rankRule').textContent=d.label+'｜前 20%、50%、70%、80% 的分級權重依序為 '+d.weights.map(v=>'×'+v/100).join('、')+'。未入榜手機獎金為 0 元。moto razr fold 另計每台 '+money(d.moto)+'，含空機。';
    estimate();rankEstimate();
  }
  function renderOther(){
    const q=cleanText($('auxSearch').value),shown=aux.filter(x=>cleanText([x.title,x.summary,...x.details].join(' ')).includes(q));
    $('auxCount').textContent='共 '+shown.length+' 則。點選標題可看資格與級距。配件列代表品項，完整料號依原表。';
    const list=$('auxList');list.replaceChildren();
    for(const x of shown){
      const d=el('details'),s=el('summary'),ul=el('ul');
      s.append(el('strong',x.title),el('small','第 '+x.page+' 頁'),el('p',x.summary));
      for(const t of x.details)ul.append(el('li',t));
      d.append(s,ul);d.open=!!q&&shown.length<=4;list.append(d);
    }
    if(!shown.length)list.append(el('p','查無符合的項目，請縮短關鍵字，或至「手機級距」查機款。'));
  }
  $('auxSearch').oninput=renderOther;
  $('auxReset').onclick=()=>{$('auxSearch').value='';renderOther()};
  $('ruleRole').onchange=renderRules;
  $('ruleCategory').onchange=()=>{$('ruleSearch').value='';renderRules()};
  $('ruleSearch').oninput=renderRules;
  for(const id of ['testTarget','testActual','testPersonal','testDevice','testModel'])$(id).oninput=estimate;
  for(const id of ['rankBase','rankPlace','rankTotal','rankMoto','rankHalf'])$(id).oninput=rankEstimate;
  function toggleUpload(open){
    $('decImport').hidden=!open;
    $('uploadToggle').setAttribute('aria-expanded',String(open));
    $('uploadToggle').textContent=open?'收合上傳區':'上傳日報';
    if(open)$('decImport').scrollIntoView({block:'nearest'});
  }
  $('uploadToggle').onclick=()=>toggleUpload($('decImport').hidden);
  $('waitUpload').onclick=()=>toggleUpload(true);
  $('waitRules').onclick=$('sdRulesButton').onclick=()=>showPanel('rules');
  $('sdOtherButton').onclick=()=>showPanel('other');
  document.querySelector('.nine-upload').onclick=()=>toggleUpload(true);

  // Monthly planning is separate from the two official reports. Never mix December sales into a January report.
  const wan=(()=>{
    const keys=['Pixel11Pro/11ProXL/11ProFold/10a','V80/V80Lite','Reno17F','A6x/A7Pro','A57','X10/Reno17','S26256G'];
    const short=['Pixel','V80','17F','A6x','A57','R17','S26'];
    const titles=['Pixel 10a／11 Pro 系列','V80／V80 Lite','Reno17 F','A6x／A7 Pro','Galaxy A57','Find X10／Reno17','S26 256G'];
    const origin={'A57':'12 月三星合併組','X10/Reno17':'12 月 Find X10','Reno17F':'12 月 Reno16 F'};
    const label={manager:'店長',sales:'同仁',supervisor:'督導'};
    const programs={
      manager:[[100,100,100,100,100,100,50],[200,200,120,120,120,120,120]],
      sales:[[3,2,1,0,1,3,2],[6,2,1,0,1,6,2]],
      supervisor:[[100,100,100,100,100,100,100],[100,100,100,100,120,100,100]]
    };
    const tabs={manager:'wanManager',sales:'wanSales',supervisor:'wanSupervisor'};
    const abbr=n=>({'台北新站前':'站前','台北忠孝東':'忠孝','台北天母':'天母','台北公館':'公館','台北東區':'東區','士林夜市':'夜市','天母德行東':'德東','台北後山埤':'後山','台北南京東':'南東'}[n]||n);
    const num=x=>Number.isSafeInteger(x)&&x>=0, positive=x=>num(x)&&x>0;
    const node=(t,x,c)=>{const a=el(t,x);if(c)a.className=c;return a};
    const select=(id,list,value)=>{fillSelect($(id),list);if(list.some(a=>a[0]===value))$(id).value=value;};
    const sum=xs=>xs.every(Number.isFinite)?xs.reduce((a,b)=>a+b,0):null;
    const cash2=x=>Number.isInteger(x)?money(x):'$'+x.toLocaleString('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2});
    const registered=()=>report.personalAsOf&&report.asOf===report.personalAsOf;
    const dayLabel=d=>d?'1/'+Number(d.slice(-2)):'待上傳';
    const plan=(v,q)=>positive(v)?Math.ceil(v*q/100):null;
    const yn=r=>['Y','N'].includes(r?.award)?r.award:'—';
    const price=(rule,sold,goal,who)=>{
      if(!positive(goal)||!num(sold))return null;
      const n=(who==='supervisor'?[80,90,100,120,200]:[50,80,100,120,200]).filter(p=>sold*100>=goal*p).length;
      return n?rule.amounts[n-1]:0;
    };
    const brief=(r,f)=>Number.isFinite(r?.projectedBonus)?'日報推估 '+money(r.projectedBonus)+' · 領獎 '+yn(r)+' · '+(r.projectedBonus*f>=10000?'金額已達':'差 '+money(Math.ceil(10000/f)-r.projectedBonus))+'（原始）':'推估獎金待日報 · 領獎 '+yn(r);
    let role='manager', share=null, generation=0;
    function source(store,k,regional=false,person=null){
      const i=report.models.indexOf(k), old=report.goalPreset, idx=old?.keys?.indexOf(k)??-1;
      const original=regional?old?.region:old?.stores?.find(s=>s.name===store?.name)?.goals;
      const daily=report.asOf?store?.line?.[i]?.[1]:null;
      const linked=registered()?person?.line?.[i]?.[1]:null;
      const fallback=original?.[idx],tmp=positive(fallback);
      if(positive(daily))return {goal:daily,tag:'1 月店點檔',jan:true,conflict:positive(linked)&&daily!==linked};
      if(positive(linked))return {goal:linked,tag:'1 月個人檔',jan:true};
      return {goal:tmp?fallback:null,tag:tmp?(origin[k]||'12 月同組'):'待目標',jan:false};
    }
    function scenario(who,store,b,person=null){
      const regional=who==='supervisor',personal=who==='sales',schedule=rules[who],rec=personal?person:store;
      const date=personal?report.personalAsOf:report.asOf, live=!!date&&!!rec;
      const half=who==='manager'&&$('wanHalf').checked;
      const multiplier=(b?schedule.weights[3]/100:1)/(half?2:1);
      const items=keys.map((k,i)=>{
        const {goal,tag,jan,conflict}=source(store,k,regional,person),ix=report.models.indexOf(k);
        const quota=programs[who][Number(b)][i],n=personal?quota:plan(goal,quota);
        const rule=schedule.rows.find(r=>r.key===k),sold=live&&num(rec.line?.[ix]?.[0])?rec.line[ix][0]:null;
        const need=num(sold)&&num(n)?Math.max(0,n-sold):null;
        const shopSold=registered()&&num(store?.line?.[ix]?.[0])?store.line[ix][0]:null;
        const halfGap=personal&&quota&&positive(goal)&&num(shopSold)&&num(need)&&!conflict?Math.max(0,plan(goal,50)-shopSold-need):null;
        const pay=personal?rule.amounts[1]*quota:price(rule,n,goal,who);
        const now=personal?(num(sold)&&num(shopSold)&&positive(goal)&&!conflict&&shopSold>=sold?sold*rule.amounts[shopSold*2<goal?0:shopSold>=2*goal?2:1]:null):price(rule,sold,goal,who);
        return {k,i,goal,tag,jan,conflict,quota,n,sold,need,pay,now,rule,halfGap,shopSold};
      });
      const raw=sum(items.map(x=>x.pay)), adj=raw===null?null:Math.round(raw*multiplier*100)/100;
      const actual=sum(items.map(x=>x.now)), units=sum(items.map(x=>x.n)),remain=sum(items.map(x=>x.need));
      return {items,raw,adj,actual,units,remain,rec,date,live,who,multiplier,half,name:regional?'北一二C':personal?(store.name+' '+(person?.name||'個人示例')):store.name};
    }
    function grid(parent,head,cls=''){
      const tbl=node('table',undefined,cls),hdr=el('thead'),line=el('tr'),body=el('tbody');
      for(const v of head){const th=el('th',v);th.scope='col';line.append(th);}
      hdr.append(line);tbl.append(hdr,body);parent.append(tbl);return {body,line};
    }
    function addRow(body,cells){
      const tr=el('tr');
      cells.forEach((v,i)=>{
        const cell=el(i?'td':'th'); if(!i)cell.scope='row';
        if(v!=null&&typeof v==='object')cell.append(v);else cell.textContent=v??'—';
        tr.append(cell);
      });
      body.append(tr);return tr;
    }
    const note=(box,txt,cls='w-help')=>box.append(node('div',txt,cls));
    const two=(main,sub)=>{const v=node('span',main);if(sub)v.append(el('small',sub));return v};
    const amountGap=(value,f)=>Number.isFinite(value)?Math.max(0,Math.ceil(10000/f)-value):null;
    const compare=(a,b)=>({N:0,'—':1,Y:2}[yn(a)]-{N:0,'—':1,Y:2}[yn(b)])||((b?.projectedBonus??-1)-(a?.projectedBonus??-1));
    const lineItems=(s,full=false)=>s.items.map((x,i)=>[full?titles[i]:short[i],fmt(s.live?x.need:x.n)]);
    function render(){
      if(!report||!rules)return;
      generation++;share=null;$('wanMessage').textContent='';$('wanText').hidden=true;$('wanText').value='';
      const b=$('wanScheme').value==='b',personal=role==='sales',district=role==='supervisor';
      const stores=report.stores,oldStore=$('wanStore').value;
      const sorted=[...stores].sort(compare);
      select('wanStore',sorted.map(s=>[s.name,s.name]),oldStore||p.get('store'));
      const shop=stores.find(x=>x.name===$('wanStore').value)||sorted[0];
      const people=report.people.filter(x=>x.store===shop.name).sort(compare);
      const opts=people.map((r,i)=>[String(i),r.name+' · '+yn(r)+' · '+money(r.projectedBonus)]);
      select('wanPerson',opts,$('wanPerson').value);
      const person=personal?people[Number($('wanPerson').value)]:null;
      $('wanMember').hidden=!personal||!people.length;$('wanPlace').hidden=district;$('wanShared').hidden=personal||district;
      $('wanPick').hidden=district;
      for(const k in tabs)$(tabs[k]).setAttribute('aria-pressed',String(k===role));
      const subject=district?report.region:shop;
      const s=scenario(role,subject,b,person);
      const date=report.asOf, total=s.items.filter(x=>x.jan).length;
      const all=sorted.map(store=>scenario('manager',store,b)), nJan=all.reduce((v,m)=>v+m.items.filter(x=>x.jan).length,0);
      const liveJan=role==='manager'?nJan===63&&source(report.region,'A57',true).jan:total===7;
      const stamp=liveJan?'1 月日報目標':!report.goalPreset?'部分目標待補':(role==='manager'?nJan:total)?'部分暫用 12 月':'暫用 12 月目標';
      const src=$('wanSource'), top=$('wanTop'), matrix=$('wanMatrix'),detail=$('wanDetail'),more=$('wanAll');
      for(const parent of [src,top,matrix,detail,more])parent.replaceChildren();
      const same=registered(), sync=same?'兩檔同日 · '+dayLabel(date):!date&&!report.personalAsOf?'尚無 1 月實績，先看整月規劃':'店點 '+dayLabel(date)+' ／ 個人 '+dayLabel(report.personalAsOf)+'，待同日兩檔';
      src.append(node('span',stamp,'w-badge'+(liveJan?' ok':'')),node('span',sync,same?'':'w-alert'));
      if(!liveJan&&report.goalPreset)note(src,'12/30 月目標 · A57 暫用舊三星合併組，Reno17 F 暫用 16 F，Find X10／Reno17 暫用 X10。1 月有效目標逐組優先。');
      if(personal&&!same&&report.personalAsOf)note(src,'只扣個人上線數。店點和個人日期不同，暫停合併試算單價。','w-alert');
      const mode=b?'B · 入榜最低倍率':'A · 原始獎金';
      const d=scenario('supervisor',report.region,b),a=d.items[4];
      const amountLine=m=>m.raw===null?'待補月目標':money(m.raw)+(m.multiplier!==1?' × '+m.multiplier.toFixed(2)+' ＝ '+cash2(m.adj):'');
      let intro;
      if(role==='manager'){
        intro=b?'Pixel、V80 各 200%，另五組各 120%':'前六組各 100%，S26 256G 達 50%';
        top.append(el('strong',intro));
        note(top,'九店'+(date?'尚需':'規劃')+'門數 · '+(date?'領獎 N 優先，點店名看明細':'點店名看預估獎金和門數')+'。全區 A57 '+(date?'尚差 '+fmt(a.need)+' 門':'規劃 '+fmt(a.n)+' 門')+'（'+a.quota+'%）。');
        const g=grid(matrix,['店點',...short,'合計',date?'日報推估':'七組原始',date?'原始差額':'方案金額'],'w-matrix');
        for(const idx of [9,10])g.line.children[idx].className='w-wide';
        g.line.children[5].className='w-a57';
        for(const m of all){
          const btn=node('button',undefined);btn.type='button';
          if(date)btn.append(node('span',yn(m.rec),'w-yn'));
          btn.append(el('span',abbr(m.name)));btn.setAttribute('aria-label','查看'+m.name+'主攻明細');
          btn.onclick=()=>{$('wanStore').value=m.name;render();$('wanPick').scrollIntoView({block:'start'});};
          const tr=addRow(g.body,[btn,...m.items.map(x=>fmt(date?x.need:x.n)),fmt(date?m.remain:m.units),date?money(m.rec?.projectedBonus):money(m.raw),date?money(amountGap(m.rec?.projectedBonus,m.multiplier)):money(m.adj)]);
          tr.dataset.yn=yn(m.rec);if(m.name===shop.name)tr.className='w-on';
          tr.children[5].className='w-a57';tr.children[8].className='w-group';
          for(const idx of [9,10])tr.children[idx].className='w-wide';
        }
        note(matrix,'Pixel 含 10a、11 Pro／Pro XL／Pro Fold。V80 含 Lite，17F 為 Reno17 F，A6x 含 A7 Pro，R17 含 Find X10，S26 限 256G。'+(date?'「—」為資料不足，差額以日報推估對照本方案所需原始獎金。':'尚未上傳店點日報，不帶入上月銷量、排名或獎金。'));
      }else if(personal){
        intro=b?'18 門 · Pixel 與 Find X10／Reno17 各 6 門':'12 門 · Pixel 與 Find X10／Reno17 各 3 門';
        top.append(el('strong',intro));note(top,'按各組門市達 50% 至未滿 200% 的單價，'+amountLine(s)+'。'+(people.length?'個人明細依 01-08-04 扣除已上線門數。':'個人名單待 01-08-04，先看每人建議配額。'));
        if(people.length){
          const gridPeople=grid(matrix,['同仁','領獎','推估','原始差額','待補門數'],'w-matrix');
          people.forEach((r,i)=>{
            const m=scenario('sales',shop,b,r),btn=node('button',r.name);btn.type='button';
            btn.onclick=()=>{$('wanPerson').value=String(i);render();$('wanPick').scrollIntoView({block:'start'});};
            const tr=addRow(gridPeople.body,[btn,yn(r),money(r.projectedBonus),money(amountGap(r.projectedBonus,s.multiplier)),fmt(m.remain)]);
            tr.dataset.yn=yn(r);if(r===person)tr.className='w-on';
          });
        }
      }else{
        intro=b?'全區 A57 達 120%，其餘六組達 100%':'全區七組各達 100%';
        top.append(el('strong',intro));note(top,'A57 月目標 '+fmt(a.goal)+' 門 → 方案 '+fmt(a.n)+' 門'+(date?'，已上線 '+fmt(a.sold)+'，還差 '+fmt(a.need)+' 門。':'。')+'按督導區彙總列獨立計算。');
      }
      detail.append(el('h3',s.name+' · '+mode));
      if(s.live)note(detail,brief(s.rec,s.multiplier)+' · 排名 '+fmt(s.rec.rank));
      const t=grid(detail,['主攻機款',personal?'店目標':'月目標','規劃','已售','還差','方案獎金'],'w-detail');
      for(const x of s.items){
        const row=addRow(t.body,[two(titles[x.i],x.k==='A6x/A7Pro'?'A6x 限 6G／128G':x.i===0?'不含 11 標準版':null),
          two(fmt(x.goal),x.jan?'1 月':positive(x.goal)?'暫用':'待補'),
          two(fmt(x.n),personal?'每門 '+money(x.rule.amounts[1]):x.quota+'%'),
          fmt(x.sold),node('span',fmt(x.need),'w-value'),money(x.pay)]);
        if(x.k==='A57')row.className='w-a57';
      }
      const end=node('div',undefined,'w-sum w-line');
      end.append(el('span','方案 '+fmt(s.units)+' 門'+(s.live?' · 尚差 '+fmt(s.remain)+' 門':'')),el('strong',amountLine(s)));
      detail.append(end);
      if(s.adj!==null&&s.adj<10000)note(detail,'共店折半後，此方案距萬元仍差 '+money(10000-s.adj)+'。','w-alert');
      if(s.live&&s.actual!==null)note(detail,'已售七組原始試算 '+money(s.actual)+'。日報推估包含其他組別，配額差額按上表逐組扣除，超額不跨組相抵。');
      else if(s.live)note(detail,'「—」為缺少實績、目標或同日資料。待補門數僅針對此一搭配。');
      if(personal){
        const support=s.items.filter(x=>x.halfGap>0).map(x=>short[x.i]+' '+x.halfGap+' 門');
        if(s.items.some(x=>x.conflict))note(detail,'兩檔店目標不一致，請核對原檔。受影響組別暫不試算已售獎金。','w-alert');
        if(support.length)note(detail,'完成個人待補後，店內仍需補到 50% 才能套用上表單價 · '+support.join('、'),'w-alert');
        note(detail,'個人門數為建議搭配。低於 50% 的組別單價較低，達 200% 另有加碼。排除富邦推介與導引至直營上線。');
      }else if(district){
        const x=source(subject,'Pixel11',true);
        const alt=rules.supervisor.rows.find(t=>t.key==='Pixel11');
        const extra=plan(x.goal,80),qty=report.region?.line?.[report.models.indexOf('Pixel11')]?.[0];
        note(detail,'另一種搭配 · 七組各達 100%，再讓 Pixel 11 標準版達 80%（'+fmt(extra)+' 門'+(x.jan?'':'，'+x.tag)+(num(qty)&&num(extra)?'，差 '+Math.max(0,extra-qty)+' 門':'')+'），可加 '+money(alt.amounts[0])+' 起。督導首級為 80%。');
      }else note(detail,'A57 獨立計獎。S26 限 256G。折半選項僅套用在本頁的店長試算，不改日報原值。');
      const table=grid(more,['機款組','月目標','來源'],'w-all');
      for(const r of allRows(rules.manager)){
        const v=source(subject,r.key,district,person);
        addRow(table.body,[r.name,fmt(v.goal),v.tag]);
      }
      const lines=[['北一二C｜1 月'+label[role]+'萬元主攻',mode],[stamp+' · '+(s.date?'截至 '+dayLabel(s.date):'月初規劃'),s.live?'尚差門數':'規劃門數'],[intro]];
      if(role==='manager'){
        lines.push(['店點　'+short.join(' / ')+'　合計']);
        for(const m of all)lines.push([abbr(m.name)+(date?' '+yn(m.rec):'')+'　'+lineItems(m).map(t=>t[1]).join(' / ')+'　'+fmt(m.live?m.remain:m.units)]);
        lines.push(['全區 A57 '+a.quota+'% · '+(date?'差 '+fmt(a.need):'規劃 '+fmt(a.n))+' 門']);
        lines.push(['17F 為 Reno17 F，R17 含 Find X10，S26 限 256G。']);
        if(s.half)lines.push(['共店折半，須另補足萬元差額。']);
      }else{
        lines.push([s.name,s.live?'領獎 '+yn(s.rec)+' · 推估 '+money(s.rec.projectedBonus):'']);
        for(const [name,n] of lineItems(s,true))lines.push([name,n+' 門']);
        lines.push(['全月方案 '+fmt(s.units)+' 門',amountLine(s)]);
        if(personal)lines.push(['每門單價按各組店達 50% 至未滿 200% 試算。']);
      }
      if(!liveJan&&report.goalPreset)lines.push(['暫用 12 月目標，A57 參考原三星合併組。']);
      lines.push(['限前 80% 入榜 · 依正式公告及 D+30 結算']);
      share={lines,name:'北一二C_Y2701_'+label[role]+'萬元主攻_'+(b?'B':'A')};
    }
    function clear(){
      generation++;share=null;role='manager';
      for(const id of ['wanStore','wanPerson','wanTop','wanDetail','wanMatrix','wanAll','wanMessage','wanSource'])$(id).replaceChildren();
      $('wanScheme').value='a';$('wanText').value='';$('wanText').hidden=true;$('wanHalf').checked=false;$('wanMore').open=false;
    }
    for(const k in tabs)$(tabs[k]).onclick=()=>{role=k;render()};
    for(const id of ['wanScheme','wanHalf','wanPerson','wanStore'])$(id).onchange=()=>{if(id==='wanStore')$('wanPerson').replaceChildren();render();};
    $('wanUpload').onclick=()=>toggleUpload(true);
    $('wanCopy').onclick=async()=>{
      if(!share)return;
      const g=generation,txt=share.lines.map(row=>row.join('　')).join('\n');
      try{await navigator.clipboard.writeText(txt);if(g===generation)$('wanMessage').textContent='已複製群組提醒。'}
      catch{if(g!==generation)return;$('wanText').value=txt;$('wanText').hidden=false;$('wanText').select();$('wanMessage').textContent='請複製下方文字。';}
    };
    $('wanDownload').onclick=async()=>{
      if(!share)return;
      const g=generation,{lines,name}=share;
      try{
        const c=el('canvas');c.width=1280;c.height=lines.length*79+42;
        const a=c.getContext('2d');a.fillStyle='#113f42';a.fillRect(0,0,c.width,c.height);
        lines.forEach((row,i)=>{
          const y=20+i*79;
          a.fillStyle=i<2?'#113f42':i===2?'#c6ecdf':row[0].includes('A57')?'#fff1dd':i%2?'#edf6f4':'#ffffff';
          a.fillRect(20,y,1240,79);
          a.font=(i===0?'bold 40px ':'bold 34px ')+'"Microsoft JhengHei","Noto Sans CJK TC",sans-serif';
          a.fillStyle=i<2?'#ffffff':'#123f43';a.textAlign='left';
          const cells=role==='manager'&&i>=3&&i<=12;
          if(cells){
            const [place,values,total]=row[0].split('　');
            a.fillText(place,46,y+52,174);a.textAlign='center';
            values.split(' / ').forEach((v,idx)=>{a.fillStyle=idx===4?'#a2460b':'#123f43';a.fillText(v,255+idx*133,y+52,130)});
            a.fillText(total,1182,y+52,120);
          }else{
            a.fillText(row[0],46,y+52,row[1]?695:1180);
            if(row[1]){a.textAlign='right';a.fillText(row[1],1230,y+52,481);}
          }
        });
        const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(g!==generation)return;if(!blob)throw Error();
        const url=URL.createObjectURL(blob),link=el('a');link.download=name+'.png';link.href=url;document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1500);$('wanMessage').textContent='已產生萬元主攻圖片。';
      }catch{if(g===generation)$('wanMessage').textContent='圖片無法產生，請改用複製群組提醒。';}
    };
    return {render,clear,pick(k){if(tabs[k])role=k;},refresh(){ $('wanPerson').replaceChildren(); }};
  })();

  $('sdWanButton').onclick=()=>showPanel('wan');
  $('waitWan').onclick=()=>{wan.pick(activePanel==='regular'?selectedRole:'manager');showPanel('wan')};
  let revision=null, pending=new Map(), selection=0, busy=false;
  function showPanel(view){
    if(view==='auto')view='wan';
    activePanel=view;
    const isPlan=view==='plan',isOverview=view==='overview';
    const personal=view==='regular'&&selectedRole==='sales';
    const waiting=['plan','overview','regular'].includes(view)&&!(personal?report.personalAsOf:report.asOf);
    for(const [button,panel] of [['sdPlanButton','plan'],['sdOverviewButton','overview'],['sdRulesButton','rules'],['sdOtherButton','other']])$(button).setAttribute('aria-pressed',String(view===panel));
    $('sdTarget').hidden=!isPlan||waiting;
    $('sdOverview').hidden=!isOverview||waiting;
    $('sdWorkspace').classList.toggle('nine-open',isOverview&&!waiting);
    $('sdRegular').hidden=view!=='regular'||waiting;
    $('janWait').hidden=!waiting;
    $('sdWanButton').setAttribute('aria-pressed',String(view==='wan'));
    $('janWan').hidden=view!=='wan';
    if(view==='wan')wan.render();
    $('janRules').hidden=view!=='rules';
    $('janOther').hidden=view!=='other';
    if(view==='rules')renderRules();
    if(view==='other')renderOther();
    if(waiting){
      $('janWaitTitle').textContent=personal?'等待 1 月個人日報':'等待 1 月店點日報';
      $('janWaitInfo').textContent=personal?'上傳 01-08-04 可看個人排名與獎金。同日的 01-08-03 可用於機款追分。':'發布 01-08-03 後，九店及督導區會依 1 月目標與實績試算。每店先追 $9,000，超過後追 $11,000。督導區以 $10,000 為目標。';
      $('janWaitShops').replaceChildren(...report.stores.map(x=>{const v=el('div',x.name);v.append(el('small',personal?'個人獎金待更新':'A57 與台獎待更新'));return v}));
    }
    for(const name of names)roleButtons[name].setAttribute('aria-pressed',String(view==='regular'&&name===selectedRole));
    if(isPlan&&!window.JanuaryTargetUI)$('goalWarn').textContent='追分工具尚未載入，請重新整理網頁。';
    if(isOverview&&!window.JanuaryOverviewUI)$('nineStatus').textContent='九店總覽尚未載入，請重新整理網頁。';
  }
  $('sdPlanButton').onclick=()=>showPanel('plan');
  $('sdOverviewButton').onclick=()=>showPanel('overview');
  $('sdDistrictButton').onclick=()=>{showPanel('overview');$('sdRoleGroup').scrollIntoView({block:'start'});};
  function openStorePlan(name,day,items){
    showPanel('plan');
    if(!window.JanuaryTargetUI)return;
    $('goalStore').value=name;$('goalDate').value=String(day);$('goalBasis').value='projected';
    if(items&&window.JanuaryTargetUI.showJoint)window.JanuaryTargetUI.showJoint(items);
    else $('goalStore').dispatchEvent(new Event('change'));
    $('sdRoleGroup').scrollIntoView({block:'start'});
  }
  const filesInput=$('decReportFiles'), publish=$('decPublish'), reload=$('decReload');
  function message(text,error=false){
    const status=$('decUploadStatus');status.textContent=text;status.classList.toggle('error',error);
  }
  const pairMismatch=()=>pending.size===2&&pending.get('store').part.asOf!==pending.get('personal').part.asOf;
  function updateControls(){
    filesInput.disabled=busy;publish.disabled=busy||!pending.size||pairMismatch()||!Number.isSafeInteger(revision);
    reload.disabled=busy||!report;
    const preview=$('decPreview');
    preview.replaceChildren(...Array.from(pending.values(),({part,filename})=>{
      const label=part.kind==='store'?'01-08-03 店點｜北一二C＋'+part.stores.length+' 店':'01-08-04 個人｜'+part.people.length+' 人';
      return el('li',label+'｜截至 '+part.asOf+'｜'+filename);
    }));
    preview.hidden=!pending.size;
  }
  function cancelImport(){
    selection++;pending.clear();busy=false;filesInput.value='';updateControls();message('');
  }
  filesInput.onchange=async()=>{
    const files=Array.from(filesInput.files||[]);
    if(!files.length||!report||busy)return;
    const turn=++selection;
    busy=true;updateControls();message('正在讀取日報…');
    try{
      if(files.length>2)throw Error('每次可選一份店點檔和一份個人檔。');
      const parts=new Map();
      for(const file of files){
        if(!/\.xls[xm]$/i.test(file.name))throw Error('請使用 Excel .xlsx 或 .xlsm 日報。');
        if(file.size>16*1024*1024)throw Error('單份檔案超過 16 MB，請使用北一二C日報。');
        const sheets=await window.readBonusXlsx(await file.arrayBuffer());
        const part=JanuaryImport.parse(sheets,report.models,report.stores.map(s=>s.name));
        const current=part.kind==='store'?report.asOf:(report.personalAsOf);
        if(part.asOf<current)throw Error(file.name+' 早於已發布的 '+current+'。');
        if(parts.has(part.kind))throw Error('這次選到兩份同類日報，請各選一份。');
        parts.set(part.kind,{part,filename:file.name});
      }
      if(turn!==selection)return;
      for(const [kind,value] of parts)pending.set(kind,value);
      if(pairMismatch()){message('兩份日報截至日不同，請重新選取其中一份，兩檔同日才可一起發布。',true);return;}
      const candidate=pending.get('store')?.part;
      const numFallback=candidate?[candidate.region,...candidate.stores].reduce((a,s)=>a+s.line.filter(r=>!(r[1]>0)).length,0):0;
      message((pending.size===2?'兩份同日，已核對九店。':'目前只有一份，請再選另一份或單獨補檔。')+(numFallback?'店點及全區共 '+numFallback+' 個目標空白或為 0，萬元主攻將標示暫用或待補。':'')+'核對下方筆數與日期，再按「確認發布至 1 月」。');
    }catch(e){if(turn===selection){pending.clear();message(e.message,true);}}
    finally{if(turn===selection){filesInput.value='';busy=false;updateControls();}}
  };
  function applyReport(latest,version){
    if(latest?.period!=='2027-01'||latest.models?.length!==49||latest.stores?.length!==9||!Array.isArray(latest.people)||
        (latest.asOf&&!latest.region)||(latest.personalAsOf&&!latest.people.length))throw Error('1 月日報資料格式不符。');
    const oldScope=$('sdStoreFilter').value;
    report=latest;revision=version;wan.refresh();
    if(report.asOf){
      JanuaryStoreBoard.bind(report,rules.manager);
      window.JanuaryTargetUI.bind(report,rules.manager,JanuaryStoreBoard.modelKey,p.get('store'));
      window.JanuaryOverviewUI.bind(report,rules.manager,JanuaryStoreBoard.modelKey,openStorePlan,rules.supervisor);
    }
    $('sdReportDate').textContent='店點 '+(report.asOf||'待上傳')+'　／　個人 '+(report.personalAsOf||'待上傳');
    fillSelect($('sdStoreFilter'),[['','全部店點'],...report.stores.map(s=>[s.name,s.name])]);
    if(report.stores.some(s=>s.name===oldScope))$('sdStoreFilter').value=oldScope;
    render(selectedRole);updateControls();
  }
  publish.onclick=async()=>{
    if(busy||!pending.size||!report||pairMismatch()||!Number.isSafeInteger(revision))return;
    const turn=++selection;busy=true;updateControls();message('正在發布…');
    try{
      const saved=await get('n12c-bonus-january-sd/publish',{revision,parts:Array.from(pending.values(),x=>x.part)});
      if(turn!==selection)return;
      if(activePanel!=='wan'&&!report.asOf&&saved.report.asOf)activePanel='overview';else if(activePanel!=='wan'&&!report.personalAsOf&&saved.report.personalAsOf&&!saved.report.asOf){activePanel='regular';selectedRole='sales'}
      applyReport(saved.report,saved.revision);pending.clear();message(report.asOf&&report.asOf===report.personalAsOf?'兩份同日，萬元主攻與日報已更新。':'已發布單份日報。請補同日另一份，兩檔同日再合併試算。');
    }catch(e){if(turn===selection){if(e.status===401||e.status===403)return reset(e.message);if(e.status===409)revision=null;message(e.message,true);}}
    finally{if(turn===selection){busy=false;updateControls();}}
  };
  reload.onclick=async()=>{
    if(busy||!report)return;
    const turn=++selection;busy=true;updateControls();message('正在重讀已發布資料…');
    try{
      const data=await get('n12c-bonus-january-sd/data');
      if(turn!==selection)return;
      applyReport(data.report,data.revision);pending.clear();message('已重讀共用日報。');
    }catch(e){if(turn===selection){if(e.status===401||e.status===403)return reset(e.message);message(e.message,true);}}
    finally{if(turn===selection){busy=false;updateControls();}}
  };
  async function show(s){
    if(s?.role!=='admin'||!s.token||!(Date.parse(s.expires_at)>Date.now()))throw Error('請以原管理員帳號登入。');
    const current=++attempt;token=s.token;
    const data=await get('n12c-bonus-january-sd/data');
    if(current!==attempt)return;
    if(data.period!=='2027-01'||![...names,'director'].every(k=>data.roles?.[k]?.rows?.length===21&&data.roles[k].extraRows?.length===28)||!Array.isArray(data.aux))throw Error('1 月金額資料格式不符，未顯示。');
    rules=data.roles;aux=data.aux;
    $('personalFocus').value='all';
    applyReport(data.report,data.revision);
    try{sessionStorage.setItem(key,JSON.stringify(s));}catch{}
    $('login').hidden=true;$('sdWorkspace').hidden=false;$('logout').hidden=false;
  }
  for(const role of names)roleButtons[role].onclick=()=>{activePanel='regular';render(role);};
  $('togglePassword').onclick=()=>{const pass=$('password');pass.type=pass.type==='password'?'text':'password';$('togglePassword').textContent=pass.type==='password'?'顯示':'隱藏';};
  $('logout').onclick=async()=>{const revoke=get('n12c-bonus-api/logout',{});reset();try{await revoke;}catch{}};
  $('loginForm').onsubmit=async e=>{
    e.preventDefault();const submit=$('loginSubmit');if(submit.disabled)return;submit.disabled=true;$('loginError').textContent='';
    try{
      const password=$('password').value;$('password').value='';token=null;
      const s=await get('n12c-bonus-api/admin-login',{employee_id:$('employee').value.trim(),password});
      await show(s);
    }catch(err){reset(err.message);}finally{submit.disabled=false;}
  };
  (async()=>{try{
    const s=JSON.parse(sessionStorage.getItem(key)||'null');
    if(s?.role==='admin'&&Date.parse(s.expires_at)>Date.now()){
      $('loginSubmit').disabled=true;
      try{await show(s);}finally{$('loginSubmit').disabled=false;}
    }
  }catch(err){reset(err.message);}})();
})();
