/* "Como puxar a conversa": roteiro por preocupação, na página do bairro.
   Conteúdo + render + interação (um tema aberto por vez, no mesmo lugar). Sem persistência.
   Regra de conteúdo: nenhum número ou fato inventado. Os únicos números são os da API (placar do bairro,
   diag.dif_votos / virada_votos / perdeu, cidade.feitos) e cada um leva ficha de fonte. Sem o dado local,
   a frase correspondente simplesmente não existe. */
import { B, esc, fmtMi, invLula, pct, plural, nomeBairro, lider, norm } from "./formato.js";
import { track } from "./rastro.js";
import { disparar } from "./movimento.js";

export const FIXA = "Primeiro escute. Ninguém muda de voto levando bronca — e a renda do bairro não diz quem está na sua frente.";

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

/* ---------- temas ---------- */
const TEMAS = [
  {
    id: "custo", rotulo: "Preço da comida",
    abra: "O que mais pesou no seu bolso este ano?",
    escute: "Deixe a pessoa contar. Não discuta o preço que ela sente no mercado: sobre a própria vida, ela tem razão.",
    ponte: "Pergunte o que melhorou e o que piorou em casa. Depois fale do que você mesmo usa ou conhece de perto: o aumento do salário mínimo, a nova faixa de isenção do Imposto de Renda, o remédio de graça na Farmácia Popular.",
    feche: "Pensando no seu bolso, quem você acha que cuida melhor disso nos próximos quatro anos?",
  },
  {
    id: "trabalho", rotulo: "Emprego e renda",
    abra: "Como está o trabalho pra você e pra sua família?",
    escute: "Bico, aplicativo, carteira assinada, negócio próprio: cada um tem uma dor diferente. Descubra qual é antes de falar.",
    ponte: "Fale de coisa concreta e próxima, não de estatística nacional.",
    local: ponteTrabalho,
    feche: "O que precisaria acontecer pra você sentir que o trabalho melhorou?",
  },
  {
    id: "seguranca", rotulo: "Segurança",
    abra: "Você se sente seguro aqui no bairro? O que mudou nos últimos anos?",
    escute: "Medo é real, não se rebate com número. Pergunte o que aconteceu com ela ou com alguém próximo.",
    ponte: "Seja honesto: a polícia na rua é responsabilidade principalmente do governo do estado. Pergunte o que a pessoa espera do presidente e o que espera do governador — e não prometa o que presidente não entrega.",
    feche: "Além de polícia, o que faria este bairro mais seguro pra criar filho?",
  },
  {
    id: "saude", rotulo: "Saúde e escola",
    abra: "Como está o posto de saúde e a escola daqui?",
    escute: "Anote a reclamação: ela vale mais que qualquer argumento seu. Se for problema da prefeitura ou do estado, diga isso sem defender ninguém.",
    local: pontePorFuncao,
    ponte: "Pergunte se isso chegou até ali — e escute a resposta.",
    ponteSemLocal: "Pergunte o que a pessoa acha que falta no posto e na escola — e escute a resposta.",
    feche: "O que você mais quer ver funcionando aqui: o posto, a escola ou a creche?",
  },
  {
    id: "fe", rotulo: "Família e fé",
    abra: "O que você mais quer para os seus filhos e netos?",
    escute: "Não discuta religião e não corrija a fé de ninguém. Respeite, mesmo discordando.",
    ponte: "Fale do que protege a família no dia a dia: comida na mesa, escola, remédio, trabalho. Conte a sua própria história, não a de um político.",
    feche: "Qual governo deixou a vida da sua família mais tranquila?",
  },
  {
    id: "descrenca", rotulo: "Político é tudo igual",
    abra: "Você acha que seu voto muda alguma coisa?",
    escute: "Decepção não é ignorância. Pergunte com o que a pessoa se decepcionou.",
    ponte: "",
    local: pontePeso, localDepois: " Cada voto deste bairro pesa.",
    feche: "Se dependesse só deste bairro, o que você ia querer que mudasse?",
  },
];

export const ROTULO_PASSOS = ["Abra com", "Escute", "Ponte", "Feche com"];

/* monta os 4 passos do tema com os dados locais que existirem; cada passo = { rotulo, pedacos, ficha } */
export function passosDo(tema, e) {
  const local = tema.local ? tema.local(e) : null;
  let ponte, ficha = local ? local.ficha : "";
  if (tema.id === "saude") {
    // o dado vem antes do convite à conversa; sem o dado, o convite fala só do posto e da escola
    ponte = local ? [...local.pedacos, t(" " + tema.ponte)] : [t(tema.ponteSemLocal)];
  } else if (tema.id === "descrenca") {
    ponte = local ? [...local.pedacos, t(tema.localDepois)] : [t(tema.localDepois.trimStart())];
  } else {
    ponte = [t(tema.ponte), ...(local ? local.pedacos : [])];
  }
  return [
    { rotulo: ROTULO_PASSOS[0], pedacos: [t(tema.abra)], ficha: "" },
    { rotulo: ROTULO_PASSOS[1], pedacos: [t(tema.escute)], ficha: "" },
    { rotulo: ROTULO_PASSOS[2], pedacos: ponte, ficha },
    { rotulo: ROTULO_PASSOS[3], pedacos: [t(tema.feche)], ficha: "" },
  ];
}

