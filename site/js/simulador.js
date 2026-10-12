/* Simulador da virada: a tela da rota /simulador. A conta vive em simulador-modelo.js (função pura), os textos em
   simulador-texto.js e o card de stories em simulador-card.js; aqui ficam os dados de cada escopo, a tela e os controles.
   Escopos: Brasil, um estado, uma cidade. Os totais vêm de /api/totais (Brasil e estados) e de /api/municipio/{cd}.
   Nada aqui guarda dado da pessoa: o cenário vive só na tela (e na memória, para o "voltar" reencontrar a conta). */
import * as api from "./api.js";
import { B, esc, fmt, plural, fichaTse, caminhoSimulador } from "./formato.js";
import { track } from "./rastro.js";
import { disparar } from "./movimento.js";
import { abrirZap } from "./compartilhar.js";
import { normalizarTotais } from "./votos-a-buscar.js";
import { simular } from "./simulador-modelo.js";
import { autocompleteCidade } from "./cidade-combobox.js";
import { paraBlob, compartilharPng, prontaDe } from "./imagem.js";
import { AVISO, rotuloGrupo, fraseDe, linhasLeitura, textoVoz, textoZap } from "./simulador-texto.js";
import { desenharCard } from "./simulador-card.js";

/* /api/totais traz só as siglas dos estados; os nomes por extenso ficam aqui */
const NOMES_UF = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo",
  GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba",
  PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul",
  RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};
const nomeUf = (uf) => NOMES_UF[uf] || uf;
const ordemUf = (tot) => Object.keys((tot && tot.ufs) || {}).sort((a, b) => nomeUf(a).localeCompare(nomeUf(b), "pt-BR"));

/* ---------- dados ---------- */
let totaisP = null;
function totaisDoPais() {
  if (!totaisP) totaisP = api.totais().catch((e) => { totaisP = null; throw e; }); // só o sucesso fica guardado
  return totaisP;
}
const cidades = new Map(); // cd -> Promise<cidade>
function cidadeDe(cd) {
  let p = cidades.get(cd);
  if (!p) {
    p = api.municipio(cd).then((d) => d.cidade).catch((e) => { cidades.delete(cd); throw e; });
    cidades.set(cd, p);
  }
  return p;
}

const temPlacar = (t) => t && Number.isFinite(Number(t.lula)) && Number.isFinite(Number(t.flavio));

/* O que cada escopo entrega à conta: { chave, rotulo, onde, nome?, t, bairros } */
function escopoBrasil(tot) { return { chave: "brasil", rotulo: "Brasil", onde: "no Brasil, sem os votos no exterior", t: tot.brasil, bairros: 0 }; }
function escopoUf(tot, uf) { return { chave: "uf", rotulo: nomeUf(uf), onde: `em ${nomeUf(uf)}`, t: tot.ufs && tot.ufs[uf], bairros: 0 }; }
function escopoCidade(c) {
  const r = c.resumo || {};
  return {
    chave: "cidade", rotulo: `${c.nome}-${c.uf}`, nome: c.nome, onde: `em ${c.nome}-${c.uf}`,
    t: { lula: r.lula, flavio: r.flavio, validos: r.validos, aptos: r.aptos, abst: r.abst, br: r.br, nu: r.nu, outros: r.outros },
    // "N bairros" só quando a divisão da cidade é mesmo por bairro (distrito/subdistrito não é bairro)
    bairros: c.unidade === "bairro" ? (c.bairros || []).filter((b) => b.g !== "RURAL" && b.g !== "SEMBAIRRO").length : 0,
  };
}

/* Resolve o escopo da tela `S` ({ escopo, uf, cd }) com um só pedido: { esc, tot?, cidade? }.
   `esc` é null quando falta escolher (estado ausente ou desconhecido, cidade sem código); `tot` (estado) e `cidade`
   são o que veio da API, para a tela montar o campo. Falha de rede ou da API rejeita. */
