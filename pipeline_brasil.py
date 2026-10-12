#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Pipeline nacional: votação presidencial por bairro × renda para TODAS as cidades.

Uma passada nos arquivos nacionais do TSE (2026 e 2022) + malha de setores do Censo 2022 por UF + renda do IBGE.

  pipeline_brasil.py [SE,MG]            dados_api/{UF}.json com, para cada bairro: votos Lula × Flávio Bolsonaro,
                                        abstenções, renda, faixa de renda no município e tendência 2022→2026;
                                        mais o índice de cidades (dados_api/indice.json).
  pipeline_brasil.py [SE,MG] --extras   NÃO regrava nada disso: gera só dados_api/extra/{UF}.json, totais.json e
                                        geo.json (brancos, nulos, demais candidatos e locais de votação por bairro;
                                        ver extras.py). Pula as passadas de 2022.

A lista de UFs (opcional, separada por vírgula) restringe a execução. Importar este módulo não faz nada:
a execução está em main(). Os dois modos escrevem em data/ só o cache da malha extraída e indice_cdmap.json
(idempotente: regrava os mesmos arquivos e chaves).
"""
import csv
import difflib
import json
import sys
import time
import zipfile
from collections import defaultdict, namedtuple
from dataclasses import dataclass, field
from pathlib import Path

import agrupamento
import extras
from comum import contar_grupo, norm, somar

ANO_N = "2026"   # eleição nova (linha principal)
ANO_V = "2022"   # eleição de referência (tendência)
UFES = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO ZZ".split()

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "data"
SITE = RAIZ / "dados_api"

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

# resultado de agregar() numa passada: linhas publicáveis + pertencimento {(mun, g): [chaves dos locais]}
Bloco = namedtuple("Bloco", "linhas membros")


@dataclass
class Contexto:
    renda_setor: dict
    renda_bairro: dict
    nivel_mun: dict = field(default_factory=dict)  # cd_mun -> "bairro" | "subdistrito" | "distrito" (agrupamento.nivel_municipio)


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


_T0 = time.time()


def t(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg} ({time.time()-_T0:.0f}s)", flush=True)


# ---------------------------------------------------------------- renda (nacional)
def carregar_renda():
    t("lendo renda por setor e por bairro (IBGE)")
    renda_setor, renda_bairro = {}, {}
    with open(DADOS / "renda_setores/Agregados_por_setores_renda_responsavel_BR.csv", encoding="latin-1") as f:
        for row in csv.DictReader(f, delimiter=";"):
            renda_setor[row["CD_SETOR"]] = num(row["V06004"])
    with open(DADOS / "renda_bairros/Agregados_por_bairros_renda_responsavel_BR.csv", encoding="latin-1") as f:
        for row in csv.DictReader(f, delimiter=";"):
            renda_bairro[row["CD_BAIRRO"]] = num(row["V06004"])
    return renda_setor, renda_bairro


# ---------------------------------------------------------------- votos (2 anos)
def passada_votos(ano, nomes=None):
    """(uf, município, zona, local) -> {NR_VOTAVEL: votos}. Com `nomes`, preenche NR_VOTAVEL -> NM_VOTAVEL."""
    t(f"votação presidencial {ano}: varrendo CSV nacional…")
    agg = defaultdict(lambda: defaultdict(int))
    with open(DADOS / f"votacao_secao_{ano}_BR.csv", encoding="latin-1") as f:
        r = csv.reader(f, delimiter=";", quotechar='"')
        header = next(r)
        i_uf, i_mun = header.index("SG_UF"), header.index("NM_MUNICIPIO")
        i_turno, i_cargo = header.index("NR_TURNO"), header.index("DS_CARGO")
        i_zona, i_local = header.index("NR_ZONA"), header.index("NR_LOCAL_VOTACAO")
        i_vot, i_qt = header.index("NR_VOTAVEL"), header.index("QT_VOTOS")
        i_nmv = header.index("NM_VOTAVEL")
        for row in r:
            if row[i_turno] == "1" and row[i_cargo].upper() == "PRESIDENTE":
                agg[(row[i_uf], norm(row[i_mun]), row[i_zona], row[i_local])][row[i_vot]] += int(row[i_qt] or 0)
                if nomes is not None and row[i_vot] not in nomes:
                    nomes[row[i_vot]] = row[i_nmv]
    # consolida por local
    locais_votos = defaultdict(dict)
    for (uf, mun, zona, local), v in agg.items():
        locais_votos[(uf, mun, zona, local)] = dict(v)
    del agg
    t(f"votação {ano}: {len(locais_votos):,} locais")
    return locais_votos


# ---------------------------------------------------------------- eleitorado
def passada_eleitorado(ano, ufes):
    """(uf, mun, zona, local) -> {lat, lng, bairro_tse, aptos, nome, end}"""
    t(f"eleitorado {ano}: extraindo locais…")
    locais = {}
    caminhos = []
    if ano == ANO_N:  # 2026: um CSV por UF
        for uf in ufes:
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
                if uf not in ufes:
                    continue
                k = (uf, norm(row["NM_MUNICIPIO"]), row["NR_ZONA"], row["NR_LOCAL_VOTACAO"])
                if k not in locais:
                    locais[k] = {
                        "lat": fl(row["NR_LATITUDE"]), "lng": fl(row["NR_LONGITUDE"]),
                        "bairro_tse": row["NM_BAIRRO"], "aptos": 0,
                        "nome": row["NM_LOCAL_VOTACAO"], "end": row["DS_ENDERECO"],
                    }
                try:
                    locais[k]["aptos"] += int(row["QT_ELEITOR_ELEICAO_FEDERAL"] or 0)
                except ValueError:
                    pass
    t(f"eleitorado {ano}: {len(locais):,} locais")
    return locais


# ---------------------------------------------------------------- agregação por grupo
def chave_grupo(attrs, uf, mun_cd, nivel_mun):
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


def agregar(uf, grupos_locais, votos, elei, cd_de, ctx):
    """grupos_locais: lista de (k_local, attrs_setor). cd_de converte nome normalizado do município no código IBGE.
    Devolve (linhas por grupo, membros): membros[(mun_cd, g)] = [chaves dos locais do grupo], na ordem de entrada."""
    membros = defaultdict(list)
    nomes_grupo, tse_nomes, rendas = {}, defaultdict(set), defaultdict(list)
    for k, attrs in grupos_locais:
        _, mun, _, _ = k
        mun_cd = cd_de(mun)
        g = chave_grupo(attrs, uf, mun_cd, ctx.nivel_mun)
        e = elei.get(k, {})
        membros[(mun_cd, g)].append(k)
        if attrs:
            nivel = ctx.nivel_mun.get(mun_cd, agrupamento.BAIRRO)
            if nivel == agrupamento.BAIRRO or attrs["cd_mun"] == mun_cd:
                nomes_grupo[(mun_cd, g)] = agrupamento.nome_grupo(
                    nivel, attrs["nm_bairro"], attrs["nm_sub"], attrs["nm_dist"])
            if e.get("bairro_tse"):
                tse_nomes[(mun_cd, g)].add(e["bairro_tse"])
            rs = ctx.renda_setor.get(attrs["cd_setor"])
            if rs:
                rendas[(mun_cd, g)].append(rs)
    out = []
    for (mun_cd, g), ks in membros.items():
        c = contar_grupo(ks, votos, elei)
        renda = ctx.renda_bairro.get(g) if g not in ("RURAL", "SEMBAIRRO") and not g.startswith(("S:", "D:")) else None
        if renda is None and rendas.get((mun_cd, g)):
            renda = sum(rendas[(mun_cd, g)]) / len(rendas[(mun_cd, g)])
        out.append({
            "mun": mun_cd, "g": g,
            "nome": nomes_grupo.get((mun_cd, g), ""),
            "tse": "|".join(sorted(tse_nomes.get((mun_cd, g), []))[:6]),
            "rural": 1 if g == "RURAL" else 0,
            "renda": round(renda) if renda else None,
            "lula": c["lula"], "flavio": c["flavio"], "validos": c["validos"],
            "aptos": c["aptos"], "abst": c["abst"],
        })
    return out, dict(membros)


# ---------------------------------------------------------------- malha de setores (por UF)
def ler_malha(uf, muns_com_local, ctx):
    """Extrai (cache em data/malha_setores/{UF}) e lê a malha da UF. Preenche ctx.nivel_mun dos municípios com
    local de votação. Devolve (geoms, attrs, cd_mun_por_nome): geometria e atributos de cada setor desses municípios."""
    import shapefile
    from shapely.geometry import shape
    zips = DADOS / f"{uf}_setores_CD2022.zip"
    dest = DADOS / "malha_setores" / uf
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zips) as z:
        z.extractall(dest)
    shp = next(dest.glob("*.shp"))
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
        ctx.nivel_mun[mcd] = agrupamento.nivel_municipio(lst)
    return geoms, attrs, cd_mun_por_nome


def resolver_municipios(uf, nomes_uf, cd_mun_por_nome):
    """Nome de município do TSE (normalizado) -> código IBGE da malha: igualdade, alias explícito ou similaridade."""
    resolvido = {}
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
    return resolvido


def gravar_cdmap(uf, cd_mun_por_nome):
    """Cache data/indice_cdmap.json ("UF|nome normalizado" -> código IBGE), idempotente."""
    cdmap = DADOS / "indice_cdmap.json"
    cache = json.loads(cdmap.read_text(encoding="utf-8")) if cdmap.exists() else {}
    for mnm, mcd in cd_mun_por_nome.items():
        cache[f"{uf}|{mnm}"] = mcd
    cdmap.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")


def varrer_uf(uf, passadas, elei_n, muns_com_local, ctx):
    """Cruza os locais da UF com a malha e agrega cada passada (ano, votos, elei, sufixo).
    Devolve {sufixo: Bloco}; vazio se a UF não tem malha ou setores."""
    from shapely.geometry import Point
    from shapely.strtree import STRtree
    t(f"== UF {uf}: malha de setores…")
    if not (DADOS / f"{uf}_setores_CD2022.zip").exists():
        print(f"  AVISO: {uf}_setores_CD2022.zip ausente, UF pulada")
        return {}
    geoms, attrs, cd_mun_por_nome = ler_malha(uf, muns_com_local, ctx)
    # nomes de município do TSE ausentes na malha: alias explícito + similaridade
    nomes_uf = sorted({k[1] for k in elei_n if k[0] == uf})
    resolvido = resolver_municipios(uf, nomes_uf, cd_mun_por_nome)
    gravar_cdmap(uf, cd_mun_por_nome)
    t(f"  {uf}: {len(geoms):,} setores de {len(cd_mun_por_nome)} municípios "
      f"({len(nomes_uf)} nomes do TSE, {len(resolvido)} resolvidos)")
    if not geoms:
        return {}
    tree = STRtree(geoms)

    def setor_de(lat, lng):
        if lat is None or lng is None:
            return None
        hits = tree.query(Point(lng, lat), predicate="intersects")
        return attrs[hits[0]] if len(hits) else None

    blocos = {}
    for ano, votos, elei, sufixo in passadas:
        ks = [k for k in elei if k[0] == uf]
        t(f"  {uf} {ano}: cruzando {len(ks):,} locais…")
        grupos = [(k, setor_de(elei[k]["lat"], elei[k]["lng"])) for k in ks]
        blocos[sufixo] = Bloco(*agregar(uf, grupos, votos, elei, lambda nm: resolvido.get(nm, nm), ctx))
    return blocos


def varrer(ufes, passadas, ctx):
    """{uf: {sufixo: Bloco}} das UFs com malha. A primeira passada é a de 2026 (define os municípios)."""
    elei_n = passadas[0][2]
    muns_com_local = {(uf, mun) for (uf, mun, z, l) in elei_n}
    resultado = {}
    for uf in ufes:
        if uf == "ZZ":
            continue  # exterior
        blocos = varrer_uf(uf, passadas, elei_n, muns_com_local, ctx)
        if blocos:
            resultado[uf] = blocos
    return resultado


def passada_2026(ufes):
    nomes = {}  # NR_VOTAVEL -> NM_VOTAVEL
    votos = passada_votos(ANO_N, nomes)
    return nomes, (ANO_N, votos, passada_eleitorado(ANO_N, ufes), "")


def passada_2022(ufes):
    return (ANO_V, passada_votos(ANO_V), passada_eleitorado(ANO_V, ufes), "_22")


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


def publicar(resultado, ctx):
    """dados_api/{UF}.json por UF + índice de cidades para a busca."""
    SITE.mkdir(parents=True, exist_ok=True)
    t("montando JSONs por UF")
    for uf, blocos in resultado.items():
        g26, g22 = blocos[""].linhas, blocos["_22"].linhas
        idx22 = {(r["mun"], r["g"]): r for r in g22}
        por_mun = defaultdict(list)
        for r in g26:
            por_mun[r["mun"]].append(r)
        muns, bairros = {}, []
        for mcd, grupos in por_mun.items():
            fs = faixas_do_mun(grupos)
            for r in grupos:
                v22 = idx22.get((r["mun"], r["g"]))
                a, b_, val = r["lula"], r["flavio"], r["validos"]
                item = {
                    "mun": r["mun"], "g": r["g"], "nome": r["nome"], "tse": r["tse"],
                    "rural": r["rural"], "renda": r["renda"], "faixa": fs.get((r["mun"], r["g"]), ""),
                    "lula": a, "flavio": b_, "validos": val,
                    "p_lula": pct(a, val), "p_flavio": pct(b_, val),
                    "aptos": r["aptos"], "abst": r["abst"],
                    "p_abst": pct(r["abst"], r["aptos"]),
                }
                if v22:
                    val22 = v22["validos"]
                    item["v22"] = {"lula": pct(v22["lula"], val22), "flavio": pct(v22["flavio"], val22),
                                   "validos": val22, "abst22": pct(v22["abst"], v22["aptos"]),
                                   "renda22": None}
                bairros.append(item)
            tot = somar(grupos, ("lula", "flavio", "validos", "aptos", "abst"))
            muns[mcd] = {
                "lula": tot["lula"], "flavio": tot["flavio"], "validos": tot["validos"],
                "p_lula": pct(tot["lula"], tot["validos"]), "p_flavio": pct(tot["flavio"], tot["validos"]),
                "aptos": tot["aptos"], "abst": tot["abst"], "p_abst": pct(tot["abst"], tot["aptos"]),
                "bairros": len(grupos),
                "unidade": ctx.nivel_mun.get(mcd, agrupamento.BAIRRO),
            }
        payload = {"uf": uf, "municipio": muns, "bairro": bairros}
        with open(SITE / f"{uf}.json", "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        t(f"  {uf}: {len(muns)} municípios, {len(bairros)} bairros -> {uf}.json")

    # índice de cidades para busca no site: {"v":2,"cidades":[{"nome","uf","cd"}]}, uma entrada por
    # código IBGE presente em dados_api/{UF}.json (sem perder homônimos de UFs diferentes).
    # Nomes oficiais (NM_MUN da malha) vêm de mapa_bairros.gravar_indice; só regrava se cobrir >= 5.500.
    t("índice de municípios para busca")
    import mapa_bairros
    idx = mapa_bairros.gravar_indice()
    t(f"fim: {len(idx['cidades']) if idx else 0} municípios indexados")


# ---------------------------------------------------------------- modos
def gerar_padrao(ufes, ctx):
    nomes, p26 = passada_2026(ufes)
    publicar(varrer(ufes, [p26, passada_2022(ufes)], ctx), ctx)


def gerar_extras(ufes, ctx):
    nomes, p26 = passada_2026(ufes)
    _, votos, elei, _ = p26
    resultado = varrer(ufes, [p26], ctx)
    t("gravando extras (dados_api/extra, totais.json, geo.json)")
    por_uf = {uf: extras.montar_uf(uf, b[""].linhas, b[""].membros, votos, elei, nomes) for uf, b in resultado.items()}
    extras.gravar_extras(SITE, por_uf, log=t)


def main(argv):
    """argv: [lista de UFs separada por vírgula] [--extras]"""
    global _T0
    _T0 = time.time()
    args = [a for a in argv if not a.startswith("--")]
    ufes = [u for u in UFES if u in args[0].split(",")] if args else list(UFES)
    ctx = Contexto(*carregar_renda())
    (gerar_extras if "--extras" in argv else gerar_padrao)(ufes, ctx)


if __name__ == "__main__":
    main(sys.argv[1:])
