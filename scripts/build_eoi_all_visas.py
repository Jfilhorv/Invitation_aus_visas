"""Archive and package the official DISTINCT union of the four supported visas.

No sum of per-visa stocks: use the government's masked Count EOIs measure
with four Visa Type values selected and Visa Type absent from cube dimensions.
Run --build-only to repackage the archived official results without networking.
"""
import argparse
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'analise/eoi-data'
ARCHIVE = ROOT / 'dados/validacao/2026-12-04/eoi-all-visas'
HOST = 'api.dynamic.reports.employment.gov.au'
APP = 'aaac76b5-ad30-477e-9ca0-472f8ab57fc8'
SOURCE = f'https://{HOST}/anonap/extensions/hSKLS02_SkillSelect_EOI_Data/hSKLS02_SkillSelect_EOI_Data.html'
VISA_TYPES = ['189PTS Points-Tested Stream', '190SAS Skilled Australian Sponsored',
              '491SNR State or Territory Nominated - Regional', '491FSR Family Sponsored - Regional']


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def download(labels):
    import requests
    import websocket
    from http.cookies import CookieError
    from websocket._handshake import CookieJar
    original_add = CookieJar.add

    def safe_cookie(header):
        try:
            original_add(header)
        except CookieError:
            pass  # Government load-balancer cookie name rejected by stdlib.

    CookieJar.add = safe_cookie
    session = requests.Session()
    session.get(SOURCE, timeout=30).raise_for_status()
    ws = websocket.create_connection(f'wss://{HOST}/anonap/app/{APP}',
        cookie='; '.join(f'{c.name}={c.value}' for c in session.cookies),
        origin=f'https://{HOST}', timeout=45)
    seq = 0

    def rpc(handle, method, params):
        nonlocal seq
        seq += 1
        ws.send(json.dumps({'jsonrpc':'2.0', 'id':seq, 'handle':handle, 'method':method, 'params':params}))
        while True:
            response = json.loads(ws.recv())
            if response.get('id') == seq:
                if 'error' in response:
                    raise RuntimeError(str(response['error']))
                return response['result']

    try:
        doc = rpc(-1, 'OpenDoc', [APP])['qReturn']['qHandle']
        layout = rpc(doc, 'GetAppLayout', [])['qLayout']
        measure_handle = rpc(doc, 'GetMeasure', ['fPpzEmW'])['qReturn']['qHandle']
        measure = rpc(measure_handle, 'GetProperties', [])['qProp']
        assert 'COUNT(DISTINCT %EOIID)' in measure['qMeasure']['qDef']
        assert 'vMinCountMask' in measure['qMeasure']['qDef']
        field_handles, values = {}, {}
        for field in ['As At Month', 'Visa Type']:
            handle = rpc(doc, 'CreateSessionObject', [{'qInfo':{'qType':'ListObject'},
                'qListObjectDef':{'qDef':{'qFieldDefs':[field]}, 'qShowAlternatives':True,
                'qInitialDataFetch':[{'qTop':0, 'qLeft':0, 'qHeight':1000, 'qWidth':1}]}}])['qReturn']['qHandle']
            field_handles[field] = handle
            pages = rpc(handle, 'GetLayout', [])['qLayout']['qListObject']['qDataPages']
            values[field] = {row[0]['qText']:row[0]['qElemNumber'] for page in pages for row in page['qMatrix']}

        def select(field, texts):
            elements = [values[field][text] for text in texts]
            assert rpc(field_handles[field], 'SelectListObjectValues', ['/qListObjectDef', elements, False, False])['qSuccess']

        def cube(dimensions):
            handle = rpc(doc, 'CreateSessionObject', [{'qInfo':{'qType':'validation'},
                'qHyperCubeDef':{'qDimensions':[{'qDef':{'qFieldDefs':[d]}, 'qNullSuppression':False} for d in dimensions],
                    'qMeasures':[{'qLibraryId':'fPpzEmW'}], 'qSuppressZero':True, 'qSuppressMissing':True}}])['qReturn']['qHandle']
            layout = rpc(handle, 'GetLayout', [])['qLayout']['qHyperCube']
            width, rows = len(dimensions)+1, []
            for top in range(0, layout['qSize']['qcy'], 10000//width):
                pages = rpc(handle, 'GetHyperCubeData', ['/qHyperCubeDef', [{'qTop':top, 'qLeft':0,
                    'qHeight':min(10000//width, layout['qSize']['qcy']-top), 'qWidth':width}]])['qDataPages']
                rows.extend([[cell.get('qText', '') for cell in row] for page in pages for row in page['qMatrix']])
            rpc(doc, 'DestroySessionObject', [rpc(handle, 'GetInfo', [])['qInfo']['qId']])
            return {'dimensions':dimensions, 'measure':'fPpzEmW · official masked Count DISTINCT EOIs',
                    'source':SOURCE, 'selectedVisaTypes':VISA_TYPES, 'rows':rows}

        for date in labels:
            targets = [(kind, dimensions) for kind, dimensions in [
                ('occupations', ['EOI Status','Occupation']),
                ('points', ['EOI Status','Occupation','Score']), ('totals', ['EOI Status'])]
                if not (ARCHIVE/f'{date}-{kind}.json').exists()]
            if not targets:
                continue
            rpc(doc, 'ClearAll', [])
            select('As At Month', [date[5:]+'/'+date[:4]])
            select('Visa Type', VISA_TYPES)
            for kind, dimensions in targets:
                data = cube(dimensions)
                data['snapshot'] = date
                data['lastReload'] = layout.get('qLastReloadTime')
                save(ARCHIVE/f'{date}-{kind}.json', data)
                print(date, kind, len(data['rows']), flush=True)
        save(ARCHIVE/'metadata.json', {'source':SOURCE, 'lastReload':layout.get('qLastReloadTime'),
            'visaTypes':VISA_TYPES, 'measure':measure, 'aggregation':'Official distinct union, not sum of visas'})
    finally:
        ws.close()


def build(catalog):
    occupations = {((o['code']+' ') if o['code'] else '')+o['name']:i for i,o in enumerate(catalog['occupations'])}
    statuses = catalog['statuses']
    history, details, totals, provenance = [], defaultdict(lambda:{'points':[], 'states':[]}), [], []
    controls, overlapping_point_groups = 0, 0
    for ix, date in enumerate(catalog['snapshotLabels']):
        parts = {}
        for kind in ['occupations','points','totals']:
            path = ARCHIVE/f'{date}-{kind}.json'
            data = json.loads(path.read_text(encoding='utf-8'))
            assert data['dimensions'] == {'occupations':['EOI Status','Occupation'],
                'points':['EOI Status','Occupation','Score'], 'totals':['EOI Status']}[kind]
            assert data['selectedVisaTypes'] == VISA_TYPES
            assert len(Counter(tuple(r[:-1]) for r in data['rows'])) == len(data['rows'])
            parts[kind] = []
            for row in data['rows']:
                status = statuses.index(row[0])
                value = int(row[-1]) if row[-1].isdigit() else row[-1]
                assert isinstance(value, int) or value == '<20'
                if kind == 'totals':
                    totals.append([ix, 'all', status, value])
                else:
                    occ = occupations[row[1]]
                    item = [occ, status]+([row[2]] if kind=='points' else [])+[value]
                    parts[kind].append(item)
                    if kind=='occupations':
                        history.append([ix,*item])
                    else:
                        details[occ]['points'].append([ix,status,row[2],value])
            provenance.append({'file':path.relative_to(ROOT).as_posix(), 'rows':len(data['rows']),
                'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
        groups = defaultdict(list)
        for occ, status, score, value in parts['points']:
            groups[(occ,status)].append(value)
        for occ,status,total in parts['occupations']:
            if not isinstance(total,int):
                continue
            counts = groups[(occ,status)]
            known = sum(v for v in counts if isinstance(v,int))
            masked = counts.count('<20')
            # Score is visa-dependent: one EOI may occupy several point bands.
            # Individual bands cannot exceed the distinct union; their sum may.
            assert max([v for v in counts if isinstance(v,int)]+[1 if masked else 0]) <= total
            assert total <= known+19*masked, (date,occ,status,total)
            if known+masked > total:
                overlapping_point_groups += 1
            controls += 1
        for kind in ['occupations','points']:
            save(OUT/f'{date}-all-{kind}.json', parts[kind])
    for ix, _, status, total in totals:
        if isinstance(total,int):
            counts=[r[-1] for r in history if r[0]==ix and r[2]==status]
            known=sum(v for v in counts if isinstance(v,int));masked=counts.count('<20')
            assert known+masked <= total <= known+19*masked, (ix,status,total)
    save(OUT/'history-all.json', history)
    for occ in range(len(catalog['occupations'])):
        save(OUT/f'detail-history-all-{occ}.json', details[occ])
    save(OUT/'all-visas.json', {'source':SOURCE, 'nationalTotals':totals, 'visaTypes':VISA_TYPES,
        'aggregation':'Official COUNT(DISTINCT %EOIID) over selected visa types, not a sum of visa counts',
        'pointControls':controls, 'overlappingPointGroups':overlapping_point_groups,
        'pointsNote':'Point bands can overlap across visas. Do not sum or stack them as mutually exclusive shares.',
        'archives':provenance})
    print(json.dumps({'result':'PASS', 'snapshots':len(catalog['snapshotLabels']),
        'occupationRows':len(history), 'pointControls':controls, 'latestTotals':[r for r in totals if r[0]==len(catalog['snapshotLabels'])-1]}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--build-only', action='store_true')
    args = parser.parse_args()
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((OUT/'catalog.json').read_text(encoding='utf-8'))
    if not args.build_only:
        download(catalog['snapshotLabels'])
    build(catalog)
