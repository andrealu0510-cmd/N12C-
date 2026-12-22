'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {prepare, solve} = require('../december-target.js');

// Synthetic signed-in report shape. The fixed award comes from a non-SD row.
function fixture({day=31, sold=3, goal=7, units=0, actual=8400, projected=actual}={}) {
  const models=Array.from({length:44},(_,i)=>'M'+i);
  const rows=models.slice(0,19).map(name=>({name,amounts:[0,0,0,0,0,0]}));
  rows[0].amounts=[100,250,600,700,950,55];
  const otherAmounts=Object.fromEntries(models.slice(19).map(k=>[k,[0,0,0,0,0,0]]));
  otherAmounts.M19=[8400,8400,8400,8400,8400,0];
  const report={period:'2026-12',asOf:'2026-12-'+day,models};
  const store={actualBonus:actual,projectedBonus:projected,
    line:models.map(()=>[0,1]), device:models.map(()=>[0])};
  store.line[0]=[sold,goal];
  store.device[0]=[units];
  store.line[19]=[1,1];
  return {store,rows,read:()=>prepare(report,store,{rows,otherAmounts},k=>k)};
}

test('round whole-unit thresholds up and pay only the difference between tiers',()=>{
  const result=solve(fixture().read(),31,'actual');
  assert.deepEqual([result.qty,result.gain,result.amount],[4,600,9000]);
  assert.deepEqual(result.steps.map(s=>[s.qty,s.gain]),[[1,100],[2,150],[1,350]]);
});

test('recalculate future tiers and rounded device counts independently of actuals',()=>{
  const data=fixture({day:20,sold:4,goal:11,units:3,actual:8565,projected:8775}).read();
  const result=solve(data,24,'projected');
  assert.deepEqual([result.baseline,result.qty,result.projected,result.actual],[8620,5,9220,8815]);
  assert.equal(solve(data,24,'actual').qty,7);
});

test('an exact 9000 needs no additional activations',()=>{
  const result=solve(fixture({sold:7,actual:9000}).read(),31,'actual');
  assert.deepEqual([result.qty,result.short,result.steps,result.details],[0,0,[],[]]);
});

test('both modes keep the published goal when a deadline or trial order changes the amount',()=>{
  const f=fixture({day:20,sold:5,units:1,actual:8555,projected:9110});
  f.rows[1].amounts=[2500,2500,2500,2500,2500,0];
  const data=f.read();
  for(const mode of ['projected','actual']){
    const p=solve(data,31,mode);
    assert.deepEqual([p.target,p.baseline,p.amount,p.qty],[11000,8555,11055,1]);
    const manual=solve(data,29,mode,new Map([['M1',{line:1}]]));
    assert.deepEqual([manual.target,manual.qty,manual.short],[11000,0,0]);
    const lower=solve(fixture().read(),31,mode,new Map([['M0',{line:6}]]));
    assert.deepEqual([lower.target,lower.amount,lower.qty],[9000,9100,0]);
  }
});

test('choose the highest award among equal-size plans across groups',()=>{
  const f=fixture();
  f.rows[1].amounts=[420,420,420,420,420,0];
  f.rows[2].amounts=[300,300,300,300,300,0];
  f.rows[3].amounts=[320,320,320,320,320,0];
  const result=solve(f.read(),31,'actual');
  assert.deepEqual([result.qty,result.amount],[2,9140]);
  assert.deepEqual(result.steps.map(s=>s.key),['M1','M3']);
});

test('count entered devices and lines once, then exclude that group from recommendations',()=>{
  const f=fixture();
  f.rows[1].amounts=[400,420,440,460,480,0];
  f.store.line[1]=[1,12];
  const data=f.read(), edits=new Map([['M0',{line:1,device:2,skip:true}]]);
  const result=solve(data,31,'actual',edits);
  assert.deepEqual([result.manualLine,result.manualDevice,result.fixed,result.amount],[1,2,8610,9010]);
  assert.deepEqual(result.steps.map(s=>[s.key,s.qty]),[['M1',5]]);
  assert.equal(solve(data,31,'actual').qty,4);
});

test('unreachable target reports the best valid award and residual shortfall',()=>{
  const f=fixture();
  f.rows[0].amounts=[100,200,300,400,500,0];
  const result=solve(f.read(),31,'actual');
  assert.deepEqual([result.qty,result.amount,result.short],[11,8900,100]);
});

test('reject inconsistent totals, invalid quantities and dates before the report',()=>{
  assert.throws(()=>fixture({projected:8401}).read());
  const data=fixture().read();
  assert.throws(()=>solve(data,31,'actual',new Map([['M0',{line:0.5}]])));
  assert.throws(()=>solve(data,30,'projected'));
});
