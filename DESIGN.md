---
name: Leva Lula
description: "Muro de lambe-lambe que cola o retrato eleitoral do bairro por CEP — TSE + IBGE viram cartaz e plano de ação."
colors:
  muro: "#413c36"
  papel: "#ede4d0"
  papel-2: "#e6dbc4"
  papel-3: "#f1e9d8"
  ficha-papel: "#efe8d9"
  ficha-tinta: "#5f5747"
  etiqueta-papel: "#d8ccb2"
  etiqueta-tinta: "#403a32"
  verm: "#c1121f"
  verm-esc: "#8f0d17"
  tinta: "#1a1512"
  tinta-2: "#4a423a"
typography:
  display:
    fontFamily: "Anton, 'Arial Narrow', sans-serif"
    fontSize: "clamp(50px, 10.5vw, 92px)"
    fontWeight: 400
    lineHeight: 0.9
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Anton, 'Arial Narrow', sans-serif"
    fontSize: "clamp(34px, 6.4vw, 62px)"
    fontWeight: 400
    lineHeight: 0.94
    letterSpacing: "-0.01em"
  secao:
    fontFamily: "Anton, 'Arial Narrow', sans-serif"
    fontSize: "clamp(26px, 4.6vw, 44px)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.01em"
  subsecao:
    fontFamily: "Anton, 'Arial Narrow', sans-serif"
    fontSize: "clamp(17px, 2.4vw, 22px)"
    fontWeight: 400
    letterSpacing: "0.015em"
  numero:
    fontFamily: "Anton, 'Arial Narrow', sans-serif"
    fontSize: "clamp(26px, 4vw, 38px)"
    fontWeight: 400
    lineHeight: 1
  corpo:
    fontFamily: "Archivo, 'Helvetica Neue', sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  rotulo:
    fontFamily: "Archivo, 'Helvetica Neue', sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: "0.06em"
components:
  cartaz:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    padding: "clamp(18px, 3.4vw, 34px)"
  busca:
    backgroundColor: "{colors.papel-3}"
    padding: "clamp(18px, 3vw, 26px)"
    width: "max 540px"
  busca-input:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    padding: "12px 12px 9px"
    typography: "{typography.corpo}"
  botao-vermelho:
    backgroundColor: "{colors.verm}"
    textColor: "{colors.papel}"
    padding: "15px 22px 13px"
    typography: "{typography.rotulo}"
  carimbo:
    textColor: "{colors.verm}"
    padding: "6px 14px 4px"
    typography: "{typography.subsecao}"
  selo:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
    padding: "2px 7px 1px"
  selo-baixa:
    backgroundColor: "{colors.verm}"
    textColor: "{colors.papel}"
    padding: "2px 7px 1px"
  ficha:
    backgroundColor: "{colors.ficha-papel}"
    textColor: "{colors.ficha-tinta}"
    padding: "2px 7px"
  etiqueta:
    backgroundColor: "{colors.etiqueta-papel}"
    textColor: "{colors.etiqueta-tinta}"
    padding: "14px 18px"
---

# Design System: Leva Lula

## Overview

**Creative North Star: "Lambe-lambe"**

