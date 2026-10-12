"""Campos extras (brancos, nulos, demais candidatos, locais), /api/totais, /api/perto e /simulador.

Os testes sem marcador rodam com dados sintéticos mínimos (fixture `mini`, via monkeypatch de servidor.DADOS);
os marcados com `requer_dados` usam os arquivos reais de dados_api/ e são pulados quando eles faltam."""
import json

import pytest
from fastapi.testclient import TestClient

import servidor

UBERLANDIA = "3170206"
CENTRO = "3170206035"
SAO_PAULO = "3550308"

_ARQUIVOS_REAIS = [servidor.DADOS / "MG.json", servidor.DADOS / "extra" / "MG.json", servidor.DADOS / "extra" / "SP.json",
                   servidor.DADOS / "geo.json", servidor.DADOS / "totais.json"]
requer_dados = pytest.mark.skipif(
    not all(p.exists() for p in _ARQUIVOS_REAIS),
    reason="sem os dados reais de dados_api/ (MG.json, extra/MG.json, extra/SP.json, geo.json, totais.json)")


@pytest.fixture()
def client():
    return TestClient(servidor.app)


@pytest.fixture(autouse=True)
def sem_rede(monkeypatch):
    def proibido(*a, **k):
        raise AssertionError("teste tentou usar a rede")
    monkeypatch.setattr(servidor, "_viacep_busca", proibido)


# ---------------------------------------------------------------- dados sintéticos
def _bairro_pub(g, nome, lula, flavio, validos, aptos, abst):
    return {"mun": UBERLANDIA, "g": g, "nome": nome, "tse": nome.upper(), "rural": 0, "renda": 3000, "faixa": "MEDIA",
            "lula": lula, "flavio": flavio, "validos": validos,
            "p_lula": round(100 * lula / validos, 1), "p_flavio": round(100 * flavio / validos, 1),
            "aptos": aptos, "abst": abst, "p_abst": round(100 * abst / aptos, 1)}


def _local(nome, lat, lng, **c):
    return {"nome": nome, "end": "Rua A, 1", "zona": 1, "lat": lat, "lng": lng, **c}


@pytest.fixture()
def mini(tmp_path, monkeypatch):
    """dados_api sintético: Uberlândia com 2 bairros ("AAA" tem extras, "BBB" não), geo.json e totais.json."""
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    aaa = _bairro_pub("AAA", "Alfa", 100, 200, 350, 600, 220)
    bbb = _bairro_pub("BBB", "Beta", 10, 20, 40, 100, 50)
    (tmp_path / "MG.json").write_text(json.dumps({
        "uf": "MG",
        "municipio": {UBERLANDIA: {"lula": 110, "flavio": 220, "validos": 390, "p_lula": 28.2, "p_flavio": 56.4,
                                   "aptos": 700, "abst": 270, "p_abst": 38.6, "bairros": 2, "unidade": "bairro"}},
        "bairro": [aaa, bbb]}), encoding="utf-8")
    (tmp_path / "extra").mkdir()
    (tmp_path / "extra" / "MG.json").write_text(json.dumps({"municipio": {UBERLANDIA: {
        "br": 20, "nu": 10, "outros": [{"nome": "Fulano", "votos": 50}],
        "bairros": {"AAA": {"br": 20, "nu": 10, "outros": [{"nome": "Fulano", "votos": 50}], "locais": [
            _local("EMEF Beta", -18.92, -48.30, aptos=300, abst=135, lula=40, flavio=80, validos=150, br=10, nu=5),
            _local("EE. Alfa", -18.91, -48.29, aptos=300, abst=85, lula=60, flavio=120, validos=200, br=10, nu=5)]}}}}}),
        encoding="utf-8")
    (tmp_path / "geo.json").write_text(json.dumps({UBERLANDIA: [-18.9, -48.3, "MG"]}), encoding="utf-8")
    (tmp_path / "totais.json").write_text(json.dumps({"brasil": {"lula": 1}, "ufs": {"MG": {"lula": 1}}}), encoding="utf-8")
    return tmp_path


