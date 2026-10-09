import diagnostico as dg

MUN = {"p_abst": 20.0, "p_lula": 40.0, "p_flavio": 50.0}


def bairro(**kw):
    b = {"g": "1", "nome": "Centro", "rural": 0, "renda": 1500, "faixa": "BAIXA",
         "lula": 300, "flavio": 500, "validos": 1000, "p_lula": 30.0, "p_flavio": 50.0,
         "aptos": 1400, "abst": 280, "p_abst": 20.0, "v22": {"lula": 40.0, "flavio": 45.0, "validos": 900}}
    b.update(kw)
    return b


def test_virar():
    d = dg.diagnosticar(bairro(), MUN)
    assert d["tipo"] == "virar" and d["rotulo"] == "Pra Lula virar"
    assert "20 pontos" in d["texto"] and "200 votos de diferença" in d["texto"]
    assert "queda forte" in d["texto"]  # swing -10
    assert len(d["acoes"]) == 5
    assert dg.tipo_de(bairro(), MUN) == "virar"


def test_urna():
    b = bairro(p_lula=55.0, p_flavio=35.0, lula=550, flavio=350, p_abst=25.0, abst=3000)
    d = dg.diagnosticar(b, MUN)
    assert d["tipo"] == "urna" and d["rotulo"] == "Pra levar à urna"
    assert "3.000 eleitores" in d["texto"] and "25%" in d["texto"]
    assert d["virada_votos"] is None and d["dif_votos"] == 200


def test_base_firme_e_abstencao_alta():
    b = bairro(faixa="ALTA", p_lula=55.0, p_flavio=35.0, lula=550, flavio=350, p_abst=18.0)
    d = dg.diagnosticar(b, MUN)
    assert d["tipo"] == "base" and d["rotulo"] == "Base firme"
    assert "Base consolidada" in d["texto"]
    d2 = dg.diagnosticar({**b, "p_abst": 22.0, "abst": 99}, MUN)
    assert d2["tipo"] == "base" and "acima da média" in d2["texto"]


def test_baixa_prioridade():
    d = dg.diagnosticar(bairro(faixa="ALTA", renda=9000), MUN)
    assert d["tipo"] == "baixa" and d["rotulo"] == "Pouca prioridade"
    assert "renda alta" in d["texto"] and "R$ 9.000 por mês" in d["texto"]
    assert len(d["acoes"]) == 2


def test_sem_dado_nao_cai_em_base():
    b = bairro(p_lula=None, p_flavio=None, lula=0, flavio=0)
    d = dg.diagnosticar(b, MUN)
    assert d["tipo"] == "sem_dado" and d["rotulo"] == "Sem dado suficiente"
    assert d["acoes"] == [] and "votos suficientes" in d["texto"]
    assert dg.tipo_de(b, MUN) == "sem_dado"


def test_dif_e_virada_votos():
    d = dg.diagnosticar(bairro(lula=100, flavio=201), MUN)
    assert d["dif_votos"] == 101 and d["virada_votos"] == 51
    d = dg.diagnosticar(bairro(lula=300, flavio=301), MUN)
    assert d["dif_votos"] == 1 and d["virada_votos"] == 1
    d = dg.diagnosticar(bairro(lula=500, flavio=200, p_lula=50.0, p_flavio=20.0), MUN)
    assert d["dif_votos"] == 300 and d["virada_votos"] is None


def test_formatacao_ptbr():
    assert dg.fmt(1234567) == "1.234.567"
    assert dg.pct(36.1) == "36,1%" and dg.pct(None) == "—" and dg.pct(40.0) == "40%"
    assert dg.fmt(None) == "0"


def test_alvos_ordenacao():
    bs = [
        bairro(g="a", p_lula=30.0, p_flavio=50.0),            # margem 20
        bairro(g="b", p_lula=44.0, p_flavio=46.0),            # margem 2 -> primeiro
        bairro(g="c", faixa="MEDIA", p_lula=30.0, p_flavio=50.0),  # MEDIA não entra em virar
        bairro(g="d", p_lula=60.0, p_flavio=30.0, p_abst=22.0),    # urna (>= 21.5)
        bairro(g="e", faixa="MEDIA", p_lula=60.0, p_flavio=30.0, p_abst=30.0),  # urna, maior abst
        bairro(g="f", p_lula=60.0, p_flavio=30.0, p_abst=21.4),    # abaixo do corte
        bairro(g="h", faixa="ALTA", p_lula=60.0, p_flavio=30.0, p_abst=40.0),  # ALTA fora
        bairro(g="i", p_lula=None, p_flavio=None, p_abst=40.0),    # sem dado fora
        bairro(g="j", p_lula=40.0, p_flavio=40.0, p_abst=25.0),    # empate entra em urna
    ]
    r = dg.alvos(bs, MUN)
    assert r["virar"] == ["b", "a"]
    assert r["urna"] == ["e", "j", "d"]  # p_abst decrescente; empate (margem 0) conta como urna


