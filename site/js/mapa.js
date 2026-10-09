/* Mapa de estêncil: SVG puro, um <path> por grupo de bairro, sem mapa-base e sem biblioteca.
   O desenho (htmlMapaCorpo) é puro; a interação (zoom, arrastar, seleção) vive em montarMapa. */
import { B, esc, fmt, pct, pts, plural, caminhoBairro, nomeBairro, TIPO_ROTULO } from "./formato.js";
import { htmlBarra, fichaTse } from "./bairro.js";
import { podeAnimar, quandoVisto, disparar } from "./movimento.js";

const CONTEXTO = new Set(["RURAL", "SEMBAIRRO"]);
const ORDEM = ["virar", "urna", "base", "baixa", "sem_dado"];
const ZOOM_PASSO = 0.6;
const ZOOM_MAX = 14;
const LIMIAR_APROXIMAR = 120; // só cidades com mais grupos que isto abrem aproximadas no bairro; as outras, inteiras

const arred = (n) => Math.round(n * 100) / 100;
const limita = (n, a, b) => Math.min(Math.max(n, a), b);
/* largura e altura do mapa podem vir como texto: converte antes de usar no viewBox */
const dims = (d) => ({ w: Number(d.w) || 1000, h: Number(d.h) || 1000 });

/* ---------- contagem do que está desenhado ---------- */
function indiceBairros(c) { return new Map(c.bairros.map((b) => [b.g, b])); }

export function contarTipos(c, dados) {
  const porG = indiceBairros(c);
  const n = { virar: 0, urna: 0, base: 0, baixa: 0, sem_dado: 0 };
  for (const g of Object.keys(dados.g)) {
    if (CONTEXTO.has(g)) continue;
    const b = porG.get(g);
    const t = b && ORDEM.includes(b.tipo) ? b.tipo : "sem_dado";
    n[t]++;
  }
  return n;
}

function textoContagem(n) {
  const p = [];
  if (n.virar) p.push(`${plural(n.virar, "bairro", "bairros")} pra Lula virar`);
  if (n.urna) p.push(`${plural(n.urna, "bairro", "bairros")} pra levar à urna`);
  if (n.base) p.push(`${plural(n.base, "bairro", "bairros")} de base firme`);
  if (n.baixa) p.push(`${plural(n.baixa, "bairro", "bairros")} de pouca prioridade`);
  if (n.sem_dado) p.push(`${plural(n.sem_dado, "área", "áreas")} sem dado`);
  return p.join(", ");
}

/* ---------- SVG ---------- */
function htmlSvg(e, dados) {
  const c = e.cidade;
  const porG = indiceBairros(c);
  // um <g> por tipo, do menos ao mais importante: a ordem é a da revelação (o vermelho chega por último) e da pintura
  const gr = { ctx: [], baixa: [], sem_dado: [], base: [], urna: [], virar: [] };
  for (const [g, o] of Object.entries(dados.g)) {
    if (!o || !o.d) continue;
    if (CONTEXTO.has(g)) { gr.ctx.push(`<path class="area ctx" d="${esc(o.d)}"/>`); continue; }
    const b = porG.get(g);
    if (b) {
      const t = ORDEM.includes(b.tipo) ? b.tipo : "sem_dado";
      const fill = t === "urna" ? ' fill="url(#pad-urna)"' : t === "sem_dado" ? ' fill="url(#pad-pontos)"' : "";
      gr[t].push(`<path class="area clic t-${t}"${fill} data-g="${esc(g)}" d="${esc(o.d)}"><title>${esc(nomeBairro(b))}</title></path>`);
    } else {
      // grupo do mapa sem local de votação: sem dado, não clicável
      gr.sem_dado.push(`<path class="area t-sem_dado" fill="url(#pad-pontos)" d="${esc(o.d)}"><title>${esc((o.n || "Área") + " — sem local de votação")}</title></path>`);
    }
  }
  const { w, h } = dims(dados);
  const aria = `Mapa de ${c.nome}: ${textoContagem(contarTipos(c, dados))}. A lista de bairros logo abaixo traz os mesmos dados.`;
  return `<svg id="mapaSvg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}" focusable="false">
    <defs>
      <pattern id="pad-urna" patternUnits="userSpaceOnUse" width="9" height="9" viewBox="0 0 8 8" patternTransform="rotate(45)">
        <rect width="8" height="8" class="pt-papel"/><rect width="3" height="8" class="pt-verm"/>
      </pattern>
      <pattern id="pad-pontos" patternUnits="userSpaceOnUse" width="6" height="6" viewBox="0 0 6 6">
        <rect width="6" height="6" class="pt-papel"/><circle cx="3" cy="3" r="1.1" class="pt-ponto"/>
      </pattern>
    </defs>
    ${Object.keys(gr).map((k) => `<g class="gt gt-${k}">${gr[k].join("")}</g>`).join("")}
    <g id="camadaAberto"></g>
    <g id="camadaSel"></g>
  </svg>`;
}

