const DecemberImport = (() => {
  const clean = v => String(v ?? '').normalize('NFKC').replace(/\s+/g,'');
  function cell(v) {
    if (v && typeof v === 'object' && v.formula) {
      if (v.cached === '' || v.cached == null) throw Error('公式缺少已儲存的值，請先在 Excel 重算並存檔。');
      return v.cached;
    }
    return v;
  }
  function numeric(v,kind,label) {
    const text=clean(cell(v)).replace(/,/g,'');
    if (!text || text==='—' || text==='-') return null;
    const ratio=kind==='rate' && text.endsWith('%');
    const value=Number(ratio?text.slice(0,-1):text)/(ratio?100:1);
    if (!Number.isFinite(value)||value<0||(kind==='count'&&!Number.isSafeInteger(value))) throw Error(label+' 欄位數字無法辨識。');
    return value;
  }
  function readDate(rows) {
    const header=rows.slice(0,12).flat().map(v=>clean(cell(v)));
    const date=header.map(v=>v.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[~～至–-](?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})$/)).find(Boolean);
    if(!date||!header.includes('202612')||date[1]!=='2026'||Number(date[2])!==12||Number(date[3])!==1||
       (date[4]&&date[4]!=='2026')||Number(date[5])!==12||Number(date[6])<1||Number(date[6])>31)
      throw Error('請選用 2026 年 12 月、從 12/1 起算的手機競賽月累計日報。');
    return '2026-12-'+date[6].padStart(2,'0');
  }
  function columns(row,labels,models,kind) {
    const keys=new Map(),groups=[];
    row.forEach((v,i)=>{
      const m=String(cell(v)??'').trim().match(/^(上線數|空機數)_(\d+)_(.+)$/);
      if(!m)return;
      const name=clean(m[3]);
      const excluded=m[2]==='00' && name.endsWith('(不計算在報表獎金)');
      groups.push({key:m[1]+'|'+name,col:i,excluded});
    });
    const summary={};
    labels.forEach((v,i)=>{
      const h=clean(v);
      if(h==='實際總獎金')summary.actualBonus=i;
      if(h.startsWith('推估原始總獎金'))summary.projectedBonus=i;
      if(h==='排名')summary.rank=i;
      if(h.startsWith('領獎與否'))summary.award=i;
    });
    if(Object.keys(summary).length!==4)throw Error('報表缺少總獎金、排名或領獎與否欄。');
    for(let n=0;n<groups.length;n++){
      if(groups[n].excluded)continue;
      const {key,col}=groups[n],end=groups[n+1]?.col??Math.min(...Object.values(summary)),head=labels.slice(col,end).map(clean);
      const positions=['實際數',kind==='personal'?'店目標數':'目標數',kind==='personal'?'店推估達成率':'推估達成率'].map(h=>head.indexOf(h));
      if(positions.includes(-1)||keys.has(key))throw Error('機款欄位重複或缺少實際數、目標、推估達成率。');
      keys.set(key,positions.map(i=>i+col));
    }
    const byType=type=>models.map(m=>{
      const cols=keys.get(type+'|'+clean(m));
      if(!cols)throw Error('日報缺少機款欄 '+m+'（'+type+'）。');
      return cols;
    });
    if(keys.size!==models.length*2)throw Error('本期機款與 12 月看板不一致，請核對報表。');
    return {first:groups[0].col,line:byType('上線數'),device:byType('空機數'),summary};
  }
  function record(row,cols,label) {
    const metrics=type=>cols[type].map(idx=>idx.map((c,j)=>numeric(row[c],j===2?'rate':'count',label)));
    const s=cols.summary,award=clean(cell(row[s.award])).toUpperCase();
    if(award&&!['Y','N'].includes(award))throw Error(label+' 的領獎欄無法辨識。');
    return {actualBonus:numeric(row[s.actualBonus],'money',label),projectedBonus:numeric(row[s.projectedBonus],'money',label),
      rank:numeric(row[s.rank],'count',label),award:award||null,line:metrics('line'),device:metrics('device')};
  }
  function parse(sheets,modelNames,storeNames) {
    const candidates=[];
    for(const sheet of sheets){
      const header=sheet.rows.slice(0,9).flat().map(clean);
      const kind=header.some(h=>h.includes('手機競賽')&&h.includes('個人上線數'))?'personal':
        header.some(h=>h.includes('手機競賽')&&h.includes('店點達成率'))?'store':null;
      if(kind)candidates.push({kind,rows:sheet.rows});
    }
    if(candidates.length!==1)throw Error('請選原始 01-08-03 店點或 01-08-04 個人 Excel 日報。');
    const {kind,rows}=candidates[0],asOf=readDate(rows),stores=[],people=[],seen=new Set();let region=null,cols=null;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.some(v=>/^上線數_\d+_/.test(String(v??'').trim()))){
        cols=columns(row,rows[++i]||[],modelNames,kind);continue;
      }
      if(!cols)continue;
      const ids=row.slice(0,cols.first).map(v=>clean(cell(v)));
      if(!ids.includes('北一二C'))continue;
      const codeAt=ids.findIndex(s=>/^DNB\d+$/i.test(s));
      if(codeAt<0){
        if(kind==='store'){
          if(region)throw Error('北一二C區彙總列重複。');
          region=record(row,cols,'北一二C');
        }
        continue;
      }
      const store=ids.find(s=>storeNames.includes(s));
      if(!store)throw Error('北一二C日報中有無法對應到九店的店點。');
      if(kind==='store'){
        if(seen.has(store))throw Error(store+' 重複，請核對檔案。');
        seen.add(store);stores.push({name:store,...record(row,cols,store)});
      }else{
        const emp=ids.indexOf(store)+2;
        if(!/^[A-Z0-9]+$/i.test(ids[emp]||'')||!ids[emp+1]||!ids[emp-1])throw Error(store+' 個人列缺少人員識別或職務。');
        const key=store+'|'+ids[emp];
        if(seen.has(key))throw Error(store+' 有重複的人員列。');
        seen.add(key);
        people.push({name:ids[emp+1],job:String(cell(row[emp-1])).trim(),store,...record(row,cols,store)});
      }
    }
    if(kind==='store'&&(!region||stores.length!==storeNames.length))throw Error('店點檔需含北一二C區彙總及完整九店。');
    if(kind==='personal'&&(!people.length||new Set(people.map(p=>p.store)).size!==storeNames.length))throw Error('個人檔未涵蓋北一二C九店，請核對下載範圍。');
    return {kind,models:modelNames,asOf,...(kind==='store'?{region,stores}:{people})};
  }
  return {parse};
})();
