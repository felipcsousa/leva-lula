import re
import json
import os

import pytest
from fastapi.testclient import TestClient

import servidor

UBERLANDIA = "3170206"
CENTRO = "3170206035"

pytestmark = pytest.mark.skipif(not (servidor.DADOS / "MG.json").exists(), reason="sem dados_api/MG.json")


@pytest.fixture()
def client():
    return TestClient(servidor.app)


@pytest.fixture(autouse=True)
def sem_rede(monkeypatch):
    def proibido(*a, **k):
        raise AssertionError("teste tentou usar a rede")
    monkeypatch.setattr(servidor, "_viacep_busca", proibido)


def test_municipio_formato_novo(client):
    r = client.get(f"/api/municipio/{UBERLANDIA}")
    assert r.status_code == 200
    c = r.json()["cidade"]
    assert c["cd"] == UBERLANDIA and c["uf"] == "MG" and "Uberl" in c["nome"]
    assert "bairros" not in c["resumo"] and c["resumo"]["p_lula"] is not None
    assert len(c["bairros"]) > 10 and isinstance(c["tem_mapa"], bool)
    b0 = c["bairros"][0]
    assert set(b0) == {"g", "nome", "rural", "renda", "faixa", "lula", "flavio", "p_lula", "p_flavio",
                       "aptos", "abst", "p_abst", "tipo", "queda", "perdidos"}
    assert all(b["nome"] for b in c["bairros"])
    assert set(c["alvos"]) == {"virar", "urna", "perdemos"}
    gs = {b["g"] for b in c["bairros"]}
    assert set(c["alvos"]["virar"]) <= gs and set(c["alvos"]["urna"]) <= gs and set(c["alvos"]["perdemos"]) <= gs
    assert "feitos" in c


def test_municipio_unidade(client):
    c = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]
    assert c["unidade"] in {"bairro", "subdistrito", "distrito"}
    assert "unidade" not in c["resumo"]


def test_unidade_vem_do_dado_e_padrao_bairro():
    base = {"lula": 1, "flavio": 1, "validos": 2, "p_lula": 50.0, "p_flavio": 50.0, "aptos": 3, "abst": 1, "p_abst": 33.3}
    d = {"municipio": {"3550308": {**base, "bairros": 0, "unidade": "distrito"}, "3170206": {**base, "bairros": 0}},
         "por_mun": {}, "por_g": {}, "cidades": {}}
    assert servidor.montar_cidade("3550308", d)["unidade"] == "distrito"
    assert "unidade" not in servidor.montar_cidade("3550308", d)["resumo"]
    assert servidor.montar_cidade("3170206", d)["unidade"] == "bairro"


def test_bairro_com_grupo_de_distrito(client):
    if not (servidor.DADOS / "SP.json").exists():
        pytest.skip("sem SP.json")
    sp = servidor.dados_uf("SP")
    g = next((b["g"] for b in sp["por_mun"].get("3550308", []) if b["g"].startswith("D:")), None)
    if g is None:
        pytest.skip("dados atuais sem distritos")
    r = client.get(f"/api/bairro/3550308/{g}")
    assert r.status_code == 200 and r.json()["bairro"]["g"] == g


def test_municipio_invalido(client):
    assert client.get("/api/municipio/123").status_code == 400
    assert client.get("/api/municipio/9999999").status_code == 404
    assert client.get("/api/municipio/3199999").status_code == 404


def test_bairro_valido_e_invalido(client):
    r = client.get(f"/api/bairro/{UBERLANDIA}/{CENTRO}")
    assert r.status_code == 200
    b = r.json()["bairro"]
    assert b["g"] == CENTRO and b["nome"] == "Centro"
    assert b["diag"]["tipo"] == b["tipo"] and b["diag"]["texto"] and "validos" in b and "v22" in b
    assert client.get(f"/api/bairro/{UBERLANDIA}/NAOEXISTE").status_code == 404
    assert client.get(f"/api/bairro/{UBERLANDIA}/a%20b").status_code == 400
    assert client.get(f"/api/bairro/{UBERLANDIA}/{'9' * 30}").status_code == 400
    assert client.get(f"/api/bairro/12/{CENTRO}").status_code == 400


def test_bairro_sem_bairro_delimitado_tem_nome(client):
    r = client.get(f"/api/bairro/{UBERLANDIA}/SEMBAIRRO")
    assert r.status_code == 200 and r.json()["bairro"]["nome"] == "Sem bairro delimitado"


