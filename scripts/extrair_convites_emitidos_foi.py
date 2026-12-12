"""Stage real invitation facts separately from EOI snapshot stocks.

Only visible, vetted result tables are extracted. Simulation tables, expired
invitations and redacted rows are excluded; equal anonymous rows are retained.
This script does NOT overwrite the Home or EOI Pool data/UI.
"""
import csv
import hashlib
import json
import re
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlparse

import fitz
import requests

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT/'dados/fontes/foi-convites'
OUTPUT = ROOT/'dados/agregado/convites-emitidos-oficiais.json'
SOURCES = [
    {'id':'FA26-06-00473', 'url':'https://www.homeaffairs.gov.au/foi/files/2026/fa-260600473-document-released.PDF',
     'file':'fa-260600473.pdf', 'role':'validated_partial_actual_results',
     'scope':'4 June 2026 subclass 189 actual results; occupation, score and residence tables are separate marginals',
     'included_pages':{'occupation_counts':[265,272], 'point_counts':[19], 'residence_counts':[18]},
     'excluded':'Simulation/projection tables (including Document 10); expired invitation lists (Document 3.1 after page 22); redacted cells',
     'caveats':['Visible occupation rows are incomplete because of redactions.',
                'Do not join residence, points and occupation marginals into an invented cross-tab.',
                'The independently announced round total is 10,000; visible breakdowns do not sum to that total.',
                'Historical tiers are retained as published metadata, not asserted as current policy.']},
    {'id':'FA20-01-00560', 'url':'https://www.homeaffairs.gov.au/foi/files/2020/fa-200100560-document-released.PDF',
     'file':'fa-200100560.pdf', 'role':'validated_historical_invitation_rows',
     'scope':'491 state-nominated invitations, 16 Nov 2019–19 Feb 2020, published state/occupation/date/score/English',
     'included_pages':{'historical_event_rows':[1,7]},
     'excluded':'No inferred records for occupations/states absent from the publication',
     'caveats':['Counts are EOIs/invitation records, not necessarily unique individuals.',
                'The Department states that SkillSelect figures are sourced outside the Department and may change.',
                'NULL English proficiency remains null.',
                'No EOI identifier is published; identical anonymous rows may be different invitations and are not deduplicated.',
                'Historical coverage only; this is not evidence of 2026 nomination rules.']},
    {'id':'FA24-11-00383', 'url':'https://www.homeaffairs.gov.au/foi/files/2025/fa-241100383-document-released.PDF',
     'file':'fa-241100383.pdf', 'role':'candidate_not_merged',
     'scope':'Documents relating to 7 November 2024 invitation round', 'included_pages':{},
     'excluded':'Count tables await explicit simulation-versus-production verification.',
     'caveats':['Downloaded for review; no numbers from this source are promoted to validated invitation facts.']},
    {'id':'FA25-11-01010-part1', 'url':'https://www.homeaffairs.gov.au/foi/files/2026/fa-251101010-document-released-part-1.PDF',
     'file':'fa-251101010-part1.pdf', 'role':'candidate_not_merged',
     'scope':'Planning and implementation of 13 November 2025 selection rounds', 'included_pages':{},
     'excluded':'Planning/simulation counts are not actual invitation volumes. No facts extracted yet.',
     'caveats':['Contains historical occupational tiers and planning material; not a continuous issued-invitation dataset.']},
]


def normalized(value):
    return re.sub(r'\s+', ' ', value).strip()


def download(source):
    path=RAW/source['file']
    if not path.exists():
        response=requests.get(source['url'], timeout=90)
        response.raise_for_status()
        assert urlparse(response.url).hostname.endswith('.gov.au'), response.url
        assert response.content.startswith(b'%PDF'), 'Source returned non-PDF content'
        path.write_bytes(response.content)
    raw=path.read_bytes()
    with fitz.open(stream=raw, filetype='pdf') as doc:
        metadata={'path':path.relative_to(ROOT).as_posix(), 'sha256':hashlib.sha256(raw).hexdigest(),
            'bytes':len(raw), 'pages':len(doc), 'checked':str(date(2026,12,4))}
    return {**source, **metadata}