def _bairro(client, cd=UBERLANDIA, g=CENTRO):
    r = client.get(f"/api/bairro/{cd}/{g}")
    assert r.status_code == 200
    return r.json()["bairro"]


# ---------------------------------------------------------------- extras no bairro e no município (sintético)
def test_bairro_traz_extras_do_arquivo(client, mini):
    b = _bairro(client, g="AAA")
    assert (b["br"], b["nu"]) == (20, 10) and b["outros"] == [{"nome": "Fulano", "votos": 50}]
    assert [l["nome"] for l in b["locais"]] == ["EMEF Beta", "EE. Alfa"]  # ordem do arquivo, não reordena
    assert {"g", "nome", "lula", "flavio", "validos", "aptos", "abst", "diag", "v22"} <= set(b)  # campos antigos


def test_bairro_sem_entrada_nos_extras_fica_so_com_os_campos_antigos(client, mini):
    b = _bairro(client, g="BBB")
    assert not ({"br", "nu", "outros", "locais"} & set(b))


def test_municipio_resumo_traz_extras_e_nao_vaza_bairros(client, mini):
    c = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]
    assert (c["resumo"]["br"], c["resumo"]["nu"]) == (20, 10) and c["resumo"]["outros"]
    assert "bairros" not in c["resumo"] and "locais" not in c["resumo"]
    assert {"lula", "flavio", "validos", "p_lula", "p_flavio", "aptos", "abst", "p_abst"} <= set(c["resumo"])
    # chamadas repetidas não vazam os extras para o memo da cidade nem mutam o arquivo carregado
    assert client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"] == c
    assert set(servidor.extras_de(UBERLANDIA)) == {"br", "nu", "outros"}
    assert "bairros" in servidor.extra_uf("MG")["municipio"][UBERLANDIA]


def test_cep_resumo_da_cidade_traz_extras(client, mini, monkeypatch):
    monkeypatch.setattr(servidor, "_viacep_busca", lambda cep: {
        "cep": "38400-100", "logradouro": "Av. João Naves de Ávila", "bairro": "Alfa",
        "localidade": "Uberlândia", "uf": "MG", "ibge": UBERLANDIA})
    servidor._viacep_cache.clear()
    r = client.get("/api/cep/38400100").json()
    assert r["cidade"]["resumo"]["br"] == 20 and r["cidade"]["resumo"]["outros"]


def test_sem_arquivo_extra_os_campos_somem(client, mini):
    (mini / "extra" / "MG.json").unlink()
    assert not ({"br", "nu", "outros", "locais"} & set(_bairro(client, g="AAA")))
    assert not ({"br", "nu", "outros"} & set(client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]["resumo"]))


def test_extras_ausentes_viram_vazio(mini):
    assert servidor.extras_de(UBERLANDIA, "NAOEXISTE") == {}
    assert servidor.extras_de("0000000") == {}
    assert servidor.extras_de("3170206", "BBB") == {}


# ---------------------------------------------------------------- extras com dados reais
@pytest.fixture(scope="module")
def bairros_uberlandia():
    """{g: bairro completo} de Uberlândia, pedido uma vez só ao servidor (com o rate limit relaxado)."""
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(servidor, "LIMITE", 10_000)
        cliente = TestClient(servidor.app)
        gs = [b["g"] for b in cliente.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]["bairros"]]
        return {g: cliente.get(f"/api/bairro/{UBERLANDIA}/{g}").json()["bairro"] for g in gs}


