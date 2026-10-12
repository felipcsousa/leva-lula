# -*- coding: utf-8 -*-
"""
Base comum do pipeline padrão (pipeline_brasil.py) e dos extras (extras.py): códigos dos votáveis,
normalização de nomes, a conta de votos por local/bairro e a soma campo a campo. Sem efeito colateral.
"""
import re
import unicodedata
from collections import defaultdict

LULA, FLAVIO = "13", "22"  # NR_VOTAVEL dos dois candidatos acompanhados
BRANCO, NULO = "95", "96"  # confirmado no CSV do TSE: NR_VOTAVEL 95 = "VOTO BRANCO", 96 = "VOTO NULO"

# campos de uma contagem somável (local, bairro, município...) e os publicados nos totais (extras)
CONTA = ("lula", "flavio", "validos", "br", "nu", "aptos", "comp")
CAMPOS = ("lula", "flavio", "validos", "aptos", "abst", "br", "nu")


def norm(s):
    if not s:
        return ""
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("'", " ").replace("-", " ").replace("_", " ")
    return re.sub(r"\s+", " ", s).strip().upper()


def contar(v, aptos=0):
    """Contagem de UM local a partir de seus votos {NR_VOTAVEL: votos} e dos aptos. `validos` inclui os demais
    candidatos (tudo menos branco e nulo); `comp` (comparecimento) é o total de votos. Todos os campos são somáveis."""
    return {"lula": v.get(LULA, 0), "flavio": v.get(FLAVIO, 0),
            "validos": sum(q for vot, q in v.items() if vot not in (BRANCO, NULO)),
            "br": v.get(BRANCO, 0), "nu": v.get(NULO, 0),
            "aptos": aptos, "comp": sum(v.values())}


def fechar(c):
    """Acrescenta a abstenção (aptos - comparecimento, cortada em zero) a uma contagem. O corte vale no nível
    de quem fecha: a abstenção de um bairro NÃO é a soma das dos seus locais (um local pode ter mais votos que aptos)."""
    return {**c, "abst": max(c["aptos"] - c["comp"], 0)}


def contar_grupo(chaves, votos, elei):
    """Contagem fechada de um grupo (bairro): soma dos locais `chaves`, abstenção calculada sobre a soma."""
    return fechar(somar((contar(votos.get(k, {}), elei.get(k, {}).get("aptos", 0)) for k in chaves), CONTA))


def somar(itens, campos, outros=False):
    """Soma campo a campo (município, UF, Brasil). Com outros=True os itens trazem também "outros"
    ([{"nome","votos"}]) e eles são fundidos por nome: votos desc, nome."""
    itens = list(itens)
    out = {c: sum(i[c] for i in itens) for c in campos}
    if outros:
        acum = defaultdict(int)
        for i in itens:
            for o in i["outros"]:
                acum[o["nome"]] += o["votos"]
        out["outros"] = [{"nome": n, "votos": q} for n, q in sorted(acum.items(), key=lambda x: (-x[1], x[0]))]
    return out
