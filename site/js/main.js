/* Leva Lula — front. Rotas, estado único e ligações.
   Os dados NÃO embarcam no front: toda consulta passa pela API (/api/*), que responde só o que foi pedido.
   Rotas: "/" (home) · "/b/{cd}/{g}" (bairro) · "/c/{cd}" (cidade). O CEP nunca fica na URL. */
import * as api from "./api.js";
import { iniciarBusca } from "./busca.js";
import { htmlManchete, htmlOQueFazer, gravarFeito, textoZapBairro } from "./bairro.js";
import { htmlRoteiro, ligarRoteiro } from "./roteiro.js";
import { htmlLista, htmlListaCorpo, htmlFeitos, abaInicial, textoZapCidade, textoZapUniao } from "./cidade.js";
import { htmlMapa, htmlMapaCorpo, montarMapa } from "./mapa.js";
import { track } from "./rastro.js";
import { htmlArtes, montarArtes, soltarArtes, compartilharArte, avisarArte } from "./arte.js";
import { temasDaCidade } from "./artes-textos.js";
import { podeAnimar, revelar, animarLinhas, pintarAba, disparar, rolarAoTopo } from "./movimento.js";
import { esc, caminhoBairro, caminhoCidade, nomeBairro, lider } from "./formato.js";

const $ = (s) => document.querySelector(s);
const raiz = $("#resultado");
const TITULO_HOME = "Leva Lula — qual bairro ainda vira?";

/* ---------------- estado único ---------------- */
const estado = {
  cidade: null,       // Cidade
  bairro: null,       // BairroCompleto | null
  mapa: null,         // { cd, dados } | { cd, falhou: true } | null
  sel: null,          // g selecionado no mapa
  viaCep: false,      // veio de uma consulta por CEP ("você está aqui")
  aviso: "",
  aba: "virar",
  expandido: false,
};

/* ---------------- render (estado -> HTML) ---------------- */
function htmlResultado(e) {
  const c = e.cidade;
  const mapa = c.tem_mapa ? htmlMapa(e) : "";
  const oque = e.bairro ? htmlOQueFazer(e) : "";
  const roteiro = e.bairro ? htmlRoteiro(e) : "";
  const esq = oque + roteiro;
  // no desktop, "O que fazer" e "Como puxar a conversa" empilham numa coluna e o mapa fica ao lado
  const miolo = esq && mapa ? `<div class="duo com-mapa"><div class="duo-col">${esq}</div>${mapa}</div>` : esq + mapa;
  return htmlManchete(e) + miolo + htmlLista(e) + htmlFeitos(e) + htmlArtes(e);
}

function htmlCarregando(msg) {
  return `<section class="cartaz carregando rasgo-topo torto-a" role="status"><div class="rolo" aria-hidden="true"><i></i></div><p class="lugar">Um instante</p><p class="espera">${esc(msg)}</p><div class="pincelada" aria-hidden="true"></div></section>`;
}

function htmlErro(msg, { tentar = false } = {}) {
  return `<section class="cartaz erro rasgo-topo torto-a" aria-labelledby="titulo">
    <h1 class="bairro-nome" id="titulo" tabindex="-1">Não deu</h1>
    <p><span class="etiqueta-erro">${esc(msg)}</span></p>
    <div class="botoes">
      ${tentar ? `<button type="button" class="btn" data-retry>Tentar de novo</button>` : ""}
      <a class="btn tinta" href="/" data-nav>Voltar à busca</a>
    </div>
  </section>`;
}

function atualizarTitulo() {
  const c = estado.cidade;
  if (!c) { document.title = TITULO_HOME; return; }
  document.title = estado.bairro
    ? `${nomeBairro(estado.bairro)} — ${c.nome}/${c.uf} · Leva Lula`
    : `${c.nome}/${c.uf} · Leva Lula`;
}

