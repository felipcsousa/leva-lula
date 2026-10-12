/* Regras do jogo do 2º turno: o calendário da conversa de rua e o que a lei eleitoral deixa fazer.
   A data do 2º turno vive em segundo-turno.js.
   Texto curto, de gente: é resumo para a conversa de rua, não parecer jurídico. */
import { esc } from "./formato.js";
import { QUANDO } from "./segundo-turno.js";

const REGRAS = [
  `Panfleto, caminhada, carreata e carro de som vão até ${QUANDO.fimDaRua}.`,
  `No ${QUANDO.votacaoCurta}, não aborde eleitor, não peça voto e não distribua material. Dá pra votar de adesivo ou camiseta, em silêncio.`,
  "Nada de disparo de mensagem em massa nem de colocar gente em grupo sem pedir.",
  "Não pague para impulsionar post: só candidato, partido e coligação podem. E só compartilhe o que tem fonte.",
];

const BASE = "Base: Lei 9.504/1997 (arts. 39, 39-A e 57-C) e Resolução TSE 23.610/2019. É um resumo para a rua, não um parecer jurídico. Na dúvida, pergunte à Justiça Eleitoral.";

export function htmlRegras() {
  return `
  <section class="cartaz regras rasgo-topo torto-a" id="regras" aria-labelledby="regrasT">
    <h2 id="regrasT" tabindex="-1">Regras do jogo</h2>
    <ul class="regras-lista">${REGRAS.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
    <p class="sub">${esc(BASE)}</p>
    <div class="botoes"><button type="button" class="btn tinta" data-zap="regras">Mandar as regras no zap</button></div>
  </section>`;
}

/* as regras como estão na tela, uma por linha, com a base e a ressalva */
export const textoZapRegras = () => `Regras do jogo na rua:\n${REGRAS.map((r) => `• ${r}`).join("\n")}\n${BASE}\n\nTá tudo aqui:`;
