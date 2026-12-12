"""Read-only Qlik probe. Archive official metadata for validation, never dashboard ingestion."""
import json
from pathlib import Path
import requests
import websocket
from http.cookies import CookieError
from websocket._handshake import CookieJar

# The government's load-balancer cookie has a slash in its name, which Python's
# cookie parser rejects. Session cookies are already passed explicitly below;
# ignore only that invalid Set-Cookie parse, not connection/authentication errors.
_add_cookie = CookieJar.add
def add_cookie_safely(header):
    try: _add_cookie(header)
    except CookieError: pass
CookieJar.add = add_cookie_safely

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dados/validacao/2026-12-03/eoi'
OUT.mkdir(parents=True, exist_ok=True)
HOST = 'api.dynamic.reports.employment.gov.au'
APP = 'aaac76b5-ad30-477e-9ca0-472f8ab57fc8'
BASE = f'https://{HOST}/anonap/extensions/hSKLS02_SkillSelect_EOI_Data/'

session = requests.Session()
r = session.get(BASE+'hSKLS02_SkillSelect_EOI_Data.html', timeout=30)
r.raise_for_status()
(OUT/'official-page.html').write_bytes(r.content)
r = session.get(BASE+'hSKLS02_SkillSelect_EOI_Data.js', timeout=30)
r.raise_for_status()
(OUT/'official-page.js').write_bytes(r.content)
cookie = '; '.join(f'{c.name}={c.value}' for c in session.cookies)
ws = websocket.create_connection(f'wss://{HOST}/anonap/app/{APP}', cookie=cookie, origin=f'https://{HOST}', timeout=30)
seq = 0
def rpc(handle, method, params):
    global seq
    seq += 1
    ws.send(json.dumps({'jsonrpc':'2.0','id':seq,'handle':handle,'method':method,'params':params}))
    while True:
        obj=json.loads(ws.recv())
        if obj.get('id') == seq:
            if 'error' in obj: raise RuntimeError(json.dumps(obj['error']))
            return obj['result']

doc = rpc(-1,'OpenDoc',[APP])['qReturn']['qHandle']
layout=rpc(doc,'GetAppLayout',[])
(OUT/'app-layout.json').write_text(json.dumps(layout,ensure_ascii=False,indent=2),encoding='utf-8')
field=rpc(doc,'CreateSessionObject',[{'qInfo':{'qType':'FieldList'},'qFieldListDef':{'qShowSystem':False,'qShowHidden':False}}])['qReturn']['qHandle']
fields=rpc(field,'GetLayout',[])
(OUT/'fields.json').write_text(json.dumps(fields,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'reload':layout.get('qLayout',{}).get('qLastReloadTime'),'fields':fields.get('qLayout',{}).get('qFieldList',{}).get('qItems',[])},ensure_ascii=False))
infos=rpc(doc,'GetAllInfos',[])
(OUT/'object-infos.json').write_text(json.dumps(infos,ensure_ascii=False,indent=2),encoding='utf-8')
objects=[]
for item in infos.get('qInfos',[]):
    if item.get('qType') in {'sheet','table','text-image','sn-text','filterpane','kpi','listbox'}:
        h=rpc(doc,'GetObject',[item['qId']])['qReturn']['qHandle']
        props=rpc(h,'GetProperties',[])
        objects.append(props)
(OUT/'objects.json').write_text(json.dumps(objects,ensure_ascii=False,indent=2),encoding='utf-8')
print('OBJECTS',[(i['qId'],i['qType']) for i in infos.get('qInfos',[])])
library=[]
for item in infos.get('qInfos',[]):
    if item.get('qType') in {'dimension','measure'}:
        kind=item['qType']
        h=rpc(doc,'GetDimension' if kind=='dimension' else 'GetMeasure',[item['qId']])['qReturn']['qHandle']
        library.append(rpc(h,'GetProperties',[]))
(OUT/'library-definitions.json').write_text(json.dumps(library,ensure_ascii=False,indent=2),encoding='utf-8')
values={}
list_handles={}
for name in ['As At Month','Month Submitted','Visa Type','EOI Status','Nominated State','Occupation','Score']:
    h=rpc(doc,'CreateSessionObject',[{'qInfo':{'qType':'ListObject'},'qListObjectDef':{'qDef':{'qFieldDefs':[name]},'qShowAlternatives':True,'qInitialDataFetch':[{'qTop':0,'qLeft':0,'qHeight':1000,'qWidth':1}]}}])['qReturn']['qHandle']
    list_handles[name]=h
    v=rpc(h,'GetLayout',[])['qLayout']['qListObject']
    values[name]=[{'text':x[0]['qText'],'element':x[0]['qElemNumber']} for page in v.get('qDataPages',[]) for x in page.get('qMatrix',[])]