@requer_dados
def test_bairro_traz_campos_extras(bairros_uberlandia):
    b = bairros_uberlandia[CENTRO]
    assert isinstance(b["br"], int) and isinstance(b["nu"], int) and b["br"] >= 0 and b["nu"] >= 0
    assert b["outros"] and all(set(o) == {"nome", "votos"} and o["votos"] > 0 for o in b["outros"])
    votos = [o["votos"] for o in b["outros"]]
    assert votos == sorted(votos, reverse=True)
    nomes = " ".join(o["nome"] for o in b["outros"])
    assert "Lula" not in nomes and "Bolsonaro" not in nomes and "Branco" not in nomes and "Nulo" not in nomes
    assert b["locais"]
    chaves = {"nome", "end", "zona", "lat", "lng", "aptos", "abst", "lula", "flavio", "validos", "br", "nu"}
    for loc in b["locais"]:
        assert set(loc) == chaves and loc["nome"]
        assert all(isinstance(loc[c], int) for c in ("zona", "aptos", "abst", "lula", "flavio", "validos", "br", "nu"))
        assert loc["lat"] is None or -34 <= loc["lat"] <= 6
    assert {"g", "nome", "lula", "flavio", "validos", "aptos", "abst", "diag", "v22"} <= set(b)  # campos antigos


@requer_dados
def test_bairro_locais_ordenados_pelos_votos_a_buscar(bairros_uberlandia):
    com_locais = [b["locais"] for b in list(bairros_uberlandia.values())[:25] if b.get("locais")]
    assert com_locais
    for locais in com_locais:
        chave = [(-(l["abst"] + l["br"] + l["nu"] + l["validos"] - l["lula"] - l["flavio"]), l["nome"]) for l in locais]
        assert chave == sorted(chave)


@requer_dados
def test_bairro_soma_dos_locais_bate_com_o_bairro(bairros_uberlandia):
    """lula/flavio/validos/aptos/br/nu fecham exatamente. A abstenção de cada local é max(aptos - comparecimento, 0)
    e a do bairro é o mesmo corte sobre a SOMA dos locais; então soma dos locais >= bairro, com igualdade exata
    salvo quando há local com mais votos que aptos (sobra negativa) misturado a locais com sobra positiva."""
    testados = 0
    for g, b in bairros_uberlandia.items():
        locais = b.get("locais")
        if not locais:
            continue
        testados += 1
        for c in ("lula", "flavio", "validos", "aptos", "br", "nu"):
            assert sum(l[c] for l in locais) == b[c], (g, c)
        sobras = [l["aptos"] - (l["validos"] + l["br"] + l["nu"]) for l in locais]  # comparecimento = válidos + brancos + nulos
        assert [l["abst"] for l in locais] == [max(s, 0) for s in sobras], g
        assert b["abst"] == max(sum(sobras), 0), g
        soma_abst = sum(l["abst"] for l in locais)
        if any(s > 0 for s in sobras) and any(s < 0 for s in sobras):
            assert soma_abst > b["abst"], g
        else:
            assert soma_abst == b["abst"], g
    assert testados > 30  # Uberlândia tem dezenas de bairros com locais; o teste nunca passa vazio


@requer_dados
def test_municipio_resumo_br_nu_e_soma_dos_bairros(client, bairros_uberlandia):
    r = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]["resumo"]
    assert isinstance(r["br"], int) and isinstance(r["nu"], int) and r["outros"]
    assert [o["votos"] for o in r["outros"]] == sorted((o["votos"] for o in r["outros"]), reverse=True)
    assert sum(b.get("br", 0) for b in bairros_uberlandia.values()) == r["br"]
    assert sum(b.get("nu", 0) for b in bairros_uberlandia.values()) == r["nu"]


@requer_dados
def test_totais_brasil_e_soma_das_ufs(client):
    t = client.get("/api/totais").json()
    assert set(t) == {"brasil", "ufs"} and "MG" in t["ufs"] and "SP" in t["ufs"]
    for c in ("lula", "flavio", "validos", "aptos", "abst", "br", "nu"):
        assert t["brasil"][c] == sum(u[c] for u in t["ufs"].values()), c
    por_nome = {}
    for u in t["ufs"].values():
        for o in u["outros"]:
            por_nome[o["nome"]] = por_nome.get(o["nome"], 0) + o["votos"]
    assert {o["nome"]: o["votos"] for o in t["brasil"]["outros"]} == por_nome
    assert t["brasil"]["lula"] > 0 and t["brasil"]["flavio"] > 0


