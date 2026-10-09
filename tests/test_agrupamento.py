import agrupamento as ag


def setores(n_bairro=0, n_sub=0, n_dist=0, rurais=0):
    """Setores sintéticos: (cd_bairro, cd_sub, cd_dist). Cada unidade tem 3 setores."""
    out = []
    for i in range(n_bairro):
        out += [(f"B{i}", "", "")] * 3
    for i in range(max(n_sub, n_dist)):
        out += [("", f"S{i}" if i < n_sub else "", f"D{i}" if i < n_dist else "")] * 3
    out += [("", "", "")] * rurais
    return out


def test_municipio_com_bairros_fica_inalterado():
    # qualquer CD_BAIRRO preenchido manda, mesmo com 96 distritos
    s = setores(n_dist=96) + [("123", "", "D0")]
    assert ag.nivel_municipio(s) == "bairro"
    assert ag.chave_grupo("bairro", "123", "", "D0", False) == "123"
    assert ag.chave_grupo("bairro", "", "", "D0", False) == "SEMBAIRRO"
    assert ag.chave_grupo("bairro", "", "", "D0", True) == "RURAL"


def test_distritos_viram_grupos_d():
    s = setores(n_dist=96)
    assert ag.nivel_municipio(s) == "distrito"
    assert ag.chave_grupo("distrito", "", "", "355030805", False) == "D:355030805"
    assert ag.chave_grupo("distrito", "", "", "355030805", True) == "D:355030805"  # rural entra no distrito
    assert ag.chave_grupo("distrito", "", "", "", True) == "RURAL"
    assert ag.nome_grupo("distrito", "", "SUB", "Sé") == "Sé"


def test_subdistritos_viram_grupos_s():
    s = setores(n_sub=64) + [("", f"S{i}", "DX") for i in range(64)] + [("", "", "DY")]
    assert ag.nivel_municipio(s) == "subdistrito"
    assert ag.chave_grupo("subdistrito", "", "5208707", "D1", True) == "S:5208707"
    assert ag.chave_grupo("subdistrito", "", "", "D1", False) == "SEMBAIRRO"
    assert ag.nome_grupo("subdistrito", "", "Sub", "Dist") == "Sub"


def test_empate_subdistritos_e_distritos_vale_distrito():
    s = [("", f"S{i}", f"D{i}") for i in range(96)]  # como São Paulo: 96 × 96
    assert ag.nivel_municipio(s) == "distrito"


def test_subdistritos_mais_finos_que_distritos_ganham():
    s = [("", f"S{i}", f"D{i % 2}") for i in range(64)]  # como Goiânia: 64 × 2
    assert ag.nivel_municipio(s) == "subdistrito"
    s = [("", f"S{i}", f"D{i % 8}") for i in range(20)]
    assert ag.nivel_municipio(s) == "subdistrito"


def test_poucas_unidades_voltam_a_regra_classica():
    s = [("", "", f"D{i}") for i in range(ag.MIN_UNIDADES - 1)]
    assert ag.nivel_municipio(s) == "bairro"
    s = [("", f"S{i}", "D0") for i in range(ag.MIN_UNIDADES - 1)]
    assert ag.nivel_municipio(s) == "bairro"
    s = [("", "", f"D{i}") for i in range(3)]  # ex.: município com 3 distritos
    assert ag.nivel_municipio(s) == "bairro"
    assert ag.chave_grupo("bairro", "", "", "D1", False) == "SEMBAIRRO"
    assert ag.chave_grupo("bairro", "", "", "D1", True) == "RURAL"
    assert ag.nivel_municipio([]) == "bairro"


def test_minimo_e_inclusivo():
    assert ag.nivel_municipio([("", "", f"D{i}") for i in range(ag.MIN_UNIDADES)]) == "distrito"


def test_df_inalterado():
    # DF: nenhum CD_BAIRRO, 33 subdistritos, 1 distrito -> grupos S:, como antes
    s = [("", f"5300108{i:04d}", "530010805") for i in range(33)]
    assert ag.nivel_municipio(s) == "subdistrito"
    assert ag.chave_grupo("subdistrito", "", "53001080515", "530010805", True, "DF") == "S:53001080515"
    assert ag.chave_grupo("subdistrito", "", "53001080515", "530010805", False, "DF") == "S:53001080515"
    assert ag.chave_grupo("subdistrito", "", "", "530010805", True, "DF") == "RURAL"
    # regra clássica com a exceção do DF preservada
    assert ag.chave_grupo("bairro", "", "53001080515", "", True, "DF") == "S:53001080515"
    assert ag.chave_grupo("bairro", "", "53001080515", "", True, "GO") == "RURAL"
    assert ag.chave_grupo("bairro", "", "53001080515", "", False, "GO") == "SEMBAIRRO"
    assert ag.nome_grupo("bairro", "", "Plano Piloto", "") == "Plano Piloto"
    assert ag.nome_grupo("bairro", "Centro", "Sub", "") == "Centro"


def test_subdistrito_sem_nome_usa_o_do_distrito():
    assert ag.nome_grupo("subdistrito", "", "", "Cascata") == "Cascata"