function htmlLegenda(n) {
  return `<ul class="legenda">${ORDEM.filter((t) => n[t] > 0).map((t) =>
    `<li><span class="amostra am-${t}" aria-hidden="true"></span><span>${t === "sem_dado" ? "Sem local de votação / sem dado" : TIPO_ROTULO[t]} <b>${fmt(n[t])}</b></span></li>`).join("")}</ul>`;
}

export function htmlFichaMapa(e, g) {
  if (!g) return `<p class="sub">Toque num bairro do mapa para ver o placar dele aqui.</p>`;
  const b = e.cidade.bairros.find((x) => x.g === g);
  if (!b) return `<p class="sub">Toque num bairro do mapa para ver o placar dele aqui.</p>`;
  const aberto = !!(e.bairro && e.bairro.g === g);
  const sem = b.p_lula == null || b.p_flavio == null;
  const t = ORDEM.includes(b.tipo) ? b.tipo : "sem_dado";
  return `<div class="ficha-bairro">
    <p class="fb-nome">${esc(nomeBairro(b))} <span class="selo-tipo t-${t}">${esc(TIPO_ROTULO[t])}</span></p>
    ${sem ? `<p class="sub">Sem local de votação mapeado: sem número aqui.</p>`
          : `<p class="fb-pl"><b class="l">${pct(b.p_lula)}</b> Lula × <b>${pct(b.p_flavio)}</b> ${B}</p>${htmlBarra(b, "mini")}`}
    ${!sem && b.queda > 0 ? `<p class="fb-queda">Lula caiu <b>${pts(b.queda)} pts</b> desde 2022${b.perdidos != null ? ` · cerca de <b>${plural(b.perdidos, "voto", "votos")}</b> a menos` : ""} <span class="ficha mini">estimativa</span></p>` : ""}
    ${aberto ? `<p class="sub">Este é o bairro que está aberto.</p>`
             : `<a class="btn" href="${caminhoBairro(e.cidade.cd, g)}" data-nav data-origem="mapa">Abrir este bairro</a>`}
  </div>`;
}

const temMapaPronto = (e) => !!(e.mapa && e.mapa.cd === e.cidade.cd && e.mapa.dados);