def test_cidades(client):
    r = client.get("/api/cidades", params={"q": "uberl"})
    assert r.status_code == 200
    out = r.json()["cidades"]
    assert any(c["cd"] == UBERLANDIA for c in out) and len(out) <= 8
    assert set(out[0]) == {"nome", "uf", "cd"}
    assert client.get("/api/cidades", params={"q": "ub"}).json() == {"cidades": []}


def test_cidades_indices_nos_dois_formatos(client, monkeypatch, tmp_path):
    antigo = {"SANTA ROSA": {"uf": "RS", "cd": "4317202", "norm": "SANTA ROSA"},
              "SANTA ROSA ": {"uf": "SC", "cd": "4200000", "norm": "SANTA ROSA"}}
    (tmp_path / "indice.json").write_text(json.dumps(antigo), encoding="utf-8")
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    os.utime(tmp_path / "indice.json", ns=(1, 3 * 10**18))
    assert {c["uf"] for c in client.get("/api/cidades", params={"q": "santa ros"}).json()["cidades"]} == {"RS", "SC"}
    novo = {"v": 2, "cidades": [{"nome": "Bom Jesus", "uf": "PB", "cd": "2501500"},
                                 {"nome": "Bom Jesus", "uf": "RS", "cd": "4302600"},
                                 {"nome": "Jesus Maria", "uf": "XX", "cd": "1"}]}
    (tmp_path / "indice.json").write_text(json.dumps(novo), encoding="utf-8")
    os.utime(tmp_path / "indice.json", ns=(1, 5 * 10**18))
    out = client.get("/api/cidades", params={"q": "bom jes"}).json()["cidades"]
    assert [(c["nome"], c["uf"]) for c in out] == [("Bom Jesus", "PB"), ("Bom Jesus", "RS")]
    # "começa com" antes de "contém"
    out = client.get("/api/cidades", params={"q": "jesus"}).json()["cidades"]
    assert out[0]["nome"] == "Jesus Maria"
    assert servidor.nome_cidade("4302600") == ("Bom Jesus", "RS")


def test_mapa(client, monkeypatch, tmp_path):
    assert client.get("/api/mapa/12").status_code == 400
    monkeypatch.setattr(servidor, "DADOS", tmp_path)  # sem dados_api/mapa/
    assert client.get(f"/api/mapa/{UBERLANDIA}").status_code == 404
    (tmp_path / "mapa").mkdir()
    (tmp_path / "mapa" / "MG.json").write_text(json.dumps({UBERLANDIA: {"w": 10, "h": 20, "g": {}}}), encoding="utf-8")
    os.utime(tmp_path / "mapa" / "MG.json", ns=(1, 7 * 10**18))
    r = client.get(f"/api/mapa/{UBERLANDIA}")
    assert r.status_code == 200 and r.json() == {"w": 10, "h": 20, "g": {}}
    assert client.get("/api/mapa/3100104").status_code == 404  # município fora do arquivo
    assert servidor.mapa_de(UBERLANDIA) is not None


