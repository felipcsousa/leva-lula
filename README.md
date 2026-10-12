# Votação presidencial por bairro × renda — qualquer cidade do Brasil

Cruza a votação por **seção eleitoral** (TSE) com os **setores censitários** e a **renda**
do **Censo 2022** (IBGE) e responde: *quais bairros de baixa renda o candidato X ganhou?*

Foi usado originalmente para a eleição presidencial de **2022 (1º turno)** em
**Uberlândia (MG)**, mas funciona para **qualquer município** do país.

## Como usar para outra cidade

```bash
# 1) ambiente (uma vez)
python3 -m venv .venv && ./.venv/bin/pip install -r requirements.txt

# 2) rodar (ex.: Araguari-MG, 1º turno de 2022)
./.venv/bin/python analise_bairro.py \
    --uf MG \
    --nome-municipio "ARAGUARI" \
    --municipio-ibge 3103504 \
    --ano 2022 --turno 1
```

- `--nome-municipio`: nome **como está no TSE**, maiúsculas com acento
  (`UBERLÂNDIA`, `RIBEIRÃO PRETO`, `GRANDE VITÓRIA`…). Se estiver em dúvida, o
  script avisa quando não encontra e sugere nomes próximos? (não — confira no
  arquivo `eleitorado_local_votacao_2022.csv`, coluna `NM_MUNICIPIO`).
- `--municipio-ibge`: código IBGE de 7 dígitos (consulte em
  <https://cidades.ibge.gov.br> ou na API
  `https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome`).
  Se o código estiver errado mas o nome certo, o script localiza pelo nome e
  imprime o código correto.
- `--votavel-a/--votavel-b/--nome-a/--nome-b`: para comparar outros candidatos
  (padrão: 13 = Lula, 22 = Bolsonaro).

Saída em `resultados/`:

| arquivo | conteúdo |
|---|---|
| `locais_<cidade>.csv` | um linha por **local de votação**: endereço, coordenada, setor censitário onde cai, bairro IBGE, renda do setor e do bairro, votos e % dos dois candidatos, vencedor |
| `bairros_<cidade>.csv` | agregado por **bairro do IBGE**: votos somados, % de cada candidato, vencedor, renda média do bairro e faixa de renda (tercis: BAIXA / MÉDIA / ALTA) |
| `mapa_<cidade>.png` | município inteiro + zoom urbano; setores coloridos pela renda, locais coloridos pelo vencedor |

## De onde vêm os dados (todos baixados automaticamente na 1ª execução)

| dado | fonte | URL |
|---|---|---|
| Votação p/ presidente por seção (1º e 2º turno) | TSE — Resultados 2022 | `cdn.tse.jus.br/estatistica/sead/odsele/votacao_secao/votacao_secao_{ano}_BR.zip` |
| Locais de votação com lat/lng e bairro | TSE — Eleitorado e locais de votação | `cdn.tse.jus.br/estatistica/sead/odsele/eleitorado_locais_votacao/eleitorado_local_votacao_{ano}.zip` |
| Malha de setores censitários (+ CD_BAIRRO de cada setor) | IBGE — Censo 2022 | `geoftp.ibge.gov.br/.../censo_2022/setores/shp/UF/{UF}_setores_CD2022.zip` |
| Renda média/mediana dos responsáveis por setor | IBGE — Censo 2022, Agregados por setores (renda responsável) | `ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios_Rendimento_do_Responsavel/Agregados_por_setores_renda_responsavel_BR_20260508_csv.zip` |
| Renda média/mediana dos responsáveis por bairro | IBGE — idem, agregado por bairros | `.../Agregados_por_bairros_renda_responsavel_BR_20260508_csv.zip` |

Arquivos ficam em cache em `data/` (~2,5 GB na 1ª execução; as execuções
seguintes para outra cidade da mesma UF são rápidas).

## Método

1. Votos do município são somados por **local de votação** (agrupa seções).
2. Cada local tem latitude/longitude no arquivo do TSE → cai dentro de um
   **setor censitário** da malha 2022 (o arquivo do TSE usa WGS84/SIRGAS2000,
   compatível com a malha).
3. O setor traz o **CD_BAIRRO** do IBGE → junto com a renda do setor (V06004
   média, V06006 mediana do rendimento mensal dos responsáveis) e a renda
   oficial do bairro.
   O IBGE não delimita bairros em várias cidades grandes (CD_BAIRRO vazio).
   Nesses municípios o agrupamento cai para **subdistrito** (`S:`+CD_SUBDIST,
   quando há ≥ 5 e são mais que os distritos, ex.: Goiânia, Brasília) ou
   **distrito** (`D:`+CD_DIST, ≥ 5, ex.: São Paulo, Campinas); setores rurais
   entram na própria unidade. Com menos de 5 unidades, vale a regra de bairro
   (`RURAL`/`SEMBAIRRO`). A regra mora em `agrupamento.py` e o campo `unidade`
   (`bairro`, `subdistrito`, `distrito`) é gravado por município em `dados_api/{UF}.json`.
