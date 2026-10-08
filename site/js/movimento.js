/* Movimento. Todo movimento imita um gesto da oficina de lambe-lambe: colar, carimbar, passar rolo de tinta,
   borrifar estêncil, riscar a caneta. Regras:
   - o estado final é o padrão do CSS; o JS só acrescenta classes de partida (`pre`, `cola`, `anima`…);
   - nada roda sem `prefers-reduced-motion: no-preference` (checado aqui antes de qualquer animação em JS);
   - só transform, opacity, clip-path e, em SVG, stroke-dashoffset — nada que force layout;
   - o texto dos números animados é sempre o valor final no DOM (o contador só troca o texto visível). */

export const podeAnimar = () => {
  try { return matchMedia("(prefers-reduced-motion: no-preference)").matches; } catch (e) { return false; }
};

/* limiares finos no começo: cartaz muito mais alto que a tela ainda dispara quando ~110px entram */
const LIMIARES = [0, 0.005, 0.01, 0.02, 0.03, 0.04, ...Array.from({ length: 20 }, (_, i) => (i + 1) / 20)];

/* ~15% do cartaz no viewport (ou o bastante dele, se o cartaz for mais alto que a tela) */
function visto(entry) {
  if (!entry.isIntersecting) return false;
  return entry.intersectionRect.height >= Math.min(entry.boundingClientRect.height * 0.15, 110);
}

/* ---------- números: contagem de 0 até o valor ---------- */
const decimais = (txt) => { const m = txt.match(/,(\d+)/); return m ? m[1].length : 0; };
const valor = (txt) => parseFloat(txt.replace(/\./g, "").replace(",", "."));
const formatar = (v, dec) => v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + "%";

function prepararNumeros(escopo) {
  escopo.querySelectorAll(".pl-num").forEach((el) => {
    const final = el.textContent;
    if (!isFinite(valor(final))) return;
    el.dataset.final = final;
    el.textContent = formatar(0, decimais(final));
  });
}

export function restaurarNumeros(escopo) {
  escopo.querySelectorAll("[data-final]").forEach((el) => { el.textContent = el.dataset.final; delete el.dataset.final; });
}

function contar(el, dur, atraso) {
  const final = el.dataset.final;
  if (final == null) return;
  const dec = decimais(final), alvo = valor(final);
  let t0 = null;
  const passo = (agora) => {
    if (t0 == null) t0 = agora;
    const k = Math.min(1, (agora - t0) / dur);
    if (k < 1) { el.textContent = formatar(alvo * (1 - Math.pow(1 - k, 3)), dec); requestAnimationFrame(passo); }
    else { el.textContent = final; delete el.dataset.final; }
  };
  setTimeout(() => requestAnimationFrame(passo), atraso);
}

/* ---------- cartazes: colar ao entrar na tela ---------- */
let io = null, ioLinhas = null, seguro = null;
const obsExtras = new Set();

function entrar(c, principal) {
  prepararNumeros(c); // zera só agora, junto de tirar o `pre`: cartaz fora da tela mantém o valor final no DOM
  c.classList.remove("pre");
  c.classList.add("cola", "anima");
  if (!principal) c.classList.add("discreto");
  if (c.classList.contains("manchete") && c.querySelector(".carimbo")) c.classList.add("sela");
  c.querySelectorAll(".pl-num").forEach((n) => contar(n, principal ? 650 : 450, principal ? 150 : 120));
  if (c.querySelector(".alvo")) animarLinhas(c, false);
  setTimeout(() => c.classList.remove("cola", "anima", "sela", "discreto"), 1500);
}

/* desconecta tudo o que observava o resultado anterior (cartazes, linhas, mapa) */
export function soltar() {
  if (io) { io.disconnect(); io = null; }
  if (ioLinhas) { ioLinhas.disconnect(); ioLinhas = null; }
  obsExtras.forEach((o) => o.disconnect());
  obsExtras.clear();
  clearTimeout(seguro);
}

const naTela = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };

