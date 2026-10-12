/* Textos do simulador, sem DOM: o que a tela, o card e o zap dizem sobre uma conta (`r` de simulador-modelo.js)
   e sobre o escopo dela (`esc`: { rotulo, onde, nome, bairros, t }, montado em simulador.js). */
import { B, fmt, plural } from "./formato.js";
import { porBairro } from "./simulador-modelo.js";

export const AVISO = "A conta só soma voto pro Lula. O outro lado também vai atrás desses votos.";

/* nome do controle (nome) e quantas pessoas há no grupo (sub) */
export function rotuloGrupo(g, t) {
  if (g.tipo === "faltou") return { nome: "De quem não foi votar", sub: `${plural(g.total, "pessoa não foi", "pessoas não foram")} votar` };
  if (g.tipo === "brnu") return { nome: "De quem votou em branco ou anulou", sub: `${plural(g.total, "voto", "votos")} em branco ou nulos` };
  if (g.tipo === "outro") return { nome: `De quem votou em ${g.nome}`, sub: `${plural(g.total, "voto", "votos")}` };
  return {
    nome: t.detalhado ? "De quem votou em outros nomes" : "De quem votou em outros candidatos",
    sub: `${plural(g.total, "voto", "votos")}`,
  };
}

/* "Faltam 1.001 votos" / "Vira com 20 de folga" / "Lula na frente por 20" — em duas partes, a segunda leva o número */
export function fraseDe(r) {
  if (r.tipo === "falta") return r.n === 1 ? ["Falta", "1 voto"] : ["Faltam", `${fmt(r.n)} votos`];
  if (r.tipo === "vira") return ["Vira com", `${fmt(r.n)} de folga`];
  return ["Lula na frente por", fmt(r.n)];
}
const fraseTexto = (r) => fraseDe(r).join(" ");

/* quanta gente o cenário põe a votar no Lula; vazio quando nenhum controle saiu do zero */
export const frasePessoas = (r) => r.convertidos > 0
  ? `Isso dá ${plural(r.convertidos, "conversa", "conversas")} que ${r.convertidos === 1 ? "vira voto" : "viram voto"}.`
  : "";

/* o parágrafo de leitura da conta, uma frase por linha */
export function linhasLeitura(r, esc) {
  const l = [frasePessoas(r) || "Mexa nos controles: cada voto trazido é uma conversa que deu certo."];
  if (r.tipo === "falta") {
    if (!r.alcanca) {
      l.push("Só com esses votos não vira: mesmo que todo mundo que ficou de fora fosse pro Lula, não chega. Aqui, pra virar, também teria que mudar o voto de quem escolheu o outro lado.");
    } else if (r.maisDaMetade) {
      l.push("Pra virar, mais da metade de quem ainda ficou de fora precisa votar no Lula.");
    } else {
      l.push(`Pra virar, 1 a cada ${fmt(r.umACada)} pessoas que ainda estão de fora precisa votar no Lula.`);
    }
    const pb = esc.bairros ? porBairro(r.faltam, esc.bairros) : null;
    if (pb) l.push(`Dividido pelos ${fmt(esc.bairros)} bairros de ${esc.nome}: cerca de ${plural(pb, "voto", "votos")} em cada um.`);
  } else if (r.tipo === "vira") {
    l.push("Virou no papel. Falta fazer cada uma dessas conversas virar voto na urna.");
  } else {
    l.push("Aqui o Lula já estava na frente no 1º turno. Os controles mostram até onde a vantagem pode crescer.");
  }
  return l;
}

/* o que o leitor de tela recebe quando a conta se assenta */
export const textoVoz = (esc, r, leitura) =>
  `${esc.rotulo}. Lula ${plural(r.lula, "voto", "votos")}, ${B} ${plural(r.flavio, "voto", "votos")}. ${fraseTexto(r)}. ${leitura.join(" ")}`;

/* a mensagem do WhatsApp (o endereço do cenário vai depois, em outra linha) */
export function textoZap(esc, r) {
  const base = r.convertidos > 0
    ? `Cenário (${esc.rotulo}): se o Lula trouxer ${plural(r.convertidos, "voto", "votos")} de quem ficou de fora, fica Lula ${fmt(r.lula)} × ${fmt(r.flavio)} ${B}. ${fraseTexto(r)}.`
    : `${esc.rotulo}: Lula ${fmt(r.lula)} × ${fmt(r.flavio)} ${B} no 1º turno. ${fraseTexto(r)}.`;
  return `${base}\nÉ cenário, não previsão. ${AVISO}\n\nFaça a sua conta:`;
}
