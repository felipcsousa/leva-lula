/* Telas da cidade: lista de alvos ("Onde Lula vira a cidade"), "Quem mora aqui" e "O governo Lula na sua cidade". */
import { B, esc, fmt, pct, pts, fmtMi, invLula, mesRef, plural, caminhoBairro, nomeBairro, nomeFuncao, positivo, fichaTse, caminhoSimulador, semTags, TIPO_ROTULO } from "./formato.js";
import { htmlPlacar, htmlBarra } from "./bairro.js";

export const POR_VEZ = 8;

/* ---------- dados das abas ---------- */
const cache = new WeakMap();
function indice(c) {
  let i = cache.get(c);
  if (!i) {
    const porG = new Map(c.bairros.map((b) => [b.g, b]));
    const doAlvo = (gs) => (gs || []).map((g) => porG.get(g)).filter(Boolean);
    const todos = [...c.bairros].sort((a, b) => nomeBairro(a).localeCompare(nomeBairro(b), "pt-BR"));
    i = { virar: doAlvo(c.alvos && c.alvos.virar), urna: doAlvo(c.alvos && c.alvos.urna), perdemos: doAlvo(c.alvos && c.alvos.perdemos), todos };
    cache.set(c, i);
  }
  return i;
}
export const itensDaAba = (c, aba) => indice(c)[aba] || [];

export function abaInicial(c) {
  const i = indice(c);
  if (i.virar.length) return "virar";
  if (i.urna.length) return "urna";
  return "todos";
}

const ABAS = [
  ["virar", "Lula vira"],
  ["urna", "Levar à urna"],
  ["perdemos", "Perdemos"],
  ["todos", "Todos"],
];

const DICA = {
  virar: `Bairros populares onde ${B} ganhou e Lula pode passar à frente — do mais fácil ao mais difícil.`,
  urna: "Bairros do Lula com abstenção acima da média — quem faltou aqui provavelmente vota nele.",
  perdemos: "Bairros onde Lula tinha mais voto em 2022 do que agora, fora os de renda alta. Quem já votou nele uma vez é a conversa mais fácil de retomar.",
  todos: "Todos os bairros da cidade, em ordem alfabética.",
};

function vazio(aba, c) {
  if (aba === "virar") {
    return `Nenhum bairro popular onde ${B} tenha ganho — aqui a disputa não é bairro a bairro: o que decide é levar quem está em casa à urna.`;
  }
  if (aba === "urna") return "Nenhum bairro do Lula com abstenção muito acima da média.";
  if (aba === "perdemos") return "Nenhum bairro com queda relevante desde 2022.";
  return `Não há bairros com dados em ${c.nome}.`;
}

/* ---------- linha de edital ---------- */
function metrica(b, aba) {
  if (aba === "perdemos") {
    const q = b.queda;
    if (q == null) return "sem dado de 2022";
    if (q < 0) return `Lula subiu <b>${pts(q)} pts</b> desde 2022`;
    if (q < 3) return "sem queda relevante desde 2022"; // linha do bairro aberto que não é da aba
    return `−<b>${pts(q)} pts</b>${b.perdidos != null ? ` · cerca de <b>${plural(b.perdidos, "voto", "votos")}</b>` : ""}${b.faixa === "ALTA" ? " · renda alta" : ""}`;
  }
  if (b.tipo === "sem_dado" || b.p_lula == null) return "sem dado";
  if (aba === "virar") return `dif. <b>${plural(Math.abs((b.lula || 0) - (b.flavio || 0)), "voto", "votos")}</b>`;
  if (aba === "urna") return `<b>${pct(b.p_abst)}</b> faltaram${b.abst != null ? ` · ${plural(b.abst, "pessoa", "pessoas")}` : ""}`;
  return `<b>${pct(b.p_lula)}</b> × ${pct(b.p_flavio)}`;
}

