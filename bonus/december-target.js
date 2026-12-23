/* December store award planner. Only the signed-in report supplies amounts and targets. */
(function(root){
  'use strict';
  const cuts=[50,80,100,120,200], target=9000, upperTarget=11000;
  const districtCuts=[80,90,100,120,200], a57Key='S26/Fold8/Flip8/A57';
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
    if(report.period!=='2026-12'||!/^2026-12-(0[1-9]|[12]\d|3[01])$/.test(report.asOf))
      throw Error('請重讀 12 月店點日報。');
    if(!store||![store.actualBonus,store.projectedBonus].every(money))
      throw Error('缺少'+(district?'督導區':'店點')+'獎金，請核對 01-08-03 店點日報。');
    const levels=district?districtCuts:cuts;
    if(schedule.tiers&&schedule.tiers.map(v=>parseInt(String(v).match(/\d+/)?.[0])).join()!==levels.join())
      throw Error('角色獎勵級距不符，請核對 12 月辦法。');
    const sd=new Map(schedule.rows.map(row=>[keyOf(row.name),row]));
    const others=schedule.otherAmounts||{};
    const keys=new Set(report.models);
    if(sd.size!==19||keys.size!==report.models.length||[...sd.keys()].some(k=>!keys.has(k))||
        Object.keys(others).length!==25||Object.keys(others).some(k=>!keys.has(k)||sd.has(k)))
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
  else root.DecemberTarget=api;
})(globalThis);
