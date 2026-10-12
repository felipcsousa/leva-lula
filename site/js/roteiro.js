/* "Como puxar a conversa": roteiro por preocupação (grupo "tema") ou por quem a pessoa é (grupo "perfil"), na página do bairro.
   Conteúdo + render + interação (um roteiro aberto por vez, no mesmo lugar, vindo de qualquer um dos dois grupos). Sem persistência.
   Regra de conteúdo: nenhum número ou fato inventado. Os únicos números são os da API (placar do bairro,
   diag.dif_votos / virada_votos / perdeu, cidade.feitos) e cada um leva ficha de fonte. Sem o dado local,
   a frase correspondente simplesmente não existe. */
import { esc, fmtMi, invLula, pct, plural, nomeBairro, lider, norm } from "./formato.js";
import { track } from "./rastro.js";
import { disparar, podeAnimar } from "./movimento.js";
import { QUANDO } from "./segundo-turno.js";

const FIXA = "Primeiro escute. Ninguém muda de voto levando bronca — e a renda do bairro não diz quem está na sua frente.";

/* cada passo é uma lista de pedaços; um pedaço é texto puro ou { n: texto em destaque } ou { ficha } */
const t = (s) => ({ t: s });
const n = (s) => ({ n: s });

/* ---------- dados locais (todos condicionais) ---------- */
function periodoDe(f) {
  const m = String((f && f.periodo) || "").match(/(\d{4})\D+(\d{4})/);
  return m ? { rot: `entre ${m[1]} e ${m[2]}`, txt: `${m[1]}–${m[2]}` } : { rot: "", txt: "" };
}

const fichaFeitos = (f, per) => `${(f && f.fonte) || "Tesouro Transparente (STN)"}${per.txt ? " · " + per.txt : ""}`;

function ponteTrabalho(e) {
  const f = e.cidade && e.cidade.feitos;
  const il = invLula(f);
  if (!il) return null;
  return { pedacos: [t(" O governo Lula investiu "), n(fmtMi(il.v)), t(` em ${e.cidade.nome} (${il.rot}).`)], ficha: fichaFeitos(f, { txt: il.rot }) };
}

function pontePorFuncao(e) {
  const f = e.cidade && e.cidade.feitos;
  const tf = (f && f.investimentos && f.investimentos.top_funcoes) || {};
  const val = {};
  Object.keys(tf).forEach((k) => { val[norm(k)] = Number(tf[k]); });
  const saude = val.SAUDE > 0 ? val.SAUDE : null, edu = val.EDUCACAO > 0 ? val.EDUCACAO : null;
  if (saude == null && edu == null) return null;
  const per = periodoDe(f);
  const p = [t(` Em ${e.cidade.nome}, o investimento federal em `)];
  if (saude != null) p.push(t("saúde foi de "), n(fmtMi(saude)));
  if (saude != null && edu != null) p.push(t(" e em educação, "), n(fmtMi(edu)));
  else if (edu != null) p.push(t("educação foi de "), n(fmtMi(edu)));
  p.push(t(per.txt ? ` (${per.txt}).` : "."));
  return { pedacos: p, ficha: fichaFeitos(f, per) };
}

function pontePeso(e) {
  const b = e.bairro;
  if (!b || b.p_lula == null || b.p_flavio == null || b.tipo === "sem_dado") return null;
  const d = b.diag || {};
  const nome = b.nome ? nomeBairro(b) : "";
  const inicio = nome ? `No bairro ${nome}, a diferença foi de ` : "Aqui, a diferença foi de ";
  const dif = d.dif_votos != null ? d.dif_votos : Math.abs((b.lula || 0) - (b.flavio || 0));
  const ld = lider(b);
  const p = [];
  if (ld === "flavio" && d.virada_votos != null) {
    const v = d.virada_votos;
    p.push(t(" " + inicio), n(plural(dif, "voto", "votos")), t(". Se "),
      n(plural(v, "pessoa", "pessoas")), t(` ${v === 1 ? "trocar" : "trocarem"} o voto para o Lula, Lula ganha aqui.`));
  } else if (ld === "lula") {
    p.push(t(" " + inicio), n(plural(dif, "voto", "votos")), t("."));
  }
  const pd = d.perdeu;
  if (pd && pd.lula22 != null) p.push(t(" Em 2022 Lula teve "), n(pct(pd.lula22)), t(nome ? " no bairro; hoje tem " : " aqui; hoje tem "), n(pct(b.p_lula)), t("."));
  if (!p.length) return null;
  return { pedacos: p, ficha: pd ? "TSE · 1º turno 2022 × 2026" : "TSE · 1º turno 2026" };
}