/* segunda linha da linha da lista: renda e eleitores aptos (o que for nulo some) */
function subLinha(b) {
  const p = [];
  if (b.renda) p.push(`R$ ${fmt(b.renda)}`);
  if (b.aptos) p.push(`${fmt(b.aptos)} aptos`);
  return p.length ? `<span class="al-sub">${p.join(" · ")}</span>` : "";
}

function htmlLinha(e, b, aba) {
  const cd = e.cidade.cd;
  const aberto = !!(e.bairro && e.bairro.g === b.g);
  const temBarra = b.p_lula != null && b.p_flavio != null;
  return `<li class="alvo${aberto ? " aberto" : ""}">
    <a href="${caminhoBairro(cd, b.g)}" data-nav${aberto ? ' aria-current="page"' : ""}>
      <span class="al-nome">${esc(nomeBairro(b))}${aba === "todos" ? ` <span class="selo-tipo t-${esc(b.tipo)}">${esc(TIPO_ROTULO[b.tipo] || "")}</span>` : ""}${aberto ? ' <span class="ficha mini">você está aqui</span>' : ""}</span>
      <span class="al-met">${metrica(b, aba)}</span>
      ${subLinha(b)}
      ${temBarra ? htmlBarra(b, "mini") : ""}
    </a>
  </li>`;
}

/* abas + lista; é a parte que se troca sem refazer a tela inteira */
export function htmlListaCorpo(e) {
  const c = e.cidade, aba = e.aba;
  const i = indice(c);
  const itens = i[aba];
  const aberto = e.bairro ? e.bairro.g : null;

  let visiveis, escondidos;
  if (e.expandido) { visiveis = itens; escondidos = 0; }
  else {
    visiveis = itens.filter((b, n) => n < POR_VEZ || b.g === aberto);
    escondidos = itens.length - visiveis.length;
  }
  // o bairro aberto nunca fica escondido: se não é da aba, aparece marcado no topo
  const extra = e.bairro && !itens.some((b) => b.g === aberto) && e.bairro.p_lula != null ? e.bairro : null;

  const abas = ABAS.map(([k, rot]) =>
    `<button type="button" role="tab" id="aba-${k}" class="aba" data-aba="${k}" aria-selected="${k === aba}" aria-controls="painelAlvos" tabindex="${k === aba ? 0 : -1}">${rot} <span class="aba-n">${fmt(i[k].length)}</span></button>`).join("");

  const lista = itens.length || extra
    ? `<ol class="alvos-lista">${extra ? htmlLinha(e, extra, aba) : ""}${visiveis.map((b) => htmlLinha(e, b, aba)).join("")}</ol>`
    : `<p class="vazio">${esc(vazio(aba, c))}</p>`;

  return `<div class="abas" role="tablist" aria-label="Quais bairros mostrar">${abas}</div>
    <div id="painelAlvos" role="tabpanel" aria-labelledby="aba-${aba}">
      <p class="dica">${esc(DICA[aba])} <a href="#criterio" data-ancora="criterio">Por que essa ordem?</a></p>
      ${lista}
      ${escondidos > 0 ? `<button type="button" class="mais" data-mais>ver os outros ${fmt(escondidos)}</button>` : ""}
      ${itens.length ? `<div class="botoes"><button type="button" class="btn tinta" data-zap="bairros">Mandar essa lista no zap</button></div>` : ""}
    </div>`;
}

/* nota discreta quando o IBGE não delimita bairros e a divisão é por distrito/subdistrito (Brasília, que já
   tinha essa divisão sem aviso, fica de fora) */
function htmlNotaUnidade(c) {
  if (!c.unidade || c.unidade === "bairro" || c.uf === "DF") return "";
  const reais = (c.bairros || []).filter((b) => b.g !== "RURAL" && b.g !== "SEMBAIRRO").length;
  if (reais < 2) return ""; // um grupo só não é divisão: a nota não informaria nada
  return `<p class="aviso-mun nota-unidade">O IBGE não delimita bairros em ${esc(c.nome)}: aqui a divisão é por ${esc(c.unidade)}.</p>`;
}

