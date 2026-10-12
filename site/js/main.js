/* Leva Lula — front. Rotas, estado único e ligações.
   Os dados NÃO embarcam no front: toda consulta passa pela API (/api/*), que responde só o que foi pedido.
   Rotas: "/" (home) · "/b/{cd}/{g}[/{vista}]" (bairro) · "/c/{cd}[/{vista}]" (cidade), com vista = agir | lambes | bairros
   (sem sufixo é o placar) · "/simulador" (opcional ?c={cd} ou ?uf={UF}; sem vistas). O CEP nunca fica na URL; só ?lista= e ?local=
   (estado compartilhável das vistas) usam query. */
import * as api from "./api.js";
import { iniciarBusca } from "./busca.js";
import { gravarFeito, textoZapBairro, textoZapMutirao } from "./bairro.js";
import { textoZapOrigem } from "./origem.js";
import { ligarLocais, textoZapLocal } from "./locais.js";
import { textoZapRegras } from "./regras.js";
import { ligarRoteiro, abrirRoteiro, textoDoPainel } from "./roteiro.js";
import { htmlListaCorpo, abaInicial, CHAVES_ABAS, textoZapCidade, textoZapUniao, textoZapBairros } from "./cidade.js";
import { htmlMapaCorpo, montarMapa } from "./mapa.js";
import { track } from "./rastro.js";
import { montarLambes, soltarLambes, acionarLambe, escolherLocal, estadoLocal } from "./lambe.js";
import { podeAnimar, revelar, animarLinhas, pintarAba, disparar, rolarAoTopo } from "./movimento.js";
import { htmlVista, vistaDe, montarVistas, limparVistas, PREFIXO_TITULO } from "./vistas.js";
import { montarSimulador, soltarSimulador } from "./simulador.js";
import { esc, caminhoBairro, caminhoCidade, caminhoSimulador, nomeBairro, lider } from "./formato.js";
import { abrirZap, compartilharLink } from "./compartilhar.js";
import { mostrarNovidades } from "./novidades.js";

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
  vista: "placar",    // placar | agir | lambes | bairros: só ela é desenhada em #resultado
  aba: "virar",       // aba da LISTA de bairros (virar | urna | perdemos | todos), não da vista
  expandido: false,
};

/* ---------------- render (estado -> HTML) ---------------- */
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
  const prefixo = PREFIXO_TITULO[estado.vista] ? PREFIXO_TITULO[estado.vista] + " · " : "";
  document.title = estado.bairro
    ? `${prefixo}${nomeBairro(estado.bairro)} — ${c.nome}/${c.uf} · Leva Lula`
    : `${prefixo}${c.nome}/${c.uf} · Leva Lula`;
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

/* Toda tela nova entra por aqui: o que a anterior deixou ligado (o simulador, o desenho das miniaturas dos lambes e as
   abas das vistas) sai antes de o conteúdo ser trocado. `vistas` é só da tela de um lugar, que monta as abas logo depois. */
function trocarTela(html, { vistas = false } = {}) {
  soltarSimulador();
  soltarLambes();
  if (!vistas) { limparVistas(); delete document.body.dataset.vista; }
  raiz.innerHTML = html;
}

/* a tela já está montada: o foco vai ao título e a rolagem ao lugar `y` (a rolagem restaurada espera a altura final) */
function assentar(y) {
  const h = $("#titulo");
  if (h) h.focus({ preventScroll: true });
  window.scrollTo({ top: y, behavior: "auto" });
  congelado = false;
  pendente = y > 0 ? y : null;
}

/* `y` é a rolagem a restaurar (voltar/avançar no histórico); o padrão é o topo */
function mostrar(y = 0) {
  entrarResultado();
  trocarTela(htmlVista(estado), { vistas: true });
  document.body.dataset.vista = estado.vista; // o CSS mostra o critério do ranking só na vista "bairros"
  revelar(raiz);
  montarLambes(raiz, estado); // só existe na vista "lambes"; as miniaturas são desenhadas quando a seção chega perto da tela
  montarVistas(estado);
  atualizarTitulo();
  assentar(y);
  if (estado.vista === "bairros" && estado.cidade.tem_mapa) garantirMapa(estado.cidade.cd);
  sincronizarQuery();
}