def test_alvos_sem_abst_da_cidade():
    assert dg.alvos([bairro(p_lula=60.0, p_flavio=30.0)], {"p_abst": None})["urna"] == []


def test_nome_exibicao():
    assert dg.nome_exibicao({"nome": "Centro", "rural": 0}) == "Centro"
    assert dg.nome_exibicao({"nome": "", "rural": 1}) == "Zona rural"
    assert dg.nome_exibicao({"nome": None, "rural": 0}) == "Sem bairro delimitado"


# ---------------------------------------------------------------- quem a gente perdeu
def test_queda_e_perdidos():
    b = bairro(p_lula=33.8, validos=2400, v22={"lula": 42.1, "flavio": 50, "validos": 2000})
    assert dg.queda_de(b) == 8.3
    assert dg.perdidos_de(b) == round(8.3 / 100 * 2400)  # 199
    assert dg.perdeu_de(b) == {"queda": 8.3, "perdidos": 199, "lula22": 42.1}


def test_queda_sem_dado_de_2022_ou_de_2026():
    assert dg.queda_de(bairro(v22=None)) is None
    assert dg.queda_de(bairro(v22={})) is None
    assert dg.queda_de(bairro(p_lula=None)) is None
    assert dg.perdidos_de(bairro(v22=None)) is None
    assert dg.perdeu_de(bairro(v22=None)) is None
    assert dg.perdidos_de(bairro(validos=None)) is None


def test_lula_subiu_tem_queda_negativa_e_nao_perde_voto():
    b = bairro(p_lula=45.0, v22={"lula": 40.0})
    assert dg.queda_de(b) == -5.0
    assert dg.perdidos_de(b) is None and dg.perdeu_de(b) is None
    assert dg.diagnosticar(b, MUN)["perdeu"] is None


def test_perdemos_limite_e_renda_alta():
    assert dg.QUEDA_MIN == 3.0
    assert dg.perdeu_de(bairro(p_lula=37.0, v22={"lula": 40.0}))["queda"] == 3.0   # no limite entra
    assert dg.perdeu_de(bairro(p_lula=37.1, v22={"lula": 40.0})) is None          # 2,9 fica de fora
    assert dg.perdeu_de(bairro(faixa="ALTA", p_lula=20.0)) is None                  # renda alta fora
    assert dg.perdeu_de(bairro(faixa="MEDIA", p_lula=30.0))["queda"] == 10.0


def test_alvos_perdemos_ordenacao_e_filtro():
    bs = [
        bairro(g="a", p_lula=30.0, validos=1000),                       # 10 pp, 100 votos
        bairro(g="b", p_lula=34.0, validos=3000),                       # 6 pp, 180 votos -> primeiro
        bairro(g="c", p_lula=30.0, validos=1000),                       # empata com a: g desempata
        bairro(g="d", p_lula=35.0, validos=2000, v22={"lula": 45.0}),   # 10 pp, 200 votos -> primeiro
        bairro(g="e", faixa="ALTA", p_lula=10.0, validos=9000),         # renda alta fora
        bairro(g="f", p_lula=38.0, validos=9000),                       # 2 pp fora
        bairro(g="h", p_lula=50.0, validos=9000),                       # subiu fora
        bairro(g="i", v22=None, validos=9000),                          # sem 2022 fora
        bairro(g="j", p_lula=34.0, validos=1800),                       # 6 pp, 108 votos
    ]
    r = dg.alvos(bs, MUN)
    assert r["perdemos"] == ["d", "b", "j", "a", "c"]
    # desempate por queda: mesmos votos, maior queda primeiro
    r2 = dg.alvos([bairro(g="x", p_lula=30.0, validos=1000, v22={"lula": 40.0}),
                   bairro(g="y", p_lula=20.0, validos=500, v22={"lula": 40.0})], MUN)
    assert r2["perdemos"] == ["y", "x"]  # 100 votos cada; y caiu 20 pp, x 10 pp


def test_sem_dado_nao_entra_em_perdemos():
    d = dg.diagnosticar(bairro(p_flavio=None), MUN)
    assert d["tipo"] == "sem_dado" and d["perdeu"] is None
    assert dg.alvos([bairro(g="s", p_flavio=None)], MUN)["perdemos"] == []


def test_perdidos_que_arredondam_para_zero_sao_none():
    b = bairro(p_lula=39.0, validos=40, v22={"lula": 40.0})  # 1,0 pt de 40 votos = 0,4 -> 0
    assert dg.queda_de(b) == 1.0 and dg.perdidos_de(b) is None
    b = bairro(p_lula=30.0, validos=3, v22={"lula": 40.0})   # queda 10, 0,3 voto -> 0: fora de perdemos
    assert dg.perdidos_de(b) is None and dg.perdeu_de(b) is None
    assert dg.alvos([b], MUN)["perdemos"] == []
