/* Leva Lula — front.
   Os dados NÃO embarcam no front: toda consulta passa pela API (/api/*),
   que responde apenas o município pedido. Dataset completo vive no servidor. */
"use strict";

const B = { nome: "Flávio Bolsonaro" };
const $ = (s) => document.querySelector(s);
const track = (evento, params = {}) => {
  try { if (typeof gtag === "function") gtag("event", evento, params); } catch (e) { /* analytics nunca bloqueia */ }
};
const fmt = (n) => (n ?? 0).toLocaleString("pt-BR");
const pct = (x) => (x == null ? "—" : x.toLocaleString("pt-BR") + "%");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function norm(s) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim().toUpperCase();
}

/* ---------------- diagnóstico (tom cidadão) ---------------- */
function diagnostico(b, mun) {
  const rendaTxt = b.renda ? `R$ ${fmt(b.renda)} por mês` : "sem dado de renda";
  const margem = b.p_flavio != null && b.p_lula != null ? (b.p_flavio - b.p_lula) : null;
  const votosDif = margem != null ? Math.round(Math.abs(margem) / 100 * b.validos) : null;
  const swing = b.v22 && b.v22.lula != null && b.p_lula != null ? (b.p_lula - b.v22.lula) : null;
  const pobre = b.faixa === "BAIXA";
  const abstAlta = b.p_abst != null && mun.p_abst != null && b.p_abst >= mun.p_abst + 1.5;
  let tipo, texto, acoes = [];

  if (pobre && margem > 0) {
    tipo = "Pra virar";
    texto = `Este é um dos bairros populares da cidade (renda média de ${rendaTxt}) — e mesmo assim ${B.nome} está na frente ` +
      `por ${margem.toLocaleString("pt-BR")} pontos (${fmt(votosDif)} votos de diferença). ` +
      (swing != null ? `Em 2022 o Lula tinha ${pct(b.v22.lula)} aqui e hoje tem ${pct(b.p_lula)}. ` +
        (swing < -4 ? "Essa queda forte mostra gente que ficou em casa ou mudou de voto — eleitor que dá pra recuperar. "
                    : "A base ainda está presente; falta organizá-la. ") : "") +
      (b.p_abst != null ? `E ${pct(b.p_abst)} das pessoas daqui não compareceram (${fmt(b.abst)} eleitores). ` +
        `Recuperar quem ficou em casa vale mais do que discutir com quem já decidiu.` : "");
    acoes = [
      "Presença de gente de verdade na porta dos locais de votação, mercados e ponto de ônibus — todo fim de semana, não só véspera.",
      "Ouvir antes de falar: as 3 maiores reclamações do bairro (água, ônibus, emprego, saúde) viram a pauta da conversa.",
      "Chamar quem o bairro já escuta: agente de saúde, presidente de associação, professor, líder de igreja.",
      b.p_abst != null ? `Mutirão de comparecimento: ${fmt(b.abst)} pessoas ficaram em casa aqui. Recadastro, carona no dia e lembrete de porta em porta.` : "",
      swing != null && swing < -4 ? "Procurar quem votou Lula em 2022 e não votou em 2026 — conversa de vizinho pra vizinho, seção por seção." : "",
    ].filter(Boolean);
  } else if (pobre && margem <= 0 && abstAlta) {
    tipo = "Pra levar à urna";
    texto = `Bairro popular (renda média de ${rendaTxt}) onde o Lula já ganha — mas ${pct(b.p_abst)} das pessoas aptas não votaram ` +
      `(${fmt(b.abst)} eleitores), mais do que a média da cidade (${pct(mun.p_abst)}). ` +
      `Aqui não precisa convencer ninguém: cada pessoa levada à urna é, muito provavelmente, voto do Lula (o bairro dá ${pct(b.p_lula)} a ele). ` +
      `É o bairro com melhor retorno por hora de trabalho na cidade.`;
    acoes = [
      `Meta simples: trazer metade das ${fmt(b.abst)} pessoas que faltaram na última eleição.`,
      "Grupo de WhatsApp por rua e por seção; lembrete na véspera e carona no domingo.",
      "Idosos e quem tem dificuldade de locomoção precisam de companhia e transporte — fila e sol desistem gente.",
      "Rádio de buzina, carro de som e igreja lembrando a data: abstenção se vence com logística, não com discurso.",
    ];
  } else if (margem <= 0) {
    tipo = "Base firme";
    texto = `Bairro onde o Lula ganha (${pct(b.p_lula)} × ${pct(b.p_flavio)}), com renda média de ${rendaTxt}.` +
      (abstAlta ? ` A abstenção de ${pct(b.p_abst)} está acima da média da cidade — ainda vale garantir presença e transporte no dia.` :
        " Base consolidada: o esforço extra rende mais nos bairros-alvo listados abaixo.") +
      (swing != null && swing < -5 ? ` Fica o alerta: o Lula caiu ${Math.abs(swing).toLocaleString("pt-BR")} pontos aqui desde 2022 — sinal de desgaste para acompanhar.` : "");
    acoes = [
      "Presença leve de agradecimento e prestação de contas — sem gastar força de rua aqui.",
      abstAlta ? `Mesmo em base, abstenção alta custa caro: são ${fmt(b.abst)} eleitores em casa.` : "Usar as lideranças daqui como multiplicadores nos bairros vizinhos mais difíceis.",
    ];
  } else {
    tipo = "Pouca prioridade";
    texto = `Bairro de renda ${b.faixa ? b.faixa.toLowerCase() : "sem classificação"} (${rendaTxt}) onde ${B.nome} ganha com folga ` +
      `(${pct(b.p_flavio)} × ${pct(b.p_lula)}). Virar este bairro custa caro — a energia da cidade rende mais nos bairros populares do mapeamento abaixo.`;
    acoes = [
      "Não concentrar mutirões de rua aqui.",
      "Só presença institucional e prestação de contas.",
    ];
  }
  return { tipo, texto, acoes };
}

