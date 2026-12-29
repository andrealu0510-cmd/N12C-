'use strict';
/* Current-edition loader. Private workbook and promotion content are never bundled here. */
(() => {
  const serial = value => JSON.stringify(value).replace(/</g, '\\u003c');
  window.cayaMonthlyWorkspace = async function(html, bundle, release) {
    if (!bundle || bundle.schema !== 'caya-current/1') {
      throw Error('網站正在切換最新月份，請稍後按「重新載入」。舊月份資料不再作為本期顯示。');
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    if(release.source==='database' && bundle.releaseSha256!==release.sha256) throw Error('價格與促案共用版本不一致，請重新載入。');
    const seedNode = doc.getElementById('seed');
    const promoNode = doc.getElementById('promotionData');
    if (!seedNode || !promoNode) throw Error('本期工作台缺少價格或促案資料。');
    const seed = JSON.parse(seedNode.textContent);
    const date = seed.version || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('價格版本日期不完整，請先核對再發布。');
    const period = date.slice(0,7);
    const month = Number(period.slice(5));
    const pack = JSON.parse(promoNode.textContent);
    const matched = bundle.month === period && bundle.currentPromotions?.period === period;
    if (matched && (!pack.rules?.length || pack.period !== period)) {
      throw Error('當期價格與促案月份不一致，請重新載入；不沿用舊促案。');
    }
    if (!matched) {
      promoNode.textContent = serial({...pack, period, version:'本月促案尚未提供', priceOnly:true,
        rules:[], sources:[], issues:[], stackPolicies:[]});
    }
    // Remove old monthly inserts and history previews before any iframe scripts run.
    for (const id of ['pane-november','pane-channel-guide','novemberRuntime','novemberSourceDialog']) doc.getElementById(id)?.remove();
    doc.querySelectorAll('.monthly-card,.monthly-intro').forEach(e=>e.remove());
    doc.querySelectorAll('.nav [data-tab="november"],.nav [data-tab="channel-guide"]').forEach(e=>e.remove());
    const oldNav = doc.querySelector('[data-tab="promos"]');
    if (oldNav) oldNav.textContent = month+' 月促案';
    const title = matched ? (bundle.channelData.periodCode+'｜手機價格與促案') : (period+'｜手機價格');
    doc.title = 'CAYA｜'+title;
    const heading = doc.querySelector('.topline h1'); if(heading) heading.textContent=title;
    const sub = doc.querySelector('.topline .sub');
    if(sub) sub.textContent = '資費、約期、一般／加碼／VIP 分別核價｜'+date.replaceAll('-','/')+' 生效';
    const source = doc.createElement('aside'); source.id='currentEditionNotice'; source.className='current-edition-notice';
    source.textContent = matched ? (bundle.channelData.periodCode+'｜'+date.replaceAll('-','/')+' 生效。價格來源：'+bundle.channelData.priceSource+'；採用 '+bundle.channelData.priceMaster+'。') : (date.replaceAll('-','/')+' 價格表；本月促案尚未提供，其他月份優惠已移除。');
    if(matched){const shortcut=doc.createElement('button');shortcut.type='button';shortcut.id='currentGuideShortcut';shortcut.textContent='OP／SMG／CBG 本月速讀';shortcut.style.cssText='margin:7px 0 0 12px;font-size:13px;padding:7px 11px';source.append(shortcut);}
    if(matched&&bundle.designatedDiscounts?.period===period){const shortcut=doc.createElement('button');shortcut.type='button';shortcut.id='currentDiscountShortcut';shortcut.textContent='5G購機折價';shortcut.style.cssText='margin:7px 0 0 8px;font-size:13px;padding:7px 11px';source.append(shortcut);}
    const workspace=doc.querySelector('.workspace');
    if(!workspace)throw Error('工作台格式不相容。');
    workspace.insertBefore(source,doc.getElementById('ratePanel'));
    const style=doc.createElement('style');style.textContent='.current-edition-notice{padding:11px 15px;margin:8px 0 15px;border:1px solid #d2e3d7;border-radius:10px;background:#edf5ee;color:#315e51;font-size:13px;line-height:1.65;overflow-wrap:anywhere}.source-text-mark{display:block;padding:25px;background:#e8f1ec;color:#236253}.promo-source-tile{min-height:100px}';doc.head.append(style);
    // A new document starts with an empty comparison basket and no prior workbook.
    if(matched) window.cayaApplyCurrentPromotions(doc,bundle);
    else {
      const pane=doc.getElementById('pane-promos');
      if(pane){for(const child of pane.children)child.hidden=true;const note=doc.createElement('p');note.className='current-edition-notice';note.textContent='本月尚未提供促案。本頁只使用當期價格，不套用其他月份優惠。';pane.prepend(note);}
    }
    const boot=doc.createElement('script');boot.id='currentEditionRuntime';
    boot.textContent=`(()=>{
      const title=${serial(title)};
      const shortcut=document.getElementById('currentGuideShortcut');if(shortcut)shortcut.onclick=()=>window.activate('current-guide');
      const discounts=document.getElementById('currentDiscountShortcut');if(discounts)discounts.onclick=()=>window.cayaCurrentPromotions?.openDiscounts();
      function sync(){if(!window.__appReady){if(!window.__appError)setTimeout(sync,100);return;}
        document.querySelector('.topline h1').textContent=title;
        document.title='CAYA｜'+title;
        const foot=document.querySelector('.sidebarfoot');if(foot)foot.textContent='機密・限核准同仁登入｜本期價格與促案共用';
      }sync();
    })();`;
    doc.body.append(boot);
    doc.documentElement.dataset.cayaEdition=period;
    return {html:'<!doctype html>\n'+doc.documentElement.outerHTML,
      label:(matched?bundle.channelData.periodCode:period)+' · '+date.replaceAll('-','/')+' 生效 · '+(matched?'本期價格／促案':'當期價格')};
  };
})();
