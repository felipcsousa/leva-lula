#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Feitos da União por município (e por bairro, quando houver coordenadas).

Fontes (Tesouro Transparente, dados abertos públicos):
  - Investimentos Públicos da União, lançamentos por município/função (2022–2026)
  - Emendas Parlamentares pagas por município (Código IBGE, 2022–2026)

Limpa, agrega, gera argumentos em pt-BR cidadão e grava dados_api/feitos.json,
que o servidor do Leva Lula injeta nas respostas de CEP/município.

Obras geolocalizadas (bairro a bairro): se existir data/federal/obras-geolocalizadas.csv
(cd_municipio;latitude;longitude;valor;descricao;fonte), elas são cruzadas com a malha
de setores (STRtree) e anexadas ao bairro de cada obra. O dataset federal com
coordenadas (obras do PAC / transferências especiais) esteve fora do ar na data desta
geração; a coluna de entrada está pronta para quando voltar.
"""
import csv
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "data" / "federal"
SAIDA = RAIZ / "dados_api" / "feitos.json"
ANOS = (2022, 2023, 2024, 2025, 2026)


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().upper()


def br_float(s):
    """'1.024.768,40 ' ou '243750' -> float"""
    if s is None:
        return 0.0
    s = str(s).strip()
    if not s:
        return 0.0
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def chave_mun(uf, nome):
    return f"{uf}|{norm(nome)}"


# ---------------------------------------------------------------- mapeamento nome -> código IBGE
cdmap = json.loads((RAIZ / "data" / "indice_cdmap.json").read_text(encoding="utf-8"))
# indice_cdmap guarda { "UF|NOMENORM": cd_mun } (nomes da MALHA IBGE)
# o Tesouro usa nomes do TSE às vezes divergentes; reutiliza os alias do pipeline
ALIAS = {
    ("RN", "ASSU"): "ACU", ("RN", "BOA SAUDE"): "JANUARIO CICCO",
    ("PA", "ELDORADO DOS CARAJAS"): "ELDORADO DO CARAJAS",
    ("GO", "BOM JESUS"): "BOM JESUS DE GOIAS",
    ("MT", "SANTO ANTONIO DO LEVERGER"): "SANTO ANTONIO DE LEVERGER",
    ("RO", "ESPIGAO DO OESTE"): "ESPIGAO D OESTE", ("RO", "ALVORADA DO OESTE"): "ALVORADA D OESTE",
    ("SE", "AMPARO DE SAO FRANCISCO"): "AMPARO DO SAO FRANCISCO",
    ("BA", "UNA"): "UNAS", ("PR", "MUNHOZ DE MELLO"): "MUNHOZ DE MELO",
    ("RN", "AREZ"): "ARES", ("MG", "BARAO DE MONTE ALTO"): "BARAO DO MONTE ALTO",
    ("MG", "DONA EUSEBIA"): "DONA EUZEBIA", ("MG", "SAO THOME DAS LETRAS"): "SAO TOME DAS LETRAS",
    ("SP", "SAO LUIS DO PARAITINGA"): "SAO LUIZ DO PARAITINGA",
}


def cd_ibge_de(uf, nome_tesouro):
    n = norm(nome_tesouro)
    cd = cdmap.get(f"{uf}|{ALIAS.get((uf, n), n)}")
    return cd


# ---------------------------------------------------------------- 1) emendas parlamentares
print("== emendas parlamentares (pagas por município, 2022–2026)")
em = defaultdict(lambda: defaultdict(float))     # cd7 -> ano -> valor
em_esp = defaultdict(float)                      # cd7 -> valor em transferências especiais
em_qtd = defaultdict(int)
with open(DADOS / "emendas-parlamentares.csv", encoding="latin-1", newline="") as f:
    r = csv.DictReader(f, delimiter=";")
    for row in r:
        try:
            ano = int(row["Ano"])
        except (ValueError, TypeError):
            continue
        if ano not in ANOS:
            continue
        cd = (row.get("Código IBGE") or "").strip()
        if len(cd) != 7:
            continue
        v = br_float(row.get("Valor"))
        em[cd][ano] += v
        em_qtd[cd] += 1
        if (row.get("Transferência Especial") or "").strip().lower() == "sim":
            em_esp[cd] += v
print(f"  municípios com emendas no período: {len(em):,}")

# ---------------------------------------------------------------- 2) investimentos da União
print("== investimentos da União (lançamentos por município/função, 2022–2026)")
inv = defaultdict(lambda: defaultdict(float))    # cd7 -> ano -> valor
inv_funcao = defaultdict(lambda: defaultdict(float))  # cd7 -> função -> valor
funcao_nome_cache = {}


def linhas_csv(path):
    with open(path, encoding="latin-1", newline="") as f:
        r = csv.reader(f, delimiter=";")
        header = next(r)
        yield header, r


def processa_linhas(header, rows, uf_idx, mun_idx, funcao_idx, val_idx):
    n = 0
    for row in rows:
        try:
            ano = int(row[0])
        except (ValueError, IndexError):
            continue
        if ano not in ANOS:
            continue
        uf = (row[uf_idx] or "").strip()
        nome = (row[mun_idx] or "").strip()
        if not nome or nome.upper() == "NAO IDENTIFICADO":
            continue
        cd = cd_ibge_de(uf, nome)
        if not cd:
            continue
        v = br_float(row[val_idx])
        inv[cd][ano] += v
        fn = (row[funcao_idx] or "").strip().title()
        if fn:
            inv_funcao[cd][fn] += v
        n += 1
    return n


for ano, arquivo in ((2022, "investimentos-2022.csv"), (2023, "investimentos-2023.csv"), (2024, "investimentos-2024.csv")):
    p = DADOS / arquivo
    if not p.exists():
        continue
    f = open(p, encoding="latin-1", newline="")
    r = csv.reader(f, delimiter=";")
    header = next(r)

    def acha(opcoes):
        for o in opcoes:
            if o in header:
                return header.index(o)
        raise ValueError(f"{arquivo}: nenhuma coluna {opcoes}")

    i_uf = acha(["UF PT", "uf"])
    i_mun = acha(["Município PT", "municipio"])
    i_fun = acha(["Função Governo", "funcao_desc"]) + (1 if "Função Governo" in header else 0)
    i_val = acha(["Movim. Líquido - R$ (Item Informação)", "movimento_liquido_reais"])
    n = processa_linhas(header, r, i_uf, i_mun, i_fun, i_val)
    f.close()
    print(f"  {arquivo}: {n:,} lançamentos úteis")

import openpyxl
for ano, arquivo in ((2025, "investimentos-2025.xlsx"), (2026, "investimentos-2026.xlsx")):
    p = DADOS / arquivo
    if not p.exists():
        continue
    wb = openpyxl.load_workbook(p, read_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    header = [str(c) if c is not None else "" for c in next(it)]
    i_mun = header.index("Município PT")
    i_uf = header.index("UF PT")
    i_fun = header.index("Função Governo") + 1
    i_val = header.index("Movim. Líquido - R$ (Item Informação)")
    n = 0
    buf_uf, buf_mun, buf_fun, buf_val, buf_ano = [], [], [], [], []
    for row in it:
        try:
            ano_l = int(row[0])
        except (ValueError, TypeError, IndexError):
            continue
        if ano_l not in ANOS:
            continue
        buf_uf.append(str(row[i_uf] or "").strip())
        buf_mun.append(str(row[i_mun] or "").strip())
        buf_fun.append(str(row[i_fun] or "").strip())
        buf_val.append(row[i_val])
        buf_ano.append(ano_l)
        n += 1
        if len(buf_uf) >= 20000:
            for uf, mun, fn, v, a in zip(buf_uf, buf_mun, buf_fun, buf_val, buf_ano):
                cd = cd_ibge_de(uf, mun)
                if cd and mun.upper() != "NAO IDENTIFICADO":
                    inv[cd][a] += br_float(v)
                    fn_t = fn.title()
                    if fn_t:
                        inv_funcao[cd][fn_t] += br_float(v)
            buf_uf, buf_mun, buf_fun, buf_val, buf_ano = [], [], [], [], []
    for uf, mun, fn, v, a in zip(buf_uf, buf_mun, buf_fun, buf_val, buf_ano):
        cd = cd_ibge_de(uf, mun)
        if cd and mun.upper() != "NAO IDENTIFICADO":
            inv[cd][a] += br_float(v)
            fn_t = fn.title()
            if fn_t:
                inv_funcao[cd][fn_t] += br_float(v)
    wb.close()
    print(f"  {arquivo}: {n:,} lançamentos")

# ---------------------------------------------------------------- 3) obras geolocalizadas (opcional)
obras_bairro = defaultdict(list)
obras_path = DADOS / "obras-geolocalizadas.csv"
if obras_path.exists():
    print("== obras geolocalizadas: cruzando com a malha de setores")
    import shapefile
    from shapely.geometry import Point, shape
    from shapely.strtree import STRtree

    por_uf = defaultdict(list)
    with open(obras_path, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f, delimiter=";"):
            por_uf[row["uf"]].append(row)

    def norm_n(s):
        return norm(s)

    for uf, obras in por_uf.items():
        shp_dir = RAIZ / "data" / "malha_setores" / uf
        shps = list(shp_dir.glob("*.shp"))
        if not shps:
            continue
        sf = shapefile.Reader(str(shps[0])[:-4], encoding="utf-8")
        campos = [c[0] for c in sf.fields[1:]]
        i_mun, i_set, i_bcd, i_bnm = (campos.index(x) for x in ("CD_MUN", "CD_SETOR", "CD_BAIRRO", "NM_BAIRRO"))
        geoms, attrs = [], []
        for sr in sf.iterShapeRecords():
            rec = sr.record
            geoms.append(shape(sr.shape.__geo_interface__))
            attrs.append((str(rec[i_mun]), str(rec[i_set]), str(rec[i_bcd]), str(rec[i_bnm])))
        sf.close()
        tree = STRtree(geoms)
        for o in obras:
            try:
                pt = Point(float(o["longitude"]), float(o["latitude"]))
            except (TypeError, ValueError):
                continue
            hits = tree.query(pt, predicate="intersects")
            if not len(hits):
                continue
            mcd, cset, cbair, nbair = attrs[hits[0]]
            obras_bairro[mcd].append({
                "bairro": nbair or (o.get("bairro_tse") or ""),
                "cd_bairro": cbair, "cd_setor": cset,
                "valor": br_float(o.get("valor")), "descricao": o.get("descricao", ""),
                "fonte": o.get("fonte", ""),
            })
        del tree, geoms, attrs
        print(f"  {uf}: {len(obras)} obras cruzadas")
else:
    print("== obras geolocalizadas: arquivo ausente (data/federal/obras-geolocalizadas.csv) — pulado")

# ---------------------------------------------------------------- 4) argumentos + feitos.json
def mil(o):
    return f"R$ {o/1e6:,.0f} milhões".replace(",", ".")


def fmt_r(o):
    if o >= 1e6:
        return mil(o)
    if o >= 1e3:
        return f"R$ {o/1e3:,.0f} mil".replace(",", ".")
    return f"R$ {o:,.0f}".replace(",", ".")


FUNCOES_DE_FORA = {"Encargos Especiais", "Judiciária", "Legislativa", "Defesa Nacional",
                   "Relações Exteriores", "Comércio E Serviços", "Previdência Social"}

FUNCAO_CIDADAO = {
    "Saúde": "saúde", "Educação": "educação", "Transportes": "transporte e estradas",
    "Assistência Social": "assistência social", "Saneamento": "saneamento",
    "Urbanismo": "obra e cidade", "Habitação": "moradia", "Segurança Pública": "segurança",
    "Desporto e Lazer": "esporte e lazer", "Cultura": "cultura",
}

feitos = {"gerado": __import__("time").strftime("%d/%m/%Y"), "fonte": "Tesouro Transparente (STN)",
          "periodo": "2022–2026", "municipio": {}}
todos = sorted(set(em) | set(inv))
for cd in todos:
    e_ano = em.get(cd, {})
    e_tot = sum(e_ano.values())
    i_ano = inv.get(cd, {})
    i_tot = sum(i_ano.values())
    funcoes = [(f, v) for f, v in sorted(inv_funcao.get(cd, {}).items(), key=lambda x: -x[1])
               if f not in FUNCOES_DE_FORA][:3]
    args = []
    if i_tot > 0:
        anos_inv = ", ".join(f"{a}: {fmt_r(v)}" for a, v in sorted(i_ano.items()) if v > 0)
        detalhe = ""
        if funcoes:
            tops = ", ".join(f"{FUNCAO_CIDADAO.get(f, f.lower())} ({fmt_r(v)})" for f, v in funcoes)
            detalhe = f" Onde mais entrou: {tops}."
        args.append(f"Investimentos da União na cidade somam {fmt_r(i_tot)} entre 2022 e 2026.{detalhe} Ano a ano: {anos_inv}.")
    if e_tot > 0:
        esp = em_esp.get(cd, 0)
        extra = f" — incluindo {fmt_r(esp)} de emendas especiais (as chamadas emendas do Novo PAC)" if esp > 0 else ""
        args.append(f"Emendas parlamentares pagas na cidade desde 2022: {fmt_r(e_tot)}{extra}. "
                    f"São recursos que saem do orçamento do Congresso e viram obra e serviço na cidade.")
    feitos["municipio"][cd] = {
        "emendas": {"por_ano": {str(a): round(v, 2) for a, v in sorted(e_ano.items())},
                    "total_2022_2026": round(e_tot, 2), "transf_especiais": round(em_esp.get(cd, 0), 2),
                    "qtd_pagamentos": em_qtd.get(cd, 0)},
        "investimentos": {"por_ano": {str(a): round(v, 2) for a, v in sorted(i_ano.items())},
                          "total_2022_2026": round(i_tot, 2),
                          "top_funcoes": {f: round(v, 2) for f, v in funcoes}},
        "argumentos": args,
        "obras_bairro": sorted(obras_bairro.get(cd, []), key=lambda o: -o["valor"])[:40],
    }
n_obras_b = sum(len(v["obras_bairro"]) for v in feitos["municipio"].values())
SAIDA.write_text(json.dumps(feitos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"== feitos.json: {len(feitos['municipio']):,} municípios | {n_obras_b:,} obras em bairros | {SAIDA}")