/* ---------------- render ---------------- */
function fichaFonte(ano) {
  return `<span class="ficha">Fonte: TSE · ${ano} · 1º turno</span>`;
}

function posterBairro(b, mun, nmMun, uf) {
  const d = diagnostico(b, mun);
  const nome = b.nome || (b.rural ? "Zona rural" : "Bairro não identificado");
  const faixa = b.faixa ? `<span class="selo ${b.faixa === "BAIXA" ? "baixa" : "neutra"}">${b.faixa === "BAIXA" ? "renda baixa" : "renda " + (b.faixa === "MEDIA" ? "média" : b.faixa.toLowerCase())} na cidade</span>` : "";
  const tend = b.v22 && b.v22.lula != null
    ? `<p class="tend">Em 2022, neste mesmo bairro: Lula <b>${pct(b.v22.lula)}</b> × ${B.nome} <b>${pct(b.v22.flavio)}</b> · abstenção ${pct(b.v22.abst22)}</p>` : "";
  const zapBairro = `${nome} (${nmMun}-${uf}): Lula ${pct(b.p_lula)} × ${B.nome} ${pct(b.p_flavio)} nos válidos` +
    (b.p_abst != null ? ` · abstenção ${pct(b.p_abst)}` : "") +
    (b.v22 && b.v22.lula != null ? ` · em 2022: Lula ${pct(b.v22.lula)}` : "");
  return `
  <section class="cartaz rasgo-topo manchete torto-a cola" aria-labelledby="nmBairro">
    <p class="lugar">${esc(nmMun)} — ${uf} ${faixa}</p>
    <h2 class="bairro-nome" id="nmBairro">${esc(nome)}</h2>
    <p class="sub">${b.renda ? "Renda média do responsável: R$ " + fmt(b.renda) + " por mês (Censo 2022)" : "Sem dado de renda para este bairro"}</p>
    <span class="carimbo">${d.tipo}</span>
    <p class="justificativa" style="margin-top:18px">${d.texto}</p>
    ${tend}
  </section>
  <div class="duo">
    <section class="cartaz rasgo-baixo torto-b cola atraso-1" aria-label="Números do bairro">
      <h3>Os números do bairro</h3>
      <div class="números meia-tom">
        <div class="n lula"><div class="v">${pct(b.p_lula)}</div><div class="l">Lula</div>${fichaFonte(2026)}</div>
        <div class="n"><div class="v">${pct(b.p_flavio)}</div><div class="l">${B.nome}</div></div>
        <div class="n"><div class="v" title="Abstenção = pessoas aptas que não compareceram para votar">${pct(b.p_abst)}</div><div class="l"><span class="glosa" title="Abstenção = pessoas aptas que não compareceram para votar">Abstenção</span></div></div>
        <div class="n"><div class="v">${fmt(b.aptos)}</div><div class="l">Eleitores aptos</div></div>
        <div class="n largo"><div class="v">${fmt(b.validos)}</div><div class="l">Votos válidos no bairro</div></div>
      </div>
    </section>
    <section class="cartaz rasgo-topo torto-a cola atraso-2" aria-label="O que fazer">
      <h3>O que fazer aqui</h3>
      <p style="margin:0 0 10px"><button type="button" class="btn" data-zap="${esc(zapBairro + "\n\nConfira o seu bairro: ")}" style="padding:11px 18px 9px;font-size:14px">Mandar no zap</button></p>
      <ul class="acoes">${d.acoes.map((a, i) => {
        const chave = `ll:${b.mun}:${b.g}:${i}`;
        const feito = localStorage.getItem(chave) === "1";
        return `<li class="${feito ? "riscado" : ""}"><input type="checkbox" id="${chave}" data-chave="${chave}" ${feito ? "checked" : ""}><label for="${chave}">${a}</label></li>`;
      }).join("")}</ul>
      <p class="sub" style="margin-top:10px">Risque o que já estiver feito — fica guardado neste navegador.</p>
    </section>
  </div>`;
}