def test_paginas_compartilhaveis(client):
    r = client.get(f"/b/{UBERLANDIA}/{CENTRO}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    assert "<title>Centro, Uberl" in r.text and "| Leva Lula</title>" in r.text
    assert 'property="og:title" content="Centro, Uberl' in r.text
    assert "Abstenção" in r.text.split('og:description" content="')[1].split('"')[0] or \
        "abstenção" in r.text.split('og:description" content="')[1].split('"')[0]
    r = client.get(f"/c/{UBERLANDIA}")
    assert r.status_code == 200 and "<title>Uberl" in r.text and "Lula" in r.text
    original = (servidor.SITE / "index.html").read_text(encoding="utf-8")
    for url in (f"/b/{UBERLANDIA}/NAOEXISTE", "/c/9999999", "/c/3199999"):  # formato válido, inexistente
        r = client.get(url)
        assert r.status_code == 200 and r.text == original
    for url in ("/c/abc", "/c/og-cartaz.png", f"/b/{UBERLANDIA}/app.js", "/b/abc/123", f"/b/{UBERLANDIA}/a%20b"):
        assert client.get(url).status_code == 404, url
    assert client.head(f"/c/{UBERLANDIA}").status_code == 200
    assert client.head(f"/b/{UBERLANDIA}/{CENTRO}").status_code == 200
    assert client.head("/c/abc").status_code == 404


def test_paginas_das_vistas(client, monkeypatch):
    prefixos = {"agir": "O que fazer em ", "lambes": "Lambe-lambe pra colar em ", "bairros": "Mapa e bairros: "}
    for aba, prefixo in prefixos.items():
        r = client.get(f"/b/{UBERLANDIA}/{CENTRO}/{aba}")
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/html"), aba
        assert f"<title>{prefixo}Centro, Uberl" in r.text, aba
        assert f'property="og:title" content="{prefixo}Centro, Uberl' in r.text, aba
        r = client.get(f"/c/{UBERLANDIA}/{aba}")
        assert r.status_code == 200 and f"<title>{prefixo}Uberl" in r.text, aba
        assert client.head(f"/c/{UBERLANDIA}/{aba}").status_code == 200
        assert client.head(f"/b/{UBERLANDIA}/{CENTRO}/{aba}").status_code == 200
    # og:url acompanha o caminho da vista (o index não traz og:url; aqui entra um para o servidor reescrever)
    base = servidor._index_html()
    com_url = base.replace('<meta property="og:locale"',
                           '<meta property="og:url" content="https://velho.example/">\n<meta property="og:locale"')
    monkeypatch.setattr(servidor, "_index_html", lambda: com_url)
    monkeypatch.setenv("PUBLIC_URL", "https://publico.example")
    assert f'og:url" content="https://publico.example/c/{UBERLANDIA}/lambes"' in client.get(f"/c/{UBERLANDIA}/lambes").text
    # o placar segue sem prefixo
    assert "<title>Centro, Uberl" in client.get(f"/b/{UBERLANDIA}/{CENTRO}").text
    # aba desconhecida, bairro/cidade malformados: 404
    for url in (f"/b/{UBERLANDIA}/{CENTRO}/placar", f"/b/{UBERLANDIA}/{CENTRO}/xyz", f"/c/{UBERLANDIA}/placar",
                f"/c/{UBERLANDIA}/xyz", "/c/abc/agir", "/b/abc/123/agir", f"/b/{UBERLANDIA}/a%20b/agir"):
        assert client.get(url).status_code == 404, url
    # lugar sem dado: devolve o index puro (o front mostra o "não encontrei")
    for url in (f"/b/{UBERLANDIA}/NAOEXISTE/agir", "/c/9999999/lambes"):
        r = client.get(url)
        assert r.status_code == 200 and r.text == com_url, url


def test_metas_absolutas(client, monkeypatch):
    monkeypatch.delenv("PUBLIC_URL", raising=False)
    doc = servidor._index_html()
    img_orig = doc.split('property="og:image" content="')[1].split('"')[0].lstrip("/")
    # sem proxy: usa request.base_url (testserver)
    r = client.get(f"/c/{UBERLANDIA}")
    assert f'og:image" content="http://testserver/{img_orig}"' in r.text
    # com proxy
    h = {"X-Forwarded-Proto": "https", "X-Forwarded-Host": "leva.exemplo.com"}
    r = client.get(f"/c/{UBERLANDIA}", headers=h)
    assert f'og:image" content="https://leva.exemplo.com/{img_orig}"' in r.text
    # PUBLIC_URL tem prioridade (barra final ignorada)
    monkeypatch.setenv("PUBLIC_URL", "https://publico.example/")
    r = client.get(f"/c/{UBERLANDIA}", headers=h)
    assert f'og:image" content="https://publico.example/{img_orig}"' in r.text


def test_og_url_e_imagem_ja_absoluta(client, monkeypatch):
    monkeypatch.setenv("PUBLIC_URL", "https://publico.example")
    base = servidor._index_html()
    com_url = base.replace('<meta property="og:locale"',
                           '<meta property="og:url" content="https://velho.example/">\n<meta property="og:locale"')
    com_url = re.sub(r'property="og:image" content="[^"]*"',
                     'property="og:image" content="https://cdn.example/x.png"', com_url, count=1)
    monkeypatch.setattr(servidor, "_index_html", lambda: com_url)
    t = client.get(f"/b/{UBERLANDIA}/{CENTRO}").text
    assert f'og:url" content="https://publico.example/b/{UBERLANDIA}/{CENTRO}"' in t
    assert 'og:image" content="https://cdn.example/x.png"' in t


def test_metas_plural_e_arredondamento():
    assert servidor._pct_int(25.5) == "26%" and servidor._pct_int(26.5) == "27%"
    assert servidor._pct_int(34.4) == "34%" and servidor._pct_int(None) == "—"
    assert servidor._plural(1, "bairro", "bairros") == "1 bairro"
    assert servidor._plural(3, "bairro", "bairros") == "3 bairros"


def test_meta_cidade_omite_zero_e_singular(client, monkeypatch):
    real = servidor.montar_cidade
    def fake(cd, d, nome_reserva=None):
        c = real(cd, d, nome_reserva)
        return {**c, "alvos": {"virar": ["x"], "urna": []}}
    monkeypatch.setattr(servidor, "montar_cidade", fake)
    t = client.get(f"/c/{UBERLANDIA}").text
    desc = t.split('name="description" content="')[1].split('"')[0]
    assert "1 bairro popular onde Lula pode virar." in desc and "0 bairro" not in desc and "urna" not in desc


def test_pagina_escapa_html(client, monkeypatch):
    monkeypatch.setattr(servidor, "nome_cidade", lambda cd, reserva=None: ('X"><script>alert(1)</script>', "MG"))
    r = client.get(f"/b/{UBERLANDIA}/{CENTRO}")
    assert "<script>alert(1)</script>" not in r.text and "&lt;script&gt;" in r.text


def test_dados_nao_expostos(client):
    assert client.get("/dados_api/indice.json").status_code == 404


def test_cep_sucesso(client, monkeypatch):
    fake = {"cep": "38400-000", "logradouro": "Rua X", "bairro": "Centro", "localidade": "Uberlândia",
            "uf": "MG", "ibge": UBERLANDIA}
    monkeypatch.setattr(servidor, "viacep", lambda cep: fake)
    r = client.get("/api/cep/38400-000")
    assert r.status_code == 200
    j = r.json()
    assert j["endereco"] == {"logradouro": "Rua X", "bairro": "Centro", "localidade": "Uberlândia", "uf": "MG"}
    assert j["cidade"]["cd"] == UBERLANDIA and j["casamento"] == "exato"
    assert j["bairro"]["g"] == CENTRO and "diag" in j["bairro"]


def test_cep_municipio_fora_da_base(client, monkeypatch):
    fake = {"cep": "00000-000", "bairro": "Qualquer", "localidade": "Lugar", "uf": "MG", "ibge": "3199999"}
    monkeypatch.setattr(servidor, "viacep", lambda cep: fake)
    r = client.get("/api/cep/00000000")
    assert r.status_code == 200
    assert r.json()["cidade"] is None and r.json()["bairro"] is None and r.json()["casamento"] is None


def test_cep_inexistente_e_malformado(client, monkeypatch):
    monkeypatch.setattr(servidor, "viacep", lambda cep: {"erro": "true"})
    assert client.get("/api/cep/99999999").status_code == 404
    assert client.get("/api/cep/123").status_code == 400


def test_cep_falha_de_rede_503_e_nao_cacheia(client, monkeypatch):
    def cai(cep):
        raise servidor.ViaCepIndisponivel("timeout")
    monkeypatch.setattr(servidor, "viacep", cai)
    r = client.get("/api/cep/38400000")
    assert r.status_code == 503 and "tenta de novo" in r.json()["detail"]


def test_viacep_cache_so_de_respostas_validas(monkeypatch):
    servidor._viacep_cache.clear()
    chamadas = []
    respostas = [OSError("sem rede"), {"erro": "true"}]

    def busca(cep):
        chamadas.append(cep)
        r = respostas[len(chamadas) - 1] if len(chamadas) <= len(respostas) else {"erro": "true"}
        if isinstance(r, Exception):
            raise servidor.ViaCepIndisponivel(str(r))
        return r
    monkeypatch.setattr(servidor, "_viacep_busca", busca)
    with pytest.raises(servidor.ViaCepIndisponivel):
        servidor.viacep("11111111")
    assert "11111111" not in servidor._viacep_cache  # falha não cacheada
    assert servidor.viacep("11111111") == {"erro": "true"}  # inexistente confirmado
    servidor.viacep("11111111")
    assert len(chamadas) == 2  # a terceira veio do cache
    servidor._viacep_cache.clear()


def test_rate_limit_usa_ultimo_xff(client, monkeypatch):
    monkeypatch.setattr(servidor, "LIMITE", 3)
    # o cliente forja o 1º valor; o proxy acrescenta o IP real por último
    for i in range(3):
        h = {"X-Forwarded-For": f"forjado-{i}, 1.2.3.4"}
        assert client.get("/api/cidades?q=uberl", headers=h).status_code == 200
    assert client.get("/api/cidades?q=uberl", headers={"X-Forwarded-For": "outro, 1.2.3.4"}).status_code == 429
    assert client.get("/api/cidades?q=uberl", headers={"X-Forwarded-For": "5.6.7.8"}).status_code == 200


def test_rate_limit_chave_truncada_e_teto(client, monkeypatch):
    class R:
        headers = {"x-forwarded-for": "a, " + "9" * 200}
        client = None
    assert servidor.ip_de(R) == "9" * 64
    monkeypatch.setattr(servidor, "LIMITE_CHAVES", 10)
    for i in range(10):
        servidor._JANELAS[f"ip{i}"].append(1000.0 + i)
    servidor.limite(type("Q", (), {"headers": {"x-forwarded-for": "novo"}, "client": None})())
    assert len(servidor._JANELAS) <= 10 and "novo" in servidor._JANELAS


def test_erro_interno_sem_stack(monkeypatch):
    def quebra(*a, **k):
        raise KeyError("segredo")
    monkeypatch.setattr(servidor, "montar_cidade", quebra)
    c = TestClient(servidor.app, raise_server_exceptions=False)
    r = c.get(f"/api/municipio/{UBERLANDIA}")
    assert r.status_code == 500 and r.json() == {"detail": "Erro interno."}


def test_vivo_recarrega_por_mtime_e_tolera_json_cortado(tmp_path):
    import os
    v = servidor.Vivo()
    p = tmp_path / "x.json"
    assert v.get(p) is None
    p.write_text('{"a": 1}', encoding="utf-8")
    assert v.get(p) == {"a": 1}
    p.write_text('{"a": 2', encoding="utf-8")  # pego no meio da escrita
    os.utime(p, ns=(1, 10**18))
    assert v.get(p) == {"a": 1}
    p.write_text('{"a": 3}', encoding="utf-8")
    os.utime(p, ns=(1, 2 * 10**18))
    assert v.get(p) == {"a": 3}


def test_cidades_ordem_deterministica(client, monkeypatch, tmp_path):
    novo = {"v": 2, "cidades": [
        {"nome": "Bom Jesus do Norte", "uf": "ES", "cd": "3201001", "aptos": 99999},
        {"nome": "Bom Jesus", "uf": "PB", "cd": "2501500", "aptos": 100},
        {"nome": "Bom Jesus", "uf": "RS", "cd": "4302600", "aptos": 9000},
        {"nome": "Santo Bom Jesus", "uf": "SP", "cd": "3500000", "aptos": 500000},
        {"nome": "Bom Jesus da Lapa", "uf": "BA", "cd": "2902005"}]}  # sem aptos = 0
    (tmp_path / "indice.json").write_text(json.dumps(novo), encoding="utf-8")
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    out = client.get("/api/cidades", params={"q": "bom jesus"}).json()["cidades"]
    assert [c["cd"] for c in out] == ["4302600", "2501500", "3201001", "2902005", "3500000"]
    assert set(out[0]) == {"nome", "uf", "cd"}


def test_cidades_reais_sao_joao_e_bom_jesus(client):
    if not servidor.indice()["itens"] or "aptos" not in json.loads((servidor.DADOS / "indice.json").read_text())["cidades"][0]:
        pytest.skip("indice sem aptos")
    out = client.get("/api/cidades", params={"q": "são joão"}).json()["cidades"]
    assert any(c["nome"] == "São João de Meriti" and c["uf"] == "RJ" for c in out[:4]), out
    out = client.get("/api/cidades", params={"q": "bom jesus"}).json()["cidades"]
    assert all(c["nome"] == "Bom Jesus" for c in out[:3]), out


def test_vivo_nao_rele_arquivo_ruim_ate_mtime_mudar(tmp_path, monkeypatch):
    v = servidor.Vivo()
    p = tmp_path / "x.json"
    p.write_text('{"a": 1', encoding="utf-8")
    os.utime(p, ns=(1, 10**18))
    leituras = []
    orig = type(p).read_text
    monkeypatch.setattr(type(p), "read_text", lambda self, *a, **k: (leituras.append(self), orig(self, *a, **k))[1])
    assert v.get(p) is None and v.get(p) is None and v.get(p) is None
    assert len(leituras) == 1
    p.write_text('{"a": 1}', encoding="utf-8")
    os.utime(p, ns=(1, 2 * 10**18))
    assert v.get(p) == {"a": 1} and len(leituras) == 2


def test_toda_uf_tem_prefixo_ibge(client):
    """O Paraná (41) já ficou fora da tabela: a cidade aparecia na busca e dava 404 ao abrir."""
    import servidor
    assert sorted(servidor.PREFIXO_IBGE_UF.values()) == sorted(servidor.UFES)
    r = client.get("/api/municipio/4106902")  # Curitiba
    assert r.status_code == 200
    assert r.json()["cidade"]["uf"] == "PR"


def test_perdemos_no_contrato_da_cidade_e_do_bairro(client):
    c = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]
    por_g = {b["g"]: b for b in c["bairros"]}
    perdemos = c["alvos"]["perdemos"]
    assert perdemos and set(perdemos) <= set(por_g)
    votos = [por_g[g]["perdidos"] for g in perdemos]
    assert votos == sorted(votos, reverse=True)
    for g in perdemos:
        b = por_g[g]
        assert b["faixa"] != "ALTA" and b["queda"] >= 3.0 and isinstance(b["perdidos"], int)
    # contrato do bairro: queda/perdidos no resumo e diag.perdeu coerente com a lista
    g0 = perdemos[0]
    r = client.get(f"/api/bairro/{UBERLANDIA}/{g0}")
    assert r.status_code == 200
    bj = r.json()["bairro"]
    assert bj["queda"] == por_g[g0]["queda"] and bj["perdidos"] == por_g[g0]["perdidos"]
    p = bj["diag"]["perdeu"]
    assert p == {"queda": bj["queda"], "perdidos": bj["perdidos"], "lula22": bj["v22"]["lula"]}
    # quem não está na lista não tem diag.perdeu
    for g in list(por_g)[:40]:
        if g not in perdemos:
            assert client.get(f"/api/bairro/{UBERLANDIA}/{g}").json()["bairro"]["diag"]["perdeu"] is None


