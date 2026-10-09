---
format: 1080x1920
duration: 20s
message: "Digite seu CEP e descubra onde é melhor virar votos pro Lula"
arc: Demo Loop sem interface — pergunta → resposta (CEP) → o que você recebe → prova → convite
audience: público geral no celular, chegando por stories/WhatsApp; simpatizante que quer saber o que fazer
mode: collaborative
music: batucada de rua crua e acelerada, percussão brasileira, energia de mobilização, sem vocal
---

## Video direction

- palette system (frame.md): o chão é sempre o muro `bg` (#413C36) com textura estática de reboco/grão; cartazes são papel `dark` (#EDE4D0) com tinta `ink` (#1A1512); o destaque é `red` (#C1121F), usado em uma palavra ou um cartaz por frame, nunca em tudo; `light` (#8F0D17) só para sombra/segunda passada de tinta vermelha. Texto direto no muro usa `dark`.
- tipo: display Anton em caixa alta, entrelinha apertada, do tamanho do quadro; apoio/etiquetas em Archivo 800 caixa alta com tracking largo. Nada abaixo de 40px.
- linguagem lambe-lambe: cada bloco de texto é uma tira ou folha de papel colada, cantos retos, rotação fixa entre −4° e +3° (determinística por índice), borda levemente rasgada (clip-path fixo), marcas de cola/dobra em baixa opacidade, sombra dura e curta. O papel é o mesmo em todos os frames.
- motion grammar: sem narração, então as revelações seguem a batida da trilha, um elemento por batida, nunca tudo em t=0. O movimento-assinatura é a COLAGEM: a folha chega já no lugar, escala de ~1.12→1 com um giro curto de 2–3° e assenta em `power3`/`expo.out` (um tapa, sem quique, sem overshoot). Carimbo = mesma chegada, mais rápida, com 1 quadro de tinta mais escura. Depois de colado, fica parado; no máximo jitter sutil de baixa amplitude no herói durante o hold.
- ritmo: frames 1, 3 e 4 são os cheios (revelação por batida); o frame 2 é o respiro (um cartaz só); o frame 5 termina num hold parado de ~2,5s com a URL legível.
- zonas seguras de stories: nada de texto acima de y=250 nem abaixo de y=1580; o conteúdo vive entre 250 e 1580, com margem lateral de 70px. Fundo e textura são sangrados no quadro inteiro.
- nunca: amarelo, logo ou estrela do PT, fotos de pessoas, gradiente suave, cantos arredondados, sombra difusa de app, glassmorphism, emoji, placar ou nome de bairro inventado. Nunca slideshow (tudo entra e congela) nem protetor de tela (tudo flutuando); nada de respiração em loop, nada de pan lento no fim, nada de `repeat`/`yoyo`/aleatoriedade.

## Frame 1 — A pergunta

- scene: A pergunta "ONDE É MELHOR VIRAR VOTO PRO LULA?" é colada no muro, tira por tira, ocupando o quadro
- voiceover: ""
- duration: 3.5s
- poster: 2.8s
- transition_in: cut
- status: animated
- src: compositions/frames/01-pergunta.html
- type: hook
- persuasion: Pergunta retórica em endereço direto
- beat: curiosidade + urgência
- blueprint: kinetic-type-beats (Adapt)
- focal:
- roles:
- sfx: impact-soft, impact-soft, impact-heavy
- asset_candidates:

narrativeRole: Abre frio com a pergunta que o militante já se faz, na língua dele, sem apresentar produto.
keyMessage: Tem lugar onde o voto vira mais fácil. Qual?

Texto na tela: "ONDE É MELHOR" / "VIRAR VOTO" (vermelho) / "PRO LULA?"

Adapt: mantém a assinatura (a frase se constrói batida por batida até um payoff travado); muda a superfície: em vez de texto solto em campo plano, cada linha é uma tira de papel colada no muro.
Scene 1 (0.0–0.9s): muro vazio com textura; a tira "ONDE É MELHOR" é colada no terço superior (kinetic beat-slam → `kinetic-beat-slam`), papel `dark`, tinta `ink`, girada −3°, largura quase total do quadro. Centrado em coluna, 3 camadas (muro · marcas de cola · papel).
Scene 2 (0.9–1.9s): na batida seguinte, a tira vermelha "VIRAR VOTO" cola no centro, maior que as outras (hierarquia por tamanho + cor), girada +2°, sobrepondo de leve a primeira.
Scene 3 (1.9–3.5s): "PRO LULA?" cola embaixo, −2°; o ponto de interrogação recebe um círculo de marcador vermelho desenhado à mão (`css-marker-patterns`). A pilha ocupa ~70% do quadro e segura parada; sem movimento depois de colada.


## Frame 2 — A resposta tem CEP

- scene: Um cartaz único responde "A RESPOSTA TEM CEP." e oito dígitos batem como carimbo num campo de CEP
- voiceover: ""
- duration: 3s
- poster: 2.4s
- transition_in: cut
- status: animated
- src: compositions/frames/02-resposta-cep.html
- type: product_intro
- persuasion: Redução de atrito
- beat: clareza
- blueprint: typewriter-reveal (Adapt)
- focal:
- roles:
- sfx: impact-soft, tick, tick, tick, impact-heavy
- asset_candidates:

narrativeRole: Entrega a promessa no segundo beat: a resposta existe e custa só um CEP.
keyMessage: Você digita o CEP, a ferramenta responde.

Texto na tela: "A RESPOSTA" / "TEM CEP." + campo "_ _ _ _ _ - _ _ _" sendo preenchido (dígitos neutros, não um CEP real identificável).

Adapt: mantém a assinatura (algo é digitado ao vivo e vira o payoff); muda: o que se digita são os dígitos do CEP, carimbados um a um, sem caret de editor.
Scene 1 (0.0–1.0s): um cartaz único de papel, alto, centrado, ~75% do quadro, +1.5°; cola de uma vez e nele já está "A RESPOSTA" em Anton `ink`; logo abaixo "TEM CEP." entra em vermelho por palavra (`dynamic-content-sequencing`).
Scene 2 (1.0–2.3s): na metade de baixo do cartaz, um campo de CEP (etiqueta "CEP" em Archivo, oito casas com hífen, contorno `ink` grosso); os dígitos 1 2 3 4 5 - 6 7 8 (sequência de exemplo, não um CEP real) batem um por batida curta como carimbo (`discrete-text-sequence`), cada um com leve desalinhamento fixo de carimbo.
Scene 3 (2.3–3.0s): a última casa preenche e um sublinhado de marcador vermelho risca sob "TEM CEP." (`css-marker-patterns`); segura parado.


## Frame 3 — O que você recebe

- scene: Três cartazes são colados em pilha, um por batida: a disputa no bairro, quem não foi votar, o que fazer na rua
- voiceover: ""
- duration: 5s
- poster: 4.2s
- transition_in: push-slide UP
- status: animated
- src: compositions/frames/03-o-que-recebe.html
- type: benefit_highlight
- persuasion: Regra de três, recurso traduzido em ganho
- beat: controle
- blueprint: grid-card-assemble (Adapt)
- focal:
- roles:
- sfx: impact-soft, impact-soft, impact-heavy
- asset_candidates:

narrativeRole: Evidência da promessa: o que a consulta devolve, em linguagem de rua, terminando na ação.
keyMessage: Você vê a disputa, a abstenção e sai com tarefa.

Texto na tela, um cartaz cada: "A DISPUTA NO SEU BAIRRO" (etiqueta: Lula × Flávio · 1º turno 2026) / "QUEM NÃO FOI VOTAR" (etiqueta: abstenção) / "O QUE FAZER NA RUA" (cartaz vermelho, etiqueta: plano de ação).

Adapt: mantém a assinatura (N itens se montam em cascata numa lista vertical e seguram); muda: são três cartazes de papel sobrepostos em pilha torta, um por batida, não um grid limpo.
Scene 1 (0.0–1.4s): só o primeiro cartaz cola no terço superior, −2.5°: etiqueta pequena "LULA × FLÁVIO · 1º TURNO 2026" e título "A DISPUTA NO SEU BAIRRO" em Anton `ink`. Coluna única, largura quase total.
Scene 2 (1.4–2.9s): o segundo cartaz cola no meio, +2°, sobrepondo a borda do primeiro: etiqueta "ABSTENÇÃO", título "QUEM NÃO FOI VOTAR".
Scene 3 (2.9–5.0s): o terceiro, vermelho com tinta `dark`, cola embaixo, −1.5°, um pouco maior: etiqueta "PLANO DE AÇÃO", título "O QUE FAZER NA RUA"; uma seta de marcador desenha ao lado (`svg-path-draw`). A pilha ocupa ~80% da área útil e segura parada, jitter sutil só no cartaz vermelho.


## Frame 4 — Só dado oficial

- scene: Os números "5.570 cidades" e "19.192 grupos de bairro" sobem contando; um carimbo "SÓ DADO OFICIAL · TSE + IBGE" bate por cima
- voiceover: ""
- duration: 3.5s
- poster: 2.9s
- transition_in: cut
- status: animated
- src: compositions/frames/04-dado-oficial.html
- type: social_proof
- persuasion: Prova estatística + autoridade da fonte
- beat: confiança
- blueprint: dataviz-countup (Adapt)
- focal:
- roles:
- sfx: riser, impact-heavy
- asset_candidates:

narrativeRole: Dá lastro: cobre o Brasil inteiro e vem de fonte pública, não de achismo.
keyMessage: É o país todo, com dado do TSE e do IBGE.

Texto na tela: "5.570" CIDADES / "19.192" GRUPOS DE BAIRRO / carimbo "SÓ DADO OFICIAL · TSE + IBGE".

Adapt: mantém a assinatura (um número sobe contando e cresce até dominar o quadro); muda: dois contadores empilhados e um carimbo no lugar do gráfico.
Scene 1 (0.0–1.3s): direto no muro, "5.570" conta de 0 até o valor em Anton `dark`, crescendo com o valor (`counting-dynamic-scale`), no terço superior; ao travar, a etiqueta de papel "CIDADES" cola ao lado/abaixo.
Scene 2 (1.3–2.5s): "19.192" conta do mesmo jeito em vermelho, logo abaixo, um pouco maior; ao travar cola a etiqueta "GRUPOS DE BAIRRO". Números com `tabular-nums`, separador de milhar com ponto.
Scene 3 (2.5–3.5s): o carimbo retangular "SÓ DADO OFICIAL · TSE + IBGE" (contorno duplo vermelho, girado −6°, tinta falhada) bate por cima do canto inferior dos números (`spring-pop-entrance` em versão seca, sem quique) e segura parado.


## Frame 5 — O convite

- scene: "DIGITE SEU CEP." toma o quadro, a marca LEVA LULA entra colada e a URL fica parada numa tira de papel até o fim
- voiceover: ""
- duration: 5s
- poster: 4s
- transition_in: cut
- status: animated
- src: compositions/frames/05-convite.html
- type: cta
- persuasion: Chamada direta com um único gesto
- beat: urgência de agir
- blueprint: kinetic-type-beats (Adapt)
- focal:
- roles:
- sfx: impact-heavy, impact-soft, impact-soft
- asset_candidates:

narrativeRole: Converte: um verbo, uma marca, um endereço, com tempo de leitura.
keyMessage: Digite seu CEP agora em leva-lula-omega.vercel.app.

Texto na tela: "DIGITE" / "SEU CEP." → "LEVA LULA" → "leva-lula-omega.vercel.app" (parada nos últimos ~2,5s) + linha de apoio "cada bairro conta".

Adapt: mantém a assinatura (linha de fechamento estalando batida por batida até a URL parada); muda: a marca é o wordmark tipográfico "LEVA LULA" do site (Anton), não um logo.
Scene 1 (0.0–1.2s): cartaz vermelho grande cola ocupando o terço superior e médio: "DIGITE" e, na batida seguinte, "SEU CEP." em Anton `dark` do tamanho do quadro (`kinetic-beat-slam`), −2°.
Scene 2 (1.2–2.4s): logo abaixo cola a folha de papel com o wordmark "LEVA LULA" (LEVA em `ink`, LULA em vermelho), +1.5°, sobrepondo a borda do cartaz.
Scene 3 (2.4–5.0s): uma tira de papel estreita cola na base da área útil com "leva-lula-omega.vercel.app" em Archivo 800 `ink`, grande o bastante para ler de relance, e a linha "CADA BAIRRO CONTA" em caixa alta pequena direto no muro. Tudo segura parado por ~2,5s; nenhum movimento além de jitter sutil no cartaz vermelho. Nos últimos 0,4s nada sai de cena (corta no hold).

