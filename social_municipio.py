#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Dados sociais por município: Bolsa Família, BPC e população de 60 anos ou mais.

Fontes (dados abertos, sem autenticação):
  - MDS · SAGI/MiSocial (Solr): famílias e repasse do Bolsa Família, beneficiários e repasse do BPC
  - IBGE · SIDRA, Censo 2022, tabela 9514: população de 60+ (soma das faixas etárias)
  - IBGE · SIDRA, Censo 2022, tabela 10292: ocupados que ganhavam até 1 salário mínimo (todos os trabalhos)

Guarda as respostas brutas em data/social/ e grava dados_api/social.json, que o servidor
injeta na resposta da cidade. O mês de referência é escolhido separadamente para o Bolsa
Família e para o BPC (o BPC costuma sair um mês depois).

  ./.venv/bin/python social_municipio.py             # baixa e reprocessa
  ./.venv/bin/python social_municipio.py --offline   # só a partir do cache em data/social/
"""
import argparse
import csv
import io
import json
import sys
import time
import urllib.request
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
CACHE = RAIZ / "data" / "social"
INDICE = RAIZ / "dados_api" / "indice.json"
SAIDA = RAIZ / "dados_api" / "social.json"

UA = "LevaLula/1.0 (dados abertos; social_municipio.py)"
TIMEOUT = 120
TENTATIVAS = 3
MIN_MUNICIPIOS = 5000   # mês só vale se ao menos tantos municípios têm valor > 0
MESES_ATRAS = 8

URL_MISOCIAL = ("https://aplicacoes.mds.gov.br/sagi/servicos/misocial?q=*&fq=anomes_s:{mes}&wt=csv&rows=6000"
                "&fl=anomes_s,codigo_ibge,municipio,sigla_uf,qtd_familias_beneficiarias_bolsa_familia_i,"
                "valor_repassado_bolsa_familia_f,bpc_ben_i,bpc_idoso_ben_i,bpc_pcd_ben_i,bpc_val_f")
# duas chamadas por causa do limite de 50.000 valores do SIDRA
URLS_SIDRA = [
    "https://apisidra.ibge.gov.br/values/t/9514/n6/all/v/93/p/2022/c2/6794/c286/113635/c287/93095,93096,93097,93098,49108",
    "https://apisidra.ibge.gov.br/values/t/9514/n6/all/v/93/p/2022/c2/6794/c286/113635/c287/49109,60040,60041,6653",
]

# ocupados por classe de rendimento de todos os trabalhos, em salários mínimos (Censo 2022, SM de R$ 1.212):
# até 1/4, mais de 1/4 a 1/2, mais de 1/2 a 1 e o total — 22.280 valores, cabe numa chamada
RENDA_ATE_1SM = {"99822", "99823", "99824"}
RENDA_TOTAL = "96177"
URL_SIDRA_RENDA = ("https://apisidra.ibge.gov.br/values/t/10292/n6/all/v/4090/p/2022/c2/6794/c11915/"
                   "99822,99823,99824,96177")

FONTES = {"bolsa_familia": "MDS · SAGI/MiSocial", "bpc": "MDS · SAGI/MiSocial",
          "pop_60": "IBGE · Censo 2022 (tabela 9514)",
          "trab_1sm": "IBGE · Censo 2022 (tabela 10292)"}


# ---------------------------------------------------------------- rede
def baixar(url, tentativas=TENTATIVAS):
    for i in range(1, tentativas + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.read().decode("utf-8")
        except Exception as e:
            if i == tentativas:
                raise RuntimeError(f"falha ao baixar {url}: {type(e).__name__}: {e}") from e
            print(f"  tentativa {i} falhou ({type(e).__name__}: {e}); aguardando…", file=sys.stderr)
            time.sleep(5 * i)


def com_cache(arquivo, url, offline):
    """Texto do cache se --offline (ou se não houver rede); senão baixa e regrava o cache."""
    caminho = CACHE / arquivo
    if offline:
        if not caminho.exists():
            raise RuntimeError(f"--offline, mas {caminho} não existe")
        return caminho.read_text(encoding="utf-8")
    texto = baixar(url)
    caminho.write_text(texto, encoding="utf-8")
    return texto


# ---------------------------------------------------------------- funções puras
def _int(s):
    try:
        return int(float(str(s).strip()))
    except (ValueError, TypeError):
        return 0


def _flt(s):
    try:
        return float(str(s).strip())
    except (ValueError, TypeError):
        return 0.0


def parse_misocial(texto_csv):
    """CSV do MiSocial -> {codigo6: {"familias","bf_valor","bpc","idosos","pcd","bpc_valor"}} (vazios viram 0)."""
    saida = {}
    for lin in csv.DictReader(io.StringIO(texto_csv)):
        cod = (lin.get("codigo_ibge") or "").strip()
        if not cod:
            continue
        saida[cod[:6]] = {
            "familias": _int(lin.get("qtd_familias_beneficiarias_bolsa_familia_i")),
            "bf_valor": _flt(lin.get("valor_repassado_bolsa_familia_f")),
            "bpc": _int(lin.get("bpc_ben_i")),
            "idosos": _int(lin.get("bpc_idoso_ben_i")),
            "pcd": _int(lin.get("bpc_pcd_ben_i")),
            "bpc_valor": _flt(lin.get("bpc_val_f")),
        }
    return saida


def escolher_mes(candidatos, tem_dado, minimo=MIN_MUNICIPIOS):
    """Primeiro mês de `candidatos` (do mais recente ao mais antigo) com >= `minimo` municípios
    com valor > 0. `tem_dado(mes)` devolve essa contagem (ou None se o mês falhou)."""
    for mes in candidatos:
        n = tem_dado(mes)
        if n is not None and n >= minimo:
            return mes
    return None


def meses_recentes(hoje, n=MESES_ATRAS):
    """['202610', '202609', …] do mês de `hoje` voltando n meses."""
    a, m = hoje.year, hoje.month
    saida = []
    for _ in range(n + 1):
        saida.append(f"{a}{m:02d}")
        m -= 1
        if m == 0:
            a, m = a - 1, 12
    return saida


def parse_sidra(lista):
    """Resposta do SIDRA (1º item é cabeçalho) -> {cd7: soma}. '-', '...', 'X' contam como ausentes."""
    soma = {}
    for item in lista[1:]:
        cd = str(item.get("D1C", "")).strip()
        if not cd:
            continue
        try:
            v = int(float(str(item.get("V", "")).strip()))
        except ValueError:
            continue
        soma[cd] = soma.get(cd, 0) + v
    return soma


def parse_sidra_renda(lista):
    """Tabela 10292 -> {cd7: {"ate_1sm": n, "ocupados": n}}. A categoria vem num dos campos D?C; ausentes contam 0."""
    out = {}
    for item in lista[1:]:
        cd = str(item.get("D1C", "")).strip()
        cats = {str(v).strip() for k, v in item.items() if k.startswith("D") and k.endswith("C")}
        if not cd:
            continue
        try:
            v = int(float(str(item.get("V", "")).strip()))
        except ValueError:
            continue
        reg = out.setdefault(cd, {"ate_1sm": 0, "ocupados": 0})
        if RENDA_TOTAL in cats:
            reg["ocupados"] += v
        elif cats & RENDA_ATE_1SM:
            reg["ate_1sm"] += v
    return out


def montar(codigos7, bf_mis, bpc_mis, pop60, renda=None):
    """Junta as fontes por código de 7 dígitos; omite o que não tiver dado."""
    mun = {}
    for cd in codigos7:
        reg = {}
        b = bf_mis.get(cd[:6])
        if b and b["familias"] > 0:
            reg["bf"] = {"familias": b["familias"], "valor": round(b["bf_valor"], 2)}
        c = bpc_mis.get(cd[:6])
        if c and c["bpc"] > 0:
            reg["bpc"] = {"total": c["bpc"], "idosos": c["idosos"], "pcd": c["pcd"],
                          "valor": round(c["bpc_valor"], 2)}
        p = pop60.get(cd, 0)
        if p > 0:
            reg["pop_60"] = p
        t = (renda or {}).get(cd)
        if t and t["ate_1sm"] > 0 and t["ocupados"] >= t["ate_1sm"]:
            reg["trab_1sm"] = {"ate_1sm": t["ate_1sm"], "ocupados": t["ocupados"]}
        if reg:
            mun[cd] = reg
    return mun


def formata_mes(m):
    return f"{m[:4]}-{m[4:]}"


# ---------------------------------------------------------------- execução
def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--offline", action="store_true", help="reprocessa só a partir do cache em data/social/")
    args = ap.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)

    indice = json.loads(INDICE.read_text(encoding="utf-8"))
    codigos7 = [c["cd"] for c in indice["cidades"]]

    cache_mes = {}

    def carregar(mes):
        if mes not in cache_mes:
            try:
                cache_mes[mes] = parse_misocial(com_cache(f"misocial_{mes}.csv", URL_MISOCIAL.format(mes=mes), args.offline))
            except RuntimeError as e:
                if args.offline:  # cache de outros meses pode não existir
                    cache_mes[mes] = None
                else:
                    raise
        return cache_mes[mes]

    def contar(campo):
        def f(mes):
            d = carregar(mes)
            return None if d is None else sum(1 for v in d.values() if v[campo] > 0)
        return f

    meses = meses_recentes(date.today())
    mes_bf = escolher_mes(meses, contar("familias"))
    mes_bpc = escolher_mes(meses, contar("bpc"))
    if not mes_bf or not mes_bpc:
        raise SystemExit(f"nenhum mês com >= {MIN_MUNICIPIOS} municípios (BF={mes_bf}, BPC={mes_bpc})")

    pop60 = {}
    for i, url in enumerate(URLS_SIDRA):
        for cd, v in parse_sidra(json.loads(com_cache(f"sidra_9514_{i + 1}.json", url, args.offline))).items():
            pop60[cd] = pop60.get(cd, 0) + v

    renda = parse_sidra_renda(json.loads(com_cache("sidra_10292.json", URL_SIDRA_RENDA, args.offline)))

    municipio = montar(codigos7, carregar(mes_bf), carregar(mes_bpc), pop60, renda)
    out = {"gerado": date.today().isoformat(), "fontes": FONTES,
           "ref": {"bolsa_familia": formata_mes(mes_bf), "bpc": formata_mes(mes_bpc)},
           "municipio": municipio}
    SAIDA.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")

    print(f"Referência: Bolsa Família {formata_mes(mes_bf)} · BPC {formata_mes(mes_bpc)}")
    print(f"Municípios no índice: {len(codigos7)} · com algum dado: {len(municipio)}")
    for k in ("bf", "bpc", "pop_60", "trab_1sm"):
        print(f"  {k}: {sum(1 for r in municipio.values() if k in r)}")
    print("Uberlândia (3170206):", json.dumps(municipio.get("3170206"), ensure_ascii=False))
    print(f"Gravado em {SAIDA}")


if __name__ == "__main__":
    main()
