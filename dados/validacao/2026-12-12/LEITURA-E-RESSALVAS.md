# Atualização local — 12 dezembro 2026

## Fontes incorporadas

| Publicação oficial | Período dos dados | Granularidade | Reconciliação |
|---|---|---|---|
| [WA SNMP](https://migration.wa.gov.au/our-services-support/state-nominated-migration-program) e PDF December 2026 | Rodada 1 Dec 2026, dia confirmado na página | 134 resultados, 95 ocupações distintas, cinco streams | Totais agregados: 2.070 para 190 + 400 para 491 = 2.470 |
| [ACT Matrix](https://www.act.gov.au/migration/resources/canberra-matrix-invitation-round) e rankings 2026–27 | 30 Nov 2026 | Unit groups de quatro dígitos; residência e subclass separadas | 10 doctorate + 14 small business + 157 residentes critical + 74 overseas critical = 255 para 190; 491 = 0 |
| [SA December](https://migration.sa.gov.au/news/invitations-issued-december-2026), publicada em 7 Dec | December 2026, sem dia da rodada informado | 16 sub-major groups de dois dígitos | 635 para 190 + 102 para 491 = 737; total não somado novamente aos grupos |

Arquivos anteriores preservados como `before-2026-12-12`; SHA-256 registrado no manifesto. O mês de SA não foi artificialmente convertido na data de publicação.

## Leitura das notas, critérios e rodapés

### WA — todas as nove páginas

- O título é **Last invited expression of interest by occupation**: são características da última EOI convidada, não contagem por ocupação, nem média ou nota mínima universal.
- O próprio PDF não separa 190/491 na tabela ocupacional. Esses registros continuam com subclass não informada; os totais por visto vêm de outra tabela, agregada por stream/mês. Não há rateio dos totais entre profissões.
- Há cinco streams: Schedule 1, Schedule 2, **Defence / Schedule 3**, Graduate Higher Education e Graduate VET. Defence é mantido separado, inclusive na comparação histórica.
- Nas regras publicadas, prioridades setoriais e residência antecedem pontuação. Não é correto aplicar a todos os programas a regra universal “pontos primeiro, depois onshore”. WA menciona residir em WA antes de offshore ou outro estado; isso também não equivale a uma simples divisão onshore/offshore.
- Higher Education ainda distingue qualificações de WA (PhD, Masters, Honours e Bachelor), e VET diferencia Advanced Diploma, Diploma e certificados IV/III, antes de pontos e data. Portanto, não comparar cut-offs de streams distintos como uma fila única.
- EOI submission date é a data de submissão da EOI selecionada, não a data da rodada e não uma média de espera da fila.
- Há defeitos de texto no PDF: espaços dentro do código de Bricklayer e parêntese ausente em Solid Plasterer. A tolerância de extração foi validada contra a tabela renderizada, sem alterar os valores publicados.
- Carpenter em dezembro: Schedule 2/interstate = 80; Defence/WA = 65; Graduate VET/overseas = 70. Isso não é uma subida universal de 65 para 80 e não identifica o visto individual de cada resultado.

### ACT — todas as onze páginas e página oficial

- A nota do documento define **N/A = Matrix submissions were not considered**. Não é zero, não é ausência de candidatos e não equivale a aprovação/recusa.
- O documento reúne várias rodadas. Novembro 30 foi acrescentado sem duplicar novembro 12 ou outubro 12; os snapshots anteriores permanecem como evidência histórica.
- A pontuação é **Canberra Matrix**, não o points test federal. São grupos ANZSCO, não profissões de seis dígitos.
- Datas entre parênteses ficam preservadas como contexto de desempate; não substituem a data da rodada.
- A página oficial diz que o mínimo é indicativo, não garantia de convite. Cap ocupacional, demanda, alocação restante e data/hora da Matrix afetam a seleção. Aplicação ativa ou indicação ACT anterior impedem novos convites, segundo a página.
- O próximo evento indicado é **14 Dec 2026, subclass 190 somente**, provisório e sujeito a mudança. Não é uma promessa de rodada federal.

### SA — artigo completo e tabela

- O artigo informa convites através dos quatro streams do programa estadual, mas a tabela detalha apenas sub-major group e 190/491; não inventar um cruzamento por stream, residência ou profissão.
- A publicação é de 7 Dec, os dados são de December. O próximo convite é indicado para **early 2027**, sem dia exato.
- Convite para aplicar à indicação estadual não equivale a visto concedido nem permite contar pessoas únicas entre estados/programas.

## O que não mudou

- EOI Pool: preservado. Snapshots são estoques por status, não convites emitidos durante o mês e não devem ser somados como fluxo. A tentativa de acesso ao serviço ao vivo encontrou HTTP 403; não foi declarada uma nova atualização do Pool.
- Invitations issued / FOI: sem novas contagens por profissão compatíveis nestas publicações. Notas WA, totais ACT e grupos SA não substituem esses fatos federais. Carpenter permanece com 808 convites publicados no documento real da rodada federal de 4 Jun 2026.
- Federal: última rodada confirmada nesta verificação continua 15 Oct 2026.
- TAS continua fora da Home, conforme decisão anterior. Tentativa de download direto em 12 Dec retornou 403; não foi reintroduzida nem preenchida artificialmente com zeros.
- Nenhum commit, push ou deploy nesta atualização.

## Validação reproduzível

Executar `scripts/validar_atualizacao_2026_12_12.py` após a extração. A reconciliação de códigos WA usa PyMuPDF, independente do pypdf usado pelo extrator. Totais, datas, streams, integridade dos arquivos e preservação do histórico são verificados com assertions. Resultado em `reconciliacao.json`.

Também passaram os testes de Home/Analytics (datas, totais, calendário e largura móvel), All visas do EOI e Invitations issued. Sem erros JavaScript nesses fluxos. O KPI Latest score do detalhe foi alinhado à regra já usada pela lista: menor nota publicada na última rodada correspondente, não primeiro stream na ordem do arquivo. Para Carpenter/WA, agora ambos mostram 65 em dezembro; os três resultados continuam separados no gráfico.
