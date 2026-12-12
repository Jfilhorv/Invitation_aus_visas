"""Archive official December releases without discarding previous source bytes."""
import csv
import hashlib
from pathlib import Path
from urllib.parse import urlparse
import requests

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'dados/fontes/manifesto-validacao.csv'
JOBS = [
    ('WA', 'https://migration.wa.gov.au/our-services-support/state-nominated-migration-program', 'dados/estados/wa/state-nominated-migration-program.html'),
    ('WA', 'https://migration.wa.gov.au/sites/default/files/2026-12/SNMP%20Invite%20Round%20-%20Last%20Invited%20By%20Occupation%20-%20Dec%202026.pdf', 'dados/estados/wa/SNMP December 2026.pdf'),
    ('ACT', 'https://www.act.gov.au/migration/resources/canberra-matrix-invitation-round', 'dados/estados/act/canberra-matrix-invitation-round.html'),
    ('ACT', 'https://www.act.gov.au/migration/resources/library-guidelines-and-invitations', 'dados/estados/act/library-guidelines-and-invitations.html'),
    ('ACT', 'https://www.act.gov.au/__data/assets/pdf_file/0020/3140480/2026-27-Invitation-Round-Rankings.pdf', 'dados/estados/act/2026-27-Invitation-round-rankings.pdf'),
    ('SA', 'https://migration.sa.gov.au/news?category=invitations-issued', 'dados/estados/sa/news-invitations-issued-index.html'),
    ('SA', 'https://migration.sa.gov.au/news/invitations-issued-december-2026', 'dados/estados/sa/invitations-issued-december-2026.html'),
]

def main():
    with MANIFEST.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        fields, rows = reader.fieldnames, list(reader)
    indexed = {r['arquivo_local']: r for r in rows}
    # Stage every successful response before changing any canonical source.
    downloads = []
    for jurisdiction, url, rel in JOBS:
        response = requests.get(url, timeout=90)
        response.raise_for_status()
        assert urlparse(response.url).hostname.endswith('.gov.au'), response.url
        body = response.content
        assert len(body) > 1000
        if rel.endswith('.pdf'):
            assert body.startswith(b'%PDF-'), response.headers
        else:
            assert b'<html' in body.lower(), response.headers
        downloads.append((jurisdiction, url, rel, response, body))
        print(jurisdiction, rel, len(body), flush=True)
    for jurisdiction, url, rel, response, body in downloads:
        target = ROOT / rel
        old = indexed.get(rel)
        if target.exists() and target.read_bytes() != body:
            backup = target.with_name(target.stem + '-before-2026-12-12' + target.suffix)
            if not backup.exists():
                backup.write_bytes(target.read_bytes())
            backup_rel = backup.relative_to(ROOT).as_posix()
            if backup_rel not in indexed:
                archived = dict(old or {})
                archived.update(arquivo_local=backup_rel, sha256=hashlib.sha256(backup.read_bytes()).hexdigest(), content_length=str(backup.stat().st_size), observacao='Snapshot anterior preservado em 12 Dec 2026.')
                rows.append(archived)
                indexed[backup_rel] = archived
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
        entry = dict(old or {})
        entry.update(fonte=f'{jurisdiction} Migration', jurisdicao=jurisdiction, url=url, arquivo_local=rel, status_http='200', content_type=response.headers.get('Content-Type', ''), content_length=str(len(body)), last_modified=response.headers.get('Last-Modified', ''), etag=response.headers.get('ETag', ''), sha256=hashlib.sha256(body).hexdigest(), eh_gov_au='true', valido='true', observacao='Fonte oficial baixada e conferida em 12 Dec 2026; preservar granularidade publicada.')
        if old:
            old.update(entry)
        else:
            rows.append(entry)
            indexed[rel] = entry
    with MANIFEST.open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)

if __name__ == '__main__':
    main()
