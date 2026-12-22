'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../december-target.js');
const {build,reminder}=require('../december-overview.js');

function fixture(){
  const models=Array.from({length:44},(_,i)=>'M'+i);
  const rows=models.slice(0,19).map(name=>({name,amounts:[0,0,0,0,0,0]}));
  rows[0].amounts=[120,310,550,880,1070,0];
  rows[1].amounts=[200,200,200,200,200,0];
  const otherAmounts=Object.fromEntries(models.slice(19).map(key=>[key,[0,0,0,0,0,0]]));
  const schedule={rows,otherAmounts},keyOf=x=>x;
  function store(name,award,fixed,i){
    const line=models.map(()=>[0,1]);
    line[0]=[4,11]; // 56% on the report date, 36% at month end.
    line[i]=[1,1];
    otherAmounts[models[i]]=[fixed,fixed,fixed,fixed,fixed,0];
    return {name,award,line,device:models.map(()=>[0]),actualBonus:fixed,projectedBonus:fixed+120};
  }
  const stores=[store('甲店','Y',9020,19),store('乙店','N',8840,20),
    store('丙店','Y',8160,21),store('丁店','N',8520,22)];
  const report={period:'2026-12',asOf:'2026-12-20',models,stores};
  return {report,schedule,keyOf,view:day=>build(report,schedule,keyOf,day)};
}

test('N first, then current gap descending within each award group',()=>{
  const {view}=fixture(),m=view(21);
  assert.deepEqual(m.rows.map(r=>[r.name,r.award,r.projected,r.gap]),[
    ['丁店','N',8640,360],['乙店','N',8960,40],['丙店','Y',8280,720],['甲店','Y',9140,0]
  ]);
  assert.equal(m.rows[3].qty,0);
});

test('the deadline changes the recommended units but not the report gap',()=>{
  const {report,schedule,keyOf,view}=fixture();
  const early=view(21),late=view(31);
  assert.deepEqual(early.rows.map(r=>r.gap),late.rows.map(r=>r.gap));
  assert.notEqual(early.rows[0].qty,late.rows[0].qty);
  for(const m of [early,late])for(const r of m.rows){
    const s=report.stores.find(x=>x.name===r.name);
    const plan=C.solve(C.prepare(report,s,schedule,keyOf),m.day,'projected');
    assert.equal(r.qty,plan.qty);
    assert.equal(r.items.reduce((sum,x)=>sum+x.qty,0),r.qty);
    assert.deepEqual(r.items.map(x=>[x.key,x.qty]),plan.details.map(x=>[x.key,x.qty]));
  }
});

test('a malformed store leaves all other recommendations available',()=>{
  const {report,view}=fixture();
  report.stores[1].line[0][1]=0;
  const {rows}=view(21);
  assert.equal(rows.length,4);
  assert.ok(rows.find(r=>r.name==='乙店').error);
  assert.ok(rows.every(r=>r.name==='乙店'||!r.error));
  assert.equal(rows.find(r=>r.name==='丁店').qty,3);
});

test('the group reminder preserves order and lists every selected model and quantity',()=>{
  const model=fixture().view(21),text=reminder(model);
  let pos=-1;
  for(const r of model.rows){
    const idx=text.indexOf(r.name);
    assert.ok(idx>pos);
    pos=idx;
    for(const item of r.items)assert.ok(text.includes(item.short+'×'+item.qty,idx));
  }
});
