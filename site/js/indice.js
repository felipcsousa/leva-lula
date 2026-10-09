/* Índice de seções: a faixa de etiquetas (#indice) logo abaixo da faixa fixa. É montado a partir dos [data-indice]
   que estão no resultado, na ordem do DOM, e marca com aria-current a seção que está sob a linha de leitura.
   O scroll-spy é um listener passivo com rAF: são no máximo 7 getBoundingClientRect por quadro, mais barato e mais
   previsível do que um IntersectionObserver com seções de alturas muito diferentes. */
import { esc } from "./formato.js";
import { podeAnimar } from "./movimento.js";

const nav = document.getElementById("indice");
let secoes = [];
let atual = null;   // id da seção marcada
let quadro = 0;
let pedido = null;  // id do último chip tocado: desempata seções lado a lado
if (nav) nav.addEventListener("click", (ev) => {
  const a = ev.target instanceof Element && ev.target.closest("a[data-ancora]");
  if (a) pedido = a.dataset.ancora;
});

function desligar() {
  removeEventListener("scroll", agendar);
  removeEventListener("resize", agendar);
  if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
  secoes = [];
  atual = null;
  pedido = null;
}

function agendar() {
  if (quadro) return;
  quadro = requestAnimationFrame(() => { quadro = 0; marcar(); });
}

/* a seção atual é a de topo mais baixo que já passou da linha de leitura (logo abaixo de faixa + índice);
   em empate (O que fazer e mapa lado a lado no desktop) vale a que a pessoa pediu no índice; senão, a primeira no DOM */
function marcar() {
  if (!nav || nav.hidden) return;
  const topo = document.querySelector(".topo");
  const linha = (topo ? topo.offsetHeight : 0) + 24;
  let melhor = null, altura = -Infinity;
  for (const s of secoes) {
    if (!s.isConnected) continue;
    const t = s.getBoundingClientRect().top;
    if (t > linha) continue;
    if (t > altura + 1 || (Math.abs(t - altura) <= 1 && s.id === pedido)) { melhor = s; altura = Math.max(altura, t); }
  }
  if (!melhor) melhor = secoes.find((s) => s.isConnected);
  if (!melhor || melhor.id === atual) return;
  atual = melhor.id;
  let chip = null;
  for (const a of nav.children) {
    if (a.dataset.ancora === atual) { a.setAttribute("aria-current", "true"); chip = a; }
    else a.removeAttribute("aria-current");
  }
  if (chip) mostrarChip(chip);
}

/* deixa o chip inteiro à vista mexendo só no scrollLeft do índice (scrollIntoView rolaria a página junto) */
function mostrarChip(chip) {
  const n = nav.getBoundingClientRect(), c = chip.getBoundingClientRect();
  const folga = 12;
  let alvo = nav.scrollLeft;
  if (c.left < n.left + folga) alvo += c.left - n.left - folga;
  else if (c.right > n.right - folga) alvo += c.right - n.right + folga;
  if (alvo === nav.scrollLeft) return;
  nav.scrollTo({ left: Math.max(0, alvo), behavior: podeAnimar() ? "smooth" : "auto" });
}

/* (re)monta o índice a partir de `raiz`; sem seções, fica escondido */
export function montarIndice(raiz) {
  desligar();
  if (!nav) return;
  secoes = [...raiz.querySelectorAll("[data-indice][id]")];
  if (!secoes.length) { nav.hidden = true; nav.innerHTML = ""; return; }
  nav.innerHTML = secoes.map((s) => `<a href="#${esc(s.id)}" data-ancora="${esc(s.id)}">${esc(s.dataset.indice)}</a>`).join("");
  nav.scrollLeft = 0;
  nav.hidden = false;
  addEventListener("scroll", agendar, { passive: true });
  addEventListener("resize", agendar);
  marcar();
}

/* home, carregando e erro: sem índice */
export function limparIndice() {
  desligar();
  if (!nav) return;
  nav.hidden = true;
  nav.innerHTML = "";
}