const textoPuro = (pedacos) => pedacos.map((p) => p.t ?? p.n).join("").replace(/\s+/g, " ").trim();

/* texto puro do tema, para copiar e colar no zap */
export function textoDoTema(tema, e) {
  const linhas = passosDo(tema, e).map((p, i) =>
    `${i + 1}. ${p.rotulo}: ${textoPuro(p.pedacos)}${p.ficha ? ` (Fonte: ${p.ficha})` : ""}`);
  return `Como puxar a conversa — ${tema.rotulo}\n\n${linhas.join("\n")}`;
}

/* ---------- render ---------- */
const temCopiar = () => !!(navigator.clipboard && typeof navigator.clipboard.writeText === "function");

function htmlPedacos(ps) {
  return ps.map((p) => (p.n != null ? `<b>${esc(p.n)}</b>` : esc(p.t))).join("");
}

export function htmlPainel(tema, e) {
  const passos = passosDo(tema, e).map((p) =>
    `<li><span class="rot-rot">${esc(p.rotulo)}</span><p>${htmlPedacos(p.pedacos)}${p.ficha ? ` <span class="ficha mini">${esc(p.ficha)}</span>` : ""}</p></li>`).join("");
  return `<h3 class="rot-tema">${esc(tema.rotulo)}</h3>
    <ol class="rot-passos">${passos}</ol>
    ${temCopiar() ? `<button type="button" class="btn tinta rot-copiar" data-copiar>Copiar roteiro</button>` : ""}`;
}

export function htmlRoteiro(e) {
  if (!e.bairro) return "";
  const botoes = TEMAS.map((m) =>
    `<button type="button" class="rot-tema-btn" id="rot-b-${m.id}" data-tema="${m.id}" aria-expanded="false" aria-controls="roteiroPainel">${esc(m.rotulo)}</button>`).join("");
  return `
  <section class="cartaz roteiro rasgo-topo torto-a" id="roteiro" data-indice="Conversa" aria-labelledby="roteiroT">
    <h2 id="roteiroT" tabindex="-1">Como puxar a conversa</h2>
    <p class="rot-fixa">${esc(FIXA)}</p>
    <div class="rot-temas" role="group" aria-label="Escolha a preocupação da pessoa">${botoes}</div>
    <div class="rot-papel" id="roteiroPainel" role="region" hidden></div>
    <p class="rot-status" role="status" aria-live="polite"></p>
  </section>`;
}

/* ---------- interação (delegação no #resultado; lê o estado no momento do clique) ---------- */
export function ligarRoteiro(raiz, lerEstado) {
  let tempo = null;
  raiz.addEventListener("click", (ev) => {
    const alvo = ev.target instanceof Element ? ev.target : null;
    if (!alvo) return;
    const sec = alvo.closest("#roteiro");
    if (!sec) return;
    const e = lerEstado();
    if (!e || !e.bairro) return;
    const painel = sec.querySelector("#roteiroPainel");
    const status = sec.querySelector(".rot-status");

    const btn = alvo.closest("[data-tema]");
    if (btn) {
      const tema = TEMAS.find((m) => m.id === btn.dataset.tema);
      if (!tema) return;
      const abrir = btn.getAttribute("aria-expanded") !== "true";
      sec.querySelectorAll("[data-tema]").forEach((b) => b.setAttribute("aria-expanded", String(b === btn && abrir)));
      status.textContent = "";
      if (!abrir) { painel.hidden = true; painel.innerHTML = ""; painel.removeAttribute("aria-labelledby"); return; }
      painel.innerHTML = htmlPainel(tema, e);
      painel.setAttribute("aria-labelledby", btn.id);
      painel.dataset.aberto = tema.id;
      painel.hidden = false;
      disparar(painel, "colando", 520);
      track("roteiro_tema", { tema: tema.id });
      return;
    }

    if (alvo.closest("[data-copiar]")) {
      const tema = TEMAS.find((m) => m.id === painel.dataset.aberto);
      if (!tema) return;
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
        navigator.clipboard.writeText(textoDoTema(tema, e)).then(ok, falhou);
      } catch (err) { falhou(); }
    }
  });
}