/* ---------- registro ----------
   Perfis e temas têm a mesma forma (roteiro completo de 4 passos); `grupo` diz a fileira de botões e o nome do evento de rastro
   (`roteiro_perfil` / `roteiro_tema`). O botão, o painel e o "copiar" são os mesmos nos dois.
   TEMAS: a preocupação da pessoa. PERFIS: o que ela fez no 1º turno; `tipos` são os grupos de votos-a-buscar.js que levam a
   cada perfil (a linha clicada em "De onde pode vir o voto"). `{quem}` vira o nome do candidato dessa linha; sem nome, vira
   "outro candidato". Nada aqui afirma coisa sobre candidato nenhum. */
const TEMAS = [
  {
    grupo: "tema", id: "custo", rotulo: "Preço da comida",
    abra: "O que mais pesou no seu bolso este ano?",
    escute: "Deixe a pessoa contar. Não discuta o preço que ela sente no mercado: sobre a própria vida, ela tem razão.",
    ponte: "Pergunte o que melhorou e o que piorou em casa. Depois fale do que você mesmo usa ou conhece de perto: o aumento do salário mínimo, a nova faixa de isenção do Imposto de Renda, o remédio de graça na Farmácia Popular.",
    feche: "Pensando no seu bolso, quem você acha que cuida melhor disso nos próximos quatro anos?",
  },
  {
    grupo: "tema", id: "trabalho", rotulo: "Emprego e renda",
    abra: "Como está o trabalho pra você e pra sua família?",
    escute: "Bico, aplicativo, carteira assinada, negócio próprio: cada um tem uma dor diferente. Descubra qual é antes de falar.",
    ponte: "Fale de coisa concreta e próxima, não de estatística nacional.",
    local: ponteTrabalho,
    feche: "O que precisaria acontecer pra você sentir que o trabalho melhorou?",
  },
  {
    grupo: "tema", id: "seguranca", rotulo: "Segurança",
    abra: "Você se sente seguro aqui no bairro? O que mudou nos últimos anos?",
    escute: "Medo é real, não se rebate com número. Pergunte o que aconteceu com ela ou com alguém próximo.",
    ponte: "Seja honesto: a polícia na rua é responsabilidade principalmente do governo do estado. Pergunte o que a pessoa espera do presidente e o que espera do governador — e não prometa o que presidente não entrega.",
    feche: "Além de polícia, o que faria este bairro mais seguro pra criar filho?",
  },
  {
    grupo: "tema", id: "saude", rotulo: "Saúde e escola",
    abra: "Como está o posto de saúde e a escola daqui?",
    escute: "Anote a reclamação: ela vale mais que qualquer argumento seu. Se for problema da prefeitura ou do estado, diga isso sem defender ninguém.",
    local: pontePorFuncao,
    ponte: "Pergunte se isso chegou até ali — e escute a resposta.",
    ponteSemLocal: "Pergunte o que a pessoa acha que falta no posto e na escola — e escute a resposta.",
    feche: "O que você mais quer ver funcionando aqui: o posto, a escola ou a creche?",
  },
  {
    grupo: "tema", id: "fe", rotulo: "Família e fé",
    abra: "O que você mais quer para os seus filhos e netos?",
    escute: "Não discuta religião e não corrija a fé de ninguém. Respeite, mesmo discordando.",
    ponte: "Fale do que protege a família no dia a dia: comida na mesa, escola, remédio, trabalho. Conte a sua própria história, não a de um político.",
    feche: "Qual governo deixou a vida da sua família mais tranquila?",
  },
  {
    grupo: "tema", id: "descrenca", rotulo: "Político é tudo igual",
    abra: "Você acha que seu voto muda alguma coisa?",
    escute: "Decepção não é ignorância. Pergunte com o que a pessoa se decepcionou.",
    ponte: "",
    local: pontePeso, localDepois: " Cada voto deste bairro pesa.",
    feche: "Se dependesse só deste bairro, o que você ia querer que mudasse?",
  },
];

