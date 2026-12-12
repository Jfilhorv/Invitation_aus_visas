"""Package the masked official EOI archive in small, lazy-loaded static partitions."""
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'dados/validacao/2026-12-03/eoi'
OUT=ROOT/'analise/eoi-data'
OUT.mkdir(exist_ok=True)
visas={'189PTS Points-Tested Stream':'189','190SAS Skilled Australian Sponsored':'190','491SNR State or Territory Nominated - Regional':'491','491FSR Family Sponsored - Regional':'491-family'}
statuses=['SUBMITTED','INVITED','LODGED','HOLD','CLOSED']
states=['ACT','ANY','AUSTRADE','N/A','NSW','NT','QLD','SA','TAS','VIC','WA','-']
source='https://api.dynamic.reports.employment.gov.au/anonap/extensions/hSKLS02_SkillSelect_EOI_Data/hSKLS02_SkillSelect_EOI_Data.html'
archives=sorted(SRC.glob('full-*.json'))
labels=sorted({r[2]+'-'+r[1] for p in archives if (r:=re.match(r'full-occupations-(\d{2})-(\d{4})\.json',p.name))})
assert len(labels)==24,'Incomplete official archive'
occupations=sorted({row[2] for p in archives if p.name.startswith('full-occupations-') for row in json.loads(p.read_text(encoding='utf-8'))['rows']})
occ_index={o:i for i,o in enumerate(occupations)}
catalog=[{'code':m[1] if (m:=re.match(r'^(\d{6})\s+(.+)$',o)) else '', 'name':m[2] if m else o} for o in occupations]
def write(name,data):
    (OUT/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
history=defaultdict(list)
checks=[]
raw_manifest=[]
for p in archives:
    match=re.match(r'full-(.+)-(\d{2})-(\d{4})\.json',p.name)
    view,month,year=match.groups();date=f'{year}-{month}'
    data=json.loads(p.read_text(encoding='utf-8'))
    assert len(data['rows'])==data['size']['qcy'],p.name
    partitions=defaultdict(list);seen=set()
    for row in data['rows']:
        assert tuple(row[:-1]) not in seen,(p.name,row)
        seen.add(tuple(row[:-1]))
        v=visas[row[0]];status=statuses.index(row[1]);count=row[-1]
        assert count=='<20' or (count.isdigit() and int(count)>=0),count
        count=int(count) if count.isdigit() else count
        if view=='state-totals':
            item=[states.index(row[2]),status,count]
        else:
            item=[occ_index[row[2]],status]+([states.index(row[3])] if view=='states' else [row[3]] if view=='points' else [])+[count]
        partitions[v].append(item)
        if view=='occupations':history[v].append([labels.index(date),*item])
    for v,rows in partitions.items():write(f'{date}-{v}-{view}.json',rows)
    raw_manifest.append({'file':p.name,'rows':len(data['rows']),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    checks.append({'export':p.name,'rows':len(data['rows']),'duplicate_keys':0})
for v,rows in history.items():write(f'history-{v}.json',rows)
national=json.loads((SRC/'official-masked-exports.json').read_text(encoding='utf-8'))
totals=[]
for label in labels:
    year,month=label.split('-')
    for visa,status,count in national[f'national-{month}-{year}']['rows']:
        if visa in visas:totals.append([labels.index(label),visas[visa],statuses.index(status),int(count) if count.isdigit() else count])
catalog_data={'schema':1,'source':source,'extracted':'2026-12-03','snapshotLabels':labels,'latestCoverage':'2026-11-24','latestPeriodLabel':'2026-11-30','breakdownSnapshots':['2026-10','2026-11'],'statuses':statuses,'states':states,'occupations':catalog,'nationalTotals':totals,'notes':{'measure':'Distinct EOIs, not people or invitations issued during a period','suppression':'Counts from 1 to 19 are published as <20','classification':'ANZSCO six-digit published codes; edition not explicitly identified by the archived glossary. No join to Home facts.','snapshotCoverage':'Official final update 2 Dec 2026; last snapshot label 30 Nov, effective coverage only through 24 Nov.'}}
breakdown_labels=sorted({m[2]+'-'+m[1] for p in archives if (m:=re.match(r'full-states-(\d{2})-(\d{4})\.json',p.name))})
catalog_data['breakdownSnapshots']=breakdown_labels
catalog_data['breakdownsExtracted']='2026-12-04'
detail_history=defaultdict(lambda:{'states':[],'points':[]})
for p in archives:
    m=re.match(r'full-(points|states)-(\d{2})-(\d{4})\.json',p.name)
    if not m:continue
    kind,month,year=m.groups();ix=labels.index(year+'-'+month)
    for visa,status,occupation,dimension,count in json.loads(p.read_text(encoding='utf-8'))['rows']:
        detail_history[(visas[visa],occ_index[occupation])][kind].append([ix,statuses.index(status),dimension,int(count) if count.isdigit() else count])
for visa in visas.values():
    for occupation in range(len(catalog)):write(f'detail-history-{visa}-{occupation}.json',detail_history[(visa,occupation)])
write('catalog.json',catalog_data)
reconciled=0
for ix,v,status,total in totals:
    rows=json.loads((OUT/f'{labels[ix]}-{v}-occupations.json').read_text(encoding='utf-8'))
    counts=[r[-1] for r in rows if r[1]==status]
    known=sum(c for c in counts if isinstance(c,int));masked=counts.count('<20')
    if isinstance(total,int):
        assert known+masked<=total<=known+19*masked,(labels[ix],v,status,'National control outside published suppression bounds')
        reconciled+=1
breakdown_checks=0
for date in breakdown_labels:
    for visa in visas.values():
        state_rows=json.loads((OUT/f'{date}-{visa}-states.json').read_text(encoding='utf-8'))
        controls=json.loads((OUT/f'{date}-{visa}-state-totals.json').read_text(encoding='utf-8'))
        point_rows=json.loads((OUT/f'{date}-{visa}-points.json').read_text(encoding='utf-8'))
        occupation_rows=json.loads((OUT/f'{date}-{visa}-occupations.json').read_text(encoding='utf-8'))
        groups=defaultdict(list)
        for occupation,status,score,count in point_rows:groups[(occupation,status)].append(count)
        state_groups=defaultdict(list)
        for occupation,status,state,count in state_rows:state_groups[(state,status)].append(count)
        for key,total,counts in [(('points',o,s),t,groups[(o,s)]) for o,s,t in occupation_rows]+[(('states',state,s),t,state_groups[(state,s)]) for state,s,t in controls]:
            if not isinstance(total,int):continue
            known=sum(x for x in counts if isinstance(x,int));masked=counts.count('<20')
            assert known+masked<=total<=known+19*masked,(date,visa,key,total,known,masked)
            breakdown_checks+=1
write('provenance.json',{'source':source,'archives':raw_manifest,'checks':checks,'nationalControlsWithinPublishedBounds':reconciled,'breakdownControlsWithinPublishedBounds':breakdown_checks,'totalOccupationRows':sum(len(x) for x in history.values())})
print(json.dumps({'occupations':len(catalog),'snapshots':len(labels),'rows':sum(len(x) for x in history.values()),'bytes':sum(p.stat().st_size for p in OUT.glob('*.json'))}))
