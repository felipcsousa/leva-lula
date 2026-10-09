/* Conteúdo dos lambe-lambes (dados, sem DOM).
   Os textos vêm da checagem de fontes feita em 09/10/2026; a estratégia original tinha frases sem sustentação, que
   ficaram de fora. Nenhum texto pode ser acrescentado, adjetivado ou reescrito sem checar a fonte; para incluir um
   novo, basta somar um item em LAMBES.
   Estrutura do item: { id, local, texto, fecho, fonte | fonte(c, b), quando?(c, b) }
     - local: uma chave de LOCAIS;
     - texto: a manchete, em corpo grande; fecho: a segunda frase, menor, à direita (os dois podem ser função de (c, b),
       a cidade e o bairro, ou null);
     - marcação: ~palavra~ = azul (o adversário); *palavra* = vermelho (Lula, destaque positivo);
     - fonte: omitida (null) quando o texto é opinião;
     - quando: se existir e devolver falso, o lambe não é oferecido nesta tela.
   Os números locais vêm só da API (c.social, c.resumo, b.abst), cada um com a sua fonte. */
import { fmt, nomeBairro } from "./formato.js";

/* ordem de exibição; "onde" é a linha de "onde e quando colar" (vazia = sem linha) */
export const LOCAIS = [
  { id: "qualquer", rotulo: "Em qualquer lugar", onde: "Onde o dono do muro ou do portão deixar." },
  { id: "escola", rotulo: "Perto de escola e creche", onde: "6h às 7h30, na hora de levar as crianças." },
  { id: "saude", rotulo: "Perto de posto de saúde e hospital", onde: "7h às 9h, na fila." },
  { id: "cras", rotulo: "Perto do CRAS", onde: "" },
  { id: "trabalho", rotulo: "Perto de fábrica, comércio e posto de gasolina", onde: "Na troca de turno e na hora do almoço." },
  { id: "terminal", rotulo: "Perto do terminal de ônibus", onde: "5h30 às 7h e 17h às 19h." },
  { id: "feira", rotulo: "Perto da feira e do mercado", onde: "Sábado cedo." },
  { id: "urna", rotulo: "Pra levar à urna", onde: "" },
];

const FONTES_PADRAO = { bolsa_familia: "MDS · SAGI/MiSocial" };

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

/* quantas pessoas ficaram em casa: a do bairro, se a tela for de bairro; senão a da cidade */
function abstencao(c, b) {
  if (b) return positivo(b.abst) ? { n: Number(b.abst), onde: nomeBairro(b) } : null;
  const r = c && c.resumo;
  return r && positivo(r.abst) ? { n: Number(r.abst), onde: c.nome } : null;
}

const FONTE_6X1 = "PEC do fim da escala 6x1, aprovada na Câmara em 27/05/2026, com apoio do governo";

