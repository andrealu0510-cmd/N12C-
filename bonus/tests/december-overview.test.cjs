'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../december-target.js');
const {build,reminder}=require('../december-overview.js');

function fixture(){
  const models=Array.from({length:44},(_,i)=>'M'+i);
  const rows=models.slice(0,19).map(name=>({name,amounts:[0,0,0,0,0,0]}));
  rows[0].amounts=[120,310,550,880,2100,0];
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
    store('丙店','Y',8160,21),store('丁店','N',8520,22),
    store('戊店','Y',8880,23),store('己店','Y',8881,24),
    store('庚店','Y',10880,25),store('辛店','Y',11200,26),
    store('壬店','N',9900,27)];
  const report={period:'2026-12',asOf:'2026-12-20',models,stores};
  return {report,schedule,keyOf,view:day=>build(report,schedule,keyOf,day)};
}

test('N first, then lower target first, then largest remaining gap',()=>{
  const {view}=fixture(),m=view(21);
  assert.deepEqual(m.rows.slice(0,7).map(r=>[r.name,r.award,r.projected,r.target,r.gap]),[
    ['丁店','N',8640,9000,360],['乙店','N',8960,9000,40],['壬店','N',10020,11000,980],
    ['丙店','Y',8280,9000,720],['戊店','Y',9000,9000,0],
    ['己店','Y',9001,11000,1999],['甲店','Y',9140,11000,1860]
  ]);
  assert.deepEqual(m.rows.slice(7).map(r=>r.gap),[0,0]);
});

test('only a report projection strictly above 9000 moves a store to 11000',()=>{
  const {view}=fixture();
  for(const day of [21,31]){
    const rows=view(day).rows;
    const at=amount=>rows.find(r=>r.projected===amount);
    assert.equal(at(9000).target,9000);
    assert.equal(at(9001).target,11000);
    assert.equal(at(11000).target,11000);
    assert.equal(at(11320).target,11000);
    assert.ok(at(9001).qty>0);
    assert.equal(at(11320).qty,0);
    // These stores have no current gap, but need a sale to hold their tier by month end.
    for(const amount of [9000,11000]){
      assert.equal(at(amount).gap,0);
      assert.equal(at(amount).qty,day===21?0:1);
    }
  }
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
  assert.equal(rows.length,9);
  assert.ok(rows.find(r=>r.name==='乙店').error);
  assert.ok(rows.every(r=>r.name==='乙店'||!r.error));
  assert.equal(rows.find(r=>r.name==='丁店').qty,3);
});

test('the group reminder preserves order and lists every selected model and quantity',()=>{
  const model=fixture().view(21),text=reminder(model);
  assert.ok(text.includes('$9,000'));
  assert.ok(text.includes('$11,000'));
  let pos=-1;
  for(const r of model.rows){
    const idx=text.indexOf(r.name);
    assert.ok(idx>pos);
    pos=idx;
    for(const item of r.items)assert.ok(text.includes(item.short+'×'+item.qty,idx));
  }
});
