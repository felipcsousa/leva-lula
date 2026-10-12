"""Funções puras do pipeline (comum.py, extras.py, pipeline_brasil.agregar): sem dados reais e sem TestClient."""
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

import comum
import extras
import pipeline_brasil

RAIZ = Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------- titulo / nome_urna
@pytest.mark.parametrize("bruto,esperado", [
    ("ESCOLA MUNICIPAL DE EDUCACAO INFANTIL", "Escola Municipal de Educacao Infantil"),   # preposição minúscula
    ("ESCOLA DA CRIANCA DO FUTURO", "Escola da Crianca do Futuro"),
    ("ESCOLA EM TEMPO INTEGRAL", "Escola em Tempo Integral"),                            # "em" minúsculo
    ("DE CASTRO", "De Castro"),                                                          # mas não como 1º termo
    ("COLEGIO JOAO XXIII", "Colegio Joao XXIII"),                                        # romanos
    ("ESCOLA PIO XI", "Escola Pio XI"),
    ("VI CENTRO", "Vi Centro"),                                                          # 1º termo nunca vira romano
    ("XI DE AGOSTO", "Xi de Agosto"),
    ("ESCOLA I", "Escola I"),                                                            # "I" só vale no fim
    ("I ESCOLA", "I Escola"),
    ("EE PROF JOAO DA SILVA", "EE Prof Joao da Silva"),                                  # siglas
    ("UBS CENTRO DE SAUDE", "UBS Centro de Saude"),
    ("EMEF DR JOAO", "EMEF Dr Joao"),                                                    # "dr" não é sigla
    ("RUA 3A, 10B", "Rua 3A, 10B"),                                                      # letra colada em número
    ("E.E. MARIA", "E.E. Maria"),
    ("", ""),
    (None, ""),
])
def test_titulo(bruto, esperado):
    assert extras.titulo(bruto) == esperado


def test_nome_urna_usa_a_tabela_e_cai_no_titulo():
    assert extras.nome_urna("ROMEU ZEMA NETO") == "Romeu Zema"
    assert extras.nome_urna("Hertz da Conceição Dias") == "Hertz Dias"   # casa pela forma normalizada
    assert extras.nome_urna("JOSE DA SILVA") == "Jose da Silva"          # fora da tabela: caixa de título


# ---------------------------------------------------------------- lista_outros
def test_lista_outros_ordem_zeros_e_nome_de_reserva():
    nomes = {"30": "ROMEU ZEMA NETO", "44": "", "50": "ANA DA SILVA", "60": "BETO"}
    saida = extras.lista_outros({"30": 10, "44": 7, "50": 10, "60": 0, "70": 3}, nomes)
    assert saida == [{"nome": "Ana da Silva", "votos": 10},   # empate em votos: nome crescente
                     {"nome": "Romeu Zema", "votos": 10},
                     {"nome": "Candidato 44", "votos": 7},    # nome vazio -> reserva
                     {"nome": "Candidato 70", "votos": 3}]    # sem nome conhecido -> reserva
    assert extras.lista_outros({"30": 0}, nomes) == []        # zero é omitido


def test_acumular_outros_ignora_lula_flavio_branco_e_nulo():
    votos = {"k1": {"13": 5, "22": 4, "95": 1, "96": 2, "30": 3, "31": 1}, "k2": {"30": 2}, "k3": {"31": 9}}
    assert dict(extras.acumular_outros(["k1", "k2", "k4"], votos)) == {"30": 5, "31": 1}


# ---------------------------------------------------------------- contagem (comum.py)
def test_contar_um_local():
    v = {"13": 60, "22": 120, "95": 10, "96": 5, "30": 20}
    assert comum.contar(v, 300) == {"lula": 60, "flavio": 120, "validos": 200, "br": 10, "nu": 5,
                                    "aptos": 300, "comp": 215}   # válidos inclui os demais candidatos
    assert comum.fechar(comum.contar(v, 300))["abst"] == 85
    assert comum.contar({}, 0)["comp"] == 0