4. O bairro de cada local = bairro do IBGE do setor onde o local cai (não o
   campo `NM_BAIRRO` do TSE, que serve só de conferência — coincidem em ~78%
   dos locais; divergências são de fronteira/nomenclatura).
5. "Baixa renda" = tercil inferior da renda média entre os bairros **com locais
   de votação** no município.

## Ressalvas

- **Falácia ecológica**: quem vota no local não mora exatamente no setor onde o
  local está — eleitores votam perto de casa, mas há transbordo (escolas
  atendem bairros vizinhos; distritos rurais agrupam áreas enormes).
- A renda é **do responsável domiciliar** (Censo 2022); setores com dado
  suprimido ("X") aparecem como "sem dado".
- Coordenadas do TSE têm erros pontuais (ex.: 1 local de Uberlândia cai fora do
  município) — o mapa ignora pontos fora do recorte, e o CSV mantém tudo.
- Percentuais são sobre **votos válidos** (excluem brancos e nulos).

## Estrutura

```
analise_bairro.py   # script único, stdlib + pyshp + shapely + matplotlib
data/               # cache dos zips/CSVs brutos (grande, não versionar)
resultados/         # saídas por cidade
```

## Eleições 2026

O script também funciona para 2026 (`--ano 2026`): o TSE já publica
`votacao_secao_2026_BR.zip` (presidente; `DS_CARGO` vem como "Presidente") e o
`eleitorado_local_votacao_2026.zip` agora traz **um CSV por UF** (o script detecta
sozinho) com coordenadas usando **vírgula decimal** — normalizado no código.

Para cada local e bairro o script calcula também:
- `aptos` (eleitores aptos no turno, do arquivo do eleitorado)
- `comparecimento` (soma de todos os votos, incluindo brancos/nulos)
- `abstencoes` e `pct_abstencao`

E gera um segundo mapa (`mapa_abstencao_*.png`) destacando onde está a abstenção.
Exemplo 2026: `./.venv/bin/python analise_bairro.py --uf MG --nome-municipio "UBERLÂNDIA" --municipio-ibge 3170206 --ano 2026 --turno 1`

## Mapa dos bairros

`mapa_bairros.py` gera `dados_api/mapa/{UF}.json` com os contornos dos grupos de bairro
(projetados em um quadro de 1000 unidades, simplificados, prontos para `<path>` SVG com
`fill-rule: evenodd`) e regrava `dados_api/indice.json` (`{"v":2,"cidades":[{nome,uf,cd}]}`).
Requer `data/malha_setores/{UF}/` (extraída pelo `pipeline_brasil.py`) e `dados_api/{UF}.json`.

```
./.venv/bin/python mapa_bairros.py            # todas as UFs (~10 s com -j 4)
./.venv/bin/python mapa_bairros.py MG SP -j 2 # só algumas UFs
./.venv/bin/python mapa_bairros.py --indice   # só o índice de cidades
```

## Dados sociais por município

`social_municipio.py` grava `dados_api/social.json` (Bolsa Família, BPC e população de 60+ por município), que a API expõe em `cidade.social`.

```bash
./.venv/bin/python social_municipio.py            # baixa (brutos em data/social/) e gera o JSON
./.venv/bin/python social_municipio.py --offline  # reprocessa só a partir do cache
```

Fontes: MDS · SAGI/MiSocial (mês mais recente com dados, escolhido separadamente para Bolsa Família e BPC) e IBGE · SIDRA, Censo 2022, tabela 9514.

## Extras por bairro (brancos, nulos, demais candidatos, locais de votação)

`./.venv/bin/python pipeline_brasil.py [UF,UF] --extras` (~2 min no país todo; não regrava os arquivos do modo padrão; em `data/` só
reescreve o cache idempotente da malha e `indice_cdmap.json`) cria
`dados_api/extra/{UF}.json`, aninhado por município e bairro:
`{"municipio": {"<cd>": {"br", "nu", "outros", "bairros": {"<g>": {"br", "nu", "outros", "locais"}}}}}`
(`br`/`nu`/`outros` no município e em cada bairro; `locais` só no bairro; `/api/municipio` não devolve `bairros`),
`dados_api/totais.json` (Brasil e UFs) e `dados_api/geo.json` (centroide por município). Com lista de UFs, as demais
são preservadas. A API os expõe em `/api/bairro`, `/api/municipio`, `/api/cep` (campos extras), `/api/totais` e
`POST /api/perto` com corpo JSON `{"lat": ..., "lng": ...}` (a posição não vai na URL; local de votação mais próximo, até 30 km). NR_VOTAVEL 95 = branco, 96 = nulo.