/* o resultado aparece: a capa encolhe para a faixa, que desce de cima num movimento só */
function entrarResultado() {
  const novo = !document.body.classList.contains("com-resultado");
  document.body.classList.add("com-resultado");
  const crit = $("#criterioD");
  if (novo && crit) crit.open = false; // com resultado na tela, "Por que esses bairros primeiro" fica recolhido
  fecharBusca();
  busca.limpar();
  limparNavegando();
  if (novo) disparar($(".faixa"), "faixa-nova", 320);
}

function limparNavegando() {
  document.body.classList.remove("navegando");
  raiz.removeAttribute("aria-busy");
}

function mostrar() {
  entrarResultado();
  soltarArtes(); // desliga o desenho das miniaturas da tela anterior
  raiz.innerHTML = htmlResultado(estado);
  revelar(raiz);
  montarArtes(raiz, estado.cidade); // miniaturas só são desenhadas quando a seção chega perto da tela
  atualizarTitulo();
  const h = $("#titulo");
  if (h) h.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "auto" });
  if (estado.cidade.tem_mapa) garantirMapa(estado.cidade.cd);
}

function mostrarCarregando(msg) {
  entrarResultado();
  soltarArtes();
  raiz.innerHTML = htmlCarregando(msg);
  revelar(raiz);
  document.title = "Carregando… · Leva Lula";
  window.scrollTo({ top: 0, behavior: "auto" });
}

function mostrarErro(msg, opcoes) {
  entrarResultado();
  soltarArtes();
  raiz.innerHTML = htmlErro(msg, opcoes);
  revelar(raiz);
  document.title = "Erro · Leva Lula";
  const h = $("#titulo");
  if (h) h.focus({ preventScroll: true });
}

function irParaHome() {
  Object.assign(estado, { cidade: null, bairro: null, sel: null, viaCep: false, aviso: "", expandido: false });
  raiz.innerHTML = "";
  limparNavegando();
  document.body.classList.remove("com-resultado", "busca-aberta");
  const crit = $("#criterioD");
  if (crit) crit.open = true; // na home o critério volta aberto
  soltarArtes();
  atualizarTitulo();
  window.scrollTo({ top: 0, behavior: "auto" });
  busca.limpar();
  busca.focar();
}

/* ---------------- mapa em segundo plano ---------------- */
function aoSelecionar(g) { estado.sel = g; }

/* uma única Promise em voo por cidade; só o sucesso é guardado — falha (timeout, rede) tenta de novo na próxima vez */
const mapaEmVoo = new Map();
function buscarMapa(cd) {
  if (estado.mapa && estado.mapa.cd === cd && estado.mapa.dados) return Promise.resolve(estado.mapa.dados);
  let p = mapaEmVoo.get(cd);
  if (!p) {
    p = api.mapa(cd)
      .then((dados) => { estado.mapa = { cd, dados }; return dados; })
      .finally(() => mapaEmVoo.delete(cd));
    mapaEmVoo.set(cd, p);
  }
  return p;
}

async function garantirMapa(cd) {
  const sec = raiz.querySelector("#cartaz-mapa");
  if (!sec) return;
  if (estado.mapa && estado.mapa.cd === cd && estado.mapa.dados) { montarMapa(sec, estado, { aoSelecionar }); return; }
  let ok = true;
  try { await buscarMapa(cd); } catch (e) { ok = false; }
  if (!estado.cidade || estado.cidade.cd !== cd || !raiz.contains(sec)) return; // o usuário já foi para outra tela
  if (!ok) {
    const duo = sec.closest(".duo");
    sec.remove();
    if (duo) duo.classList.remove("com-mapa");
    return;
  }
  sec.innerHTML = htmlMapaCorpo(estado);
  montarMapa(sec, estado, { aoSelecionar });
}

/* ---------------- rotas ---------------- */
function rotaDe(caminho) {
  try {
    let m = caminho.match(/^\/b\/([^/]+)\/([^/]+)\/?$/);
    if (m) return { tipo: "b", cd: decodeURIComponent(m[1]), g: decodeURIComponent(m[2]) };
    m = caminho.match(/^\/c\/([^/]+)\/?$/);
    if (m) return { tipo: "c", cd: decodeURIComponent(m[1]) };
  } catch (e) { /* caminho malformado: cai na home */ }
  return { tipo: "home" };
}