export function revelar(raiz) {
  soltar();
  if (!podeAnimar()) return;
  const cartazes = [...raiz.querySelectorAll(".cartaz")];
  if (!cartazes.length) return;
  const [primeiro, ...resto] = cartazes;
  if (typeof IntersectionObserver !== "function") return; // sem IO: tudo aparece direto, já no estado final
  resto.forEach((c) => c.classList.add("pre"));
  raiz.querySelectorAll(".alvo").forEach((r) => r.classList.add("pre"));
  entrar(primeiro, true);
  if (resto.length) {
    io = new IntersectionObserver((entradas) => {
      for (const en of entradas) {
        if (!visto(en) || !en.target.classList.contains("pre")) continue;
        io.unobserve(en.target);
        entrar(en.target, false);
      }
    }, { threshold: LIMIARES });
    resto.forEach((c) => io.observe(c));
  }
  /* rede de segurança aos 5s: só age no que já está na tela e travou (cartaz ainda `pre` ou número zerado);
     o que está fora da tela espera o IO — `pre` é só opacity, então segue no DOM, na busca e no leitor de tela */
  seguro = setTimeout(() => {
    cartazes.forEach((c) => {
      if (c.classList.contains("pre") && naTela(c)) { io && io.unobserve(c); entrar(c, false); }
      else if (!c.classList.contains("pre")) restaurarNumeros(c);
    });
  }, 5000);
}

/* chama fn uma vez, quando ~15% do elemento entram na tela */
export function quandoVisto(el, fn) {
  if (typeof IntersectionObserver !== "function") { fn(); return; }
  const o = new IntersectionObserver((entradas) => {
    if (entradas.some(visto)) { o.disconnect(); obsExtras.delete(o); fn(); }
  }, { threshold: LIMIARES });
  obsExtras.add(o);
  o.observe(el);
}

/* ---------- linhas da lista: mini-barras crescem ao entrar; troca de aba escalona as linhas ---------- */
export function animarLinhas(escopo, entrada) {
  const linhas = [...escopo.querySelectorAll(".alvo")].filter((l) => !l.dataset.anim); // já animada não volta a `pre`
  if (ioLinhas) { ioLinhas.disconnect(); ioLinhas = null; }
  if (!podeAnimar() || typeof IntersectionObserver !== "function") {
    linhas.forEach((l) => l.classList.remove("pre"));
    return;
  }
  linhas.forEach((l) => l.classList.add("pre"));
  ioLinhas = new IntersectionObserver((entradas) => {
    const vis = entradas.filter((e) => e.isIntersecting)
      .sort((a, b) => (a.target.compareDocumentPosition(b.target) & 4 ? -1 : 1));
    vis.forEach((e, k) => {
      const l = e.target;
      ioLinhas.unobserve(l);
      l.dataset.anim = "1";
      l.style.setProperty("--i", Math.min(k, 7));
      l.classList.remove("pre");
      l.classList.add("vai");
      if (entrada && k < 8) l.classList.add("entra");
      setTimeout(() => { l.classList.remove("vai", "entra"); l.style.removeProperty("--i"); }, 900);
    });
  }, { threshold: 0 });
  linhas.forEach((l) => ioLinhas.observe(l));
}

/* aba ativa "pintada" de baixo para cima */
export function pintarAba(escopo) {
  if (!podeAnimar()) return;
  const a = escopo.querySelector('.aba[aria-selected="true"]');
  if (!a) return;
  a.classList.add("pintar");
  setTimeout(() => a.classList.remove("pintar"), 300);
}

/* ---------- gestos soltos ---------- */
/* reinicia uma animação CSS ligada a uma classe */
export function disparar(el, classe, ms) {
  if (!el || !podeAnimar()) return;
  el.classList.remove(classe);
  void el.offsetWidth;
  el.classList.add(classe);
  if (ms) setTimeout(() => el.classList.remove(classe), ms);
}

/* rola suave até o topo e resolve quando chegou ou em no máx. 400ms (timer, não rAF: aba em segundo plano não trava);
   já no topo, resolve na hora; sem movimento, é instantâneo */
export function rolarAoTopo() {
  if (window.scrollY < 8) return Promise.resolve();
  if (!podeAnimar()) { window.scrollTo(0, 0); return Promise.resolve(); }
  window.scrollTo({ top: 0, behavior: "smooth" });
  return new Promise((res) => {
    const fim = () => { clearTimeout(t); removeEventListener("scroll", ao); res(); };
    const ao = () => { if (window.scrollY <= 1) fim(); };
    const t = setTimeout(fim, 400);
    addEventListener("scroll", ao, { passive: true });
  });
}
