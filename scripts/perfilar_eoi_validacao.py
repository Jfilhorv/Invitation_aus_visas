"""Profile the quarantined public EOI exports. Does not touch production data."""
import csv
import hashlib
import json
from datetime import datetime
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'dados/validacao/2026-12-03/eoi'
def read(name):
    return json.loads((OUT/name).read_text(encoding='utf-8'))
exports=read('official-masked-exports.json')
values=read('field-values.json')
fields=read('fields.json')['qLayout']['qFieldList']['qItems']
checks={'duplicate_export_keys':0,'malformed_rows':0,'invalid_counts':0}
sample=[]
national=[]
for name,export in exports.items():
    seen=set()
    for row in export['rows']:
        if len(row)!=len(export['dimensions'])+1: checks['malformed_rows']+=1
        key=tuple(row[:-1])
        if key in seen: checks['duplicate_export_keys']+=1
        seen.add(key)
        count=row[-1]
        if not (count=='<20' or count.isdigit()): checks['invalid_counts']+=1
        month,year=name.rsplit('-',2)[-2:]
        record={'export':name,'snapshot_label':f'{year}-{month}',**dict(zip(export['dimensions'],row[:-1])),'count_published':count,'count_exact':int(count) if count.isdigit() else None,'suppressed':count=='<20'}
        (national if name.startswith('national') else sample).append(record)

for filename,records in [('national-snapshots.csv',national),('sample-three-occupations.csv',sample)]:
    columns=list(dict.fromkeys(k for r in records for k in r))
    with (OUT/filename).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=columns)
        w.writeheader();w.writerows(records)

current=list(csv.DictReader((ROOT/'dados/agregado/vistos-de-convites.csv').open(encoding='utf-8-sig')))
checks['october_equals_november']=exports['national-10-2026']['rows']==exports['national-11-2026']['rows']
checks['sample_codes_found_in_existing_dataset']={code:any(r['anzsco']==code for r in current) for code in ['331212','254412','233211']}
profile={
    'official_source':'https://api.dynamic.reports.employment.gov.au/anonap/extensions/hSKLS02_SkillSelect_EOI_Data/hSKLS02_SkillSelect_EOI_Data.html',
    'extraction_date_perth':'2026-12-03',
    'status':'VALIDATION_ONLY_NOT_MERGED',
    'grain':'Distinct EOI count per selected snapshot and dimension combination, not individuals and not invitation events.',
    'public_measure':'Count EOIs (masked); never Count EOIs (No Mask)',
    'snapshot_labels':[v['text'] for v in values['As At Month']],
    'latest_snapshot_label':'2026-11-30',
    'latest_effective_data_cutoff':'2026-11-24',
    'official_notice':'Final dashboard data update announced for 2 December 2026, containing data only through 24 November 2026. Confirmed in official-notices.json.',
    'submission_month_min':'2017-08',
    'submission_month_max':'2026-11',
    'submission_month_count':len(values['Month Submitted']),
    'submission_month_warning':'EOI last-submission cohort; not date of invitation. Month-end labels do not prove full month coverage.',
    'fields':[{ 'name':f['qName'],'distinct_values_global':f['qCardinal']} for f in fields],
    'field_value_domains':{k:[v['text'] for v in values[k]] for k in ['Visa Type','EOI Status','Nominated State','Score']},
    'absent_dimensions':['onshore/offshore residence','WA stream','invitation date','invitation round identifier','occupation-specific invitation flow per round'],
    'occupation_version':'ANZSCO codes present; edition not explicitly identified in the captured app glossary. Crosswalk required before production join.',
    'sampling':{'national_snapshots':24,'national_rows':len(national),'occupation_sample_rows':len(sample),'sample_months':['2026-10','2026-11'],'codes':['331212','254412','233211'],'views':['Occupation + Score','Occupation + Nominated State','Occupation + Month Submitted']},
    'join_policy':'Keep a separate snapshot fact. Join occupation and visa dimensions after code-version validation. Do not join fact-to-fact at row level; do not distribute state totals across occupations.',
    'aggregation_constraints':['Counts use distinct EOIs, not unique people.','Do not sum snapshots.','Do not sum state or visa slices without checking overlapping EOI membership. ANY is not a total to distribute.','Keep <20 as suppressed; no replacement with zero or midpoint.','Snapshot differences are net stock movements, not invitation flows.','Point, state and submission-cohort views are separate marginal exports. Do not join them to invent state-by-score-by-age cells.'],
    'validation_checks':checks,
    'archived_files':[]
}
for p in sorted(OUT.iterdir()):
    if p.is_file() and p.name!='inventory.json':
        profile['archived_files'].append({'file':p.name,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
(OUT/'inventory.json').write_text(json.dumps(profile,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'checks':checks,'sample':profile['sampling']},ensure_ascii=False))
