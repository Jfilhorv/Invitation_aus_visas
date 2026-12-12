"""Build small lazy-loaded UI partitions; never copy original PDFs into page payload."""
import json
from collections import defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
data=json.loads((ROOT/'dados/agregado/convites-emitidos-oficiais.json').read_text(encoding='utf-8'))
out=ROOT/'analise/invitation-data'
out.mkdir(exist_ok=True)
parts=defaultdict(lambda:{'rounds':[],'events':[]})
for row in data['occupation_round_counts']:
    parts[row['anzsco']]['rounds'].append(row)
for row in data['historical_event_rows']:
    parts[row['anzsco']]['events'].append(row)
for code,part in parts.items():
    (out/f'occupation-{code}.json').write_text(json.dumps(part,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
catalog={'schema':1,'sources':[s for s in data['sources'] if s['role']!='candidate_not_merged'],
    'periods':[
        {'id':'june-2026','label':'4 Jun 2026 · 189 round','visa':'189','date':'2026-06-04',
         'source':'FA26-06-00473','kind':'round','coverage':'98 visible occupation rows; redacted occupations are unknown, not zero.'},
        {'id':'491-2019-2020','label':'16 Nov 2019–19 Feb 2020 · 491 state','visa':'491','date':'2020-02-19',
         'source':'FA20-01-00560','kind':'events','coverage':'Historical published invitation records, not current nomination rules.'}],
    'availableCodes':sorted(parts),'roundContext':{'june-2026':{
        'announcedInvitations':10000,'points':data['round_point_counts'],'residence':data['round_residence_counts'],
        'note':'Whole round, all occupations. These marginal distributions must not be assigned to a selected occupation.'}},
    'checks':data['checks'],'limitations':data['limitations']}
(out/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
assert sum(r['invitations_issued'] for p in parts.values() for r in p['events'])==1111
print(json.dumps({'result':'PASS','occupationFiles':len(parts),'catalogBytes':(out/'catalog.json').stat().st_size,
    'largestOccupationBytes':max(p.stat().st_size for p in out.glob('occupation-*.json'))}))
