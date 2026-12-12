/* Pool overview: promoted from approved Scrap 19. No invitation flows inferred. */
window.PoolOverview={render({host,catalog,historyData,mirrorTotals,selected,date,allTime,allVisa=false,onMonthChange}){
  const fmt=v=>typeof v==='number'?new Intl.NumberFormat('en-AU').format(v):v??'—';
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const exact=v=>typeof v==='number'&&Number.isFinite(v);
  const colour=score=>Number.isFinite(Number(score))?`hsl(${(210+Number(score)/5*137.508)%360} 62% 43%)`:'#78838d';
  const dateName=d=>new Intl.DateTimeFormat('en-AU',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'-01T00:00:00Z'));
  const groups=catalog.statuses.map(name=>({name})),tips=[];
  const $=id=>({value:id==='occupation'?selected:date});
  let mirrorMonth=date,mirrorAllTime=allTime,mirrorStart=date;
  const mirrorDates=()=>catalog.snapshotLabels.filter(d=>d<=date);
  const historicalCell=(d,status,score)=>historyData.points.find(r=>catalog.snapshotLabels[r[0]]===d&&r[1]===status&&String(r[2])===String(score))?.at(-1);
  const historicalTotal=(d,status)=>mirrorTotals.find(r=>catalog.snapshotLabels[r[0]]===d&&r[1]===selected&&r[2]===status)?.at(-1);
  const signed=v=>exact(v)?(v>0?'+':'')+fmt(v):'—';
  const difference=(a,b)=>exact(a)&&exact(b)?a-b:null;
  const t=(x,y,value,cls='',anchor='start')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${esc(value)}</text>`;
  const line=(x1,y1,x2,y2,cls='grid')=>`<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const rect=(x,y,w,h,fill,attrs='')=>`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" fill="${fill}" ${attrs}/>`;
  const svgFrame=(w,h,content,label)=>`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><desc>Published monthly EOI stocks, not individual transitions or invitation flows. Suppressed values are not estimated.</desc>${content}</svg>`;
  function historyTip(status,score,row,extra=''){
    if(allVisa&&score==='all')extra='Official distinct monthly status total across the four selected visa types. Not a sum of visa or point counts.';
    const id=tips.push({status,score,...row,extra})-1;
    return `data-tip="${id}" tabindex="0" role="img" aria-label="${esc(groups[status].name+' · '+score+' · '+row.date+': '+fmt(row.value))}"`;
  }
  function mirroredHistory(w,h,mode,compact=false){
    const available=mirrorDates();
    if(!available.includes(mirrorMonth))mirrorMonth=available.at(-1);
    if(!available.includes(mirrorStart))mirrorStart=available[Math.max(0,available.length-3)];
    const dates=mode===16?available.slice(-3):mode===17?[mirrorMonth]:[mirrorStart,available.at(-1)];
    const selectedRows=historyData.points.filter(r=>dates.includes(catalog.snapshotLabels[r[0]])&&r[1]<=1);
    const allScores=[...new Set(selectedRows.map(r=>String(r[2])))].sort((a,b)=>Number(a)-Number(b));
    if(!allScores.length)return '<div class="scrap-empty">No published Submitted / Invited score cells for these snapshots. Missing is not zero.</div>';
    const width=Math.max(w,dates.length*(mode===16?280:320)),panel=width/dates.length,row=compact?Math.max(12,Math.min(20,(h-104)/allScores.length)):20,height=Math.max(h,allScores.length*row+104),top=88;
    const denominator=(date,status)=>historyData.points.filter(r=>catalog.snapshotLabels[r[0]]===date&&r[1]===status&&exact(r.at(-1))).reduce((sum,r)=>sum+r.at(-1),0);
    const countMax=Math.max(1,...historyData.points.filter(r=>available.includes(catalog.snapshotLabels[r[0]])&&r[1]<=1&&exact(r.at(-1))&&(mode===17||dates.includes(catalog.snapshotLabels[r[0]]))).map(r=>r.at(-1)));
    const shareMax=Math.max(.001,...dates.flatMap(date=>[0,1].flatMap(status=>allScores.map(score=>{const v=historicalCell(date,status,score),den=denominator(date,status);return exact(v)&&den?v/den:0}))));
    let s='';
    dates.forEach((date,index)=>{
      const offset=index*panel,centre=offset+panel/2,half=panel/2-56;
      if(index)s+=line(offset,2,offset,height-10);
      s+=t(centre,18,dateName(date),'','middle')+t(centre,34,mode===16?'Width = % of exact cells':'Width = exact EOI count','muted','middle');
      s+=t(centre-20,53,'SUBMITTED','muted','end')+t(centre+20,53,'INVITED','muted')+t(centre-20,70,fmt(historicalTotal(date,0)),'','end')+t(centre+20,70,fmt(historicalTotal(date,1)));
      s+=line(centre,top-5,centre,top+allScores.length*row);
      allScores.forEach((score,j)=>{
        const yy=top+j*row;s+=t(centre,yy+12,score,'muted','middle');
        [0,1].forEach(status=>{
          const v=historicalCell(date,status,score),den=denominator(date,status),length=exact(v)?(mode===16?(den?v/den:0)/shareMax:v/countMax)*half:0,x=status?centre+17:centre-17-length;
          const otherDate=dates[0],before=historicalCell(otherDate,status,score),extra=mode===18?`Net stock change vs ${dateName(otherDate)}: ${signed(difference(v,before))}. Not an invitation flow.`:mode===16?`Share of exact published ${groups[status].name} cells: ${exact(v)&&den?(v/den*100).toFixed(1)+'%':'—'}`:`Shared count scale maximum: ${fmt(countMax)} EOIs.`;
          const attrs=`${historyTip(status,score,{date,value:v},extra)} data-mirror-score="${esc(score)}" data-snapshot="${date}" data-status="${groups[status].name}" data-value="${esc(fmt(v))}"`;
          if(exact(v))s+=rect(x,yy,Math.max(0,length),row-5,colour(score),attrs);
          const labelX=status?offset+panel-5:offset+5,labelAnchor=status?'end':'start';
          s+=`<text x="${labelX}" y="${yy+11}" text-anchor="${labelAnchor}" class="score-text" ${attrs}>${esc(fmt(v))}</text>`;
        });
      });
      s+=t(centre,height-9,date==='2026-11'?'November coverage ends 24 Nov':'Snapshot stocks · not a cohort flow','muted','middle');
    });
    return '<div class="scrap-matrix-scroll">'+svgFrame(width,height,s,'Historical Submitted versus Invited mirrors').replace('<svg ',`<svg class="scrap-history-mirror" style="min-width:${width}px;min-height:${height}px" `)+'</div>';
  }
  function completeMirror(w,h){
    if(mirrorAllTime)return allTimeMirror(w,h);
    if(allVisa){
      let footer=t(5,12,'Distinct status totals · point bands overlap across visas and are not stacked','muted');
      [2,3,4].forEach((status,i)=>{const x=i*w/3+5,value=historicalTotal(mirrorMonth,status);footer+=t(x,34,groups[status].name,'muted')+`<text x="${x}" y="58" ${historyTip(status,'all',{date:mirrorMonth,value},'Official distinct union across the four selected visa types. Not a sum of visas.')} data-union-status="${groups[status].name}" data-union-value="${esc(fmt(value))}">${esc(fmt(value))}</text>`;});
      return `<div class="scrap-complete-mirror"><div class="scrap-complete-main">${mirroredHistory(w,h-90,17,true)}</div><div class="scrap-complete-footer">${svgFrame(w,84,footer,'Distinct all-visa status totals')}</div></div>`;
    }
    const main=mirroredHistory(w,h-90,17,true),date=mirrorMonth,part=w/3;let footer=t(5,12,'Below: score composition of exact cells · totals are absolute','muted');
    [2,3,4].forEach((status,i)=>{
      const x=i*part+5,cells=historyData.points.filter(r=>catalog.snapshotLabels[r[0]]===date&&r[1]===status).map(r=>({score:String(r[2]),value:r.at(-1)})).sort((a,b)=>Number(a.score)-Number(b.score)),sum=cells.reduce((n,c)=>n+(exact(c.value)?c.value:0),0),total=historicalTotal(date,status),suppressed=cells.some(c=>c.value==='<20');
      footer+=t(x,32,groups[status].name+' '+fmt(total)+(suppressed?' *':''),'muted');
      let offset=0;
      for(const c of cells){if(!exact(c.value)||!sum)continue;const width=c.value/sum*(part-13);footer+=rect(x+offset,40,width,17,colour(c.score),`${historyTip(status,c.score,{date,value:c.value},'Published status total: '+fmt(total)+'. Strip width is share of exact score cells, not absolute volume.')} data-footer-status="${groups[status].name}" data-footer-date="${date}" data-footer-score="${esc(c.score)}" data-footer-value="${c.value}"`);offset+=width;}
      if(!sum)footer+=t(x,53,cells.length?'Only suppressed cells':'Not published','muted');
      if(suppressed)footer+=t(x,74,'* <20 cells not allocated','muted');
    });
    return `<div class="scrap-complete-mirror"><div class="scrap-complete-main">${main}</div><div class="scrap-complete-footer">${svgFrame(w,84,footer,'Lodged, Hold and Closed point composition for '+dateName(date))}</div></div>`;
  }
  function allTimeMirror(w,h){
    const dates=mirrorDates(),width=Math.max(w,620),panel=width/2,top=60,bottom=h-135,plotH=Math.max(90,bottom-top);
    const cellsAt=(date,status)=>allVisa?[[catalog.snapshotLabels.indexOf(date),status,'all',historicalTotal(date,status)]]:historyData.points.filter(r=>catalog.snapshotLabels[r[0]]===date&&r[1]===status).sort((a,b)=>Number(a[2])-Number(b[2]));
    const sumAt=(date,status)=>cellsAt(date,status).reduce((sum,r)=>sum+(exact(r.at(-1))?r.at(-1):0),0),max=Math.max(1,...dates.flatMap(date=>[sumAt(date,0),sumAt(date,1)]));
    let s=t(8,16,'All time · separate monthly snapshots · shared count scale · no months added together','muted');
    [0,1].forEach(status=>{
      const offset=status*panel,left=offset+49,right=offset+panel-14,step=(right-left)/dates.length,bw=Math.max(1,step*.76);
      s+=t(offset+8,36,groups[status].name+' · latest '+fmt(historicalTotal(dates.at(-1),status)))+line(left,bottom,right,bottom);
      for(let tick=0;tick<=3;tick++){const value=max*tick/3,yy=bottom-value/max*plotH;s+=line(left,yy,right,yy)+t(left-5,yy+3,fmt(Math.round(value)),'muted','end');}
      dates.forEach((date,i)=>{const x=left+step*(i+.5)-bw/2;let sum=0;for(const r of cellsAt(date,status)){const value=r.at(-1);if(!exact(value))continue;const low=sum;sum+=value;s+=rect(x,bottom-sum/max*plotH,bw,(sum-low)/max*plotH,colour(r[2]),`${historyTip(status,r[2],{date,value},'Published monthly status total: '+fmt(historicalTotal(date,status))+'. Exact score cells only; suppressed cells are not allocated.')} data-alltime-date="${date}" data-alltime-status="${groups[status].name}" data-alltime-score="${esc(r[2])}" data-alltime-value="${value}"`);}
        if(cellsAt(date,status).some(r=>r.at(-1)==='<20'))s+=t(x+bw/2,bottom+11,'*','muted','middle');
        if(i===0||i===dates.length-1||i%6===0)s+=`<text class="muted" transform="translate(${x+bw/2},${bottom+25}) rotate(-38)" text-anchor="end">${esc(date.slice(2))}</text>`;
      });
    });
    s+=line(0,h-78,width,h-78);
    [2,3,4].forEach((status,index)=>{
      const part=width/3,left=index*part+8,right=(index+1)*part-12,yTop=h-43,yBottom=h-11,series=dates.map(date=>({date,value:historicalTotal(date,status)})),peak=Math.max(1,...series.map(r=>r.value).filter(exact));
      s+=t(left,h-59,groups[status].name+' · latest '+fmt(series.at(-1)?.value)+' · own scale','muted');let path='',connected=false;
      series.forEach((r,i)=>{const x=left+i/Math.max(1,dates.length-1)*(right-left);if(exact(r.value)){const y=yBottom-r.value/peak*(yBottom-yTop);path+=(connected?'L':'M')+x+','+y+' ';connected=true;s+=`<circle cx="${x}" cy="${y}" r="2.5" fill="var(--bt-text-secondary)" ${historyTip(status,'all',r,'Independent published status total. Sparkline uses its own count scale.')} data-alltime-footer="${groups[status].name}" data-alltime-date="${r.date}" data-alltime-total="${r.value}"/>`;}else{connected=false;if(r.value==='<20')s+=t(x,yBottom,'*','muted','middle');}});
      s+=`<path d="${path}" fill="none" stroke="var(--bt-text-secondary)" stroke-width="1.5" pointer-events="none"/>`;
    });
    return '<div class="scrap-matrix-scroll">'+svgFrame(width,h,s,'All-time monthly EOI stocks; months are not summed').replace('<svg ',`<svg class="scrap-alltime" style="min-width:${width}px" `)+'</div>';
  }

  const monthOptions=catalog.snapshotLabels.slice().reverse(),sliderIndex=catalog.snapshotLabels.indexOf(date);
  host.innerHTML=`<div class="pool-overview"><div class="pool-overview-controls"><label>View month<select data-pool-month aria-label="Pool overview month"><option value="all" ${allTime?'selected':''}>All time</option>${monthOptions.map(d=>`<option value="${d}" ${!allTime&&d===date?'selected':''}>${dateName(d)}</option>`).join('')}</select></label><input data-pool-slider type="range" min="0" max="${catalog.snapshotLabels.length-1}" value="${sliderIndex}" aria-label="Browse pool snapshot" ${allTime?'disabled':''}><span>${allTime?'Monthly snapshots · no cumulative total':'Snapshot stocks · shared count scale'}</span></div><div class="pool-overview-stage"></div><div class="status-points-legend" aria-label="Recorded points legend"></div></div>`;
  const stage=host.querySelector('.pool-overview-stage'),w=Math.max(300,stage.clientWidth),h=stage.clientHeight;
  stage.innerHTML=completeMirror(w,h);
  const visibleDates=allTime?mirrorDates():[date],visibleRows=historyData.points.filter(r=>visibleDates.includes(catalog.snapshotLabels[r[0]]));
  const legend=host.querySelector('.status-points-legend'),scores=[...new Set(visibleRows.filter(r=>(!allTime||r[1]<=1)&&exact(r.at(-1))&&r.at(-1)>0).map(r=>String(r[2])))].sort((a,b)=>Number(a)-Number(b));
  legend.innerHTML=scores.map(score=>`<span><i style="background:${colour(score)}"></i>${esc(score)} pts</span>`).join('');legend.hidden=!scores.length||(allVisa&&allTime);
  host.querySelector('[data-pool-month]').onchange=e=>onMonthChange(e.target.value);
  host.querySelector('[data-pool-slider]').onchange=e=>onMonthChange(catalog.snapshotLabels[Number(e.target.value)]);
  const tooltip=document.getElementById('tooltip'),definitions=['EOI submitted; not a visa application.','Invitation issued; not a visa grant.','Visa application lodged; not granted.','EOI suspended.','EOI closed; individual reason not published.'];
  host.querySelectorAll('[data-tip]').forEach(mark=>{
    const show=e=>{
      const r=tips[Number(mark.dataset.tip)],box=mark.getBoundingClientRect();
      tooltip.innerHTML=`<strong>${esc(catalog.occupations[selected]?.name)}</strong><br>Snapshot: ${esc(dateName(r.date))}${r.date==='2026-11'?' · through 24 Nov':''}<br>Status: <strong>${esc(groups[r.status].name)}</strong><br>${esc(definitions[r.status])}<br>${r.score==='all'?'Published status total':'Recorded points: '+esc(r.score)+'<br>Published EOIs'}: <strong>${esc(fmt(r.value))}</strong><br>${esc(r.extra)}${[1,2].includes(r.status)?'<br>Recorded points may differ from invitation-time points.':''}`;
      if(allVisa)tooltip.innerHTML+='<br>All visas · official distinct union. Point bands can overlap across visas; do not sum them. Monthly bars use independent status totals, not summed point bands.';
      tooltip.hidden=false;tooltip.style.left=Math.max(8,Math.min(innerWidth-tooltip.offsetWidth-8,(e.clientX||box.x+box.width/2)-tooltip.offsetWidth/2))+'px';tooltip.style.top=Math.max(8,Math.min(innerHeight-tooltip.offsetHeight-8,(e.clientY||box.y)-tooltip.offsetHeight-12))+'px';
      if(mark.dataset.mirrorScore)host.querySelectorAll('[data-mirror-score]').forEach(other=>other.style.opacity=other.dataset.mirrorScore===mark.dataset.mirrorScore?'1':'.2');
    };
    const hide=()=>{tooltip.hidden=true;host.querySelectorAll('[data-mirror-score]').forEach(other=>other.style.opacity='1')};
    mark.addEventListener('pointermove',show);mark.addEventListener('focus',show);mark.addEventListener('pointerleave',hide);mark.addEventListener('blur',hide);
  });
  return visibleDates.flatMap(d=>catalog.statuses.map((label,status)=>({label,date:d,value:historicalTotal(d,status),segments:historyData.points.filter(r=>catalog.snapshotLabels[r[0]]===d&&r[1]===status).map(r=>({score:r[2],value:r.at(-1)})).sort((a,b)=>Number(a.score)-Number(b.score))})));
}};