const FUNCAO_CIDADAO = {
  "Saúde": "saúde", "Educação": "educação", "Transportes": "transporte e estradas",
  "Assistência Social": "assistência social", "Saneamento": "saneamento",
  "Urbanismo": "obra e cidade", "Habitação": "moradia", "Segurança Pública": "segurança",
  "Desporto E Lazer": "esporte e lazer", "Cultura": "cultura", "Ciência E Tecnologia": "ciência e tecnologia",
};
const FUNCAO_CIDADAO_NORM = {};
for (const [k, v] of Object.entries(FUNCAO_CIDADAO))
  FUNCAO_CIDADAO_NORM[k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()] = v;

function fmtMi(v) {
  if (v >= 1e6) return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (v >= 1e3) return "R$ " + Math.round(v / 1e3).toLocaleString("pt-BR") + " mil";
  return "R$ " + Math.round(v).toLocaleString("pt-BR");
}

function posterFeitos(feitos, nmMun, uf) {
  var _zapFeitos = "";
  if (!feitos) return "";
  const e = feitos.emendas || {}, i = feitos.investimentos || {}, pt = feitos.emendas_pt || {};
  const invTot = i.total_2022_2026 || 0;
  const emTot = e.total_2022_2026 || 0;
  const ptTot = pt.total_2022_2026 || 0;
  const semNumeros = invTot <= 0 && emTot <= 0 && !feitos.argumentos?.length;
  if (semNumeros) return "";
  const origem = feitos.origem_argumentos === "llm"
    ? "argumentos preparados para a sua cidade"
    : "argumentos com os números oficiais da cidade";

  // números grandes: investimento + emendas (+ selo PT quando houver)
  const funcoes = Object.entries(i.top_funcoes || {}).slice(0, 2)
    .map(([f, v]) => `${(FUNCAO_CIDADAO_NORM[f.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()] || f.toLowerCase())} (${fmtMi(v)})`).join(" e ");
  const anosInv = Object.entries(i.por_ano || {}).filter(([, v]) => v > 0);
  const porAnoInv = anosInv.length > 1 ? " · " + anosInv.map(([a, v]) => `${a}: ${fmtMi(v)}`).join(" · ") : "";

  let html = `
  <section class="cartaz rasgo-topo rasgo-baixo torto-b cola atraso-1" aria-labelledby="feitosT">
    <h2 id="feitosT">A União na sua cidade</h2>
    <p class="sub">O que chegou de Brasília em ${esc(feitos.periodo || "2022–2026")} — números oficiais do Tesouro Nacional.</p>
    <div class="números meia-tom" style="margin-top:14px">
      ${invTot > 0 ? `<div class="n largo"><div class="v">${fmtMi(invTot)}</div><div class="l">investimentos da União na cidade · ${porAnoInv}</div></div>` : ""}
      ${funcoes ? `<div class="n largo"><div class="l" style="margin-top:0">onde mais entrou: <b style="color:var(--tinta)">${esc(funcoes)}</b></div></div>` : ""}
      ${emTot > 0 ? `<div class="n"><div class="v">${fmtMi(emTot)}</div><div class="l">emendas parlamentares pagas</div><span class="ficha">STN · Tesouro</span></div>` : ""}
      ${ptTot > 0 ? `<div class="n lula"><div class="v">${fmtMi(ptTot)}</div><div class="l">de autoria do PT</div><span class="ficha">partido do autor · portal transparência</span></div>` : ""}
    </div>
    ${ptTot > 0 ? `<div class="pt-nota">As emendas do PT viraram ${fmtMi(ptTot)} aqui — dinheiro que vira obra, posta de saúde e merenda.</div>` : ""}`;
  if (feitos.argumentos && feitos.argumentos.length) {
    html += `
    <h3>Na conversa — leve na boca e no zap</h3>
    <p class="sub">${esc(origem.charAt(0).toUpperCase() + origem.slice(1))}:</p>
    <ul class="acoes conversa">${feitos.argumentos.filter((a) => !a.startsWith("Emendas de autoria do PT")).slice(0, 4).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
    ${feitos.argumentos.filter((a) => !a.startsWith("Emendas de autoria do PT")).length > 4 ? `<details class="minidetalhe"><summary>mais ${feitos.argumentos.filter((a) => !a.startsWith("Emendas de autoria do PT")).length - 4 === 1 ? "1 argumento" : (feitos.argumentos.filter((a) => !a.startsWith("Emendas de autoria do PT")).length - 4) + " argumentos"}</summary><ul class="acoes conversa">${feitos.argumentos.filter((a) => !a.startsWith("Emendas de autoria do PT")).slice(4).map((a) => `<li>${esc(a)}</li>`).join("")}</ul></details>` : ""}`;
  }
  html += `
    <p style="margin-top:16px"><span class="ficha">Fonte: Tesouro Transparente / STN · ${esc(feitos.periodo || "2022–2026")}</span>${feitos.emendas_pt ? `<span class="ficha">Partido do autor: Portal da Transparência</span>` : ""}</p>
    <p style="margin-top:12px"><button type="button" class="btn" data-zap="${esc(`Na sua cidade (${nmMun}-${uf}), a União investiu ${fmtMi(invTot)} e chegaram ${fmtMi(emTot)} em emendas parlamentares` + (ptTot > 0 ? ` — R$ ${(ptTot/1e6).toLocaleString("pt-BR", {maximumFractionDigits: 1})} mi delas de autoria do PT` : "") + `. ${feitos.argumentos && feitos.argumentos.length ? feitos.argumentos[0] : ""}`)}" style="padding:11px 18px 9px;font-size:14px">Mandar no zap</button></p>
  </section>`;
  return html;
}

