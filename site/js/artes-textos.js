/* Conteúdo das artes pro zap (dados, sem DOM).
   Os textos dos temas ativos (aposentados, salário mínimo) foram aprovados pelo dono do projeto em 09/10/2026; os
   pausados seguem rascunho. Cada afirmação precisa de fonte confirmada antes de ir ao ar; nenhuma pode ser
   acrescentada ou adjetivada sem essa checagem. Os números da cidade vêm só da API (c.social, c.feitos) e cada um
   leva a sua fonte. `selo` é a etiqueta do bloco preto: diz de quem é o fato, para o cartaz (assinado "Vote 13")
   nunca dar a entender que a coisa ruim foi obra do Lula. Um tema só é oferecido quando a cidade tem o número local (linhaCidade != null). */
import { fmt, fmtMi } from "./formato.js";
import { semAcento } from "./cidade.js";

const FONTES_PADRAO = {
  bolsa_familia: "MDS · SAGI/MiSocial",
  bpc: "MDS · SAGI/MiSocial",
  pop_60: "IBGE · Censo 2022 (tabela 9514)",
  trab_1sm: "IBGE · Censo 2022 (tabela 10292)",
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/* "2026-08" -> "ago/2026"; formato desconhecido some */
export function mesRef(ref) {
  const m = String(ref || "").match(/^(\d{4})-(\d{2})/);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return "";
  return `${MESES[Number(m[2]) - 1]}/${m[1]}`;
}

const positivo = (v) => v != null && Number.isFinite(Number(v)) && Number(v) > 0;

const fonteComMes = (nome, ref) => {
  const mes = mesRef(ref);
  return mes ? `${nome} (${mes})` : nome;
};

const fonteSocial = (c, chave) => (c.social && c.social.fontes && c.social.fontes[chave]) || FONTES_PADRAO[chave];

/* abaixo disso o número vira ruído no cartaz (ex.: R$ 205 mil numa cidade de 700 mil habitantes): o tema não é oferecido */
const PISO_INVEST = 1e6;

/* investimento federal da cidade numa função de governo (educação, saúde…); chaves vêm sem acento e com caixa variável */
function investimentoEm(c, funcao) {
  const f = c.feitos;
  const tf = f && f.investimentos && f.investimentos.top_funcoes;
  if (!tf) return null;
  const par = Object.entries(tf).find(([k]) => semAcento(k) === funcao);
  if (!par || !positivo(par[1]) || Number(par[1]) < PISO_INVEST) return null;
  return {
    numero: fmtMi(Number(par[1])),
    periodo: f.periodo || "2022–2026",
  };
}

function linhaInvestimento(c, funcao, rotulo) {
  const inv = investimentoEm(c, funcao);
  if (!inv) return null;
  return {
    numero: inv.numero,
    texto: `a União investiu em ${rotulo} em ${c.nome} em ${inv.periodo}`,
    fonte: (c.feitos && c.feitos.fonte) || "Tesouro Transparente (STN)",
  };
}

const TEMAS = [
  {
    id: "aposentados",
    rotulo: "Aposentados",
    titulo: "O voto de Flávio Bolsonaro na sua aposentadoria",
    selo: "FLÁVIO BOLSONARO · SENADOR",
    fato: "Flávio Bolsonaro votou a favor da reforma da Previdência de 2019.",
    fonteFato: "Senado Federal · votação da PEC 6/2019, 22/10/2019",
    linhaCidade(c) {
      const s = c.social;
      if (!s || !positivo(s.pop_60)) return null;
      const linha = {
        numero: fmt(s.pop_60),
        texto: `pessoas com 60 anos ou mais em ${c.nome} (Censo 2022)`,
        fonte: fonteSocial(c, "pop_60"),
      };
      if (s.bpc && positivo(s.bpc.idosos)) { // só os idosos: o total do BPC inclui pessoas com deficiência de qualquer idade
        linha.complemento = `${fmt(s.bpc.idosos)} idosos recebem o BPC`;
        linha.fonte += " · " + fonteComMes(fonteSocial(c, "bpc"), s.bpc.ref);
      }
      return linha;
    },
  },
  {
    id: "familias",
    rotulo: "Salário mínimo",
    titulo: "Bolsonaro × Lula: o que o salário mínimo compra",
    selo: "GOVERNO BOLSONARO · 2019–2022",
    fato: "Em 2019 um salário mínimo comprava 2,04 cestas básicas em São Paulo. Em 2022, só 1,59.",
    fonteFato: "DIEESE · Nota Técnica 289 (dez/2025), média anual em São Paulo",
    comLula: { // mesma medida e mesma nota do DIEESE (gráfico 2); a média de 2025 inclui dezembro estimado
      texto: "Em 2025 um salário mínimo comprava 1,75 cesta básica em São Paulo.",
      fonte: "DIEESE · Nota Técnica 289 (dez/2025)",
    },
    linhaCidade(c) {
      const t = c.social && c.social.trab_1sm;
      if (!t || !positivo(t.ate_1sm)) return null;
      const linha = {
        numero: fmt(t.ate_1sm),
        texto: `trabalhadores de ${c.nome} ganhavam até um salário mínimo (Censo 2022)`,
        fonte: fonteSocial(c, "trab_1sm"),
      };
      const bpc = c.social.bpc;
      if (bpc && positivo(bpc.total)) {
        linha.complemento = `e ${fmt(bpc.total)} recebem o BPC, que vale um salário mínimo`;
        linha.fonte += " · " + fonteComMes(fonteSocial(c, "bpc"), bpc.ref);
      }
      return linha;
    },
  },
  {
    id: "educacao",
    pausado: true, // o número local (investimento 2022–2026) não conversa com o fato e mistura governos: volta com dado melhor
    rotulo: "Educação",
    titulo: "Bolsonaro bloqueou verba da educação",
    selo: "GOVERNO BOLSONARO · 2019–2022",
    fato: "Em maio de 2022 o governo Bolsonaro bloqueou R$ 3,2 bilhões do MEC — 14,5% da verba livre do ministério.",
    fonteFato: "Poder360, 28/05/2022",
    linhaCidade: (c) => linhaInvestimento(c, "EDUCACAO", "educação"),
  },
  {
    id: "saude",
    pausado: true, // o número local (investimento 2022–2026) não conversa com o fato e mistura governos: volta com dado melhor
    rotulo: "Saúde",
    titulo: "Bolsonaro quis cortar o Farmácia Popular",
    selo: "GOVERNO BOLSONARO · 2019–2022",
    fato: "A proposta de orçamento de 2023 do governo Bolsonaro cortava 60% da verba do Farmácia Popular.",
    fonteFato: "Proposta orçamentária de 2023 · O Povo, 15/09/2022",
    linhaCidade: (c) => linhaInvestimento(c, "SAUDE", "saúde"),
  },
];

export const TEMAS_ARTES = TEMAS;

/* temas que têm número local para a cidade; cada item já traz a linha calculada */
export function temasDaCidade(c) {
  if (!c) return [];
  const saida = [];
  for (const t of TEMAS) {
    if (t.pausado) continue;
    let linha = null;
    try { linha = t.linhaCidade(c); } catch (e) { linha = null; }
    if (linha) saida.push({ ...t, linha });
  }
  return saida;
}

/* descrição para leitor de tela: título + número da cidade + fato */
export function descricaoTema(tema, c) {
  const l = tema.linha || tema.linhaCidade(c);
  const partes = [`Cartaz: ${tema.titulo.replace(/[?!.]+$/, "")}`];
  if (l) partes.push(`${l.numero} ${l.texto}` + (l.complemento ? `, ${l.complemento}` : ""));
  partes.push(`${tema.selo ? "Governo Bolsonaro" : "Fato"}: ${tema.fato}`);
  if (tema.comLula) partes.push(`Com Lula: ${tema.comLula.texto}`);
  partes.push("Vote 13");
  return partes.join(". ").replace(/\.\./g, ".");
}