export function htmlMapaCorpo(e) {
  const c = e.cidade;
  const titulo = `<h2 id="mapaT" tabindex="-1">O mapa de ${esc(c.nome)}</h2>`;
  if (!temMapaPronto(e)) {
    return `${titulo}<p class="sub" role="status">Desenhando o mapa…</p><div class="mapa-espera" aria-hidden="true"></div>`;
  }
  const d = e.mapa.dados;
  const n = contarTipos(c, d);
  const temAqui = !!(e.bairro && d.g[e.bairro.g] && d.g[e.bairro.g].c);
  const { w, h } = dims(d);
  return `${titulo}
    <p class="sub">Cada mancha é um bairro. Toque numa para ver o placar; amplie para os bairros pequenos.</p>
    <div class="mapa-quadro" style="--ar:${(w / h).toFixed(4)}">
      ${htmlSvg(e, d)}
      <div class="mapa-etiqueta" id="mapaEtiqueta" hidden></div>
      <div class="mapa-etiqueta sel" id="mapaEtiquetaSel" hidden></div>
      <div class="mapa-ctrl" role="group" aria-label="Controles do mapa">
        <button type="button" class="mz" data-mz="mais" aria-label="Aproximar o mapa">+</button>
        <button type="button" class="mz" data-mz="menos" aria-label="Afastar o mapa">−</button>
        ${temAqui ? `<button type="button" class="mz largo" data-mz="aqui" aria-label="${e.viaCep ? "Ir para o meu bairro" : "Ir para o bairro aberto"}">${e.viaCep ? "Meu bairro" : "Bairro"}</button>` : ""}
        <button type="button" class="mz largo" data-mz="tudo" aria-label="Mostrar a cidade inteira">Tudo</button>
      </div>
    </div>
    <div class="mapa-ficha" id="mapaFicha" aria-live="polite">${htmlFichaMapa(e, e.sel)}</div>
    ${htmlLegenda(n)}
    <p class="proc">${fichaTse(2026)} <span class="ficha">Contornos: IBGE · Censo 2022, simplificados</span></p>`;
}

export function htmlMapa(e) {
  return `<section class="cartaz mapa rasgo-topo torto-a" id="cartaz-mapa" data-indice="Mapa" aria-labelledby="mapaT">${htmlMapaCorpo(e)}</section>`;
}