def test_feitos_expoe_investimentos_estruturados(client):
    f = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]["feitos"]
    inv = f["investimentos"]
    assert isinstance(inv["total_2022_2026"], (int, float)) and isinstance(inv["top_funcoes"], dict)
    assert all(isinstance(v, (int, float)) for v in inv["top_funcoes"].values())
    assert f["periodo"]  # texto do período, ex.: "2022–2026"
    assert f["fonte"]


@pytest.mark.skipif(not (servidor.DADOS / "social.json").exists(), reason="sem dados_api/social.json")
def test_municipio_traz_social(client):
    s = client.get(f"/api/municipio/{UBERLANDIA}").json()["cidade"]["social"]
    assert s["bf"]["familias"] > 0 and s["bf"]["ref"] and s["bf"]["valor"] > 0
    assert set(s["bpc"]) == {"total", "idosos", "pcd", "valor", "ref"}
    assert s["pop_60"] > 0 and set(s["fontes"]) == {"bolsa_familia", "bpc", "pop_60", "trab_1sm"}
    assert 0 < s["trab_1sm"]["ate_1sm"] <= s["trab_1sm"]["ocupados"]


def test_social_sem_arquivo_ou_sem_cidade(monkeypatch, tmp_path):
    monkeypatch.setattr(servidor, "DADOS", tmp_path)
    assert servidor.social_de(UBERLANDIA) is None  # sem social.json
    sociais = {"ref": {"bolsa_familia": "2026-09", "bpc": "2026-08"}, "fontes": {"pop_60": "x"},
               "municipio": {UBERLANDIA: {"pop_60": 5}, "3100104": {}}}
    (tmp_path / "social.json").write_text(json.dumps(sociais), encoding="utf-8")
    os.utime(tmp_path / "social.json", ns=(1, 9 * 10**18))
    assert servidor.social_de(UBERLANDIA) == {"pop_60": 5, "fontes": {"pop_60": "x"}}  # só o que existe
    assert servidor.social_de("3100104") is None and servidor.social_de("1") is None
