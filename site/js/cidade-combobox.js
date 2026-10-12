/* Autocomplete de cidade (combobox acessível), usado na busca da home e no simulador.
   O HTML do campo, da lista (role="listbox") e da mensagem é de quem chama; aqui ficam a busca com debounce, a lista,
   o teclado e o mouse. Devolve { abrir, fechar, escolher, soltar }. */
import * as api from "./api.js";
import { esc, norm } from "./formato.js";

/* campo: o input; lista: o <ul>; msg: o <p> de "nada encontrado"; prefixoId: dos ids das opções ("cid-opt-" -> "cid-opt-0");
   area: o que, ao clicar fora, fecha a lista (padrão: o pai do campo); vivo(): false descarta a resposta de uma tela que
   já saiu; aoEscolher(cidade, ...extra): o que fazer com a cidade escolhida; aoEnterSemEscolha(texto): Enter com 3 letras
   ou mais sem escolher na lista (sem ele, o Enter só vale com a lista aberta). */
export function autocompleteCidade({ campo, lista, msg, prefixoId, area = campo.parentElement, vivo = () => true, aoEscolher, aoEnterSemEscolha }) {
  const ac = { itens: [], pos: -1, timer: null, aborta: null };

  function fechar() {
    lista.hidden = true;
    msg.hidden = true;
    campo.setAttribute("aria-expanded", "false");
    campo.removeAttribute("aria-activedescendant");
    ac.pos = -1;
  }

  function abrir(itens, q) {
    ac.itens = itens; ac.pos = -1;
    if (!itens.length) {
      lista.hidden = true;
      campo.setAttribute("aria-expanded", "false");
      msg.textContent = `Nada encontrado para “${q}” — tenta com menos letras.`;
      msg.hidden = false;
      return;
    }
    msg.hidden = true;
    lista.innerHTML = itens.map((c, i) =>
      `<li role="option" id="${prefixoId}${i}" aria-selected="false" data-i="${i}"><span>${esc(c.nome)}</span><span class="uf">${esc(c.uf)}</span></li>`).join("");
    lista.hidden = false;
    campo.setAttribute("aria-expanded", "true");
  }

  function mover(pos) {
    const lis = [...lista.querySelectorAll("li")];
    if (!lis.length) return;
    ac.pos = ((pos % lis.length) + lis.length) % lis.length;
    lis.forEach((li, i) => {
      li.setAttribute("aria-selected", String(i === ac.pos));
      if (i === ac.pos) campo.setAttribute("aria-activedescendant", li.id);
    });
    lis[ac.pos].scrollIntoView({ block: "nearest" });
  }

  /* cancela a digitação em curso (nenhuma lista pode reabrir por cima do resultado), fecha, põe o nome no campo
     e entrega a cidade; devolve o que `aoEscolher` devolver */
  function escolher(c, ...extra) {
    cancelar();
    fechar();
    campo.value = c.nome;
    return aoEscolher(c, ...extra);
  }

  function cancelar() {
    clearTimeout(ac.timer);
    if (ac.aborta) { ac.aborta.abort(); ac.aborta = null; }
  }

  const aoDigitar = () => {
    clearTimeout(ac.timer);
    const q = campo.value.trim();
    if (q.length < 3) { fechar(); return; }
    ac.timer = setTimeout(async () => {
      try {
        if (ac.aborta) ac.aborta.abort();
        ac.aborta = new AbortController();
        const d = await api.cidades(q, { signal: ac.aborta.signal, timeout: 10000 });
        if (!vivo() || norm(campo.value) !== norm(q)) return; // resposta velha
        abrir(d.cidades || [], q);
      } catch (e) {
        if (e && e.tipo === "cancelado") return;
        msg.textContent = "Não consegui buscar as cidades agora — tenta de novo.";
        msg.hidden = false;
      }
    }, 180);
  };

  const aoTeclar = (e) => {
    const aberta = !lista.hidden;
    if (e.key === "ArrowDown" && aberta) { e.preventDefault(); mover(ac.pos + 1); }
    else if (e.key === "ArrowUp" && aberta) { e.preventDefault(); mover(ac.pos < 0 ? ac.itens.length - 1 : ac.pos - 1); }
    else if (e.key === "Enter") {
      if (aberta && ac.itens.length) {
        e.preventDefault();
        if (ac.pos < 0) mover(0);
        escolher(ac.itens[ac.pos]);
      } else if (aoEnterSemEscolha) {
        e.preventDefault();
        const q = campo.value.trim();
        if (q.length >= 3) aoEnterSemEscolha(q);
      }
    } else if (e.key === "Escape") fechar();
  };

  const aoApertar = (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) { e.preventDefault(); escolher(ac.itens[Number(li.dataset.i)]); }
  };

  const aoClicarFora = (e) => { if (!area.contains(e.target)) fechar(); };

  campo.addEventListener("input", aoDigitar);
  campo.addEventListener("keydown", aoTeclar);
  lista.addEventListener("mousedown", aoApertar);
  document.addEventListener("click", aoClicarFora);

  /* tira os ouvintes (o do documento é o que sobraria) e cancela a busca em curso */
  function soltar() {
    cancelar();
    campo.removeEventListener("input", aoDigitar);
    campo.removeEventListener("keydown", aoTeclar);
    lista.removeEventListener("mousedown", aoApertar);
    document.removeEventListener("click", aoClicarFora);
  }

  return { abrir, fechar, escolher, soltar };
}
