# Leva Lula — site + API

Site do **Leva Lula**: digite um CEP (ou busque a cidade) e veja como foi
Lula × Flávio Bolsonaro no seu bairro no 1º turno de 2026, a renda local
(Censo 2022/IBGE), a abstenção — e o que fazer. Identidade: lambe-lambe
de rua, vermelho/preto (definida via fluxo impeccable; ver PRODUCT.md).

## Rodar localmente

```bash
cd ~/Projetos/eleicoes-por-bairro
./.venv/bin/uvicorn servidor:app --host 127.0.0.1 --port 8000
# abra http://localhost:8000
./.venv/bin/pip install -r requirements-dev.txt   # só para os testes
```

O servidor entrega o site (pasta `site/`) **e** a API de consultas.

## Por que tem backend (dados protegidos)

O requisito é que **o dataset completo não possa ser baixado pelo front**.
Por isso:

- Os JSONs agregados ficam em `dados_api/` — **fora** da raiz web; tentar
  `GET /dados_api/...` ou `GET /data/...` devolve 404.
- O front só fala com a API abaixo, que responde **apenas o município/bairro
  consultado** (tipos: `BairroResumo`, `BairroCompleto` = resumo + `validos`,
  `v22`, `queda`, `perdidos`, `diag` (com `diag.perdeu = {queda, perdidos, lula22}` quando o bairro entra em "Perdemos"); `Cidade` = `cd, nome, uf, resumo, bairros[], alvos{virar,urna,perdemos}, feitos, tem_mapa`):
  - `GET /api/cep/{cep}` — ViaCEP no servidor → `{endereco, cidade, bairro, casamento}`
    (`casamento`: exato → tse → similar). CEP inexistente = 404; ViaCEP fora do ar = 503.
  - `GET /api/cidades?q=` — até 8 cidades para o autocomplete.
  - `GET /api/municipio/{cd}` — `{cidade}`.
  - `GET /api/bairro/{cd}/{g}` — `{bairro}` (com diagnóstico: tipo, texto, ações, votos p/ virar).
  - `GET /api/mapa/{cd}` — geometria SVG dos bairros (`dados_api/mapa/{UF}.json`); 404 se não houver.
  - `GET /b/{cd}/{g}` e `GET /c/{cd}` — o `index.html` com título/description/og reescritos
    para compartilhamento (sem rate limit; cd/g inexistente devolve o index intacto). Cada uma tem
    as vistas `/agir`, `/lambes` e `/bairros` (outro sufixo = 404); o título ganha o prefixo da vista.
- Rate limit em memória (120 req/min por IP; usa o 1º IP de `X-Forwarded-For`),
  sem docs/OpenAPI expostos. Erros inesperados viram `{"detail": "Erro interno."}`.
- Nota honesta: contra um crawler paciente que varra os 5.570 códigos IBGE
  não há defesa absoluta numa API pública — mas não existe mais "um arquivo
  com tudo" para baixar, e o limite de taxa torna varredura em massa lenta.
  O dado bruto é público (TSE/IBGE); o que se protege é a agregação pronta.

## Estrutura

```
servidor.py            # FastAPI: site estático + API + rate limit
diagnostico.py         # diagnóstico por bairro (porte do JS) e alvos da cidade
tests/                 # pytest (sem rede): ./.venv/bin/python -m pytest -q
site/
  index.html           # casca da página (identidade lambe-lambe); o servidor reescreve título/og
  estilo.css           # tokens em :root + todos os componentes
  js/                  # módulos ES, sem build
    main.js            # estado, rotas (/, /b/{cd}/{g}[/{vista}], /c/{cd}[/{vista}]), eventos
    vistas.js          # as 4 vistas (placar, agir, lambes, bairros) e a navegação (abas + contexto)
    api.js  busca.js  bairro.js  cidade.js  mapa.js  formato.js  rastro.js  movimento.js  roteiro.js  lambe.js
dados_api/             # JSONs por UF gerados pelo pipeline (FORA da raiz web)
  {UF}.json  indice.json
```

## Publicar

Precisa de um host com Python (a partir de agora não é mais só estático):

- **Render / Railway / Fly.io**: `uvicorn servidor:app --host 0.0.0.0 --port $PORT`.
- **VPS**: `uvicorn` atrás de Nginx/Caddy.
- Front e API no mesmo domínio — nada de CORS.

## Regenerar dados

```bash
./.venv/bin/python pipeline_brasil.py        # todas as UFs (~3 min, usa cache em data/)
```

O pipeline escreve direto em `dados_api/`. Quando o TSE publicar o 2º turno,
troque o filtro `NR_TURNO` para `"2"` em `passada_votos`/`passada_eleitorado`
e regenere.

## Feitos da União (argumentos por cidade)

`obras_federais.py` processa os dados abertos do Tesouro Transparente
(investimentos da União 2022–2026 + emendas parlamentares pagas) e gera
`dados_api/feitos.json` (5.570 municípios). O `argumentos_llm.py` usa o
MiniMax no 9Router local para transformar os números de cada cidade em
argumentos cidadãos (`dados_api/argumentos_llm.json`, com checkpoint — pode
interromper e rodar de novo). O servidor injeta tudo nas respostas de
CEP/município (`campo "feitos"`) e o site mostra o pôster "A União na sua
cidade".

```bash
./.venv/bin/python obras_federais.py            # regenera feitos.json (~2 min)
./.venv/bin/python argumentos_llm.py            # gera/retoma argumentos (checkpoint)
```

Obras geolocalizadas por bairro: quando o dataset federal com coordenadas
voltar ao ar (obras PAC / transferências especiais — fora do ar em 07/10/2026),
basta colocar o CSV em `data/federal/obras-geolocalizadas.csv`
(cd_municipio;latitude;longitude;valor;descricao;fonte) e rodar o pipeline —
o cruzamento com a malha de setores já está implementado.

Filtro "só emendas do PT": o arquivo do Tesouro não traz autor/partido.
`enriquecer_emendas_pt.py` faz o cruzamento com o Portal da Transparência
(precisa da chave gratuita: `export CHAVE_PORTAL_TRANSPARENCIA=...`).
