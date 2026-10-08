#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Portal da Transparência — baixa as duas peças que faltam, com uma única chave
gratuita (cadastro em https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email):

  1. obras   → Obras do PAC com LATITUDE/LONGITUDE
               grava data/federal/obras-geolocalizadas.csv e roda o cruzamento
               com a malha de setores (obra → bairro) automaticamente.
  2. emendas-pt → autoria das emendas (autor + partido), filtra somente PT e
               recalcula o campo de emendas em dados_api/feitos.json.

Uso:
  export CHAVE_PORTAL_TRANSPARENCIA="sua-chave"
  ./.venv/bin/python portal_transparencia.py obras
  ./.venv/bin/python portal_transparencia.py emendas-pt

A primeira execução salva uma amostra bruta em data/federal/amostra_obra.json para
calibrar campos — os mapeadores abaixo são tolerantes a variações do portal.
"""
import csv
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "data" / "federal"
KEY = os.environ.get("CHAVE_PORTAL_TRANSPARENCIA", "").strip()
BASE = "https://api.portaldatransparencia.gov.br/api-de-dados"
ANOS = (2022, 2023, 2024, 2025, 2026)
UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split()

if not KEY:
    sys.exit("Defina CHAVE_PORTAL_TRANSPARENCIA (chave gratuita; cadastro exige confirmação de e-mail + captcha).")


def get(url, tentativa=1):
    req = urllib.request.Request(url, headers={"chave-api-dados": KEY, "User-Agent": "levalula/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code in (429, 403, 502, 503, 504) and tentativa < 6:
            time.sleep(min(20 * tentativa, 90))
            return get(url, tentativa + 1)
        raise
    except (urllib.error.URLError, ConnectionResetError, TimeoutError, OSError) as e:
        if tentativa < 6:
            time.sleep(min(15 * tentativa, 60))
            return get(url, tentativa + 1)
        raise
    except json.JSONDecodeError:
        if tentativa < 4:
            time.sleep(5)
            return get(url, tentativa + 1)
        raise


def paginar(endpoint, params, max_paginas=3000):
    pagina = 1
    while pagina <= max_paginas:
        qs = urllib.parse.urlencode({**params, "pagina": pagina})
        lote = get(f"{BASE}/{endpoint}?{qs}")
        if not lote:
            return
        yield from lote
        pagina += 1
        time.sleep(0.15)


def pega(rec, *caminhos):
    """Primeiro campo existente entre variações de nome do portal."""
    for c in caminhos:
        if c in rec and rec[c] not in (None, "", 0):
            return rec[c]
    return None


# ---------------------------------------------------------------- comandos
def obras():
    linhas = []
    amostra_salva = False
    for uf in UFS:
        print(f"== obras PAC {uf}…", flush=True)
        n_uf = 0
        for rec in paginar("obras-pac", {"uf": uf}):
            if not amostra_salva:
                (DADOS / "amostra_obra.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
                amostra_salva = True
            lat = pega(rec, "latitude", "latitudeObra", "lat")
            lng = pega(rec, "longitude", "longitudeObra", "lng", "long")
            try:
                lat, lng = float(lat), float(lng)
            except (TypeError, ValueError):
                continue  # sem coordenada não entra no cruzamento por bairro
            mun = pega(rec, "municipioProponente", "nomeMunicipioProponente", "municipio") or ""
            cd_mun = str(pega(rec, "codigoMunicipioProponente", "codigoIbgeMunicipio", "codigoIBGE") or "")
            linhas.append({
                "cd_municipio": cd_mun if len(cd_mun) == 7 else "",
                "uf": uf, "municipio": mun,
                "latitude": lat, "longitude": lng,
                "valor": pega(rec, "valorTotalInvestimento", "valorInvestimentoPrevisto", "valor") or 0,
                "descricao": (pega(rec, "nome", "nomeObra", "descricaoObra") or "")[:200],
                "fonte": f"PAC · {pega(rec, 'situacao', 'nomeSituacao') or ''} · {pega(rec, 'natureza', 'nomeNatureza') or ''}",
            })
            n_uf += 1
        print(f"   {n_uf:,} obras com coordenadas")
    DADOS.mkdir(exist_ok=True)
    with open(DADOS / "obras-geolocalizadas.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["cd_municipio", "uf", "municipio", "latitude", "longitude", "valor", "descricao", "fonte"], delimiter=";")
        w.writeheader()
        w.writerows(linhas)
    print(f"total: {len(linhas):,} obras → {DADOS / 'obras-geolocalizadas.csv'}")
    print("rodando o cruzamento com a malha de setores (obra → bairro)…")
    import subprocess
    subprocess.run([str(RAIZ / ".venv" / "bin" / "python"), str(RAIZ / "obras_federais.py")], check=True)


def norm(s):
    import unicodedata
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).strip().upper()


def emendas_pt():
    # 1) coleta as emendas 2022–2026 com autor, localidade do gasto e valor pago
    #    persiste ano a ano (emendas_registros.json) para retomada sem refazer
    registros_path = DADOS / "emendas_registros.json"
    registros_por_ano = {}
    if registros_path.exists():
        registros_por_ano = json.loads(registros_path.read_text(encoding="utf-8"))
    registros = [{"ano": int(a), **r} for a, rs in registros_por_ano.items() for r in rs]
    for ano in ANOS:
        if str(ano) in registros_por_ano:
            print(f"== emendas {ano}: {len(registros_por_ano[str(ano)]):,} registros em cache")
            continue
        print(f"== emendas {ano}: baixando com autoria…", flush=True)
        n = 0
        ano_registros = []
        for rec in paginar("emendas", {"ano": ano}):
            autor = pega(rec, "nomeAutor", "autor") or ""
            local = pega(rec, "localidadeDoGasto") or ""
            valor = br_float(pega(rec, "valorPago") or "0")
            if not autor or not local:
                continue
            ano_registros.append({"autor": autor, "local": local, "valor": valor})
            n += 1
        registros_por_ano[str(ano)] = ano_registros
        registros_path.write_text(json.dumps(registros_por_ano, ensure_ascii=False), encoding="utf-8")
        registros = [{"ano": int(a), **r} for a, rs in registros_por_ano.items() for r in rs]
        print(f"   {n:,} registros")
    DADOS.mkdir(exist_ok=True)
    (DADOS / "emendas_autoria.json").write_text(
        json.dumps(registros, ensure_ascii=False), encoding="utf-8")

    # 2) resolve o partido de cada autor único (Câmara p/ deputados, Senado p/ senadores;
    #    bancadas/lideranças já trazem o partido no próprio nome)
    def norm(s):
        import unicodedata
        s = unicodedata.normalize("NFD", s or "")
        return "".join(c for c in s if not unicodedata.combining(c)).strip().upper()

    partido_cache = {}
    try:
        partido_cache = json.loads((DADOS / "partido_autor.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        pass

    # listas completas de parlamentares (poucas requisições, casamento em memória)
    import difflib
    parlamentares = {}  # nome normalizado -> partido
    if (DADOS / "parlamentares_cache.json").exists():
        parlamentares = json.loads((DADOS / "parlamentares_cache.json").read_text(encoding="utf-8"))
    else:
        print("== baixando listas de deputados (legislaturas 56 e 57)…", flush=True)
        for leg in (56, 57):
            pagina = 1
            falhas = 0
            while pagina <= 80 and falhas < 5:
                try:
                    with urllib.request.urlopen(
                        f"https://dadosabertos.camara.leg.br/api/v2/deputados?idLegislatura={leg}&pagina={pagina}&itens=100",
                        timeout=30) as r:
                        d = json.loads(r.read().decode("utf-8"))
                except Exception as e:
                    falhas += 1
                    time.sleep(3 * falhas)
                    continue
                dados = d.get("dados", [])
                if not dados:
                    break
                for dep in dados:
                    parlamentares[norm(dep["nome"])] = dep.get("siglaPartido") or ""
                    parlamentares[norm(dep.get("nomeCivil", dep["nome"]))] = dep.get("siglaPartido") or ""
                pagina += 1
                time.sleep(0.1)
        print("== baixando senadores em exercício…", flush=True)
        for tent in range(4):
            try:
                with urllib.request.urlopen(
                    "https://dadosabertos.senado.leg.br/api/v2/senadores/atual", timeout=30) as r:
                    d = json.loads(r.read().decode("utf-8"))
                for sen in d.get("Parlamentares", {}).get("Parlamentar", []):
                    ident = sen.get("IdentificacaoParlamentar", {})
                    p_ = ident.get("SiglaPartidoParlamentar") or ""
                    parlamentares[norm(ident.get("NomeParlamentar", ""))] = p_
                    parlamentares[norm(ident.get("NomeCivilParlamentar", ""))] = p_
                break
            except Exception as e:
                print(f"   senadores: tentativa {tent+1} falhou ({e})", flush=True)
                time.sleep(5)
        (DADOS / "parlamentares_cache.json").write_text(json.dumps(parlamentares, ensure_ascii=False), encoding="utf-8")
    print(f"   {len(parlamentares):,} parlamentares na base de partidos")

    manual = {}
    manual_path = DADOS / "mapeamento_manual_partidos.json"
    if manual_path.exists():
        manual_raw = json.loads(manual_path.read_text(encoding="utf-8"))
        manual = {norm(k): v for k, v in manual_raw.items() if v}

    def partido_de(autor):
        n = norm(autor)
        if n in manual:
            return manual[n]
        if n in partido_cache:
            return partido_cache[n]
        # lideranças/bancadas nomeiam o partido
        if "PT" in n.split() or n.startswith("PT ") or "LIDERANCA DO PT" in n or n.endswith(" DO PT"):
            partido_cache[n] = "PT"
            return "PT"
        p = parlamentares.get(n)
        if not p:
            m = difflib.get_close_matches(n, parlamentares, n=1, cutoff=0.9)
            if m:
                p = parlamentares[m[0]]
        partido_cache[n] = p or "?"
        return partido_cache[n]

    print(f"== resolvendo partido de {len({r['autor'] for r in registros}):,} autores únicos…")
    pt_por_mun_ano = defaultdict(float)
    pt_por_mun_funcao = defaultdict(lambda: defaultdict(float))
    vistos = set()
    for r in registros:
        autor = r["autor"]
        if autor not in vistos:
            vistos.add(autor)
            print(f"   {len(vistos):,} autores resolvidos", end="\r", flush=True)
        if partido_de(autor) != "PT":
            continue
        nome_local, _, uf = r["local"].partition(" - ")
        uf = uf.strip()
        cd = cd_ibge_de(uf, nome_local)
        if not cd:
            continue
        pt_por_mun_ano[(cd, r["ano"])] += r["valor"]
        pt_por_mun_funcao[(cd, r["ano"])][r.get("funcao", "")] += r["valor"]
    print()
    (DADOS / "partido_autor.json").write_text(json.dumps(partido_cache, ensure_ascii=False), encoding="utf-8")

    # 3) reescreve feitos.json: emendas passam a ser só PT
    caminho = RAIZ / "dados_api" / "feitos.json"
    feitos = json.loads(caminho.read_text(encoding="utf-8"))
    n_mun = 0
    for cd, fm in feitos["municipio"].items():
        por_ano = {str(a): round(v, 2) for (c, a), v in pt_por_mun_ano.items() if c == cd and v > 0}
        tot = sum(por_ano.values())
        fm["emendas_pt"] = {"por_ano": por_ano, "total_2022_2026": round(tot, 2)}
        if tot > 0:
            n_mun += 1
            extra = f"Entre 2022 e 2026, emendas de autoria do PT já viraram {fmt_r(tot)} na sua cidade."
            if extra not in fm["argumentos"]:
                fm["argumentos"] = [extra] + fm["argumentos"]
    caminho.write_text(json.dumps(feitos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"feitos.json atualizado: {n_mun:,} municípios com emendas de PT no período")


def br_float(s):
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


def cd_ibge_de(uf, nome_tesouro):
    cdmap = json.loads((RAIZ / "data" / "indice_cdmap.json").read_text(encoding="utf-8"))
    n = norm(nome_tesouro)
    return cdmap.get(f"{uf}|{n}")


def fmt_r(o):
    if o >= 1e6:
        return f"R$ {o/1e6:,.0f} milhões".replace(",", ".")
    if o >= 1e3:
        return f"R$ {o/1e3:,.0f} mil".replace(",", ".")
    return f"R$ {o:,.0f}".replace(",", ".")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "obras":
        obras()
    elif cmd == "emendas-pt":
        emendas_pt()
    else:
        print(__doc__)
