# -*- coding: utf-8 -*-
"""
Leva Lula — diagnóstico por bairro (módulo puro, sem FastAPI).

Porte da função `diagnostico(b, mun)` que vivia em site/app.js, mais os filtros
`converter` / `mobilizar` (agora `alvos`). Formatação numérica pt-BR: milhar com
".", decimal com ",".
"""

CANDIDATO = "Flávio Bolsonaro"

ROTULOS = {
    "virar": "Pra Lula virar",
    "urna": "Pra levar à urna",
    "base": "Base firme",
    "baixa": "Pouca prioridade",
    "sem_dado": "Sem dado suficiente",
}

# queda mínima (pontos percentuais de Lula desde 2022) para entrar na lista "Perdemos"
QUEDA_MIN = 3.0

# quanto acima da média da cidade a abstenção precisa estar para contar como "alta"
FOLGA_ABST = 1.5


# ---------------------------------------------------------------- formatação pt-BR
def _num(x):
    """Equivale a Number.prototype.toLocaleString('pt-BR') (até 3 casas decimais)."""
    if isinstance(x, float):
        x = round(x, 3)
        if x == int(x):
            x = int(x)
    if isinstance(x, int):
        s = f"{x:,}"
    else:
        s = f"{x:,.3f}".rstrip("0").rstrip(".")
    return s.replace(",", "\0").replace(".", ",").replace("\0", ".")


def fmt(n):
    return _num(0 if n is None else n)


def pct(x):
    return "—" if x is None else _num(x) + "%"


# ---------------------------------------------------------------- utilidades
def nome_exibicao(b):
    nome = (b.get("nome") or "").strip()
    if nome:
        return nome
    return "Zona rural" if b.get("rural") else "Sem bairro delimitado"


def _margem(b):
    pf, pl = b.get("p_flavio"), b.get("p_lula")
    return None if pf is None or pl is None else pf - pl


def _abst_alta(b, mun):
    pa, pm = b.get("p_abst"), (mun or {}).get("p_abst")
    return pa is not None and pm is not None and pa >= pm + FOLGA_ABST


def _classificar(b, mun):
    """Devolve (slug, margem, pobre, abst_alta)."""
    margem = _margem(b)
    pobre = b.get("faixa") == "BAIXA"
    alta = _abst_alta(b, mun)
    if margem is None:
        return "sem_dado", margem, pobre, alta
    if pobre and margem > 0:
        return "virar", margem, pobre, alta
    if pobre and alta:  # margem <= 0
        return "urna", margem, pobre, alta
    if margem <= 0:
        return "base", margem, pobre, alta
    return "baixa", margem, pobre, alta


def tipo_de(b, mun):
    """Classificação leve (só o slug), para varrer todos os bairros de uma cidade."""
    return _classificar(b, mun)[0]