/* /simulador: a conta não depende de resultado carregado; o simulador busca os totais por conta própria.
   `registro` (voltar/avançar) devolve a rolagem e o cenário que a pessoa tinha montado. */
function mostrarSimulador(r, registro = null) {
  entrarResultado();
  trocarTela("");
  montarSimulador(raiz, { cd: r.cd, uf: r.uf }, {
    restaurar: !!registro,
    // trocar de escopo ou de cidade na própria tela só ajusta a URL (replace): o histórico não ganha uma entrada por clique
    aoEscopo: (url) => { try { history.replaceState(history.state, "", url); } catch (e) { /* sem history: segue */ } },
    // a conta muda a altura da página quando chega: o lugar restaurado é reposto, se a pessoa ainda não rolou
    aoPronto: () => { if (pendente != null) { window.scrollTo({ top: pendente, behavior: "auto" }); pendente = null; } },
  });
  revelar(raiz);
  document.title = "Simulador da virada · Leva Lula";
  assentar(registro ? registro.y : 0);
}

function mostrarCarregando(msg) {
  entrarResultado();
  trocarTela(htmlCarregando(msg));
  revelar(raiz);
  document.title = "Carregando… · Leva Lula";
  window.scrollTo({ top: 0, behavior: "auto" });
}

function mostrarErro(msg, opcoes) {
  entrarResultado();
  trocarTela(htmlErro(msg, opcoes));
  revelar(raiz);
  document.title = "Erro · Leva Lula";
  const h = $("#titulo");
  if (h) h.focus({ preventScroll: true });
}

/* O recado das novidades abre sozinho só na home, depois de a tela pintar e sem segurá-la: se a pessoa já foi para um resultado
   ou a busca deu erro, não abre. O link do rodapé reabre em qualquer tela. */
function novidadesNaHome() {
  requestAnimationFrame(() => setTimeout(() => {
    // quem já começou a digitar o CEP não é interrompido
    if (document.body.classList.contains("com-resultado") || raiz.firstElementChild || $("#status .etiqueta-erro") || $("#cep").value) return;
    mostrarNovidades();
  }, 400));
}
$("#btnNovidades").addEventListener("click", () => mostrarNovidades({ forcar: true }));

function irParaHome() {
  Object.assign(estado, { cidade: null, bairro: null, sel: null, viaCep: false, aviso: "", vista: "placar", expandido: false });
  trocarTela("");
  limparNavegando();
  document.body.classList.remove("com-resultado", "busca-aberta");
  const crit = $("#criterioD");
  if (crit) crit.open = true; // na home o critério volta aberto
  atualizarTitulo();
  window.scrollTo({ top: 0, behavior: "auto" });
  busca.limpar();
  busca.focar();
  novidadesNaHome();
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
    const grade = sec.closest(".bairros-grade");
    sec.remove();
    if (grade) grade.classList.remove("com-mapa"); // sem o mapa, a lista volta a ocupar a largura toda
    return;
  }
  sec.innerHTML = htmlMapaCorpo(estado);
  montarMapa(sec, estado, { aoSelecionar });
  // o mapa trocou o cartaz de espera pelo desenho: o lugar restaurado é reposto, se a pessoa ainda não rolou
  if (pendente != null) { window.scrollTo({ top: pendente, behavior: "auto" }); pendente = null; }
}

/* ---------------- rotas ---------------- */
/* sufixo de vista desconhecido vira placar (e a URL é normalizada por replace em gravarUrl) */
function rotaDe(caminho) {
  try {
    const [path, busca = ""] = caminho.split("?");
    let m = path.match(/^\/b\/([^/]+)\/([^/]+)(?:\/([^/]+))?\/?$/);
    if (m) return { tipo: "b", cd: decodeURIComponent(m[1]), g: decodeURIComponent(m[2]), vista: vistaDe(m[3]) };
    m = path.match(/^\/c\/([^/]+)(?:\/([^/]+))?\/?$/);
    if (m) return { tipo: "c", cd: decodeURIComponent(m[1]), vista: vistaDe(m[2]) };
    if (/^\/simulador\/?$/.test(path)) {
      const p = new URLSearchParams(busca);
      const cd = (p.get("c") || "").trim(), uf = (p.get("uf") || "").trim().toUpperCase();
      return { tipo: "s", cd: /^\d{1,8}$/.test(cd) ? cd : "", uf: /^[A-Z]{2}$/.test(uf) ? uf : "" };
    }
  } catch (e) { /* caminho malformado: cai na home */ }
  return { tipo: "home" };
}