function gravarUrl(url, modo, viaCep) {
  const atual = location.pathname + location.search;
  const estadoHist = { viaCep: !!viaCep };
  try {
    if (modo === "push" && atual !== url) history.pushState(estadoHist, "", url);
    else if (modo === "replace" || modo === "push") history.replaceState(estadoHist, "", url);
    else if (modo === "pop" && atual !== url) history.replaceState(estadoHist, "", url);
  } catch (e) { /* history indisponível: segue sem mexer na URL */ }
}

let nav = 0;
let ctrl = null;
function novaNavegacao() {
  if (ctrl) ctrl.abort();
  limparNavegando(); // a navegação anterior (que mantinha o resultado) acabou de ser cancelada: nada fica preso na faixa
  ctrl = new AbortController();
  return { id: ++nav, signal: ctrl.signal };
}

function aplicar({ cidade, bairro = null, aviso = "", viaCep = false }) {
  const mudou = !estado.cidade || estado.cidade.cd !== cidade.cd || (estado.bairro && estado.bairro.g) !== (bairro && bairro.g);
  estado.cidade = cidade;
  estado.bairro = bairro;
  estado.aviso = aviso;
  estado.viaCep = viaCep;
  if (mudou) { estado.sel = null; estado.expandido = false; estado.aba = abaInicial(cidade); }
}

/* carrega a rota /b/… ou /c/…; devolve o que mostrar e a URL canônica */
async function carregarRota(r, signal) {
  if (r.tipo === "c") {
    const cidade = estado.cidade && estado.cidade.cd === r.cd
      ? estado.cidade : (await api.municipio(r.cd, { signal })).cidade;
    return { cidade, bairro: null, aviso: "", url: caminhoCidade(cidade.cd) };
  }
  const jaTenho = estado.cidade && estado.cidade.cd === r.cd;
  const [rc, rb] = await Promise.allSettled([
    jaTenho ? Promise.resolve({ cidade: estado.cidade }) : api.municipio(r.cd, { signal }),
    api.bairro(r.cd, r.g, { signal }),
  ]);
  if (rc.status === "rejected") throw rc.reason;
  const cidade = rc.value.cidade;
  if (rb.status === "fulfilled") {
    return { cidade, bairro: rb.value.bairro, aviso: "", url: caminhoBairro(cidade.cd, rb.value.bairro.g) };
  }
  const err = rb.reason;
  if (err && err.tipo === "http" && (err.status === 404 || err.status === 400)) {
    return { cidade, bairro: null, aviso: "Não achei esse bairro na base — toque no mapa ou escolha na lista.", url: caminhoCidade(cidade.cd) };
  }
  throw err;
}

let ultimaTentativa = null; // destino do último erro, para o "Tentar de novo"
async function ir(caminho, { modo = "push", viaCep = false } = {}) {
  const r = rotaDe(caminho);
  const { id, signal } = novaNavegacao();
  if (r.tipo === "home") {
    gravarUrl("/", modo === "pop" ? "pop" : modo, false);
    irParaHome();
    return;
  }
  // já há um resultado na tela: ele fica até o novo estar pronto (nada de tela em branco entre um e outro);
  // o "carregando" vira um fio de tinta na faixa e a página sobe suave enquanto a resposta chega
  const manter = !!estado.cidade && !!raiz.firstElementChild && !raiz.querySelector(".carregando, .erro");
  let rolou = Promise.resolve();
  if (manter) {
    document.body.classList.add("navegando");
    raiz.setAttribute("aria-busy", "true");
    rolou = rolarAoTopo();
  } else {
    mostrarCarregando(r.tipo === "b" ? "Colando o cartaz do bairro…" : "Colando o mapeamento da cidade…");
  }
  try {
    const d = await carregarRota(r, signal);
    if (id !== nav) return;
    if (manter) { await rolou; if (id !== nav) return; }
    aplicar({ ...d, viaCep });
    gravarUrl(d.url, modo, viaCep);
    mostrar();
  } catch (e) {
    if (id !== nav || (e && e.tipo === "cancelado")) return;
    const naoAchou = e && e.tipo === "http" && (e.status === 404 || e.status === 400);
    ultimaTentativa = { caminho, viaCep };
    mostrarErro(naoAchou ? "Não encontrei essa página." : api.mensagemErro(e), { tentar: !naoAchou });
  }
}

