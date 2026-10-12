# -*- coding: utf-8 -*-
"""
Extras por bairro (brancos, nulos, demais candidatos, locais de votação), totais por UF/Brasil e centroides.

Montados FORA da agregação padrão (pipeline_brasil.agregar), a partir do pertencimento que ela devolve
(`membros[(município, grupo)] = [chaves dos locais]`) e dos votos/eleitorado brutos. Sem efeito colateral ao importar:
as funções são puras, exceto `gravar_extras`, que escreve em dados_api/.

Saída (dados_api/extra/{UF}.json):
  {"municipio": {"<cd>": {"br", "nu", "outros": [{"nome","votos"}],
                          "bairros": {"<g>": {"br", "nu", "outros", "locais": [...]}}}}}
"""
import json
import re
from collections import defaultdict

from comum import BRANCO, CAMPOS, FLAVIO, LULA, NULO, contar, contar_grupo, fechar, norm, somar

_MINUSC = {"da", "das", "de", "di", "do", "dos", "du", "e", "em", "na", "nas", "no", "nos", "d"}
_SIGLAS = {"ee", "emei", "emef", "emeif", "emeb", "emee", "emefi", "emeef", "emeief", "ceim", "emeie", "cei", "cmei", "cemei", "caic", "ciep", "ceu", "ubs", "ufu", "ufmg",
           "usp", "unip", "sesi", "senai", "senac", "sesc", "ifmg", "if", "cefet", "pm", "ceeja", "eja", "apae",
           "cras", "ong", "uemg", "unesp", "uerj", "ufrj", "faetec"}
_ROMANO = re.compile(r"^(X{0,3})(IX|IV|V?I{0,3})$")
_URNA = {"RONALDO RAMOS CAIADO": "Ronaldo Caiado", "ROMEU ZEMA NETO": "Romeu Zema",
         "RENAN ANTONIO FERREIRA DOS SANTOS": "Renan Santos", "AUGUSTO JORGE CURY": "Augusto Cury",
         "SAMARA MARTINS DA SILVA FEITOSA": "Samara Martins", "HERTZ DA CONCEICAO DIAS": "Hertz Dias",
         "EDMILSON SILVA COSTA": "Edmilson Costa"}
_VOGAL = re.compile(r"[aeiouáàâãéêíóôõú]", re.I)
_IBGE = re.compile(r"\d{7}")


def titulo(s):
    """Caixa de título razoável para nomes de local e endereços do TSE (tudo em maiúsculas)."""
    s = (s or "").strip()
    primeira = [True]

    def romano(w, fim):
        """Algarismo romano (I a XXX) como palavra isolada: "Joao XXIII", "Pio XII". Nunca o 1º termo do nome
        ("Vi", "Xi"...); um "I" só vale no fim do nome. Palavras comuns de 1-2 letras (di, li, mi, ci) nem casam o regex."""
        u = w.upper()
        return bool(u) and bool(_ROMANO.match(u)) and not primeira[0] and (u != "I" or fim)

    def repl(m):
        w, ini = m.group(0).lower(), m.start()
        antes = m.string[ini - 1] if ini else ""
        depois = m.string[m.end()] if m.end() < len(m.string) else ""
        fim = not re.search(r"[^\W\d_]", m.string[m.end():])
        if antes.isdigit() or (len(w) == 1 and depois == "."):
            r = w.upper()                      # "3A", "10B", "E.E."
        elif romano(w, fim):
            r = w.upper()
        elif w in _SIGLAS or (len(w) >= 2 and not _VOGAL.search(w) and w not in ("dr", "sr", "pr", "sts")):
            r = w.upper()
        elif w in _MINUSC and not primeira[0]:
            r = w
        else:
            r = w.capitalize()
        primeira[0] = False
        return r
    return re.sub(r"[^\W\d_]+", repl, s.lower() if s else s)


def nome_urna(nm):
    return _URNA.get(norm(nm)) or titulo(nm)


def coord(x, lo, hi):
    return round(x, 5) if x is not None and lo <= x <= hi else None


def local_extra(k, v, e):
    """Registro de um local de votação (mesmos números que entram na agregação do bairro).
    k = (uf, município, zona, local); v = votos {NR_VOTAVEL: votos}; e = eleitorado do local (aptos, lat, lng, nome, end)."""
    c = fechar(contar(v, e.get("aptos", 0)))
    lat, lng = coord(e.get("lat"), -34.0, 6.5), coord(e.get("lng"), -74.5, -28.0)
    if lat is None or lng is None:  # coordenada incompleta ou sentinela do TSE (-1): nenhuma das duas vale
        lat = lng = None
    return {"nome": titulo(e.get("nome")), "end": titulo(e.get("end")), "zona": int(k[2]),
            "lat": lat, "lng": lng,
            "aptos": c["aptos"], "abst": c["abst"],
            "lula": c["lula"], "flavio": c["flavio"], "validos": c["validos"],
            "br": c["br"], "nu": c["nu"]}