const resolverEscopo = {
  brasil: async () => ({ esc: escopoBrasil(await totaisDoPais()) }),
  uf: async ({ uf }) => {
    const tot = await totaisDoPais();
    return { tot, esc: tot.ufs && tot.ufs[uf] ? escopoUf(tot, uf) : null };
  },
  cidade: async ({ cd }) => {
    if (!cd) return { esc: null };
    const cidade = await cidadeDe(cd);
    return { cidade, esc: escopoCidade(cidade) };
  },
};
const FALTA_ESCOLHER = { uf: "Escolha o estado pra fazer a conta.", cidade: "Procure a sua cidade pra fazer a conta." };

function msgErro(e, escopo) {
  if (e && e.tipo === "http" && e.status === 404) {
    return escopo === "cidade" ? "Essa cidade não tem dados." : "Os totais ainda não estão no ar. Tenta de novo daqui a pouco.";
  }
  return api.mensagemErro(e);
}

/* ---------- html da tela ---------- */
/* número do placar em Brasil e estado passa de 10 caracteres: o corpo encolhe por faixa de tamanho (p, m, g) */
const tamanho = (r) => { const n = Math.max(fmt(r.lula).length, fmt(r.flavio).length); return n >= 10 ? "g" : n >= 8 ? "m" : "p"; };

function htmlShell(escopo) {
  const op = (v, rot) => `<label class="sim-op"><input type="radio" name="simEscopo" value="${v}"${escopo === v ? " checked" : ""}><span>${rot}</span></label>`;
  return `
  <section class="cartaz simulador rasgo-topo torto-a" id="cartaz-sim" aria-labelledby="titulo">
    <h1 class="bairro-nome" id="titulo" tabindex="-1">E se a gente virar?</h1>
    <p class="sim-intro">Escolha de quem a gente busca voto e veja quanto falta pra virar. A conta parte do resultado oficial do 1º turno.</p>
    <p class="nota-pt sim-honesto"><b>É cenário, não previsão.</b> ${AVISO}</p>
    <fieldset class="sim-escopo">
      <legend>A conta é de onde?</legend>
      <div class="sim-ops">${op("brasil", "Brasil")}${op("uf", "Meu estado")}${op("cidade", "Minha cidade")}</div>
    </fieldset>
    <div class="sim-campo" id="simCampo"></div>
    <div class="sim-conta" id="simConta"></div>
  </section>`;
}

function htmlCampo(S, tot) {
  if (S.escopo === "uf") {
    const ufs = ordemUf(tot);
    if (!ufs.length) return "";
    return `<label for="simUf">Estado</label>
      <select id="simUf">${S.uf ? "" : `<option value="" selected>Escolha o estado</option>`}${ufs.map((u) => `<option value="${esc(u)}"${u === S.uf ? " selected" : ""}>${esc(nomeUf(u))} (${esc(u)})</option>`).join("")}</select>`;
  }
  if (S.escopo === "cidade") {
    return `<div class="campo-cidade aberta">
      <label for="simCidade">Cidade <small>(mín. 3 letras)</small></label>
      <input type="text" id="simCidade" placeholder="ex.: Uberlândia, Salvador, São Paulo…" autocomplete="off" value="${esc(S.cidadeNome)}"
             role="combobox" aria-expanded="false" aria-controls="simLista" aria-autocomplete="list">
      <ul class="lista-cidades" id="simLista" role="listbox" aria-label="Cidades encontradas" hidden></ul>
      <p class="sub" id="simMsg" hidden aria-live="polite"></p>
    </div>`;
  }
  return "";
}

