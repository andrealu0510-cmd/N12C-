/* Admin-only view. Planning inputs are discarded when a report is bound or on logout. */
(function(root){
  'use strict';
  const $=id=>document.getElementById('goal'+id);
  const C=root.DecemberTarget;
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
    .replace('Samsung S26系列 & Z Fold8系列 & Z Flip8 & A57(不含S26 256G)','A57／S26 系列／Fold8 系列／Flip8（不含 S26 256G）')
    .replace('vivo V80 & vivo V80 Lite','vivo V80／V80 Lite').replaceAll('/','／').replace(' & ','／');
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
        $('Outcome').append(node('strong','12 月已結束，實績'+gap(target-s.actualBonus)+'。請以最終結算為準。'));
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
    const key='S26/Fold8/Flip8/A57',entry=plan?.details.find(z=>z.key===key);
    const manual=entry?.l||0,auto=entry?.qty||0,skip=edits?.get(key)?.skip;
    const a=C.a57Status?.(data,plan?.day??31,plan?.mode??'actual',manual+auto);
    if(!a){
      const hint='A57 組待核對，請重新整理並確認日報。';
      $('Outcome').append(node('div',hint,'goal-a57'));
      return [hint];
    }
    const title='A57 組｜上線 '+a.sold+'／月目標 '+a.goal+' 台';
    const group='A57、S26 系列、Fold8 系列、Flip8 合計，S26 256G 另計。';
    const lines=[title];
    if(plan){
      const basis=plan.mode==='actual'?'實績':'12/'+plan.day+' 推估';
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
      const act=r.mode==='actual',which=act?'實績':'推估',date='12/'+r.day;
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
      const text=['【'+s.name+'｜台獎追分】','日報截至 12/'+data.last+'，領獎 '+(s.award||'—')+'，實績 '+cash(s.actualBonus)+'，推估 '+cash(s.projectedBonus),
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
      for(let i=Math.min(31,last+1);i<=31;i++)dates.push(new Option('12/'+i,String(i)));
      $('Date').replaceChildren(...dates);
      $('Date').value=String(day>last?day:last<26?26:31);
      $('Source').textContent='01-08-03 店點日報 · 截至 '+latest.asOf.replaceAll('-','/')+' · '+stores.length+' 店';
      $('Store').onchange=()=>selectStore();$('Basis').onchange=$('Date').onchange=()=>update();
      $('Clear').onclick=()=>{drafts.delete($('Store').value);selectStore();};
      $('Copy').onclick=copy;
      selectStore();
    }catch{
      resetResult();$('Warn').textContent='追分試算暫時無法載入，請重讀已發布的 12 月店點日報。';
    }
  }
  root.DecemberTargetUI={bind,clear,showJoint:items=>selectStore(items)};
})(window);