const PERFIS = [
  {
    grupo: "perfil", tipos: ["faltou"], id: "faltou", rotulo: "Não foi votar",
    abra: "No primeiro turno o dia apertou pra muita gente. Como foi o seu?",
    escute: "Não cobre e não dê bronca. Pode ser trabalho, distância, doença, cansaço ou desânimo: descubra qual é e escute até o fim.",
    ponte: `O segundo turno é ${QUANDO.votacao}. Votar é rápido: ir, votar e voltar. Se o problema for distância ou horário, ajude a pessoa a se organizar. Pergunte se ela sabe onde vota: o local está no título de eleitor.`,
    local: pontePeso,
    feche: `Dá pra você ir no ${QUANDO.votacaoCurta}? Qual horário fica melhor pra você?`,
  },
  {
    grupo: "perfil", tipos: ["branco", "brnu"], id: "branco", rotulo: "Votou em branco",
    abra: "Dá pra entender quem não se sentiu representado. O que pesou na sua decisão no primeiro turno?",
    escute: "A bronca com a política é legítima: não defenda político nem discuta. Deixe a pessoa falar até o fim e repita com as suas palavras o que ouviu.",
    ponte: "Agora são só dois nomes. Leve a conversa pro concreto da vida dela: o que precisa funcionar perto de casa? Posto, escola, ônibus, preço no mercado. Fale do que a pessoa usa, não de política.",
    local: pontePorFuncao,
    feche: "Se for escolher só pensando na sua casa, o que pesa mais pra você? Sem pressa.",
  },
  {
    grupo: "perfil", tipos: ["nulo"], id: "nulo", rotulo: "Anulou o voto",
    abra: "Teve alguma coisa na hora de votar, ou foi um protesto mesmo?",
    escute: "Respeite a bronca: é um jeito de dizer que não se sente representado. Não discuta e não explique o que ela “deveria” ter feito.",
    ponte: "Se foi dúvida na urna, diga que agora são só dois nomes na tela e que dá pra conferir antes de confirmar. Se foi protesto, não discuta: traga pro concreto, o que precisa melhorar aqui perto.",
    feche: "O que precisaria melhorar aqui perto pra você sentir que valeu a pena votar?",
  },
  {
    grupo: "perfil", tipos: ["outro", "outros-nomes"], id: "outro", rotulo: "Votou em outro nome",
    abra: "Quem votou em {quem} no primeiro turno costuma ter um bom motivo. Qual foi o seu?",
    escute: "Não fale mal de {quem} nem de ninguém que a pessoa escolheu: ela entende como ataque a ela. Escute o motivo e reconheça o que fizer sentido.",
    ponte: "Descubra o que ela buscava em {quem} e ligue ao concreto: o que espera que melhore no dia a dia? Fale só do que você mesmo viu ou usa e, se ajudar, aponte os feitos com fonte que aparecem mais abaixo nesta página.",
    local: ponteTrabalho,
    feche: "Dos dois que sobraram, qual chega mais perto do que você buscava? Sem pressa.",
  },
];

const nomeLimpo = (nome) => String(nome || "").replace(/\s+/g, " ").trim().slice(0, 60);
const dizer = (s, nome) => s.replace(/\{quem\}/g, nome || "outro candidato");

/* perfis primeiro, como aparecem na tela */
const ROTEIROS = [...PERFIS, ...TEMAS];
const FILEIRAS = [
  { grupo: "perfil", id: "rotPerfisT", titulo: "Com quem você vai falar?" },
  { grupo: "tema", id: "rotTemasT", titulo: "Ou comece pela preocupação dela" },
];
const achar = (id) => ROTEIROS.find((r) => r.id === id) || null;
/* o perfil a que um grupo de votos-a-buscar.js leva (ver `tipos`) */
export const perfilDoGrupo = (tipo) => PERFIS.find((p) => p.tipos.includes(tipo));
export const rotuloDe = (r, nome) => (r.id === "outro" && nome ? `Votou em ${nome}` : r.rotulo);

const ROTULO_PASSOS = ["Abra com", "Escute", "Ponte", "Feche com"];