def test_abstencao_e_cortada_em_zero_em_cada_nivel():
    mais_votos_que_aptos = comum.fechar(comum.contar({"13": 120}, 100))
    assert mais_votos_que_aptos["abst"] == 0 and mais_votos_que_aptos["comp"] == 120


def test_contar_grupo_corta_a_abstencao_na_soma_nao_nos_locais():
    votos = {"a": {"13": 120}, "b": {"13": 10}}
    elei = {"a": {"aptos": 100}, "b": {"aptos": 100}}
    # local a: abst 0 (120 votos em 100 aptos); local b: abst 90. Grupo: 200 aptos - 130 votos = 70, não 0 + 90
    assert comum.fechar(comum.contar(votos["a"], 100))["abst"] == 0
    assert comum.fechar(comum.contar(votos["b"], 100))["abst"] == 90
    g = comum.contar_grupo(["a", "b"], votos, elei)
    assert (g["aptos"], g["comp"], g["abst"]) == (200, 130, 70)
    assert comum.contar_grupo(["a", "sem_dados"], votos, elei)["aptos"] == 100  # local sem votos/eleitorado conta zero


# ---------------------------------------------------------------- somar
def test_somar_campos():
    itens = [{"lula": 1, "flavio": 2, "extra": 9}, {"lula": 10, "flavio": 20, "extra": 9}]
    assert comum.somar(itens, ("lula", "flavio")) == {"lula": 11, "flavio": 22}
    assert comum.somar([], ("lula",)) == {"lula": 0}
    assert comum.somar(iter(itens), ("lula",)) == {"lula": 11}      # aceita iterador


def test_somar_funde_outros_por_nome_com_a_ordem_de_sempre():
    a = {c: 1 for c in comum.CAMPOS} | {"outros": [{"nome": "Beto", "votos": 5}, {"nome": "Ana", "votos": 2}]}
    b = {c: 2 for c in comum.CAMPOS} | {"outros": [{"nome": "Ana", "votos": 3}, {"nome": "Caio", "votos": 5}]}
    s = comum.somar([a, b], comum.CAMPOS, outros=True)
    assert list(s) == [*comum.CAMPOS, "outros"]
    assert all(s[c] == 3 for c in comum.CAMPOS)
    assert s["outros"] == [{"nome": "Ana", "votos": 5}, {"nome": "Beto", "votos": 5}, {"nome": "Caio", "votos": 5}]
    assert comum.somar([], comum.CAMPOS, outros=True)["outros"] == []


# ---------------------------------------------------------------- agregar e montar_uf (sintéticos)
def _cenario():
    nome = {"lat": -18.9, "lng": -48.3, "bairro_tse": "CENTRO", "aptos": 100, "nome": "ESCOLA UM", "end": "RUA A"}
    k1, k2, k3 = ("MG", "UBERLANDIA", "1", "10"), ("MG", "UBERLANDIA", "1", "11"), ("MG", "UBERLANDIA", "2", "12")
    elei = {k1: nome, k2: {**nome, "nome": "ESCOLA DOIS", "aptos": 100, "lat": -18.91, "lng": -48.31},
            k3: {**nome, "nome": "ESCOLA TRES", "aptos": 50, "lat": None, "lng": None}}
    votos = {k1: {"13": 30, "22": 40, "95": 5, "96": 5, "30": 10},    # comparecimento 90
             k2: {"13": 120},                                          # mais votos que aptos
             k3: {"13": 5, "22": 5, "31": 20}}
    return k1, k2, k3, votos, elei


def test_agregar_devolve_linhas_e_pertencimento():
    k1, k2, k3, votos, elei = _cenario()
    ctx = pipeline_brasil.Contexto(renda_setor={}, renda_bairro={})
    linhas, membros = pipeline_brasil.agregar("MG", [(k1, None), (k2, None), (k3, None)], votos, elei,
                                              lambda nm: "3170206", ctx)
    assert membros == {("3170206", "SEMBAIRRO"): [k1, k2, k3]}
    (linha,) = linhas
    assert (linha["mun"], linha["g"]) == ("3170206", "SEMBAIRRO")
    # abstenção do grupo: 250 aptos - 240 votos = 10 (o corte em zero é por local: 10 + 0 + 20 = 30 nos locais)
    assert (linha["lula"], linha["flavio"], linha["validos"], linha["aptos"], linha["abst"]) == (155, 45, 230, 250, 10)
    assert "br" not in linha and "locais" not in linha and "outros" not in linha   # extras ficam fora da agregação