function tabelaEdital(rows, mun, bairroConsultado, linhaExtra) {
  const jaEsta = bairroConsultado && rows.some((b) => b.nome === bairroConsultado);
  const todas = (jaEsta || !linhaExtra) ? rows : [linhaExtra, ...rows];
  const linhas = todas.map((b) => {
    const ehConsultado = bairroConsultado && b.nome === bairroConsultado;
    const ehExtra = linhaExtra && b === linhaExtra && !jaEsta;
    return `<tr class="${ehConsultado || ehExtra ? "linha-destaque" : ""}">
      <td>${esc(b.nome || (b.rural ? "Zona rural" : "Sem bairro delimitado"))}${ehExtra ? ' <span class="ficha">seu CEP cai aqui</span>' : ehConsultado ? ' <span class="ficha">seu CEP cai aqui</span>' : ""}</td>
      <td>${b.renda ? "R$ " + fmt(b.renda) : "—"}</td>
      <td>${pct(b.p_lula)}</td><td>${pct(b.p_flavio)}</td>
      <td>${pct(b.p_abst)}</td><td>${fmt(b.aptos)}</td></tr>`;
  });
  // o bairro consultado nunca fica escondido no details
  let visiveis = linhas.slice(0, 8);
  let resto = linhas.slice(8);
  const idxR = resto.findIndex((l) => l.includes("linha-destaque"));
  if (idxR !== -1 && !visiveis.some((l) => l.includes("linha-destaque"))) {
    const movida = resto.splice(idxR, 1)[0];
    visiveis.push(movida);
  }
  visiveis = visiveis.join("");
  resto = resto.join("");
  const detalhe = resto
    ? `<details class="minidetalhe"><summary>cidade inteira — mais ${resto.split("<tr").length - 1 === 1 ? "1 bairro" : (resto.split("<tr").length - 1) + " bairros"}</summary><div class="rolagem-wrap"><div class="rolagem"><table>${resto}</table></div></div></details>`
    : "";
  return `<div class="rolagem-wrap"><div class="rolagem"><table>
    <caption class="oculto">Bairros, renda média do responsável, votos e abstenção</caption>
    <thead><tr><th scope="col">Bairro</th><th scope="col">Renda</th><th scope="col">Lula</th><th scope="col">${B.nome}</th><th scope="col" title="abstenção: aptos que não compareceram">Abst.</th><th scope="col" title="eleitores aptos no local">Aptos</th></tr></thead>
    <tbody>${visiveis}</tbody></table></div><span class="hint-arraste" aria-hidden="true">arraste a tabela →</span>${detalhe}</div>`;
}