/* ---------------- lugar na página ----------------
   Cada entrada do histórico leva uma chave `k` no state; em memória, a chave guarda onde a pessoa estava naquela tela.
   Ao voltar ou avançar, a tela volta para o mesmo ponto, na mesma aba da lista (o navegador não faz isso sozinho:
   a tela é redesenhada por JS, por isso a restauração do navegador fica desligada). */
try { history.scrollRestoration = "manual"; } catch (e) { /* sem controle de restauração: segue */ }

const posicoes = new Map(); // k -> { y, aba, expandido }
const novaChave = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let chaveAtual = null;      // chave da entrada do histórico que está na tela
let congelado = false;      // a página subiu sozinha (navegação em curso, falha, "Nova consulta"): a rolagem não é mais o lugar da pessoa
let pendente = null;        // y restaurado à espera do mapa, que muda a altura da página quando chega

/* a pessoa mexeu na página: a rolagem volta a ser dela */
function soltarLugar() { congelado = false; pendente = null; }
["wheel", "touchmove", "keydown"].forEach((t) => addEventListener(t, soltarLugar, { passive: true }));

/* guarda onde a pessoa está na entrada atual; chamada no começo de toda navegação, antes de qualquer rolagem */
function salvarPosicao() {
  // na home (sem "com-resultado") não há lugar a guardar; "Nova consulta" já subiu ao topo (e salvou antes disso);
  // com a busca aberta a rolagem atual não diz nada da tela
  const naHome = !document.body.classList.contains("com-resultado");
  if (congelado || chaveAtual == null || naHome || document.body.classList.contains("busca-aberta")) return;
  if (raiz.querySelector(".carregando, .erro")) return;
  posicoes.set(chaveAtual, { y: window.scrollY, aba: estado.aba, expandido: estado.expandido });
}

/* Só o caminho decide se há entrada nova no histórico. A query (?lista=, ?local=) é da entrada: acompanha o caminho
   enquanto ele não muda (voltar/avançar, normalização) e é refeita por sincronizarQuery depois de cada render. */
function gravarUrl(url, modo, viaCep) {
  // URL com query própria (o simulador: ?c=, ?uf=) é comparada inteira e já leva a sua query
  const comQuery = url.includes("?");
  const mesmoCaminho = comQuery ? location.pathname + location.search === url : location.pathname === url;
  const empurra = modo === "push" && !mesmoCaminho;
  const destino = mesmoCaminho && modo !== "push" && !comQuery ? url + location.search : url;
  // no pop, history.state já é o da entrada de destino: sem chave ali, ela ganha uma nova (nunca a da origem)
  const doDestino = history.state && history.state.k;
  const k = empurra ? novaChave() : modo === "pop" ? (doDestino || novaChave()) : (doDestino || chaveAtual || novaChave());
  const estadoHist = { viaCep: !!viaCep, k };
  try {
    if (empurra) history.pushState(estadoHist, "", url);
    else if (modo === "replace" || modo === "push") history.replaceState(estadoHist, "", destino);
    else if (modo === "pop" && (!mesmoCaminho || !doDestino)) history.replaceState(estadoHist, "", destino);
  } catch (e) { /* history indisponível: segue sem mexer na URL */ }
  chaveAtual = k;
}

/* ?lista= (aba da lista, vista "bairros") e ?local= (onde colar, vista "lambes") só aparecem quando diferem do padrão.
   replaceState: mudar de aba ou de local não cria entrada no histórico. */
