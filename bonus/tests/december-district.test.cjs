'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../december-target.js'), O=require('../december-overview.js');
const key=x=>x;
function fixture(){
  const models=Array.from({length:44},(_,i)=>'M'+i);
  models[0]=C.a57Key;
  models[1]='S26256G';
  const schedule=district=>{
    const rows=models.slice(0,19).map(name=>({name,amounts:[0,0,0,0,0,0]}));
    rows[0].amounts=district?[400,550,800,900,1000,0]:[300,350,400,450,500,0];
    rows[1].amounts=district?[600,700,800,900,1000,0]:[600,700,800,900,1000,0];
    const otherAmounts=Object.fromEntries(models.slice(19).map(m=>[m,[0,0,0,0,0,0]]));
    const fixed=district?9700:8500;
    otherAmounts.M19=[fixed,fixed,fixed,fixed,fixed,0];
    return {rows,otherAmounts,tiers:(district?[80,90,100,120,200]:[50,80,100,120,200]).map(n=>n+'%')};
  };
  const record=(name,qty)=>{
    const line=models.map(()=>[0,qty]);
    line[19][0]=qty;
    line[0][1]=2*qty;line[1][1]=3*qty;
    const amount=qty===1?8500:9700;
    return {name,rank:1,award:'Y',line,device:models.map(()=>[0]),
      actualBonus:amount,projectedBonus:amount};
  };
  const stores=Array.from({length:9},(_,i)=>record('店'+i,1));
  stores[3].award='N';
  const report={period:'2026-12',asOf:'2026-12-22',models,stores,region:record('區',9)};
  const manager=schedule(false),supervisor=schedule(true);
  return {report,manager,supervisor,make:(goal=10000,focus=true,day=23)=>
    O.build(report,manager,key,day,supervisor,goal,focus)};
}
test('A57 stays visible separately from the S26 256G row even when its dispatch is zero',()=>{
  const f=fixture(),m=f.make(9000,false);
  assert.equal(m.rows[0].award,'N');
  assert.equal(m.region.rawGoal,10000);
  assert.equal(m.region.a57.planned,0);
  for(const r of m.rows){
    assert.equal(r.a57.need,1);
    assert.equal(r.a57.goal,2);
    assert.match(O.tags(r).join(' '),/A57組.*S26 256G/);
  }
  assert.equal(O.reminder(m).split('\n').filter(t=>t.includes('↳ A57組')).length,9);
});
test('region counts each of the store sales once, includes the A57 pace and respects both net targets',()=>{
  const f=fixture();
  for(const day of [23,26,31])for(const goal of [9000,10000]){
    const m=f.make(goal,true,day),d=m.region;
    assert.equal(m.regionError,'');
    assert.equal(d.rawGoal,goal===10000?11112:10000);
    assert.equal(d.conservative,Math.floor(d.after*9/10));
    assert.ok(d.conservative>=goal);
    assert.ok(d.a57.planned>=Math.ceil(18*day/31));
    assert.equal(m.total,d.qty);
    const counted={};
    for(const r of m.rows){
      const rec=f.report.stores.find(s=>s.name===r.name);
      const plan=C.solve(C.prepare(f.report,rec,f.manager,key),day,'projected',new Map(),r.items);
      assert.equal(r.after,plan.amount);assert.ok(r.after>=r.target);
      assert.equal(plan.steps.reduce((n,s)=>n+s.qty,0),r.qty);
      for(const x of r.items)counted[x.key]=(counted[x.key]||0)+x.qty;
    }
    assert.deepEqual(counted,d.units);
    const amount=(i,goal)=>{
      const n=counted[f.report.models[i]]||0;
      const tier=[.8,.9,1,1.2,2].filter(c=>n*31/day/goal+1e-9>=c).length;
      return f.supervisor.rows[i].amounts[tier-1]||0;
    };
    assert.equal(d.after,9700+amount(0,18)+amount(1,27));
    assert.equal(d.baseline,9700);
  }
});
test('unverified rank, incomplete prices or mismatched totals cannot silently claim a payout',()=>{
  const f=fixture();
  f.report.region.award='N';
  assert.match(O.reminder(f.make()),/尚未確認領獎資格/);
  f.report.region.actualBonus++;
  const m=f.make();assert.ok(m.regionError);assert.equal(m.region,null);
  assert.ok(m.rows.every(s=>s.a57));
  assert.match(O.reminder(m),/僅列門市/);
  f.report.region.actualBonus--;
  f.report.region.line[3][0]=1;
  assert.match(f.make().regionError,/台數與督導區日報不符/);
  delete f.supervisor.otherAmounts;
  assert.match(f.make().regionError,/級距/);
});
test('higher tiers use the whole unit actually reached, no further order at ceiling',()=>{
  const f=fixture(),data=C.prepare(f.report,f.report.stores[0],f.manager,key);
  const row=data.rows[0];row.goal=1;
  assert.deepEqual(C.a57Status(data,23,'projected',1),
    {sold:0,goal:1,planned:1,level:120,need:1,remaining:0,gain:450});
  assert.equal(C.a57Status(data,23,'actual',0).level,100);
  row.sold=2;
  assert.equal(C.a57Status(data,31,'actual',0).level,null);
  assert.equal(C.a57Status(data,31,'actual',0).need,0);
});
test('month end and unreachable plans do not imply future earnings',()=>{
  const f=fixture();
  for(const r of f.supervisor.rows)r.amounts.fill(0);
  const m=f.make();
  assert.equal(m.region.short,1412);
  assert.match(O.reminder(m),/仍差/);
  f.report.asOf='2026-12-31';
  const closed=f.make(10000,true,31);
  assert.equal(closed.total,0);
  assert.equal(closed.region,null);
  assert.ok(closed.rows.every(r=>r.closed));
});
