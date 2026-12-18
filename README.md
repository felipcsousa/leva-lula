# Leva Lula — voto, renda e abstenção por bairro

**Demo:** [leva-lula-omega.vercel.app](https://leva-lula-omega.vercel.app) · **Stack:** Python, FastAPI, pipeline geoespacial (TSE + IBGE), HTML/CSS/JS vanilla sem build, Docker.

## O produto

O Leva Lula responde, a partir de um CEP ou do nome da cidade: **como foi a disputa presidencial naquele bairro, qual é a renda local e onde estão as oportunidades de ação?**

O backend cruza três bases públicas — votação por seção eleitoral do TSE, setores censitários e rendimento do Censo 2022 do IBGE — e devolve diagnóstico por bairro com linguagem cidadã, mapa e plano de ação. A agregação cobre **5.570 municípios** e **19.192 grupos de bairro**, com tendência 2022→2026 em 94% dos bairros.

![Capa do Leva Lula](site/og-cartaz.png)

## Funcionalidades

- Consulta por CEP (ViaCEP no servidor) e busca de cidade com autocomplete.
- Diagnóstico por bairro: votos, percentuais, renda média/mediana, abstenção e classificação de renda.
- Mapa SVG dos bairros e localização dos locais de votação.
- Vistas de placar, plano de ação, lambe-lambes e bairros, com rotas compartilháveis para SEO/OG.
- Conteúdo por município: obras federais, emendas, argumentos gerados por LLM e dados sociais (Bolsa Família, BPC, 60+).
- Backend protegido: os JSONs agregados não ficam na raiz web; a API responde apenas a consulta pontual, com rate limit em memória.

## Galeria

![Home do Leva Lula](docs/screenshots/home.png)

![Página de São Paulo por bairro](docs/screenshots/sao-paulo.png)

![Mapa de Uberlândia gerado pelo pipeline](docs/screenshots/mapa-uberlandia.png)

## Como os dados são construídos

```text
TSE (votação por seção + locais de votação)
        │
        ▼
analise_bairro.py / pipeline_brasil.py
  ├─ baixa e prepara malha de setores do IBGE (Censo 2022)
  ├─ cruza coordenadas dos locais com setores censitários
  ├─ usa CD_BAIRRO (ou subdistrito/distrito quando o IBGE não delimita bairros)
  └─ agrega votos, renda, comparecimento e abstenção
        │
        ▼
dados_api/*.json  ──►  servidor.py (FastAPI)  ──►  site/ (HTML + CSS + JS vanilla)
```

- Scripts principais: `analise_bairro.py` (uma cidade), `pipeline_brasil.py` (país), `mapa_bairros.py`, `social_municipio.py`, `argumentos_llm.py`, `obras_federais.py`, `portal_transparencia.py`.
- O front não tem build: `site/` é servido pelo FastAPI, que reescreve título/description/OG por rota.
- O servidor expõe `/api/cep/{cep}`, `/api/cidades`, `/api/municipio/{cd}`, `/api/bairro/{cd}/{g}`, `/api/mapa/{cd}`, `/api/totais` e `POST /api/perto`.

## Rodando localmente

### Site + API

```bash
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
./.venv/bin/uvicorn servidor:app --host 127.0.0.1 --port 8000
# abra http://localhost:8000
```

Os dados agregados ficam em `dados_api/` (fora da raiz web). Para regenerar tudo:

```bash
./.venv/bin/python pipeline_brasil.py
# ou uma cidade específica:
./.venv/bin/python analise_bairro.py --uf MG --nome-municipio "UBERLÂNDIA" --municipio-ibge 3170206 --ano 2026 --turno 1
```

### Testes

```bash
./.venv/bin/python -m pytest -q
```

## Exemplos

Consulta pública da API:

```bash
curl -s "https://leva-lula-omega.vercel.app/api/cidades?q=Uberlandia"
# {"cidades":[{"nome":"Uberlândia","uf":"MG","cd":"3170206"}]}

curl -s "https://leva-lula-omega.vercel.app/api/municipio/3170206" | jq '.cidade | {nome, uf, unidade}'
# {"nome":"Uberlândia","uf":"MG","unidade":"bairro"}
```

Gerar os dados de uma cidade e abrir o mapa:

```bash
./.venv/bin/python analise_bairro.py \
  --uf MG --nome-municipio "UBERLÂNDIA" \
  --municipio-ibge 3170206 --ano 2026 --turno 1
```

## Estrutura

```text
servidor.py              FastAPI: site estático, API de consultas e rate limit
diagnostico.py           diagnóstico por bairro e alvos da cidade
agrupamento.py           regra de agrupamento IBGE (bairro/subdistrito/distrito)
analise_bairro.py        pipeline de uma cidade
pipeline_brasil.py       pipeline nacional + extras
mapa_bairros.py          malha SVG dos bairros
social_municipio.py      dados sociais por município
site/                    frontend vanilla (index.html, estilo.css, js/)
dados_api/               JSONs agregados por UF (fora da raiz web)
tests/                   testes pytest sem rede
videos/                  assets de vídeos/stories gerados para campanha
lambes-gerados/          PDFs de lambe-lambes gerados
```

## Ressalvas metodológicas

- **Falácia ecológica:** o voto é do local de votação, não necessariamente do setor onde o eleitor mora; há transbordo entre bairros vizinhos.
- A renda é do responsável domiciliar (Censo 2022); setores com dado suprimido aparecem como sem dado.
- Percentuais usam votos válidos (excluem brancos e nulos). Coordenadas do TSE têm erros pontuais e são filtradas no mapa.
- Projeto com viés editorial e identidade visual próprios; os dados brutos são públicos (TSE/IBGE) e a agregação é autoral.

## Documentação

- [PRODUCT.md](PRODUCT.md) — propósito, público e princípios de produto.
- [DESIGN.md](DESIGN.md) — sistema visual lambe-lambe.
- [site/README.md](site/README.md) — API, rotas e deploy.
- [COMO_RODAR_OUTRA_CIDADE.md](COMO_RODAR_OUTRA_CIDADE.md) — uso do pipeline para outros municípios.