function sincronizarQuery() {
  // navegação em curso: a URL já pode ser a do destino (voltar/avançar) e a query é desta tela, não dele
  if (!estado.cidade || document.body.classList.contains("navegando")) return;
  let busca$ = "";
  if (estado.vista === "bairros" && estado.aba !== abaInicial(estado.cidade)) busca$ = "?lista=" + encodeURIComponent(estado.aba);
  else if (estado.vista === "lambes") {
    const l = estadoLocal(estado);
    if (l && l.atual !== l.padrao) busca$ = "?local=" + encodeURIComponent(l.atual);
  }
  if (busca$ === location.search) return;
  try { history.replaceState(history.state, "", location.pathname + busca$ + location.hash); } catch (e) { /* history indisponível: segue */ }
}

/* lê a query da entrada que está na URL para o estado; valor inválido é ignorado */
function lerQuery(pop = false) {
  const p = new URLSearchParams(location.search);
  if (estado.vista === "bairros") {
    const a = p.get("lista");
    if (CHAVES_ABAS.includes(a)) { if (a !== estado.aba) estado.expandido = false; estado.aba = a; }
  } else if (estado.vista === "lambes") escolherLocal(estado, p.get("local"), pop);
}

let nav = 0;
let ctrl = null;
function novaNavegacao() {
  if (ctrl) ctrl.abort();
  limparNavegando(); // a navegação anterior (que mantinha o resultado) acabou de ser cancelada: nada fica preso na faixa
  ctrl = new AbortController();
  return { id: ++nav, signal: ctrl.signal };
}

function aplicar({ cidade, bairro = null, aviso = "", viaCep = false, vista = "placar" }) {
  const cidadeMudou = !estado.cidade || estado.cidade.cd !== cidade.cd;
  const mudou = cidadeMudou || (estado.bairro && estado.bairro.g) !== (bairro && bairro.g);
  estado.cidade = cidade;
  estado.bairro = bairro;
  estado.aviso = aviso;
  estado.viaCep = viaCep;
  estado.vista = vista;
  if (mudou) estado.sel = null;
  // aba e "ver os outros" são da cidade: trocar de bairro dentro dela não os reinicia
  if (cidadeMudou) { estado.expandido = false; estado.aba = abaInicial(cidade); }
}

/* carregam a rota /c/… e a /b/…; devolvem o que mostrar, a vista e a URL canônica */
async function carregarCidade(r, signal) {
  const cidade = estado.cidade && estado.cidade.cd === r.cd
    ? estado.cidade : (await api.municipio(r.cd, { signal })).cidade;
  return { cidade, bairro: null, aviso: "", vista: r.vista, url: caminhoCidade(cidade.cd, r.vista) };
}

async function carregarBairro(r, signal) {
  const jaTenho = estado.cidade && estado.cidade.cd === r.cd;
  const [rc, rb] = await Promise.allSettled([
    jaTenho ? Promise.resolve({ cidade: estado.cidade }) : api.municipio(r.cd, { signal }),
    api.bairro(r.cd, r.g, { signal }),
  ]);
  if (rc.status === "rejected") throw rc.reason;
  const cidade = rc.value.cidade;
  if (rb.status === "fulfilled") {
    return { cidade, bairro: rb.value.bairro, aviso: "", vista: r.vista, url: caminhoBairro(cidade.cd, rb.value.bairro.g, r.vista) };
  }
  const err = rb.reason;
  if (err && err.tipo === "http" && (err.status === 404 || err.status === 400)) {
    // o aviso mora no placar da cidade: qualquer que fosse a vista pedida, cai nele
    return { cidade, bairro: null, aviso: "Não achei esse bairro na base — toque no mapa ou escolha na lista.", vista: "placar", url: caminhoCidade(cidade.cd) };
  }
  throw err;
}

let ultimaTentativa = null; // destino do último erro, para o "Tentar de novo"
/* aviso no topo do resultado que continua na tela quando a navegação falha (a tela anterior não é apagada) */
function avisarFalha(msg, tentar) {
  const antigo = raiz.querySelector(".aviso-nav");
  if (antigo) antigo.remove();
  raiz.insertAdjacentHTML("afterbegin",
    `<div class="aviso-nav" role="alert"><span class="etiqueta-erro">${esc(msg)}</span>` +
    `${tentar ? `<button type="button" class="btn" data-retry>Tentar de novo</button>` : ""}</div>`);
}

