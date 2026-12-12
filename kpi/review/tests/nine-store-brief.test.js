import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBriefWorkbook,makeBrief,briefLines,fromCloud} from '../nine-store-brief.js';

const names=['台北忠孝東','台北天母','台北公館','台北後山埤','台北東區','士林夜市','天母德行東','台北南京東','台北新站前'];
const code=['10002','10025','10043','10138','10151','10162','10169','10189','10316'].map(x=>'DNB'+x);
const head=[null,null,null,null,null,'排名','總進度\n達成率','AQ V+D 999 (含)以上',null,null,null,'RT V+D 999 (含)以上',null,null,null,'RT上線點數'];
const meta=[null,null,null,null,null,null,null,...Array(3).fill(['實際數','目標數','權重','進度達成率']).flat()];
const table=[
 ['202612',null,null,null,'2026/12/01 ~ 12/11'],head,meta,[null,'北一區','北一二區','北一二C',null,27,1.1022,24,60,'10%',1.1272],
 head,meta,...names.map((n,i)=>['北一區','北一二區','北一二C',code[i],n,180+i,.9+i*.04,5,31,'10%',5/11,10,62,'10%',5/11,110,620,'20%',.5])
];
const X={utils:{sheet_to_json:x=>x}};
const wb=t=>({SheetNames:['店點'],Sheets:{店點:t}});
test('use the report region and current-store headline; keep two goals separate',()=>{
 const b=makeBrief(parseBriefWorkbook(wb(table),X));
 assert.equal(b.rows.length,9);
 assert.equal(b.current.region.rank,27);
 assert.equal(b.current.region.overall,110.22);
 assert.equal(b.next,'2026-12-12');
 assert.equal(b.remaining,20);
 assert.deepEqual(b.rows[0].entries.filter(x=>x.key==='a999').map(x=>[x.daily,x.catchup]),[[2,7]]);
 assert.equal(makeBrief(b.current,null,130).rows[0].entries.find(x=>x.key==='a999').catchup,11);
 assert.match(briefLines(b).join('\n'),/兩者不相加/);
});
test('missing, duplicate and previous wrong dates are not inferred',()=>{
 const s=parseBriefWorkbook(wb(table),X);
 assert.throws(()=>parseBriefWorkbook(wb(table.slice(0,-1)),X),/完整/);
 assert.throws(()=>parseBriefWorkbook(wb([...table,table.at(-1)]),X),/不重複/);
 assert.equal(makeBrief(s,{...s,date:'2026-12-09'}).compare,false);
 const p={...s,date:'2026-12-10',rows:s.rows.map(x=>({...x,overall:x.overall+1}))};
 assert.equal(makeBrief(s,p).rows[0].change,-1);
 assert.equal(makeBrief({...s,date:'2026-12-31'}).next,null);
 assert.equal(fromCloud({cutoffDate:s.date,rows:[],metricDefinitions:[]}),null);
});