A página é um muro de cartazes colados — não um app flutuando em fundo neutro. O fundo é o muro cinza-manchado (#413c36) com manchas escuras em gradientes radiais e camadas de cartazes antigos semitransparentes por trás; cada consulta levanta uma camada nova do muro e cola o cartaz do bairro de hoje por cima do resultado de ontem. Toda superfície de conteúdo é papel cru rasgado, levemente torto, com sombra dura de papel sobre parede. Densidade média, voz de imprensa popular, zero verniz de gráfica de partido.

O movimento é um só e temático: **todo movimento imita um gesto físico da oficina de lambe-lambe** — colar, carimbar, passar rolo de tinta, borrifar estêncil, riscar a caneta. Nada de fade genérico, parallax, bounce de app, confete, emoji ou brilho. Profundidade vem de empilhamento físico (papel sobre papel sobre muro), nunca de glow ou blur colorido. Seção completa em **Motion**.

**Características-chave:**
- Muro escuro texturizado como único fundo; papel cru como única superfície de conteúdo.
- Vermelho cola usado só em ação e selo — nunca como área grande.
- Rasgos de clip-path e rotações leves em vez de border-radius e alinhamento perfeito.
- Todo número de resultado carrega ficha de procedência (TSE/IBGE).
- Anton em caixa alta para tudo que é "madeira de letra"; Archivo para o que se lê.
- Movimento só de gestos de oficina (colar, carimbar, rolo, estêncil, caneta), sempre atrás de `prefers-reduced-motion: no-preference`; o estado final é o padrão do CSS.
- Tema de browser integrado: seleção vermelho/papel, scrollbar escura, foco vermelho, caret vermelho.

## Motion

**Princípio:** todo movimento imita um gesto físico da oficina de lambe-lambe. Se não dá para dizer "é como colar / carimbar / passar o rolo / borrifar o estêncil / riscar a caneta", não entra. Proibidos: fade genérico, parallax, bounce de app, confete, emoji, brilho/glow.

### Vocabulário de gestos
| Gesto | Onde | Como (só `transform`, `opacity`, `clip-path`, `stroke-dashoffset`) |
|---|---|---|
| **Colar** | cartazes, ficha sob o mapa, rótulos, busca da faixa, "LEVA"/"LULA" na capa | `clip-path` inset de cima para baixo + assentamento com rotação final (`colar`); letras e rótulos: queda curta com rotação |
| **Carimbar** | carimbo de veredito, selo FEITO | escala 1.7→.94→1, opacity .5→.92, rotação final; o cartaz dá um tranco de 1–2px (`translateY`, ~90ms) no impacto |
| **Passar o rolo** | barra do placar, mini-barras da lista, cartaz de carregamento | `scaleX` a partir da borda (Lula da esquerda, Flávio da direita); no carregamento, faixa mais escura varre o cartaz em loop |
| **Borrifar estêncil** | camadas do mapa | um `<g>` por tipo, em ordem crescente de importância; `opacity` 0→1 + `scale` 1.012→1 (respiro) |
| **Riscar a caneta** | ação marcada, contorno do bairro selecionado | `scaleX`/`clip-path` da esquerda; contorno por `stroke-dashoffset` (`pathLength="1"`) |

### Durações
| Faixa | Duração | Exemplos |
|---|---|---|
| Micro | 120–180 ms | botões (hover/active), "Mandar no zap" afunda e volta (140 ms), aba pintada (160 ms), links da lista sobem 1px |
| Gestos | 200–320 ms | traço de caneta (220), ficha sob o mapa (200), faixa que desce (220), carimbo (260), "não" do CEP (240), contorno do bairro (300), zoom do mapa (260, rAF) |
| Entradas | 300–600 ms | papel do roteiro colando (420),  cartaz colando (≈500), contagem dos números (650 na manchete, 450 nos demais), barra (500, começa 620 ms após o início do cartaz, ou seja 120 ms depois de assentar; 350 ms com 500 ms de atraso nos cartazes secundários), estêncil (≈160 ms por camada, ~700 total) |
| Teto | ~1,1 s | nenhuma sequência passa disso até o conteúdo estar legível e clicável; loop de carregamento ≈1,1 s |

Escalonamento de linhas: 30 ms entre linhas, no máximo 8 escalonadas. A manchete cola na hora; os demais cartazes colam uma vez, quando ~15% entram na tela (IntersectionObserver).

### Regras técnicas
- **Só** `transform`, `opacity`, `clip-path` e, em SVG, `stroke-dashoffset`/`fill-opacity`. Nada que cause layout (nunca animar `width`, `height`, `top`, `margin`).
- **Estado final = CSS padrão.** O JS só acrescenta a classe de partida (`pre`, `cola`, `anima`, `sela`, `pre-estencil`…). Se o JS falhar, tudo aparece no estado final; uma rede de segurança de 5 s remove qualquer estado de partida esquecido.
- Tudo dentro de `@media (prefers-reduced-motion: no-preference)`. O JS checa `matchMedia` antes de animar números, `viewBox` ou rolagem; com `reduce`, nenhuma animação roda e os valores finais já estão no DOM.
- Sem biblioteca. Mapa: animar **por grupo** (um `<g>` por tipo), nunca caminho a caminho (BH tem 442). `will-change` com parcimônia e removido depois.
- Acessibilidade intacta: número animado tem `aria-hidden` no visível e o texto acessível (`aria-label` da barra) é o valor final; o DOM guarda o valor final; foco e leitores de tela não mudam. Primeira tela do bairro continua cabendo em 375×667, sem rolagem horizontal em 360px.
- Rede de segurança de 5 s só age no que já está na tela e travou; cartaz fora da tela espera o IntersectionObserver (`pre` é só `opacity`, então segue no DOM, na busca e no leitor de tela; na impressão `pre` não esconde). Os números só são zerados na hora em que o cartaz entra, e os observers são soltos a cada troca de resultado.
- Navegação entre bairros: rolagem suave ao topo; o resultado anterior fica até o novo estar pronto (sem flash branco), com uma barra fina vermelha na faixa como estado de carga; o cartaz novo cola por cima.

## Colors

Paleta de gráfica de rua: papéis quentes dessaturados, tinta quase-preta, vermelho cola — sobre um muro cinza-marrom manchado. Os valores abaixo são os de `:root` no topo de `site/estilo.css` e são normativos.

### Primary
- **Vermelho cola** (#c1121f, `--verm`): botão de ação, carimbo, hover/seleção da lista de cidades, percentual do Lula, `::selection`, `focus-visible`, caret. É a cor da ação e do carimbo — raridade é o ponto.
- **Vermelho fundo da sombra** (#8f0d17, `--verm-esc`): exclusivo da aresta 3D do botão (`box-shadow 0 3px 0`) e do hover (`0 5px 0`). Nunca em texto.

### Neutral
- **Muro** (#413c36, `--muro`): fundo do html, com manchas via radial-gradients escuros (rgba(0,0,0,.30–.38)) e um linear-gradient 160deg de #45403a a #2e2a25.
- **Papel** (#ede4d0, `--papel`): cartaz base e fundo dos inputs.
- **Papel queimado** (#e6dbc4, `--papel-2`): segunda camada de papel (reserva para variação de cartaz).
- **Papel claro** (#f1e9d8, `--papel-3`): papelzinho de busca, lista de autocomplete, texto sobre vermelho.
- **Papel de ficha** (#efe8d9, `--ficha-papel`) com **tinta de ficha** (#5f5747, `--ficha-tinta`): exclusivos da ficha de procedência.
- **Papel de etiqueta** (#d8ccb2, `--etiqueta-papel`) com **tinta de etiqueta** (#403a32, `--etiqueta-tinta`): exclusivos da etiqueta de rodapé (o papel mais escuro da página).
- **Tinta** (#1a1512, `--tinta`): texto principal, bordas duras, grade de fatos, base firme do mapa, `selo`.
- **Tinta suave** (#4a423a, `--tinta-2`): textos secundários (`.sub`, labels de número, avisos), carimbo variante `.verba`.

Cores atmosféricas de uma única função (não reutilizar): papel das costas do cartaz de capa #d9cbae, divisórias tracejadas #cbbfa4, placeholder #6f6454, scrollbar trilho #2f2b26 e polegar #5b544b. Os cartazes velhos do fundo (`.velho`) são uma família, não tokens: fundos #241a18–#332220 (tons de papel velho escurecido, um deles arroxeado #31222a) com texto #6f655a–#93866f, sempre em opacity .72.

### Named Rules
**A Regra do Vermelho Cola.** Vermelho é cola: aparece em ação (botão, link-alternativa), carimbo, selo de renda baixa, percentual do Lula e estados de interação (hover, seleção, foco, caret). Nenhuma área grande de fundo vermelho; vermelho ocupa no máximo um elemento por cartaz. **Exceção única, o dado:** o placar (número do Lula e metade vermelha da barra) e o mapa estêncil (manchas "pra virar" em vermelho cheio e "levar à urna" hachurado) usam vermelho como dado, não como enfeite. Fora desses dois, a regra vale inteira — e nunca há fundo vermelho de cartaz.

**A Regra do Muro.** Nada existe fora do muro: não há seção de fundo branco, card flutuante em superfície neutra ou modal claro. Todo conteúdo é papel colado sobre #413c36.

## Typography

**Display Font:** Anton (com fallback 'Arial Narrow', sans-serif) — a madeira de letra do lambe-lambe.
**Body Font:** Archivo (com fallback 'Helvetica Neue', sans-serif), pesos 400/600/700/900 + itálico 400.

**Características:** Anton só existe em caixa alta (sempre com `text-transform: uppercase`) e faz todo título, número e etiqueta de superfície — a impressão de serigrafia. Archivo faz toda leitura corrida; peso 900 reservado a rótulos e botão.

### Hierarquia
- **Display** (Anton 400, clamp(56px, 19.5vw, 150px), line-height .88, tracking -.015em, uma linha só): só a marca "LEVA LULA" — ocupa a largura do cartaz de capa, maior que qualquer nome de bairro; "Leva" em tinta, "Lula" em vermelho com text-shadow 2px 3px 0 rgba(26,21,18,.22).
- **Headline** (Anton 400, clamp(34px, 6.4vw, 62px), lh .94): nome do bairro no cartaz-manchete.
- **Título de seção** (Anton 400, clamp(26px, 4.6vw, 44px), lh .98): `h2` de cartaz em geral (título do edital). Ganha `h3` de subseção (Anton, clamp(17px, 2.4vw, 22px), tracking .015em) precedido de régua vermelha de 72px × 5px.
- **Número** (Anton 400, clamp(22px, 6.4vw, 40px), lh 1, `font-variant-numeric: tabular-nums`): valores da grade de fatos (`.fato-v`). Os dois números do placar ficam alinhados pela base (colunas alinhadas ao topo; o nome do Flávio em tarja não os desloca). O número do placar (`.pl-num`) é o maior da página: clamp(48px, 14.4vw, 120px) no celular, clamp(34px, 5.2vw, 72px) na manchete em duas colunas.
- **Corpo** (Archivo 400, 16px, lh 1.5): texto geral; parágrafos longos limitados a ~44–68ch (`.chamada` 44ch, `.justificativa` 68ch). Sub/aviso em 13.5–14.5px com `--tinta-2`.
- **Rótulo** (Archivo 700–900, 10.5–15px, caixa alta, tracking .03–.07em): labels de campo, labels de número (12px/700), selos, fichas, `.lugar` (14px/700).

### Named Rules
**A Regra da Madeira de Letra.** Anton nunca compõe parágrafo; Archivo nunca faz título de cartaz. A troca de família é a fronteira entre "gritar" e "explicar".

## Layout

Coluna única de muro: container `.muro` com max-width 1060px, padding lateral clamp(12px, 3vw, 28px) e topo clamp(18px, 4vw, 44px). Atrás de tudo, `.camada-velha` posiciona 6 cartazes velhos absolutos (aria-hidden) entre 1% e 88% do primeiro viewport.

O primeiro viewport é sempre o mesmo: cartaz de capa com rasgo no topo (marca gigante + chamada curta em Archivo 900, "Em qual bairro Lula ainda vira?", com uma linha de apoio; a partir de 760px marca à esquerda e chamada à direita) + papelzinho de busca **sobreposto** à borda inferior do cartaz (margin-top negativo clamp(-34px, -3vw, -22px)), com **atalhos de cidade** dentro dele. Capa + busca + atalhos cabem em 375×667 sem rolar. Nenhuma métrica decorativa antes da primeira consulta. O resultado (`#resultado`) é acrescentado abaixo com margin-top clamp(26px, 5vw, 44px) e scroll suave até ele.

Ritmo vertical entre cartazes: clamp(22px, 4vw, 38px). Padding interno de cartaz: clamp(18px, 3.4vw, 34px). Espaçamento não tem escala discreta — use clamps responsivos nos mesmos moldes.

- **Vistas**: o resultado não é uma rolagem única, é uma de quatro vistas, iguais na cidade e no bairro, cada uma com URL própria (só a atual vai para o DOM): **placar** (`/b/{cd}/{g}`, `/c/{cd}`: manchete + "Próximos passos", três links grandes para as outras; abaixo de 1024px o mesmo bloco fecha todas as vistas, na ordem das abas a partir da atual, com o passo seguinte em vermelho), **agir** (`…/agir`: o que fazer + conversa + governo; na cidade, "O plano é por bairro" com até 3 bairros + governo), **lambes** (`…/lambes`) e **bairros** (`…/bairros`: lista e mapa). Fora do placar, o topo do conteúdo é uma tira de contexto (o `h1`: nome do lugar + "Lula X% × Flávio Y%"; a partir de 1024px o trilho já dá esse contexto e a tira fica só para leitor de tela). Vista sem conteúdo mostra um cartaz curto de vazio com volta ao placar; a aba continua. O critério do ranking só aparece na home e em "bairros". Estado compartilhável por query, sem criar entrada no histórico: `?lista=` (aba da lista) e `?local=` (onde colar).
- **Manchete**: coluna única no celular (cabe em 375×667 junto com o topo); a partir de **760px** vira duas colunas — texto à esquerda, placar à direita. O outro breakpoint é **1024px**: a navegação vira trilho lateral e "agir" e "bairros" ganham duas colunas (ver Faixa de navegação).
- **Grade de fatos** (`.fatos`): 3 ou 2 colunas separadas por tracejado, sob régua de tinta de 3px.
- **Sem rolagem horizontal da página**: nada de `overflow-x:hidden` como remendo. `.muro` usa `overflow-x:clip` só para conter a inclinação transitória da animação; em repouso nada transborda.
- **Etiqueta de rodapé**: container próprio de 1060px, texto limitado a 96ch.

## Elevation & Depth

Profundidade é física, não atmosférica: papel empilhado sobre papel sobre muro. A sombra padrão `--sombra` é dura e escura (`0 2px 6px rgba(0,0,0,.45), 0 12px 34px rgba(0,0,0,.28)`) — sombra de contato próxima + sombra de afastamento. O cartaz de capa ganha uma **folha de papel das costas** (pseudo-elemento #d9cbae, rotate .5deg, deslocado inset 10px -4px -9px 9px): o empilhamento visível vale mais que qualquer blur. Nos cartazes rasgados a sombra é `filter: drop-shadow(...)` no `.cartaz`, com o papel e o rasgo (`clip-path`) num `::before` — assim o rasgo não recorta a própria sombra. O keyframe `colar` usa `clip-path: inset(-20px -20px -40px -20px)` pelo mesmo motivo.

### Shadow Vocabulary
- **Papel sobre muro** (`--sombra`): todo cartaz, papelzinho de busca, lista de autocomplete, etiqueta-erro.
- **Aresta 3D do botão** (`0 3px 0 var(--verm-esc), 0 8px 20px rgba(0,0,0,.3)`; hover `0 5px 0…`; active `0 2px 0…`): o botão é um bloco de madeira que levanta e desce.
- **Cartaz velho** (`0 2px 6px rgba(0,0,0,.5)`), **fita** (`0 1px 3px rgba(0,0,0,.25)`), **etiqueta** (`0 2px 5px rgba(0,0,0,.4)`), **papel das costas** (`0 3px 9px rgba(0,0,0,.4)`): sombras de contato curtas.

### Named Rules
**A Regra da Sombra Dura.** Toda sombra é preto translúcido com offset — nunca glow colorido, nunca sombra sem deslocamento. Se precisar de mais profundidade, empilhe papel (pseudo-elemento), não blur.

## Shapes

Raio zero: nenhum componente tem border-radius (as exceções são funcionais e invisíveis na forma — bolinhas da falha de tinta do carimbo e polegar da scrollbar). A forma vem de três gestos:

1. **Rasgo** — polígonos de `clip-path`: `.rasgo-topo` e `.rasgo-baixo` serrilham a borda com ~16 pontos alternando ±1–2% da altura. O papelzinho de busca e a etiqueta usam clip-paths irregulares próprios (4 e 8 pontos).
2. **Torto** — rotações leves e fixas: `.torto-a` = -.7deg, `.torto-b` = +.6deg (via `--rot`, consumida pelo keyframe `colar`); capa das costas +.5deg; busca -1.1deg; carimbo -5deg; etiqueta +.5deg.
3. **Borda de tinta** — linhas duras: underline de 3px no input, réguas de 5px vermelhas, divisórias tracejadas de 2px (`#cbbfa4`), borda dupla de 4px no carimbo, checkbox quadrado de 17px com borda de 3px, grade de fatos tracejada.

Meia-tom de serigrafia: `.meia-tom` = radial-gradient de ponto 1px a cada 5px (rgba(20,18,16,.16)), aplicado ao bloco de números.

## Components

### Cartaz (componente-base)
Toda superfície de conteúdo. Papel (#ede4d0) sobre o muro, sombra `--sombra`, padding clamp(18px, 3.4vw, 34px). Variantes combináveis: `.rasgo-topo` / `.rasgo-baixo` (clip-path), `.torto-a` / `.torto-b` (rotação ±0.3deg no celular, ±0.6–0.7deg a partir de 760px), `.capa-cartaz` (com papel das costas), `.meia-tom`. Cartazes de resultado recebem `.cola` (animação `colar`: 0% invisível translateY(26px) rotate(3.5deg) com clip-path inset(0 0 100% 0) → 55% rasgo aberto → 74% leve recuo → 100% assentado em `rotate(var(--rot, 0deg))`; .5s cubic-bezier(.2,.85,.25,1.05); atrasos `.atraso-1/2/3` = .08/.18/.3s). Toda a animação vive dentro de `@media (prefers-reduced-motion: no-preference)` — com reduced-motion o cartaz aparece estático, sem exceção.

### Papelzinho de busca
Papel claro (#f1e9d8) colado sobre a borda de baixo do cartaz de capa (margin-top negativo), rotate -1.1deg, clip-path irregular de 8 pontos, duas fitas adesivas translúcidas (96×26px, rgba(228,219,196,.5), rotações -6deg/+4deg, aria-hidden). Largura até 640px, padding clamp(18px, 3vw, 30px). Input: fundo papel, sem borda lateral, **border-bottom 3px tinta**, peso 600 a 20px, 52px de altura, caret vermelho, placeholder #6f6454 opaco. Label: Archivo 900, 15px, caixa alta, tracking .03em. Link-alternativa ("Procurar pela cidade"): botão textual vermelho sublinhado, underline-offset 3px.

**Atalhos de cidade** (`.atalhos`): sob a busca, separados por tracejado, "ou comece por uma cidade:" e 6 links reais para `/c/{cd}` (São Paulo, Rio de Janeiro, Belo Horizonte, Salvador, Fortaleza, Recife), cada um uma tira de papel (#ede4d0, borda 2px tinta, sombra 2px 3px 0, Anton 16px caixa alta, 44px de altura) com rotação alternada de -1.4/+1.1/-.6deg; hover vira vermelho (a elevação só sem `prefers-reduced-motion`). São atalhos de navegação, não métricas; somem quando há resultado na tela.

### Botão (`.btn`)
Bloco vermelho de madeira: fundo #c1121f, texto papel, Archivo 900 16px caixa alta tracking .04em, padding 15px 22px 13px, aresta 3D `0 3px 0 #8f0d17`. Hover: sobe 2px e torce -.4deg com aresta de 5px; active: afunda (translateY 1px, aresta 2px); disabled: opacity .6, sem transform, `cursor: wait`. Transição única: transform + box-shadow, .12s ease-out.

### Lista de cidades (autocomplete)
Lista absoluta sobre papel claro, sombra `--sombra`, border-bottom 3px tinta, máx. 280px com scroll. Itens: Archivo 600 15px, divisórias tracejadas 1px #cbbfa4, UF à direita em Anton vermelho. Item hover/`aria-selected="true"`: **fundo vermelho, texto papel** (UF também vira papel). Estado "nada encontrado": item `.sem` em `--tinta-2`, não clicável.

### Carimbo
Veredito do bairro ("Pra Lula virar", "Base firme"…). Anton caixa alta clamp(18px, 2.8vw, 26px) em vermelho, **borda dupla 4px**, rotate -5deg, opacity .92 — e a falha de tinta: dois pseudo-elementos em papel (#ede4d0) recortando o carimbo (14×8px à esquerda, 9×12px embaixo à direita, border-radius 50%). Variante `.verba`: tinta suave (#4a423a) em texto e borda, para classificação sem ação.

### Selo
Etiqueta de superfície Anton 10.5px caixa alta tracking .07em, padding 2px 7px 1px. Padrão: fundo tinta, texto papel. `.baixa` (renda baixa): fundo vermelho — o único selo que grita.

### Ficha de procedência
Prova de origem do número ("Fonte: TSE · 2026 · 1º turno", "Fonte: IBGE · Censo 2022"). 11px Archivo 700 caixa alta tracking .07em, cor #5f5747 sobre #efe8d9, borda 1px #d5c9ad, padding 2px 7px. Vai **abaixo de cada número ou grupo de números** — número sem ficha não sobra.

### Placar (`.placar`)
O dado central da manchete: Lula × Flávio Bolsonaro em Anton gigante (`.pl-num`), o Lula em vermelho, Flávio em tinta com o nome numa etiqueta de tinta; o "×" em Archivo 900 entre eles. Abaixo, a **barra** (`.barra`): metade vermelha (Lula) e metade tinta (Flávio) com contorno de tinta, e a ficha "TSE · 2026 · 1º turno · votos válidos". Percentual com no máximo 1 casa. Vem logo abaixo do nome do bairro; na versão `.pequeno` (ficha do mapa, linhas da lista) encolhe, mas mantém número + barra + fonte. A frase-chave ("Diferença de X votos — Y pessoas mudando de lado viram o bairro.") fica ao lado, em Archivo 900 com os números sublinhados em vermelho.

### Grade de fatos (`.fatos`)
Abstenção, eleitores aptos e renda média: 3 colunas (a última um pouco mais larga) separadas por tracejado 2px #cbbfa4, sob régua de tinta de 3px; valor em Anton, rótulo 11px/800 caixa alta, ficha de procedência abaixo de cada um. Última linha: `.tend`, 2022 contra hoje — "Em 2022: Lula 34,3% × Flávio Bolsonaro 56% · abstenção 19,1%" + ficha e a variação do Lula em vermelho ("Lula hoje: −0,3 pt"). A ficha do placar traz também os votos válidos do bairro.

### Mapa estêncil (`.mapa`)
Mapa SVG sem tiles: cada grupo de locais de votação é um `<path>` (contorno simplificado do Censo 2022), com traço de tinta `non-scaling-stroke` e `fill-rule: evenodd`. Só duas famílias de tinta — vermelho e preto — mais papel e pontilhado, como cartaz estêncil.

| Grupo (`tipo`) | Preenchimento |
|---|---|
| virar | vermelho cheio (`--verm`) |
| urna | hachura diagonal vermelha (`#pad-urna`) |
| base | tinta cheia (`--tinta`) |
| baixa | papel de etiqueta (#d8ccb2) |
| sem_dado | meio-tom de pontos (`#pad-pontos`) com contorno tracejado |
| RURAL / SEMBAIRRO | `--papel-2`, só contorno; contexto, não clicável |

Os padrões se redimensionam com o zoom para manter o tamanho constante na tela. O bairro aberto leva contorno duplo (faixa de tinta + linha de papel) e o rótulo "VOCÊ ESTÁ AQUI" (CEP) ou o nome do bairro; o selecionado leva contorno próprio. Controles numa **linha única acima do quadro** (fora dele, `position:absolute; bottom:calc(100% + 9px)`), como etiquetas coladas (rotação leve, sombra dura): "+" e "−" quadrados de 44px, "Meu bairro" (ou "Bairro", quando não veio de CEP) e "Tudo" à direita. A vista inicial é a cidade inteira até 120 grupos; só acima disso (ex.: Belo Horizonte) abre aproximada no bairro. Selecionar é o `click` comum no path; o arrasto (limiar de 6px) só suprime o clique quando houve pan. Arrastar com 6px de limiar move; toque seleciona e mostra a **ficha do bairro** (placar pequeno + "Abrir este bairro"). `touch-action: pan-y` com a vista inteira e `none` com zoom, para não sequestrar a rolagem. A legenda conta os grupos por tipo ("Sem local de votação / sem dado" junta os dois casos) e cita as fontes (TSE, IBGE).

### Lista de alvos (`.alvos`)
"Onde a cidade vira": três abas (`role=tab`, setas navegam) e lista ordenada de 8 em 8 com "ver os outros N". Cada linha é um botão de 44px+: nome do bairro, selo do tipo (só na aba "Todos"), diferença de votos, uma segunda linha pequena com renda e eleitores aptos ("R$ 2.414 · 5.196 aptos", omitindo o que for nulo) e uma mini-barra Lula × Flávio. O bairro aberto nunca some: se não estiver na aba, entra no topo como linha marcada. Substitui o antigo edital em tabela — não há mais tabela nem rolagem horizontal.

**Aba "Perdemos"** (depois de "Levar à urna"): bairros com renda não alta onde Lula caiu 3 pontos ou mais desde 2022 (`alvos.perdemos`, ordenados por votos perdidos). Linha com a métrica "−**8,3 pts** · cerca de **240 votos**"; vazio: "Nenhum bairro com queda relevante desde 2022.". Quatro abas cabem em uma linha a 360px porque o rótulo cai para 11px / tracking .02em abaixo de 420px. Sem camada nova no mapa: a ficha do bairro selecionado ganha a linha da queda (`.fb-queda`).

### Quem a gente perdeu (`.perdeu`)
Linha em destaque colada ao bloco de 2022 (`.tend`), nunca um cartaz novo, e abaixo dos botões da manchete para a primeira tela do bairro continuar cabendo em 375×667. Papel claro com barra vermelha à esquerda (o vermelho é Lula): "Aqui Lula tinha **42,1%** em 2022 e hoje tem **33,8%**: cerca de **240 votos** a menos." + ficha `TSE · 1º turno 2022 × 2026 · estimativa`. A palavra "estimativa" é obrigatória: é o percentual de 2022 aplicado aos válidos de 2026. Só aparece com `diag.perdeu` (queda >= 3 pts, renda não alta).

### Roteiro de conversa (`.roteiro`)
Cartaz da vista "agir" do bairro, depois de "O que fazer aqui" (lado a lado com ele no desktop). Título "Como puxar a conversa", linha fixa "Primeiro escute…" e seis botões-etiqueta (borda 3px tinta, sombra dura; aberto = tinta cheia, "afundado"). Padrão de acessibilidade: disclosure (botões `aria-expanded` + `aria-controls` para um painel único, `role=region`); nenhum aberto de início; abre um tema por vez no mesmo lugar (clicar no aberto fecha); Tab/Enter/Espaço nativos. O painel é um papel claro de borda tinta com 4 passos numerados em Anton ("Abra com", "Escute", "Ponte", "Feche com"); o papel cola (`colar-roteiro`, ~420 ms, clip-path + transform). "Copiar roteiro" (botão tinta) copia o texto puro do tema e avisa "Copiado" em região `aria-live`; sem `navigator.clipboard` o botão não aparece. Regra de conteúdo: nenhum número ou fato inventado; só os da API (placar, `diag.dif_votos`/`virada_votos`/`perdeu`, `cidade.feitos`), cada um com ficha de fonte; sem o dado local a frase simplesmente não existe. GA4: `roteiro_tema` com `{tema}` (sem CEP nem nome).

### Faixa de navegação (`.topo`: `.faixa` + `.contexto` + `.vistas`)
Um DOM só, que só aparece com resultado na tela (na home não há faixa, trilho nem abas). A capa grande some e a busca reaparece sob demanda pelo botão; as abas continuam visíveis com a busca aberta.
- **Celular e tablet (<1024px)**: topo sticky de **uma linha** (≤56px, papel, borda de tinta): marca "LEVA LULA" compacta | trilha | botão "Buscar" (tinta, 44px; `aria-label` "Nova consulta"). Trilha = "Cidade/UF" em texto na cidade, link "‹ Cidade" no bairro; trunca com reticências, nunca quebra. As quatro abas ficam numa **barra fixa no rodapé** (PLACAR · AGIR · LAMBES · BAIRROS): colunas iguais em tinta cheia (para não se confundir com o papel do conteúdo), número do passo em Anton sobre o rótulo, ≥60px, a vista atual em vermelho (`aria-current="page"`); no trilho do desktop as abas seguem em papel, sem número, a atual em tinta, `padding-bottom: env(safe-area-inset-bottom)` (meta viewport com `viewport-fit=cover`). O corpo ganha o mesmo respiro embaixo; o aviso fixo dos lambes sobe acima da barra.
- **Desktop (≥1024px)**: o `.topo` vira um **trilho lateral** fixo de 232px, em coluna: marca; contexto (cidade como link; no bairro, o nome em destaque em Anton e "Lula X% × Flávio Y%"); abas na vertical (alvos ≥44px, atual em tinta cheia); "Nova consulta" com o rótulo completo. A barra de carga (`.faixa-carga`) fica no topo do trilho. O conteúdo desloca-se para a direita e usa até 1180px. Em "bairros", lista à esquerda e mapa à direita, colado ao rolar (`position:sticky`).
- Abas são links reais (`<a href data-nav>`): abrir em nova aba funciona; trocar de vista no mesmo lugar não refaz a consulta. Garante que a manchete caiba em 375×667. Impressão: trilho e abas somem.

### Lista de ações (`.acoes`)
Bloco de papel pautado: cada `li` tem fundo `repeating-linear-gradient` (linha de caderno a cada 30px, rgba(26,21,18,.05)) e divisória inferior rgba(26,21,18,.14); checkbox quadrado desenhado via `::before` (17px, borda 3px tinta, fundo papel) a 40px do texto. Itens em Archivo 15px — tarefa curta, verbo no início, sem link.

### O governo Lula na sua cidade (`.feitos`)
Cartaz com os números do governo federal na cidade (`.numeros`: valor em Anton, rótulo e ficha de fonte), a nota sobre emendas (`.nota-pt`: papel claro com barra vermelha à esquerda, sem fundo vermelho) e "ver mais" (`.mais-args`) para os argumentos. Some por inteiro se a cidade não tem dados — nunca bloco vazio.

### Selo FEITO (`.selo-feito`)
Carimbo grande em tinta (borda dupla, Anton caixa alta), opacity final .9 (o carimbo de veredito termina em .92), rotação de 7deg própria, bate 220 ms depois do risco da última ação (diferente do carimbo de veredito), colado no cartaz de ações. Só existe enquanto **todas** as ações estiverem marcadas: bate com o gesto de carimbar (e tranco no cartaz) ao marcar a última; some ao desmarcar qualquer uma; ao recarregar com tudo marcado aparece já no estado final, sem animação. `role=status`, `hidden` enquanto incompleto.

### Cartaz de carregamento (`.carregando`)
Cartaz em branco sendo colado: altura mínima `clamp(220px, 46vh, 380px)`, um rolo (`.rolo`, tira mais escura varrendo da esquerda para a direita em loop de ~1,1 s por `transform`) e o texto "Colando o cartaz…". A região de status mantém `aria-live`. Em navegação entre bairros usa-se, em vez dele, a barra fina `.faixa-carga` na faixa, mantendo o resultado anterior.

### Etiqueta de rodapé
Papel mais escuro (#d8ccb2, texto #403a32), rotate .5deg, clip-path irregular de 8 pontos, sombra curta, máx. 96ch — a "nota de rodapé" física colada no fim do muro. Explica como ler o muro e lista as fontes. `b` interno em caixa alta tracking .05em.

### Camada velha (`.velho`)
Cartazes antigos do muro: Anton caixa alta tracking .05em, tamanhos clamp(12px, 2vw, 18px) a clamp(14px, 2.6vw, 24px), cores da família papel-velho (ver Colors), opacity .72, rotações ±0.9–2.4deg, sempre `aria-hidden`. Servem à atmosfera e à narrativa ("toda camada é oficial — nenhuma é estimativa") — nunca à informação.

### Tema de browser
Integrado ao mundo, não opcional: `::selection` vermelho com texto papel; scrollbar de 12px com trilho #2f2b26 e polegar #5b544b (borda 3px, radius 8px — único raio da página, é a "rolagem" física); `:focus-visible` outline 3px vermelho com offset 3px em **tudo**; caret vermelho nos inputs. Erro de status vira etiqueta física: fundo vermelho, texto papel, rotate -1.2deg, sombra `--sombra`.

## Do's and Don'ts

### Do:
- **Do** usar papel (#ede4d0/#e6dbc4/#f1e9d8) como única superfície de conteúdo, sempre sobre o muro (#413c36) — nunca tela branca integral.
- **Do** rasgar com `clip-path` e tortar com `.torto-a`/`.torto-b` (±0.6–0.7deg): cada cartaz novo precisa de rasgo + rotação próprios, como se tivesse sido colado à mão.
- **Do** acompanhar **todo número** com ficha de procedência (TSE/IBGE + ano) — é a ficha que torna o número publicável.
- **Do** animar só com gestos de oficina (colar, carimbar, rolo, estêncil, caneta) usando `transform`/`opacity`/`clip-path`/`stroke-dashoffset`, com o estado final como padrão do CSS e tudo dentro de `prefers-reduced-motion: no-preference` (ver Motion).
- **Do** manter o tema de browser do mundo: `::selection` #c1121f/#ede4d0, `focus-visible` outline 3px #c1121f offset 3px, caret #c1121f.
- **Do** escrever veredito como carimbo (borda dupla + falha de tinta) e classificação de renda como `.selo` — diagnóstico em Anton, explicação em Archivo.

### Don't:
- **Don't** usar amarelo em hipótese alguma — a paleta é vermelho/preto/papel/muro (compromisso de marca do PRODUCT.md).
- **Don't** usar o logo oficial do PT ou qualquer marca partidária oficial — a identidade é guerrilha tipográfica (Anton + vermelho), não gráfica de partido.
- **Don't** criar fileiras de cards uniformes: nada de grids de cartazes idênticos, alinhados e sem rasgo — cada cartaz tem rotação, clip-path e ritmo próprios.
- **Don't** usar kicker/eyebrow (rótulo pequeno acima do título) — a hierarquia vem da madeira de letra (Anton) e da régua vermelha de 72px antes do `h3`, não de label flutuante.
- **Don't** aplicar border-radius em componentes (0 é o padrão) nem sombras coloridas/glow — profundidade é sombra dura de papel + empilhamento.
- **Don't** colocar métrica decorativa ou número sem ficha antes da primeira consulta — o primeiro viewport é muro + capa + busca, nada mais.
- **Don't** animar fora do vocabulário de gestos (nada de fade genérico, parallax, bounce, confete, brilho), animar propriedades que causam layout, atrasar caminho a caminho no mapa, nem ignorar `prefers-reduced-motion`; e nunca carregue o dataset no front — toda consulta passa pela API (`/api/cep`, `/api/municipio`, `/api/bairro`, `/api/mapa`, `/api/cidades`). Todo texto vindo da API passa por `esc()`.


<!-- tokens adicionais da rodada critique (documentação viva):
- Mancha quente do muro: rgba(120,100,82,.10)
- Camadas velhas: texto #c9b494/#cdbda0/#b3a690/#c8b6a4/#b8ab93/#d6c5ab sobre #241a18–#3a2a26, sempre opacity .85
- .pt-nota: cartaz-vermelho colado com clip-path rasgado e sombra rgba(0,0,0,.22) + cauda 0 3px 0 var(--verm-esc)
- .chamada: clamp(16px, 2.4vw, 19px)
- .acoes.conversa: pautado tracejado, sem checkbox
- Fetch com timeout de 25s (40s no mapa) criado POR CHAMADA em js/api.js, sem AbortSignal.any -->
- Sombra de hover do botão: 0 14px 26px rgba(0,0,0,.34) (segunda camada da sombra base)