/* ---------------- consultas vindas da busca ---------------- */
async function consultarCep(cep8, modo = "push") {
  const { id, signal } = novaNavegacao();
  try {
    const d = await api.cep(cep8, { signal });
    if (id !== nav) return;
    const end = d.endereco || {};
    if (!d.cidade) {
      track("erro_cep", { motivo: "sem_dados", municipio: end.localidade || "", uf: end.uf || "" });
      busca.erro(`Ainda não temos dados de ${end.localidade || "essa cidade"}${end.uf ? "-" + end.uf : ""} (município criado depois do Censo 2022, por exemplo).`);
      return;
    }
    const aviso = d.bairro ? ""
      : end.bairro ? `Não achei o bairro «${end.bairro}» na base — toque no mapa ou escolha na lista.`
      : "Esse CEP não diz o bairro — toque no mapa ou escolha na lista.";
    aplicar({ cidade: d.cidade, bairro: d.bairro || null, aviso, viaCep: true });
    track("consulta_cep", {
      municipio: d.cidade.nome, uf: d.cidade.uf,
      bairro: d.bairro ? nomeBairro(d.bairro) : (end.bairro || ""),
      tipo: d.bairro ? d.bairro.tipo : "",
      vencedor: d.bairro ? ({ lula: "Lula", flavio: "Flávio Bolsonaro", empate: "empate" }[lider(d.bairro)] || "") : "",
      tem_feitos: !!d.cidade.feitos,
    });
    gravarUrl(d.bairro ? caminhoBairro(d.cidade.cd, d.bairro.g) : caminhoCidade(d.cidade.cd), modo, true);
    busca.limpar();
    mostrar();
  } catch (e) {
    if (id !== nav || (e && e.tipo === "cancelado")) return;
    track("erro_cep", { motivo: e && e.tipo === "http" ? "http_" + e.status : (e && e.tipo) || "desconhecido" });
    const confere = e && e.tipo === "http" && (e.status === 400 || e.status === 404);
    busca.erro(api.mensagemErro(e), confere ? "Confere o número e tenta de novo." : "");
  }
}

async function consultarCidade({ cd, nome, uf }, modo = "push") {
  const { id, signal } = novaNavegacao();
  try {
    const cidade = (await api.municipio(cd, { signal })).cidade;
    if (id !== nav) return;
    aplicar({ cidade, bairro: null, viaCep: false });
    const lid = lider(cidade.resumo);
    track("consulta_cidade", { municipio: cidade.nome || nome, uf: cidade.uf || uf, vencedor: { lula: "Lula", flavio: "Flávio Bolsonaro", empate: "empate" }[lid] || "" });
    gravarUrl(caminhoCidade(cidade.cd), modo, false);
    busca.limpar();
    mostrar();
  } catch (e) {
    if (id !== nav || (e && e.tipo === "cancelado")) return;
    busca.erro(e && e.tipo === "http" && e.status === 404 ? "Cidade sem dados." : api.mensagemErro(e),
      e && e.tipo === "http" && e.status === 404 ? "Tenta pela busca por CEP." : "");
  }
}

/* ---------------- busca ---------------- */
const busca = iniciarBusca({
  aoCep: (cep8) => consultarCep(cep8),
  aoCidade: (c, modo) => consultarCidade(c, modo),
});

