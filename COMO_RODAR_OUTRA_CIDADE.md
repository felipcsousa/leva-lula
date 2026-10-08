# Receita rápida: repetir a análise em outra cidade

```bash
cd ~/Projetos/eleicoes-por-bairro

./.venv/bin/python analise_bairro.py \
    --uf SP \
    --nome-municipio "CAMPINAS" \
    --municipio-ibge 3509502 \
    --ano 2022 --turno 1
```

Onde achar os parâmetros:
- **Código IBGE (7 dígitos):** https://cidades.ibge.gov.br (busque a cidade, o código aparece no topo)
  ou `curl -s "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome" | jq '.[] | select(.nome=="Campinas") | .id'`
- **Nome no TSE:** maiúsculas, com acento, como em `NM_MUNICIPIO` dentro de `data/eleitorado_local_votacao_2022.csv`

Outros candidatos (ex.: 2º turno com outros números):
`--votavel-a 13 --votavel-b 22 --nome-a Lula --nome-b Bolsonaro`
