from datetime import date

import social_municipio as sm

CSV = """anomes_s,codigo_ibge,municipio,sigla_uf,qtd_familias_beneficiarias_bolsa_familia_i,valor_repassado_bolsa_familia_f,bpc_ben_i,bpc_idoso_ben_i,bpc_pcd_ben_i,bpc_val_f
202609,317020,Uberlândia,MG,31939,21211642.0,,,,
202609,310010,Abadia dos Dourados,MG,0,0.0,,,,
202609,310020,Abaeté,MG,1200,800000.456,300,100,200,400000.0
"""


def test_parse_misocial():
    d = sm.parse_misocial(CSV)
    assert set(d) == {"317020", "310010", "310020"}
    assert d["317020"]["familias"] == 31939 and d["317020"]["bf_valor"] == 21211642.0
    assert d["317020"]["bpc"] == 0  # vazio vira 0
    assert d["310020"]["idosos"] == 100 and d["310020"]["pcd"] == 200


def test_parse_sidra_ignora_valores_ausentes():
    lista = [{"D1C": "Município (Código)", "V": "Valor"},
             {"D1C": "3170206", "V": "100"}, {"D1C": "3170206", "V": "50"},
             {"D1C": "3100104", "V": "-"}, {"D1C": "3100203", "V": "X"}, {"D1C": "3100302", "V": "..."}]
    assert sm.parse_sidra(lista) == {"3170206": 150}


def test_escolher_mes():
    contagens = {"202610": 0, "202609": 5570, "202608": 5570}
    assert sm.escolher_mes(["202610", "202609", "202608"], contagens.get) == "202609"
    assert sm.escolher_mes(["202610"], contagens.get) is None
    assert sm.escolher_mes(["202610", "202609"], lambda m: None if m == "202610" else 6000) == "202609"
    assert sm.escolher_mes(["202609"], lambda m: 4999) is None


def test_meses_recentes_vira_o_ano():
    m = sm.meses_recentes(date(2026, 2, 10), 3)
    assert m == ["202602", "202601", "202512", "202511"]


def test_montar_omite_chaves_sem_dado():
    mis = sm.parse_misocial(CSV)
    mun = sm.montar(["3170206", "3100100", "3100200", "9999999"], mis, mis, {"3170206": 108148, "3100200": 0})
    assert mun["3170206"] == {"bf": {"familias": 31939, "valor": 21211642.0}, "pop_60": 108148}
    assert "3100100" not in mun and "9999999" not in mun  # zerado / inexistente: sem registro
    assert sm.montar(["3100200"], mis, mis, {"3100200": 0}) == {
        "3100200": {"bf": {"familias": 1200, "valor": 800000.46},
                    "bpc": {"total": 300, "idosos": 100, "pcd": 200, "valor": 400000.0}}}


def test_parse_sidra_renda_soma_faixas_ate_1sm():
    cab = {"D1C": "Município (Código)", "D5C": "Classes (Código)", "V": "Valor"}
    lista = [cab,
             {"D1C": "3170206", "D5C": "99822", "V": "4041"},
             {"D1C": "3170206", "D5C": "99823", "V": "10054"},
             {"D1C": "3170206", "D5C": "99824", "V": "67746"},
             {"D1C": "3170206", "D5C": "96177", "V": "371401"},
             {"D1C": "3100100", "D5C": "99822", "V": "-"},
             {"D1C": "3100100", "D5C": "96177", "V": "900"}]
    r = sm.parse_sidra_renda(lista)
    assert r["3170206"] == {"ate_1sm": 81841, "ocupados": 371401}
    mun = sm.montar(["3170206", "3100100"], {}, {}, {}, r)
    assert mun == {"3170206": {"trab_1sm": {"ate_1sm": 81841, "ocupados": 371401}}}  # sem faixa, sem chave