(OUT/'field-values.json').write_text(json.dumps(values,ensure_ascii=False,indent=2),encoding='utf-8')
print('SNAPSHOTS',[x['text'] for x in values['As At Month']])

def select(field, texts):
    elements=[v['element'] for v in values[field] if v['text'] in texts]
    if len(elements)!=len(texts): raise ValueError(f'Values not found: {field}, {texts}')
    result=rpc(list_handles[field],'SelectListObjectValues',['/qListObjectDef',elements,False,False])
    if not result.get('qSuccess'): raise ValueError(f'Selection failed: {field}, {texts}')
    return result

def cube(dimensions):
    definition={'qInfo':{'qType':'validation'},'qHyperCubeDef':{
        'qDimensions':[{'qDef':{'qFieldDefs':[d]},'qNullSuppression':False} for d in dimensions],
        # Use the government's masked public measure. Never the No Mask measure.
        'qMeasures':[{'qLibraryId':'fPpzEmW'}],
        'qSuppressZero':True,'qSuppressMissing':True,
        'qInitialDataFetch':[{'qTop':0,'qLeft':0,'qHeight':min(1000,10000//(len(dimensions)+1)),'qWidth':len(dimensions)+1}]}}
    h=rpc(doc,'CreateSessionObject',[definition])['qReturn']['qHandle']
    lay=rpc(h,'GetLayout',[])['qLayout']['qHyperCube']
    if lay.get('qError'): raise RuntimeError(str(lay['qError']))
    width=len(dimensions)+1
    data=[]
    step=10000//width
    for top in range(0,lay['qSize']['qcy'],step):
        pages=rpc(h,'GetHyperCubeData',['/qHyperCubeDef',[{'qTop':top,'qLeft':0,'qHeight':min(step,lay['qSize']['qcy']-top),'qWidth':width}]])['qDataPages']
        for page in pages:
            data.extend([[c.get('qText','') for c in row] for row in page['qMatrix']])
    return {'dimensions':dimensions,'measure':'Count EOIs (official masked)','size':lay['qSize'],'rows':data}

notices=[]
for item in infos.get('qInfos',[]):
    if item.get('qType')=='sn-text' or item.get('qId')=='WpdPJ':
        h=rpc(doc,'GetObject',[item['qId']])['qReturn']['qHandle']
        notices.append(rpc(h,'GetLayout',[]))
(OUT/'official-notices.json').write_text(json.dumps(notices,ensure_ascii=False,indent=2),encoding='utf-8')
import sys
if '--metadata-only' in sys.argv:
    ws.close()
    print('Official notices archived.')
    sys.exit(0)
if '--full' in sys.argv:
    selected_visas=['189PTS Points-Tested Stream','190SAS Skilled Australian Sponsored','491FSR Family Sponsored - Regional','491SNR State or Territory Nominated - Regional']
    for date in [x['text'] for x in values['As At Month']]:
        views=[('occupations',None)]
        if '--all-breakdowns' in sys.argv or date in ['10/2026','11/2026']:
            views += [('points','Score'),('states','Nominated State'),('state-totals','Nominated State')]
        for name,extra in views:
            target=OUT/f'full-{name}-{date.replace("/","-")}.json'
            if target.exists():
                print('Cached',target.name,flush=True)
                continue
            rpc(doc,'ClearAll',[])
            select('As At Month',[date])
            select('Visa Type',selected_visas)
            dimensions=['Visa Type','EOI Status']+([] if name=='state-totals' else ['Occupation'])+([extra] if extra else [])
            result=cube(dimensions)
            result['snapshot_label']=date
            result['source']=BASE+'hSKLS02_SkillSelect_EOI_Data.html'
            target.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
            print('Archived',target.name,len(result['rows']),flush=True)
    ws.close()
    sys.exit(0)
exports={}
for date in [x['text'] for x in values['As At Month']]:
    rpc(doc,'ClearAll',[])
    select('As At Month',[date])
    exports['national-'+date.replace('/','-')]=cube(['Visa Type','EOI Status'])

samples=['331212 Carpenter','254412 Registered Nurse (Aged Care)','233211 Civil Engineer']
for date in ['10/2026','11/2026']:
    for name,extra in [('points','Score'),('states','Nominated State'),('submitted','Month Submitted')]:
        rpc(doc,'ClearAll',[])
        select('As At Month',[date])
        select('Occupation',samples)
        select('Visa Type',['189PTS Points-Tested Stream','190SAS Skilled Australian Sponsored','491FSR Family Sponsored - Regional','491SNR State or Territory Nominated - Regional'])
        exports[f'sample-{name}-'+date.replace('/','-')]=cube(['Visa Type','EOI Status','Occupation',extra])
(OUT/'official-masked-exports.json').write_text(json.dumps(exports,ensure_ascii=False,indent=2),encoding='utf-8')
print('EXPORTS', {k:len(v['rows']) for k,v in exports.items()})
ws.close()