function posterMunicipio(mun, nmMun, uf, bairros, bairroConsultado) {
  const bairroConsultadoObj = bairroConsultado
    ? bairros.find((b) => b.nome === bairroConsultado)
    : null;
  const converter = bairros
    .filter((b) => b.faixa === "BAIXA" && b.p_flavio != null && b.p_lula != null && b.p_flavio > b.p_lula)
    .sort((x, y) => (x.p_flavio - x.p_lula) - (y.p_flavio - y.p_lula));
  const mobilizar = bairros
    .filter((b) => (b.faixa === "BAIXA" || b.faixa === "MEDIA") && b.p_lula > b.p_flavio
                   && mun.p_abst != null && b.p_abst >= mun.p_abst + 1.5)
    .sort((x, y) => (y.pct_abstencao || 0) - (x.pct_abstencao || 0));
  return `
  <section class="cartaz rasgo-baixo torto-b edital cola atraso-3" aria-labelledby="editalT">
    <h2 id="editalT">Mapeamento dos bairros — ${esc(nmMun)} / ${uf}</h2>
    <p class="aviso-mun">Cidade inteira: Lula ${pct(mun.p_lula)} × ${B.nome} ${pct(mun.p_flavio)} · abstenção ${pct(mun.p_abst)} (${fmt(mun.abst)} eleitores em casa)</p>
    <h3>${bairroConsultadoObj && !converter.some((b) => b.nome === bairroConsultadoObj.nome)
      ? "Seu bairro (marcado) e os alvos da cidade"
      : "Bairros populares onde " + B.nome + " ganhou"} — do mais fácil ao mais duro de virar</h3>
    ${converter.length || bairroConsultadoObj
      ? tabelaEdital(converter, mun, bairroConsultado,
          bairroConsultadoObj && !converter.some((b) => b.nome === bairroConsultadoObj.nome) ? bairroConsultadoObj : null)
      : `<p class="aviso-mun">Nenhum bairro popular onde ${B.nome} tenha ganho — aqui a disputa não é bairro a bairro: o que decide é levar quem está em casa à urna.</p>`}
    <h3>Bairros do Lula com abstenção acima da média — levar à urna</h3>
    ${mobilizar.length ? tabelaEdital(mobilizar, mun, bairroConsultado) : (!converter.length && bairros.length ? tabelaEdital(bairros, mun, bairroConsultado) : `<p class="aviso-mun">Nenhum bairro do Lula com abstenção muito acima da média.</p>`)}
    <p style="margin-top:14px">${fichaFonte(2026)} <span class="ficha">Fonte: IBGE · Censo 2022</span></p>
  </section>`;
}

