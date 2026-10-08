#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Votação presidencial por bairro × renda (Censo 2022) — qualquer cidade do Brasil.

Cruza:
  1. TSE: votação nominal por SEÇÃO eleitoral (presidente, 1º turno)
  2. TSE: locais de votação com coordenadas (lat/lng) e bairro
  3. IBGE: malha de setores censitários Censo 2022 (+ CD_BAIRRO em cada setor)
  4. IBGE: rendimento médio mensal dos responsáveis por setor e por bairro (Censo 2022)

Uso (Uberlândia):
  ./analise_bairro.py --uf MG --nome-municipio "UBERLÂNDIA" --municipio-ibge 3170201

Saída (pasta resultados/):
  locais_<municipio>.csv    — resultado por local de votação (setor, bairro, renda, % votos)
  bairros_<municipio>.csv   — resultado agregado por bairro do IBGE
  mapa_<municipio>.png      — mapa: setores por renda + locais coloridos pelo vencedor
"""
import argparse
import csv
import os
import sys
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.request import Request, urlretrieve
from urllib.error import URLError

TSE = "https://cdn.tse.jus.br/estatistica/sead/odsele"
GEOFTP = ("https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/"
          "malhas_de_setores_censitarios__divisoes_intramunicipais/censo_2022")
FTP_RENDA = ("https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/"
             "Agregados_por_Setores_Censitarios_Rendimento_do_Responsavel")
RENDA_VERSAO = "20260508"  # versão do release de renda do IBGE

UA = {"User-Agent": "Mozilla/5.0 (analise-eleitoral-bairros)"}


def baixar(url, destino: Path):
    if destino.exists() and destino.stat().st_size > 0:
        print(f"  [cache] {destino.name}")
        return
    print(f"  [download] {url}")
    req = Request(url, headers=UA)
    try:
        urlretrieve(req.full_url, destino)
    except URLError as e:
        sys.exit(f"ERRO ao baixar {url}: {e}")


def descompactar(zip_path: Path, alvo: Path, membro: str):
    saida = alvo / membro
    if saida.exists():
        return saida
    alvo.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path) as z:
        nomes = z.namelist()
        certo = next((n for n in nomes if n.upper() == membro.upper()), None)
        if certo is None:
            sys.exit(f"ERRO: {membro} não está em {zip_path.name} ({nomes})")
        saida.write_bytes(z.read(certo))
    return saida


def ler_csv(caminho: Path, encoding="latin-1"):
    f = open(caminho, encoding=encoding, newline="")
    return csv.DictReader(f, delimiter=";")


# ----------------------------------------------------------------------------- votos
def votos_por_local(dados: Path, uf: str, nome_municipio: str, ano: int, turno: int):
    """Extrai do arquivo nacional de presidente por seção os votos do município,
    agregados por (zona, local). Retorna { (zona, local): {votavel: votos} }."""
    zipf = dados / f"votacao_secao_{ano}_BR.zip"
    baixar(f"{TSE}/votacao_secao/votacao_secao_{ano}_BR.zip", zipf)
    csvf = descompactar(zipf, dados, f"votacao_secao_{ano}_BR.csv")
    print("  filtrando votação do município (arquivo nacional de presidente)…")
    agg = defaultdict(int)
    with open(csvf, encoding="latin-1", newline="") as f:
        r = csv.reader(f, delimiter=";", quotechar='"')
        header = next(r)
        i_mun = header.index("NM_MUNICIPIO")
        i_turno = header.index("NR_TURNO")
        i_zona = header.index("NR_ZONA")
        i_local = header.index("NR_LOCAL_VOTACAO")
        i_vot = header.index("NR_VOTAVEL")
        i_qt = header.index("QT_VOTOS")
        n = 0
        for row in r:
            if row[i_mun] == nome_municipio and row[i_turno] == str(turno):
                agg[(row[i_zona], row[i_local]), row[i_vot]] += int(row[i_qt] or 0)
                n += 1
    if n == 0:
        sys.exit(f"ERRO: nenhuma seção encontrada para '{nome_municipio}'. "
                 f"Confira o nome como aparece nos arquivos do TSE (ex.: 'UBERLÂNDIA').")
    locais = defaultdict(dict)
    for (zl, vot), qtd in agg.items():
        locais[zl][vot] = qtd
    print(f"  {len(locais)} locais de votação com votos registrados.")
    return locais


def locais_de_votacao(dados: Path, uf: str, nome_municipio: str, ano: int, turno: int):
    """Coordenadas, nome, endereço, bairro (TSE) e eleitores aptos de cada local.
    2022: um CSV nacional; 2026: um CSV por UF dentro do zip. Coordena vírgula ou ponto."""
    zipf = dados / f"eleitorado_local_votacao_{ano}.zip"
    baixar(f"{TSE}/eleitorado_locais_votacao/eleitorado_local_votacao_{ano}.zip", zipf)
    candidatos = [f"eleitorado_local_votacao_{ano}.csv",
                  f"eleitorado_local_votacao_{ano}_{uf}.csv"]
    csvf = None
    with zipfile.ZipFile(zipf) as z:
        nomes = z.namelist()
        for c in candidatos:
            if c in nomes:
                csvf = descompactar(zipf, dados, c)
                break
        if csvf is None:
            sys.exit(f"ERRO: nenhum de {candidatos} está em {zipf.name} (ex.: {nomes[:5]}…)")
    print("  extraindo locais de votação do município…")

    def fl(s):
        return float(s.replace(",", ".")) if s else None

    info = {}
    for row in ler_csv(csvf):
        if row["NM_MUNICIPIO"] == nome_municipio and row["NR_TURNO"] == str(turno):
            k = (row["NR_ZONA"], row["NR_LOCAL_VOTACAO"])
            if k not in info:
                info[k] = {
                    "zona": row["NR_ZONA"], "local": row["NR_LOCAL_VOTACAO"],
                    "nome_local": row["NM_LOCAL_VOTACAO"], "endereco": row["DS_ENDERECO"],
                    "bairro_tse": row["NM_BAIRRO"],
                    "lat": fl(row["NR_LATITUDE"]), "lng": fl(row["NR_LONGITUDE"]),
                    "aptos": 0,
                }
            try:
                info[k]["aptos"] += int(row["QT_ELEITOR_SECAO"] or 0)
            except ValueError:
                pass
    return info


# ----------------------------------------------------------------------------- ibge
def malha_municipio(dados: Path, uf: str, municipio_ibge: str, tipo: str,
                    nome_municipio: str = ""):
    """Retorna [(attrs_dict, shape)] do município, lendo a malha IBGE Censo 2022.
    Tenta primeiro pelo código IBGE; se não achar, cai para o nome do município."""
    import shapefile
    zipf = dados / f"{uf}_{tipo}_CD2022.zip"
    baixar(f"{GEOFTP}/{tipo}/shp/UF/{uf}_{tipo}_CD2022.zip", zipf)
    membro = f"{uf}_{tipo}_CD2022.shp"
    shpf = descompactar(zipf, dados / f"malha_{tipo}", membro)
    sf = shapefile.Reader(str(shpf)[:-4], encoding="utf-8")
    campos = [f[0] for f in sf.fields[1:]]
    out = []
    por_nome = []
    alvo = lambda s: (s or "").upper().replace("Á","A").replace("Â","A").replace("Ã","A").replace("É","E").replace("Ê","E").replace("Í","I").replace("Ó","O").replace("Ô","O").replace("Õ","O").replace("Ú","U").replace("Ç","C")
    for sr in sf.iterShapeRecords():
        rec = dict(zip(campos, sr.record))
        if rec["CD_MUN"] == municipio_ibge:
            out.append((rec, sr.shape))
        elif nome_municipio and alvo(rec["NM_MUN"]) == alvo(nome_municipio):
            por_nome.append((rec, sr.shape))
    sf.close()
    if not out and por_nome:
        cd = por_nome[0][0]["CD_MUN"]
        print(f"  AVISO: código IBGE {municipio_ibge} não existe na malha; usando "
              f"{cd} (encontrado pelo nome). Dica: passe --municipio-ibge {cd}.")
        return por_nome
    return out


def renda_setores(dados: Path):
    zipf = dados / f"Agregados_por_setores_renda_responsavel_BR_{RENDA_VERSAO}_csv.zip"
    baixar(f"{FTP_RENDA}/Agregados_por_setores_renda_responsavel_BR_{RENDA_VERSAO}_csv.zip", zipf)
    csvf = descompactar(zipf, dados, "Agregados_por_setores_renda_responsavel_BR.csv")
    renda = {}
    for row in ler_csv(csvf, encoding="latin-1"):
        renda[row["CD_SETOR"]] = num(row.get("V06004")), num(row.get("V06006"))
    return renda  # cd_setor -> (média, mediana) do rendimento mensal dos responsáveis


def renda_bairros(dados: Path):
    zipf = dados / f"Agregados_por_bairros_renda_responsavel_BR_{RENDA_VERSAO}_csv.zip"
    baixar(f"{FTP_RENDA}/Agregados_por_bairros_renda_responsavel_BR_{RENDA_VERSAO}_csv.zip", zipf)
    csvf = descompactar(zipf, dados, "Agregados_por_bairros_renda_responsavel_BR.csv")
    renda = {}
    for row in ler_csv(csvf, encoding="latin-1"):
        renda[row["CD_BAIRRO"]] = (row["NM_BAIRRO"], num(row.get("V06004")), num(row.get("V06006")))
    return renda  # cd_bairro -> (nome, média, mediana)


def num(s):
    """Converte '4053,67' ou '2453.03' para float."""
    if s is None or s == "":
        return None
    s = s.strip()
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


# ----------------------------------------------------------------------------- geoproc
def ponto_no_setor(lat, lng, setores):
    from shapely.geometry import Point, shape
    p = Point(float(lng), float(lat))
    for attrs, shp in setores:
        if shape(shp.__geo_interface__).contains(p):
            return attrs
    return None


# ----------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--uf", required=True, help="sigla da UF (ex.: MG)")
    ap.add_argument("--nome-municipio", required=True,
                    help="nome como no TSE, em maiúsculas (ex.: 'UBERLÂNDIA')")
    ap.add_argument("--municipio-ibge", required=True,
                    help="código IBGE de 7 dígitos (ex.: 3170201)")
    ap.add_argument("--ano", type=int, default=2022)
    ap.add_argument("--turno", type=int, default=1, choices=[1, 2])
    ap.add_argument("--votavel-a", default="13", help="número do candidato A (padrão: 13)")
    ap.add_argument("--votavel-b", default="22", help="número do candidato B (padrão: 22)")
    ap.add_argument("--nome-a", default="Lula")
    ap.add_argument("--nome-b", default="Bolsonaro")
    ap.add_argument("--dados-dir", default="data")
    ap.add_argument("--saida-dir", default="resultados")
    args = ap.parse_args()

    dados = Path(args.dados_dir)
    saida = Path(args.saida_dir)
    dados.mkdir(exist_ok=True)
    saida.mkdir(exist_ok=True)
    import unicodedata
    base = (unicodedata.normalize("NFKD", args.nome_municipio)
            .encode("ascii", "ignore").decode().replace(" ", "_").lower())

    print("== 1/4 Votação por seção (TSE)")
    votos_locais = votos_por_local(dados, args.uf, args.nome_municipio, args.ano, args.turno)

    print("== 2/4 Locais de votação com coordenadas (TSE)")
    info_locais = locais_de_votacao(dados, args.uf, args.nome_municipio, args.ano, args.turno)

    print("== 3/4 Malha de setores censitários (IBGE Censo 2022)")
    setores = malha_municipio(dados, args.uf, args.municipio_ibge, "setores", args.nome_municipio)
    print(f"  {len(setores)} setores do município.")
    renda_st = renda_setores(dados)

    print("== 4/4 Cruzando locais × setores × renda")
    linhas = []
    for zl, info in sorted(info_locais.items()):
        v = votos_locais.get(zl, {})
        tot_brancos = v.get("96", 0)
        tot_nulos = v.get("95", 0)
        tot_validos = sum(q for vot, q in v.items() if vot not in ("95", "96"))
        a = v.get(args.votavel_a, 0)
        b = v.get(args.votavel_b, 0)
        setor = ponto_no_setor(info["lat"], info["lng"], setores) if info["lat"] else None
        cd_setor = setor["CD_SETOR"] if setor else ""
        cd_bairro = setor["CD_BAIRRO"] if setor else ""
        nm_bairro_ibge = setor["NM_BAIRRO"] if setor else ""
        aptos = info.get("aptos", 0)
        comparecimento = sum(v.values())
        abstencoes = max(aptos - comparecimento, 0)
        linha = dict(info)
        linha.update({
            "cd_setor": cd_setor,
            "situacao_setor": setor["SITUACAO"] if setor else "",
            "cd_bairro": cd_bairro,
            "bairro_ibge": nm_bairro_ibge or ("ZONA RURAL" if setor and setor["SITUACAO"] != "Urbana" else ""),
            "renda_setor_media": renda_st.get(cd_setor, (None, None))[0] if cd_setor else None,
            "renda_setor_mediana": renda_st.get(cd_setor, (None, None))[1] if cd_setor else None,
            f"votos_{args.nome_a}": a, f"votos_{args.nome_b}": b,
            "votos_validos": tot_validos, "votos_brancos": tot_brancos, "votos_nulos": tot_nulos,
            f"pct_{args.nome_a}": round(100 * a / tot_validos, 1) if tot_validos else None,
            f"pct_{args.nome_b}": round(100 * b / tot_validos, 1) if tot_validos else None,
            "vencedor": (args.nome_a if a > b else args.nome_b if b > a else "EMPATE") if tot_validos else "SEM VOTOS",
            "aptos": aptos, "comparecimento": comparecimento, "abstencoes": abstencoes,
            "pct_abstencao": round(100 * abstencoes / aptos, 1) if aptos else None,
        })
        linhas.append(linha)

    # renda do bairro (IBGE) para cada linha
    rb = renda_bairros(dados)
    for ln in linhas:
        info_b = rb.get(ln["cd_bairro"], (None, None, None))
        ln["renda_bairro_media"] = info_b[1]
        ln["renda_bairro_mediana"] = info_b[2]

    cols = ["zona", "local", "nome_local", "endereco", "bairro_tse", "bairro_ibge", "cd_bairro",
            "cd_setor", "situacao_setor", "lat", "lng", "renda_setor_media", "renda_setor_mediana",
            "renda_bairro_media", "renda_bairro_mediana",
            f"votos_{args.nome_a}", f"votos_{args.nome_b}", "votos_validos",
            "votos_brancos", "votos_nulos", f"pct_{args.nome_a}", f"pct_{args.nome_b}", "vencedor",
            "aptos", "comparecimento", "abstencoes", "pct_abstencao"]
    f_locais = saida / f"locais_{base}_{args.ano}_{args.turno}t.csv"
    with open(f_locais, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, delimiter=";", extrasaction="ignore")
        w.writeheader()
        w.writerows(linhas)

    # ------------------------------------------------------------ agregação por bairro
    por_bairro = defaultdict(lambda: defaultdict(int))
    nome_bairro = {}
    for ln in linhas:
        b = ln["bairro_ibge"] or "SEM BAIRRO / NÃO IDENTIFICADO"
        nome_bairro[b] = (ln["cd_bairro"], ln["renda_bairro_media"], ln["renda_bairro_mediana"])
        pb = por_bairro[b]
        pb[f"votos_{args.nome_a}"] += ln[f"votos_{args.nome_a}"]
        pb[f"votos_{args.nome_b}"] += ln[f"votos_{args.nome_b}"]
        pb["votos_validos"] += ln["votos_validos"]
        pb["votos_brancos"] += ln["votos_brancos"]
        pb["votos_nulos"] += ln["votos_nulos"]
        pb["aptos"] += ln["aptos"]
        pb["comparecimento"] += ln["comparecimento"]
        pb["n_locais"] += 1

    tot_a = sum(pb[f"votos_{args.nome_a}"] for pb in por_bairro.values())
    tot_b = sum(pb[f"votos_{args.nome_b}"] for pb in por_bairro.values())
    tot_val = sum(pb["votos_validos"] for pb in por_bairro.values())

    linhas_b = []
    for b, pb in sorted(por_bairro.items()):
        cd, media, mediana = nome_bairro.get(b, ("", None, None))
        a, bv = pb[f"votos_{args.nome_a}"], pb[f"votos_{args.nome_b}"]
        abst = max(pb["aptos"] - pb["comparecimento"], 0)
        linhas_b.append({
            "bairro": b, "cd_bairro": cd,
            "renda_bairro_media": media, "renda_bairro_mediana": mediana,
            "n_locais": pb["n_locais"],
            f"votos_{args.nome_a}": a, f"votos_{args.nome_b}": bv,
            "votos_validos": pb["votos_validos"],
            f"pct_{args.nome_a}": round(100 * a / pb["votos_validos"], 1),
            f"pct_{args.nome_b}": round(100 * bv / pb["votos_validos"], 1),
            "vencedor": args.nome_a if a > bv else args.nome_b if bv > a else "EMPATE",
            "aptos": pb["aptos"], "comparecimento": pb["comparecimento"],
            "abstencoes": abst,
            "pct_abstencao": round(100 * abst / pb["aptos"], 1) if pb["aptos"] else None,
        })
    # faixa de renda por tercis entre os bairros com renda conhecida
    com_renda = sorted([l for l in linhas_b if l["renda_bairro_media"] is not None],
                       key=lambda l: l["renda_bairro_media"])
    for i, l in enumerate(com_renda):
        terc = i / max(len(com_renda) - 1, 1)
        l["faixa_renda"] = "BAIXA" if terc < 1 / 3 else "MÉDIA" if terc < 2 / 3 else "ALTA"
    for l in linhas_b:
        l.setdefault("faixa_renda", "SEM DADO")

    cols_b = ["bairro", "cd_bairro", "faixa_renda", "renda_bairro_media", "renda_bairro_mediana",
              "n_locais", f"votos_{args.nome_a}", f"votos_{args.nome_b}", "votos_validos",
              f"pct_{args.nome_a}", f"pct_{args.nome_b}", "vencedor",
              "aptos", "comparecimento", "abstencoes", "pct_abstencao"]
    f_bairros = saida / f"bairros_{base}_{args.ano}_{args.turno}t.csv"
    with open(f_bairros, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols_b, delimiter=";")
        w.writeheader()
        w.writerows(linhas_b)

    # ------------------------------------------------------------ mapas
    print("== Gerando mapas e resumo")
    gerar_mapa(setores, renda_st, linhas, args, saida / f"mapa_{base}_{args.ano}_{args.turno}t.png")
    gerar_mapa_abstencao(setores, linhas, args, saida / f"mapa_abstencao_{base}_{args.ano}_{args.turno}t.png")

    # ------------------------------------------------------------ resumo
    p50 = com_renda[len(com_renda) // 2]["renda_bairro_media"] if com_renda else None
    baixas_b = [l for l in linhas_b if l["faixa_renda"] == "BAIXA"]
    alvo_venceu = [l for l in baixas_b if l["vencedor"] == args.nome_b]
    tot_aptos = sum(l["aptos"] for l in linhas_b)
    tot_comp = sum(l["comparecimento"] for l in linhas_b)
    print(f"\n===== RESUMO — {args.nome_municipio.title()} ({args.uf}) · {args.ano} {args.turno}º turno · presidente")
    print(f"Locais de votação: {len(linhas)} | Aptos: {tot_aptos:,} | Comparecimento: {tot_comp:,} "
          f"({100*tot_comp/max(tot_aptos,1):.1f}%) | Abstenção: {100-100*tot_comp/max(tot_aptos,1):.1f}%")
    print(f"Válidos: {tot_val:,}")
    print(f"{args.nome_a}: {tot_a:,} ({100*tot_a/tot_val:.1f}%) | {args.nome_b}: {tot_b:,} ({100*tot_b/tot_val:.1f}%)")
    print(f"\nRenda média (responsáveis, Censo 2022) — mediana entre bairros com locais: R$ {p50:,.0f}" if p50 else "")
    print(f"\n>>> ALVO 1 — bairros de BAIXA renda (tercil inferior) onde {args.nome_b} ganhou: {len(alvo_venceu)}")
    print(f"{'BAIRRO':<38}{'RENDA MÉDIA':>12}{'%A':>7}{'%B':>7}{'ABST%':>7}{'VÁLIDOS':>9}")
    for l in sorted(alvo_venceu, key=lambda x: x["renda_bairro_media"]):
        print(f"{l['bairro'][:37]:<38}{l['renda_bairro_media']:>12,.0f}"
              f"{l[f'pct_{args.nome_a}']:>7}{l[f'pct_{args.nome_b}']:>7}"
              f"{l['pct_abstencao'] or 0:>7}{l['votos_validos']:>9,}")
    print(f"\n>>> ALVO 2 — bairros com MAIOR abstenção (top 10):")
    print(f"{'BAIRRO':<38}{'ABST%':>7}{'ABSTENÇÕES':>12}{'APTOS':>9}{'%A':>7}{'%B':>7}")
    for l in sorted([x for x in linhas_b if x["pct_abstencao"] is not None],
                    key=lambda x: -x["pct_abstencao"])[:10]:
        print(f"{l['bairro'][:37]:<38}{l['pct_abstencao']:>7}{l['abstencoes']:>12,}"
              f"{l['aptos']:>9,}{l[f'pct_{args.nome_a}']:>7}{l[f'pct_{args.nome_b}']:>7}")
    print(f"\nArquivos gerados em: {saida.resolve()}")
    print(f"  {f_locais.name} | {f_bairros.name} | mapa_{base}_{args.ano}_{args.turno}t.png "
          f"| mapa_abstencao_{base}_{args.ano}_{args.turno}t.png")
    return linhas, linhas_b


def gerar_mapa(setores, renda_st, linhas, args, caminho_png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPolygon
    from matplotlib.collections import PatchCollection
    import numpy as np
    from shapely.geometry import shape

    cmap = matplotlib.colormaps["YlOrRd_r"].copy()
    cmap.set_bad("#e4e4e4")  # setores sem dado de renda (sigilo/ausência)
    patches, cores = [], []
    gxmin = gymin = 1e9
    gxmax = gymax = -1e9
    for attrs, shp in setores:
        geom = shape(shp.__geo_interface__)
        if geom.is_empty:
            continue
        b = geom.bounds
        gxmin, gymin, gxmax, gymax = min(gxmin, b[0]), min(gymin, b[1]), max(gxmax, b[2]), max(gymax, b[3])
        polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        for g in polys:
            patches.append(MplPolygon(np.array(g.exterior.coords), closed=True))
            cores.append(renda_st.get(attrs["CD_SETOR"], (None,))[0] or np.nan)
    vals = np.array([c if c == c else np.nan for c in cores])
    com_dado = vals[~np.isnan(vals)]
    vmin = np.nanpercentile(com_dado, 5) if com_dado.size else 1
    vmax = np.nanmax(com_dado) if com_dado.size else 10
    norm = matplotlib.colors.LogNorm(vmin=max(vmin, 1), vmax=max(vmax, vmin * 10))

    def cor_do_vencedor(l):
        return ("#1f77b4" if l["vencedor"] == args.nome_a
                else "#d62728" if l["vencedor"] == args.nome_b else "#7f7f7f")

    pontos = []
    for ln in linhas:
        try:
            x, y = float(ln["lng"]), float(ln["lat"])
        except (TypeError, ValueError):
            continue
        if abs(y) < 25 and abs(x) < 60:
            pontos.append((x, y, ln))

    xs, ys = np.array([p[0] for p in pontos]), np.array([p[1] for p in pontos])
    cx, cy = np.median(xs), np.median(ys)
    raio = max(np.percentile(np.hypot(xs - cx, ys - cy), 92), 0.06)
    bxmin, bxmax = cx - raio * 1.15, cx + raio * 1.15
    bymin, bymax = cy - raio * 1.3, cy + raio * 1.3

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(17, 10),
                                   gridspec_kw={"width_ratios": [1, 1.25]})
    for ax, limites, titulo, mostrar_pontos in (
            (ax1, None, "Município inteiro", True),
            (ax2, (bxmin, bxmax, bymin, bymax), "Zoom na área urbana (onde estão os locais)", True)):
        pc = PatchCollection(patches, cmap=cmap, edgecolor="#8a8a8a", linewidth=0.12, norm=norm)
        pc.set_array(vals)
        ax.add_collection(pc)
        if limites:
            ax.set_xlim(limites[0], limites[1]); ax.set_ylim(limites[2], limites[3])
        else:
            ax.set_xlim(gxmin, gxmax); ax.set_ylim(gymin, gymax)
        ax.set_aspect("equal")
        ax.set_title(titulo, fontsize=10)
        if mostrar_pontos:
            for x, y, ln in pontos:
                if limites and not (limites[0] <= x <= limites[1] and limites[2] <= y <= limites[3]):
                    continue
                ax.scatter(x, y, s=max(ln["votos_validos"] / 40, 8), c=cor_do_vencedor(ln),
                           edgecolors="white", linewidths=0.5, zorder=5, alpha=0.9)
        ax.set_xlabel("Longitude"); ax.set_ylabel("Latitude")

    fig.suptitle(f"{args.nome_municipio.title()} ({args.uf}) — eleição presidencial {args.ano}, "
                 f"{args.turno}º turno\nCor do setor: rendimento médio mensal dos responsáveis "
                 f"(Censo 2022, IBGE) · bolinha: local de votação, vencedor entre os dois mais votados",
                 fontsize=11)
    from matplotlib.lines import Line2D
    fig.legend(handles=[
        Line2D([0], [0], marker="o", color="w", markerfacecolor="#1f77b4", markersize=9,
               label=f"Local: {args.nome_a}"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor="#d62728", markersize=9,
               label=f"Local: {args.nome_b}"),
        Line2D([0], [0], marker="s", color="w", markerfacecolor="#e4e4e4", markeredgecolor="#8a8a8a",
               markersize=9, label="Setor sem dado de renda"),
    ], loc="lower right", ncol=3)
    fig.tight_layout(rect=(0, 0, 0.93, 1))
    from mpl_toolkits.axes_grid1 import make_axes_locatable
    cax = fig.add_axes((0.94, 0.15, 0.015, 0.7))
    fig.colorbar(matplotlib.cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax)\
       .set_label("Renda média dos responsáveis (R$/mês, log)")
    fig.savefig(caminho_png, dpi=150)
    plt.close(fig)


def gerar_mapa_abstencao(setores, linhas, args, caminho_png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MplPolygon
    from matplotlib.collections import PatchCollection
    import numpy as np
    from shapely.geometry import shape

    cmap = matplotlib.colormaps["BuPu"].copy()
    cmap.set_bad("#f0f0f0")
    patches = []
    for attrs, shp in setores:
        geom = shape(shp.__geo_interface__)
        if geom.is_empty:
            continue
        polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        for g in polys:
            patches.append(MplPolygon(np.array(g.exterior.coords), closed=True))

    pontos = []
    for ln in linhas:
        try:
            x, y = float(ln["lng"]), float(ln["lat"])
        except (TypeError, ValueError):
            continue
        if abs(y) < 25 and abs(x) < 60 and ln["pct_abstencao"] is not None:
            pontos.append((x, y, ln))
    xs, ys = np.array([p[0] for p in pontos]), np.array([p[1] for p in pontos])
    cx, cy = np.median(xs), np.median(ys)
    raio = max(np.percentile(np.hypot(xs - cx, ys - cy), 92), 0.06)

    fig, ax = plt.subplots(figsize=(13, 11))
    pc = PatchCollection(patches, facecolor="#f2f2f2", edgecolor="#cccccc", linewidth=0.12)
    ax.add_collection(pc)

    vals = np.array([p[2]["pct_abstencao"] for p in pontos])
    norm = matplotlib.colors.Normalize(vmin=np.percentile(vals, 5), vmax=np.percentile(vals, 95))
    sc = ax.scatter(xs, ys, s=[max(p[2]["aptos"] / 20, 15) for p in pontos],
                    c=vals, cmap=cmap, norm=norm,
                    edgecolors="white", linewidths=0.5, zorder=5, alpha=0.95)
    ax.set_xlim(cx - raio * 1.15, cx + raio * 1.15)
    ax.set_ylim(cy - raio * 1.3, cy + raio * 1.3)
    ax.set_aspect("equal")
    ax.set_title(f"{args.nome_municipio.title()} ({args.uf}) — {args.ano} {args.turno}º turno\n"
                 f"Abstenção por local de votação (tamanho = eleitores aptos)", fontsize=11)
    ax.set_xlabel("Longitude"); ax.set_ylabel("Latitude")
    fig.colorbar(matplotlib.cm.ScalarMappable(norm=norm, cmap=cmap), ax=ax, shrink=0.7)\
       .set_label("% de abstenção entre aptos")
    fig.tight_layout()
    fig.savefig(caminho_png, dpi=150)
    plt.close(fig)


if __name__ == "__main__":
    main()
