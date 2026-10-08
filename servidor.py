#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Leva Lula — servidor.

Serve o site (pasta site/) e uma API de consultas pontuais. O dataset completo
fica em dados_api/ FORA da raiz web: o front nunca baixa tudo, só o que pedir.

  ./.venv/bin/uvicorn servidor:app --host 0.0.0.0 --port 8000
"""
import json
import re
import time
import unicodedata
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import Path
from urllib.request import Request as UrlRequest, urlopen

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "dados_api"
SITE = RAIZ / "site"

UFES = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split()
PREFIXO_IBGE_UF = {"12": "AC", "27": "AL", "16": "AP", "13": "AM", "29": "BA", "23": "CE",
                   "53": "DF", "32": "ES", "52": "GO", "21": "MA", "31": "MG", "50": "MS",
                   "51": "MT", "15": "PA", "25": "PB", "26": "PE", "22": "PI", "33": "RJ",
                   "24": "RN", "11": "RO", "14": "RR", "43": "RS", "42": "SC", "28": "SE",
                   "35": "SP", "17": "TO"}

app = FastAPI(title="Leva Lula", docs_url=None, redoc_url=None, openapi_url=None)


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().upper()


# ---------------------------------------------------------------- dados (lado servidor)
_indice = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
_indice_norm = defaultdict(list)  # nome normalizado -> [(nome exibido, {uf,cd,norm}), ...]
for nm, v in _indice.items():
    _indice_norm[norm(nm)].append((nm, v))

_uf_cache = {}
_arquivos_vivos = {}


def _json_vivo(nome: str):
    """Carrega JSON de dados_api uma vez; recarrega se o arquivo mudar (o LLM escreve por cima)."""
    p = DADOS / nome
    if not p.exists():
        return None
    mtime = p.stat().st_mtime
    if _arquivos_vivos.get(nome, (None, None))[0] != mtime:
        try:
            _arquivos_vivos[nome] = (mtime, json.loads(p.read_text(encoding="utf-8")))
        except json.JSONDecodeError:
            return _arquivos_vivos.get(nome, (None, None))[1]  # pego em escrita: usa o anterior
    return _arquivos_vivos[nome][1]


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


def dados_uf(uf):
    if uf not in _uf_cache:
        p = DADOS / f"{uf}.json"
        if not p.exists():
            raise HTTPException(404, f"UF {uf} sem dados")
        _uf_cache[uf] = json.loads(p.read_text(encoding="utf-8"))
    return _uf_cache[uf]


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


@lru_cache(maxsize=8192)
def viacep(cep: str):
    req = UrlRequest(f"https://viacep.com.br/ws/{cep}/json/", headers={"User-Agent": "levalula/1.0"})
    try:
        with urlopen(req, timeout=10) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return {"erro": True}


# ---------------------------------------------------------------- rate limit simples
_JANELAS = defaultdict(deque)
LIMITE = 60  # requisições por minuto por IP


def limite(request: Request):
    ip = request.client.host if request.client else "?"
    agora = time.time()
    j = _JANELAS[ip]
    while j and agora - j[0] > 60:
        j.popleft()
    if len(j) >= LIMITE:
        raise HTTPException(429, "Muitas consultas — aguarde um minuto.")
    j.append(agora)


# ---------------------------------------------------------------- API
@app.get("/api/cidades")
def cidades(request: Request, q: str = ""):
    limite(request)
    alvo = norm(q)
    if len(alvo) < 3:
        return {"cidades": []}
    def peso(item):
        try:
            return dados_uf(item[1]["uf"])["municipio"].get(item[1]["cd"], {}).get("aptos", 0) or 0
        except Exception:
            return 0

    começam, contêm = [], []
    for chave, itens in _indice_norm.items():
        if chave.startswith(alvo):
            começam.extend((nm, v) for nm, v in itens)
        elif alvo in chave:
            contêm.extend((nm, v) for nm, v in itens)
    começam.sort(key=peso, reverse=True)
    contêm.sort(key=peso, reverse=True)
    out = [{"nome": nm, **v} for nm, v in (começam + contêm)[:8]]
    return {"cidades": out}


@app.get("/api/cep/{cep}")
def por_cep(cep: str, request: Request):
    limite(request)
    cep = re.sub(r"\D", "", cep)
    if len(cep) != 8:
        raise HTTPException(400, "CEP deve ter 8 dígitos.")
    end = viacep(cep)
    if end.get("erro"):
        raise HTTPException(404, "CEP não encontrado.")
    uf = end.get("uf", "")
    cd = (end.get("ibge") or "")[:7]
    if uf not in UFES or not cd:
        raise HTTPException(404, "CEP fora da área coberta.")
    d = dados_uf(uf)
    mun = d["municipio"].get(cd)
    bairros = [b for b in d["bairro"] if b["mun"] == cd]
    bairro, como = achar_bairro(bairros, end.get("bairro", ""))
    return {"cep": cep, "endereco": end, "municipio": mun, "cdMunicipio": cd,
            "bairro": bairro, "casamento": como, "bairros": bairros,
            "feitos": feitos_de(cd)}


@app.get("/api/municipio/{codigo}")
def municipio(codigo: str, request: Request):
    limite(request)
    codigo = re.sub(r"\D", "", codigo)
    if len(codigo) != 7:
        raise HTTPException(400, "Código IBGE deve ter 7 dígitos.")
    uf = PREFIXO_IBGE_UF.get(codigo[:2])
    if not uf:
        raise HTTPException(404, "Código fora da área coberta.")
    d = dados_uf(uf)
    mun = d["municipio"].get(codigo)
    if not mun:
        raise HTTPException(404, "Município sem dados.")
    bairros = [b for b in d["bairro"] if b["mun"] == codigo]
    return {"municipio": mun, "cdMunicipio": codigo, "uf": uf, "bairros": bairros,
            "feitos": feitos_de(codigo)}


# ---------------------------------------------------------------- site estático (por último)
app.mount("/", StaticFiles(directory=str(SITE), html=True), name="site")


if __name__ == "__main__":
    import os

    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8000)))