$("#resultado").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-zap]");
  if (!btn) return;
  const cartaz = btn.closest(".cartaz");
  track("compartilhou_zap", {
    tipo: cartaz && cartaz.querySelector(".bairro-nome") ? "bairro" : "uniao",
    bairro: cartaz && cartaz.querySelector(".bairro-nome") ? cartaz.querySelector(".bairro-nome").innerText.trim() : "",
  });
  const busca = new URLSearchParams(location.search).toString();
  const msg = (btn.dataset.zap || document.title) + (busca ? "\n\n" + location.origin + location.pathname + "?" + busca : "");
  window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener");
});

function mostrar(html) {
  $("#resultado").innerHTML = html;
  const suave = matchMedia("(prefers-reduced-motion: no-preference)").matches;
  $("#resultado").scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
  const h = $("#resultado").querySelector("h2");
  if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
}

/* checklist riscável — persiste por bairro neste navegador */
$("#resultado").addEventListener("change", (e) => {
  const chk = e.target.closest('input[type="checkbox"][data-chave]');
  if (!chk) return;
  localStorage.setItem(chk.dataset.chave, chk.checked ? "1" : "0");
  chk.closest("li").classList.toggle("riscado", chk.checked);
  track(chk.checked ? "acao_riscada" : "acao_desmarcada", { bairro: chk.dataset.chave });
});

const FETCH_OPTS = () => ({ signal: AbortSignal.timeout(25000) });

/* ---------------- fluxos ---------------- */
async function porCEP(cepBruto) {
  const cep = cepBruto.replace(/\D/g, "");
  if (cep.length !== 8) { $("#status").textContent = "O CEP tem 8 dígitos — confere aí?"; return; }
  $("#status").textContent = "Colando o cartaz do seu bairro…";
  $("#resultado").innerHTML = "";
  $("#btn").disabled = true;
  document.querySelector(".busca").classList.add("colando");
  try {
    const r = await fetch(`/api/cep/${cep}`, FETCH_OPTS());
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      track("erro_cep", { cep: cep });
      $("#status").innerHTML = `<span class="etiqueta-erro">${esc(e.detail || "CEP não encontrado.")}</span> Confere o número e tenta de novo.`;
      return;
    }
    const d = await r.json();
    const nmMun = d.endereco.localidade, uf = d.endereco.uf;
    track("consulta_cep", { cep: cep.replace("\D", ""), bairro: d.endereco.bairro || "", municipio: nmMun, uf,
                            vencedor: d.bairro ? (d.bairro.p_lula > d.bairro.p_flavio ? "Lula" : d.bairro.p_flavio > d.bairro.p_lula ? "Flávio Bolsonaro" : "empate") : "", tem_feitos: !!d.feitos });
    $("#status").innerHTML = `CEP: ${esc(d.endereco.logradouro || "")} — ${esc(d.endereco.bairro || "sem bairro")}, ${esc(nmMun)}/${uf}`;
    if (!d.municipio) {
      mostrar(`<section class="cartaz torto-b"><h2>${esc(nmMun)} — ${uf}</h2><p class="sub">Ainda não temos dados desta cidade (município criado depois do Censo 2022, por exemplo).</p></section>`);
      return;
    }
    let html = "";
    html += d.bairro ? posterBairro(d.bairro, d.municipio, nmMun, uf)
      : `<section class="cartaz torto-a cola"><h2>${esc(d.endereco.bairro || "Bairro")}</h2>
         <p class="justificativa">Não achei o bairro “${esc(d.endereco.bairro)}” na base (nomes dos Correios, do IBGE e do TSE nem sempre coincidem).
         O mapeamento completo da cidade está logo abaixo — procura lá o bairro mais próximo.</p></section>`;
    html += posterFeitos(d.feitos, nmMun, uf);
    html += posterMunicipio(d.municipio, nmMun, uf, d.bairros, d.bairro && d.bairro.nome);
    history.replaceState(null, "", "?cep=" + cep);
    mostrar(html);
  } catch (e) {
    const msg = e.name === "TimeoutError" || e.name === "AbortError"
      ? "A consulta demorou demais — tenta de novo."
      : "Sem conexão com o servidor. Confere a internet e tenta em instantes.";
    $("#status").innerHTML = `<span class="etiqueta-erro">${msg}</span>`;
  } finally {
    $("#btn").disabled = false;
    document.querySelector(".busca").classList.remove("colando");
  }
}

