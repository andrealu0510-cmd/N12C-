/* December store rankings and manager award tiers, read from the signed-in report. */
const DecemberStoreBoard = (() => {
  const $ = id => document.getElementById(id);
  const levels = [50, 80, 100];
  // Monthly award schedule names paired with their 01-08-03 report keys.
  const modelKeys = new Map([
    ['Google Pixel 10', 'Pixel10'],
    ['Google Pixel 10a/11 Pro/11 Pro XL/11 Pro Fold', 'Pixel11Pro/11ProXL/11ProFold/10a'],
    ['OPPO Find X10', 'X10'], ['vivo X500', 'X500'],
    ['Xiaomi 18 Pro & SONY Xperia 1 VIII', '18Pro/1VIII'],
    ['Google Pixel 11', 'Pixel11'], ['vivo V80 & vivo V80 Lite', 'V80/V80Lite'],
    ['OPPO Reno16 F', 'Reno16F'], ['SONY Xperia 10 VIII', '10VIII'],
    ['Samsung S26 256G', 'S26256G'],
    ['Samsung S26系列 & Z Fold8系列 & Z Flip8 & A57(不含S26 256G)', 'S26/Fold8/Flip8/A57'],
    ['vivo Y32', 'Y32'], ['OPPO A6x(6G/128G)/A7 Pro', 'A6x/A7Pro'],
    ['Redmi Note 17 Pro/Note 17', 'Note17Pro/Note17'], ['Samsung Galaxy A27/A17', 'A27/A17'],
    ['vivo Y21', 'Y21'], ['Google TV Streamer 4K', 'Streamer'],
    ['Google Pixel Watch 4/Watch 5', 'Watch4/Watch5'], ['myFirst兒錶/咖波TCL兒錶', 'myFirst/TCL']
  ]);
  const colors = {ink:'#17343d',muted:'#52656a',red:'#a32337',pink:'#fff0f2',green:'#086345',mint:'#e0f4e9',line:'#d5e1df'};
  const number = n => Number.isFinite(n) ? n.toLocaleString('zh-TW') : '—';
  const money = n => Number.isFinite(n) ? '$' + number(n) : '—';
  const percent = (n,d) => Number.isFinite(n) && d > 0 ? (100*n/d).toFixed(1)+'%' : '—';
  const validCount = n => Number.isSafeInteger(n) && n >= 0;
  const awardLabel = flag => flag === 'N' ? 'N｜未達領獎' : flag === 'Y' ? 'Y｜可領獎' : '—｜未提供';
  const boardHeaders = ['店點','領獎提醒','排名','SD 上線／目標','SD 月達成率','實際總獎金','推估原始總獎金'];
  const boardFoot = 'SD 進度採重點系列上線台數。總獎金與領獎 Y／N 採日報全部競賽項目，最終以營管 D+30 結算為準。';
  let report, models, boardRows, imageURL, storeURL;
  function node(tag,text) {
    const element=document.createElement(tag);
    if(text!==undefined) element.textContent=text;
    return element;
  }
  function gap(actual,target,level) {
    if(!validCount(actual)||!validCount(target)||target===0) return null;
    return Math.max(0,Math.ceil(target*level/100)-actual);
  }
  function totals(row) {
    return [0,1].map(column=>{
      const values=models.map(m=>row.line[m.index]?.[column]);
      return values.every(validCount) ? values.reduce((a,b)=>a+b,0) : null;
    });
  }
  function boardValues(row) {
    const [actual,target]=totals(row);
    return [row.name||'北一二C',awardLabel(row.award),number(row.rank),number(actual)+'／'+number(target),percent(actual,target),money(row.actualBonus),money(row.projectedBonus)];
  }
  function urgency(row) { return row.award==='N'?0:row.award==='Y'?1:2; }
  function summary() {
    const stores=report.stores, no=stores.filter(s=>s.award==='N'), yes=stores.filter(s=>s.award==='Y').length;
    const unknown=stores.length-yes-no.length;
    return {count:'Y '+yes+' 店　／　N '+no.length+' 店'+(unknown?'　／　未提供 '+unknown+' 店':''),
      alert:no.length?'N｜優先追分　'+no.map(s=>s.name).join('、'):'本期日報無 N 店點'};
  }
  function renderBoard() {
    const table=node('table'), head=table.createTHead().insertRow(), body=table.createTBody();
    for(const title of boardHeaders){const th=node('th',title);th.scope='col';head.append(th);}
    for(const row of boardRows){
      const tr=body.insertRow();tr.className=row===report.region?'district':'';
      tr.setAttribute('data-award',row.award||'');
      boardValues(row).forEach((v,i)=>{
        const cell=node(i===0?'th':'td');
        if(i===0)cell.scope='row';
        if(i===1){const badge=node('strong',v);badge.className='sd-award-badge';cell.append(badge);}
        else cell.textContent=v;
        tr.append(cell);
      });
    }
    const info=summary();
    $('sdBoardGrid').replaceChildren(table);
    $('sdBoardDate').textContent='日報截至 '+report.asOf.replaceAll('-','/');
    $('sdBoardCounts').textContent=info.count;
    $('sdBoardAlert').textContent=info.alert;
    $('sdBoardFoot').textContent=boardFoot;
  }
  function currentStore() { return report.stores.find(s=>s.name===$('sdGapStore').value); }
  function byMonthlyTarget(a,b) {
    const count=n=>validCount(n)?n:-1;
    return count(b.target)-count(a.target);
  }
  function chaseRows(store,focus) {
    return models.map(m=>{
      const [actual,target]=store.line[m.index]||[];
      const gaps=levels.map(level=>gap(actual,target,level));
      const outstanding=gaps.filter(n=>n>0);
      const distance=focus==='next' ? (outstanding.length?Math.min(...outstanding):null) : gaps[levels.indexOf(Number(focus))];
      const nextLevel=focus==='next' ? levels[gaps.lastIndexOf(distance)] : Number(focus);
      return {...m,actual,target,gaps,distance,nextLevel};
    }).sort(byMonthlyTarget);
  }
  const gapText=n=>n===null?'—':n===0?'已達':'差 '+n+' 台';
  function renderChase() {
    const store=currentStore();if(!store)return;
    const rows=chaseRows(store,$('sdGapFocus').value);
    const minDistance=Math.min(...rows.map(r=>r.distance).filter(n=>n>0));
    const nearest=rows.filter(r=>r.distance===minDistance);
    $('sdChaseAward').textContent=store.name+'　'+awardLabel(store.award);
    $('sdChaseAward').setAttribute('data-award',store.award||'');
    $('sdNear').textContent=nearest.length?'最少再 '+nearest[0].distance+' 台　'+nearest.slice(0,3).map(r=>r.name+' → '+r.nextLevel+'%').join('、')+
      (nearest.length>3?'，另有 '+(nearest.length-3)+' 組同差距。':'。'):
      rows.some(r=>r.gaps[0]===null)?'有機款缺少有效目標或實績，請見下表。':'各組均已達所選級距。';
    const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const label of ['機款組','實績／月目標 ↓','月達成率',...levels.map(n=>n+'% 級距')]){
      const th=node('th',label);th.scope='col';head.append(th);
    }
    for(const r of rows){
      const tr=body.insertRow(),name=node('th',r.name);name.scope='row';tr.append(name);
      tr.append(node('td',number(r.actual)+'／'+number(r.target)),node('td',percent(r.actual,r.target)));
      r.gaps.forEach((n,i)=>{
        const td=node('td'),strong=node('strong',gapText(n));
        strong.className=n===1?'sd-one-away':n===0?'sd-reached':'';
        td.append(strong,node('small',money(r.amounts[i])));tr.append(td);
      });
    }
    $('sdGapGrid').replaceChildren(table);
  }
  function drawing(width,height,scale=2){
    const canvas=node('canvas');canvas.width=width*scale;canvas.height=height*scale;
    const c=canvas.getContext('2d');c.scale(scale,scale);c.textBaseline='middle';
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const text=(s,x,y,size,weight,color,max,align='left')=>{
      const family='"Noto Sans CJK TC","Microsoft JhengHei","PingFang TC",sans-serif';
      const label=String(s);
      const bold=weight>=650?'bold':'normal';
      c.font=bold+' '+size+'px '+family;
      const measured=c.measureText(label).width;
      if(measured>max)c.font=bold+' '+Math.floor(size*max/measured)+'px '+family;
      c.textAlign=align;c.fillStyle=color;c.fillText(label,x,y);
    };
    rect(0,0,width,height,'#ffffff');
    return {canvas,rect,text};
  }
  function drawBoard(){
    const {canvas,rect,text}=drawing(1920,1080),c=colors,info=summary();
    rect(0,0,1920,140,'#133d40');
    text('北一二C｜九店台獎領獎提醒',60,59,54,800,'#ffffff',1190);
    text('日報截至 '+report.asOf.replaceAll('-','/'),62,113,26,500,'#d3e8e3',750);
    text(info.count,1860,72,44,800,'#ffffff',590,'right');
    rect(40,159,1840,66,c.pink);rect(40,159,10,66,c.red);
    text(info.alert,70,192,33,750,c.red,1760);
    const start=244, headH=53, rowH=Math.min(70,Math.floor(704/boardRows.length));
    const col=[64,370,668,954,1190,1488,1850];
    const max=[270,230,108,246,215,260,320];
    rect(40,start,1840,headH,'#e9f0ef');
    boardHeaders.forEach((v,i)=>text(v,col[i],start+headH/2,25,650,c.muted,max[i],i<2?'left':'right'));
    boardRows.forEach((row,j)=>{
      const y=start+headH+j*rowH,mid=y+rowH/2,isNo=row.award==='N';
      rect(40,y,1840,rowH,row===report.region?'#e1eeec':isNo?'#fff4f5':j%2?'#f6f9f8':'#ffffff');
      rect(40,y+rowH-1,1840,1,c.line);
      if(isNo)rect(40,y,7,rowH,c.red);
      const vals=boardValues(row);
      vals.forEach((v,i)=>{
        if(i===1){
          const fg=isNo?c.red:row.award==='Y'?c.green:c.muted;
          rect(col[i],mid-21,215,42,fg);text(v,col[i]+107,mid,26,750,'#ffffff',203,'center');
        }else text(v,col[i],mid,31,i===0?750:600,c.ink,max[i],i<2?'left':'right');
      });
    });
    text(boardFoot,60,1041,23,500,c.muted,1800);
    return canvas;
  }
  function drawStore(){
    const store=currentStore(), focus=$('sdGapFocus').value, rows=chaseRows(store,focus), c=colors;
    const rowH=60, start=194, h=start+rows.length*rowH+75;
    const {canvas,rect,text}=drawing(1400,h);
    rect(0,0,1400,134,'#133d40');
    text(store.name+'｜重點 SD 追分',38,48,42,800,'#fff',960);
    text(report.asOf.replaceAll('-','/')+'　店長上線級距　｜　機款依本店月目標由高到低',40,100,22,550,'#d9ebe8',930);
    rect(1050,27,311,70,store.award==='N'?c.red:store.award==='Y'?c.green:c.muted);
    text(awardLabel(store.award),1205,63,34,800,'white',295,'center');
    const col=[40,587,755,937,1133,1343], max=[445,146,145,165,165,165];
    rect(0,134,1400,60,'#e9f0ef');
    ['機款組','實績／目標','月達成率','追 50%','追 80%','追 100%'].forEach((v,i)=>text(v,col[i],164,24,700,c.muted,max[i],i?'right':'left'));
    rows.forEach((r,i)=>{
      const y=start+i*rowH;
      if(i%2===0)rect(0,y,1400,rowH,'#f5f8f7');
      rect(36,y+rowH-1,1328,1,c.line);
      const breaks={'Google Pixel 10a/11 Pro/11 Pro XL/11 Pro Fold':['Google Pixel 10a / 11 Pro','11 Pro XL / 11 Pro Fold'],
        'Samsung S26系列 & Z Fold8系列 & Z Flip8 & A57(不含S26 256G)':['Samsung S26 / Z Fold8 / Z Flip8 / A57','（不含 S26 256G）']};
      const lines=breaks[r.name];
      if(lines){
        text(lines[0],col[0],y+18,22,700,c.ink,max[0]);
        text(lines[1],col[0],y+43,21,600,c.ink,max[0]);
      }else text(r.name,col[0],y+rowH/2,24,700,c.ink,max[0]);
      text(number(r.actual)+'／'+number(r.target),col[1],y+rowH/2,25,600,c.ink,max[1],'right');
      text(percent(r.actual,r.target),col[2],y+rowH/2,24,600,c.ink,max[2],'right');
      r.gaps.forEach((n,j)=>{
        text(gapText(n),col[3+j],y+20,24,750,n===1?c.red:n===0?c.green:c.ink,max[3+j],'right');
        text(money(r.amounts[j]),col[3+j],y+44,18,550,c.muted,max[3+j],'right');
      });
    });
    text('以累計上線量計算，門檻進位至整台。金額為店長該級距每組獎金。領獎 Y／N 依日報排名，D+30 結算。',40,h-35,20,500,c.muted,1320);
    return canvas;
  }
  function forgetImage(kind){
    const link=$(kind==='board'?'sdBoardImage':'sdStoreImage');
    const url=kind==='board'?imageURL:storeURL;
    if(url)URL.revokeObjectURL(url);
    link.removeAttribute('href');link.hidden=true;
    if(kind==='board')imageURL=null;else storeURL=null;
  }
  async function download(kind) {
    if(!report)return;
    const source=report,isBoard=kind==='board',button=$(isBoard?'sdBoardDownload':'sdStoreDownload');
    const storeName=currentStore()?.name,focus=$('sdGapFocus').value;
    const status=$(isBoard?'sdBoardMessage':'sdStoreMessage');
    button.disabled=true;status.textContent='';
    try{
      await document.fonts?.ready;
      if(source!==report||(!isBoard&&(storeName!==currentStore()?.name||focus!==$('sdGapFocus').value)))return;
      const canvas=isBoard?drawBoard():drawStore();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(source!==report||(!isBoard&&(storeName!==currentStore()?.name||focus!==$('sdGapFocus').value)))return;
      if(!blob)throw Error();
      forgetImage(kind);
      const url=URL.createObjectURL(blob);
      if(isBoard)imageURL=url;else storeURL=url;
      const link=$(isBoard?'sdBoardImage':'sdStoreImage');link.href=url;link.hidden=false;
      const a=node('a');a.href=url;a.download='北一二C_'+(isBoard?'九店領獎提醒_4K':storeName+'_機款追分')+'_'+report.asOf+'.png';a.click();
    }catch{if(source===report)status.textContent='圖片建立失敗，請再按一次下載。';}
    finally{button.disabled=false;}
  }
  function bind(data,schedule){
    clear();report=data;
    models=schedule.rows.map(r=>({name:r.name,key:modelKeys.get(r.name)||r.name,index:data.models.indexOf(modelKeys.get(r.name)),amounts:r.amounts}));
    const ordered=[...data.stores].sort((a,b)=>urgency(a)-urgency(b));
    boardRows=[...ordered,data.region];
    const storeTargets=data.stores.map(store=>({name:store.name,target:totals(store)[1]})).sort(byMonthlyTarget);
    $('sdGapStore').replaceChildren(...storeTargets.map(({name,target})=>
      new Option(name+'（'+(target===null?'目標未提供':number(target)+' 台')+'）',name)));
    $('sdGapFocus').value='next';
    $('sdGapStore').onchange=$('sdGapFocus').onchange=()=>{forgetImage('store');$('sdStoreMessage').textContent='';renderChase();};
    $('sdBoardDownload').onclick=()=>download('board');
    $('sdStoreDownload').onclick=()=>download('store');
    renderBoard();renderChase();
  }
  function clear(){
    report=null;models=null;boardRows=null;
    for(const kind of ['board','store'])forgetImage(kind);
    for(const id of ['sdBoardGrid','sdBoardDate','sdBoardCounts','sdBoardAlert','sdBoardFoot','sdGapStore','sdChaseAward','sdNear','sdGapGrid','sdBoardMessage','sdStoreMessage'])$(id).replaceChildren();
  }
  return {bind,clear,drawing,modelKey:name=>modelKeys.get(name)};
})();