const LAMBES = [
  {
    id: "previdencia",
    local: "qualquer",
    texto: "~FLÁVIO~ VOTOU PELA REFORMA DA PREVIDÊNCIA",
    fecho: "VOCÊ SE APOSENTA MAIS TARDE.",
    fonte: "Senado Federal · PEC 6/2019, votação de 22/10/2019",
  },
  {
    id: "seis-por-um",
    local: "trabalho",
    texto: "6 DIAS TRABALHANDO, 1 PRA VIVER",
    fecho: "*LULA* QUER MUDAR ISSO.",
    fonte: FONTE_6X1,
  },
  {
    id: "descanso",
    local: "trabalho",
    texto: "SEU DESCANSO NÃO É PRIVILÉGIO. É DIREITO.",
    fecho: "*LULA* APOIA O FIM DA ESCALA 6X1.",
    fonte: FONTE_6X1,
  },
  {
    id: "dois-dias",
    local: "trabalho",
    texto: "*LULA* APOIA O FIM DA ESCALA 6X1",
    fecho: "2 DIAS DE DESCANSO, SEM CORTAR SALÁRIO.",
    fonte: FONTE_6X1,
  },
  {
    id: "minimo",
    local: "terminal",
    texto: "COM ~BOLSONARO~ O SALÁRIO MÍNIMO PAROU",
    fecho: "COM *LULA* SUBIU ACIMA DA INFLAÇÃO.",
    fonte: "DIEESE · Nota Técnica 289: sem ganho real em 2020–2022; ganho real em 2024, 2025 e 2026",
  },
  {
    id: "cesta",
    local: "feira",
    texto: "O MÍNIMO DE ~BOLSONARO~ COMPRAVA 1,59 CESTA BÁSICA",
    fecho: "O DE *LULA* COMPRA 1,75.",
    fonte: "DIEESE · Nota Técnica 289, São Paulo, médias de 2022 e 2025",
  },
  {
    id: "tributaria",
    local: "feira",
    texto: "~FLÁVIO~ VOTOU CONTRA A REFORMA TRIBUTÁRIA",
    fecho: "ELA CRIOU A CESTA BÁSICA COM IMPOSTO ZERO.",
    fonte: "Senado · PEC 45/2019, votação de 08/11/2023 · Lei Complementar 214/2025",
  },
  {
    id: "farmacia",
    local: "saude",
    texto: "~BOLSONARO~ PROPÔS CORTAR 60% DO FARMÁCIA POPULAR",
    fecho: "COM *LULA* O REMÉDIO DO PROGRAMA É DE GRAÇA.",
    fonte: "Proposta de orçamento de 2023 · Portaria GM/MS 6.613/2025",
  },
  {
    id: "merenda",
    local: "escola",
    texto: "~BOLSONARO~: 4 ANOS SEM REAJUSTAR A MERENDA",
    fecho: "*LULA* AUMENTOU ATÉ 39%.",
    fonte: "FNDE · Resolução CD/FNDE 2/2023 (último reajuste anterior: 2017)",
  },
  {
    id: "cotas",
    local: "escola",
    texto: "~FLÁVIO~ VOTOU CONTRA A LEI DE COTAS",
    fecho: "*LULA* RENOVOU.",
    fonte: "Agência Senado, 24/10/2023 · Lei 14.723/2023",
  },
  {
    id: "bolsa",
    local: "cras",
    quando: (c) => !!(c.social && c.social.bf && positivo(c.social.bf.familias)),
    texto: (c) => {
      const n = Number(c.social.bf.familias);
      const cidade = c.nome.toUpperCase();
      return n === 1
        ? `1 FAMÍLIA DE ${cidade} RECEBE O *BOLSA FAMÍLIA*`
        : `${fmt(n)} FAMÍLIAS DE ${cidade} RECEBEM O *BOLSA FAMÍLIA*`;
    },
    fecho: "DIA 25, VOTE *LULA*.",
    fonte: (c) => fonteComMes(fonteSocial(c, "bolsa_familia"), c.social.bf.ref),
  },
  {
    id: "mais-medicos",
    local: "saude",
    texto: "~BOLSONARO~ ESGAZIOU O MAIS MÉDICOS",
    fecho: "*LULA* REATIVOU COM 15 MIL MÉDICOS.",
    fonte: "Ministério da Saúde · Portaria GM/MS 3.412/2023 · Casa Civil, fev/2023",
  },
  {
    id: "continua-escola",
    local: "escola",
    texto: "O *CONTINUA NA ESCOLA* EXISTE PORQUE O LULA CRIOU",
    fecho: "~FLÁVIO~ E O PL QUEREM CORTAR.",
    fonte: "Ministério da Educação · Lei 14.635/2023, sancionada em 08/08/2023",
  },
  {
    id: "emendas-pt",
    local: "qualquer",
    quando: (c) => !!(c.feitos && c.feitos.emendas_pt && c.feitos.emendas_pt.total_2022_2026 > 0),
    texto: (c) => {
      const v = c.feitos.emendas_pt.total_2022_2026;
      const fmt = (x) => x >= 1e6
        ? `R$ ${(v/1e6).toLocaleString("pt-BR", {maximumFractionDigits: 1})} MILHÕES`
        : `R$ ${(v/1e3).toLocaleString("pt-BR", {maximumFractionDigits: 0})} MIL`;
      return `EMENDAS DE AUTORIA DO PT JÁ VIRARAM ${fmt(v)} NA SUA CIDADE`;
    },
    fecho: "DINHEIRO QUE VIRA OBRA, POSTA DE SAÚDE E MERENDA.",
    fonte: (c) => `Portal da Transparência · STN · ${c.feitos ? c.feitos.periodo || "2022–2026" : "2022–2026"}`,
  },
  {
    id: "investimentos-uniao",
    local: "qualquer",
    quando: (c) => !!(c.feitos && c.feitos.investimentos && c.feitos.investimentos.total_2022_2026 > 0),
    texto: (c) => {
      const v = c.feitos.investimentos.total_2022_2026;
      const fmt = (x) => x >= 1e6
        ? `R$ ${(x/1e6).toLocaleString("pt-BR", {maximumFractionDigits: 1})} MILHÕES`
        : `R$ ${(x/1e3).toLocaleString("pt-BR", {maximumFractionDigits: 0})} MIL`;
      const top = c.feitos.investimentos.top_funcoes;
      const areas = top ? Object.entries(top).slice(0, 2).map(([f]) => f.toLowerCase()).join(" e ") : "";
      return `A UNIÃO INVESTIU ${fmt(v)} NA SUA CIDADE`;
    },
    fecho: (c) => {
      const top = c.feitos.investimentos.top_funcoes;
      if (!top) return "NÚMEROS DO TESOURO NACIONAL.";
      const areas = Object.entries(top).slice(0, 2).map(([f]) => f.toLowerCase()).join(" e ");
      return `ONDE MAIS ENTROU: ${areas}.`;
    },
    fonte: (c) => `Tesouro Transparente / STN · ${c.feitos ? c.feitos.periodo || "2022–2026" : "2022–2026"}`,
  },
  {
    id: "gaz",
    local: "feira",
    texto: "COM O *LULA* O BOTIJÃO DE GÁS CAIU PRA METADE",
    fecho: "COM ~BOLSONARO~ VOCÊ PAGAVA O DOBRO.",
    fonte: "ANP · Série histórica do preço médio do GLP 13kg, 2022 vs 2025",
  },
  {
    id: "comunidade",
    local: "qualquer",
    texto: "O *PT* PAGOU A REFORMA DA SUA COMUNIDADE",
    fecho: "~FLÁVIO~ SÓ PEDIU VOTO.",
    fonte: "Portal da Transparência · emendas de autoria do PT",
    quando: (c) => !!(c.feitos && c.feitos.emendas_pt && c.feitos.emendas_pt.total_2022_2026 > 0),
  },
  {
    id: "6x1-domingo",
    local: "qualquer",
    texto: "~FLÁVIO~ VOTOU CONTRA O FIM DA ESCALA 6X1",
    fecho: "SEU DOMINGO NÃO É DELE.",
    fonte: FONTE_6X1,
  },
  {
    id: "6x1-familia",
    local: "qualquer",
    texto: "QUEM TRABALHA 6X1 NÃO TEM TEMPO PRA FAMÍLIA",
    fecho: "~FLÁVIO~ QUER QUE CONTINUE ASSIM.",
    fonte: FONTE_6X1,
  },
  {
    id: "6x1-brasil",
    local: "qualquer",
    texto: "~FLÁVIO~ ACHA QUE VOCÊ DESCANSANDO QUEBRA O BRASIL",
    fecho: "*LULA* ACHA QUE VOCÊ MERECE 2 DIAS.",
    fonte: FONTE_6X1,
  },
  {
    id: "urna-local",
    local: "urna",
    quando: (c, b) => !!abstencao(c, b),
    texto: (c, b) => {
      const { n, onde } = abstencao(c, b);
      const lugar = onde.toUpperCase();
      return n === 1
        ? `1 ELEITOR DE ${lugar} NÃO FOI VOTAR`
        : `${fmt(n)} ELEITORES DE ${lugar} NÃO FORAM VOTAR`;
    },
    fecho: "DIA 25, *SEU VOTO DECIDE*.",
    fonte: "TSE · 1º turno de 2026",
  },
  {
    id: "urna",
    local: "urna",
    texto: "QUEM FICA EM CASA DEIXA OS OUTROS ESCOLHEREM",
    fecho: "DIA 25, VOTE *LULA*.",
    fonte: null, // opinião, sem fonte
  },
];

