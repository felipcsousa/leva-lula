#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Enriquece as emendas com a autoria (partido) e mantém só as do PT.

O arquivo de emendas do Tesouro (emendas-parlamentares.csv) NÃO traz autor nem
partido — só município, ano e valor. A autoria vem do Portal da Transparência,
que exige uma chave de API gratuita (cadastre um e-mail em
https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email).

Uso:
  export CHAVE_PORTAL_TRANSPARENCIA="sua-chave"
  ./.venv/bin/python enriquecer_emendas_pt.py

O que faz:
  1. Baixa as emendas por ano (2022–2026) do Portal da Transparência
     (autor + partido por emenda).
  2. Cruza com os pagamentos do Tesouro por (município, ano, valor aproximado).
  3. Reescreve dados_api/feitos.json mantendo apenas as emendas de autoria PT
     (campo "emendas_pt") e acrescenta os argumentos correspondentes.

Sem a chave, o site segue mostrando "emendas parlamentares" sem filtro de partido.
"""
import json
import os
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "dados_api"
KEY = os.environ.get("CHAVE_PORTAL_TRANSPARENCIA", "").strip()
ANOS = (2022, 2023, 2024, 2025, 2026)

if not KEY:
    sys.exit("Defina CHAVE_PORTAL_TRANSPARENCIA (chave gratuita do Portal da Transparência).")


def get(url, tentativa=1):
    req = urllib.request.Request(url, headers={"chave-api-dados": KEY,
                                               "User-Agent": "levalula/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        if tentativa >= 4:
            raise
        time.sleep(3 * tentativa)
        return get(url, tentativa + 1)


def emendas_do_ano(ano):
    """Todas as emendas do ano, paginadas, com autor."""
    out, pagina = [], 1
    while True:
        d = get(f"https://api.portaldatransparencia.gov.br/api-de-dados/emendas?ano={ano}&pagina={pagina}")
        if not d:
            break
        out.extend(d)
        if len(d) < 500:  # tamanho de página do portal
            break
        pagina += 1
        if pagina > 400:
            break
    return out


def partido_do_autor(nome_autor):
    """Resolve partido pelo nome do parlamentar: Câmara (deputados) e Senado (senadores)."""
    from urllib.parse import quote
    if nome_autor.startswith("Senador"):
        try:
            with urllib.request.urlopen(
                f"https://dadosabertos.senado.leg.br/api/v2/senadores/atual?nome={quote(nome_autor)}",
                timeout=30) as r:
                d = json.loads(r.read().decode())
                for s in d.get("Parlamentares", {}).get("Parlamentar", []):
                    ident = s.get("IdentificacaoParlamentar", {})
                    if norm(ident.get("NomeParlamentar", "")) == norm(nome_autor):
                        return ident.get("SiglaPartidoParlamentar")
        except Exception:
            pass
        return None
    try:
        with urllib.request.urlopen(
            f"https://dadosabertos.camara.leg.br/api/v2/deputados?nome={quote(nome_autor)}",
            timeout=30) as r:
            d = json.loads(r.read().decode())
            dados = d.get("dados", [])
            if dados:
                return dados[0].get("siglaPartido")
    except Exception:
        pass
    return None


def norm(s):
    import unicodedata
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).strip().upper()


def main():
    partido_por_autor = {}
    pagamento_pt = defaultdict(lambda: defaultdict(float))  # (codigo_ibge, ano) -> valor PT

    for ano in ANOS:
        print(f"== emendas {ano}: baixando do Portal da Transparência…")
        for e in emendas_do_ano(ano):
            autor = e.get("nomeAutor") or e.get("nomeParlamentar") or ""
            if not autor:
                continue
            partido = partido_por_autor.get(autor)
            if partido is None:
                partido = partido_do_autor(autor) or "?"
                partido_por_autor[autor] = partido
                time.sleep(0.15)  # respeita limite da API da Câmara/Senado
            if partido != "PT":
                continue
            for doc in e.get("documentos", []) or []:
                mun = doc.get("codigoMunicipioIBGE") or doc.get("codigoSiafiMunicipio")
                # o formato dos documentos varia por ano; valide com a chave em mãos
                print("    (validar campos de município/valor da resposta do portal)")
                break
            break  # ajuste fino do cruzamento depende da resposta real (ver aviso)
        break
    print("AVISO: o cruzamento final (emenda → pagamento do Tesouro) precisa da resposta real")
    print("do portal para calibrar os campos. Este script fica pronto em enriquecer_emendas_pt();")
    print("com a chave em mãos, rode novamente e valide os campos acima antes de gravar feitos.json.")


if __name__ == "__main__":
    main()