function htmlConta(S, r) {
  const t = S.esc.t;
  const [pre, num] = fraseDe(r);
  const grupos = r.grupos.map((g) => {
    const rot = rotuloGrupo(g, t);
    const id = `sim-${g.id}`;
    return `<li class="sim-grupo">
      <label for="${id}">${esc(rot.nome)}</label>
      <span class="sim-tot">${esc(rot.sub)}</span>
      <div class="sim-ctl">
        <input type="range" id="${id}" min="0" max="100" step="1" value="${g.pct}" data-sim-id="${esc(g.id)}" aria-describedby="${id}-o">
        <output id="${id}-o" for="${id}" class="sim-saida"></output>
      </div>
    </li>`;
  }).join("");
  return `
    <div class="sim-corpo">
      <div class="sim-resultado" aria-hidden="true">
        <div class="sim-placar" data-tam="${tamanho(r)}">
          <p class="sim-lado lula"><span class="sim-num" data-sim-n="lula">${fmt(r.lula)}</span><span class="sim-nome">Lula</span></p>
          <span class="sim-x">×</span>
          <p class="sim-lado flavio"><span class="sim-num" data-sim-n="flavio">${fmt(r.flavio)}</span><span class="sim-nome">${B}</span></p>
        </div>
        <p class="sim-frase ${r.tipo}" data-sim-n="frase">${esc(pre)} <b>${esc(num)}</b></p>
      </div>
      <div class="so-leitor" id="simVoz" aria-live="polite" aria-atomic="true"></div>
      <p class="sim-onde">Votos válidos no 1º turno, ${esc(S.esc.onde)}. ${fichaTse(2026)}</p>
      <div class="sim-leitura" id="simLeitura"></div>
      ${r.grupos.length ? `<h2 class="sim-h">De quem a gente busca voto</h2>
      <p class="sub sim-ajuda">Cada controle diz que parte do grupo passa a votar no Lula. Todos começam em zero: é o 1º turno como foi.</p>
      <ul class="sim-grupos">${grupos}</ul>` : `<p class="sub sim-ajuda">Aqui não sobrou ninguém de fora pra converter: todo mundo que podia votar votou em Lula ou ${B}.</p>`}
    </div>
    <div class="botoes sim-botoes">
      <button type="button" class="btn tinta" data-sim="zerar">Voltar ao 1º turno</button>
      <button type="button" class="btn" data-sim="zap">Mandar no WhatsApp</button>
      <button type="button" class="btn tinta" data-sim="card">Gerar card</button>
    </div>
    <p class="sim-status" id="simStatus" role="status" aria-live="polite"></p>
    <details class="sim-como">
      <summary>Como a conta é feita</summary>
      <p>Partimos do que aconteceu no 1º turno de 2026 (TSE): votos do Lula, votos do ${B}, quem votou em branco ou anulou, quem votou em outros candidatos e quem não foi votar.</p>
      <p>Cada controle pega o total de um grupo, aplica a porcentagem e soma o resultado aos votos do Lula. Os votos do ${B} não mudam: a conta nunca tira voto de ninguém.</p>
      <p>“Faltam” é quanto o Lula ainda precisa pra passar à frente (a diferença, mais um voto). Quando já passou, a conta mostra a folga. O “1 a cada” divide quem ainda está de fora pelo que falta.</p>
      <p>${S.esc.chave === "cidade" ? "Se a cidade não tem o detalhe por candidato, os outros candidatos entram juntos num controle só." : "Candidatos com menos de 1% dos votos válidos entram juntos em “outros nomes”."} Se não há o número de brancos e nulos, ele sai de quem podia votar, menos quem faltou, menos os votos válidos.</p>
      <p class="proc">${fichaTse(2026)}</p>
    </details>`;
}

const TEXTOS_CARD = {
  salvo: "Card salvo — é só postar no stories",
  semMenu: "Card salvo. Se não baixou, abra o site no Chrome ou no Safari.",
  toque: "Card pronto — toque de novo pra enviar",
};

/* o caminho do simulador no escopo de agora (só vale o que a pessoa escolheu: cidade ou estado) */
const caminhoDe = (S) => caminhoSimulador(S.escopo === "cidade" ? { cd: S.cd } : S.escopo === "uf" ? { uf: S.uf } : {});
const urlDoCenario = (S) => location.origin + caminhoDe(S);

/* ---------- montagem ---------- */
let memoria = null; // { chave, pcts }: o "voltar" reencontra o cenário que a pessoa tinha montado
let desmonta = null;

export function soltarSimulador() {
  if (desmonta) { desmonta(); desmonta = null; }
}

/* params: { cd, uf } da URL; hooks: { restaurar, aoEscopo(url), aoPronto() }. Solta a montagem anterior, se houver;
   quem sai da tela chama soltarSimulador. */
