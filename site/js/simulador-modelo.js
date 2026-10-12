/* Simulador da virada: a conta, sem DOM (testável no node).
   Parte do resultado real do 1º turno e deixa a pessoa escolher quantos votos de cada grupo de fora (quem não foi
   votar, quem votou em branco ou anulou, quem votou em outros candidatos) passam a ser do Lula. Os votos convertidos
   SOMAM para o Lula; Flávio fica parado. É cenário, não previsão: a conta nunca tira voto do Flávio.
   Entrada `t`: os totais já normalizados (normalizarTotais, de votos-a-buscar.js), que também define os grupos. */
import { gruposDe } from "./votos-a-buscar.js";

const limita = (p) => Math.max(0, Math.min(100, Math.round(Number(p) || 0)));

/* A conta. `pcts`: { idDoGrupo: 0..100 }; o que não estiver lá vale 0.
   Devolve o placar do cenário, o que falta (ou a folga) e o que dá em gente. */
export function simular(t, pcts = {}) {
  const lula0 = Math.round(t.lula), flavio = Math.round(t.flavio);
  let convertidos = 0, pool = 0;
  const porGrupo = gruposDe(t).map((g) => {
    const total = Math.round(g.total);
    const p = limita(pcts[g.id]);
    const votos = Math.round((total * p) / 100); // votos que p% do grupo representam
    convertidos += votos;
    pool += total;
    return { ...g, total, pct: p, votos };
  });
  const lula = lula0 + convertidos;
  const dif = lula - flavio;
  /* "falta": Lula ainda atrás ou empatado (precisa de dif+1 para passar à frente)
     "vira": estava atrás no 1º turno e, com a conversão, passou à frente
     "ja": já estava na frente no 1º turno (n é a vantagem de agora) */
  const tipo = dif > 0 ? (lula0 > flavio ? "ja" : "vira") : "falta";
  const n = dif > 0 ? dif : 1 - dif;
  const faltam = dif > 0 ? 0 : n;
  const sobra = pool - convertidos; // gente de fora que ainda não foi convertida
  return {
    grupos: porGrupo, lula0, lula, flavio, convertidos, pool, sobra,
    dif, tipo, n, faltam,
    /* mesmo com 100% de todos os grupos, o Lula passaria? */
    alcanca: lula0 + pool > flavio,
    /* "1 a cada X" pessoas que ainda estão de fora precisam virar voto; null quando não se aplica */
    umACada: faltam > 0 && sobra >= faltam ? Math.max(1, Math.floor(sobra / faltam)) : null,
    /* a taxa pedida passa de 50%: não dá para dizer "1 a cada X" */
    maisDaMetade: faltam > 0 && sobra >= faltam && sobra / faltam < 2,
  };
}

/* Média de votos a trazer por bairro, quando a cidade tem bairros reais: faltam / bairros (arredondado para cima).
   Só existe com a conta de uma cidade; null sem bairros ou sem o que cobrir. */
export function porBairro(faltam, bairros) {
  if (!(faltam > 0) || !(bairros > 0)) return null;
  return Math.ceil(faltam / bairros);
}