def lista_outros(acum, nomes):
    """{NR_VOTAVEL: votos} -> [{"nome","votos"}] por votos desc, sem zeros. `nomes`: NR_VOTAVEL -> NM_VOTAVEL."""
    itens = [(nomes.get(nr) and nome_urna(nomes[nr]) or f"Candidato {nr}", q) for nr, q in acum.items() if q > 0]
    return [{"nome": n, "votos": q} for n, q in sorted(itens, key=lambda x: (-x[1], x[0]))]


def acumular_outros(chaves, votos):
    """Votos dos demais candidatos (fora Lula, Flávio, branco e nulo) nos locais `chaves`: {NR_VOTAVEL: votos}."""
    acum = defaultdict(int)
    for k in chaves:
        for vot, q in votos.get(k, {}).items():
            if vot not in (LULA, FLAVIO, BRANCO, NULO):
                acum[vot] += q
    return acum


def _votos_a_buscar(l):
    return l["abst"] + l["br"] + l["nu"] + l["validos"] - l["lula"] - l["flavio"]


def _centroide(locais_com_coord):
    """Centroide [lat, lng] dos locais (lat, lng, aptos), ponderado pelos aptos (média simples se todos zeram)."""
    peso = sum(p[2] for p in locais_com_coord)
    if peso > 0:
        return (sum(p[0] * p[2] for p in locais_com_coord) / peso,
                sum(p[1] * p[2] for p in locais_com_coord) / peso)
    n = len(locais_com_coord)
    return sum(p[0] for p in locais_com_coord) / n, sum(p[1] for p in locais_com_coord) / n


def montar_uf(uf, linhas, membros, votos, elei, nomes):
    """Extras de uma UF. `linhas`/`membros` vêm de pipeline_brasil.agregar (passada de 2026); `votos`/`elei` são
    as passadas brutas e `nomes` o NR_VOTAVEL -> NM_VOTAVEL. Devolve
    {"municipios": {cd: {br, nu, outros, bairros}}, "total": totais da UF, "geo": {cd: [lat, lng, uf]}, "ignoradas": n}.
    Grupos de município sem código IBGE (7 dígitos) ficam de fora e são contados em `ignoradas`."""
    validas = [r for r in linhas if _IBGE.fullmatch(r["mun"])]
    por_mun = defaultdict(list)
    for r in validas:
        por_mun[r["mun"]].append(r["g"])
    municipios, totais_uf, geo = {}, [], {}
    for cd, gs in por_mun.items():
        bairros, totais_mun, pontos = {}, [], []
        for g in gs:
            ks = membros[(cd, g)]
            locais = [local_extra(k, votos.get(k, {}), elei.get(k, {})) for k in ks]
            c = contar_grupo(ks, votos, elei)
            outros = lista_outros(acumular_outros(ks, votos), nomes)
            totais_mun.append({**{f: c[f] for f in CAMPOS}, "outros": outros})
            bairros[g] = {"br": c["br"], "nu": c["nu"], "outros": outros,
                          "locais": sorted(locais, key=lambda l: (-_votos_a_buscar(l), l["nome"]))}
            pontos += [(l["lat"], l["lng"], l["aptos"]) for l in locais if l["lat"] is not None]
        tm = somar(totais_mun, CAMPOS, outros=True)
        municipios[cd] = {"br": tm["br"], "nu": tm["nu"], "outros": tm["outros"], "bairros": bairros}
        totais_uf += totais_mun
        if pontos:
            la, ln = _centroide(pontos)
            geo[cd] = [round(la, 4), round(ln, 4), uf]
    return {"municipios": municipios, "total": somar(totais_uf, CAMPOS, outros=True), "geo": geo,
            "ignoradas": len(linhas) - len(validas)}


def gravar_extras(raiz, por_uf, log=print):
    """raiz/extra/{UF}.json, raiz/totais.json e raiz/geo.json a partir de {uf: montar_uf(...)}. Só cria/atualiza
    estes arquivos; em execuções parciais (lista de UFs) preserva as demais UFs já presentes em totais.json e geo.json."""
    pasta = raiz / "extra"
    pasta.mkdir(parents=True, exist_ok=True)

    def grava(p, obj):
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(p)

    def le(p, padrao):
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return padrao
    tot_ufs = le(raiz / "totais.json", {}).get("ufs", {})
    geo = le(raiz / "geo.json", {})
    for uf, r in por_uf.items():
        if r["ignoradas"]:
            log(f"  AVISO {uf}: {r['ignoradas']} grupos sem código IBGE fora do extra/")
        grava(pasta / f"{uf}.json", {"municipio": r["municipios"]})
        tot_ufs[uf] = r["total"]
        geo.update(r["geo"])
        n_bairros = sum(len(m["bairros"]) for m in r["municipios"].values())
        n_locais = sum(len(b["locais"]) for m in r["municipios"].values() for b in m["bairros"].values())
        log(f"  {uf}: {n_bairros} bairros, {n_locais} locais -> extra/{uf}.json")
    grava(raiz / "totais.json", {"brasil": somar(tot_ufs.values(), CAMPOS, outros=True),
                                 "ufs": dict(sorted(tot_ufs.items()))})
    grava(raiz / "geo.json", dict(sorted(geo.items())))
    log(f"extras gravados: {len(tot_ufs)} UFs, {len(geo)} municípios em geo.json")