/* trocar de vista no mesmo lugar não busca nada: o estado carregado basta */
function mesmoLugar(r) {
  const e = estado;
  if (!e.cidade || e.cidade.cd !== r.cd || raiz.querySelector(".carregando, .erro")) return false;
  return r.tipo === "c" ? !e.bairro : !!e.bairro && e.bairro.g === r.g;
}

function trocarVista(r, { modo, viaCep, registro }) {
  const anterior = estado.vista;
  estado.vista = r.vista;
  if (modo === "pop") estado.viaCep = viaCep; // o state da entrada de destino é quem sabe como a pessoa chegou
  if (registro) { estado.aba = registro.aba; estado.expandido = registro.expandido; }
  gravarUrl(caminhoDaVista(), modo, estado.viaCep);
  lerQuery(modo === "pop");
  if (r.vista !== anterior) track("vista", { vista: r.vista, page_location: location.origin + location.pathname });
  mostrar(registro ? registro.y : 0);
}

const caminhoDaVista = () => (estado.bairro
  ? caminhoBairro(estado.cidade.cd, estado.bairro.g, estado.vista)
  : caminhoCidade(estado.cidade.cd, estado.vista));

/* As rotas. Sem `carregar`, a tela não espera dados e entra na hora: grava `url(r)` e se mostra (`mostrar(r, registro)`).
   Com `carregar(r, signal)`, a tela vem da API; `espera` é o que o "carregando" diz. */
const ROTAS = {
  home: { url: () => "/", mostrar: irParaHome },
  s: { url: caminhoSimulador, mostrar: mostrarSimulador },
  b: { carregar: carregarBairro, espera: "Colando o cartaz do bairro…" },
  c: { carregar: carregarCidade, espera: "Colando o mapeamento da cidade…" },
};

async function ir(caminho, { modo = "push", viaCep = false, registro = null } = {}) {
  const r = rotaDe(caminho);
  const rota = ROTAS[r.tipo];
  salvarPosicao(); // antes de qualquer rolagem: a entrada que está saindo guarda o lugar dela
  const { id, signal } = novaNavegacao();
  if (!rota.carregar) {
    gravarUrl(rota.url(r), modo, false);
    rota.mostrar(r, registro);
    return;
  }
  if (mesmoLugar(r)) { trocarVista(r, { modo, viaCep, registro }); return; }
  // já há um resultado na tela: ele fica até o novo estar pronto (nada de tela em branco entre um e outro);
  // o "carregando" vira um fio de tinta na faixa e a página sobe suave enquanto a resposta chega
  const manter = !!estado.cidade && !!raiz.firstElementChild && !raiz.querySelector(".carregando, .erro");
  let rolou = Promise.resolve();
  if (manter) {
    const velho = raiz.querySelector(".aviso-nav");
    if (velho) velho.remove(); // falha de uma tentativa anterior: já não vale
    document.body.classList.add("navegando");
    raiz.setAttribute("aria-busy", "true");
    if (!registro) { rolou = rolarAoTopo(); congelado = true; } // voltar/avançar a um lugar guardado: a página fica onde está até o destino chegar
  } else {
    mostrarCarregando(rota.espera);
  }
  try {
    const d = await rota.carregar(r, signal);
    if (id !== nav) return;
    if (manter) { await rolou; if (id !== nav) return; }
    aplicar({ ...d, viaCep });
    if (registro) { estado.aba = registro.aba; estado.expandido = registro.expandido; }
    gravarUrl(d.url, modo, viaCep);
    lerQuery(modo === "pop");
    mostrar(registro ? registro.y : 0);
  } catch (e) {
    if (id !== nav || (e && e.tipo === "cancelado")) return;
    const naoAchou = e && e.tipo === "http" && (e.status === 404 || e.status === 400);
    ultimaTentativa = { caminho, viaCep };
    const msg = naoAchou ? "Não encontrei essa página." : api.mensagemErro(e);
    if (manter && modo === "push") {
      // o resultado e a URL anteriores continuam valendo; a página já subiu ao topo, onde o aviso fica à vista
      limparNavegando();
      avisarFalha(msg, !naoAchou);
      return;
    }
    mostrarErro(msg, { tentar: !naoAchou });
  }
}