/* ---------- interação ---------- */
export function montarMapa(raiz, e, { aoSelecionar } = {}) {
  if (!temMapaPronto(e) || raiz.dataset.montado === e.mapa.cd) return;
  const dados = e.mapa.dados;
  const svg = raiz.querySelector("#mapaSvg");
  if (!svg) return;
  raiz.dataset.montado = e.mapa.cd;
  const quadro = raiz.querySelector(".mapa-quadro");
  const etiqueta = raiz.querySelector("#mapaEtiqueta");
  const etiquetaSel = raiz.querySelector("#mapaEtiquetaSel");
  const ficha = raiz.querySelector("#mapaFicha");
  const camadaSel = svg.querySelector("#camadaSel");
  const camadaAberto = svg.querySelector("#camadaAberto");
  const padUrna = svg.querySelector("#pad-urna");
  const padPontos = svg.querySelector("#pad-pontos");
  const bMais = raiz.querySelector('[data-mz="mais"]');
  const bMenos = raiz.querySelector('[data-mz="menos"]');
  const bTudo = raiz.querySelector('[data-mz="tudo"]');

  const { w: W, h: H } = dims(dados);
  const cheio = { x: 0, y: 0, w: W, h: H };
  const ancora = e.bairro && dados.g[e.bairro.g] && dados.g[e.bairro.g].c ? dados.g[e.bairro.g].c : null;
  const v = { ...cheio };
  let selPt = null;

  /* limites da janela (zoom e bordas) */
  function ajusta(o) {
    const w = limita(o.w, cheio.w / ZOOM_MAX, cheio.w);
    const h = (w * cheio.h) / cheio.w;
    return { w, h, x: limita(o.x, 0, cheio.w - w), y: limita(o.y, 0, cheio.h - h) };
  }
  const janelaAncora = (frac) => {
    const w = cheio.w * frac, h = cheio.h * frac;
    return { x: ancora[0] - w / 2, y: ancora[1] - h / 2, w, h };
  };
  const zoomado = () => v.w < cheio.w - 0.5;

  function posicionar(el, pt) {
    if (!pt) { el.hidden = true; return; }
    const px = ((pt[0] - v.x) / v.w) * 100, py = ((pt[1] - v.y) / v.h) * 100;
    el.hidden = px < 0 || px > 100 || py < 0 || py > 100;
    el.style.left = px.toFixed(2) + "%";
    el.style.top = py.toFixed(2) + "%";
    el.classList.toggle("a-esq", px < 24);
    el.classList.toggle("a-dir", px > 76);
    el.classList.toggle("abaixo", py < 16);
  }

  function aplicar() {
    Object.assign(v, ajusta(v));
    svg.setAttribute("viewBox", `${arred(v.x)} ${arred(v.y)} ${arred(v.w)} ${arred(v.h)}`);
    // hachura e pontos mantêm o tamanho na tela, qualquer que seja o zoom
    const k = v.w / (svg.clientWidth || quadro.clientWidth || 360);
    padUrna.setAttribute("width", arred(9 * k)); padUrna.setAttribute("height", arred(9 * k));
    padPontos.setAttribute("width", arred(6 * k)); padPontos.setAttribute("height", arred(6 * k));
    quadro.classList.toggle("zoom", zoomado());
    if (!zoomado() && (document.activeElement === bMenos || document.activeElement === bTudo)) bMais.focus();
    bMenos.disabled = !zoomado();
    bTudo.disabled = !zoomado();
    if (ancora) posicionar(etiqueta, ancora);
    if (selPt) posicionar(etiquetaSel, selPt);
  }

  /* a janela desliza até o destino (~260ms, ease-out); sem movimento, pula */
  let raf = 0;
  function irPara(destino) {
    cancelAnimationFrame(raf);
    const alvo = ajusta(destino);
    if (!podeAnimar()) { Object.assign(v, alvo); aplicar(); return; }
    const de = { ...v }, t0 = performance.now(), D = 260;
    const passo = (agora) => {
      const k = Math.min(1, (agora - t0) / D), f = 1 - Math.pow(1 - k, 3);
      v.x = de.x + (alvo.x - de.x) * f; v.y = de.y + (alvo.y - de.y) * f;
      v.w = de.w + (alvo.w - de.w) * f; v.h = de.h + (alvo.h - de.h) * f;
      aplicar();
      if (k < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
  }

  function zoomar(f) {
    const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    const w = v.w * f, h = v.h * f;
    irPara({ x: cx - w / 2, y: cy - h / 2, w, h });
  }

  /* contornos do bairro aberto e do selecionado: faixa de tinta com fio de papel por cima,
     legível sobre qualquer preenchimento; `traca` desenha o contorno como quem passa a caneta */
  function contorno(g, a, b, traca, atraso) {
    const p = [...svg.querySelectorAll("path[data-g]")].find((x) => x.dataset.g === g);
    if (!p) return "";
    const d = esc(p.getAttribute("d"));
    const extra = traca ? ` traca" pathLength="1" style="animation-delay:${atraso || 0}ms` : "";
    return `<path class="${a}${extra}" d="${d}"/><path class="${b}${extra}" d="${d}"/>`;
  }

  const animaAgora = podeAnimar();
  if (e.bairro) camadaAberto.innerHTML = contorno(e.bairro.g, "ct-aberto-a", "ct-aberto-b", animaAgora, 650);

  function pontoDe(g) {
    const o = dados.g[g];
    return o && o.c ? o.c : null;
  }

  function selecionar(g) {
    camadaSel.innerHTML = contorno(g, "ct-sel-a", "ct-sel-b", podeAnimar(), 0);
    ficha.innerHTML = htmlFichaMapa(e, g);
    if (podeAnimar() && ficha.firstElementChild) disparar(ficha.firstElementChild, "nova", 260);
    // etiqueta do bairro selecionado (o aberto já tem a sua)
    const b = e.cidade.bairros.find((x) => x.g === g);
    const aberto = !!(e.bairro && e.bairro.g === g);
    selPt = !aberto && b ? pontoDe(g) : null;
    if (selPt) { etiquetaSel.textContent = nomeBairro(b); posicionar(etiquetaSel, selPt); disparar(etiquetaSel, "cai", 400); }
    else etiquetaSel.hidden = true;
    if (aberto) disparar(etiqueta, "cai", 400);
    if (aoSelecionar) aoSelecionar(g);
  }
  if (e.sel) {
    camadaSel.innerHTML = contorno(e.sel, "ct-sel-a", "ct-sel-b", false);
    const b = e.cidade.bairros.find((x) => x.g === e.sel);
    if (b && !(e.bairro && e.bairro.g === e.sel) && pontoDe(e.sel)) { selPt = pontoDe(e.sel); etiquetaSel.textContent = nomeBairro(b); }
  }

  /* etiqueta colada no bairro aberto */
  if (ancora) {
    etiqueta.textContent = e.viaCep ? "Você está aqui" : nomeBairro(e.bairro);
    etiqueta.hidden = false;
  }

  /* janela inicial: a cidade inteira; só as muito grandes abrem perto do bairro */
  if (ancora && Object.keys(dados.g).length > LIMIAR_APROXIMAR) Object.assign(v, ajusta(janelaAncora(0.45)));

  /* controles */
  raiz.addEventListener("click", (ev) => {
    const bt = ev.target.closest("[data-mz]");
    if (!bt || !raiz.contains(bt)) return;
    const acao = bt.dataset.mz;
    if (acao === "mais") zoomar(ZOOM_PASSO);
    else if (acao === "menos") zoomar(1 / ZOOM_PASSO);
    else if (acao === "tudo") irPara({ ...cheio });
    else if (acao === "aqui" && ancora) irPara(janelaAncora(0.45));
  });

  /* arrastar (só ampliado) e selecionar. A seleção é o `click` comum (mouse, teclado assistivo, automação);
     o arrasto só o suprime quando o ponteiro andou além do limiar, para um gesto de pan não abrir ficha. */
  let arr = null;
  let ignorarClique = false;
  svg.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    cancelAnimationFrame(raf);
    arr = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, vx: v.x, vy: v.y, moveu: false, passou: false };
  });
  svg.addEventListener("pointermove", (ev) => {
    if (!arr || ev.pointerId !== arr.id) return;
    const dx = ev.clientX - arr.x0, dy = ev.clientY - arr.y0;
    if (!arr.passou) {
      if (Math.hypot(dx, dy) < 6) return;
      arr.passou = true;
      if (!zoomado()) return; // sem zoom, o gesto é rolagem da página
      arr.moveu = true;
      try { svg.setPointerCapture(ev.pointerId); } catch (err) { /* ok */ }
      quadro.classList.add("arrastando");
    }
    if (!arr.moveu) return;
    const k = v.w / (svg.clientWidth || 360);
    v.x = arr.vx - dx * k; v.y = arr.vy - dy * k;
    aplicar();
  });
  const solta = (ev) => {
    if (!arr || ev.pointerId !== arr.id) return;
    const a = arr; arr = null;
    quadro.classList.remove("arrastando");
    if (a.passou) { ignorarClique = true; setTimeout(() => { ignorarClique = false; }, 80); }
  };
  svg.addEventListener("pointerup", solta);
  svg.addEventListener("pointercancel", solta);
  svg.addEventListener("click", (ev) => {
    if (ignorarClique) { ignorarClique = false; return; }
    const p = ev.target.closest ? ev.target.closest("path[data-g]") : null;
    if (p) selecionar(p.dataset.g);
  });

  if (typeof ResizeObserver === "function") new ResizeObserver(aplicar).observe(quadro);
  aplicar();

  /* revelação de estêncil: contexto e pouca prioridade primeiro, o vermelho por último (um <g> por tipo,
     nunca path a path). Só começa quando o cartaz entra na tela. */
  if (animaAgora) {
    svg.classList.add("pre-estencil");
    const seguro = setTimeout(() => svg.classList.remove("pre-estencil"), 6000);
    quandoVisto(raiz, () => {
      clearTimeout(seguro);
      setTimeout(() => {
        svg.classList.remove("pre-estencil");
        svg.classList.add("vai-estencil");
        setTimeout(() => svg.classList.remove("vai-estencil"), 1000);
      }, 200);
    });
  }
}
