#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gera argumentos de campanha por cidade com o MiniMax (via 9Router local),
a partir de dados_api/feitos.json (investimentos + emendas do Tesouro).

Regras para o modelo: usar SOMENTE os números fornecidos, sem inventar obra,
autor ou partido; linguagem cidadã; 4–6 argumentos curtos.

Uso:
  ./.venv/bin/python argumentos_llm.py                 # roda todas as cidades pendentes
  ./.venv/bin/python argumentos_lhm.py --limite 50     # só 50 pendentes
  # checkpoint automático em dados_api/argumentos_llm.json — pode interromper e voltar
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
FEITOS = RAIZ / "dados_api" / "feitos.json"
SAIDA = RAIZ / "dados_api" / "argumentos_llm.json"
ESTADO = RAIZ / "dados_api" / "argumentos_llm.estado.json"

ROUTER = os.environ.get("ROUTER_BASE", "http://localhost:20128/v1")
KEY = os.environ.get("ROUTER_KEY")
if not KEY:
    sys.exit("Defina a variável de ambiente ROUTER_KEY (chave do roteador de LLM) antes de rodar este script.")
MODELO = os.environ.get("ROUTER_MODELO", "minimax/MiniMax-M3")
CONCORRENCIA = int(os.environ.get("CONCORRENCIA", "2"))


def chama_llm(prompt: str, tentativa: int = 1) -> str:
    body = json.dumps({
        "model": MODELO, "max_tokens": 900,
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(
        f"{ROUTER}/messages", data=body,
        headers={"x-api-key": KEY, "anthropic-version": "2023-06-01",
                 "content-type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            raw = r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        if e.code in (429, 502, 503, 504) and tentativa < 6:
            time.sleep(min(30 * tentativa, 120))  # provedor sobrecarregado: espera e volta
            return chama_llm(prompt, tentativa + 1)
        raise
    raw = raw.split("data:")[0].strip()  # router às vezes anexa 'data: [DONE]'
    d = json.loads(raw)
    texto = "".join(b.get("text", "") for b in d.get("content", []))
    return texto.strip()


def prompt_cidade(nome_mun: str, uf: str, feitos_mun: dict, bairros_top: list) -> str:
    e = feitos_mun.get("emendas", {})
    i = feitos_mun.get("investimentos", {})
    linhas = [
        f"Cidade: {nome_mun} - {uf}",
        f"Investimentos da União na cidade (Tesouro, lançamentos): " + ", ".join(
            f"{a}: R$ {v:,.0f}" for a, v in sorted(i.get("por_ano", {}).items()) if v > 0),
        f"Total de investimentos 2022–2026: R$ {i.get('total_2022_2026', 0):,.0f}",
        "Principais áreas investidas: " + (", ".join(
            f"{f}: R$ {v:,.0f}" for f, v in list(i.get("top_funcoes", {}).items())[:3]) or "sem áreas de serviço público destacáveis"),
        "Emendas parlamentares pagas (sem autoria identificada neste arquivo): " + ", ".join(
            f"{a}: R$ {v:,.0f}" for a, v in sorted(e.get("por_ano", {}).items()) if v > 0),
        f"Total de emendas 2022–2026: R$ {e.get('total_2022_2026', 0):,.0f}",
    ]
    if e.get("transf_especiais"):
        linhas.append(f"Desse total, emendas especiais (Novo PAC): R$ {e['transf_especiais']:,.0f}")
    if bairros_top:
        linhas.append("Bairros mais populosos com local de votação: " + ", ".join(bairros_top[:6]))
    return (
        "Você escreve argumentos de campanha para apoiadores do Lula, em português do Brasil, "
        "linguagem cidadã e direta (não militante agressiva), para uma pessoa conversar na porta de casa.\n"
        "Regras OBRIGATÓRIAS:\n"
        "1. Use EXCLUSIVAMENTE os números e fatos listados abaixo — não invente obra, programa, valor, data ou autor.\n"
        "2. Não atribua as emendas a nenhum partido ou parlamentar (o arquivo não traz autoria).\n"
        "3. Cada argumento: 1 frase, no máximo 220 caracteres, específico da cidade.\n"
        "3.1. Ignore rubricas burocráticas (encargos, judiciária, legislativa) — só cite área com cara de serviço público (saúde, educação, saneamento, transporte, moradia…).\n"
        "3.2. Não cite nomes de programas além do que está nos dados.\n"
        "4. De 4 a 6 argumentos. Responda APENAS com um array JSON de strings, sem texto fora do array.\n\n"
        "DADOS:\n" + "\n".join(linhas)
    )


def extrai_array(texto: str):
    ini = texto.find("[")
    fim = texto.rfind("]")
    if ini == -1 or fim == -1:
        return []
    try:
        arr = json.loads(texto[ini:fim + 1])
        return [str(x).strip() for x in arr if str(x).strip()][:6]
    except json.JSONDecodeError:
        return []


def processa(cd: str, nome: str, uf: str, fm: dict, bairros: list):
    for tent in range(1, 4):
        try:
            args = extrai_array(chama_llm(prompt_cidade(nome, uf, fm, bairros)))
            if len(args) >= 2:
                return cd, args
        except Exception as e:
            if tent == 3:
                return cd, []
            time.sleep(2 * tent)
    return cd, []


def main():
    feitos = json.loads(FEITOS.read_text(encoding="utf-8"))
    indice = json.loads((RAIZ / "dados_api" / "indice.json").read_text(encoding="utf-8"))
    saida = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {}

    nome_por_cd = {}
    for nm, v in indice.items():
        nome_por_cd[v["cd"]] = (nm.title(), v["uf"])
    for cd in feitos["municipio"]:
        nome_por_cd.setdefault(cd, (cd, "?"))

    pendentes = [cd for cd, fm in feitos["municipio"].items()
                 if cd not in saida and (fm.get("investimentos", {}).get("total_2022_2026", 0) > 0
                                         or fm.get("emendas", {}).get("total_2022_2026", 0) > 0)]
    limite = None
    if "--limite" in sys.argv:
        limite = int(sys.argv[sys.argv.index("--limite") + 1])
    if limite:
        pendentes = pendentes[:limite]
    print(f"cidades pendentes: {len(pendentes):,} (concorrência {CONCORRENCIA})")

    feitos_mun = feitos["municipio"]
    def tarefa(cd):
        nome, uf = nome_por_cd.get(cd, (cd, "?"))
        bairros_top = []
        return processa(cd, nome, uf, feitos_mun[cd], bairros_top)

    feitos_sem_uf = 0
    with ThreadPoolExecutor(max_workers=CONCORRENCIA) as ex:
        for k, (cd, args) in enumerate(ex.map(tarefa, pendentes), 1):
            if args:
                saida[cd] = args
            else:
                feitos_sem_uf += 1
            if k % 25 == 0:
                SAIDA.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
                print(f"  {k:,}/{len(pendentes):,} (falhas: {feitos_sem_uf})", flush=True)
    SAIDA.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"fim: {len(saida):,} cidades com argumentos | falhas nesta rodada: {feitos_sem_uf}")


if __name__ == "__main__":
    main()