/* ---------------- consultas vindas da busca ---------------- */
async function consultarCep(cep8, modo = "push") {
  salvarPosicao();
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
  salvarPosicao();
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
  aoPerto: (d) => ir(caminhoBairro(d.cd, d.g), { modo: "push", viaCep: false }),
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
  salvarPosicao(); // vai subir ao topo: guarda o lugar antes
  congelado = true;
  corpo.classList.add("busca-aberta");
  $("#btnNova").setAttribute("aria-expanded", "true");
  window.scrollTo({ top: 0, behavior: "auto" });
  disparar(busca$, "abre", 400);
  busca.focar();
});

/* ---------------- delegação de eventos ---------------- */
function urlAbsoluta(caminho) { return location.origin + caminho; }

const TEXTO_SITE = "Leva Lula: põe o CEP e vê como foi Lula × Flávio Bolsonaro no seu bairro, a renda, a abstenção e o que fazer aí. Dado oficial do TSE e do IBGE.\n\nBora usar:";

/* Cada ponto de "mandar no zap" é uma entrada: (estado, botão) -> { texto, caminho } (o link da tela certa vai depois do texto).
   Devolver vazio cancela o envio (faltou o dado daquela tela). As do bairro só valem com um bairro na tela. */
const noBairro = (texto, vista) => (e, el) => {
  const t = e.bairro && texto(e, el);
  return t ? { texto: t, caminho: caminhoBairro(e.cidade.cd, e.bairro.g, vista) } : null;
};
/* o link vai para a vista de onde o texto saiu: o convite para agir abre em "agir" */
const ZAP = {
  bairro: noBairro(textoZapBairro),
  origem: noBairro(textoZapOrigem),
  mutirao: noBairro(textoZapMutirao, "agir"),
  local: noBairro((e, el) => textoZapLocal(e, el.dataset.local), "agir"),
  roteiro: noBairro((e, el) => {
    const t = textoDoPainel(el.closest("#roteiroPainel"), e);
    return t && `${t}\n\nTem mais roteiros aqui:`;
  }, "agir"),
  // as regras valem para qualquer lugar: na cidade o link vai para o "agir" da cidade
  regras: (e) => e.cidade && { texto: textoZapRegras(), caminho: e.bairro ? caminhoBairro(e.cidade.cd, e.bairro.g, "agir") : caminhoCidade(e.cidade.cd, "agir") },
  cidade: (e) => e.cidade && { texto: textoZapCidade(e.cidade), caminho: caminhoCidade(e.cidade.cd) },
  uniao: (e) => e.cidade && { texto: textoZapUniao(e.cidade), caminho: caminhoCidade(e.cidade.cd) },
  bairros: (e) => {
    const t = e.cidade && textoZapBairros(e);
    return t ? { texto: t, caminho: caminhoCidade(e.cidade.cd) } : null;
  },
  site: () => ({ texto: TEXTO_SITE, caminho: "/" }),
};

function mandarNoZap(tipo, el) {
  const z = ZAP[tipo] && ZAP[tipo](estado, el);
  if (!z) return;
  // o convite pro site não fala de lugar nenhum: não é contado no bairro que estava aberto por trás
  const c = tipo === "site" ? null : estado.cidade, b = c && estado.bairro;
  track("compartilhou_zap", { tipo, municipio: c ? c.nome : "", uf: c ? c.uf : "", bairro: b ? nomeBairro(b) : "" });
  abrirZap(z.texto + "\n" + urlAbsoluta(z.caminho));
}