export function htmlLista(e) {
  const c = e.cidade, r = c.resumo;
  return `
  <section class="cartaz alvos rasgo-baixo torto-a" id="cartaz-bairros" data-indice="Bairros" aria-labelledby="alvosT">
    <h2 id="alvosT" tabindex="-1">Onde Lula vira a cidade</h2>
    <div class="placar-bloco menor">${htmlPlacar(r, { pequeno: true })}</div>
    <p class="aviso-mun">Cidade inteira: Lula <b>${pct(r.p_lula)}</b> × ${B} <b>${pct(r.p_flavio)}</b>${r.p_abst != null ? ` · abstenção ${pct(r.p_abst)} (${plural(r.abst, "eleitor", "eleitores")} em casa)` : ""}</p>
    ${htmlNotaUnidade(c)}
    <div id="alvosCorpo">${htmlListaCorpo(e)}</div>
    <p class="proc">${fichaTse(2026)} <span class="ficha">Fonte: IBGE · Censo 2022</span></p>
    <div class="botoes sim-link"><a class="btn tinta" href="${caminhoSimulador({ cd: c.cd })}" data-nav>E se a gente virar aqui?</a></div>
  </section>`;
}

/* Os números do perfil: `n` lê o valor em c.social, `rotulo` diz o que ele conta, `ref` dá o mês da base (se tiver) e
   `fonte` é a chave em social.fontes; `padrao` vale quando a API não manda aquela fonte (ela pode mandar só parte). */
const SOCIAL = [
  { k: "idosos", n: (s) => s.pop_60, rotulo: () => "pessoas com 60 anos ou mais", fonte: "pop_60", padrao: "IBGE · Censo 2022" },
  {
    k: "bf", n: (s) => s.bf && s.bf.familias, ref: (s) => s.bf.ref, fonte: "bolsa_familia", padrao: "MDS · SAGI/MiSocial",
    rotulo: (n) => (n === 1 ? "família no Bolsa Família" : "famílias no Bolsa Família"),
  },
  {
    k: "bpc", n: (s) => s.bpc && s.bpc.total, ref: (s) => s.bpc.ref, fonte: "bpc", padrao: "MDS · SAGI/MiSocial",
    rotulo: () => "pessoas no BPC (idosos e pessoas com deficiência)",
  },
  {
    k: "sm", n: (s) => s.trab_1sm && s.trab_1sm.ate_1sm, fonte: "trab_1sm", padrao: "IBGE · Censo 2022",
    rotulo: (_, s) => `trabalhadores ganham até 1 salário mínimo${positivo(s.trab_1sm.ocupados) ? ` (de ${fmt(s.trab_1sm.ocupados)} que trabalham)` : ""}`,
  },
];

/* ---------- Quem mora aqui ----------
   Perfil social da cidade inteira (c.social): só números absolutos, cada um com a sua fonte; o que não veio some,
   e sem nenhum número o cartaz inteiro some. A linha de uso só sugere assunto de conversa, não afirma nada da cidade. */
export function htmlSocial(e) {
  const c = e.cidade, s = c.social;
  if (!s) return "";
  const itens = SOCIAL.filter((x) => positivo(x.n(s))).map((x) => {
    const n = x.n(s), mes = x.ref ? mesRef(x.ref(s)) : "";
    return { k: x.k, v: fmt(n), l: x.rotulo(n, s), f: ((s.fontes && s.fontes[x.fonte]) || x.padrao) + (mes ? ` · ${mes}` : "") };
  });
  if (!itens.length) return "";

  const tem = (k) => itens.some((i) => i.k === k);
  const usos = [
    tem("idosos") ? "aposentadoria e saúde com quem tem 60 anos ou mais" : "",
    tem("bf") || tem("bpc") ? "benefício com quem recebe Bolsa Família ou BPC" : "",
    tem("sm") ? "salário e emprego com quem ganha até 1 salário mínimo" : "",
  ].filter(Boolean);
  const uso = usos.length ? `<p class="nota-pt social-uso"><b>Pra que serve:</b> escolher o assunto da conversa — ${usos.join("; ")}.</p>` : "";

  const caixas = itens.map((i, n) =>
    `<div class="n${itens.length % 2 && n === itens.length - 1 ? " largo" : ""}"><div class="v">${i.v}</div><div class="l">${esc(i.l)}</div><span class="ficha">Fonte: ${esc(i.f)}</span></div>`).join("");
  return `
  <section class="cartaz social rasgo-baixo torto-b" id="cartaz-social" data-indice="Quem mora" aria-labelledby="socialT">
    <h2 id="socialT" tabindex="-1">Quem mora aqui</h2>
    <p class="sub">Números da cidade inteira (${esc(c.nome)}), não de um bairro só.</p>
    <div class="numeros meia-tom">${caixas}</div>
    ${uso}
  </section>`;
}