def count(value):
    assert re.fullmatch(r'\d[\d,]*',value), value
    return int(value.replace(',',''))


def june_results(source):
    doc=fitz.open(ROOT/source['path'])
    pattern=re.compile(r'189\s+PTS\s+([1-4])\s+(.+?)\s+(\d{6})\s+(.+?)\s+(\d+)\s*(?=189\s+PTS|#\s*OFFICIAL|OFFICIAL|s\.\s*47|$)',re.S)
    occupations=[]
    for number in range(265,273):
        page=doc[number-1];text=page.get_text()
        assert 'Document 6' in text
        rows=pattern.findall(text)
        assert len(rows)==len(re.findall(r'189\s+PTS\s+[1-4]',text)), ('Unparsed visible occupation row',number)
        for tier,group,code,name,quantity in rows:
            occupations.append({'round_date':'2026-06-04','visa':'189','stream':'PTS','state':None,
                'anzsco':code,'occupation_published':normalized(name),'unit_group_published':normalized(group),
                'historical_tier':int(tier),'invitations_issued':int(quantity),'coverage':'visible_rows_only',
                'source':source['id'],'document':'6','page':number})
    assert len({r['anzsco'] for r in occupations})==len(occupations)
    assert next(r['invitations_issued'] for r in occupations if r['anzsco']=='331212')==808
    # Cross-check a visible six-digit subtotal against the independent group report.
    assert sum(r['invitations_issued'] for r in occupations if r['anzsco'].startswith('3312'))==862
    points_text=doc[18].get_text()
    assert 'Document 3.1' in points_text and 'SubClassScore' in points_text and 'Invites' in points_text
    points=[{'round_date':'2026-06-04','visa':'189','points_published':int(score),'invitations_issued':int(quantity),
        'source':source['id'],'document':'3.1','page':19,'coverage':'visible_rows_only'}
        for score,quantity in re.findall(r'189\s+PTS\s+(\d+)\s+(\d+)',points_text)]
    assert len(points)==10 and sum(r['invitations_issued'] for r in points)==9996
    residence_text=doc[17].get_text()
    assert 'CountryOfResidence' in residence_text and 'Document 3.1' in residence_text
    body=residence_text.split('Invites',1)[1].split('# OFFICIAL')[0]
    countries=[]
    for country,quantity in re.findall(r'([A-Z][A-Z, \-\ufffd]+?)\s+(\d+)\s*(?=[A-Z]|#|$)',body):
        countries.append({'round_date':'2026-06-04','visa':'189','country_of_residence_published':normalized(country),
            'invitations_issued':int(quantity),'source':source['id'],'document':'3.1','page':18,
            'coverage':'visible_rows_only'})
    assert next(r['invitations_issued'] for r in countries if r['country_of_residence_published']=='AUSTRALIA')==7857
    assert sum(r['invitations_issued'] for r in countries)<=10000
    doc.close()
    return occupations,points,countries


