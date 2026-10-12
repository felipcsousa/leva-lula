/* "Votos a buscar": quem ficou fora do placar Lula x Flávio (não foi votar, votou em branco, anulou, votou em outro nome).
   Uma só regra, usada pelo simulador, pelo bloco "De onde pode vir o voto" e pelos locais de votação.
   Os totais da API chegam com campos faltando (br, nu e outros são opcionais): normalizarTotais os completa UMA vez,
   na entrada, e o resto do código lê só o objeto normalizado. Funções puras, sem DOM. */
import { numPos } from "./formato.js";

/* candidatos com pelo menos 1% dos válidos ganham linha/controle próprio; o resto vira "outros nomes" */
const MINIMO_CANDIDATO = 0.01;

/* Totais -> forma fixa: { lula, flavio, validos, aptos, abst, br, nu, brnu, outros: [{ nome, votos }], detalhado, estimado }.
   Tudo número >= 0. Sem br e nu (`estimado`), brnu = aptos - abst - válidos (se > 0). Sem a lista de candidatos
   (`detalhado` falso), `outros` vira uma entrada só, de nome null, com válidos - Lula - Flávio (se > 0).
   Com a lista, `nome` vem aparado (pode ser "") e a posição de cada candidato na lista original é mantida. */
export function normalizarTotais(t) {
  const lula = numPos(t.lula), flavio = numPos(t.flavio), validos = numPos(t.validos), aptos = numPos(t.aptos);
  const abst = numPos(t.abst), br = numPos(t.br), nu = numPos(t.nu);
  const estimado = !(br || nu);
  const detalhado = Array.isArray(t.outros);
  const resto = Math.max(0, validos - lula - flavio);
  return {
    lula, flavio, validos, aptos, abst, br, nu,
    brnu: estimado ? Math.max(0, aptos - abst - validos) : br + nu,
    outros: detalhado
      ? t.outros.map((o) => ({ nome: String((o && o.nome) || "").trim(), votos: numPos(o && o.votos) }))
      : resto > 0 ? [{ nome: null, votos: resto }] : [],
    detalhado, estimado,
  };
}

/* o teto: quanta gente fora do placar, no máximo, ainda pode virar voto */
export const tetoDe = (n) => n.abst + n.brnu + n.outros.reduce((s, o) => s + o.votos, 0);

/* Os grupos de votos a buscar, na ordem de tela: quem faltou, brancos e nulos, candidatos com 1% dos válidos ou mais,
   "outros nomes" (os abaixo de 1%, os sem nome e a sobra de quando não há a lista). Cada grupo: { id, tipo, nome, total },
   tipo: "faltou" | "branco" | "nulo" | "brnu" | "outro" (nome = candidato) | "outros-nomes".
   Brancos e nulos vêm juntos em "brnu"; com `separarBrNu` vêm cada um no seu, a menos que sejam estimativa. */
export function gruposDe(n, { separarBrNu = false } = {}) {
  const grupos = [];
  const add = (id, tipo, total, nome = "") => { if (total > 0) grupos.push({ id, tipo, nome, total }); };
  add("abst", "faltou", n.abst);
  if (separarBrNu && !n.estimado) { add("br", "branco", n.br); add("nu", "nulo", n.nu); }
  else add("brnu", "brnu", n.brnu);
  let resto = 0;
  n.outros.forEach((o, i) => {
    if (o.nome && n.validos > 0 && o.votos >= n.validos * MINIMO_CANDIDATO) add(`c${i}`, "outro", o.votos, o.nome);
    else resto += o.votos;
  });
  add("resto", "outros-nomes", resto);
  return grupos;
}
