/* Telas do bairro: cartaz-manchete (placar), "O que fazer aqui" (checklist) e o placar compartilhado com a cidade.
   A ordem dos cartazes (com "De onde pode vir o voto", "Por onde começar" e "Regras do jogo") é de main.js.
   Funções puras: estado -> string HTML. */
import { B, esc, fmt, pct, plural, lider, nomeBairro, caminhoCidade, fichaTse, semTags, TIPO_ROTULO } from "./formato.js";
import { linhasOrigem } from "./origem.js";

const parte = (x) => Math.max(0, Math.min(100, Number(x) || 0));

/* Barra única e grossa: Lula entra pela esquerda, Flávio pela direita; o meio em papel é o resto dos válidos. */
export function htmlBarra(r, extra = "") {
  let l = parte(r.p_lula), f = parte(r.p_flavio);
  if (l + f > 100) { const k = 100 / (l + f); l *= k; f *= k; }
  const outros = Math.max(0, 100 - l - f);
  return `<div class="barra ${extra}" role="img" aria-label="Lula ${pct(r.p_lula)}, ${B} ${pct(r.p_flavio)}, outros ${pct(outros)} dos votos válidos">` +
    `<i class="b-lula" style="width:${l.toFixed(2)}%"></i><i class="b-flavio" style="width:${f.toFixed(2)}%"></i></div>`;
}

/* Os dois percentuais frente a frente. `r` precisa de p_lula e p_flavio. */
export function htmlPlacar(r, { pequeno = false } = {}) {
  const ld = lider(r);
  return `<div class="placar${pequeno ? " pequeno" : ""}">
      <p class="pl-lado lula${ld === "lula" ? " na-frente" : ""}"><span class="pl-num" aria-hidden="true">${pct(r.p_lula)}</span><span class="pl-nome">Lula</span></p>
      <span class="pl-x" aria-hidden="true">×</span>
      <p class="pl-lado flavio${ld === "flavio" ? " na-frente" : ""}"><span class="pl-num" aria-hidden="true">${pct(r.p_flavio)}</span><span class="pl-nome">${B}</span></p>
    </div>
    ${htmlBarra(r)}`;
}

/* ---------- frases-chave ---------- */
function fraseBairro(b) {
  if (b.tipo === "sem_dado" || b.p_lula == null || b.p_flavio == null) {
    return "Aqui não há local de votação mapeado: sem número, e a gente não inventa um.";
  }
  const d = b.diag || {};
  const dif = d.dif_votos != null ? d.dif_votos : Math.abs((b.lula || 0) - (b.flavio || 0));
  const ld = lider(b);
  if (ld === "flavio") {
    const v = d.virada_votos;
    return `Flávio na frente por <b>${plural(dif, "voto", "votos")}</b>.` +
      (v != null ? ` Se <b>${plural(v, "pessoa", "pessoas")}</b> ${v === 1 ? "trocar" : "trocarem"} o voto para o Lula, <b>Lula ganha aqui</b>.` : "");
  }
  if (ld === "lula") {
    return `Lula na frente por <b>${plural(dif, "voto", "votos")}</b>` +
      (b.abst ? ` — e <b>${plural(b.abst, "pessoa", "pessoas")}</b> ${b.abst === 1 ? "ficou" : "ficaram"} em casa.` : ".");
  }
  return "Empate: Lula e Flávio Bolsonaro com o mesmo percentual aqui.";
}

function fraseCidade(c) {
  const v = (c.alvos && c.alvos.virar ? c.alvos.virar.length : 0);
  const u = (c.alvos && c.alvos.urna ? c.alvos.urna.length : 0);
  if (!v && !u) return "Nenhum bairro entra como alvo de virada para o Lula ou de comparecimento: aqui o jogo é na cidade inteira.";
  const a = v ? `<b>${plural(v, "bairro", "bairros")}</b> onde Lula pode virar` : "<b>nenhum bairro</b> onde Lula pode virar";
  const z = u ? `<b>${fmt(u)}</b> pra levar à urna` : "<b>nenhum</b> pra levar à urna";
  return `${a}, ${z}.`;
}

/* ---------- peças ---------- */
function seloRenda(faixa) {
  if (faixa === "BAIXA") return `<span class="selo baixa">renda baixa</span>`;
  if (faixa === "MEDIA") return `<span class="selo">renda média</span>`;
  if (faixa === "ALTA") return `<span class="selo">renda alta</span>`;
  return "";
}

