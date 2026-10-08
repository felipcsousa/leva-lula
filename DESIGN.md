---
name: Leva Lula
description: "Muro de lambe-lambe que cola o retrato eleitoral do bairro por CEP — TSE + IBGE viram cartaz e plano de ação."
colors:
  muro: "#413c36"
  muro-2: "#37332e"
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

O movimento é único e temático: a camada nova **cola** (animação `colar`: clip-path inset de cima para baixo + assentamento com rotação final). Nada de fade genérico, parallax ou slide lateral. Profundidade vem de empilhamento físico (papel sobre papel sobre muro), nunca de glow ou blur colorido.

**Características-chave:**
- Muro escuro texturizado como único fundo; papel cru como única superfície de conteúdo.
- Vermelho cola usado só em ação e selo — nunca como área grande.
- Rasgos de clip-path e rotações leves em vez de border-radius e alinhamento perfeito.
- Todo número de resultado carrega ficha de procedência (TSE/IBGE).
- Anton em caixa alta para tudo que é "madeira de letra"; Archivo para o que se lê.
- Um único keyframe de entrada (`colar`), sempre atrás de `prefers-reduced-motion`.
- Tema de browser integrado: seleção vermelho/papel, scrollbar escura, foco vermelho, caret vermelho.

## Colors

Paleta de gráfica de rua: papéis quentes dessaturados, tinta quase-preta, vermelho cola — sobre um muro cinza-marrom manchado. Os valores abaixo são os de `:root` em `site/index.html` e são normativos.

