#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Leva Lula — servidor.

Serve o site (pasta site/) e uma API de consultas pontuais. O dataset completo
fica em dados_api/ FORA da raiz web: o front nunca baixa tudo, só o que pedir.

  ./.venv/bin/uvicorn servidor:app --host 0.0.0.0 --port 8000
"""
import heapq
import html as html_lib
import json
import logging
import math
import os
import re
import threading
import time
import unicodedata
from collections import defaultdict, deque
from pathlib import Path
from typing import NamedTuple
from urllib.request import Request as UrlRequest, urlopen

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import diagnostico as dg

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "dados_api"
SITE = RAIZ / "site"

UFES = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split()
PREFIXO_IBGE_UF = {"12": "AC", "27": "AL", "16": "AP", "13": "AM", "29": "BA", "23": "CE",
                   "53": "DF", "32": "ES", "52": "GO", "21": "MA", "31": "MG", "50": "MS",
                   "51": "MT", "15": "PA", "25": "PB", "26": "PE", "22": "PI", "41": "PR", "33": "RJ",
                   "24": "RN", "11": "RO", "14": "RR", "43": "RS", "42": "SC", "28": "SE",
                   "35": "SP", "17": "TO"}

RE_CD = re.compile(r"^\d{7}$")
RE_G = re.compile(r"^[A-Za-z0-9:]{1,24}$")

log = logging.getLogger("levalula")
app = FastAPI(title="Leva Lula", docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(Exception)
async def erro_interno(request: Request, exc: Exception):
    log.exception("erro inesperado em %s", request.url.path)
    return JSONResponse({"detail": "Erro interno."}, status_code=500)


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().upper()


# ---------------------------------------------------------------- arquivos "vivos"
class Vivo:
    """Cache de JSON em disco com recarga por mtime (o pipeline/LLM escreve por cima)."""

    def __init__(self):
        self._d = {}  # Path -> (mtime_ns, valor)
        self._ruins = {}  # Path -> mtime_ns de um arquivo ilegível (não relê até o mtime mudar)
        self._lock = threading.Lock()

    def peek(self, path: Path):
        """Valor já em cache, sem tocar no disco."""
        item = self._d.get(path)
        return item[1] if item else None

    def get(self, path: Path, transform=None):
        """None se o arquivo não existe (ou nunca foi legível); se o JSON for pego no meio
        de uma escrita, mantém a versão anterior até o próximo mtime."""
        try:
            mtime = path.stat().st_mtime_ns
        except OSError:
            self._d.pop(path, None)
            self._ruins.pop(path, None)
            return None
        item = self._d.get(path)
        if item and item[0] == mtime:
            return item[1]
        if self._ruins.get(path) == mtime:
            return item[1] if item else None
        with self._lock:
            item = self._d.get(path)
            if item and item[0] == mtime:
                return item[1]
            try:
                bruto = json.loads(path.read_text(encoding="utf-8"))
                valor = transform(bruto) if transform else bruto
            except (ValueError, OSError):  # JSONDecodeError e UnicodeDecodeError são ValueError
                self._ruins[path] = mtime
                return item[1] if item else None
            self._ruins.pop(path, None)
            self._d[path] = (mtime, valor)
            return valor


_vivo = Vivo()


def _json_vivo(nome: str):
    return _vivo.get(DADOS / nome)


# ---------------------------------------------------------------- índice de cidades
def _monta_indice(bruto):
    if isinstance(bruto, dict) and bruto.get("v") == 2 and isinstance(bruto.get("cidades"), list):
        lista = [(c["nome"], c["uf"], c["cd"], c.get("aptos")) for c in bruto["cidades"]]
    else:  # formato antigo {nome: {uf, cd, norm}} (sem aptos)
        lista = [(nm, v["uf"], v["cd"], None) for nm, v in bruto.items()]
    itens = [{"nome": nm, "uf": uf, "cd": cd, "norm": norm(nm), "aptos": ap if isinstance(ap, int) else 0}
             for nm, uf, cd, ap in lista]
    return {"itens": itens, "por_cd": {i["cd"]: (i["nome"], i["uf"]) for i in itens}}


def indice():
    return _vivo.get(DADOS / "indice.json", _monta_indice) or {"itens": [], "por_cd": {}}


# ---------------------------------------------------------------- feitos
def feitos_de(cd: str):
    feitos = _json_vivo("feitos.json")
    if not feitos:
        return None
    f = feitos.get("municipio", {}).get(cd)
    if not f:
        return None
    args_llm = (_json_vivo("argumentos_llm.json") or {}).get(cd)
    argumentos = args_llm or f.get("argumentos", [])
    tot_pt = f.get("emendas_pt", {}).get("total_2022_2026", 0)
    if tot_pt > 0:
        tot_ger = f.get("emendas", {}).get("total_2022_2026", 0)

        def fmt_r(v):
            if v >= 1e6:
                return f"R$ {v/1e6:,.1f} milhões".replace(",", "X").replace(".", ",").replace("X", ".")
            return f"R$ {v:,.0f}".replace(",", ".")
        linha_pt = (f"Emendas de autoria do PT já viraram {fmt_r(tot_pt)} na cidade entre 2022 e 2026 "
                    f"(dos {fmt_r(tot_ger)} de emendas no total).")
        argumentos = [linha_pt] + [a for a in argumentos if a != linha_pt]
    return {"argumentos": argumentos,
            "origem_argumentos": "llm" if args_llm else "base",
            "emendas": f.get("emendas", {}), "emendas_pt": f.get("emendas_pt", {}),
            "investimentos": f.get("investimentos", {}),
            "obras_bairro": f.get("obras_bairro", []),
            "fonte": feitos.get("fonte"), "periodo": feitos.get("periodo")}


# ---------------------------------------------------------------- social
def social_de(cd: str):
    """Bolsa Família, BPC, população 60+ e ocupados até 1 salário mínimo da cidade (dados_api/social.json), ou None sem dados."""
    social = _json_vivo("social.json")
    if not social:
        return None
    m = social.get("municipio", {}).get(cd)
    if not m:
        return None
    ref, fontes = social.get("ref", {}), social.get("fontes", {})
    out = {}
    if "bf" in m:
        out["bf"] = {**m["bf"], "ref": ref.get("bolsa_familia")}
    if "bpc" in m:
        out["bpc"] = {**m["bpc"], "ref": ref.get("bpc")}
    if "pop_60" in m:
        out["pop_60"] = m["pop_60"]
    if "trab_1sm" in m:
        out["trab_1sm"] = m["trab_1sm"]
    if not out:
        return None
    out["fontes"] = fontes
    return out


# ---------------------------------------------------------------- dados por UF
def _monta_uf(bruto):
    por_mun, por_g = defaultdict(list), {}
    for b in bruto.get("bairro", []):
        por_mun[b["mun"]].append(b)
        por_g[(b["mun"], b["g"])] = b
    return {"municipio": bruto.get("municipio", {}), "por_mun": dict(por_mun), "por_g": por_g,
            "cidades": {}}  # cidades: memo por cd (descartado junto com a UF quando o arquivo muda)


def dados_uf(uf):
    p = DADOS / f"{uf}.json"
    if uf not in UFES or not p.exists():
        raise HTTPException(404, f"UF {uf} sem dados")
    d = _vivo.get(p, _monta_uf)
    if d is None:
        raise HTTPException(503, "Dados temporariamente indisponíveis — tenta de novo em instantes.")
    return d


def uf_de(cd):
    return PREFIXO_IBGE_UF.get(cd[:2])


# ---------------------------------------------------------------- extras (dados_api/extra/{UF}.json)
# Formato: {"municipio": {cd: {"br", "nu", "outros", "bairros": {g: {"br", "nu", "outros", "locais"}}}}}
class Ponto(NamedTuple):
    """Local de votação com coordenada, para o /api/perto."""
    g: str
    local: str
    lat: float
    lng: float


def _monta_extra(bruto):
    """O JSON de extras já é indexado por município e bairro; só pré-monta os pontos de cada município
    (quando o arquivo é carregado, não a cada requisição)."""
    municipios = bruto.get("municipio", {}) if isinstance(bruto, dict) else {}
    pontos = {cd: [Ponto(g, loc.get("nome") or "", loc["lat"], loc["lng"])
                   for g, e in m.get("bairros", {}).items() for loc in e.get("locais", [])
                   if loc.get("lat") is not None and loc.get("lng") is not None]
              for cd, m in municipios.items()}
    return {"municipio": municipios, "pontos": pontos}


def extra_uf(uf):
    """Extras da UF (brancos, nulos, demais candidatos, locais de votação) ou None se o arquivo não existe."""
    if uf not in UFES:
        return None
    return _vivo.get(DADOS / "extra" / f"{uf}.json", _monta_extra)


def extras_de(cd, g=None):
    """Extras do município `cd` (br, nu, outros) ou, com `g`, do bairro (br, nu, outros, locais). {} se não há."""
    x = extra_uf(uf_de(cd))
    m = x["municipio"].get(cd) if x else None
    if not m:
        return {}
    if g is None:
        return {k: v for k, v in m.items() if k != "bairros"}
    return m.get("bairros", {}).get(g, {})


def _dados_ou_none(cd):
    uf = uf_de(cd)
    if not uf:
        return None
    try:
        return dados_uf(uf)
    except HTTPException:
        return None


def mapa_de(cd):
    uf = uf_de(cd)
    if not uf:
        return None
    m = _vivo.get(DADOS / "mapa" / f"{uf}.json")
    return m.get(cd) if isinstance(m, dict) else None


# ---------------------------------------------------------------- montagem das respostas
def resumo_bairro(b, mun):
    return {"g": b["g"], "nome": dg.nome_exibicao(b), "rural": b.get("rural"), "renda": b.get("renda"),
            "faixa": b.get("faixa"), "lula": b.get("lula"), "flavio": b.get("flavio"),
            "p_lula": b.get("p_lula"), "p_flavio": b.get("p_flavio"), "aptos": b.get("aptos"),
            "abst": b.get("abst"), "p_abst": b.get("p_abst"), "tipo": dg.tipo_de(b, mun),
            "queda": dg.queda_de(b), "perdidos": dg.perdidos_de(b)}


def completo_bairro(b, mun):
    return {**resumo_bairro(b, mun), "validos": b.get("validos"), "v22": b.get("v22"),
            "diag": dg.diagnosticar(b, mun)}


def montar_bairro(cd, b, mun):
    """Bairro completo + extras (brancos, nulos, demais candidatos, locais)."""
    return {**completo_bairro(b, mun), **extras_de(cd, b["g"])}


def nome_cidade(cd, reserva=None):
    """(nome, uf) pelo índice; sem ele, o nome de reserva (ex.: ViaCEP) ou o próprio código."""
    achado = indice()["por_cd"].get(cd)
    if achado:
        return achado
    return (reserva or cd), uf_de(cd)


def montar_cidade(cd, d, nome_reserva=None):
    mun = d["municipio"].get(cd)
    if not mun:
        return None
    base = d["cidades"].get(cd)
    if base is None:
        brs = d["por_mun"].get(cd, [])
        base = {"resumo": {k: v for k, v in mun.items() if k not in ("bairros", "unidade")},
                "bairros": [resumo_bairro(b, mun) for b in brs],
                "alvos": dg.alvos(brs, mun)}
        d["cidades"][cd] = base
    nome, uf = nome_cidade(cd, nome_reserva)
    # o memo `base` fica intocado: o resumo ganha br/nu/outros numa cópia
    base = {**base, "resumo": {**base["resumo"], **extras_de(cd)}}
    return {"cd": cd, "nome": nome, "uf": uf, "unidade": mun.get("unidade") or "bairro",
            **base, "feitos": feitos_de(cd),
            "social": social_de(cd),
            "tem_mapa": mapa_de(cd) is not None}


def similar(a, b):
    """Dice de bigramas (mesma métrica usada no front antigo)."""
    if a == b:
        return 1.0
    if len(a) < 2 or len(b) < 2:
        return 0.0
    def bg(s):
        d = defaultdict(int)
        for i in range(len(s) - 1):
            d[s[i:i + 2]] += 1
        return d
    ba, bb = bg(a), bg(b)
    hit = sum(min(v, bb.get(k, 0)) for k, v in ba.items())
    tot = sum(ba.values()) + sum(bb.values())
    return (2 * hit / tot) if tot else 0.0


def achar_bairro(bairros, nome_cep):
    """Nome do bairro dos Correios -> linha na base (exato -> TSE -> similaridade)."""
    if not nome_cep:
        return None, None
    alvo = norm(nome_cep)
    for b in bairros:
        if norm(b.get("nome")) == alvo:
            return b, "exato"
    for b in bairros:
        for t in (b.get("tse") or "").split("|"):
            if t and norm(t) == alvo:
                return b, "tse"
    melhor, melhor_s = None, 0.0
    for b in bairros:
        for cand in [b.get("nome", "")] + (b.get("tse") or "").split("|"):
            if cand:
                s = similar(norm(cand), alvo)
                if s > melhor_s:
                    melhor, melhor_s = b, s
    if melhor_s >= 0.66:
        return melhor, "similar"
    return None, None


# ---------------------------------------------------------------- ViaCEP (cache só de respostas confirmadas)
class ViaCepIndisponivel(Exception):
    """Falha de rede/timeout/resposta inválida: não deve ser cacheada."""


VIACEP_TTL = 24 * 3600
VIACEP_MAX = 8000
_viacep_cache = {}  # cep -> (timestamp, resposta)
_viacep_lock = threading.Lock()


def _viacep_busca(cep: str):
    req = UrlRequest(f"https://viacep.com.br/ws/{cep}/json/", headers={"User-Agent": "levalula/1.0"})
    try:
        with urlopen(req, timeout=10) as r:
            dados = json.loads(r.read().decode("utf-8"))
    except Exception as e:
        raise ViaCepIndisponivel(str(e)) from e
    if not isinstance(dados, dict):
        raise ViaCepIndisponivel("resposta inesperada")
    return dados


def viacep(cep: str):
    """Resposta do ViaCEP (dict; {"erro": ...} = CEP inexistente confirmado).
    Levanta ViaCepIndisponivel em falha de rede — e nunca cacheia falhas."""
    agora = time.time()
    with _viacep_lock:
        hit = _viacep_cache.get(cep)
        if hit and agora - hit[0] < VIACEP_TTL:
            return hit[1]
    dados = _viacep_busca(cep)
    if not dados.get("erro") and not dados.get("cep"):
        raise ViaCepIndisponivel("resposta sem CEP")
    with _viacep_lock:
        if len(_viacep_cache) >= VIACEP_MAX:
            vencidos = [k for k, (t, _) in _viacep_cache.items() if agora - t >= VIACEP_TTL]
            for k in vencidos:
                del _viacep_cache[k]
            while len(_viacep_cache) >= VIACEP_MAX:  # ainda cheio: descarta o mais antigo
                del _viacep_cache[next(iter(_viacep_cache))]
        _viacep_cache[cep] = (agora, dados)
    return dados


# ---------------------------------------------------------------- rate limit simples
_JANELAS = defaultdict(deque)
_limite_lock = threading.Lock()
_limite_varrido = [0.0]
LIMITE = 120  # requisições por minuto por IP
JANELA = 60


LIMITE_CHAVES = 50_000


def ip_de(request: Request):
    # Usa o ÚLTIMO valor de X-Forwarded-For: é o que o proxy mais próximo acrescentou (o primeiro
    # é forjável pelo cliente). Quantos saltos são confiáveis depende do proxy da hospedagem:
    # com mais de um proxy na frente, ajuste para o N-ésimo valor a partir do fim.
    xff = request.headers.get("x-forwarded-for")
    if xff:
        ultimo = xff.split(",")[-1].strip()[:64]
        if ultimo:
            return ultimo
    return (request.client.host if request.client else "?")[:64]


def _varre_janelas(agora):
    for k in [k for k, j in _JANELAS.items() if not j or agora - j[-1] > JANELA]:
        del _JANELAS[k]


def limite(request: Request):
    ip = ip_de(request)
    agora = time.time()
    with _limite_lock:
        if agora - _limite_varrido[0] > JANELA:  # limpa IPs sem requisição recente
            _limite_varrido[0] = agora
            _varre_janelas(agora)
        if ip not in _JANELAS and len(_JANELAS) >= LIMITE_CHAVES:
            _varre_janelas(agora)
            if len(_JANELAS) >= LIMITE_CHAVES:  # ainda cheio: descarta as mais antigas
                antigas = sorted(_JANELAS, key=lambda k: _JANELAS[k][-1] if _JANELAS[k] else 0)
                for k in antigas[:max(1, LIMITE_CHAVES // 10)]:
                    del _JANELAS[k]
        j = _JANELAS[ip]
        while j and agora - j[0] > JANELA:
            j.popleft()
        if len(j) >= LIMITE:
            raise HTTPException(429, "Muitas consultas — aguarde um minuto.")
        j.append(agora)


def _exige_cd(cd):
    if not RE_CD.match(cd or ""):
        raise HTTPException(400, "Código IBGE deve ter 7 dígitos.")
    if not uf_de(cd):
        raise HTTPException(404, "Código fora da área coberta.")


# ---------------------------------------------------------------- API
@app.get("/api/cidades")
def cidades(request: Request, q: str = ""):
    limite(request)
    alvo = norm(q)
    if len(alvo) < 3:
        return {"cidades": []}

    achados = []
    for it in indice()["itens"]:
        if it["norm"] == alvo:
            achados.append((0, it))
        elif it["norm"].startswith(alvo):
            achados.append((1, it))
        elif alvo in it["norm"]:
            achados.append((2, it))
    # determinístico: grupo (exato, começa, contém) > aptos decrescente > nome > UF
    achados.sort(key=lambda r: (r[0], -r[1]["aptos"], r[1]["norm"], r[1]["uf"]))
    return {"cidades": [{"nome": it["nome"], "uf": it["uf"], "cd": it["cd"]} for _, it in achados[:8]]}


@app.get("/api/cep/{cep}")
def por_cep(cep: str, request: Request):
    limite(request)
    cep = re.sub(r"\D", "", cep)
    if len(cep) != 8:
        raise HTTPException(400, "CEP deve ter 8 dígitos.")
    try:
        end = viacep(cep)
    except ViaCepIndisponivel:
        raise HTTPException(503, "Não consegui consultar o CEP agora — tenta de novo em instantes.")
    if end.get("erro"):
        raise HTTPException(404, "CEP não encontrado.")
    endereco = {k: end.get(k) or "" for k in ("logradouro", "bairro", "localidade", "uf")}
    cd = (end.get("ibge") or "")[:7]
    d = _dados_ou_none(cd) if RE_CD.match(cd) and endereco["uf"] in UFES else None
    cidade = montar_cidade(cd, d, endereco["localidade"]) if d else None
    bairro, como = None, None
    if cidade:
        mun = d["municipio"][cd]
        achado, como = achar_bairro(d["por_mun"].get(cd, []), endereco["bairro"])
        bairro = completo_bairro(achado, mun) if achado else None
    return {"endereco": endereco, "cidade": cidade, "bairro": bairro, "casamento": como}


@app.get("/api/municipio/{codigo}")
def municipio(codigo: str, request: Request):
    limite(request)
    codigo = re.sub(r"\D", "", codigo)
    _exige_cd(codigo)
    cidade = montar_cidade(codigo, dados_uf(uf_de(codigo)))
    if not cidade:
        raise HTTPException(404, "Município sem dados.")
    return {"cidade": cidade}


@app.get("/api/bairro/{cd}/{g}")
def bairro(cd: str, g: str, request: Request):
    limite(request)
    _exige_cd(cd)
    if not RE_G.match(g):
        raise HTTPException(400, "Código de bairro inválido.")
    d = dados_uf(uf_de(cd))
    b = d["por_g"].get((cd, g))
    if not b:
        raise HTTPException(404, "Bairro sem dados.")
    return {"bairro": montar_bairro(cd, b, d["municipio"].get(cd, {}))}


@app.get("/api/totais")
def totais(request: Request):
    limite(request)
    t = _json_vivo("totais.json")
    if not t:
        raise HTTPException(404, "Totais indisponíveis.")
    return t


PERTO_MAX_M = 30_000          # além disso, nenhum local "por perto"
PERTO_RAIO_MUN_M = 80_000     # todo município com centroide a até aqui entra como candidato (centroide de cidade
                              # grande fica longe de locais da própria borda)
PERTO_N_CENTROIDES = 3        # + os de centroide mais próximo (ponto em cidade pequena)
BRASIL_BBOX = (-34, 6, -74, -28)  # lat mín/máx, lng mín/máx


def _haversine_m(lat1, lng1, lat2, lng2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2)
    return 2 * 6371008.8 * math.asin(math.sqrt(min(1.0, a)))


def local_mais_proximo(lat, lng, geo, pontos_de):
    """Local de votação mais próximo de (lat, lng) entre os municípios candidatos, ou None se não há nenhum a
    até PERTO_MAX_M. `geo`: {cd: [lat, lng, uf]} (centroides); `pontos_de(uf, cd)`: iterável de Ponto do município.
    Devolve {"cd", "g", "local", "dist_m"} (dist_m em metros, sem arredondar)."""
    dist_cent = [(_haversine_m(lat, lng, v[0], v[1]), cd, v) for cd, v in geo.items()]
    candidatos = {cd: v for dm, cd, v in dist_cent if dm <= PERTO_RAIO_MUN_M}
    for dm, cd, v in heapq.nsmallest(PERTO_N_CENTROIDES, dist_cent, key=lambda t: t[0]):
        candidatos[cd] = v
    melhor = None
    for cd, (_, _, uf) in candidatos.items():
        for p in pontos_de(uf, cd):
            dist = _haversine_m(lat, lng, p.lat, p.lng)
            if melhor is None or dist < melhor["dist_m"]:
                melhor = {"cd": cd, "g": p.g, "local": p.local, "dist_m": dist}
    return melhor if melhor and melhor["dist_m"] <= PERTO_MAX_M else None


def _pontos_do_municipio(uf, cd):
    x = extra_uf(uf)
    return x["pontos"].get(cd, ()) if x else ()


@app.post("/api/perto")
def perto(request: Request, lat: float = Body(...), lng: float = Body(...)):
    """Local de votação mais próximo da coordenada. 404 fora do Brasil ou a mais de 30 km.
    POST com corpo JSON: a posição não entra na URL, então não cai em log de acesso."""
    limite(request)
    lat_min, lat_max, lng_min, lng_max = BRASIL_BBOX
    if not (lat_min <= lat <= lat_max and lng_min <= lng <= lng_max):  # NaN/inf também caem aqui
        raise HTTPException(404, "Coordenada fora da área coberta.")
    geo = _json_vivo("geo.json")
    if not geo:
        raise HTTPException(404, "Localização indisponível.")
    achado = local_mais_proximo(lat, lng, geo, _pontos_do_municipio)
    if not achado:
        raise HTTPException(404, "Nenhum local de votação por perto.")
    cd, g = achado["cd"], achado["g"]
    d = _dados_ou_none(cd)
    b = d["por_g"].get((cd, g)) if d else None
    nome, uf = nome_cidade(cd)
    return {"cd": cd, "g": g, "nome": dg.nome_exibicao(b) if b else "", "cidade": nome, "uf": uf,
            "dist_m": int(round(achado["dist_m"])), "local": achado["local"]}


@app.get("/api/mapa/{cd}")
def mapa(cd: str, request: Request):
    limite(request)
    _exige_cd(cd)
    m = mapa_de(cd)
    if m is None:
        raise HTTPException(404, "Mapa indisponível para este município.")
    return m


# ---------------------------------------------------------------- páginas compartilháveis (/b, /c)
_index_cache = [None, None]  # [mtime_ns, texto]


def _index_html():
    p = SITE / "index.html"
    mt = p.stat().st_mtime_ns
    if _index_cache[0] != mt:
        _index_cache[:] = [mt, p.read_text(encoding="utf-8")]
    return _index_cache[1]


def _edita_meta(doc, atributo, valor, novo_conteudo):
    """Troca o content= da <meta> cujo `atributo` (name/property) vale `valor`. `novo_conteudo` é uma
    string ou uma função (conteudo_atual) -> string|None (None = não mexe). Sem a tag, não faz nada."""
    tag = re.compile(r"<meta\b[^>]*?\b%s\s*=\s*([\"'])%s\1[^>]*>" % (atributo, re.escape(valor)), re.I)
    attr = re.compile(r"(\bcontent\s*=\s*)([\"'])(.*?)\2", re.I | re.S)

    def sub_tag(m):
        t = m.group(0)
        am = attr.search(t)
        if not am:
            return t
        novo = novo_conteudo(html_lib.unescape(am.group(3))) if callable(novo_conteudo) else novo_conteudo
        if novo is None:
            return t
        return t[:am.start()] + f'{am.group(1)}"{html_lib.escape(novo, quote=True)}"' + t[am.end():]
    return tag.sub(sub_tag, doc, count=1)


def _origem_publica(request: Request):
    """Origem pública do site: PUBLIC_URL, senão X-Forwarded-Proto/Host, senão request.base_url."""
    fixa = os.environ.get("PUBLIC_URL", "").strip().rstrip("/")
    if fixa:
        return fixa
    host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    if host:
        proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip() or request.url.scheme
        return f"{proto}://{host}"
    return str(request.base_url).rstrip("/")


def _pagina_com_meta(request, titulo, descricao):
    origem = _origem_publica(request)
    doc = _index_html()
    doc = re.sub(r"(<title\b[^>]*>).*?(</title>)", lambda m: m.group(1) + html_lib.escape(titulo) + m.group(2),
                 doc, count=1, flags=re.I | re.S)
    doc = _edita_meta(doc, "name", "description", descricao)
    doc = _edita_meta(doc, "property", "og:title", titulo)
    doc = _edita_meta(doc, "property", "og:description", descricao)
    doc = _edita_meta(doc, "property", "og:image",
                      lambda atual: None if not atual or re.match(r"(?i)https?://", atual)
                      else f"{origem}/{atual.lstrip('/')}")
    doc = _edita_meta(doc, "property", "og:url", f"{origem}{request.url.path}")
    return HTMLResponse(doc)


def _pct_int(x):
    """Percentual inteiro, metade para cima (25,5 -> 26), sem o arredondamento bancário do round()."""
    return "—" if x is None else f"{math.floor(x + 0.5)}%"


# vistas (abas) das páginas /b e /c: sufixo da URL -> prefixo do título; sem sufixo é o placar
PREFIXO_ABA = {"agir": "O que fazer em ", "lambes": "Lambe-lambe pra colar em ", "bairros": "Mapa e bairros: "}


def _titulo(local, p_lula, p_flavio, aba=None):
    return f"{PREFIXO_ABA.get(aba, '')}{local} — Lula {_pct_int(p_lula)} × {dg.CANDIDATO} {_pct_int(p_flavio)} | Leva Lula"


def _plural(n, singular, plural):
    return f"{n} {singular if n == 1 else plural}"


def _exige_aba(aba):
    if aba is not None and aba not in PREFIXO_ABA:
        raise HTTPException(404, "Página não encontrada.")


def _resposta_bairro(cd, g, request, aba=None):
    """Página do bairro (placar ou uma das vistas): index.html com as metas do bairro; sem dado, o index puro."""
    if not (RE_CD.match(cd) and RE_G.match(g)):
        raise HTTPException(404, "Página não encontrada.")
    _exige_aba(aba)
    try:
        d = _dados_ou_none(cd)
        b = d["por_g"].get((cd, g)) if d else None
        if b:
            nome, uf = nome_cidade(cd)
            diag = dg.diagnosticar(b, d["municipio"].get(cd, {}))
            local = f"{dg.nome_exibicao(b)}, {nome}/{uf}"
            desc = (f"{diag['rotulo']}: {local}. Lula {dg.pct(b.get('p_lula'))} × {dg.CANDIDATO} "
                    f"{dg.pct(b.get('p_flavio'))}; abstenção de {dg.pct(b.get('p_abst'))} "
                    f"({dg.fmt(b.get('abst'))} eleitores em casa). Veja o diagnóstico e o que fazer.")
            return _pagina_com_meta(request, _titulo(local, b.get("p_lula"), b.get("p_flavio"), aba), desc)
    except Exception:
        log.exception("falha ao montar meta de /b/%s/%s", cd, g)
    return HTMLResponse(_index_html())


def _resposta_cidade(cd, request, aba=None):
    """Página da cidade (placar ou uma das vistas): index.html com as metas da cidade; sem dado, o index puro."""
    if not RE_CD.match(cd):
        raise HTTPException(404, "Página não encontrada.")
    _exige_aba(aba)
    try:
        d = _dados_ou_none(cd)
        mun = d["municipio"].get(cd) if d else None
        if mun:
            nome, uf = nome_cidade(cd)
            al = montar_cidade(cd, d)["alvos"]
            local = f"{nome}/{uf}"
            desc = (f"Mapa de bairros de {local}: Lula {dg.pct(mun.get('p_lula'))} × {dg.CANDIDATO} "
                    f"{dg.pct(mun.get('p_flavio'))}, abstenção de {dg.pct(mun.get('p_abst'))}.")
            partes = []
            if al["virar"]:
                n = len(al["virar"])
                partes.append(_plural(n, "bairro popular", "bairros populares") + " onde Lula pode virar")
            if al["urna"]:
                partes.append(_plural(len(al["urna"]), "bairro", "bairros") + " pra levar à urna")
            if partes:
                desc += " " + " e ".join(partes) + "."
            return _pagina_com_meta(request, _titulo(local, mun.get("p_lula"), mun.get("p_flavio"), aba), desc)
    except Exception:
        log.exception("falha ao montar meta de /c/%s", cd)
    return HTMLResponse(_index_html())


@app.api_route("/b/{cd}/{g}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def pagina_bairro(cd: str, g: str, request: Request):
    return _resposta_bairro(cd, g, request)


@app.api_route("/b/{cd}/{g}/{aba}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def pagina_bairro_aba(cd: str, g: str, aba: str, request: Request):
    return _resposta_bairro(cd, g, request, aba)


@app.api_route("/c/{cd}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def pagina_cidade(cd: str, request: Request):
    return _resposta_cidade(cd, request)


@app.api_route("/c/{cd}/{aba}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def pagina_cidade_aba(cd: str, aba: str, request: Request):
    return _resposta_cidade(cd, request, aba)


@app.api_route("/simulador", methods=["GET", "HEAD"], response_class=HTMLResponse)
@app.api_route("/simulador/", methods=["GET", "HEAD"], response_class=HTMLResponse)
def pagina_simulador(request: Request):
    return _pagina_com_meta(
        request, "Simulador da virada | Leva Lula",
        "Simule a virada: quantos votos faltam e onde buscá-los, bairro a bairro, "
        "virando voto e levando quem ficou em casa à urna.")


@app.get("/api/debug-bundle")
def debug_bundle():
    import os
    p = Path(__file__).resolve().parent
    d = p / "dados_api"
    return {"raiz": str(p), "dados_api_existe": d.exists(),
            "tem_feitos": (d / "feitos.json").exists(), "tem_argumentos": (d / "argumentos_llm.json").exists(), "n_arquivos": len(os.listdir(d)) if d.exists() else 0}

# ---------------------------------------------------------------- site estático (por último)
app.mount("/", StaticFiles(directory=str(SITE), html=True), name="site")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8000)))