/* monta os 4 passos do roteiro (tema ou perfil) com os dados locais que existirem; cada passo = { rotulo, pedacos, ficha } */
function passosDo(r, e, nome = "") {
  const local = r.local ? r.local(e) : null;
  let ponte, ficha = local ? local.ficha : "";
  if (r.id === "saude") {
    // o dado vem antes do convite à conversa; sem o dado, o convite fala só do posto e da escola
    ponte = local ? [...local.pedacos, t(" " + r.ponte)] : [t(r.ponteSemLocal)];
  } else if (r.id === "descrenca") {
    ponte = local ? [...local.pedacos, t(r.localDepois)] : [t(r.localDepois.trimStart())];
  } else {
    ponte = [t(r.ponte), ...(local ? local.pedacos : [])];
  }
  const falar = (ps) => ps.map((p) => (p.t != null ? t(dizer(p.t, nome)) : p));
  return [
    { rotulo: ROTULO_PASSOS[0], pedacos: falar([t(r.abra)]), ficha: "" },
    { rotulo: ROTULO_PASSOS[1], pedacos: falar([t(r.escute)]), ficha: "" },
    { rotulo: ROTULO_PASSOS[2], pedacos: falar(ponte), ficha },
    { rotulo: ROTULO_PASSOS[3], pedacos: falar([t(r.feche)]), ficha: "" },
  ];
}

const textoPuro = (pedacos) => pedacos.map((p) => p.t ?? p.n).join("").replace(/\s+/g, " ").trim();

/* texto puro do roteiro composto, para copiar e colar no zap */
function textoDoRoteiro(r, e, nome = "") {
  const linhas = passosDo(r, e, nome).map((p, i) =>
    `${i + 1}. ${p.rotulo}: ${textoPuro(p.pedacos)}${p.ficha ? ` (Fonte: ${p.ficha})` : ""}`);
  return `Como puxar a conversa — ${rotuloDe(r, nome)}\n\n${linhas.join("\n")}`;
}

/* texto do roteiro aberto em `painel` (o `.rot-papel`), ou "" se não há roteiro aberto */
export function textoDoPainel(painel, e) {
  const item = achar(painel.dataset.aberto);
  return item ? textoDoRoteiro(item, e, painel.dataset.nome || "") : "";
}

/* ---------- render ---------- */
const temCopiar = () => !!(navigator.clipboard && typeof navigator.clipboard.writeText === "function");

function htmlPedacos(ps) {
  return ps.map((p) => (p.n != null ? `<b>${esc(p.n)}</b>` : esc(p.t))).join("");
}

function htmlPainel(r, e, nome = "") {
  const passos = passosDo(r, e, nome).map((p) =>
    `<li><span class="rot-rot">${esc(p.rotulo)}</span><p>${htmlPedacos(p.pedacos)}${p.ficha ? ` <span class="ficha mini">${esc(p.ficha)}</span>` : ""}</p></li>`).join("");
  return `<h3 class="rot-tema">${esc(rotuloDe(r, nome))}</h3>
    <ol class="rot-passos">${passos}</ol>
    <div class="botoes">
      ${temCopiar() ? `<button type="button" class="btn tinta" data-copiar>Copiar roteiro</button>` : ""}
      <button type="button" class="btn tinta" data-zap="roteiro">Mandar roteiro no zap</button>
    </div>`;
}

export function htmlRoteiro(e) {
  if (!e.bairro) return "";
  const botao = (m) =>
    `<button type="button" class="rot-tema-btn" id="rot-b-${m.id}" data-roteiro="${m.id}" aria-expanded="false" aria-controls="roteiroPainel">${esc(m.rotulo)}</button>`;
  const fileira = ({ grupo, id, titulo }) => `<p class="rot-grupo" id="${id}">${titulo}</p>
    <div class="rot-temas" role="group" aria-labelledby="${id}">${ROTEIROS.filter((m) => m.grupo === grupo).map(botao).join("")}</div>`;
  return `
  <section class="cartaz roteiro rasgo-topo torto-a" id="roteiro" data-indice="Conversa" aria-labelledby="roteiroT">
    <h2 id="roteiroT" tabindex="-1">Como puxar a conversa</h2>
    <p class="rot-fixa">${esc(FIXA)}</p>
    ${FILEIRAS.map(fileira).join("\n    ")}
    <div class="rot-papel" id="roteiroPainel" role="region" hidden></div>
    <p class="rot-status" role="status" aria-live="polite"></p>
  </section>`;
}

/* ---------- interação (delegação no #resultado; lê o estado no momento do clique) ---------- */
/* só o botão do roteiro `id` fica expandido (null: nenhum) */
function marcar(sec, id) {
  sec.querySelectorAll("[data-roteiro]").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.roteiro === id)));
}