async function porMunicipio(cd, nm, uf) {
  $("#status").textContent = `Colando o mapeamento de ${nm}…`;
  $("#resultado").innerHTML = "";
  $("#btn").disabled = true;
  document.querySelector(".busca").classList.add("colando");
  try {
    const r = await fetch(`/api/municipio/${cd}`, FETCH_OPTS());
    if (!r.ok) { $("#status").innerHTML = `<span class="etiqueta-erro">Cidade sem dados.</span> Tenta pela busca por CEP.`; return; }
    const d = await r.json();
    track("consulta_cidade", { municipio: nm, uf, vencedor: d.municipio ? (d.municipio.p_lula > d.municipio.p_flavio ? "Lula" : "Flávio Bolsonaro") : "" });
    $("#status").textContent = `${nm} — ${uf}`;
    history.replaceState(null, "", `?cidade=${encodeURIComponent(nm)}&uf=${uf}`);
    mostrar(posterFeitos(d.feitos, nm, uf) + posterMunicipio(d.municipio, nm, uf, d.bairros));
  } catch (e) {
    $("#status").innerHTML = `<span class="etiqueta-erro">Sem conexão com o servidor.</span> Tenta de novo em instantes.`;
  } finally {
    document.querySelector(".busca").classList.remove("colando");
    $("#btn").disabled = false;
  }
}

/* ---------------- autocomplete de cidade ---------------- */
const ac = { itens: [], pos: -1, timer: null };
const inpCidade = $("#cidade"), lista = $("#listaCidades");

function fechaLista() {
  lista.hidden = true;
  $("#msgLista").hidden = true;
  inpCidade.setAttribute("aria-expanded", "false");
  inpCidade.removeAttribute("aria-activedescendant");
  ac.pos = -1;
}

function renderLista(itens, q) {
  if (!itens.length) {
    lista.hidden = true;
    inpCidade.setAttribute("aria-expanded", "false");
    $("#msgLista").textContent = `Nada encontrado para “${q}” — tenta com menos letras.`;
    $("#msgLista").hidden = false;
    ac.itens = [];
    return;
  }
  $("#msgLista").hidden = true;
  ac.itens = itens;
  lista.innerHTML = itens.map((c, i) =>
    `<li role="option" id="cid-opt-${i}" aria-selected="false" data-i="${i}"><span>${esc(c.nome)}</span><span class="uf">${esc(c.uf)}</span></li>`).join("");
  lista.hidden = false; inpCidade.setAttribute("aria-expanded", "true");
}

function move(pos) {
  const lis = [...lista.querySelectorAll("li:not(.sem)")];
  if (!lis.length) return;
  ac.pos = ((pos % lis.length) + lis.length) % lis.length;
  lis.forEach((li, i) => {
    li.setAttribute("aria-selected", String(i === ac.pos));
    if (i === ac.pos) inpCidade.setAttribute("aria-activedescendant", li.id);
  });
  lis[ac.pos].scrollIntoView({ block: "nearest" });
}