@requer_dados
def test_totais_uf_bate_com_dados_publicados(client):
    t = client.get("/api/totais").json()["ufs"]["MG"]
    pub = json.loads((servidor.DADOS / "MG.json").read_text(encoding="utf-8"))
    for c in ("lula", "flavio", "validos", "aptos"):
        assert t[c] == sum(m[c] for m in pub["municipio"].values()), c


@requer_dados
def test_perto_centro_de_uberlandia(client):
    r = client.post("/api/perto", json={"lat": -18.91, "lng": -48.29})
    assert r.status_code == 200
    j = r.json()
    assert set(j) == {"cd", "g", "nome", "cidade", "uf", "dist_m", "local"}
    assert j["cd"] == UBERLANDIA and j["uf"] == "MG" and "Uberl" in j["cidade"]
    assert isinstance(j["dist_m"], int) and 0 <= j["dist_m"] <= 30_000 and j["local"] and j["nome"]
    assert client.get(f"/api/bairro/{j['cd']}/{j['g']}").status_code == 200


@requer_dados
@pytest.mark.parametrize("lat,lng", [(-23.5846, -46.4097), (-23.4040, -46.7530)],
                         ids=["cidade_tiradentes", "perus"])
def test_perto_borda_de_sao_paulo_nao_vira_cidade_vizinha(client, lat, lng):
    # o centroide de SP fica a >20 km destes pontos; só os 3 centroides mais próximos escolhiam outra cidade
    r = client.post("/api/perto", json={"lat": lat, "lng": lng})
    assert r.status_code == 200
    j = r.json()
    assert j["cd"] == SAO_PAULO and j["uf"] == "SP" and j["dist_m"] < 1000, j


# ---------------------------------------------------------------- /api/perto (sintético)
def test_perto_acha_o_local_mais_proximo(client, mini):
    r = client.post("/api/perto", json={"lat": -18.9101, "lng": -48.2901})
    assert r.status_code == 200
    j = r.json()
    assert j["cd"] == UBERLANDIA and j["g"] == "AAA" and j["local"] == "EE. Alfa" and j["nome"] == "Alfa"
    assert j["uf"] == "MG" and isinstance(j["dist_m"], int) and j["dist_m"] < 50


@pytest.mark.parametrize("lat,lng,msg", [
    (-25, -35, "Nenhum local de votação por perto."),       # oceano, dentro da faixa do Brasil
    (-12, -48.3, "Nenhum local de votação por perto."),     # a ~750 km
    (40, -48, "Coordenada fora da área coberta."),
    (-18.91, -80, "Coordenada fora da área coberta."),
])
def test_perto_fora_da_area_ou_longe_404(client, mini, lat, lng, msg):
    r = client.post("/api/perto", json={"lat": lat, "lng": lng})
    assert r.status_code == 404 and r.json() == {"detail": msg}


def test_perto_sem_geo_404(client, tmp_path, monkeypatch):
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    r = client.post("/api/perto", json={"lat": -18.91, "lng": -48.29})
    assert r.status_code == 404 and r.json() == {"detail": "Localização indisponível."}


@pytest.mark.parametrize("corpo", [{}, {"lat": -18.9}, {"lng": -48.2}, {"lat": "abc", "lng": -48.2}, {"lat": -18.9, "lng": None}],
                         ids=["vazio", "sem_lng", "sem_lat", "lat_texto", "lng_nulo"])
def test_perto_parametros_invalidos_422(client, corpo):
    assert client.post("/api/perto", json=corpo).status_code == 422


def test_perto_so_aceita_post_a_posicao_nunca_na_url(client):
    assert client.get("/api/perto?lat=-18.91&lng=-48.29").status_code == 404  # nenhuma rota GET; cai no site estático


def test_perto_tem_rate_limit(client, monkeypatch):
    monkeypatch.setattr(servidor, "LIMITE", 2)
    codigos = [client.post("/api/perto", json={"lat": -25, "lng": -35}).status_code for _ in range(3)]
    assert codigos[-1] == 429


# ---------------------------------------------------------------- local_mais_proximo (função pura)
def _pontos(tabela):
    return lambda uf, cd: tabela.get(cd, ())