def historical_results(source):
    pattern=re.compile(r'16/11/2019\s+19/02/2020\s+491\s+SNR\s+(ACT|NSW|NT|QLD|SA|TAS|VIC|WA)\s+(\d{4})\s+(.+?)\s+(\d{6})\s+(.+?)\s+(\d{1,2}/\d{1,2}/\d{4})\s+(\d+)\s+(Competent|Proficient|Superior|NULL)',re.S)
    doc=fitz.open(ROOT/source['path']);events=[]
    for i,page in enumerate(doc):
        text=page.get_text();rows=pattern.findall(text)
        expected=len(re.findall(r'16/11/2019\s+19/02/2020\s+491\s+SNR',text))
        assert len(rows)==expected, ('Unparsed historical rows',i+1,len(rows),expected)
        for ordinal,(state,group,group_name,code,name,when,points,english) in enumerate(rows,1):
            day=datetime.strptime(when,'%d/%m/%Y').date().isoformat()
            assert '2019-11-16'<=day<='2020-02-19'
            events.append({'source_record':f'{source["id"]}:{i+1}:{ordinal}', 'invitation_date':day,
                'visa':'491','stream':'SNR','nominating_state':state,'unit_group':group,
                'unit_group_published':normalized(group_name),'anzsco':code,'occupation_published':normalized(name),
                'points_published':int(points),'english_published':None if english=='NULL' else english,
                'invitations_issued':1,'source':source['id'],'page':i+1})
    assert len(events)==1111
    doc.close()
    return events


def main():
    RAW.mkdir(parents=True,exist_ok=True)
    sources=list(ThreadPoolExecutor(max_workers=3).map(download,SOURCES))
    occupations,points,residence=june_results(sources[0])
    events=historical_results(sources[1])
    grouped=defaultdict(int)
    for row in events:
        grouped[(row['invitation_date'],row['visa'],row['nominating_state'],row['anzsco'],row['points_published'])]+=1
    daily=[{'invitation_date':day,'visa':visa,'nominating_state':state,'anzsco':code,
        'points_published':score,'invitations_issued':quantity,'source':sources[1]['id']}
        for (day,visa,state,code,score),quantity in sorted(grouped.items())]
    assert sum(r['invitations_issued'] for r in daily)==len(events)
    signature=lambda r:tuple(r[k] for k in ['invitation_date','visa','nominating_state','anzsco','points_published','english_published'])
    repeats=sum(v-1 for v in Counter(map(signature,events)).values())
    checks={'parsed_visible_occupation_rows':len(occupations),
        'visible_occupation_invitation_sum':sum(r['invitations_issued'] for r in occupations),
        'announced_june_round_total':10000,'point_table_visible_sum':sum(r['invitations_issued'] for r in points),
        'historical_rows':len(events),'historical_null_english':sum(r['english_published'] is None for r in events),
        'equal_anonymous_rows_retained':repeats,'carpenter_june_invitations':808,'carpenters_group_reconciled':862,
        'candidate_sources_excluded':[s['id'] for s in sources if s['role']=='candidate_not_merged']}
    output={'schema':1,'metric':'invitations_issued','not_eoi_snapshot_stocks':True,
        'sources':sources,'occupation_round_counts':occupations,'round_point_counts':points,
        'round_residence_counts':residence,'historical_event_rows':events,'historical_daily_counts':daily,
        'checks':checks,'coverage':[
            {'source':sources[0]['id'],'visa':'189','round_date':'2026-06-04','scope':'Federal; partially redacted occupation/points/residence breakdowns'},
            {'source':sources[1]['id'],'visa':'491-state','period_start':'2019-11-16','period_end':'2020-02-19','states':sorted({r['nominating_state'] for r in events})}],
        'limitations':['Not a continuous two-year invitation series.',
            'Missing or redacted occupations/months are unknown, not zero.',
            'Do not replace snapshot stocks with invitation flows in the same metric.',
            'No person/EOI identifiers: no person-level deduplication or join to the EOI pool.',
            'Separate aggregate margins cannot be joined into occupation × points × residence.',
            'No current complete 190/491 per-occupation invitation series has been validated.']}
    OUTPUT.write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf-8')
    with (ROOT/'dados/agregado/convites-emitidos-ocupacao.csv').open('w',encoding='utf-8-sig',newline='') as handle:
        writer=csv.DictWriter(handle,fieldnames=list(occupations[0]));writer.writeheader();writer.writerows(occupations)
    (RAW/'manifesto.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'result':'PASS',**checks,'output':str(OUTPUT)},ensure_ascii=False))


if __name__=='__main__':
    main()