function fecharBusca() {
  document.body.classList.remove("busca-aberta");
  const b = $("#btnNova");
  if (b) b.setAttribute("aria-expanded", "false");
}
$("#btnNova").addEventListener("click", () => {
  const corpo = document.body, busca$ = $("#busca");
  if (corpo.classList.contains("busca-aberta")) {
    // fecha no sentido inverso: o papelzinho é descolado
    $("#btnNova").setAttribute("aria-expanded", "false");
    if (podeAnimar()) {
      busca$.classList.add("fecha");
      setTimeout(() => { corpo.classList.remove("busca-aberta"); busca$.classList.remove("fecha"); }, 170);
    } else corpo.classList.remove("busca-aberta");
    return;
  }
  corpo.classList.add("busca-aberta");
  $("#btnNova").setAttribute("aria-expanded", "true");
  window.scrollTo({ top: 0, behavior: "auto" });
  disparar(busca$, "abre", 400);
  busca.focar();
});

/* ---------------- delegação de eventos ---------------- */
function urlAbsoluta(caminho) { return location.origin + caminho; }

function mandarNoZap(tipo) {
  const c = estado.cidade;
  if (!c) return;
  let texto, caminho;
  if (tipo === "bairro" && estado.bairro) {
    texto = textoZapBairro(estado);
    caminho = caminhoBairro(c.cd, estado.bairro.g);
  } else if (tipo === "uniao") {
    texto = textoZapUniao(c);
    caminho = caminhoCidade(c.cd);
  } else {
    texto = textoZapCidade(c);
    caminho = caminhoCidade(c.cd);
  }
  track("compartilhou_zap", { tipo, municipio: c.nome, uf: c.uf, bairro: estado.bairro ? nomeBairro(estado.bairro) : "" });
  window.open("https://wa.me/?text=" + encodeURIComponent(texto + "\n" + urlAbsoluta(caminho)), "_blank", "noopener");
}

/* "Mandar essa arte": o PNG já está em cache desde que a miniatura foi desenhada */
function mandarArte(id) {
  const c = estado.cidade;
  const tema = c && temasDaCidade(c).find((t) => t.id === id);
  if (!tema) return;
  compartilharArte(tema, c, { avisar: (msg) => avisarArte(raiz, msg) });
}

function trocarCorpoLista(focoSeletor, { entrada = false } = {}) {
  const alvo = $("#alvosCorpo");
  if (!alvo) return;
  alvo.innerHTML = htmlListaCorpo(estado);
  if (entrada) { animarLinhas(alvo, true); pintarAba(alvo); }
  if (focoSeletor) { const f = alvo.querySelector(focoSeletor); if (f) f.focus(); }
}

document.addEventListener("click", (ev) => {
  const t = ev.target;
  if (!(t instanceof Element)) return;

  const link = t.closest("a[data-nav]");
  if (link) {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
    ev.preventDefault();
    if (link.dataset.origem === "mapa" && estado.cidade) {
      const b = estado.cidade.bairros.find((x) => caminhoBairro(estado.cidade.cd, x.g) === link.getAttribute("href"));
      track("abriu_bairro_mapa", { municipio: estado.cidade.nome, uf: estado.cidade.uf, bairro: b ? nomeBairro(b) : "", tipo: b ? b.tipo : "" });
    }
    if (link.dataset.origem === "atalho") track("consulta_cidade", { municipio: link.dataset.nome || "", uf: link.dataset.uf || "", origem: "atalho" });
    ir(link.getAttribute("href"), { modo: "push" });
    return;
  }

  const anc = t.closest("[data-ancora]");
  if (anc) {
    ev.preventDefault();
    const alvo = document.getElementById(anc.dataset.ancora);
    if (alvo) {
      alvo.scrollIntoView({ behavior: podeAnimar() ? "smooth" : "auto", block: "start" });
      const h = alvo.querySelector("h2");
      if (h) h.focus({ preventScroll: true });
    }
    return;
  }

  const zap = t.closest("[data-zap]");
  if (zap) { disparar(zap, "bateu", 200); mandarNoZap(zap.dataset.zap); return; }

  const arte = t.closest("[data-arte]");
  if (arte) { disparar(arte, "bateu", 200); mandarArte(arte.dataset.arte); return; }

  const aba = t.closest("[data-aba]");
  if (aba && estado.cidade) {
    estado.aba = aba.dataset.aba; estado.expandido = false;
    trocarCorpoLista(`#aba-${estado.aba}`, { entrada: true });
    return;
  }

  if (t.closest("[data-mais]")) {
    const antes = new Set([...raiz.querySelectorAll("#alvosCorpo .alvos-lista a")].map((a) => a.getAttribute("href")));
    estado.expandido = true;
    trocarCorpoLista();
    const novo = [...raiz.querySelectorAll("#alvosCorpo .alvos-lista a")].find((a) => !antes.has(a.getAttribute("href")));
    if (novo) novo.focus();
    return;
  }

  if (t.closest("[data-retry]") && ultimaTentativa) ir(ultimaTentativa.caminho, { modo: "push", viaCep: ultimaTentativa.viaCep });
});