def test_local_mais_proximo_escolhe_o_mais_perto_e_devolve_o_contrato():
    geo = {"1": [0.0, -50.0, "XX"]}
    achado = servidor.local_mais_proximo(0.0, -50.0, geo, _pontos({"1": [
        servidor.Ponto("g1", "Longe", 0.0, -49.99), servidor.Ponto("g2", "Perto", 0.0, -50.001)]}))
    assert set(achado) == {"cd", "g", "local", "dist_m"}
    assert (achado["cd"], achado["g"], achado["local"]) == ("1", "g2", "Perto")
    assert achado["dist_m"] == pytest.approx(111.2, abs=0.5)


def test_local_mais_proximo_limite_de_30_km():
    geo = {"1": [0.0, -50.0, "XX"]}
    dentro = servidor.Ponto("g", "A", 0.0, -50.0 + 29_000 / 111_195)
    fora = servidor.Ponto("g", "B", 0.0, -50.0 + 31_000 / 111_195)
    assert servidor.local_mais_proximo(0.0, -50.0, geo, _pontos({"1": [dentro]}))["local"] == "A"
    assert servidor.local_mais_proximo(0.0, -50.0, geo, _pontos({"1": [fora]})) is None
    assert servidor.local_mais_proximo(0.0, -50.0, geo, _pontos({})) is None
    assert servidor.local_mais_proximo(0.0, -50.0, {}, _pontos({})) is None


def test_local_mais_proximo_cidade_grande_cujo_centroide_fica_longe():
    # ponto na borda da cidade A, cujo centroide está a ~55 km; três outros centroides ficam bem mais perto
    # (sem locais): só o raio de 80 km mantém A entre os candidatos
    geo = {"A": [0.0, -50.5, "XX"], "F1": [0.0, -50.05, "XX"], "F2": [0.0, -50.06, "XX"], "F3": [0.0, -50.07, "XX"]}
    achado = servidor.local_mais_proximo(0.0, -50.0, geo, _pontos({"A": [servidor.Ponto("a1", "Borda de A", 0.0, -50.0005)]}))
    assert (achado["cd"], achado["local"]) == ("A", "Borda de A")


def test_local_mais_proximo_ignora_centroide_fora_do_raio_e_dos_tres_mais_proximos():
    # ninguém a até 80 km: valem só os 3 centroides mais próximos; o 4º tem o local mais perto, mas fica de fora
    geo = {"1": [0.0, -48.0, "XX"], "2": [0.0, -47.9, "XX"], "3": [0.0, -47.8, "XX"], "4": [0.0, -47.7, "XX"]}
    pontos = _pontos({"1": [servidor.Ponto("g", "L1", 0.0, -49.99)], "2": [servidor.Ponto("g", "L2", 0.0, -49.99)],
                      "3": [servidor.Ponto("g", "L3", 0.0, -49.99)], "4": [servidor.Ponto("g", "L4", 0.0, -50.0)]})
    achado = servidor.local_mais_proximo(0.0, -50.0, geo, pontos)
    assert (achado["cd"], achado["local"]) == ("1", "L1")


# ---------------------------------------------------------------- /api/totais e /simulador
def test_totais_ausente_404(client, tmp_path, monkeypatch):
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    r = client.get("/api/totais")
    assert r.status_code == 404 and r.json() == {"detail": "Totais indisponíveis."}


def test_totais_devolve_o_arquivo(client, mini):
    assert client.get("/api/totais").json() == {"brasil": {"lula": 1}, "ufs": {"MG": {"lula": 1}}}


def test_simulador_devolve_html_com_meta_propria(client):
    r = client.get("/simulador")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    assert "<title>Simulador da virada" in r.text
    assert 'property="og:title" content="Simulador da virada' in r.text
    assert 'og:image" content="http://testserver/' in r.text  # imagem OG absoluta, como em /c/{cd}
    assert client.head("/simulador").status_code == 200
    assert client.get("/simulador/").status_code == 200
    assert client.head("/simulador/").status_code == 200