function htmlFato(valor, rotulo, sub, ficha) {
  return `<div class="fato"><span class="fato-v">${valor}</span><span class="fato-l">${rotulo}</span>` +
    (sub ? `<span class="fato-s">${sub}</span>` : "") + `<span class="ficha mini">${ficha}</span></div>`;
}

function htmlFatos(s, comRenda) {
  const f = [];
  if (s.p_abst != null) f.push(htmlFato(pct(s.p_abst), "Abstenção", s.abst != null ? `${fmt(s.abst)} em casa` : "", "TSE · 2026"));
  if (s.aptos) f.push(htmlFato(fmt(s.aptos), "Eleitores aptos", "", "TSE · 2026"));
  if (comRenda && s.renda) f.push(htmlFato("R$ " + fmt(s.renda), "Renda média/mês", "", "IBGE · Censo 2022"));
  return f.length ? `<div class="fatos fatos-${f.length}">${f.join("")}</div>` : "";
}

/* 2022 frente a frente com hoje: Lula, Flávio e abstenção de 2022; a variação do Lula fica em destaque */
function htmlTendencia(b) {
  const v = b && b.v22;
  if (!v || v.lula == null || b.p_lula == null) return "";
  const d = Math.round((b.p_lula - v.lula) * 10) / 10;
  const delta = d === 0 ? "estável" : `${d > 0 ? "+" : "−"}${pct(Math.abs(d)).replace("%", "")} pt`;
  let t = `Em 2022: Lula <b>${pct(v.lula)}</b>`;
  if (v.flavio != null) t += ` × ${B} <b>${pct(v.flavio)}</b>`;
  if (v.abst22 != null) t += ` · abstenção <b>${pct(v.abst22)}</b>`;
  const perdeu = b.diag && b.diag.perdeu;
  // com "perdeu", a variação já está na frase em destaque logo abaixo
  t += ` <span class="ficha mini">TSE</span>` + (perdeu ? "" : ` Lula hoje: <b class="agora">${delta}</b>`);
  return `<p class="tend">${t}</p>${htmlPerdeu(b)}`;
}

/* "Quem a gente perdeu": só com diag.perdeu (queda >= 3 pts, renda não alta). É estimativa: percentual de 2022 aplicado aos válidos de 2026. */
export function htmlPerdeu(b) {
  const p = b && b.diag && b.diag.perdeu;
  if (!p || b.tipo === "sem_dado" || p.lula22 == null || b.p_lula == null || p.perdidos == null) return "";
  return `<p class="perdeu">Aqui Lula tinha <b>${pct(p.lula22)}</b> em 2022 e hoje tem <b class="agora">${pct(b.p_lula)}</b>: cerca de <b>${plural(p.perdidos, "voto", "votos")}</b> a menos. ` +
    `<span class="ficha mini">TSE · 1º turno 2022 × 2026 · estimativa</span></p>`;
}

/* ---------- cartaz-manchete ---------- */
export function htmlManchete(e) {
  const c = e.cidade, b = e.bairro;
  const sujeito = b || c.resumo;
  const semDado = b && (b.tipo === "sem_dado" || b.p_lula == null || b.p_flavio == null);
  const nome = b ? nomeBairro(b) : c.nome;
  // no bairro, o nome da cidade é o caminho de volta para a cidade inteira
  const lugar = b
    ? `<span><a href="${esc(caminhoCidade(c.cd))}" data-nav aria-label="${esc("Ver a cidade inteira: " + c.nome)}">${esc(c.nome)}</a> — ${esc(c.uf)}</span> ${seloRenda(b.faixa)}`
    : `Cidade inteira — ${esc(c.uf)}`;
  const rotulo = b ? ((b.diag && b.diag.rotulo) || TIPO_ROTULO[b.tipo] || "") : "";
  const neutro = b && (b.tipo === "baixa" || b.tipo === "sem_dado");
  const carimbo = rotulo ? `<span class="carimbo${neutro ? " neutro" : ""}">${esc(rotulo)}</span>` : "";
  const frase = b ? fraseBairro(b) : fraseCidade(c);
  const oque = b && b.diag && (b.diag.acoes || []).length;
  const aviso = e.aviso ? `<p class="aviso" role="note">${esc(e.aviso)}</p>` : "";

  return `
  <section class="cartaz manchete rasgo-topo torto-a" id="cartaz-placar" data-indice="Placar" aria-labelledby="titulo">
    <div class="topo-linha"><p class="lugar">${lugar}</p>${carimbo}</div>
    <h1 class="bairro-nome" id="titulo" tabindex="-1">${esc(nome)}</h1>
    ${aviso}
    ${semDado ? "" : `<div class="placar-bloco">${htmlPlacar(sujeito)}<p class="proc">${fichaTse(2026, sujeito.validos ? `${fmt(sujeito.validos)} votos válidos` : "votos válidos")}</p></div>`}
    <p class="frase-chave">${frase}</p>
    ${htmlFatos(sujeito, !!b)}
    <div class="botoes">
      ${oque ? `<a class="btn" href="#oque" data-ancora="oque">O que fazer aqui</a>` : ""}
      <button type="button" class="btn tinta" data-zap="${b ? "bairro" : "cidade"}">Mandar no zap</button>
    </div>
    ${b ? htmlTendencia(b) : ""}
  </section>`;
}