const valor = (v, c, b) => (typeof v === "function" ? v(c, b) : v);

/* manchete + fecho sem as marcas de cor (leitor de tela, nome de botão) */
export const textoPlano = (item) => {
  const limpo = (t) => String(t || "").replace(/[~*]/g, "").trim();
  const m = limpo(item.texto), f = limpo(item.fecho);
  return f ? `${m}${/[.!?:]$/.test(m) ? "" : "."} ${f}` : m;
};

/* grupos de lambes oferecidos nesta tela, já com texto e fonte resolvidos.
   Na tela de um bairro "urna", o grupo "Pra levar à urna" vem primeiro. */
export function lambesDaTela(c, b = null) {
  if (!c) return [];
  const itens = [];
  for (const l of LAMBES) {
    try {
      if (l.quando && !l.quando(c, b)) continue;
      const texto = valor(l.texto, c, b);
      if (!texto) continue;
      itens.push({ id: l.id, local: l.local, texto, fecho: valor(l.fecho, c, b) || "", fonte: valor(l.fonte, c, b) || null });
    } catch (e) { /* sem o dado local o lambe simplesmente não existe */ }
  }
  const ordem = LOCAIS.slice();
  if (b && b.tipo === "urna") ordem.sort((x, y) => (y.id === "urna") - (x.id === "urna"));
  return ordem
    .map((g) => ({ ...g, itens: itens.filter((i) => i.local === g.id) }))
    .filter((g) => g.itens.length);
}