/* "Compartilhar" da faixa: a tela atual, pelo menu do aparelho ou com o link copiado ("Link copiado" no botão por 2 s) */
const TELA = { b: "bairro", c: "cidade", s: "simulador", home: "home" };
let tempoAviso = null;
const AVISO_COPIADO = $("#btnCompartilhar .c-aviso").innerHTML;
const AVISO_FALHOU = '<span class="c-longo">Não copiou</span><span class="c-curto">Não deu</span>';
$("#btnCompartilhar").addEventListener("click", async (ev) => {
  const btn = ev.currentTarget;
  const tela = TELA[rotaDe(location.pathname + location.search).tipo];
  const z = tela === "bairro" ? ZAP.bairro(estado) : tela === "cidade" ? ZAP.cidade(estado) : ZAP.site();
  const via = await compartilharLink({ tela, texto: z ? z.texto : TEXTO_SITE });
  if (via === "share" || via === "") return;
  btn.querySelector(".c-aviso").innerHTML = via === "copia" ? AVISO_COPIADO : AVISO_FALHOU;
  $("#avisoLink").textContent = via === "copia" ? "Link copiado" : "Não deu pra copiar o link";
  btn.classList.add("avisando");
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => { btn.classList.remove("avisando"); $("#avisoLink").textContent = ""; }, 2000);
});

/* do placar para o roteiro: troca para a vista "agir" do mesmo bairro e abre o roteiro do grupo clicado */
async function irAoRoteiro(id, nome) {
  await ir(caminhoBairro(estado.cidade.cd, estado.bairro.g, "agir"), { modo: "push" });
  if (document.body.dataset.vista === "agir") abrirRoteiro(raiz, estado, id, nome, { rolar: true });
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

  // uma linha de "De onde pode vir o voto" (placar) abre o roteiro daquele grupo, que mora na vista "agir"
  const orig = t.closest(".orig-linha[data-roteiro]");
  if (orig && estado.bairro && !raiz.querySelector("#roteiro")) {
    ev.preventDefault();
    irAoRoteiro(orig.dataset.roteiro, orig.dataset.nome);
    return;
  }

  const anc = t.closest("[data-ancora]");
  if (anc) {
    ev.preventDefault();
    const alvo = document.getElementById(anc.dataset.ancora);
    if (alvo) {
      // alvo que é só um <details> fechado (o critério do ranking): abre antes de rolar e leva o foco ao summary
      const det = alvo.children.length === 1 && alvo.firstElementChild.tagName === "DETAILS" ? alvo.firstElementChild : null;
      const abriu = !!det && !det.open;
      if (abriu) det.open = true;
      alvo.scrollIntoView({ behavior: podeAnimar() ? "smooth" : "auto", block: "start" });
      const foco = abriu ? det.querySelector("summary") : alvo.querySelector("h1, h2");
      if (foco) foco.focus({ preventScroll: true });
    }
    return;
  }

  const zap = t.closest("[data-zap]");
  if (zap) { disparar(zap, "bateu", 200); mandarNoZap(zap.dataset.zap, zap); return; }

  const lambe = t.closest("[data-lambe]");
  if (lambe) {
    if (lambe.classList.contains("btn")) disparar(lambe, "bateu", 200);
    acionarLambe(lambe, estado, raiz);
    sincronizarQuery(); // trocar o "onde colar" atualiza ?local= (sem criar entrada no histórico)
    return;
  }

  const aba = t.closest("[data-aba]");
  if (aba && estado.cidade) {
    estado.aba = aba.dataset.aba; estado.expandido = false;
    trocarCorpoLista(`#aba-${estado.aba}`, { entrada: true });
    sincronizarQuery(); // ?lista= só quando a aba não é a padrão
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

ligarLocais(raiz);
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
  sincronizarQuery();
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
  const k = history.state && history.state.k;
  ir(location.pathname + location.search, { modo: "pop", viaCep: !!(history.state && history.state.viaCep), registro: (k && posicoes.get(k)) || null });
});

/* ---------------- carga inicial ---------------- */
async function iniciar() {
  // a entrada da carga inicial também ganha chave (o state existente, de um recarregamento, é preservado)
  const st = history.state && typeof history.state === "object" ? history.state : {};
  chaveAtual = st.k || novaChave();
  if (!st.k) { try { history.replaceState({ ...st, k: chaveAtual }, "", location.href); } catch (e) { /* sem history: segue */ } }
  const r = rotaDe(location.pathname + location.search);
  if (r.tipo !== "home") { ir(location.pathname + location.search, { modo: "pop" }); return; }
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
  novidadesNaHome();
}
iniciar();
