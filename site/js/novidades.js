/* "O que tem de novo": um <dialog> nativo (foco preso e Esc de graça) com as novidades como dado.
   Abre sozinho uma vez por versão, só na home (quem chega por link de bairro ou cidade vai direto ao que pediu);
   o rodapé reabre em qualquer tela. Sem localStorage (bloqueado, janela privada), mostra e segue. */
import { track } from "./rastro.js";
import { esc } from "./formato.js";

/* troque a versão quando a lista mudar: quem já fechou esta volta a ver */
const VERSAO = "2026-10";
const CHAVE = "ll:novidades";

/* cada item é uma frase curta do que a tela já entrega; `href` é rota interna do site */
const ITENS = [
  { id: "simulador", titulo: "Simulador da virada", texto: "Escolha o Brasil, o estado ou a cidade e diga quanto de quem ficou de fora passa a votar no Lula. A conta mostra se vira.", href: "/simulador" },
  { id: "origem", titulo: "De onde pode vir o voto", texto: "No bairro: quem faltou, quem votou em branco ou anulou e quem votou em outro nome. É o teto, não uma previsão." },
  { id: "roteiro", titulo: "Roteiro por tipo de eleitor", texto: "Como puxar a conversa com quem não foi votar, votou em branco, anulou ou votou em outro nome." },
  { id: "locais", titulo: "Onde se vota no bairro", texto: "Os locais de votação, do que tem mais voto pra buscar ao que tem menos, com “Como chegar”." },
  { id: "perto", titulo: "Usar onde eu estou", texto: "Acha o bairro pelo local de votação mais perto. A posição só serve pra isso e não fica guardada." },
  { id: "regras", titulo: "O que pode e o que não pode", texto: "As regras da campanha de rua, em resumo: panfleto, dia da votação e zap." },
];

const lerVisto = () => { try { return localStorage.getItem(CHAVE); } catch (e) { return null; } };
const gravarVisto = () => { try { localStorage.setItem(CHAVE, VERSAO); } catch (e) { /* sem armazenamento: segue */ } };

function htmlItem(i) {
  const link = i.href ? ` <a href="${esc(i.href)}" data-nav data-novidade="${i.id}" aria-label="${esc("Abrir: " + i.titulo)}">Abrir</a>` : "";
  return `<li><b>${esc(i.titulo)}.</b> ${esc(i.texto)}${link}</li>`;
}

let dlg = null;
let foco = null; // quem tinha o foco antes de abrir: volta para lá ao fechar
let mostrouSozinho = false; // sem localStorage o "já vi" não fica: uma vez por carga da página basta
const temDialog = typeof HTMLDialogElement !== "undefined" && typeof HTMLDialogElement.prototype.showModal === "function";

function montar() {
  dlg = document.createElement("dialog");
  dlg.className = "novidades";
  dlg.setAttribute("aria-labelledby", "novidadesT");
  dlg.innerHTML = `<div class="nov-papel">
    <h2 id="novidadesT">O que tem de novo</h2>
    <ul class="nov-lista">${ITENS.map(htmlItem).join("")}</ul>
    <div class="botoes">
      <button type="button" class="btn" data-fechar autofocus>Bora</button>
      <button type="button" class="btn tinta" data-zap="site">Mandar pro grupo</button>
    </div>
  </div>`;
  document.body.appendChild(dlg);
  let apertou = null; // onde o toque começou: arrastar de dentro do papel até o fundo não fecha
  dlg.addEventListener("pointerdown", (ev) => { apertou = ev.target; });
  dlg.addEventListener("click", (ev) => {
    const t = ev.target;
    const noFundo = t === dlg && (apertou === dlg || apertou === null);
    apertou = null;
    if (noFundo || (t instanceof Element && t.closest("[data-fechar]"))) { dlg.close(); return; }
    const link = t instanceof Element && t.closest("a[data-novidade]");
    // a navegação é do main.js, que põe o foco no título da tela nova: não o traga de volta
    if (link) { track("novidades_clicou", { item: link.dataset.novidade }); foco = null; dlg.close(); }
  });
  dlg.addEventListener("close", () => {
    gravarVisto();
    if (foco && foco.isConnected) foco.focus({ preventScroll: true });
    foco = null;
  });
}

/* `forcar` ignora o "já vi" (o link do rodapé) */
export function mostrarNovidades({ forcar = false } = {}) {
  if (!temDialog || (!forcar && (mostrouSozinho || lerVisto() === VERSAO))) return;
  if (!dlg) montar();
  if (dlg.open) return;
  if (!forcar) mostrouSozinho = true;
  foco = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dlg.showModal();
  track("novidades_abriu", { versao: VERSAO, forcado: forcar });
}
