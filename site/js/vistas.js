/* Vistas: as quatro abas (placar, agir, lambes, bairros) iguais na cidade e no bairro.
   Duas partes: (1) o conteúdo de cada vista (estado -> HTML, só a vista atual vai para o DOM) e
   (2) a navegação — as abas e o bloco de contexto (trilha no celular, trilho lateral no desktop) —,
   que é um DOM único restilizado por CSS. */
import { esc, pct, nomeBairro, caminhoBairro, caminhoCidade, TIPO_ROTULO } from "./formato.js";
import { htmlManchete, htmlOQueFazer } from "./bairro.js";
import { htmlOrigem } from "./origem.js";
import { htmlLocais } from "./locais.js";
import { htmlRegras } from "./regras.js";
import { htmlRoteiro } from "./roteiro.js";
import { htmlLista, htmlFeitos, htmlSocial, itensDaAba } from "./cidade.js";
import { htmlMapa } from "./mapa.js";
import { htmlLambes } from "./lambe.js";

export const VISTAS = [
  ["placar", "Placar"],
  ["agir", "Agir"],
  ["lambes", "Lambes"],
  ["bairros", "Bairros"],
];
const SUFIXOS = new Set(["agir", "lambes", "bairros"]);

/* sufixo da URL -> vista; qualquer coisa desconhecida (ou "placar") cai no placar */
export const vistaDe = (sufixo) => (SUFIXOS.has(sufixo) ? sufixo : "placar");

/* prefixo do <title> por vista; o placar fica sem */
export const PREFIXO_TITULO = { agir: "O que fazer", lambes: "Lambes", bairros: "Bairros" };

const caminho = (e, vista) => (e.bairro ? caminhoBairro(e.cidade.cd, e.bairro.g, vista) : caminhoCidade(e.cidade.cd, vista));

/* "Lula 34% × Flávio 58%" (vazio quando o lugar não tem número) */
function textoPlacar(r) {
  if (!r || r.p_lula == null || r.p_flavio == null) return "";
  return `Lula <b class="lula">${pct(r.p_lula)}</b> × Flávio <b>${pct(r.p_flavio)}</b>`;
}

/* ---------------- conteúdo ---------------- */

/* tira de contexto no topo das vistas que não são o placar: é o h1 da vista (foco ao trocar) */
function htmlTira(e) {
  const c = e.cidade, b = e.bairro;
  const placar = textoPlacar(b || c.resumo);
  const lugar = b
    ? `<span class="tira-lugar"><a href="${esc(caminhoCidade(c.cd))}" data-nav aria-label="${esc("Ver a cidade inteira: " + c.nome)}">${esc(c.nome)}</a> — ${esc(c.uf)}</span>`
    : "";
  return `<h1 class="cartaz tira rasgo-topo torto-b" id="titulo" tabindex="-1">${lugar}<span class="tira-nome">${esc(b ? nomeBairro(b) : c.nome)}</span>${placar ? `<span class="tira-placar">${placar}</span>` : ""}</h1>`;
}

/* links grandes para as outras vistas, no fim de cada vista: a ordem segue as abas a partir da atual, e a primeira
   (o passo seguinte) vai em vermelho. Vista sem conteúdo não entra. No desktop o trilho já faz esse papel fora do placar. */
function htmlProximos(e) {
  const b = e.bairro;
  const textos = {
    placar: ["Ver o placar", "Resultado e tendência daqui"],
    agir: ["O que fazer aqui", b ? "Ações, locais, regras e roteiro de conversa" : "O plano é por bairro, e as regras do jogo"],
    lambes: ["Lambes pra colar", "Cartazes em A4 e stories"],
    bairros: [b ? "Trocar de bairro" : "Ver os bairros", "Lista e mapa da cidade"],
  };
  const ordem = VISTAS.map(([v]) => v);
  const i = ordem.indexOf(e.vista);
  const itens = [...ordem.slice(i + 1), ...ordem.slice(0, i)]
    .filter((v) => v === "placar" || v === "bairros" || (v === "agir" ? htmlAgir(e) : htmlLambes(e)));
  if (!itens.length) return "";
  return `
  <section class="cartaz proximos${e.vista === "placar" ? "" : " fim"} rasgo-baixo torto-b" aria-labelledby="proximosT">
    <h2 id="proximosT">Próximos passos</h2>
    <ul class="prox-lista">${itens.map((v, n) =>
      `<li><a class="btn${n ? " tinta" : ""} proximo" href="${esc(caminho(e, v))}" data-nav><b>${textos[v][0]}</b><small>${textos[v][1]}</small></a></li>`).join("")}</ul>
  </section>`;
}