/* ---------- checklist riscável (localStorage sempre em try/catch) ---------- */
export function lerFeito(chave) {
  try { return localStorage.getItem(chave) === "1"; } catch (e) { return false; }
}
export function gravarFeito(chave, feito) {
  try { localStorage.setItem(chave, feito ? "1" : "0"); } catch (e) { /* navegador sem armazenamento: segue sem guardar */ }
}

/* "O que fazer aqui": a chave salva de cada ação é por índice (`ll:${cd}:${g}:${i}`), então a ordem e a quantidade das ações não podem mudar. */
export function htmlOQueFazer(e) {
  const b = e.bairro;
  const d = b && b.diag;
  if (!d || !(d.acoes || []).length) return "";
  const cd = e.cidade.cd;
  const itens = d.acoes.map((a, i) => {
    const chave = `ll:${cd}:${b.g}:${i}`;
    const feito = lerFeito(chave);
    return `<li class="${feito ? "riscado" : ""}"><input type="checkbox" id="${esc(chave)}" data-chave="${esc(chave)}"${feito ? " checked" : ""}><label for="${esc(chave)}" data-t="${esc(a)}">${esc(a)}</label></li>`;
  }).join("");
  const todas = d.acoes.every((_, i) => lerFeito(`ll:${cd}:${b.g}:${i}`));
  return `
  <section class="cartaz oque rasgo-baixo torto-b" id="oque" data-indice="O que fazer" aria-labelledby="oqueT">
    <h2 id="oqueT" tabindex="-1">O que fazer aqui</h2>
    ${d.texto ? `<p class="texto-diag">${esc(d.texto)}</p>` : ""}
    <ul class="acoes">${itens}</ul>
    <p class="sub">Risque o que já estiver feito — fica guardado neste navegador.</p>
    <div class="botoes"><button type="button" class="btn tinta" data-zap="mutirao">Chamar gente pra ir junto</button></div>
    <span class="selo-feito"${todas ? "" : " hidden"} role="status">Feito</span>
  </section>`;
}

/* ---------- texto do "Mandar no zap" ---------- */
export function textoZapBairro(e) {
  const b = e.bairro, c = e.cidade;
  const nome = nomeBairro(b);
  if (b.p_lula == null) return `${nome} (${c.nome}-${c.uf}) no Leva Lula: veja o retrato eleitoral do seu bairro.`;
  const frase = semTags(fraseBairro(b));
  return `${nome} (${c.nome}-${c.uf}): Lula ${pct(b.p_lula)} × ${B} ${pct(b.p_flavio)} nos votos válidos` +
    (b.p_abst != null ? ` · abstenção ${pct(b.p_abst)}` : "") +
    (b.v22 && b.v22.lula != null ? ` · em 2022: Lula ${pct(b.v22.lula)}` : "") +
    `. ${frase}\n\nConfira o seu bairro:`;
}

/* convite para ir junto ao bairro: o placar e o teto de voto a buscar são os da tela */
export function textoZapMutirao(e) {
  const b = e.bairro, c = e.cidade;
  const lugar = `${nomeBairro(b)} (${c.nome}-${c.uf})`;
  if (b.p_lula == null || b.p_flavio == null) return `Bora pra rua em ${lugar}? Quem topa ir junto conversar com a vizinhança?\n\nO que fazer e o que falar:`;
  const o = linhasOrigem(b);
  return `Bora pra rua em ${lugar}?\nLula ${pct(b.p_lula)} × ${B} ${pct(b.p_flavio)} nos votos válidos` +
    (o ? `, e até ${plural(o.total, "voto", "votos")} pra buscar` : "") +
    `.\n\nQuem topa ir junto conversar com a vizinhança? O que fazer e o que falar:`;
}
