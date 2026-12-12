"""Independent source reconciliation for the December local update."""
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path
import fitz

ROOT = Path(__file__).resolve().parents[1]

def main():
    rows = json.loads((ROOT / 'dados/agregado/vistos-de-convites.json').read_text(encoding='utf-8'))
    scores = [r for r in rows if r['jurisdicao']=='WA' and r['data_round']=='2026-12-01' and r['metrica']=='ultimo_eoi_pontos']
    doc = fitz.open(ROOT / 'dados/estados/wa/SNMP December 2026.pdf')
    # Independent PDF library, geometry-sorted text; accept the published missing
    # closing parenthesis on Solid Plasterer and whitespace inside Bricklayer's code.
    source_codes = Counter(re.findall(r'\(\s*(\d{6})', '\n'.join(p.get_text(sort=True) for p in doc)))
    assert source_codes == Counter(r['anzsco'] for r in scores)
    assert len(scores)==134 and len(source_codes)==95
    assert all(r['visto']=='n/a' for r in scores)
    stream_counts = Counter(re.search(r'stream=([^;]+)', r['unidade_extra'])[1] for r in scores)
    assert stream_counts == {'WASMOL1':29, 'WASMOL2':35, 'WASMOL3':38, 'graduate_he':22, 'graduate_vet':10}, stream_counts
    wa_totals = Counter()
    for r in rows:
        if r['jurisdicao']=='WA' and r['data_round']=='2026-12-01' and r['metrica']=='convites_emitidos':
            wa_totals[r['visto']] += int(r['valor'])
    assert wa_totals == {'190':2070, '491':400}
    act = [r for r in rows if r['jurisdicao']=='ACT' and r['data_round']=='2026-11-30']
    assert {(r['visto'],r['valor']) for r in act if r['metrica']=='convites_emitidos'} == {('190','255'),('491','0')}
    act_scores = [r for r in act if r['metrica']=='matrix_score']
    assert all(r['valor']=='N/A' for r in act_scores if r['visto']=='491')
    assert any(r['anzsco']=='1351' and r['valor']=='125' and 'tiebreak=2026-11-18' in r['unidade_extra'] for r in act_scores)
    assert any(r['jurisdicao']=='ACT' and r['data_round']=='2026-11-12' and r['metrica']=='convites_emitidos' and r['valor']=='352' for r in rows)
    sa = [r for r in rows if r['jurisdicao']=='SA' and r['data_round']=='2026-12']
    expected = {'13':(19,0),'14':(0,1),'22':(11,6),'23':(166,11),'24':(74,1),'25':(179,8),'26':(29,2),'27':(34,3),'31':(34,22),'32':(15,8),'33':(24,10),'34':(7,6),'35':(0,4),'39':(1,0),'41':(22,20),'51':(20,0)}
    for code, values in expected.items():
        assert {(r['visto'],int(r['valor'])) for r in sa if r['anzsco']==code} == {('190',values[0]),('491',values[1])}
    assert sum(v[0] for v in expected.values())==635 and sum(v[1] for v in expected.values())==102
    assert all(len(r['anzsco']) in (0,2) for r in sa)
    assert not any(r['jurisdicao']=='TAS' for r in rows)
    assert max(r['data_round'] for r in rows if r['jurisdicao']=='FEDERAL' and r['metrica']=='pontos_minimos')=='2026-10-15'
    with (ROOT/'dados/fontes/manifesto-validacao.csv').open(encoding='utf-8-sig',newline='') as stream:
        for item in csv.DictReader(stream):
            if item['valido']=='true':
                assert hashlib.sha256((ROOT/item['arquivo_local']).read_bytes()).hexdigest()==item['sha256'], item['arquivo_local']
    log=(ROOT/'dados/agregado/extracao-log.md').read_text(encoding='utf-8')
    assert not re.search(r'\b(?:SOURCE|FEDERAL|ACT|SA|WA) FRESHNESS:',log), 'Inspect freshness errors'
    result={'result':'PASS','checked':'2026-12-12','WA':{'round':'2026-12-01','score_rows':len(scores),'occupations':len(source_codes),'streams':dict(stream_counts),'nomination_invitations':dict(wa_totals)},'ACT':{'round':'2026-11-30','matrix_cells':len(act_scores),'nomination_invitations':255},'SA':{'period':'2026-12','publication_date':'2026-12-07','groups':len(expected),'190':635,'491':102},'TAS':'excluded','EOI':'unchanged; direct live refresh unavailable (403)'}
    output=ROOT/'dados/validacao/2026-12-12'
    output.mkdir(parents=True,exist_ok=True)
    (output/'reconciliacao.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False))

if __name__=='__main__':
    main()
