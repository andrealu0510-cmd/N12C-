/* The overview always reflects published data, independent of single-store drafts. */
(function(root){
  'use strict';
  const $=key=>document.getElementById('nine'+key), O=root.DecemberOverview;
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
    if(r.target===root.DecemberTarget.upperTarget)target.classList.add('nine-upper');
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
      el('p','至 12/'+m.day+' 若無新增，原始推估 '+$m(d.baseline)+'，距 '+$m(d.rawGoal)+' '+gap(d.rawGoal-d.baseline)+'。完成後原始實績 '+$m(d.actualAfter)+'，推估 '+$m(d.after)+'。'));
    const groups=new Map();
    for(const r of m.rows)for(const x of r.items)groups.set(x.short,(groups.get(x.short)||0)+x.qty);
    const tasks=[...groups].sort((a,b)=>b[1]-a[1]).map(([s,n])=>s+'×'+n);
    details.append(el('strong','全區主攻共 '+m.total+' 台，已分配至九店'),el('p',tasks.join('、')||'免補'),
      el('strong','A57 組推估 100% 需新增 '+d.to100+' 台，已派 '+d.a57.planned+' 台'),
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
    $('Source').textContent='12/'+m.last+' 日報 · '+m.goals.map(g=>O.money(g.target)+'×'+g.count+'店').join('／');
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
      for(let d=Math.min(31,last+1);d<=31;d++)dates.push(new Option('12/'+d,String(d)));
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
      const a=el('a');a.download='北一二C_九店'+(m.region?'督導'+m.region.goal+'_A57組':'追分')+'_'+m.asOf+'_主攻12'+String(m.day).padStart(2,'0')+'.png';
      a.href=imageURL;document.body.append(a);a.click();a.remove();
      $('Status').textContent='圖片已產生。若未自動下載，可開啟原圖儲存。';
    }catch{
      if(generation===current)$('Status').textContent='圖片下載失敗，請重試或複製群組提醒。';
    }finally{if(generation===current)$('Download').disabled=false;}
  }
  root.DecemberOverviewUI={bind,clear};
})(window);
