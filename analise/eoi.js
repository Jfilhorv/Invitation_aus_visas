/* Official masked EOI snapshots. Separate facts; never inferred invitation flows. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id), cache=new Map();
  const fmt=v=>typeof v==='number'?new Intl.NumberFormat('en-AU').format(v):v??'—';
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const month=v=>new Intl.DateTimeFormat('en-AU',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(v+'-01T00:00:00Z'));
  const full=v=>new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z'));
  let catalog, selected=null, view='statuses', style='bar', table='data', revision=0, detailRevision=0, current=[], previous=[], chartItems=[],poolAllTime=false,poolDetail=null,poolTotals=null;
  let listCurrent=[],listPrevious=[];
  let listTipRevision=0;
  let allVisaMetadata=null;
  let issuedReady=null,issuedPeriod=null;
  const scope=()=>({date:$('snapshot').value==='all'?catalog.snapshotLabels.at(-1):$('snapshot').value,visa:$('visa').value,status:catalog.statuses.indexOf($('status').value),state:$('state').value});
  const exact=v=>typeof v==='number'&&Number.isFinite(v);
  const change=(a,b)=>exact(a)&&exact(b)?a-b:null;
  const delta=v=>v==null?'—':(v>0?'+':'')+fmt(v);
  const visaName=v=>v==='all'?'All · federal + state':v==='491-family'?'491 · family sponsored':v==='491'?'491 · state nominated':v;
  const visas=['189','190','491','491-family'];
  const realStates=['ACT','NSW','NT','QLD','SA','TAS','VIC','WA'];
  const eligibleStates=s=>catalog.breakdownSnapshots.includes(s.date)&&['190','491'].includes(s.visa);
  async function load(name,folder='eoi-data'){
    const key=folder+'/'+name;
    if(!cache.has(key))cache.set(key,fetch('./'+key,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('Cannot load '+name+' (HTTP '+r.status+')');return r.json()}).catch(e=>{cache.delete(key);throw e}));
    return cache.get(key);
  }
  const partition=(s,kind,date=s.date)=>load(`${date}-${s.visa}-${kind}.json`);
  function options(){
    const s=scope(),allowed=eligibleStates(s);
    $('state').disabled=!allowed;
    $('state').closest('label').hidden=!allowed;
    $('state').title=allowed?'State wished for nomination, not residence':'State breakdown applies to subclass 190 / state-nominated 491 only';
    if(!allowed)$('state').value='';
    const points=catalog.breakdownSnapshots.includes(s.date)&&!$('state').value;
    document.querySelector('[data-view="points"]').disabled=!points;
    document.querySelector('[data-view="states"]').disabled=!allowed;
    document.querySelector('[data-view="points"]').hidden=!points;
    document.querySelector('[data-view="states"]').hidden=!allowed;
    document.querySelector('[data-view="heatmap"]').hidden=!allowed;
    document.querySelector('[data-view="heatmap"]').disabled=!allowed;
    for(const name of ['statehistory'])document.querySelector(`[data-view="${name}"]`).hidden=!allowed;
    if((view==='points'&&!points)||(view==='pointshistory'&&$('state').value)||(['states','heatmap','statehistory'].includes(view)&&!allowed))view='history';
  }
  function rowsFor(data,s){return data.filter(r=>r[1]===s.status&&(!s.state||catalog.states[r[2]]===s.state));}
  function sourceCount(data,s,status){
    if(s.state)return data.find(r=>catalog.states[r[0]]===s.state&&r[1]===status)?.[2];
    return (s.visa==='all'?allVisaMetadata?.nationalTotals:catalog.nationalTotals)?.find(r=>catalog.snapshotLabels[r[0]]===s.date&&r[1]===s.visa&&r[2]===status)?.[3];
  }
  async function refresh(){
    const version=++revision; options(); const s=scope();
    $('error').hidden=true; $('coverageNote').textContent='Loading official archived snapshot…';
    const prev=catalog.snapshotLabels[catalog.snapshotLabels.indexOf(s.date)-1];
    const kind=s.state?'states':'occupations';
    try{
      if(s.visa==='all'&&!allVisaMetadata)allVisaMetadata=await load('all-visas.json');
      const result=await Promise.all([partition(s,kind),prev&&(!s.state||catalog.breakdownSnapshots.includes(prev))?partition(s,kind,prev):[],s.state?partition(s,'state-totals'):[]]);
      if(version!==revision)return;
      current=rowsFor(result[0],s); previous=rowsFor(result[1],s);
      listCurrent=result[0].filter(r=>!s.state||catalog.states[r[2]]===s.state);
      listPrevious=result[1].filter(r=>!s.state||catalog.states[r[2]]===s.state);
      $('kDate').textContent=s.date==='2026-11'?full(catalog.latestCoverage):month(s.date);
      $('kDateNote').textContent=$('snapshot').value==='all'?'All time · stock values use latest snapshot':s.date==='2026-11'?'Period label: 30 Nov · coverage ends 24 Nov':'Monthly reporting snapshot';
      for(const [id,status] of [['kSubmitted',0],['kInvited',1],['kLodged',2]])$(id).textContent=fmt(sourceCount(result[2],s,status));
      $('coverageNote').textContent=`EOI Pool · ${month(s.date)} · ${visaName(s.visa)} · ${s.state||'National distinct count'} · final update 2 Dec 2026. Archived history: Dec 2024–Nov 2026; November coverage ends 24 Nov. No residence or invitation date in this source.`;
      if(s.visa==='all')$('coverageNote').textContent+=' All visas: official distinct union of 189 / 190 / 491-state / 491-family, not their sum. Point bands may overlap across visas.';
      renderList(); renderChips(); await renderDetail(version);
    }catch(e){if(version!==revision)return;$('error').textContent='EOI data could not be loaded. '+e.message+' · Open this page through the local server, not file://.';$('error').hidden=false;$('coverageNote').textContent='Data unavailable; do not interpret blank values as zero.';}
  }
  function renderChips(){
    const s=scope(),chips=[['snapshot',$('snapshot').value==='all'?'All time · latest stocks':month(s.date)],['visa',visaName(s.visa)],['status',$('status').value]];
    if(s.state)chips.push(['state',s.state]);
    $('chips').innerHTML=chips.map(([id,label])=>`<button data-reset="${id}" title="Reset ${id}">${esc(label)} ×</button>`).join('');
    $('chips').querySelectorAll('button').forEach(b=>b.onclick=()=>{const defaults={snapshot:catalog.snapshotLabels.at(-1),visa:'189',status:'SUBMITTED',state:''};$(b.dataset.reset).value=defaults[b.dataset.reset];if(b.dataset.reset==='snapshot')poolAllTime=false;refresh()});
  }
  function renderList(){
    ++listTipRevision;$('tooltip').hidden=true;
    const query=$('search').value.trim().toLowerCase(),sort=$('sort').value;
    const submitted=new Map(listCurrent.filter(r=>r[1]===0).map(r=>[r[0],r.at(-1)])),invited=new Map(listCurrent.filter(r=>r[1]===1).map(r=>[r[0],r.at(-1)])),old=new Map(listPrevious.filter(r=>r[1]===0).map(r=>[r[0],r.at(-1)]));
    const s=scope(),previousDate=catalog.snapshotLabels[catalog.snapshotLabels.indexOf(s.date)-1];
    let rows=current.map(r=>({id:r[0],count:r.at(-1),submitted:submitted.get(r[0]),invited:invited.get(r[0]),before:old.get(r[0]),change:change(submitted.get(r[0]),old.get(r[0])),...catalog.occupations[r[0]]}));
    rows=rows.filter(r=>(r.code+' '+r.name).toLowerCase().includes(query));
    const field=sort.startsWith('submitted')?'submitted':sort.startsWith('invited')?'invited':'count',ascending=sort.endsWith('-asc');
    rows.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='change'?(b.change??-Infinity)-(a.change??-Infinity)||a.name.localeCompare(b.name):exact(a[field])!==exact(b[field])?(exact(a[field])?-1:1):exact(a[field])?((ascending?1:-1)*(a[field]-b[field])||a.name.localeCompare(b.name)):a.name.localeCompare(b.name));
    document.querySelectorAll('[data-list-sort]').forEach(button=>{const active=field===button.dataset.listSort;button.textContent=button.dataset.listSort==='submitted'?'Submitted':'Invited';if(active)button.textContent+=ascending?' ↑':' ↓';button.closest('th').setAttribute('aria-sort',active?(ascending?'ascending':'descending'):'none');});
    if(!rows.some(r=>r.id===selected))selected=rows[0]?.id??null;
    const statusLabel=$('status').value[0]+$('status').value.slice(1).toLowerCase();
    $('sort').querySelector('[value="count"]').textContent='Most '+statusLabel;
    $('sort').querySelector('[value="change"]').textContent='Largest Submitted increase';
    $('listCount').textContent=rows.length+' published occupations';
    $('listCount').title='List follows the '+statusLabel+' status filter. Count sorting uses '+statusLabel+'; increase sorting uses Submitted net change.';
    const submittedInfo=r=>{
      const percentage=exact(r.change)&&exact(r.before)&&r.before>0?(r.change>0?'+':'')+(r.change/r.before*100).toFixed(1)+'%':'Unavailable';
      return `Submitted EOI stock · ${month(s.date)}\nCurrent: ${fmt(r.submitted)}\nPrevious snapshot: ${previousDate?month(previousDate):'Not available'}\nPrevious: ${fmt(r.before)}\nNet change: ${exact(r.change)?delta(r.change):'Unavailable (missing or suppressed count)'}\nPercentage change: ${percentage}\nSame occupation / visa / state context. Net stock change is not new submissions or invitations during the month.`;
    };
    $('occupationRows').innerHTML=rows.map(r=>`<tr class="${r.id===selected?'selected active':''}" data-id="${r.id}" tabindex="0" aria-label="Select ${esc(r.name)}"><td class="code">${esc(r.code||'—')}</td><td class="name"><button data-id="${r.id}" tabindex="-1" aria-pressed="${r.id===selected}">${esc(r.name)}</button><div class="bt-hint">${esc(statusLabel)} stock${s.status===0?'':': '+esc(fmt(r.count))}</div></td><td class="numeric num submitted-stock" data-submitted-info title="${esc(submittedInfo(r))}" aria-label="${esc(submittedInfo(r))}">${esc(fmt(r.submitted))}</td><td class="numeric num invited-stock" title="Published Invited EOI stock in this snapshot; not invitations issued during the month">${esc(fmt(r.invited))}</td></tr>`).join('')||'<tr><td colspan="4">No published occupation rows for these filters. Missing is not zero.</td></tr>';
    $('occupationRows').querySelectorAll('tr[data-id]').forEach(tr=>{
      const choose=()=>{selected=Number(tr.dataset.id);renderList();renderDetail(revision).catch(showDetailError)};
      tr.onclick=choose;
      tr.onkeydown=event=>{if(event.target===tr&&['Enter',' '].includes(event.key)){event.preventDefault();choose();$('occupationRows').querySelector(`tr[data-id="${selected}"]`)?.focus()}};
    });
    bindInvitedTooltips();
  }
  function bindInvitedTooltips(){
    $('occupationRows').querySelectorAll('.invited-stock').forEach(cell=>{
      cell.removeAttribute('title');cell.tabIndex=0;
      cell.setAttribute('aria-label','Invited EOI stock: '+cell.textContent+'. Focus to read recorded points and counts.');
      const position=event=>{
        const tip=$('tooltip'),box=cell.getBoundingClientRect();
        tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,(event?.clientX||box.x+box.width/2)-tip.offsetWidth/2))+'px';
        tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,(event?.clientY||box.y)-tip.offsetHeight-12))+'px';
      };
      const show=async event=>{
        const token=++listTipRevision,version=revision,s=scope(),id=Number(cell.closest('tr').dataset.id),occupation=catalog.occupations[id],total=cell.textContent,tip=$('tooltip');
        const header=`<strong>${esc(occupation.name)}</strong><br>Invited EOI stock: <strong>${esc(total)}</strong><br>${esc(month(s.date))}${s.date==='2026-11'?' · through 24 Nov':''} · Visa ${esc(visaName(s.visa))} · ${esc(s.state||'National')}`;
        tip.innerHTML=header+'<br>Loading published points…';tip.hidden=false;position(event);
        if(s.state){tip.innerHTML=header+'<br><br>Recorded points by state are not available in this archive. Clear State for the national breakdown. National point counts are not allocated to states.';position(event);return;}
        try{
          const history=await load(`detail-history-${s.visa}-${id}.json`);
          if(token!==listTipRevision||version!==revision||!cell.isConnected)return;
          const rows=history.points.filter(r=>catalog.snapshotLabels[r[0]]===s.date&&r[1]===1).sort((a,b)=>Number(a[2])-Number(b[2]));
          tip.innerHTML=header+`<div class="invited-tooltip-heading">Recorded points → published EOIs</div><div class="invited-tooltip-points">${rows.map(r=>`<span><span>${esc(r[2])} pts</span><strong>${esc(fmt(r.at(-1)))}</strong></span>`).join('')||'<span>No published point cells.</span>'}</div><div class="invited-tooltip-note">&lt;20 stays suppressed. Recorded points may differ from invitation-time points. These are stocks, not invitations issued during the month.</div>`;
          if(s.visa==='all')tip.innerHTML+='<div class="invited-tooltip-note">All visas: each point band is counted distinctly, but the same EOI may appear at different points across visas. Bands must not be summed.</div>';
          position(event);
        }catch(e){if(token!==listTipRevision||version!==revision)return;tip.innerHTML=header+'<br>Point breakdown could not be loaded. No values inferred.';position(event);}
      };
      const hide=()=>{++listTipRevision;$('tooltip').hidden=true;};
      cell.addEventListener('pointerenter',show);cell.addEventListener('focus',show);cell.addEventListener('pointermove',position);cell.addEventListener('pointerleave',hide);cell.addEventListener('blur',hide);
    });
  }
  function showDetailError(e){$('error').textContent=e.message;$('error').hidden=false;}
  async function renderDetail(version){
    const detailVersion=++detailRevision;
    const s=scope(),occ=catalog.occupations[selected],count=current.find(r=>r[0]===selected)?.at(-1);
    $('occupationTitle').textContent=occ?.name||'No occupation selected';
    $('occupationContext').textContent=occ?`${occ.code?'ANZSCO '+occ.code+' · ':''}${visaName(s.visa)} · ${catalog.statuses[s.status]} · ${s.state||'National'} · snapshot ${month(s.date)}`:'Choose another filter or clear the search.';
    $('detailCount').textContent=fmt(count);$('detailStatus').textContent=catalog.statuses[s.status]+' EOIs';
    document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    document.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===(view==='statuses'?'bar':style))));
    document.querySelectorAll('[data-table]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.table===table)));
    document.querySelectorAll('[data-style]').forEach(b=>b.disabled=['heatmap','changes','topchanges','pointshistory','statuses','issued'].includes(view));
    ['snapshot','status'].forEach(id=>{$(id).disabled=view==='issued';$(id).title=view==='issued'?'EOI stock filter. Issued invitations use their own published-period selector.':id==='snapshot'?'All time expands stock history; list and KPI stocks use the latest month, never summed snapshots.':'EOI status filter';});
    if(view==='issued'&&selected!=null){
      $('detailCount').textContent='—';$('detailStatus').textContent='Issued invitations';
      $('plot').innerHTML='<div class="empty">Loading validated invitation publications…</div>';
      const issuedCatalog=await load('catalog.json','invitation-data');
      const data=issuedCatalog.availableCodes.includes(occ.code)?await load(`occupation-${occ.code}.json`,'invitation-data'):{rounds:[],events:[]};
      if(version!==revision||detailVersion!==detailRevision)return;
      issuedReady={catalog:issuedCatalog,data,occupation:occ};chartItems=[];draw();return;
    }
    if(selected==null){issuedReady=null;chartItems=[];draw();if(view==='issued'){$('detailStatus').textContent='Issued · published coverage';$('detailTable').innerHTML='<p>Select an occupation with the current EOI list filters to inspect published invitation coverage.</p>';}else renderTable();return;}
    let data;
    if(['changes','statehistory','pointshistory'].includes(view)){
      let history;
      if(s.state||view!=='changes'){
        const detail=await load(`detail-history-${s.visa}-${selected}.json`);if(version!==revision||detailVersion!==detailRevision)return;
        history=detail;
      }
      if(view==='changes'){
        let stocks;
        if(s.state)stocks=catalog.snapshotLabels.map((date,i)=>({label:month(date),date,value:history.states.find(r=>r[0]===i&&r[1]===s.status&&r[2]===s.state)?.at(-1)}));
        else {const rows=await load(`history-${s.visa}.json`);if(version!==revision||detailVersion!==detailRevision)return;stocks=catalog.snapshotLabels.map((date,i)=>({label:month(date),date,value:rows.find(r=>r[0]===i&&r[1]===selected&&r[2]===s.status)?.at(-1)}));}
        data=stocks.map((r,i)=>({...r,after:r.value,before:stocks[i-1]?.value,value:change(r.value,stocks[i-1]?.value),percent:exact(r.value)&&exact(stocks[i-1]?.value)&&stocks[i-1].value>0?100*(r.value-stocks[i-1].value)/stocks[i-1].value:null}));
        $('chartNote').textContent='Selected occupation · monthly net stock changes across the archived history, not invitation flows. Missing/suppressed pairs have no delta; percentages require a positive previous count.';
      }else if(view==='statehistory'){
        const states=s.state?[s.state]:realStates;
        data=catalog.snapshotLabels.flatMap((date,i)=>states.map(series=>({label:month(date),date,series,value:history.states.find(r=>r[0]===i&&r[1]===s.status&&r[2]===series)?.at(-1)})));
        $('chartNote').textContent='Selected occupation · monthly EOI stocks by indicated state, not residence. State slices may overlap; do not sum. Missing/suppressed counts break lines. November coverage ends 24 Nov.';
      }else{
        const scores=[...new Set(history.points.filter(r=>r[1]===s.status).map(r=>r[2]))].sort((a,b)=>Number(a)-Number(b));
        data=scores.flatMap(score=>catalog.snapshotLabels.map((date,i)=>({label:score+' points',state:month(date),date,score,value:history.points.find(r=>r[0]===i&&r[1]===s.status&&r[2]===score)?.at(-1)})));
        $('chartNote').textContent='Selected occupation · monthly national stock by score. Darker cells mean more EOIs, not invitation cut-offs. Missing and <20 remain distinct. Scroll horizontally to inspect all months; no state × points join.';
      }
    }else if(['visas','visahistory'].includes(view)){
      if(view==='visas'){
        const slices=await Promise.all(visas.map(visa=>partition({...s,visa},s.state?'states':'occupations')));if(version!==revision||detailVersion!==detailRevision)return;
        data=visas.flatMap((visa,i)=>catalog.statuses.map((series,status)=>({label:visaName(visa),series,status,date:s.date,value:s.state&&!['190','491'].includes(visa)?undefined:slices[i].find(r=>r[0]===selected&&r[1]===status&&(!s.state||catalog.states[r[2]]===s.state))?.at(-1)})));
      }else{
        const slices=await Promise.all(visas.map(visa=>load(s.state?`detail-history-${visa}-${selected}.json`:`history-${visa}.json`).catch(e=>{if(s.state&&!['190','491'].includes(visa))return null;throw e})));if(version!==revision||detailVersion!==detailRevision)return;
        data=catalog.snapshotLabels.flatMap((date,i)=>visas.filter(visa=>!s.state||['190','491'].includes(visa)).map(visa=>{const rows=slices[visas.indexOf(visa)];return {label:month(date),date,series:visaName(visa),value:s.state?rows.states.find(r=>r[0]===i&&r[1]===s.status&&r[2]===s.state)?.at(-1):rows.find(r=>r[0]===i&&r[1]===selected&&r[2]===s.status)?.at(-1)}}));
      }
      $('chartNote').textContent='Selected occupation · separate visa stocks, not a combined total or invitation probability. One EOI can indicate multiple visa options. State context applies only to 190 / state-nominated 491. Missing is not zero.';
    }else if(view==='topchanges'){
      const old=new Map(previous.map(r=>[r[0],r.at(-1)])),query=$('search').value.trim().toLowerCase();
      data=current.map(r=>{const o=catalog.occupations[r[0]],before=old.get(r[0]),value=change(r.at(-1),before);return {label:o.code+' · '+o.name,occupation:o.name,code:o.code,date:s.date,value,before,after:r.at(-1),percent:exact(value)&&before>0?100*value/before:null}})
        .filter(r=>exact(r.value)&&(r.code+' '+r.occupation).toLowerCase().includes(query)).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)||a.label.localeCompare(b.label));
      $('chartNote').textContent='Largest absolute net stock changes vs previous snapshot · all comparable occupations matching the search, no top-12 cut-off. Scroll for more. Selected visa/state/status; not invitation flows. Suppressed/missing pairs excluded.';
    }else if(view==='statuses'){
      if(s.state){
        data=[];
        $('chartNote').textContent='Selected occupation · points by status are national only in this archive. Clear the State filter to see this chart. State totals cannot be joined to national score counts to invent a state × score distribution.';
      }else{
        const [detail,totals]=await Promise.all([load(`detail-history-${s.visa}-${selected}.json`),load(`history-${s.visa}.json`)]);if(version!==revision||detailVersion!==detailRevision)return;
        poolDetail=detail;poolTotals=totals;data=[];
        $('chartNote').textContent='Selected occupation · EOI pool stocks, not a conversion funnel or monthly invitations. Invited/Lodged points may differ from invitation-time points. No onshore/offshore split. <20 cells are not estimated. Status filter controls list/KPIs; this chart compares all five statuses. View month follows Snapshot; All time shows separate months through Snapshot, never a sum.';
      }
    }else if(view==='heatmap'){
      const rows=await partition(s,'states');if(version!==revision||detailVersion!==detailRevision)return;
      const query=$('search').value.trim().toLowerCase(),realStates=['ACT','NSW','NT','QLD','SA','TAS','VIC','WA'].filter(x=>!s.state||s.state===x);
      const visible=current.filter(r=>{const o=catalog.occupations[r[0]];return (o.code+' '+o.name).toLowerCase().includes(query)}).sort((a,b)=>(exact(b.at(-1))?b.at(-1):-1)-(exact(a.at(-1))?a.at(-1):-1)||a[0]-b[0]).slice(0,8);
      data=visible.flatMap(r=>realStates.map(state=>{const o=catalog.occupations[r[0]];return {label:o.code+' · '+o.name,occupation:o.name,code:o.code,state,date:s.date,value:rows.find(x=>x[0]===r[0]&&x[1]===s.status&&catalog.states[x[2]]===state)?.at(-1)}}));
      $('chartNote').textContent='Up to 8 occupations ranked by published stock in the list context · states wished for nomination, not residence. Darker cells = larger stock, not better odds. ANY/administrative categories excluded; states are not added together. <20 and missing remain distinct.';
    }else if(view==='history'){
      if(s.state){
        const slices=await Promise.all(catalog.breakdownSnapshots.map(date=>partition(s,'states',date)));
        if(version!==revision||detailVersion!==detailRevision)return;
        data=catalog.breakdownSnapshots.map((date,i)=>({label:month(date),date,value:slices[i].find(r=>r[0]===selected&&r[1]===s.status&&catalog.states[r[2]]===s.state)?.at(-1)}));
      }else{
        const rows=await load(`history-${s.visa}.json`);if(version!==revision||detailVersion!==detailRevision)return;
        data=catalog.snapshotLabels.map((date,i)=>({label:month(date),date,value:rows.find(r=>r[0]===i&&r[1]===selected&&r[2]===s.status)?.at(-1)}));
      }
      $('chartNote').textContent=s.state?'State-specific stock history across the archived monthly snapshots. No interpolation; November ends 24 Nov.':'Monthly EOI stock, not invitations during the month. Missing/suppressed observations break the line. November coverage ends 24 Nov.';
    }else{
      const rows=await partition(s,view);if(version!==revision||detailVersion!==detailRevision)return;
      data=rows.filter(r=>r[0]===selected&&r[1]===s.status&&(!s.state||catalog.states[r[2]]===s.state)).map(r=>({label:view==='states'?catalog.states[r[2]]:r[2],date:s.date,value:r.at(-1)}));
      data.sort((a,b)=>view==='points'?(Number(a.label)||-1)-(Number(b.label)||-1):String(a.label).localeCompare(String(b.label)));
      $('chartNote').textContent=view==='points'?'National distribution of published EOI stock by points. Not invitation cut-offs. State × points cross-tab is not available here. <20 markers have no estimated bar height.':'State wished for nomination, not onshore/offshore residence. ANY is a separate category, not a total. Do not add overlapping state slices. <20 markers have no estimated bar height.';
    }
    if(s.visa==='all')$('chartNote').textContent+=' All visas: distinct EOIs from the official union, not a sum of visa stocks. Point bands may overlap across visas; do not add them.';
    chartItems=data; draw();renderTable();
  }
  function renderTable(){
    if(view==='issued')return;
    if(table==='documentation'){
      $('detailTable').innerHTML=`<h3>Grain and source</h3><p>Distinct EOIs per snapshot and selected dimensions. These are stocks, not unique people or invitation events. Status INVITED does not mean invitations issued during that month. LODGED is not visa grants.</p><h3>Coverage</h3><p>Occupation snapshots: Dec 2024–Nov 2026. Point and state distributions: Dec 2024–Nov 2026. The final official update was 2 Dec 2026, with data through 24 Nov although the period label is 30 Nov. All published occupations are included, not just the validation sample.</p><h3>Suppression and aggregation</h3><p>&lt;20 remains suppressed. Missing rows are not zero. Suppressed/missing values have no change calculation or estimated chart height. Do not sum snapshots, visa tracks or overlapping state slices. Point and state exports are separate marginals; this page never joins them to invent state-by-score cells.</p><h3>Location, dates and ANZSCO</h3><p>Nominated State is the state wished for nomination, not residence or confirmed nomination. No onshore/offshore, WA stream, invitation date or round identifier is exposed in this dataset. The published occupation codes are retained as source codes; the glossary does not explicitly identify the ANZSCO edition. No EOI counts have been merged into the Home LATEST, IAS or streak.</p><p><a href="${esc(catalog.source)}" target="_blank" rel="noopener">Official government dashboard ↗</a> · <a href="./eoi-data/provenance.json" target="_blank">Archived source checksums ↗</a></p>`;
      return;
    }
    if(view==='visas'){
      $('detailTable').innerHTML=`<table><thead><tr><th>Visa</th><th>Status</th><th>Snapshot</th><th class="numeric">Published stock</th></tr></thead><tbody>${chartItems.map(r=>`<tr><td>${esc(r.label)}</td><td>${esc(r.series)}</td><td>${esc(month(r.date))}</td><td class="numeric">${esc(fmt(r.value))}</td></tr>`).join('')}</tbody></table>`;return;
    }
    if(view==='statuses'){
      $('detailTable').innerHTML=`<table><thead><tr><th>Snapshot / status</th><th>Recorded points</th><th class="numeric">Published count</th><th>Evidence</th></tr></thead><tbody>${chartItems.map(r=>`<tr><td>${esc(month(r.date)+' · '+r.label)}</td><td>All points · published total</td><td class="numeric">${esc(fmt(r.value))}</td><td>${r.value==='<20'?'Suppressed':r.value==null?'Not published':'Independent status total'}</td></tr>${r.segments.map(segment=>`<tr><td>${esc(month(r.date)+' · '+r.label)}</td><td>${esc(segment.score)}</td><td class="numeric">${esc(fmt(segment.value))}</td><td>${segment.value==='<20'?'Suppressed · no estimated height':'Exact score cell'}</td></tr>`).join('')}`).join('')||'<tr><td colspan="4">Points-by-status detail is unavailable for this context. No values inferred.</td></tr>'}</tbody></table>`;return;
    }
    if(['statehistory','visahistory','pointshistory'].includes(view)){
      $('detailTable').innerHTML=`<table><thead><tr><th>Snapshot</th><th>${view==='pointshistory'?'Points':view==='statehistory'?'State indicated':'Visa'}</th><th>EOI status</th><th class="numeric">Published count</th></tr></thead><tbody>${chartItems.map(r=>`<tr><td>${esc(month(r.date))}</td><td>${esc(r.series??r.score)}</td><td>${esc($('status').value)}</td><td class="numeric">${esc(fmt(r.value))}</td></tr>`).join('')}</tbody></table>`;return;
    }
    if(['changes','topchanges','heatmap'].includes(view)){
      $('detailTable').innerHTML=`<table><thead><tr><th>${view==='changes'?'Snapshot':'Occupation'}</th>${view==='heatmap'?'<th>State indicated</th><th class="numeric">Published count</th><th>Evidence</th>':'<th class="numeric">Previous</th><th class="numeric">Current</th><th class="numeric">Net change / %</th>'}</tr></thead><tbody>${chartItems.map(r=>`<tr><td>${esc(r.label)}</td>${view==='heatmap'?`<td>${esc(r.state)}</td><td class="numeric">${esc(fmt(r.value))}</td><td>${r.value==='<20'?'Suppressed':r.value==null?'Not published':'Exact count'}</td>`:`<td class="numeric">${esc(fmt(r.before))}</td><td class="numeric">${esc(fmt(r.after))}</td><td class="numeric">${esc(delta(r.value))} / ${r.percent==null?'—':(r.percent>0?'+':'')+r.percent.toFixed(1)+'%'}</td>`}</tr>`).join('')||'<tr><td colspan="4">No comparable published values for these filters.</td></tr>'}</tbody></table>`;
      return;
    }
    const label=view==='points'?'Points':view==='history'?'Snapshot':view==='statuses'?'Status':view==='visas'?'Visa':'State indicated';
    $('detailTable').innerHTML=`<table><thead><tr><th>${label}</th><th>EOI status</th><th class="numeric">Published count</th><th>Evidence</th></tr></thead><tbody>${chartItems.map(r=>`<tr><td>${esc(r.label)}</td><td>${esc(view==='statuses'?r.label:$('status').value)}</td><td class="numeric">${esc(fmt(r.value))}</td><td>${r.value==='<20'?'Suppressed':r.value==null?'Not published':'Exact count'}</td></tr>`).join('')||'<tr><td colspan="4">No published values.</td></tr>'}</tbody></table>`;
  }
  function draw(){
    $('tooltip').hidden=true;
    if(view==='issued'&&issuedReady){
      const s=scope(),result=window.IssuedInvitations.render({...issuedReady,host:$('plot'),tableHost:$('detailTable'),visa:s.visa,state:s.state,period:issuedPeriod,table,onPeriodChange:value=>{issuedPeriod=value;draw()}});
      issuedPeriod=result.period;$('detailCount').textContent=fmt(result.total);$('detailStatus').textContent='Issued · published coverage';
      $('occupationContext').textContent=`ANZSCO ${issuedReady.occupation.code} · published invitation events · ${result.context}`;
      $('chartNote').textContent='Invitations issued, not Invited EOI stock. Uses Visa / State / occupation and the published period below. Snapshot / Status do not apply here; the list and top KPIs remain EOI stocks. Coverage gaps are unknown, not zero.';
      return;
    }
    if(view==='statuses'&&!scope().state&&selected!=null&&poolDetail){
      chartItems=window.PoolOverview.render({host:$('plot'),catalog,historyData:poolDetail,mirrorTotals:poolTotals,selected,date:scope().date,allTime:poolAllTime,allVisa:scope().visa==='all',onMonthChange:value=>{
        poolAllTime=value==='all';
        if(!poolAllTime&&$('snapshot').value!==value){$('snapshot').value=value;refresh();}
        else renderDetail(revision).catch(showDetailError);
      }});return;
    }
    if(!chartItems.length){$('plot').innerHTML='<div class="empty">No published values for this view and context.</div>';return;}
    if(['heatmap','pointshistory'].includes(view)){drawMatrix();return;}
    if(view==='visas'){drawVisaStatuses();return;}
    if(['changes','topchanges'].includes(view)){drawChanges();return;}
    if(['statehistory','visahistory'].includes(view)){drawSeries();return;}
    if(view==='statuses'){drawStatusPoints();return;}
    const w=Math.max(330,Math.min(1000,$('plot').clientWidth-28)),h=320,p={left:55,right:20,top:30,bottom:70},inner=w-p.left-p.right,bottom=h-p.bottom;
    const nums=chartItems.map(r=>r.value).filter(exact),max=Math.max(1,...nums),step=inner/chartItems.length,bw=Math.min(view==='visas'?105:23,step*.66);
    const x=i=>p.left+step*(i+.5),y=v=>bottom-(bottom-p.top)*v/max;
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(view)} · ${esc($('status').value)} EOI stock"><desc>Published EOI counts. Suppressed and missing counts are not plotted as numeric values.</desc>`;
    for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);svg+=`<line class="grid" x1="${p.left}" x2="${w-p.right}" y1="${yy}" y2="${yy}"/><text class="axis" x="${p.left-9}" y="${yy+4}" text-anchor="end">${esc(fmt(Math.round(v)))}</text>`;}
    if(style==='line'){
      let path='';chartItems.forEach((r,i)=>{if(exact(r.value)){path+=(i&&exact(chartItems[i-1].value)?'L':'M')+x(i)+','+y(r.value)+' ';}});
      svg+=`<path d="${path}" fill="none" stroke="var(--pool-teal)" stroke-width="2"/>`;
    }
    chartItems.forEach((r,i)=>{
      const xx=x(i),labelEvery=Math.max(1,Math.ceil(chartItems.length/Math.min(18,Math.floor(inner/42))));
      if(exact(r.value)){
        svg+=style==='bar'?`<rect class="bar mark" data-mark="${i}" tabindex="0" role="img" aria-label="${esc(r.label)}: ${esc(fmt(r.value))} EOIs" x="${xx-bw/2}" y="${y(r.value)}" width="${bw}" height="${Math.max(1,bottom-y(r.value))}" rx="1"/>`:`<circle class="bar mark" data-mark="${i}" tabindex="0" role="img" aria-label="${esc(r.label)}: ${esc(fmt(r.value))} EOIs" cx="${xx}" cy="${y(r.value)}" r="4"/>`;
      }else if(r.value==='<20')svg+=`<text class="suppressed mark" data-mark="${i}" tabindex="0" x="${xx}" y="${bottom-8}" text-anchor="middle">*</text>`;
      if(i%labelEvery===0||i===chartItems.length-1)svg+=`<text class="axis" transform="translate(${xx},${bottom+17}) rotate(-48)" text-anchor="end">${esc(r.label)}</text>`;
    });
    $('plot').innerHTML=svg+'</svg>';
    bindMarks();
  }
  function drawChanges(){
    const w=Math.max(330,Math.min(1000,$('plot').clientWidth-28)),left=Math.min(285,w*.43),right=65,h=chartItems.length*35+42,mid=left+(w-left-right)/2,range=Math.max(1,...chartItems.map(r=>r.value).filter(exact).map(Math.abs)),scale=(w-left-right)/2/range;
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Largest net EOI stock changes"><desc>Signed stock differences, not new invitations. Rows ranked by absolute change.</desc><line class="grid" x1="${mid}" x2="${mid}" y1="5" y2="${h-25}"/><text class="axis" x="${mid}" y="${h-8}" text-anchor="middle">0 · net change</text>`;
    chartItems.forEach((r,i)=>{const y=12+i*35,width=exact(r.value)?Math.abs(r.value)*scale:0,x=r.value<0?mid-width:mid;svg+=`<text class="matrix-label" x="${left-8}" y="${y+13}" text-anchor="end"><title>${esc(r.label)}</title>${esc(shortLabel(r.label,Math.floor((left-10)/6)))}</text>${exact(r.value)?`<rect class="mark" data-mark="${i}" tabindex="0" aria-label="${esc(r.label)}: ${esc(delta(r.value))}" x="${x}" y="${y}" width="${Math.max(2,width)}" height="19" fill="${r.value<0?'var(--pool-pink)':'var(--pool-teal)'}"/>`:''}<text class="matrix-value" x="${w-right+7}" y="${y+14}">${esc(delta(r.value))}</text>`});
    $('plot').innerHTML=`<div style="max-height:440px;overflow-y:auto" tabindex="0" aria-label="${view==='changes'?'Monthly occupation changes':'All comparable occupations'}; scroll for more">`+svg+'</svg></div>';bindMarks();
  }
  function shortLabel(label,length){return label.length>length?label.slice(0,Math.max(1,length-1))+'…':label;}
  const scoreColor=score=>Number.isFinite(Number(score))?`hsl(${(210+Number(score)/5*137.508)%360} 62% 43%)`:'#78838d';
  function drawStatusPoints(){
    const w=Math.max(330,Math.min(1000,$('plot').clientWidth-28)),h=350,left=58,right=12,top=35,bottom=260,step=(w-left-right)/5,bw=Math.min(105,step*.72);
    const known=r=>r.segments.reduce((sum,cell)=>sum+(exact(cell.value)?cell.value:0),0),max=Math.max(1,...chartItems.map(known)),y=value=>bottom-(bottom-top)*value/max;
    const meanings={SUBMITTED:'EOI submitted · not a visa application',INVITED:'Invitation issued · not a grant',LODGED:'Visa application lodged · not granted',HOLD:'EOI suspended',CLOSED:'EOI closed · individual reason not published'};
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="EOI status stocks stacked by recorded points"><desc>Five status bars split by published score cells. Only exact counts have height. Suppressed score cells are not estimated. Totals are independently published and may exceed the visible stack. Invited and Lodged scores are not necessarily the scores at invitation.</desc>`;
    for(let i=0;i<=4;i++){const value=max*i/4;svg+=`<line class="grid" x1="${left}" x2="${w-right}" y1="${y(value)}" y2="${y(value)}"/><text class="axis" x="${left-8}" y="${y(value)+4}" text-anchor="end">${esc(fmt(Math.round(value)))}</text>`;}
    chartItems.forEach((r,i)=>{
      const x=left+step*(i+.5);let sum=0;
      r.segments.forEach((segment,j)=>{if(!exact(segment.value))return;const low=sum;sum+=segment.value;const height=y(low)-y(sum);svg+=`<rect class="mark" data-mark="${i}" data-score-index="${j}" data-published-value="${segment.value}" data-score="${esc(segment.score)}" data-status="${r.label}" tabindex="0" role="img" aria-label="${esc(r.label+' · '+segment.score+' points: '+fmt(segment.value)+' EOIs')}" x="${x-bw/2}" y="${y(sum)}" width="${bw}" height="${height}" fill="${scoreColor(segment.score)}" stroke="var(--bt-paper)" stroke-width=".6"/>`;if(height>=20&&bw>=38)svg+=`<text style="fill:white;font-size:10px;pointer-events:none" x="${x}" y="${y(sum)+height/2+3}" text-anchor="middle">${esc(fmt(segment.value))}</text>`;});
      const suppressed=r.segments.filter(c=>c.value==='<20');
      svg+=`<text class="mark" data-mark="${i}" tabindex="0" x="${x}" y="${Math.max(20,y(sum)-9)}" text-anchor="middle" style="font-size:${w<450?10:12}px">${esc(fmt(r.value))}${suppressed.length?' *':''}</text><text class="axis" transform="translate(${x},${bottom+17}) rotate(-38)" text-anchor="end">${r.label}</text>`;
      if(suppressed.length)svg+=`<text class="mark suppressed" data-mark="${i}" tabindex="0" x="${x}" y="${bottom+70}" text-anchor="middle">&lt;20 *</text>`;
    });
    const scores=[...new Set(chartItems.flatMap(r=>r.segments.map(c=>c.score)))].sort((a,b)=>Number(a)-Number(b));
    $('plot').innerHTML=svg+'</svg>'+`<div class="status-points-legend" aria-label="Recorded points legend">${scores.map(score=>`<span><i style="background:${scoreColor(score)}"></i>${esc(score)} pts</span>`).join('')}</div><p class="status-points-key">Numbers above bars = published status totals · * = suppressed score cells, excluded from stack height. Colours represent points, not approval outcomes.</p>`;
    bindMarks();
    $('plot').querySelectorAll('[data-mark]').forEach(mark=>{
      const r=chartItems[Number(mark.dataset.mark)];mark.setAttribute('title',meanings[r.label]);
    });
  }
  function drawSeries(){
    const groups=[...new Set(chartItems.map(r=>r.series))],dates=catalog.snapshotLabels,w=Math.max(330,Math.min(1000,$('plot').clientWidth-28)),h=340,left=55,right=15,top=25,bottom=245,step=(w-left-right)/dates.length,max=Math.max(1,...chartItems.map(r=>r.value).filter(exact)),colors=['#009b8b','#e23084','#536dce','#b86b19','#8752b9','#13799c','#b74859','#5c7937'];
    const x=i=>left+step*(i+.5),y=v=>bottom-(bottom-top)*v/max;
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${view==='statehistory'?'Indicated state':'Visa'} stock history"><desc>Separate monthly stock series, not additive. Missing and suppressed values break lines.</desc>`;
    for(let i=0;i<=4;i++){const v=max*i/4;svg+=`<line class="grid" x1="${left}" x2="${w-right}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left-7}" y="${y(v)+4}" text-anchor="end">${esc(fmt(Math.round(v)))}</text>`;}
    groups.forEach((series,g)=>{
      if(style==='line'){let path='',connected=false;dates.forEach((date,i)=>{const r=chartItems.find(r=>r.series===series&&r.date===date);if(exact(r?.value)){path+=(connected?'L':'M')+x(i)+','+y(r.value)+' ';connected=true}else connected=false});svg+=`<path d="${path}" fill="none" stroke="${colors[g%colors.length]}" stroke-width="2"/>`;}
      chartItems.forEach((r,i)=>{if(r.series!==series)return;const xx=x(dates.indexOf(r.date)),width=step*.82/groups.length,barX=xx-step*.41+g*width;
        if(exact(r.value))svg+=style==='bar'?`<rect class="mark" data-mark="${i}" tabindex="0" aria-label="${esc(r.label+' · '+series+': '+fmt(r.value))}" x="${barX}" y="${y(r.value)}" width="${Math.max(.5,width-1)}" height="${Math.max(1,bottom-y(r.value))}" fill="${colors[g%colors.length]}"/>`:`<circle class="mark" data-mark="${i}" tabindex="0" aria-label="${esc(r.label+' · '+series+': '+fmt(r.value))}" cx="${xx}" cy="${y(r.value)}" r="3" fill="${colors[g%colors.length]}"/>`;
        else if(r.value==='<20')svg+=`<text class="mark suppressed" data-mark="${i}" tabindex="0" x="${style==='bar'?barX+width/2:xx}" y="${bottom-5}" text-anchor="middle">*</text>`;
      });
    });
    const every=Math.max(1,Math.ceil(dates.length/Math.max(1,Math.floor((w-left)/55))));dates.forEach((date,i)=>{if(i%every===0||i===dates.length-1)svg+=`<text class="axis" transform="translate(${x(i)},${bottom+15}) rotate(-48)" text-anchor="end">${esc(month(date))}</text>`});
    $('plot').innerHTML=svg+'</svg>'+`<div style="display:flex;flex-wrap:wrap;gap:8px;font-size:10px;padding:0 5px 10px">${groups.map((series,g)=>`<span><span style="color:${colors[g%colors.length]}">●</span> ${esc(series)}</span>`).join('')}</div>`;bindMarks();
  }
  function drawVisaStatuses(){
    const w=Math.max(620,Math.min(1000,$('plot').clientWidth-28)),h=330,left=55,bottom=260,step=(w-left-15)/4,bw=Math.min(28,step*.8/5),max=Math.max(1,...chartItems.map(r=>r.value).filter(exact)),colors=['#009b8b','#e23084','#536dce','#b86b19','#78838d'],y=v=>bottom-232*v/max;
    let svg=`<svg style="min-width:${w}px" viewBox="0 0 ${w} ${h}" role="img" aria-label="Five EOI status stocks per visa">`;
    for(let i=0;i<=4;i++){const v=max*i/4;svg+=`<line class="grid" x1="${left}" x2="${w-15}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left-8}" y="${y(v)+4}" text-anchor="end">${fmt(Math.round(v))}</text>`;}
    chartItems.forEach((r,i)=>{const group=Math.floor(i/5),x=left+step*(group+.5)+(r.status-2)*bw;if(exact(r.value))svg+=`<rect class="mark" data-mark="${i}" tabindex="0" aria-label="${esc(r.label+' '+r.series+': '+fmt(r.value))}" x="${x-bw*.44}" y="${y(r.value)}" width="${bw*.88}" height="${Math.max(1,bottom-y(r.value))}" fill="${colors[r.status]}"/>`;else if(r.value==='<20')svg+=`<text class="mark suppressed" data-mark="${i}" tabindex="0" x="${x}" y="${bottom-5}" text-anchor="middle">*</text>`;if(r.status===0)svg+=`<text class="axis" x="${left+step*(group+.5)}" y="${bottom+23}" text-anchor="middle">${esc(r.label)}</text>`;});
    $('plot').innerHTML=`<div style="overflow:auto;max-width:100%">${svg}</svg></div><div class="status-points-legend">${catalog.statuses.map((status,i)=>`<span><i style="background:${colors[i]}"></i>${status}</span>`).join('')}</div>`;bindMarks();
  }
  function drawMatrix(){
    if(view==='pointshistory'){
      const dates=[...new Set(chartItems.map(r=>r.date))],allLabels=[...new Set(chartItems.map(r=>r.label))],labels=allLabels.filter(label=>chartItems.some(r=>r.label===label&&exact(r.value)&&r.value>0)),left=65,cell=36,row=24,w=left+dates.length*cell+8,h=labels.length*row+48,max=Math.max(1,...chartItems.map(r=>r.value).filter(exact));
      let svg=`<svg style="min-width:${w}px" viewBox="0 0 ${w} ${h}" role="img" aria-label="Compact points history">`;
      dates.forEach((date,i)=>svg+=`<text style="font-size:9px" x="${left+(i+.5)*cell}" y="18" text-anchor="middle">${esc(month(date).replace('20',''))}</text>`);
      labels.forEach((label,i)=>svg+=`<text style="font-size:10px" x="${left-6}" y="${44+i*row}" text-anchor="end">${esc(label.replace('points','pts'))}</text>`);
      chartItems.forEach((r,i)=>{if(!labels.includes(r.label))return;const x=left+dates.indexOf(r.date)*cell,y=29+labels.indexOf(r.label)*row;svg+=`<g class="mark" data-mark="${i}" tabindex="0" aria-label="${esc(r.label+' '+month(r.date)+': '+fmt(r.value))}"><rect x="${x+1}" y="${y}" width="${cell-2}" height="22" rx="2" fill="${exact(r.value)?'var(--pool-teal)':'var(--bt-segment-track)'}" fill-opacity="${exact(r.value)?.12+.65*Math.sqrt(r.value/max):1}"/><text style="font-size:9px" x="${x+cell/2}" y="${y+15}" text-anchor="middle">${esc(fmt(r.value))}</text></g>`;});
      $('plot').innerHTML=`<div style="overflow:auto;max-width:100%">${svg}</svg></div><p class="status-points-key">${allLabels.length-labels.length} point rows without positive exact counts hidden from chart only. Suppressed (&lt;20) and missing cells remain in Data; neither is treated as zero.</p>`;bindMarks();return;
    }
    const states=[...new Set(chartItems.map(r=>r.state))],labels=[...new Set(chartItems.map(r=>r.label))],w=Math.max(states.length>4?Math.max(680,states.length*65+160):330,Math.min(1000,$('plot').clientWidth-28)),left=view==='pointshistory'?125:Math.min(285,w*.43),cell=(w-left-8)/states.length,h=labels.length*35+48,max=Math.max(1,...chartItems.map(r=>r.value).filter(exact));
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${view==='pointshistory'?'EOI points by month matrix':'EOI occupation by indicated state matrix'}"><desc>Darker cells indicate larger stocks; dash means not published and &lt;20 means suppressed. Cells are not summed.</desc>`;
    states.forEach((state,i)=>svg+=`<text class="axis" text-anchor="middle" x="${left+(i+.5)*cell}" y="17">${state}</text>`);
    labels.forEach((label,i)=>svg+=`<text class="matrix-label" x="${left-8}" y="${43+i*35}" text-anchor="end"><title>${esc(label)}</title>${esc(shortLabel(label,Math.floor((left-10)/6)))}</text>`);
    chartItems.forEach((r,i)=>{const x=left+states.indexOf(r.state)*cell,y=27+labels.indexOf(r.label)*35;svg+=`<g class="mark" data-mark="${i}" tabindex="0" role="img" aria-label="${esc(r.label)} · ${r.state}: ${esc(fmt(r.value))}"><rect x="${x+1}" y="${y}" width="${cell-2}" height="29" rx="3" fill="${exact(r.value)?'var(--pool-teal)':'var(--bt-segment-track)'}" fill-opacity="${exact(r.value)?.12+.65*Math.sqrt(r.value/max):1}"/><text class="matrix-value" x="${x+cell/2}" y="${y+19}" text-anchor="middle">${esc(fmt(r.value))}</text></g>`});
    $('plot').innerHTML=`<div style="overflow:auto;max-width:100%;max-height:490px" tabindex="0" aria-label="${view==='pointshistory'?'Monthly points matrix':'State matrix'}; scroll to inspect all cells">`+svg.replace('<svg ',`<svg style="min-width:${w}px" `)+'</svg></div>';bindMarks();
  }
  function bindMarks(){
    $('tooltip').hidden=true;
    $('plot').querySelectorAll('[data-mark]').forEach(mark=>{
      const show=(event)=>{
        const r=chartItems[Number(mark.dataset.mark)],s=scope(),occ=catalog.occupations[selected];
        if(view==='statuses'){
          const segment=mark.dataset.scoreIndex==null?null:r.segments[Number(mark.dataset.scoreIndex)],definitions={SUBMITTED:'EOI submitted; not a visa application.',INVITED:'Invitation issued; not a visa grant.',LODGED:'Visa application lodged; not granted.',HOLD:'EOI suspended.',CLOSED:'EOI closed; individual reason not published.'};
          $('tooltip').innerHTML=`<strong>${esc(occ?.name)}</strong><br>Snapshot: ${esc(month(r.date))}${r.date==='2026-11'?' · through 24 Nov':''}<br>Visa: ${esc(visaName(s.visa))} · National<br>Status: <strong>${esc(r.label)}</strong><br>${esc(definitions[r.label])}<br>${segment?`Recorded points: <strong>${esc(segment.score)}</strong><br>EOIs at these points: <strong>${esc(fmt(segment.value))}</strong><br>`:''}Published status total: <strong>${esc(fmt(r.value))}</strong>${r.segments.some(c=>c.value==='<20')?'<br>Some score cells are &lt;20; no estimated height.':''}${['INVITED','LODGED'].includes(r.label)?'<br>Recorded points may differ from invitation-time points.':''}`;
        }else{
        $('tooltip').innerHTML=`<strong>${esc(r.occupation||occ?.name)}</strong><br>Snapshot: ${esc(month(r.date))}${r.date==='2026-11'?' · through 24 Nov':''}<br>Visa: ${esc(view==='visahistory'?r.series:view==='visas'?r.label:visaName(s.visa))}<br>Status: ${esc(view==='statuses'?r.label:catalog.statuses[s.status])}<br>${['changes','topchanges'].includes(view)?`Previous: ${esc(fmt(r.before))}<br>Current: ${esc(fmt(r.after))}<br>Net stock change: <strong>${esc(delta(r.value))}</strong><br>Change: ${r.percent==null?'—':r.percent.toFixed(1)+'%'}`:`${view==='points'||view==='pointshistory'?'Points':view==='states'||view==='heatmap'||view==='statehistory'?'State indicated':view==='statuses'?'Status':'Period'}: ${esc(r.series||r.score||r.state||r.label)}<br>EOIs: <strong>${esc(fmt(r.value))}</strong>${r.value==='<20'?' · suppressed, no estimate':''}`}`;
        }
        if(view==='visas')$('tooltip').innerHTML=`<strong>${esc(occ?.name)}</strong><br>Snapshot: ${esc(month(r.date))}<br>Visa: ${esc(r.label)}<br>Status: ${esc(r.series)}<br>EOI stock: <strong>${esc(fmt(r.value))}</strong><br>Not monthly invitation flows. &lt;20 is suppressed; missing is not zero.`;
        $('tooltip').hidden=false;const box=mark.getBoundingClientRect(),tip=$('tooltip');
        tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,(event.clientX||box.x+box.width/2)-tip.offsetWidth/2))+'px';
        tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,(event.clientY||box.y)-tip.offsetHeight-12))+'px';
      };
      mark.addEventListener('pointermove',show);mark.addEventListener('focus',show);
      mark.addEventListener('pointerleave',()=>{$('tooltip').hidden=true});mark.addEventListener('blur',()=>{$('tooltip').hidden=true});
    });
  }
  function clear(){ $('snapshot').value=catalog.snapshotLabels.at(-1);$('visa').value='189';$('state').value='';$('status').value='SUBMITTED';$('sort').value='count';$('search').value='';view='statuses';poolAllTime=false;selected=null;refresh();}
  ['snapshot','visa','state','status'].forEach(id=>$(id).addEventListener('change',()=>{if(id==='snapshot')poolAllTime=$('snapshot').value==='all';if(id==='state'&&$('state').value&&view!=='issued')view='history';refresh()}));
  document.querySelectorAll('[data-list-sort]').forEach(button=>button.onclick=()=>{const field=button.dataset.listSort;$('sort').value=$('sort').value===field?field+'-asc':field;renderList();renderDetail(revision).catch(showDetailError)});
  $('sort').onchange=()=>{renderList();renderDetail(revision).catch(showDetailError)};
  $('search').oninput=()=>{renderList();renderDetail(revision).catch(showDetailError)};
  $('clear').onclick=clear;
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;renderDetail(revision).catch(showDetailError)});
  document.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{style=b.dataset.style;renderDetail(revision).catch(showDetailError)});
  document.querySelectorAll('[data-table]').forEach(b=>b.onclick=()=>{table=b.dataset.table;renderDetail(revision).catch(showDetailError)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('tooltip').hidden=true;clear()}});
  window.addEventListener('resize',()=>{if(chartItems.length||view==='issued')draw()});
  const theme=value=>{document.documentElement.dataset.theme=value;document.body.dataset.theme=value;$('themeLight').setAttribute('aria-pressed',String(value==='light'));$('themeDark').setAttribute('aria-pressed',String(value==='dark'));$('themeLight').classList.toggle('on',value==='light');$('themeDark').classList.toggle('on',value==='dark');try{localStorage.setItem('convites-theme',value)}catch{}};
  try{theme(localStorage.getItem('convites-theme')||localStorage.getItem('invitation-theme')||'light')}catch{theme('light')}
  $('themeLight').onclick=()=>theme('light');$('themeDark').onclick=()=>theme('dark');
  load('catalog.json').then(c=>{catalog=c;$('snapshot').innerHTML='<option value="all">All time · latest stocks</option>'+c.snapshotLabels.slice().reverse().map(d=>`<option value="${d}">${month(d)}</option>`).join('');$('snapshot').value=c.snapshotLabels.at(-1);$('snapshot').title='All time expands history; list and KPI stocks use the latest month, never summed snapshots.';$('state').innerHTML='<option value="">All · national distinct count</option>'+c.states.filter(x=>!['N/A','AUSTRADE'].includes(x)).map(x=>`<option>${x}</option>`).join('');$('source').href=c.source;$('topMeta').textContent=`EOI Pool · ${c.snapshotLabels.length} snapshots · ${c.occupations.length} published occupation labels`;return refresh()}).catch(showDetailError);
})();