### Primary
- **Vermelho cola** (#c1121f, `--verm`): botão de ação, carimbo, hover/seleção da lista de cidades, percentual do Lula, `::selection`, `focus-visible`, caret. É a cor da ação e do carimbo — raridade é o ponto.
- **Vermelho fundo da sombra** (#8f0d17, `--verm-esc`): exclusivo da aresta 3D do botão (`box-shadow 0 3px 0`) e do hover (`0 5px 0`). Nunca em texto.

### Neutral
- **Muro** (#413c36, `--muro`): fundo do html, com manchas via radial-gradients escuros (rgba(0,0,0,.30–.38)) e um linear-gradient 160deg de #45403a a #2e2a25.
- **Muro sombra** (#37332e, `--muro-2`): variação do muro para superfícies afundadas.
- **Papel** (#ede4d0, `--papel`): cartaz base e fundo dos inputs.
- **Papel queimado** (#e6dbc4, `--papel-2`): segunda camada de papel (reserva para variação de cartaz).
- **Papel claro** (#f1e9d8, `--papel-3`): papelzinho de busca, lista de autocomplete, texto sobre vermelho.
- **Papel de ficha** (#efe8d9, `--ficha-papel`) com **tinta de ficha** (#5f5747, `--ficha-tinta`): exclusivos da ficha de procedência.
- **Papel de etiqueta** (#d8ccb2, `--etiqueta-papel`) com **tinta de etiqueta** (#403a32, `--etiqueta-tinta`): exclusivos da etiqueta de rodapé (o papel mais escuro da página).
- **Tinta** (#1a1512, `--tinta`): texto principal, bordas duras, grid do bloco de números, cabeçalho do edital, `selo`.
- **Tinta suave** (#4a423a, `--tinta-2`): textos secundários (`.sub`, labels de número, avisos), carimbo variante `.verba`.

Cores atmosféricas de uma única função (não reutilizar): papel das costas do cartaz de capa #d9cbae, divisórias tracejadas #cbbfa4, placeholder #6f6454, scrollbar trilho #2f2b26 e polegar #5b544b. Os cartazes velhos do fundo (`.velho`) são uma família, não tokens: fundos #241a18–#332220 (tons de papel velho escurecido, um deles arroxeado #31222a) com texto #6f655a–#93866f, sempre em opacity .72.

### Named Rules
**A Regra do Vermelho Cola.** Vermelho é cola: aparece em ação (botão, link-alternativa), carimbo, selo de renda baixa, percentual do Lula e estados de interação (hover, seleção, foco, caret). Nenhuma área grande de fundo vermelho; vermelho ocupa no máximo um elemento por cartaz.

**A Regra do Muro.** Nada existe fora do muro: não há seção de fundo branco, card flutuante em superfície neutra ou modal claro. Todo conteúdo é papel colado sobre #413c36.

## Typography

**Display Font:** Anton (com fallback 'Arial Narrow', sans-serif) — a madeira de letra do lambe-lambe.
**Body Font:** Archivo (com fallback 'Helvetica Neue', sans-serif), pesos 400/600/700/900 + itálico 400.

**Características:** Anton só existe em caixa alta (sempre com `text-transform: uppercase`) e faz todo título, número e etiqueta de superfície — a impressão de serigrafia. Archivo faz toda leitura corrida; peso 900 reservado a rótulos e botão.

### Hierarquia
- **Display** (Anton 400, clamp(50px, 10.5vw, 92px), line-height .9, tracking -.015em): só a marca "LEVA LULA"; "Leva" em tinta, "Lula" em vermelho com text-shadow 2px 3px 0 rgba(26,21,18,.22).
- **Headline** (Anton 400, clamp(34px, 6.4vw, 62px), lh .94): nome do bairro no cartaz-manchete.
- **Título de seção** (Anton 400, clamp(26px, 4.6vw, 44px), lh .98): `h2` de cartaz em geral (título do edital). Ganha `h3` de subseção (Anton, clamp(17px, 2.4vw, 22px), tracking .015em) precedido de régua vermelha de 72px × 5px.
- **Número** (Anton 400, clamp(26px, 4vw, 38px), lh 1, `font-variant-numeric: tabular-nums`): valores do bloco de números e células do edital.
- **Corpo** (Archivo 400, 16px, lh 1.5): texto geral; parágrafos longos limitados a ~44–68ch (`.chamada` 44ch, `.justificativa` 68ch). Sub/aviso em 13.5–14.5px com `--tinta-2`.
- **Rótulo** (Archivo 700–900, 10.5–15px, caixa alta, tracking .03–.07em): labels de campo, labels de número (12px/700), selos, fichas, `.lugar` (14px/700).

### Named Rules
**A Regra da Madeira de Letra.** Anton nunca compõe parágrafo; Archivo nunca faz título de cartaz. A troca de família é a fronteira entre "gritar" e "explicar".

## Layout

Coluna única de muro: container `.muro` com max-width 1060px, padding lateral clamp(12px, 3vw, 28px) e topo clamp(18px, 4vw, 44px). Atrás de tudo, `.camada-velha` posiciona 6 cartazes velhos absolutos (aria-hidden) entre 1% e 88% do primeiro viewport.

O primeiro viewport é sempre o mesmo: cartaz de capa com rasgo no topo + papelzinho de busca **sobreposto** à borda inferior do cartaz (margin-top negativo clamp(-34px, -3vw, -22px)). Nenhuma métrica decorativa antes da primeira consulta. O resultado (`#resultado`) é acrescentado abaixo com margin-top clamp(26px, 5vw, 44px) e scroll suave até ele.

Ritmo vertical entre cartazes: clamp(22px, 4vw, 38px). Padding interno de cartaz: clamp(18px, 3.4vw, 34px). Espaçamento não tem escala discreta — use clamps responsivos nos mesmos moldes.

- **Grid `.duo`** (números + ações): 1.15fr / .85fr com gap clamp(14px, 2.6vw, 26px); colapsa para 1 coluna abaixo de **760px** (único breakpoint).
- **Bloco de números**: grid de 2 colunas com gap de 2px sobre fundo tinta — a linha do grid é o próprio fundo escuro aparecendo entre papéis.
- **Edital (tabela)**: dentro de `.rolagem` com overflow-x auto e min-width 560px na tabela — tabela nunca quebra o muro no celular.
- **Etiqueta de rodapé**: container próprio de 1060px, texto limitado a 96ch.

## Elevation & Depth

Profundidade é física, não atmosférica: papel empilhado sobre papel sobre muro. A sombra padrão `--sombra` é dura e escura (`0 2px 6px rgba(0,0,0,.45), 0 12px 34px rgba(0,0,0,.28)`) — sombra de contato próxima + sombra de afastamento. O cartaz de capa ganha uma **folha de papel das costas** (pseudo-elemento #d9cbae, rotate .5deg, deslocado inset 10px -4px -9px 9px): o empilhamento visível vale mais que qualquer blur.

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
3. **Borda de tinta** — linhas duras: underline de 3px no input, réguas de 5px vermelhas, divisórias tracejadas de 2px (`#cbbfa4`), borda dupla de 4px no carimbo, checkbox quadrado de 17px com borda de 3px, grid de 2px no bloco de números.

Meia-tom de serigrafia: `.meia-tom` = radial-gradient de ponto 1px a cada 5px (rgba(20,18,16,.16)), aplicado ao bloco de números.

## Components

### Cartaz (componente-base)
Toda superfície de conteúdo. Papel (#ede4d0) sobre o muro, sombra `--sombra`, padding clamp(18px, 3.4vw, 34px). Variantes combináveis: `.rasgo-topo` / `.rasgo-baixo` (clip-path), `.torto-a` / `.torto-b` (rotação ±0.6–0.7deg), `.capa-cartaz` (com papel das costas), `.meia-tom`. Cartazes de resultado recebem `.cola` (animação `colar`: 0% invisível translateY(26px) rotate(3.5deg) com clip-path inset(0 0 100% 0) → 55% rasgo aberto → 74% leve recuo → 100% assentado em `rotate(var(--rot, 0deg))`; .5s cubic-bezier(.2,.85,.25,1.05); atrasos `.atraso-1/2/3` = .08/.18/.3s). Toda a animação vive dentro de `@media (prefers-reduced-motion: no-preference)` — com reduced-motion o cartaz aparece estático, sem exceção.

### Papelzinho de busca
Papel claro (#f1e9d8) colado sobre a borda de baixo do cartaz de capa (margin-top negativo), rotate -1.1deg, clip-path irregular de 8 pontos, duas fitas adesivas translúcidas (96×26px, rgba(228,219,196,.5), rotações -6deg/+4deg, aria-hidden). Input: fundo papel, sem borda lateral, **border-bottom 3px tinta**, peso 600 a 19px, caret vermelho, placeholder #6f6454 opaco. Label: Archivo 900, 15px, caixa alta, tracking .03em. Link-alternativa ("Procurar pela cidade"): botão textual vermelho sublinhado, underline-offset 3px.

### Botão (`.btn`)
Bloco vermelho de madeira: fundo #c1121f, texto papel, Archivo 900 16px caixa alta tracking .04em, padding 15px 22px 13px, aresta 3D `0 3px 0 #8f0d17`. Hover: sobe 2px e torce -.4deg com aresta de 5px; active: afunda (translateY 1px, aresta 2px); disabled: opacity .6, sem transform, `cursor: wait`. Transição única: transform + box-shadow, .12s ease-out.

### Lista de cidades (autocomplete)
Lista absoluta sobre papel claro, sombra `--sombra`, border-bottom 3px tinta, máx. 280px com scroll. Itens: Archivo 600 15px, divisórias tracejadas 1px #cbbfa4, UF à direita em Anton vermelho. Item hover/`aria-selected="true"`: **fundo vermelho, texto papel** (UF também vira papel). Estado "nada encontrado": item `.sem` em `--tinta-2`, não clicável.

### Carimbo
Veredito do bairro ("Pra virar", "Base firme"…). Anton caixa alta clamp(18px, 2.8vw, 26px) em vermelho, **borda dupla 4px**, rotate -5deg, opacity .92 — e a falha de tinta: dois pseudo-elementos em papel (#ede4d0) recortando o carimbo (14×8px à esquerda, 9×12px embaixo à direita, border-radius 50%). Variante `.verba`: tinta suave (#4a423a) em texto e borda, para classificação sem ação.

### Selo
Etiqueta de superfície Anton 10.5px caixa alta tracking .07em, padding 2px 7px 1px. Padrão: fundo tinta, texto papel. `.baixa` (renda baixa): fundo vermelho — o único selo que grita.

### Ficha de procedência
Prova de origem do número ("Fonte: TSE · 2026 · 1º turno", "Fonte: IBGE · Censo 2022"). 11px Archivo 700 caixa alta tracking .07em, cor #5f5747 sobre #efe8d9, borda 1px #d5c9ad, padding 2px 7px. Vai **abaixo de cada número ou grupo de números** — número sem ficha não sobra.

### Bloco de números (`.números`)
Grid 2×N com gap 2px sobre fundo tinta (a grade é o escuro entre papéis) e textura `.meia-tom`. Cada `.n`: papel, padding 14px 14px 11px; valor em Anton vermelho quando é o Lula (`.n.lula .v`), tinta nos demais; label 12px/700 caixa alta tracking .06em em `--tinta-2`. `.n.largo` ocupa a linha inteira (votos válidos). Última linha do cartaz: `.tend` — camada de baixo (2022) separada por borda tracejada 2px #cbbfa4, destaques em vermelho.

### Lista de ações (`.acoes`)
Bloco de papel pautado: cada `li` tem fundo `repeating-linear-gradient` (linha de caderno a cada 30px, rgba(26,21,18,.05)) e divisória inferior rgba(26,21,18,.14); checkbox quadrado desenhado via `::before` (17px, borda 3px tinta, fundo papel) a 40px do texto. Itens em Archivo 15px — tarefa curta, verbo no início, sem link.

### Edital (tabela municipal)
Tabela de ata de eleição: `th` em Anton 12px caixa alta tracking .06em, **texto papel sobre fundo tinta**, números alinhados à direita (primeira coluna à esquerda, peso 700); `td` com `tabular-nums`, divisórias de 2px rgba(26,21,18,.16), zebra `rgba(26,21,18,.045)` nas linhas pares. Envolvida em `.rolagem` (overflow-x auto, min-width 560px). Avisos do edital (`.aviso-mun`) em 13.5px `--tinta-2`; quando não há lista, o edital diz honestamente que não há — nunca tabela vazia.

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
- **Do** animar entradas só com o keyframe `colar` (clip-path inset + assentamento em `--rot`), com atrasos .08/.18/.3s, sempre dentro de `prefers-reduced-motion: no-preference`.
- **Do** manter o tema de browser do mundo: `::selection` #c1121f/#ede4d0, `focus-visible` outline 3px #c1121f offset 3px, caret #c1121f.
- **Do** escrever veredito como carimbo (borda dupla + falha de tinta) e classificação de renda como `.selo` — diagnóstico em Anton, explicação em Archivo.

### Don't:
- **Don't** usar amarelo em hipótese alguma — a paleta é vermelho/preto/papel/muro (compromisso de marca do PRODUCT.md).
- **Don't** usar o logo oficial do PT ou qualquer marca partidária oficial — a identidade é guerrilha tipográfica (Anton + vermelho), não gráfica de partido.
- **Don't** criar fileiras de cards uniformes: nada de grids de cartazes idênticos, alinhados e sem rasgo — cada cartaz tem rotação, clip-path e ritmo próprios.
- **Don't** usar kicker/eyebrow (rótulo pequeno acima do título) — a hierarquia vem da madeira de letra (Anton) e da régua vermelha de 72px antes do `h3`, não de label flutuante.
- **Don't** aplicar border-radius em componentes (0 é o padrão) nem sombras coloridas/glow — profundidade é sombra dura de papel + empilhamento.
- **Don't** colocar métrica decorativa ou número sem ficha antes da primeira consulta — o primeiro viewport é muro + capa + busca, nada mais.
- **Don't** animar fora do keyframe `colar` nem ignorar `prefers-reduced-motion`; e nunca carregue o dataset no front — toda consulta passa pela API (`/api/cep`, `/api/municipio`, `/api/cidades`).


<!-- tokens adicionais da rodada critique (documentação viva):
- Mancha quente do muro: rgba(120,100,82,.10)
- Camadas velhas: texto #c9b494/#cdbda0/#b3a690/#c8b6a4/#b8ab93/#d6c5ab sobre #241a18–#3a2a26, sempre opacity .85
- .pt-nota: cartaz-vermelho colado com clip-path rasgado e sombra rgba(0,0,0,.22) + cauda 0 3px 0 var(--verm-esc)
- .chamada: clamp(16px, 2.4vw, 19px)
- .acoes.conversa: pautado tracejado, sem checkbox
- Fetch com AbortSignal.timeout(25000) criado POR CHAMADA (fábrica FETCH_OPTS()) -->
- Sombra de hover do botão: 0 14px 26px rgba(0,0,0,.34) (segunda camada da sombra base)
