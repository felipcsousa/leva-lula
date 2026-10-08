/* Papelzinho de busca: CEP + autocomplete de cidade (combobox acessível). */
import * as api from "./api.js";
import { esc, norm } from "./formato.js";
import { disparar } from "./movimento.js";

const $ = (s) => document.querySelector(s);

export function iniciarBusca({ aoCep, aoCidade }) {
  const el = {
    busca: $("#busca"), form: $("#formCep"), cep: $("#cep"), btn: $("#btn"),
    status: $("#status"), btnCidade: $("#btnCidade"), campo: $("#campoCidade"),
    cidade: $("#cidade"), lista: $("#listaCidades"), msg: $("#msgLista"),
  };
  const ac = { itens: [], pos: -1, timer: null, aborta: null };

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

  /* ---------- cidade: abrir/fechar o campo ---------- */
  el.btnCidade.addEventListener("click", () => {
    const aberta = el.campo.classList.toggle("aberta");
    el.btnCidade.setAttribute("aria-expanded", String(aberta));
    if (aberta) el.cidade.focus();
  });

  /* ---------- autocomplete (combobox) ---------- */
  function fechaLista() {
    el.lista.hidden = true;
    el.msg.hidden = true;
    el.cidade.setAttribute("aria-expanded", "false");
    el.cidade.removeAttribute("aria-activedescendant");
    ac.pos = -1;
  }

  function renderLista(itens, q) {
    if (!itens.length) {
      el.lista.hidden = true;
      el.cidade.setAttribute("aria-expanded", "false");
      el.msg.textContent = `Nada encontrado para “${q}” — tenta com menos letras.`;
      el.msg.hidden = false;
      ac.itens = [];
      return;
    }
    el.msg.hidden = true;
    ac.itens = itens;
    ac.pos = -1;
    el.lista.innerHTML = itens.map((c, i) =>
      `<li role="option" id="cid-opt-${i}" aria-selected="false" data-i="${i}"><span>${esc(c.nome)}</span><span class="uf">${esc(c.uf)}</span></li>`).join("");
    el.lista.hidden = false;
    el.cidade.setAttribute("aria-expanded", "true");
  }

  function move(pos) {
    const lis = [...el.lista.querySelectorAll("li")];
    if (!lis.length) return;
    ac.pos = ((pos % lis.length) + lis.length) % lis.length;
    lis.forEach((li, i) => {
      li.setAttribute("aria-selected", String(i === ac.pos));
      if (i === ac.pos) el.cidade.setAttribute("aria-activedescendant", li.id);
    });
    lis[ac.pos].scrollIntoView({ block: "nearest" });
  }

  async function escolhe(c, modo) {
    // cancela a digitação em curso: nenhuma lista pode reabrir por cima do resultado
    clearTimeout(ac.timer);
    if (ac.aborta) { ac.aborta.abort(); ac.aborta = null; }
    fechaLista();
    el.cidade.value = c.nome;
    carregando(true, `Colando o mapeamento de ${c.nome}…`);
    try { await aoCidade(c, modo); } finally { carregando(false); }
  }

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
      if (exatas.length === 1 || (uf && exatas.length > 1)) { carregando(false); await escolhe(exatas[0], modo); return; }
      const opcoes = candidatas.length ? candidatas : lista;
      if (opcoes.length) {
        abrirCampoCidade(q);
        renderLista(opcoes, q);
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

  el.cidade.addEventListener("input", () => {
    clearTimeout(ac.timer);
    const q = el.cidade.value.trim();
    if (q.length < 3) { fechaLista(); return; }
    ac.timer = setTimeout(async () => {
      try {
        if (ac.aborta) ac.aborta.abort();
        ac.aborta = new AbortController();
        const d = await api.cidades(q, { signal: ac.aborta.signal, timeout: 10000 });
        if (norm(el.cidade.value) !== norm(q)) return; // resposta velha
        renderLista(d.cidades || [], q);
      } catch (e) {
        if (e.tipo === "cancelado") return;
        el.msg.textContent = "Não consegui buscar as cidades agora — tenta de novo.";
        el.msg.hidden = false;
      }
    }, 180);
  });

  el.cidade.addEventListener("keydown", (e) => {
    const aberta = !el.lista.hidden;
    if (e.key === "ArrowDown" && aberta) { e.preventDefault(); move(ac.pos + 1); }
    else if (e.key === "ArrowUp" && aberta) { e.preventDefault(); move(ac.pos < 0 ? ac.itens.length - 1 : ac.pos - 1); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (aberta && ac.itens.length) {
        if (ac.pos < 0) move(0);
        escolhe(ac.itens[ac.pos]);
      } else if (el.cidade.value.trim().length >= 3) {
        porTexto(el.cidade.value.trim());
      }
    } else if (e.key === "Escape") fechaLista();
  });

  el.lista.addEventListener("mousedown", (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) { e.preventDefault(); escolhe(ac.itens[Number(li.dataset.i)]); }
  });
  document.addEventListener("click", (e) => { if (!el.campo.contains(e.target)) fechaLista(); });

  return {
    texto, erro, carregando, porTexto,
    focar() { el.cep.focus(); },
    limpar() { texto(""); },
  };
}