def dif_virada(b):
    """(dif_votos, virada_votos) em votos absolutos."""
    lula, flavio = b.get("lula"), b.get("flavio")
    if lula is None or flavio is None:
        return None, None
    dif = abs(flavio - lula)
    return dif, (dif // 2 + 1 if flavio > lula else None)


def queda_de(b):
    """Pontos percentuais que Lula caiu desde 2022 (v22.lula − p_lula, 1 casa); negativo = subiu; None sem dado."""
    v22 = b.get("v22") or {}
    l22, l26 = v22.get("lula"), b.get("p_lula")
    if l22 is None or l26 is None:
        return None
    return round(l22 - l26, 1)


def perdidos_de(b):
    """Estimativa de votos perdidos: queda (pp) aplicada aos válidos de 2026. Só com queda > 0, senão None."""
    queda = queda_de(b)
    validos = b.get("validos")
    if queda is None or queda <= 0 or validos is None:
        return None
    perdidos = round(queda / 100 * validos)
    return perdidos if perdidos > 0 else None  # arredondou para 0: não vira "cerca de 0 votos"


def perdeu_de(b):
    """{queda, perdidos, lula22} se o bairro entra em "Perdemos" (renda não alta, queda >= QUEDA_MIN, com placar
    de 2026 — bairro sem_dado fica de fora); senão None."""
    queda, perdidos = queda_de(b), perdidos_de(b)
    if _margem(b) is None or b.get("faixa") == "ALTA" or queda is None or queda < QUEDA_MIN or perdidos is None:
        return None
    return {"queda": queda, "perdidos": perdidos, "lula22": b["v22"]["lula"]}


# ---------------------------------------------------------------- diagnóstico
def diagnosticar(b, mun):
    mun = mun or {}
    tipo, margem, _pobre, abst_alta = _classificar(b, mun)
    dif_votos, virada_votos = dif_virada(b)
    rotulo = ROTULOS[tipo]

    if tipo == "sem_dado":
        texto = ("Não há votos suficientes computados neste recorte para comparar Lula e "
                 f"{CANDIDATO}. Sem esse número não dá para dizer se o bairro vira, se é base "
                 "ou se vale mobilizar — melhor olhar a cidade como um todo.")
        return {"tipo": tipo, "rotulo": rotulo, "texto": texto, "acoes": [],
                "dif_votos": dif_votos, "virada_votos": virada_votos, "perdeu": perdeu_de(b)}

    renda = b.get("renda")
    renda_txt = f"R$ {fmt(renda)} por mês" if renda else "sem dado de renda"
    renda_media = f"renda média de {renda_txt}" if renda else "sem dado de renda"
    renda_com = renda_media if renda else "renda não informada"
    v22 = b.get("v22") or {}
    swing = (b["p_lula"] - v22["lula"]
             if v22.get("lula") is not None and b.get("p_lula") is not None else None)
    dif_txt = dif_votos if dif_votos is not None else round(abs(margem) / 100 * (b.get("validos") or 0))
    abst = b.get("abst")
    p_abst = b.get("p_abst")
    acoes = []

    if tipo == "virar":
        texto = (f"Este é um dos bairros populares da cidade ({renda_media}) — e mesmo assim {CANDIDATO} está na frente "
                 f"por {_num(margem)} pontos ({fmt(dif_txt)} votos de diferença). ")
        if swing is not None:
            texto += f"Em 2022 o Lula tinha {pct(v22['lula'])} aqui e hoje tem {pct(b['p_lula'])}. "
            texto += ("Essa queda forte pode indicar gente que ficou em casa ou mudou de voto — eleitor que dá pra recuperar. "
                      if swing < -4 else "A base ainda está presente; falta organizá-la. ")
        if p_abst is not None:
            texto += (f"E {pct(p_abst)} das pessoas daqui não compareceram ({fmt(abst)} eleitores). "
                      "Recuperar quem ficou em casa vale mais do que discutir com quem já decidiu.")
        acoes = [
            "Presença de gente de verdade na porta dos locais de votação, mercados e ponto de ônibus — todo fim de semana, não só véspera.",
            "Ouvir antes de falar: as 3 maiores reclamações do bairro (água, ônibus, emprego, saúde) viram a pauta da conversa.",
            "Chamar quem o bairro já escuta: agente de saúde, presidente de associação, professor, líder de igreja.",
            f"Mutirão de comparecimento: {fmt(abst)} pessoas ficaram em casa aqui. Recadastro, carona no dia e lembrete de porta em porta." if p_abst is not None else "",
            "Procurar quem votou Lula em 2022 e não votou em 2026 — conversa de vizinho pra vizinho, seção por seção." if swing is not None and swing < -4 else "",
        ]
        acoes = [a for a in acoes if a]
    elif tipo == "urna":
        texto = (f"Bairro popular ({renda_media}) onde o Lula já ganha — mas {pct(p_abst)} das pessoas aptas não votaram "
                 f"({fmt(abst)} eleitores), mais do que a média da cidade ({pct(mun.get('p_abst'))}). "
                 f"Aqui não precisa convencer ninguém: cada pessoa levada à urna é, muito provavelmente, voto do Lula (o bairro dá {pct(b['p_lula'])} a ele). "
                 "É o bairro com melhor retorno por hora de trabalho na cidade.")
        acoes = [
            f"Meta simples: trazer metade das {fmt(abst)} pessoas que faltaram na última eleição.",
            "Grupo de WhatsApp por rua e por seção; lembrete na véspera e carona no domingo.",
            "Idosos e quem tem dificuldade de locomoção precisam de companhia e transporte — fila e sol desistem gente.",
            "Rádio de buzina, carro de som e igreja lembrando a data: abstenção se vence com logística, não com discurso.",
        ]
    elif tipo == "base":
        texto = f"Bairro onde o Lula ganha ({pct(b['p_lula'])} × {pct(b['p_flavio'])}), com {renda_com}."
        if abst_alta:
            texto += f" A abstenção de {pct(p_abst)} está acima da média da cidade — ainda vale garantir presença e transporte no dia."
        else:
            texto += " Base consolidada: o esforço extra rende mais nos bairros-alvo listados abaixo."
        if swing is not None and swing < -5:
            texto += f" Fica o alerta: o Lula caiu {_num(abs(swing))} pontos aqui desde 2022 — sinal de desgaste para acompanhar."
        acoes = [
            "Presença leve de agradecimento e prestação de contas — sem gastar força de rua aqui.",
            (f"Mesmo em base, abstenção alta custa caro: são {fmt(abst)} eleitores em casa." if abst_alta
             else "Usar as lideranças daqui como multiplicadores nos bairros vizinhos mais difíceis."),
        ]
    else:  # baixa
        faixa = b.get("faixa")
        texto = (f"Bairro de renda {faixa.lower() if faixa else 'sem classificação'} ({renda_txt}) onde {CANDIDATO} ganha com folga "
                 f"({pct(b['p_flavio'])} × {pct(b['p_lula'])}). Fazer o Lula ganhar aqui custa caro — a energia da cidade rende mais nos bairros populares do mapeamento abaixo.")
        acoes = [
            "Não concentrar mutirões de rua aqui.",
            "Só presença institucional e prestação de contas.",
        ]

    return {"tipo": tipo, "rotulo": rotulo, "texto": texto, "acoes": acoes,
            "dif_votos": dif_votos, "virada_votos": virada_votos, "perdeu": perdeu_de(b)}


# ---------------------------------------------------------------- alvos da cidade
def alvos(bairros, mun):
    """{"virar", "urna", "perdemos": [g...]} — `converter`/`mobilizar` do front antigo + quem a gente perdeu desde 2022."""
    mun = mun or {}
    converter = [b for b in bairros
                 if b.get("faixa") == "BAIXA" and b.get("p_flavio") is not None
                 and b.get("p_lula") is not None and b["p_flavio"] > b["p_lula"]]
    converter.sort(key=lambda b: b["p_flavio"] - b["p_lula"])

    pm = mun.get("p_abst")
    mobilizar = []
    if pm is not None:
        mobilizar = [b for b in bairros
                     if b.get("faixa") in ("BAIXA", "MEDIA")
                     and b.get("p_lula") is not None and b.get("p_flavio") is not None
                     and b["p_lula"] >= b["p_flavio"]
                     and b.get("p_abst") is not None and b["p_abst"] >= pm + FOLGA_ABST]
        mobilizar.sort(key=lambda b: b["p_abst"], reverse=True)
    perdemos = [(b, p) for b in bairros for p in [perdeu_de(b)] if p]
    perdemos.sort(key=lambda t: (-t[1]["perdidos"], -t[1]["queda"], t[0]["g"]))
    return {"virar": [b["g"] for b in converter], "urna": [b["g"] for b in mobilizar],
            "perdemos": [b["g"] for b, _ in perdemos]}
