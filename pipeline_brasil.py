#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Pipeline nacional: votação presidencial por bairro × renda para TODAS as cidades.

Uma passada nos arquivos nacionais do TSE (2026 e 2022) + malha de setores do
Censo 2022 por UF + renda do IBGE. Gera site/data/{uf}.js com, para cada bairro:
votos Lula × Flávio Bolsonaro, abstenções, renda, faixa de renda no município e
tendência 2022→2026.
"""
import csv
import json
import re
import sys
import time
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

import agrupamento

ANO_N = "2026"   # eleição nova (linha principal)
ANO_V = "2022"   # eleição de referência (tendência)
UFES = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO ZZ".split()
if len(sys.argv) > 1:  # uso: pipeline_brasil.py SE,MG  (testa só algumas UFs)
    UFES = [u for u in UFES if u in sys.argv[1].split(",")]

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "data"
SITE = RAIZ / "dados_api"

A, B = "13", "22"  # Lula, Flávio Bolsonaro


def norm(s):
    if not s:
        return ""
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("'", " ").replace("-", " ").replace("_", " ")
    return re.sub(r"\s+", " ", s).strip().upper()


# divergências de grafia/renomeação TSE × IBGE que a similaridade não resolve
# (chave: (UF, nome TSE normalizado) -> nome na malha IBGE normalizado)
ALIAS_MUN = {
    ("RN", "ASSU"): "ACU",                              # Açu
    ("RN", "BOA SAUDE"): "JANUARIO CICCO",              # IBGE ainda usa o nome antigo
    ("PA", "ELDORADO DOS CARAJAS"): "ELDORADO DO CARAJAS",
    ("GO", "BOM JESUS"): "BOM JESUS DE GOIAS",
    ("MT", "SANTO ANTONIO DO LEVERGER"): "SANTO ANTONIO DE LEVERGER",
    ("RO", "ESPIGAO DO OESTE"): "ESPIGAO D OESTE",      # Espigão d'Oeste
    ("RO", "ALVORADA DO OESTE"): "ALVORADA D OESTE",    # Alvorada d'Oeste
    ("SE", "AMPARO DE SAO FRANCISCO"): "AMPARO DO SAO FRANCISCO",
    ("BA", "UNA"): "UNAS",                              # renomeado para Unas
    ("PR", "MUNHOZ DE MELLO"): "MUNHOZ DE MELO",
    ("RN", "AREZ"): "ARES",                             # Arês
}


def fl(s):
    if s is None or s == "":
        return None
    s = s.strip().replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def num(s):
    if s is None or s == "":
        return None
    s = s.strip()
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def t(modulo, msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg} ({time.time()-t0:.0f}s)", flush=True)


t0 = time.time()

# ---------------------------------------------------------------- renda (nacional)
t(0, "lendo renda por setor e por bairro (IBGE)")
renda_setor = {}
with open(DADOS / "renda_setores/Agregados_por_setores_renda_responsavel_BR.csv", encoding="latin-1") as f:
    for row in csv.DictReader(f, delimiter=";"):
        renda_setor[row["CD_SETOR"]] = num(row["V06004"])
renda_bairro = {}
with open(DADOS / "renda_bairros/Agregados_por_bairros_renda_responsavel_BR.csv", encoding="latin-1") as f:
    for row in csv.DictReader(f, delimiter=";"):
        renda_bairro[row["CD_BAIRRO"]] = num(row["V06004"])

# ---------------------------------------------------------------- votos (2 anos)
def passada_votos(ano):
    t(0, f"votação presidencial {ano}: varrendo CSV nacional…")
    agg = defaultdict(lambda: defaultdict(int))
    with open(DADOS / f"votacao_secao_{ano}_BR.csv", encoding="latin-1") as f:
        r = csv.reader(f, delimiter=";", quotechar='"')
        header = next(r)
        i_uf, i_mun = header.index("SG_UF"), header.index("NM_MUNICIPIO")
        i_turno, i_cargo = header.index("NR_TURNO"), header.index("DS_CARGO")
        i_zona, i_local = header.index("NR_ZONA"), header.index("NR_LOCAL_VOTACAO")
        i_vot, i_qt = header.index("NR_VOTAVEL"), header.index("QT_VOTOS")
        for row in r:
            if row[i_turno] == "1" and row[i_cargo].upper() == "PRESIDENTE":
                agg[(row[i_uf], norm(row[i_mun]), row[i_zona], row[i_local])][row[i_vot]] += int(row[i_qt] or 0)
    # consolida por local
    locais_votos = defaultdict(dict)
    for (uf, mun, zona, local), v in agg.items():
        locais_votos[(uf, mun, zona, local)] = dict(v)
    del agg
    t(0, f"votação {ano}: {len(locais_votos):,} locais")
    return locais_votos


# ---------------------------------------------------------------- eleitorado
def passada_eleitorado(ano):
    """(uf, mun, zona, local) -> {lat, lng, bairro_tse, aptos}"""
    t(0, f"eleitorado {ano}: extraindo locais…")
    locais = {}
    caminhos = []
    if ano == ANO_N:  # 2026: um CSV por UF
        for uf in UFES:
            p = DADOS / f"eleitorado_local_votacao_{ano}_{uf}.csv"
            if p.exists():
                caminhos.append((uf, p))
    else:  # 2022: um CSV nacional
        caminhos.append(("", DADOS / f"eleitorado_local_votacao_{ano}.csv"))
    for uf_dir, p in caminhos:
        with open(p, encoding="latin-1") as f:
            for row in csv.DictReader(f, delimiter=";"):
                if row["NR_TURNO"] != "1" or row["CD_TIPO_SECAO_AGREGADA"] != "1":
                    continue
                uf = row["SG_UF"]
                if uf not in UFES:
                    continue
                k = (uf, norm(row["NM_MUNICIPIO"]), row["NR_ZONA"], row["NR_LOCAL_VOTACAO"])
                if k not in locais:
                    locais[k] = {
                        "lat": fl(row["NR_LATITUDE"]), "lng": fl(row["NR_LONGITUDE"]),
                        "bairro_tse": row["NM_BAIRRO"], "aptos": 0,
                    }
                try:
                    locais[k]["aptos"] += int(row["QT_ELEITOR_ELEICAO_FEDERAL"] or 0)
                except ValueError:
                    pass
    t(0, f"eleitorado {ano}: {len(locais):,} locais")
    return locais


votos_n = passada_votos(ANO_N)
votos_v = passada_votos(ANO_V)
elei_n = passada_eleitorado(ANO_N)
elei_v = passada_eleitorado(ANO_V)

# municípios que aparecem (para limitar leitura da malha)
muns_com_local = {(uf, mun) for (uf, mun, z, l) in elei_n}

# ---------------------------------------------------------------- saída parcial
SITE.mkdir(parents=True, exist_ok=True)
resultado = {}  # uf -> {"municipio": {...}, "bairro": [...]}

nivel_mun = {}  # cd_mun -> "bairro" | "subdistrito" | "distrito" (agrupamento.nivel_municipio)


def chave_grupo(attrs, uf, mun_cd):
    """Chave do grupo de um local. O nível é o do município DO LOCAL (mun_cd). Se a coordenada do TSE cai
    num setor de outro município (erro pontual), nos níveis distrito/subdistrito o local vai para SEMBAIRRO
    em vez de criar um grupo com a unidade do município vizinho; no nível bairro vale a regra de sempre."""
    if not attrs:
        return "SEMBAIRRO"
    nivel = nivel_mun.get(mun_cd, agrupamento.BAIRRO)
    if nivel != agrupamento.BAIRRO and attrs["cd_mun"] != mun_cd:
        return "SEMBAIRRO"
    return agrupamento.chave_grupo(nivel, attrs["cd_bairro"], attrs["cd_sub"], attrs["cd_dist"],
                                   attrs["rural"], uf)


def agregar(uf, grupos_locais, votos, elei, cd_de):
    """grupos_locais: lista de (k_local, attrs_setor). Devolve agregado por grupo.
    cd_de converte nome normalizado do município no código IBGE."""
    por_grupo = defaultdict(lambda: defaultdict(int))
    nomes_grupo, tse_nomes, rendas = {}, defaultdict(set), defaultdict(list)
    for k, attrs in grupos_locais:
        _, mun, _, _ = k
        mun_cd = cd_de(mun)
        g = chave_grupo(attrs, uf, mun_cd)
        v = votos.get(k, {})
        e = elei.get(k, {})
        pg = por_grupo[(mun_cd, g)]
        pg["a"] += v.get(A, 0); pg["b"] += v.get(B, 0)
        pg["val"] += sum(q for vot, q in v.items() if vot not in ("95", "96"))
        pg["br"] += v.get("96", 0); pg["nu"] += v.get("95", 0)
        pg["aptos"] += e.get("aptos", 0)
        pg["comp"] += sum(v.values())
        if attrs:
            nivel = nivel_mun.get(mun_cd, agrupamento.BAIRRO)
            if nivel == agrupamento.BAIRRO or attrs["cd_mun"] == mun_cd:
                nomes_grupo[(mun_cd, g)] = agrupamento.nome_grupo(
                    nivel, attrs["nm_bairro"], attrs["nm_sub"], attrs["nm_dist"])
            if e.get("bairro_tse"):
                tse_nomes[(mun_cd, g)].add(e["bairro_tse"])
            rs = renda_setor.get(attrs["cd_setor"])
            if rs:
                rendas[(mun_cd, g)].append(rs)
    out = []
    for (mun_cd, g), pg in por_grupo.items():
        renda = renda_bairro.get(g) if g not in ("RURAL", "SEMBAIRRO") and not g.startswith(("S:", "D:")) else None
        if renda is None and rendas.get((mun_cd, g)):
            renda = sum(rendas[(mun_cd, g)]) / len(rendas[(mun_cd, g)])
        abst = max(pg["aptos"] - pg["comp"], 0)
        out.append({
            "mun": mun_cd, "g": g,
            "nome": nomes_grupo.get((mun_cd, g), ""),
            "tse": "|".join(sorted(tse_nomes.get((mun_cd, g), []))[:6]),
            "rural": 1 if g == "RURAL" else 0,
            "renda": round(renda) if renda else None,
            "a": pg["a"], "b": pg["b"], "val": pg["val"],
            "aptos": pg["aptos"], "abst": abst,
        })
    return out


for uf in UFES:
    if uf == "ZZ":
        continue  # exterior
    t(0, f"== UF {uf}: malha de setores…")
    zips = DADOS / f"{uf}_setores_CD2022.zip"
    if not zips.exists():
        print(f"  AVISO: {zips.name} ausente, UF pulada"); continue
    dest = DADOS / "malha_setores" / uf
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zips) as z:
        z.extractall(dest)
    shp = next(dest.glob("*.shp"))
    import shapefile
    from shapely.geometry import shape, Point
    from shapely.strtree import STRtree
    try:
        sf = shapefile.Reader(str(shp)[:-4], encoding="utf-8")
    except UnicodeDecodeError:
        sf = shapefile.Reader(str(shp)[:-4], encoding="latin-1")
    campos = [c[0] for c in sf.fields[1:]]
    i_mun_cd, i_mun_nm = campos.index("CD_MUN"), campos.index("NM_MUN")
    i_set, i_sit = campos.index("CD_SETOR"), campos.index("SITUACAO")
    i_bcd, i_bnm = campos.index("CD_BAIRRO"), campos.index("NM_BAIRRO")
    i_scd, i_snm = campos.index("CD_SUBDIST"), campos.index("NM_SUBDIST")
    i_dcd, i_dnm = campos.index("CD_DIST"), campos.index("NM_DIST")
    cd_mun_por_nome = {}
    geoms, attrs = [], []
    unidades_mun = defaultdict(list)  # cd_mun -> (cd_bairro, cd_sub, cd_dist) de todos os setores
    for sr in sf.iterShapeRecords():
        rec = sr.record
        mcd, mnm = rec[i_mun_cd], rec[i_mun_nm]
        cd_mun_por_nome[norm(mnm)] = mcd
        if (uf, norm(mnm)) in muns_com_local:
            unidades_mun[mcd].append((rec[i_bcd], rec[i_scd], rec[i_dcd]))
            g = shape(sr.shape.__geo_interface__)
            if g.is_empty:
                continue
            geoms.append(g)
            attrs.append({"cd_setor": rec[i_set], "cd_bairro": rec[i_bcd],
                          "nm_bairro": rec[i_bnm], "rural": rec[i_sit] != "Urbana",
                          "cd_sub": rec[i_scd], "nm_sub": rec[i_snm],
                          "cd_mun": mcd, "cd_dist": rec[i_dcd], "nm_dist": rec[i_dnm]})
    sf.close()
    for mcd, lst in unidades_mun.items():
        nivel_mun[mcd] = agrupamento.nivel_municipio(lst)
    del unidades_mun

    # nomes de município do TSE ausentes na malha: alias explícito + similaridade
    nomes_uf = sorted({k[1] for k in elei_n if k[0] == uf})
    resolvido = {}
    import difflib
    for nm_tse in nomes_uf:
        alvo = ALIAS_MUN.get((uf, nm_tse), nm_tse)
        if alvo in cd_mun_por_nome:
            resolvido[nm_tse] = cd_mun_por_nome[alvo]
            continue
        cand = difflib.get_close_matches(alvo, list(cd_mun_por_nome), n=1, cutoff=0.75)
        if cand:
            resolvido[nm_tse] = cd_mun_por_nome[cand[0]]
            print(f"  [nome] {uf}: '{nm_tse}' (TSE) ≈ '{cand[0]}' (IBGE) por similaridade")
        else:
            print(f"  [nome] {uf}: '{nm_tse}' (TSE) sem correspondência na malha (município novo?)")

    cdmap = DADOS / "indice_cdmap.json"
    cache = json.loads(cdmap.read_text(encoding="utf-8")) if cdmap.exists() else {}
    for mnm, mcd in cd_mun_por_nome.items():
        cache[f"{uf}|{mnm}"] = mcd
    cdmap.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    t(0, f"  {uf}: {len(geoms):,} setores de {len(cd_mun_por_nome)} municípios "
         f"({len(nomes_uf)} nomes do TSE, {len(resolvido)} resolvidos)")
    if not geoms:
        continue
    tree = STRtree(geoms)

    def setor_de(lat, lng):
        if lat is None or lng is None:
            return None
        hits = tree.query(Point(lng, lat), predicate="intersects")
        return attrs[hits[0]] if len(hits) else None

    for ano, votos, elei, sufixo in ((ANO_N, votos_n, elei_n, ""), (ANO_V, votos_v, elei_v, "_22")):
        ks = [k for k in elei if k[0] == uf]
        t(0, f"  {uf} {ano}: cruzando {len(ks):,} locais…")
        grupos = [(k, setor_de(k_e["lat"], k_e["lng"])) for k, k_e in ((k, elei[k]) for k in ks)]
        linhas = agregar(uf, grupos, votos, elei, lambda nm: resolvido.get(nm, nm))
        resultado.setdefault(uf, {}).setdefault(sufixo, []).extend(linhas)
    del tree, geoms, attrs

# ---------------------------------------------------------------- faixa de renda + montagem final
def pct(x, tot):
    return round(100 * x / tot, 1) if tot else None


def faixas_do_mun(grupos):
    com_renda = sorted([g for g in grupos if g["renda"]], key=lambda g: g["renda"])
    if len(com_renda) < 3:
        return {}
    fs = {}
    n = len(com_renda)
    for i, g in enumerate(com_renda):
        fs[(g["mun"], g["g"])] = "BAIXA" if i < n / 3 else "MEDIA" if i < 2 * n / 3 else "ALTA"
    return fs


t(0, "montando JSONs por UF")
for uf, blocos in resultado.items():
    g26, g22 = blocos.get(""), blocos.get("_22")
    idx22 = {(r["mun"], r["g"]): r for r in g22}
    por_mun = defaultdict(list)
    for r in g26:
        por_mun[r["mun"]].append(r)
    muns, bairros = {}, []
    for mcd, grupos in por_mun.items():
        fs = faixas_do_mun(grupos)
        for r in grupos:
            v22 = idx22.get((r["mun"], r["g"]))
            a, b_, val = r["a"], r["b"], r["val"]
            item = {
                "mun": r["mun"], "g": r["g"], "nome": r["nome"], "tse": r["tse"],
                "rural": r["rural"], "renda": r["renda"], "faixa": fs.get((r["mun"], r["g"]), ""),
                "lula": a, "flavio": b_, "validos": val,
                "p_lula": pct(a, val), "p_flavio": pct(b_, val),
                "aptos": r["aptos"], "abst": r["abst"],
                "p_abst": pct(r["abst"], r["aptos"]),
            }
            if v22:
                val22 = v22["val"]
                item["v22"] = {"lula": pct(v22["a"], val22), "flavio": pct(v22["b"], val22),
                               "validos": val22, "abst22": pct(v22["abst"], v22["aptos"]),
                               "renda22": None}
            bairros.append(item)
        tot = defaultdict(int)
        for r in grupos:
            for c in ("a", "b", "val", "aptos", "abst"):
                tot[c] += r[c]
        muns[mcd] = {
            "lula": tot["a"], "flavio": tot["b"], "validos": tot["val"],
            "p_lula": pct(tot["a"], tot["val"]), "p_flavio": pct(tot["b"], tot["val"]),
            "aptos": tot["aptos"], "abst": tot["abst"], "p_abst": pct(tot["abst"], tot["aptos"]),
            "bairros": len(grupos),
            "unidade": nivel_mun.get(mcd, agrupamento.BAIRRO),
        }
    payload = {"uf": uf, "municipio": muns, "bairro": bairros}
    with open(SITE / f"{uf}.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    t(0, f"  {uf}: {len(muns)} municípios, {len(bairros)} bairros -> {uf}.json")

# índice de cidades para busca no site: {"v":2,"cidades":[{"nome","uf","cd"}]}, uma entrada por
# código IBGE presente em dados_api/{UF}.json (sem perder homônimos de UFs diferentes).
# Nomes oficiais (NM_MUN da malha) vêm de mapa_bairros.gravar_indice; só regrava se cobrir >= 5.500.
t(0, "índice de municípios para busca")
import mapa_bairros
_idx = mapa_bairros.gravar_indice()
t(0, f"fim: {len(_idx['cidades']) if _idx else 0} municípios indexados")