export function montarSimulador(raiz, params = {}, hooks = {}) {
  soltarSimulador();
  const S = {
    escopo: params.cd ? "cidade" : params.uf ? "uf" : "brasil",
    uf: params.uf || "", cd: params.cd || "", cidadeNome: "",
    esc: null, pcts: {}, r: null, token: 0,
  };
  raiz.innerHTML = htmlShell(S.escopo);
  const sec = raiz.querySelector("#cartaz-sim");
  const $ = (s) => sec.querySelector(s);
  const vivo = () => sec.isConnected;
  let vozTimer = null;
  let ocupado = false;
  let restaurar = !!hooks.restaurar;
  let soltarCampo = null; // desliga o autocomplete da cidade (ouvintes no documento)

  track("simulador_abrir", { escopo: S.escopo });

  const chaveDe = () => `${S.escopo}:${S.escopo === "cidade" ? S.cd : S.escopo === "uf" ? S.uf : ""}`;
  const avisar = (msg) => { const el = $("#simStatus"); if (el) el.textContent = msg; };
  const aoEscopo = () => { if (hooks.aoEscopo) hooks.aoEscopo(caminhoDe(S)); };

  /* ----- leitura da conta (números, textos, controles) ----- */
  function pintar({ voz = true } = {}) {
    const r = S.r = simular(S.esc.t, S.pcts);
    const n = (k) => $(`[data-sim-n="${k}"]`);
    if (!n("lula")) return;
    $(".sim-placar").dataset.tam = tamanho(r);
    n("lula").textContent = fmt(r.lula);
    n("flavio").textContent = fmt(r.flavio);
    const [pre, num] = fraseDe(r);
    const fr = n("frase");
    fr.className = `sim-frase ${r.tipo}`;
    fr.innerHTML = `${esc(pre)} <b>${esc(num)}</b>`;
    const leitura = linhasLeitura(r, S.esc);
    $("#simLeitura").innerHTML = leitura.map((l) => `<p>${esc(l)}</p>`).join("");
    r.grupos.forEach((g) => {
      const inp = $(`#sim-${g.id}`);
      if (!inp) return;
      const v = g.votos;
      inp.value = String(g.pct);
      inp.setAttribute("aria-valuetext", `${g.pct} por cento, ${v === 0 ? "nenhum voto" : plural(v, "voto", "votos")} pro Lula`);
      const o = $(`#sim-${g.id}-o`);
      if (o) o.innerHTML = `<b>${g.pct}%</b> = ${v === 0 ? "nenhum voto" : plural(v, "voto", "votos")} pro Lula`;
      inp.style.setProperty("--p", `${g.pct}%`);
    });
    memoria = { chave: chaveDe(), pcts: { ...S.pcts } };
    if (voz) {
      clearTimeout(vozTimer);
      // o leitor de tela recebe a conta pronta, e não cada passo do controle
      vozTimer = setTimeout(() => {
        const el = $("#simVoz");
        if (el) el.textContent = textoVoz(S.esc, r, leitura);
      }, 500);
    }
  }

  /* ----- carregar o escopo ----- */
  function mostrarConta(estado, extra = "") {
    const box = $("#simConta");
    if (estado === "carregando") box.innerHTML = `<p class="sim-espera" role="status">Colando a conta…</p>`;
    else if (estado === "vazio") box.innerHTML = `<p class="sub">${esc(extra)}</p>`;
    else if (estado === "erro") {
      box.innerHTML = `<p role="alert"><span class="etiqueta-erro">${esc(extra)}</span></p><div class="botoes"><button type="button" class="btn" data-sim="tentar">Tentar de novo</button></div>`;
    }
  }

  async function carregar() {
    const token = ++S.token;
    S.esc = S.r = null; S.pcts = {};
    if (S.escopo === "cidade" && !$("#simCidade")) ligarCampoCidade(); // o campo aparece já, antes de a cidade chegar
    mostrarConta("carregando");
    const res = await resolverEscopo[S.escopo](S).catch((erro) => ({ erro }));
    if (token !== S.token || !vivo()) return;
    if (res.erro) { mostrarConta("erro", msgErro(res.erro, S.escopo)); return; }
    if (res.tot && !$("#simUf")) $("#simCampo").innerHTML = htmlCampo(S, res.tot);
    if (res.cidade) {
      S.cidadeNome = res.cidade.nome;
      const campo = $("#simCidade");
      if (campo && !campo.value) campo.value = res.cidade.nome;
    }
    if (!res.esc) {
      if (S.escopo === "uf") S.uf = "";
      mostrarConta("vazio", FALTA_ESCOLHER[S.escopo]);
      return;
    }
    S.esc = res.esc;
    if (!temPlacar(S.esc.t)) { mostrarConta("vazio", "Não tenho o placar do 1º turno pra este lugar."); return; }
    S.esc.t = normalizarTotais(S.esc.t);
    if (restaurar && memoria && memoria.chave === chaveDe()) S.pcts = { ...memoria.pcts };
    restaurar = false; // vale só para a primeira conta da tela
    S.r = simular(S.esc.t, S.pcts);
    $("#simConta").innerHTML = htmlConta(S, S.r);
    pintar({ voz: false });
    if (hooks.aoPronto) hooks.aoPronto();
  }

  /* ----- cidade: autocomplete (combobox) ----- */
  function ligarCampoCidade() {
    $("#simCampo").innerHTML = htmlCampo(S, null);
    const campo = $("#simCidade");
    if (!campo) return;
    soltarCampo = autocompleteCidade({
      campo, lista: $("#simLista"), msg: $("#simMsg"), prefixoId: "sim-opt-", vivo,
      aoEscolher: (c) => {
        S.cd = String(c.cd); S.cidadeNome = c.nome;
        aoEscopo();
        carregar();
      },
    }).soltar;
  }
  /* o campo do escopo (estado ou cidade) é desmontado junto com os ouvintes que prendeu no documento */
  function limparCampo() {
    if (soltarCampo) { soltarCampo(); soltarCampo = null; }
    $("#simCampo").innerHTML = "";
  }

  /* ----- escopo ----- */
  sec.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.matches('input[name="simEscopo"]')) {
      S.escopo = t.value;
      limparCampo();
    } else if (t.id === "simUf") S.uf = t.value;
    else return;
    aoEscopo();
    carregar();
  });

  /* ----- controles ----- */
  sec.addEventListener("input", (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement) || t.type !== "range" || !S.esc) return;
    S.pcts[t.dataset.simId] = Number(t.value);
    pintar();
  });

  /* ----- botões ----- */
  async function gerarCard() {
    if (!S.r || ocupado) return;
    const k = `${chaveDe()}:${JSON.stringify(S.pcts)}`;
    ocupado = true;
    try {
      let blob = prontaDe(k);
      if (!blob) {
        avisar("Desenhando o card…");
        const canvas = await desenharCard(S.esc, S.r);
        blob = canvas ? await paraBlob(canvas, "image/png") : null;
        if (canvas) canvas.width = canvas.height = 0;
        if (!blob) { avisar("Não deu pra gerar o card — tenta de novo."); return; }
      }
      track("simulador_card", { escopo: S.escopo });
      await compartilharPng({
        blob, nome: "leva-lula-simulador.png", k, avisar, textos: TEXTOS_CARD, texto: `Leva Lula — simulador da virada\n${urlDoCenario(S)}`,
      });
    } catch (e) {
      avisar("Não deu pra gerar o card — tenta de novo.");
    } finally {
      ocupado = false;
    }
  }

  sec.addEventListener("click", (ev) => {
    const b = ev.target instanceof Element && ev.target.closest("[data-sim]");
    if (!b) return;
    const acao = b.dataset.sim;
    if (acao === "tentar") { carregar(); return; }
    if (acao === "zerar") {
      S.pcts = {};
      pintar();
      avisar("Voltou ao 1º turno: tudo em zero.");
      return;
    }
    if (acao === "zap" && S.r) {
      disparar(b, "bateu", 200);
      track("simulador_zap", { escopo: S.escopo });
      abrirZap(textoZap(S.esc, S.r) + "\n" + urlDoCenario(S));
      return;
    }
    if (acao === "card") { disparar(b, "bateu", 200); gerarCard(); }
  });

  desmonta = () => {
    S.token++;
    limparCampo();
    clearTimeout(vozTimer);
  };

  carregar();
}