def test_montar_uf_aninha_bairros_no_municipio():
    k1, k2, k3, votos, elei = _cenario()
    ctx = pipeline_brasil.Contexto(renda_setor={}, renda_bairro={})
    linhas, membros = pipeline_brasil.agregar("MG", [(k1, None), (k2, None), (k3, None)], votos, elei,
                                              lambda nm: "3170206", ctx)
    linhas.append({"mun": "uberlandia", "g": "X"})   # grupo sem código IBGE: fica de fora
    r = extras.montar_uf("MG", linhas, membros, votos, elei, {"30": "ANA DA SILVA", "31": "BETO"})
    assert r["ignoradas"] == 1 and list(r["municipios"]) == ["3170206"]
    m = r["municipios"]["3170206"]
    assert list(m) == ["br", "nu", "outros", "bairros"] and list(m["bairros"]) == ["SEMBAIRRO"]
    assert (m["br"], m["nu"]) == (5, 5)
    assert m["outros"] == [{"nome": "Beto", "votos": 20}, {"nome": "Ana da Silva", "votos": 10}]
    b = m["bairros"]["SEMBAIRRO"]
    assert list(b) == ["br", "nu", "outros", "locais"] and b["outros"] == m["outros"]
    # locais por votos a buscar (abst + br + nu + validos - lula - flavio) decrescente
    assert [l["nome"] for l in b["locais"]] == ["Escola Tres", "Escola Um", "Escola Dois"]
    assert [l["abst"] for l in b["locais"]] == [20, 10, 0]
    assert b["locais"][0]["lat"] is None and b["locais"][1]["lat"] == -18.9
    # totais da UF = mesmos números; centroide só com os locais que têm coordenada
    assert r["total"]["aptos"] == 250 and r["total"]["abst"] == 10 and r["total"]["outros"] == m["outros"]
    assert r["geo"] == {"3170206": [-18.905, -48.305, "MG"]}


def test_local_extra_descarta_coordenada_incompleta():
    k = ("MG", "X", "7", "1")
    base = {"aptos": 10, "nome": "ESCOLA", "end": "RUA"}
    assert extras.local_extra(k, {}, {**base, "lat": -18.9, "lng": None})["lat"] is None
    assert extras.local_extra(k, {}, {**base, "lat": -1.0, "lng": -1.0})["lng"] is None   # sentinela -1 do TSE
    loc = extras.local_extra(k, {"13": 3}, {**base, "lat": -18.123456789, "lng": -48.1})
    assert loc["lat"] == -18.12346 and loc["zona"] == 7 and loc["abst"] == 7


# ---------------------------------------------------------------- importar não tem efeito colateral
def _fotografia(pasta):
    return sorted((e.name, e.stat().st_mtime_ns) for e in os.scandir(pasta)) if pasta.exists() else []


def test_importar_pipeline_nao_tem_efeito_colateral(tmp_path):
    antes = [_fotografia(RAIZ / "dados_api"), _fotografia(RAIZ / "data")]
    ini = time.time()
    # os argumentos extras (que o módulo não pode ler) pedem --extras de uma UF: se fossem lidos, rodaria o pipeline
    r = subprocess.run([sys.executable, "-c", "import pipeline_brasil, extras, comum", "--extras", "SP"],
                       cwd=tmp_path, capture_output=True, text=True, timeout=30,
                       env={**os.environ, "PYTHONPATH": str(RAIZ), "PYTHONDONTWRITEBYTECODE": "1"})
    assert time.time() - ini < 5
    assert r.returncode == 0 and r.stdout == "" and r.stderr == ""
    assert list(tmp_path.iterdir()) == []
    assert [_fotografia(RAIZ / "dados_api"), _fotografia(RAIZ / "data")] == antes
