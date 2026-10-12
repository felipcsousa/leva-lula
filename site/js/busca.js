/* Papelzinho de busca: CEP + autocomplete de cidade (combobox acessível). */
import * as api from "./api.js";
import { esc, norm } from "./formato.js";
import { autocompleteCidade } from "./cidade-combobox.js";
import { disparar } from "./movimento.js";
import { track } from "./rastro.js";

const $ = (s) => document.querySelector(s);

export function iniciarBusca({ aoCep, aoCidade, aoPerto }) {
  const el = {
    busca: $("#busca"), form: $("#formCep"), cep: $("#cep"), btn: $("#btn"),
    status: $("#status"), btnCidade: $("#btnCidade"), campo: $("#campoCidade"),
    cidade: $("#cidade"), lista: $("#listaCidades"), msg: $("#msgLista"),
    perto: $("#perto"), btnPerto: $("#btnPerto"),
  };

  /* ---------- status e carregamento ---------- */
  function texto(msg) { el.status.textContent = msg || ""; }
  function erro(msg, dica) {
    el.status.innerHTML = `<span class="etiqueta-erro">${esc(msg)}</span>${dica ? " " + esc(dica) : ""}`;
    disparar(el.busca, "nao", 300); // o papelzinho balança um "não" curto
  }
  function carregando(sim, msg) {
    el.btn.disabled = sim;
    el.busca.classList.toggle("colando", sim);
    el.form.setAttribute("aria-busy", String(sim)); // fora da região aria-live do status
    if (sim && msg) texto(msg);
  }

  /* ---------- CEP ---------- */
  el.cep.addEventListener("input", () => {
    el.cep.value = el.cep.value.replace(/\D/g, "").replace(/(\d{5})(\d)/, "$1-$2").slice(0, 9);
  });
  el.cep.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { el.cep.value = ""; el.cep.focus(); }
  });
  el.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const c = el.cep.value.replace(/\D/g, "");
    if (c.length !== 8) { texto("O CEP tem 8 dígitos — confere aí?"); el.cep.focus(); return; }
    carregando(true, "Colando o cartaz do seu bairro…");
    try { await aoCep(c); } finally { carregando(false); }
  });

  /* ---------- "Usar onde eu estou" ----------
     A posição só serve para achar o bairro: é arredondada (3 casas, ~110 m) antes de sair do aparelho e nunca vai
     para a URL do site, para o localStorage nem para o analytics (o evento leva só ok: true|false). */
  const arredonda = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
  /* falha de geolocalização vira erro tipado, como os da API: { tipo: "geo", code } (1 negou, 2 sem sinal, 3 demorou) */
  const posicao = () => new Promise((res, rej) =>
    navigator.geolocation.getCurrentPosition(res, (e) => rej({ tipo: "geo", code: e.code }), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }));
  const acharPerto = async () => {
    const pos = await posicao();
    return api.perto(arredonda(pos.coords.latitude), arredonda(pos.coords.longitude));
  };

  /* o que dizer quando o "Usar onde eu estou" não deu certo */
  function mensagemPerto(e) {
    if (e && e.tipo === "geo") {
      if (e.code === 1) texto("Sem problema. Digite o CEP.");
      else erro("Não consegui te achar agora.", "Digite o CEP.");
      el.cep.focus();
    } else if (e && e.tipo === "http" && e.status === 404) {
      erro("Não achei um bairro perto de você.", "Digite o CEP ou procure pela cidade.");
    } else {
      erro(api.mensagemErro(e));
    }
  }

  async function usarOndeEstou() {
    if (el.btnPerto.disabled) return;
    const rotulo = el.btnPerto.textContent;
    el.btnPerto.disabled = true;
    el.btnPerto.textContent = "Achando você…";
    carregando(true, "Achando o seu bairro…");
    try {
      const d = await acharPerto().then(
        (achou) => { track("perto_usar", { ok: true }); return achou; },
        (e) => { track("perto_usar", { ok: false }); throw e; },
      );
      await aoPerto(d);
    } catch (e) {
      mensagemPerto(e);
    } finally {
      carregando(false);
      el.btnPerto.disabled = false;
      el.btnPerto.textContent = rotulo;
    }
  }
  // sem geolocalização no navegador, o botão nem aparece
  if (el.perto && el.btnPerto && "geolocation" in navigator) {
    el.perto.hidden = false;
    el.btnPerto.addEventListener("click", usarOndeEstou);
  }

  /* ---------- cidade: abrir/fechar o campo ---------- */
  el.btnCidade.addEventListener("click", () => {
    const aberta = el.campo.classList.toggle("aberta");
    el.btnCidade.setAttribute("aria-expanded", String(aberta));
    if (aberta) el.cidade.focus();
  });

  /* ---------- autocomplete (combobox) ---------- */
  const combo = autocompleteCidade({
    campo: el.cidade, lista: el.lista, msg: el.msg, prefixoId: "cid-opt-", area: el.campo,
    aoEscolher: async (c, modo) => {
      carregando(true, `Colando o mapeamento de ${c.nome}…`);
      try { await aoCidade(c, modo); } finally { carregando(false); }
    },
    aoEnterSemEscolha: (q) => porTexto(q),
  });

  function abrirCampoCidade(valor) {
    el.campo.classList.add("aberta");
    el.btnCidade.setAttribute("aria-expanded", "true");
    if (valor != null) el.cidade.value = valor;
  }

  /* Enter sem escolher na lista (ou ?cidade= na URL): resolve o que foi digitado.
     Nome exato único (ou exato na UF pedida) abre direto; senão mostra "Qual delas?". */
  async function porTexto(q, { uf = "", modo = "push" } = {}) {
    carregando(true, "Procurando a cidade…");
    try {
      const d = await api.cidades(q);
      const lista = d.cidades || [];
      const candidatas = uf ? lista.filter((c) => c.uf === uf) : lista;
      const exatas = candidatas.filter((c) => norm(c.nome) === norm(q));
      if (exatas.length === 1 || (uf && exatas.length > 1)) { carregando(false); await combo.escolher(exatas[0], modo); return; }
      const opcoes = candidatas.length ? candidatas : lista;
      if (opcoes.length) {
        abrirCampoCidade(q);
        combo.abrir(opcoes, q);
        texto(exatas.length > 1 ? "Há mais de uma cidade com esse nome — qual delas?" : "Qual delas?");
        return;
      }
      abrirCampoCidade(q);
      erro(`Nada encontrado para “${q}”.`);
    } catch (e) {
      erro(api.mensagemErro(e));
    } finally {
      carregando(false);
    }
  }

  return {
    texto, erro, carregando, porTexto,
    focar() { el.cep.focus(); },
    limpar() { texto(""); },
  };
}