inpCidade.addEventListener("input", () => {
  clearTimeout(ac.timer);
  const q = inpCidade.value.trim();
  if (q.length < 3) { fechaLista(); return; }
  ac.timer = setTimeout(async () => {
    try {
      if (ac.aborta) ac.aborta.abort();
      ac.aborta = new AbortController();
      const r = await fetch(`/api/cidades?q=${encodeURIComponent(q)}`, { ...FETCH_OPTS(), signal: ac.aborta.signal });
      const d = await r.json();
      if (norm(inpCidade.value.trim()) !== norm(q)) return; // chegou resposta velha
      renderLista(d.cidades, q);
    } catch {
      $("#msgLista").textContent = "Não consegui buscar as cidades agora — tenta de novo.";
      $("#msgLista").hidden = false;
    }
  }, 180);
});
inpCidade.addEventListener("keydown", (e) => {
  const aberta = !lista.hidden;
  if (e.key === "ArrowDown" && aberta) { e.preventDefault(); move(ac.pos + 1); }
  else if (e.key === "ArrowUp" && aberta) { e.preventDefault(); move(ac.pos < 0 ? lista.querySelectorAll("li:not(.sem)").length - 1 : ac.pos - 1); }
  else if (e.key === "Enter") {
    e.preventDefault();
    if (aberta && ac.itens.length) {
      if (ac.pos < 0) move(0);
      escolhe(ac.itens[ac.pos]);
    }
    else if (!aberta && inpCidade.value.trim().length >= 3) { porCidade(inpCidade.value.trim()); }
  }
  else if (e.key === "Escape") fechaLista();
});
lista.addEventListener("mousedown", (e) => {
  const li = e.target.closest("li[data-i]");
  if (li) { e.preventDefault(); escolhe(ac.itens[Number(li.dataset.i)]); }
});
document.addEventListener("click", (e) => { if (!$("#campoCidade").contains(e.target)) fechaLista(); });

function escolhe(c) {
  fechaLista();
  inpCidade.value = c.nome;
  porMunicipio(c.cd, c.nome, c.uf);
}

async function porCidade(q) {
  try {
    const r = await fetch(`/api/cidades?q=${encodeURIComponent(q)}`, FETCH_OPTS());
    const d = await r.json();
    const alvo = d.cidades.find((c) => norm(c.nome) === norm(q));
    if (!alvo) {
      if (d.cidades.length) {
        renderLista(d.cidades, q);
        $("#status").textContent = "Qual delas?";
        return;
      }
      $("#status").innerHTML = `<span class="etiqueta-erro">Nada encontrado para “${esc(q)}”.</span>`;
      return;
    }
    await porMunicipio(alvo.cd, alvo.nome, alvo.uf);
  } catch (e) {
    $("#status").innerHTML = `<span class="etiqueta-erro">Sem conexão com o servidor.</span> Tenta de novo em instantes.`;
  }
}

/* ---------------- ligações ---------------- */
$("#formCep").addEventListener("submit", (e) => { e.preventDefault(); porCEP($("#cep").value); });
$("#cep").addEventListener("input", () => { $("#cep").value = $("#cep").value.replace(/\D/g, "").replace(/(\d{5})(\d)/, "$1-$2").slice(0, 9); });
$("#cep").addEventListener("keydown", (e) => { if (e.key === "Escape") { $("#cep").value = ""; $("#cep").focus(); } });
$("#btnCidade").addEventListener("click", () => {
  const c = $("#campoCidade");
  c.classList.toggle("aberta");
  if (c.classList.contains("aberta")) inpCidade.focus();
});

$("#btnTopo").addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "auto" });
  setTimeout(() => $("#cep").focus(), 450);
});
addEventListener("scroll", () => {
  const temResultado = !!$("#resultado").innerHTML.trim();
  const longe = scrollY > innerHeight;
  $("#btnTopo").hidden = !(temResultado && longe);
  $("#btnTopo").classList.toggle("visivel", temResultado && longe);
}, { passive: true });

const params = new URLSearchParams(location.search);
const cepParam = params.get("cep");
if (cepParam) { $("#cep").value = cepParam; porCEP(cepParam); }
else if (params.get("cidade")) {
  porCidade(params.get("cidade"));
}
