#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Contornos dos grupos de bairro, já projetados e simplificados, prontos para <path> SVG.

Uso:
  ./.venv/bin/python mapa_bairros.py                 # todas as UFs
  ./.venv/bin/python mapa_bairros.py MG SP           # só algumas UFs
  ./.venv/bin/python mapa_bairros.py -j 4            # 4 processos em paralelo
  ./.venv/bin/python mapa_bairros.py --tol 2.0       # tolerância de simplificação (unid. de 0..1000)
  ./.venv/bin/python mapa_bairros.py --indice        # só regrava dados_api/indice.json

Entrada : dados_api/{UF}.json (agregados) + data/malha_setores/{UF}/*.shp (Censo 2022)
Saída   : dados_api/mapa/{UF}.json  ->  {cd_ibge7: {"w","h","g":{g:{"d":PATH,"c":[x,y],("n":nome)}}}}
          dados_api/indice.json     ->  {"v":2,"cidades":[{"nome","uf","cd","aptos"}, ...]}

A chave de grupo `g` segue EXATAMENTE a regra de agrupamento.py (a mesma do pipeline_brasil.py).
"""
import argparse
import json
import os
import sys
import time
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

import agrupamento

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "data"
API = RAIZ / "dados_api"
SAIDA = API / "mapa"
UFES = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split()

ESPECIAIS = agrupamento.ESPECIAIS
LADO = 1000          # max(largura, altura) do quadro
MARGEM = 0.08        # expansão do quadro em cada lado
AREA_MIN = 6         # unidades² (descarta partes menores)
TOL_PADRAO = 1.5
MIN_INDICE = 5500    # só regrava indice.json se cobrir pelo menos isto

CAMPOS = ["CD_MUN", "NM_MUN", "CD_SETOR", "SITUACAO", "CD_BAIRRO", "NM_BAIRRO", "CD_SUBDIST", "NM_SUBDIST",
          "CD_DIST", "NM_DIST"]


def log(msg):
    print(msg, flush=True)


def gravar_json(caminho, obj):
    caminho = Path(caminho)
    caminho.parent.mkdir(parents=True, exist_ok=True)
    tmp = caminho.with_suffix(caminho.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, caminho)


# ------------------------------------------------------------------ malha
def abrir_malha(uf, campos=CAMPOS):
    """Abre o shapefile da UF (extrai do zip se preciso) e lê os atributos de todos os setores
    (sem geometria). utf-8 com fallback latin-1. Devolve (reader, registros) ou (None, None)."""
    import shapefile
    dest = DADOS / "malha_setores" / uf
    shps = list(dest.glob("*.shp")) if dest.exists() else []
    if not shps:
        z = DADOS / f"{uf}_setores_CD2022.zip"
        if not z.exists():
            return None, None
        dest.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(z) as zf:
            zf.extractall(dest)
        shps = list(dest.glob("*.shp"))
    base = str(shps[0])[:-4]
    for enc in ("utf-8", "latin-1"):
        sf = shapefile.Reader(base, encoding=enc)
        try:
            # fields=... devolve na ordem do dbf, não na pedida
            ordem = [c[0] for c in sf.fields[1:] if c[0] in campos]
            regs = [dict(zip(ordem, r)) for r in sf.iterRecords(fields=ordem)]
            return sf, regs
        except UnicodeDecodeError:
            sf.close()
    raise RuntimeError(f"não consegui decodificar {base}.dbf")


def nomes_municipios(registros):
    nomes = {}
    for r in registros:
        nomes.setdefault(r["CD_MUN"], r["NM_MUN"])
    return nomes


# ------------------------------------------------------------------ índice
def _chave_ordem(s):
    s = unicodedata.normalize("NFD", s)
    return "".join(c for c in s if not unicodedata.combining(c)).casefold()


def montar_indice(nomes_por_uf):
    """nomes_por_uf: {uf: {cd: NM_MUN}}. Uma entrada por código presente em dados_api/{UF}.json."""
    cidades = []
    for uf, nomes in nomes_por_uf.items():
        p = API / f"{uf}.json"
        if not p.exists():
            continue
        muns = json.loads(p.read_text(encoding="utf-8"))["municipio"]
        for cd in muns:
            nm = nomes.get(cd)
            if nm:
                cidades.append({"nome": nm, "uf": uf, "cd": cd, "aptos": (muns[cd] or {}).get("aptos") or 0})
            else:
                log(f"  [indice] {uf}: código {cd} sem nome na malha")
    cidades.sort(key=lambda c: (c["uf"], _chave_ordem(c["nome"]), c["cd"]))
    return {"v": 2, "cidades": cidades}


def gravar_indice(nomes_por_uf=None, ufs=None):
    """Regrava dados_api/indice.json. Sem nomes_por_uf, lê só os atributos da malha (iterRecords)."""
    if nomes_por_uf is None:
        nomes_por_uf = {}
        for uf in (ufs or UFES):
            if not (API / f"{uf}.json").exists():
                continue
            sf, regs = abrir_malha(uf, ["CD_MUN", "NM_MUN"])
            if sf is None:
                log(f"  [indice] AVISO: sem malha para {uf}")
                continue
            nomes_por_uf[uf] = nomes_municipios(regs)
            sf.close()
    idx = montar_indice(nomes_por_uf)
    n = len(idx["cidades"])
    # segurança: toda UF com dados precisa ter nomes, e nenhum município pode ficar de fora
    esperado, com_nomes = 0, {c["uf"] for c in idx["cidades"]}
    sem_nomes = []
    for uf in UFES:
        p = API / f"{uf}.json"
        if not p.exists():
            continue
        esperado += sum(1 for cd in json.loads(p.read_text(encoding="utf-8"))["municipio"]
                        if len(cd) == 7 and cd.isdigit())
        if uf not in com_nomes:
            sem_nomes.append(uf)
    if sem_nomes or n < esperado:
        log(f"indice.json NÃO regravado: {n} entradas para {esperado} municípios com dados; "
            f"UFs sem nomes: {', '.join(sem_nomes) or 'nenhuma'}")
        return None
    gravar_json(API / "indice.json", idx)
    log(f"indice.json regravado: {n} cidades")
    return idx


# ------------------------------------------------------------------ geometria
def _poligonos(geom):
    """Lista de Polygons de qualquer geometria (descarta pontos/linhas)."""
    from shapely.geometry import Polygon
    if geom is None or geom.is_empty:
        return []
    t = geom.geom_type
    if t == "Polygon":
        return [geom]
    if t in ("MultiPolygon", "GeometryCollection"):
        out = []
        for g in geom.geoms:
            out.extend(_poligonos(g))
        return out
    return []


def _anel(coords):
    """Anel -> lista de pontos inteiros sem repetições consecutivas (sem o ponto de fechamento)."""
    pts = []
    for x, y in coords:
        p = (int(round(x)), int(round(y)))
        if not pts or p != pts[-1]:
            pts.append(p)
    while len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    return pts if len(set(pts)) >= 3 else None


def _caminho_anel(pts):
    return "M" + "L".join([f"{pts[0][0]},{pts[0][1]}", " ".join(f"{x},{y}" for x, y in pts[1:])]) + "Z"


def _geom_para_path(geom):
    """Devolve (path SVG, [polígonos ordenados por área]) ou (None, [])."""
    polys = [p for p in _poligonos(geom) if p.area >= AREA_MIN]
    partes, validos = [], []
    for p in polys:
        aneis = [_anel(p.exterior.coords)]
        if aneis[0] is None:
            continue
        for h in p.interiors:
            a = _anel(h.coords)
            if a:
                aneis.append(a)
        partes.extend(_caminho_anel(a) for a in aneis)
        validos.append(p)
    if not partes:
        return None, []
    validos.sort(key=lambda p: p.area, reverse=True)
    return "".join(partes), validos


def mapa_municipio(cd, geoms_setor, tol):
    """geoms_setor: {g: [(shapely geom, nome)]}  (lon/lat). Devolve dict do município ou None."""
    import numpy as np
    import shapely
    from shapely.geometry import box
    from shapely.validation import make_valid

    reais = [g for g in geoms_setor if g not in ESPECIAIS]
    if len(reais) < 2:
        return None
    # quadro: bounds dos grupos de bairro "de verdade" + 8% de cada lado
    b = np.array([geom.bounds for g in reais for geom, _ in geoms_setor[g]])
    x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 2].max(), b[:, 3].max()
    dx, dy = (x1 - x0) * MARGEM, (y1 - y0) * MARGEM
    x0, y0, x1, y1 = x0 - dx, y0 - dy, x1 + dx, y1 + dy
    if x1 <= x0 or y1 <= y0:
        return None
    lat_c = (y0 + y1) / 2
    cosl = float(np.cos(np.radians(lat_c)))
    wp, hp = (x1 - x0) * cosl, (y1 - y0)
    k = LADO / max(wp, hp)
    W, H = int(round(wp * k)), int(round(hp * k))

    def proj(c):
        out = np.empty_like(c)
        out[:, 0] = (c[:, 0] - x0) * cosl * k
        out[:, 1] = (y1 - c[:, 1]) * k
        return out

    quadro = (x0, y0, x1, y1)
    saida = {}
    for g, lst in geoms_setor.items():
        gs = []
        for geom, _ in lst:
            if not geom.is_valid:
                geom = make_valid(geom)
            gs.append(shapely.clip_by_rect(geom, *quadro))
        gs = [x for x in gs if x is not None and not x.is_empty]
        if not gs:
            continue
        uni = shapely.union_all(gs)
        if not uni.is_valid:
            uni = make_valid(uni)
        if uni.is_empty:
            continue
        uni = shapely.transform(uni, proj)
        uni = uni.simplify(tol, preserve_topology=True)
        path, polys = _geom_para_path(uni)
        if not path:
            continue
        rp = polys[0].representative_point()
        item = {"d": path, "c": [int(round(rp.x)), int(round(rp.y))]}
        saida[g] = item
    desenhaveis = [g for g in saida if g not in ESPECIAIS]
    if len(desenhaveis) < 2:
        return None
    return {"w": W, "h": H, "g": saida}


# ------------------------------------------------------------------ por UF
def processar_uf(uf, tol=TOL_PADRAO):
    """Devolve (uf, stats, nomes_municipios)."""
    from shapely.geometry import shape
    t0 = time.time()
    p = API / f"{uf}.json"
    if not p.exists():
        return uf, {"erro": "sem dados_api"}, {}
    dados = json.loads(p.read_text(encoding="utf-8"))
    g_dados = defaultdict(set)
    for b in dados["bairro"]:
        g_dados[b["mun"]].add(b["g"])
    elegiveis = {cd for cd, gs in g_dados.items() if len([g for g in gs if g not in ESPECIAIS]) >= 2}
    sf, regs = abrir_malha(uf)
    if sf is None:
        return uf, {"erro": "sem malha"}, {}
    nomes = nomes_municipios(regs)
    # índices dos setores dos municípios elegíveis (sem tocar na geometria dos demais)
    por_mun = defaultdict(list)
    for i, r in enumerate(regs):
        if r["CD_MUN"] in elegiveis:
            por_mun[r["CD_MUN"]].append(i)
    out, n_grupos, n_invalidas = {}, 0, 0
    for cd in sorted(por_mun):
        geoms = defaultdict(list)
        nivel = agrupamento.nivel_municipio(
            (regs[i]["CD_BAIRRO"], regs[i]["CD_SUBDIST"], regs[i]["CD_DIST"]) for i in por_mun[cd])
        for i in por_mun[cd]:
            r = regs[i]
            try:
                geom = shape(sf.shape(i).__geo_interface__)
            except Exception:
                continue
            if geom.is_empty:
                continue
            if not geom.is_valid:
                n_invalidas += 1
            g = agrupamento.chave_grupo(nivel, r["CD_BAIRRO"], r["CD_SUBDIST"], r["CD_DIST"],
                                        r["SITUACAO"] != "Urbana", uf)
            geoms[g].append((geom, agrupamento.nome_grupo(nivel, r["NM_BAIRRO"], r["NM_SUBDIST"], r["NM_DIST"])))
        m = mapa_municipio(cd, geoms, tol)
        if not m:
            continue
        # nome para grupos da malha ausentes nos dados do município
        for g, item in m["g"].items():
            if g not in g_dados[cd] and g not in ESPECIAIS:
                nm = next((n for _, n in geoms[g] if n), "")
                item["n"] = nm
        out[cd] = m
        n_grupos += len(m["g"])
    sf.close()
    gravar_json(SAIDA / f"{uf}.json", out)
    tam = (SAIDA / f"{uf}.json").stat().st_size
    st = {"elegiveis": len(elegiveis), "gravados": len(out), "grupos": n_grupos,
          "bytes": tam, "invalidas": n_invalidas, "seg": time.time() - t0}
    log(f"{uf}: {st['gravados']}/{st['elegiveis']} municípios, {n_grupos} grupos, "
        f"{tam/1e6:.2f} MB, {n_invalidas} geom. inválidas, {st['seg']:.1f}s")
    return uf, st, nomes


def _worker(args):
    return processar_uf(*args)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ufs", nargs="*", help="UFs (padrão: todas)")
    ap.add_argument("--indice", action="store_true", help="só regrava dados_api/indice.json")
    ap.add_argument("--tol", type=float, default=TOL_PADRAO, help=f"tolerância de simplificação (padrão {TOL_PADRAO})")
    ap.add_argument("-j", type=int, default=1, help="processos em paralelo")
    a = ap.parse_args()
    ufs = [u.upper() for u in a.ufs] or UFES
    t0 = time.time()
    if a.indice:
        gravar_indice(ufs=ufs)
        return
    tarefas = [(u, a.tol) for u in ufs]
    if a.j > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(max_workers=a.j) as ex:
            res = list(ex.map(_worker, tarefas))
    else:
        res = [processar_uf(*t) for t in tarefas]
    nomes_por_uf = {uf: nm for uf, st, nm in res if nm}
    tot = sum(st.get("bytes", 0) for _, st, _ in res)
    log(f"mapas: {sum(st.get('gravados', 0) for _, st, _ in res)} municípios, "
        f"{tot/1e6:.1f} MB, {time.time()-t0:.0f}s")
    if set(ufs) >= set(UFES) or sum(len(n) for n in nomes_por_uf.values()) >= MIN_INDICE:
        gravar_indice(nomes_por_uf)


if __name__ == "__main__":
    main()