/* ---------- O governo Lula na sua cidade ---------- */
const ehDoPT = (a) => a.startsWith("Emendas de autoria do PT");

function totais(feitos) {
  const e = feitos.emendas || {}, i = feitos.investimentos || {}, pt = feitos.emendas_pt || {};
  return { inv: i.total_2022_2026 || 0, em: e.total_2022_2026 || 0, pt: pt.total_2022_2026 || 0 };
}

export function temFeitos(feitos) {
  if (!feitos) return false;
  const t = totais(feitos);
  return t.inv > 0 || t.em > 0 || !!(feitos.argumentos && feitos.argumentos.length);
}

export function htmlFeitos(e) {
  const c = e.cidade, feitos = c.feitos;
  if (!temFeitos(feitos)) return "";
  const t = totais(feitos);
  const periodo = feitos.periodo || "2022–2026";
  const inv = feitos.investimentos || {};
  const origem = feitos.origem_argumentos === "llm"
    ? "Argumentos preparados para a sua cidade:"
    : "Argumentos com os números oficiais da cidade:";

  const funcoes = Object.entries(inv.top_funcoes || {}).slice(0, 2)
    .map(([f, v]) => `${nomeFuncao(f)} (${fmtMi(v)})`).join(" e ");
  const il = invLula(feitos);
  const anos = Object.entries(inv.por_ano || {}).filter(([a, v]) => v > 0 && (!il || Number(a) >= 2023));
  const porAno = anos.length > 1 ? " · " + anos.map(([a, v]) => `${esc(a)}: ${fmtMi(v)}`).join(" · ") : "";

  const args = (feitos.argumentos || []).filter((a) => !ehDoPT(a));
  const linha = (a) => `<li>${esc(a)}</li>`;

  const numeros = [
    t.inv > 0 ? `<div class="n largo"><div class="v">${fmtMi(il ? il.v : t.inv)}</div><div class="l">${il ? `investidos pelo governo Lula na cidade (${esc(il.rot)})` : "investimentos do governo federal na cidade"}${porAno}</div></div>` : "",
    funcoes ? `<div class="n largo"><div class="l">onde mais entrou: <b>${esc(funcoes)}</b></div></div>` : "",
    t.em > 0 ? `<div class="n"><div class="v">${fmtMi(t.em)}</div><div class="l">emendas parlamentares pagas</div><span class="ficha">STN · Tesouro</span></div>` : "",
    t.pt > 0 ? `<div class="n lula"><div class="v">${fmtMi(t.pt)}</div><div class="l">de autoria do PT</div><span class="ficha">partido do autor · Portal da Transparência</span></div>` : "",
  ].join("");

  return `
  <section class="cartaz feitos rasgo-topo rasgo-baixo torto-b" id="cartaz-governo" data-indice="Governo" aria-labelledby="feitosT">
    <h2 id="feitosT" tabindex="-1">O governo Lula na sua cidade</h2>
    <p class="sub">O que o governo federal mandou pra cá — números oficiais do Tesouro Nacional.</p>
    <div class="numeros meia-tom">${numeros}</div>
    ${t.pt > 0 ? `<p class="nota-pt">As emendas do PT viraram ${fmtMi(t.pt)} aqui — dinheiro que vira obra, posto de saúde e merenda.</p>` : ""}
    ${args.length ? `
    <h3>Na conversa — leve na boca e no zap</h3>
    <p class="sub">${esc(origem)}</p>
    <ul class="acoes conversa">${args.slice(0, 3).map(linha).join("")}</ul>
    ${args.length > 3 ? `<details class="mais-args"><summary>mais ${args.length - 3 === 1 ? "1 argumento" : fmt(args.length - 3) + " argumentos"}</summary><ul class="acoes conversa">${args.slice(3).map(linha).join("")}</ul></details>` : ""}` : ""}
    <p class="proc"><span class="ficha">Fonte: Tesouro Transparente / STN · ${esc(periodo)}</span>${t.pt > 0 ? `<span class="ficha">Partido do autor: Portal da Transparência</span>` : ""}</p>
    <div class="botoes"><button type="button" class="btn tinta" data-zap="uniao">Mandar no zap</button></div>
  </section>`;
}

