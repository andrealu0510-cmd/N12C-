/* One snapshot for the admin view, phone image and LINE reminder. No stored sales data. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const core=node?require('./december-target.js'):root.DecemberTarget;
  const district=node?require('./december-district.js'):root.DecemberDistrict;
  const A=core.a57Key;
  const models={
    'Pixel11Pro/11ProXL/11ProFold/10a':['10a組','Pixel 10a、11 Pro、11 Pro XL、11 Pro Fold'],
    Pixel10:['Pixel10'],Pixel11:['Pixel11'],X10:['Find X10'],X500:['X500'],
    '18Pro/1VIII':['18P組','小米 18 Pro、Sony 1 VIII'],
    'V80/V80Lite':['V80組','V80、V80 Lite'],Reno16F:['Reno16F'],
    '10VIII':['Sony 10 VIII'],S26256G:['S26 256G'],
    'S26/Fold8/Flip8/A57':['A57組','A57、S26（不含 256G）、Fold8 系列、Flip8'],
    Y32:['Y32'],'A6x/A7Pro':['A6組','A6x 6G/128G、A7 Pro'],
    'Note17Pro/Note17':['Note17組','Redmi Note 17、17 Pro'],
    'A27/A17':['A27/A17'],Y21:['Y21'],Streamer:['Streamer'],
    'Watch4/Watch5':['Watch4/5'],'myFirst/TCL':['兒錶組','myFirst、咖波 TCL']
  };
  const valid=n=>Number.isFinite(n)&&n>=0;
  const money=n=>valid(n)?'$'+n.toLocaleString('zh-TW'):'—';
  const order=a=>a==='N'?0:a==='Y'?2:1;
  function build(report,schedule,keyOf,day,supervisor,goal=10000,focus=true){
    const last=Number(report?.asOf?.slice(-2));
    if(!/^2026-12-(0[1-9]|[12]\d|3[01])$/.test(report?.asOf)||!report.stores?.length||
       !Number.isInteger(day)||day<last||day>31)throw Error('請確認 12 月店點日報與目標日。');
    const entries=new Map();
    const rows=report.stores.map(s=>{
      const projected=valid(s.projectedBonus)?s.projectedBonus:null;
      const target=core.targetFor(projected);
      const row={name:s.name,award:['Y','N'].includes(s.award)?s.award:'—',projected,target,
        gap:projected===null?null:Math.max(0,target-projected),items:[],qty:0,shortfall:0,error:''};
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
      t.unshift('A57組 '+a.sold+'/'+a.goal+(r.closed?'':a.planned?' 派'+a.planned:a.need?' 備'+a.need:' 滿級'));
    }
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
      'A57組 '+d.a57.sold+'/'+d.a57.goal+'｜已含 '+d.a57.planned+' 台，推估 '+d.rate.toFixed(1)+'%'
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
    const out=['【北一二C｜九店追分】',
      '12/'+m.last+' 推估｜N '+m.no+' 店｜'+(m.last===31?'本月結束':'至 12/'+m.day+' 共補 '+m.total+' 台')];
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
    if(m.rows.some(r=>r.a57))out.push('A57組為上線／月目標。派＝已含，備＝跨級參考。備選和加碼不計入合計。');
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
    text('北一二C   /   12 月台獎',15,17,12,600,'#d4ebe6');
    text('12/'+m.last+' 日報',375,17,12,600,'#d4ebe6','right');
    text('九店追分總覽',14,44,23,800,'#ffffff');
    text(m.goals.map(g=>money(g.target)+' × '+g.count+'店').join('   '),375,44,14,700,'#ffe4aa','right',211);
    text('未領獎 '+m.no+' 店   ·   低於目標 '+m.under+' 店',15,73,13,600,'#ffffff','left',190);
    text(m.last===31?'本月已結束':'至 12/'+m.day+' 共補 '+m.total+' 台',375,73,13,700,'#ffe4aa','right',165);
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
    text('A57 組上線／月目標。派已計入，備與加碼不計入。',15,y+2,12,500,muted);
    text('守＝維持，助＝支援。須排前 80%，實領依結算。',15,y+20,12,500,muted);
    return canvas;
  }
  const api={build,money,tags,action,gapText,reminder,draw,districtLines};
  if(node)module.exports=api;else root.DecemberOverview=api;
})(globalThis);