ligarRoteiro(raiz, () => estado);

/* setas entre as abas */
document.addEventListener("keydown", (ev) => {
  const tab = ev.target instanceof Element && ev.target.closest('[role="tab"]');
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
  const abas = [...tab.parentElement.querySelectorAll('[role="tab"]')];
  let i = abas.indexOf(tab);
  if (ev.key === "ArrowRight") i = (i + 1) % abas.length;
  else if (ev.key === "ArrowLeft") i = (i - 1 + abas.length) % abas.length;
  else if (ev.key === "Home") i = 0;
  else i = abas.length - 1;
  ev.preventDefault();
  estado.aba = abas[i].dataset.aba; estado.expandido = false;
  trocarCorpoLista(`#aba-${estado.aba}`, { entrada: true });
});

/* quando todas as ações estão riscadas, o carimbo FEITO é batido sobre o cartaz; sai se uma for desmarcada */
function atualizarFeito(sec) {
  const selo = sec && sec.querySelector(".selo-feito");
  if (!selo) return;
  const todas = [...sec.querySelectorAll("input[data-chave]")].every((i) => i.checked);
  if (todas && selo.hidden) {
    selo.hidden = false;
    disparar(selo, "bate", 600);
    disparar(sec, "fechou", 700);
  } else if (!todas) {
    selo.hidden = true;
    selo.classList.remove("bate");
  }
}

/* checklist riscável — persiste por bairro neste navegador */
raiz.addEventListener("change", (ev) => {
  const chk = ev.target instanceof Element && ev.target.closest('input[type="checkbox"][data-chave]');
  if (!chk) return;
  gravarFeito(chk.dataset.chave, chk.checked);
  const li = chk.closest("li");
  li.classList.toggle("riscado", chk.checked);
  if (chk.checked) disparar(li, "riscando", 260); // a caneta traça o risco; depois o risco fixo assume
  else li.classList.remove("riscando");
  atualizarFeito(chk.closest("#oque"));
  track(chk.checked ? "acao_riscada" : "acao_desmarcada", {
    municipio: estado.cidade ? estado.cidade.nome : "", uf: estado.cidade ? estado.cidade.uf : "",
    bairro: estado.bairro ? nomeBairro(estado.bairro) : "",
  });
});

addEventListener("popstate", () => {
  ir(location.pathname, { modo: "pop", viaCep: !!(history.state && history.state.viaCep) });
});

/* ---------------- carga inicial ---------------- */
async function iniciar() {
  const r = rotaDe(location.pathname);
  if (r.tipo !== "home") { ir(location.pathname, { modo: "pop" }); return; }
  disparar(document.body, "abre-capa", 1100);

  const p = new URLSearchParams(location.search);
  const cepParam = (p.get("cep") || "").replace(/\D/g, "");
  if (p.has("cep")) {
    $("#cep").value = cepParam.replace(/(\d{5})(\d)/, "$1-$2").slice(0, 9);
    if (cepParam.length !== 8) { busca.texto("O CEP tem 8 dígitos — confere aí?"); return; }
    busca.carregando(true, "Colando o cartaz do seu bairro…");
    try { await consultarCep(cepParam, "replace"); } finally { busca.carregando(false); }
    return;
  }
  const nome = p.get("cidade");
  if (nome) await busca.porTexto(nome.trim(), { uf: (p.get("uf") || "").toUpperCase(), modo: "replace" });
}
iniciar();
