const DecemberPersonalChase = (() => {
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
      const index=report.models.indexOf(DecemberStoreBoard.modelKey(r.name));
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
      const {canvas,rect,text}=DecemberStoreBoard.drawing(width,height,2);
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