/* agir na cidade: o plano é por bairro — até 3 bairros para começar (os de "virar"; sem eles, os de "urna") */
function htmlPlano(e) {
  const c = e.cidade;
  const virar = itensDaAba(c, "virar");
  const base = (virar.length ? virar : itensDaAba(c, "urna")).slice(0, 3);
  if (!base.length) return "";
  const frase = virar.length ? "onde Lula pode virar" : "onde dá pra levar mais gente à urna";
  return `
  <section class="cartaz plano rasgo-topo torto-a" id="plano" aria-labelledby="planoT">
    <h2 id="planoT" tabindex="-1">O plano é por bairro</h2>
    <p class="texto-diag">Conversa de rua rende mais quando tem endereço certo. Comece por estes, ${frase}: cada um tem as ações e o roteiro de conversa.</p>
    <ul class="prox-lista">${base.map((b) =>
      `<li><a class="btn tinta proximo" href="${esc(caminhoBairro(c.cd, b.g, "agir"))}" data-nav><b>${esc(nomeBairro(b))}</b><small>${esc(TIPO_ROTULO[b.tipo] || "")}</small></a></li>`).join("")}</ul>
  </section>`;
}

function htmlAgir(e) {
  const feitos = htmlFeitos(e);
  // as regras do jogo não dependem do lugar: valem na cidade e no bairro
  if (!e.bairro) return htmlPlano(e) + htmlRegras() + feitos;
  // coluna 1: o que fazer, onde buscar (locais de votação) e as regras; coluna 2: o roteiro de conversa
  const col = htmlOQueFazer(e) + htmlLocais(e) + htmlRegras(), roteiro = htmlRoteiro(e);
  // lado a lado só quando há os dois: com um só, a coluna vazia deixaria um buraco
  return (col && roteiro ? `<div class="agir-grade"><div class="agir-col">${col}</div>${roteiro}</div>` : col + roteiro) + feitos;
}

function htmlBairros(e) {
  const lista = htmlLista(e);
  // lista à esquerda e mapa à direita (colado ao rolar) no desktop; no celular, um depois do outro; "Quem mora" fecha, em largura total
  return (e.cidade.tem_mapa ? `<div class="bairros-grade com-mapa">${lista}${htmlMapa(e)}</div>` : lista) + htmlSocial(e);
}

const VAZIO = {
  agir: ["Nada pra fazer aqui ainda", "Ainda não há dado suficiente pra montar um plano deste lugar."],
  lambes: ["Sem lambe pra esta tela", "Não há lambe-lambe pra gerar com os dados deste lugar."],
  bairros: ["Sem bairros pra mostrar", "Não há bairros com dados nesta cidade."],
};

/* vista sem conteúdo: cartaz curto com o caminho de volta ao placar; a aba continua visível */
function htmlVazio(e, vista) {
  const [t, p] = VAZIO[vista] || VAZIO.agir;
  return `
  <section class="cartaz sem-conteudo rasgo-topo torto-a" aria-labelledby="vazioT">
    <h2 id="vazioT">${t}</h2>
    <p class="texto-diag">${p}</p>
    <div class="botoes"><a class="btn tinta" href="${esc(caminho(e, "placar"))}" data-nav>Voltar ao placar</a></div>
  </section>`;
}

/* tudo o que entra em #resultado para a vista atual; cada vista tem um único h1#titulo */
export function htmlVista(e) {
  const v = e.vista;
  // no bairro, "De onde pode vir o voto" vem logo depois do placar
  if (v === "placar") return htmlManchete(e) + (e.bairro ? htmlOrigem(e) : "") + htmlProximos(e);
  const corpo = v === "agir" ? htmlAgir(e) : v === "lambes" ? htmlLambes(e) : htmlBairros(e);
  return htmlTira(e) + (corpo || htmlVazio(e, v)) + htmlProximos(e);
}

/* ---------------- navegação (abas + contexto) ---------------- */
const abas = document.getElementById("vistas");
const ctx = document.getElementById("contexto");

/* celular: só a trilha ("Cidade/UF" ou "‹ Cidade"); desktop: cidade, bairro em destaque e placar resumido */
function htmlContexto(e) {
  const c = e.cidade, b = e.bairro;
  const placar = textoPlacar(b || c.resumo);
  const cidade = b
    ? `<a class="ctx-cidade" href="${esc(caminhoCidade(c.cd))}" data-nav><span aria-hidden="true">‹ </span>${esc(c.nome)}<span class="ctx-uf">/${esc(c.uf)}</span></a>`
    : `<p class="ctx-cidade">${esc(c.nome)}/${esc(c.uf)}</p>`;
  return cidade + (b ? `<p class="ctx-nome">${esc(nomeBairro(b))}</p>` : "") + (placar ? `<p class="ctx-placar">${placar}</p>` : "");
}

/* (re)monta as abas e o contexto do lugar que está na tela */
export function montarVistas(e) {
  if (!abas || !ctx) return;
  abas.innerHTML = VISTAS.map(([v, rot], n) =>
    `<a href="${esc(caminho(e, v))}" data-nav${v === e.vista ? ' aria-current="page"' : ""}><span class="v-n" aria-hidden="true">${n + 1}</span>${rot}</a>`).join("");
  ctx.innerHTML = htmlContexto(e);
  ctx.dataset.nivel = e.bairro ? "bairro" : "cidade";
  abas.hidden = false;
  ctx.hidden = false;
  document.body.classList.add("com-vistas");
}

/* home, carregando e erro: sem abas */
export function limparVistas() {
  document.body.classList.remove("com-vistas");
  if (abas) { abas.hidden = true; abas.innerHTML = ""; }
  if (ctx) { ctx.hidden = true; ctx.innerHTML = ""; }
}