/* ---------- textos do "Mandar no zap" ---------- */
export function textoZapCidade(c) {
  const r = c.resumo;
  const v = c.alvos && c.alvos.virar ? c.alvos.virar.length : 0;
  return `${c.nome}-${c.uf}: Lula ${pct(r.p_lula)} × ${B} ${pct(r.p_flavio)} nos votos válidos` +
    (r.p_abst != null ? ` · abstenção ${pct(r.p_abst)}` : "") +
    (v ? ` · ${plural(v, "bairro", "bairros")} onde Lula pode virar` : "") +
    ".\n\nConfira o seu bairro:";
}

/* os primeiros bairros da aba aberta, na ordem da lista (com a mesma métrica; a aba "Todos" é alfabética, sem métrica) */
const BAIRROS_NO_ZAP = 5;
const CHAMADA = {
  virar: `Onde Lula pode virar em {c} (bairros onde ${B} ganhou)`,
  urna: "Onde levar o povo à urna em {c} (abstenção acima da média)",
  perdemos: "Onde Lula perdeu voto desde 2022 em {c}",
  todos: "Bairros de {c}, em ordem alfabética",
};
export function textoZapBairros(e) {
  const c = e.cidade, itens = itensDaAba(c, e.aba).slice(0, BAIRROS_NO_ZAP);
  if (!itens.length) return "";
  const linhas = itens.map((b, i) => `${i + 1}. ${nomeBairro(b)}${e.aba === "todos" ? "" : ` · ${semTags(metrica(b, e.aba))}`}`);
  return `${CHAMADA[e.aba].replace("{c}", `${c.nome}-${c.uf}`)}:\n${linhas.join("\n")}\n\nA lista completa:`;
}

export function textoZapUniao(c) {
  const f = c.feitos;
  if (!f) return textoZapCidade(c);
  const t = totais(f);
  const primeiro = (f.argumentos || []).find((a) => !ehDoPT(a)) || "";
  const il = invLula(f);
  // só entra o número que a tela mostra (o quadro esconde investimento e emenda zerados)
  const inv = il ? `o governo Lula investiu ${fmtMi(il.v)} (${il.rot})` : t.inv > 0 ? `o governo federal investiu ${fmtMi(t.inv)}` : "";
  const em = t.em > 0 ? `chegaram ${fmtMi(t.em)} em emendas parlamentares` + (t.pt > 0 ? ` — ${fmtMi(t.pt)} delas de autoria do PT` : "") : "";
  const dinheiro = [inv, em].filter(Boolean).join(" e ");
  if (!dinheiro && !primeiro) return textoZapCidade(c);
  return `Na sua cidade (${c.nome}-${c.uf})${dinheiro ? `, ${dinheiro}. ` : ": "}${primeiro}`.trimEnd() + "\n\nConfira:";
}
