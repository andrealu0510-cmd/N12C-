/* December supervisor award. Always use the region row, never the sum of store bonuses.
   The report and all price tables come from the existing signed-in response. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const C=node?require('./december-target.js'):root.DecemberTarget;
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
    if(!a)throw Error('日報缺少 A57 組。');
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
  if(node)module.exports=api;else root.DecemberDistrict=api;
})(globalThis);
