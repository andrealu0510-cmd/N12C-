/* One snapshot for the admin view, phone image and LINE reminder. No stored sales data. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const core=node?require('./december-target.js'):root.DecemberTarget;
  const models={
    'Pixel11Pro/11ProXL/11ProFold/10a':['10a組','Pixel 10a、11 Pro、11 Pro XL、11 Pro Fold'],
    Pixel10:['Pixel10'],Pixel11:['Pixel11'],X10:['Find X10'],X500:['X500'],
    '18Pro/1VIII':['18P組','小米 18 Pro、Sony 1 VIII'],
    'V80/V80Lite':['V80組','V80、V80 Lite'],Reno16F:['Reno16F'],
    '10VIII':['Sony 10 VIII'],S26256G:['S26 256G'],
    'S26/Fold8/Flip8/A57':['三星組','S26（排除 S26 256G）、Fold8 系列、Flip8、A57'],
    Y32:['Y32'],'A6x/A7Pro':['A6組','A6x 6G/128G、A7 Pro'],
    'Note17Pro/Note17':['Note17組','Redmi Note 17、17 Pro'],
    'A27/A17':['A27/A17'],Y21:['Y21'],Streamer:['Streamer'],
    'Watch4/Watch5':['Watch4/5'],'myFirst/TCL':['兒錶組','myFirst、咖波 TCL']
  };
  const valid=n=>Number.isFinite(n)&&n>=0;
  const money=n=>valid(n)?'$'+n.toLocaleString('zh-TW'):'—';
  const order=a=>a==='N'?0:a==='Y'?2:1;
  function build(report,schedule,keyOf,day){
    const last=Number(report?.asOf?.slice(-2));
    if(!/^2026-12-(0[1-9]|[12]\d|3[01])$/.test(report?.asOf)||!report.stores?.length||
       !Number.isInteger(day)||day<last||day>31)throw Error('請確認 12 月店點日報與目標日。');
    const rows=report.stores.map(s=>{
      const projected=valid(s.projectedBonus)?s.projectedBonus:null;
      const target=core.targetFor(projected);
      const row={name:s.name,award:['Y','N'].includes(s.award)?s.award:'—',projected,target,
        gap:projected===null?null:Math.max(0,target-projected),items:[],qty:0,shortfall:0,error:''};
      if(last===31)return {...row,closed:true};
      try{
        const plan=core.solve(core.prepare(report,s,schedule,keyOf),day,'projected');
        row.qty=plan.qty;
        row.items=plan.details.filter(x=>x.qty>0).map(x=>({
          key:x.key,name:x.name,short:models[x.key]?.[0]||x.name,qty:x.qty
        }));
        row.shortfall=plan.short;
        row.after=plan.projected;
        row.baseline=plan.baseline;
      }catch(error){row.error=error.message||'級距或日報資料有缺漏';}
      return row;
    });
    rows.sort((a,b)=>order(a.award)-order(b.award)||(a.target??Infinity)-(b.target??Infinity)||
      (b.gap??-1)-(a.gap??-1)||
      (a.projected??Infinity)-(b.projected??Infinity));
    const used=new Set(rows.flatMap(r=>r.items.map(x=>x.key)));
    const legend=Object.entries(models).filter(([k,v])=>v[1]&&used.has(k)).map(([,v])=>v.join('＝'));
    return {rows,last,day,asOf:report.asOf,legend,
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
    if(r.qty)return (r.shortfall?'可補':r.gap?'補':'守')+r.qty+'台';
    if(r.shortfall)return '仍不足';
    return r.award==='N'?'追排名':'免補';
  }
  function tags(r){
    const t=r.items.map(x=>x.short+'×'+x.qty);
    if(r.shortfall)t.push('補後仍差'+money(r.shortfall));
    if(r.error)t.push('日報或級距需核對');
    return t;
  }
  const gapText=r=>r.gap===null?'—':r.gap?'差'+money(r.gap):'達標';
  function reminder(m){
    const out=['【北一二C｜九店追分】',
      '12/'+m.last+' 推估｜N '+m.no+' 店｜'+(m.last===31?'本月結束':'至 12/'+m.day+' 共補 '+m.total+' 台')];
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
    if(m.rows.some(r=>r.gap===0&&r.qty))out.push('「守」為維持達標需補的台數。');
    out.push('專案上線含目標日，領獎依排名及結算。');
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
      const lines=wrap(tags(r),352,13,600,'   ');
      return {r,lines,h:lines.length?32+lines.length*18:36};
    });
    const legend=m.legend.flatMap(line=>wrap(Array.from(line),360,12,500,''));
    if(m.errors)legend.push('合計不含 '+m.errors+' 家待核對門市。');
    const h=118+layout.reduce((a,x)=>a+x.h,0)+legend.length*17+54;
    canvas.width=width*scale;canvas.height=h*scale;
    ctx.scale(scale,scale);
    const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    function text(s,x,y,n,w,color,align='left',limit=360){
      font(n,w);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
      ctx.fillText(s,x,y,limit);
    }
    rect(0,0,width,h,'#ffffff');
    rect(0,0,width,89,'#103f43');
    text('北一二C   /   12 月台獎',15,17,12,600,'#d4ebe6');
    text('12/'+m.last+' 日報',375,17,12,600,'#d4ebe6','right');
    text('九店追分總覽',14,44,23,800,'#ffffff');
    text(m.goals.map(g=>money(g.target)+' × '+g.count+'店').join('   '),375,44,14,700,'#ffe4aa','right',211);
    text('未領獎 '+m.no+' 店   ·   低於目標 '+m.under+' 店',15,73,13,600,'#ffffff','left',190);
    text(m.last===31?'本月已結束':'至 12/'+m.day+' 共補 '+m.total+' 台',375,73,13,700,'#ffe4aa','right',165);
    rect(0,89,width,29,'#e6efee');
    text('店點 / 領獎',15,103,12,700,muted);
    text('目前推估',179,103,12,700,muted,'right');
    text('目標',247,103,12,700,muted,'right');
    text('差額',311,103,12,700,muted,'right');
    text('主攻',374,103,12,700,muted,'right');
    let y=118;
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
      lines.forEach((l,i)=>text(l,15,y+36+18*i,13,600,r.error?red:ink,'left',358));
      y+=h;
      rect(12,y-0.65,width-24,0.65,'#d5e4e2');
    });
    rect(0,y,width,h-y,'#edf4f3');y+=16;
    legend.forEach(l=>{text(l,15,y,12,500,muted);y+=17;});
    text(m.rows.some(r=>r.gap===0&&r.qty)?'主攻為專案上線量，「守」為維持達標需補的台數。':'差額按日報推估，主攻為目標日需補的專案上線台數。',15,y+2,12,500,muted);
    text('金額達標仍須看排名，實領以營管結算為準。',15,y+20,12,500,muted);
    return canvas;
  }
  const api={build,money,tags,action,gapText,reminder,draw};
  if(node)module.exports=api;else root.DecemberOverview=api;
})(globalThis);
