# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegado: HTML/CSS/JS vanilla no front (já é o scaffold do projeto, zero build) + backend Python FastAPI escolhido porque todo o pipeline de dados do projeto já é Python e o requisito "dados não acessíveis integralmente pelo front" exige um servidor que sirva apenas consultas pontuais.

## Users

Público geral — qualquer pessoa com um CEP na mão (eleitor, simpatizante, jornalista, morador). Muitos chegam por link compartilhado no WhatsApp. Não dominam jargão partidário nem estatística: querem saber "e aí, o que isso significa e o que eu faço?". Uso típico: celular, apressado, entre um trabalho e outro.

## Product Purpose

O **Leva Lula** diz a qualquer pessoa, a partir do CEP, em qual bairro ela está, como foi a disputa Lula × Flávio Bolsonaro no 1º turno de 2026 ali, a renda do bairro (Censo 2022/IBGE), a abstenção — e converte isso num plano de ação concreto: onde atuar para converter votantes ao Lula e onde recuperar abstenções. Sucesso = a pessoa entende o diagnóstico em segundos e sai com tarefas acionáveis por bairro.

## Positioning

Único produto que cruza, por bairro do Brasil inteiro, votação por seção do TSE com renda do Censo IBGE e abstenções — e devolve recomendação de campanha de rua em linguagem de gente, não de cientista político. Nenhuma consulta partidária interna dá isso por CEP.

## Operating Context

Dados oficiais TSE (resultados por seção/local, eleitorado) e IBGE (malha de setores Censo 2022, rendimento do responsável por setor/bairro). Consulta de CEP via ViaCEP. Uso em campanha eleitoral — o 2º turno de 2026 é o horizonte imediato; o dado é público, a agregação é o trabalho autoral do projeto.

## Capabilities and Constraints

- Consulta por CEP e por nome de cidade (com autocomplete).
- Cobertura: 5.570 municípios, 19.192 grupos de bairro, tendência 2022→2026 em 94% dos bairros.
- Ressalva metodológica permanente (inferência ecológica) exposta na interface.
- **Restrição duração:** o dataset completo NÃO pode ser baixável pelo front — backend próprio serve só a consulta pedida (por CEP, por cidade); JSONs ficam fora da raiz web.
- Ressalva legal: sem uso do logo oficial do PT (marca registrada); identidade visual "PT de guerrilha" crua em vermelho/preto, decidida pelo usuário.
- Dados do 2º turno entram quando o TSE publicar; pipeline regenera.

## Brand Commitments

- Nome: **Leva Lula** (definido pelo usuário).
- Identidade: "guerrilha crua, tom vermelho/preto" — cartaz de rua lambe-lambe/stencil, sem amarelo, sem oficialidade de gráfica de partido (decisão do usuário).
- Tom: público geral — jornalístico/cidadão, explica sem jargão; militância aparece no chamado para ação, não no vocabulário.

## Evidence on Hand

Resultados oficiais já processados e validados (Uberlândia e Belo Horizonte conferidos contra análises por cidade); tudo em `data/` (bruto) e `dados_site/` (agregado). Sem fotos, depoimentos ou material de campanha real — não inventar: nenhum depoimento, métrica de engajamento ou endosso pode ser fabricado.

## Product Principles

1. **Do CEP ao que fazer em duas telas** — nada de dashboard como objetivo; o objetivo é a ação.
2. **Duro com o dado, claro com a gente** — números honestos com ressalva visível; linguagem de rua, não de relatório.
3. **A rua manda no layout** — a estética é cartaz colado na parede, não app de banco.
4. **Um bairro por vez** — a unidade de sentido é o bairro onde a pessoa pode ir hoje.

## Accessibility & Inclusion

Público geral em celular modesto: legibilidade em tela pequena e sol (alto contraste), sem dependência de gesto fino, textos alternativos nos elementos gráficos.
