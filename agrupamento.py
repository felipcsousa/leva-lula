# -*- coding: utf-8 -*-
"""
Regra única de agrupamento dos setores censitários (usada por pipeline_brasil.py e mapa_bairros.py).

O IBGE não delimita bairros (CD_BAIRRO vazio) em várias cidades grandes. Em cada município o nível
de agrupamento é escolhido sobre TODOS os setores dele na malha do Censo 2022:

  1. algum setor com CD_BAIRRO preenchido      -> "bairro" (regra clássica, sem mudança)
  2. senão, >= MIN_UNIDADES subdistritos e mais
     subdistritos do que distritos              -> "subdistrito" (grupo "S:"+CD_SUBDIST)
  3. senão, >= MIN_UNIDADES distritos           -> "distrito"    (grupo "D:"+CD_DIST)
  4. senão                                       -> "bairro" (regra clássica: RURAL / SEMBAIRRO)

Os subdistritos só ganham dos distritos quando são uma divisão mais fina (Goiânia: 64 × 2); quando
há tantos subdistritos quanto distritos (São Paulo: 96 × 96) a divisão é a mesma e vale o distrito.

Nos níveis distrito/subdistrito, os setores rurais entram na própria unidade. Setores sem o código
da unidade (raros) caem em RURAL/SEMBAIRRO. Stdlib pura.
"""

MIN_UNIDADES = 5  # nº mínimo de distritos/subdistritos distintos para agrupar por eles

BAIRRO, SUBDISTRITO, DISTRITO = "bairro", "subdistrito", "distrito"
ESPECIAIS = ("RURAL", "SEMBAIRRO")


def nivel_municipio(setores):
    """setores: iterável de (cd_bairro, cd_sub, cd_dist) de TODOS os setores do município.
    Devolve "bairro", "subdistrito" ou "distrito"."""
    subs, dists = set(), set()
    for cd_bairro, cd_sub, cd_dist in setores:
        if cd_bairro:
            return BAIRRO
        if cd_sub:
            subs.add(cd_sub)
        if cd_dist:
            dists.add(cd_dist)
    if len(subs) >= MIN_UNIDADES and len(subs) > len(dists):
        return SUBDISTRITO
    if len(dists) >= MIN_UNIDADES:
        return DISTRITO
    return BAIRRO


def chave_grupo(nivel, cd_bairro, cd_sub, cd_dist, rural, uf=""):
    """Chave `g` do grupo de um setor. `rural`: setor fora da zona urbana (SITUACAO != "Urbana")."""
    if nivel == SUBDISTRITO and cd_sub:
        return "S:" + cd_sub
    if nivel == DISTRITO and cd_dist:
        return "D:" + cd_dist
    if cd_bairro:
        return cd_bairro
    if nivel == BAIRRO and uf == "DF" and cd_sub:
        return "S:" + cd_sub  # Brasília: regiões administrativas = subdistritos
    return "RURAL" if rural else "SEMBAIRRO"


def nome_grupo(nivel, nm_bairro, nm_sub, nm_dist):
    """Nome do grupo a partir dos atributos de um setor dele."""
    if nivel == DISTRITO:
        return nm_dist or nm_sub or ""
    if nivel == SUBDISTRITO:
        return nm_sub or nm_dist or nm_bairro or ""  # subdistrito rural costuma vir sem nome: vale o do distrito
    return nm_bairro or nm_sub or ""