function fechar(sec) {
  const painel = sec.querySelector("#roteiroPainel");
  marcar(sec, null);
  painel.hidden = true; painel.innerHTML = ""; painel.removeAttribute("aria-labelledby");
  delete painel.dataset.aberto; delete painel.dataset.nome;
}

function preencher(sec, item, e, nome) {
  const painel = sec.querySelector("#roteiroPainel");
  marcar(sec, item.id);
  sec.querySelector(".rot-status").textContent = "";
  painel.innerHTML = htmlPainel(item, e, nome);
  painel.setAttribute("aria-labelledby", `rot-b-${item.id}`);
  painel.dataset.aberto = item.id;
  painel.dataset.nome = nome;
  painel.hidden = false;
  disparar(painel, "colando", 520);
}

/* Abre o roteiro `id` (perfil ou tema); só um fica aberto, vindo de qualquer grupo. `nome` é o candidato da linha clicada em
   "De onde pode vir o voto" (só conta no perfil "outro"). Sem `rolar`, o painel só sobe se ficou fora da vista (celular);
   com `rolar` (clique vindo de fora do cartão), sobe sempre e o foco vai ao botão do roteiro. Devolve false se não houver roteiro. */
function abrirRoteiro(raiz, e, id, nome = "", { rolar = false } = {}) {
  const sec = raiz.querySelector("#roteiro");
  const item = achar(id);
  if (!sec || !item || !e || !e.bairro) return false;
  const quem = item.id === "outro" ? nomeLimpo(nome) : "";
  const painel = sec.querySelector("#roteiroPainel");
  const mudou = painel.hidden || painel.dataset.aberto !== item.id;
  if (mudou || (painel.dataset.nome || "") !== quem) preencher(sec, item, e, quem);
  if (mudou) track(`roteiro_${item.grupo}`, { [item.grupo]: item.id });
  if (!rolar) {
    // o painel fica depois das duas fileiras de botões: se ficou fora da vista (celular), traz para o topo da tela
    if (painel.getBoundingClientRect().top > innerHeight * 0.6) painel.scrollIntoView({ behavior: podeAnimar() ? "smooth" : "auto", block: "start" });
    return true;
  }
  painel.scrollIntoView({ behavior: podeAnimar() ? "smooth" : "auto", block: "start" });
  const btn = sec.querySelector(`#rot-b-${item.id}`);
  if (btn) btn.focus({ preventScroll: true });
  return true;
}

export function ligarRoteiro(raiz, lerEstado) {
  let tempo = null;
  raiz.addEventListener("click", (ev) => {
    const alvo = ev.target instanceof Element ? ev.target : null;
    if (!alvo) return;

    const btn = alvo.closest("[data-roteiro]");
    if (btn) {
      const e = lerEstado();
      if (!e || !e.bairro) return;
      const sec = btn.closest("#roteiro");
      // fora do cartão: a linha de "De onde pode vir o voto" (data-nome = candidato, quando há)
      if (!sec) { abrirRoteiro(raiz, e, btn.dataset.roteiro, btn.dataset.nome, { rolar: true }); return; }
      if (btn.getAttribute("aria-expanded") === "true") { fechar(sec); sec.querySelector(".rot-status").textContent = ""; return; }
      abrirRoteiro(raiz, e, btn.dataset.roteiro);
      return;
    }

    if (!alvo.closest("[data-copiar]")) return;
    const sec = alvo.closest("#roteiro");
    const e = lerEstado();
    if (!sec || !e || !e.bairro) return;
    const painel = sec.querySelector("#roteiroPainel");
    const status = sec.querySelector(".rot-status");
    const texto = textoDoPainel(painel, e);
    if (!texto) return;
    clearTimeout(tempo);
    // limpa e reatribui no quadro seguinte: o leitor de tela reanuncia "Copiado" a cada clique
    const ok = () => {
      status.textContent = "";
      requestAnimationFrame(() => setTimeout(() => {
        status.textContent = "Copiado";
        tempo = setTimeout(() => { status.textContent = ""; }, 2500);
      }, 30));
    };
    const falhou = () => { status.textContent = "Não consegui copiar — selecione o texto e copie."; };
    try {
      navigator.clipboard.writeText(texto).then(ok, falhou);
    } catch (err) { falhou(); }
  });
}
