/* "Por onde começar": os locais de votação do bairro, do que tem mais voto pra buscar para o que tem menos.
   `locais` é opcional na API; sem ele (ou vazio) o bloco inteiro não existe.
   O teto de cada local = quem faltou + brancos + nulos + quem votou em outro nome (válidos - Lula - Flávio).
   Os locais já chegam ordenados da API; aqui só se mostram 6 e o resto abre no mesmo lugar (sem estado fora do DOM). */
import { esc, fmt, pct, plural, nomeBairro, fichaTse } from "./formato.js";
import { normalizarTotais, tetoDe } from "./votos-a-buscar.js";
import { track } from "./rastro.js";

export const POR_VEZ_LOCAIS = 6;

const coord = (x) => x != null && x !== "" && Number.isFinite(Number(x));

/* sem coordenada, o Maps procura pelo nome + endereço + cidade */
export function urlRota(l, c) {
  const destino = coord(l.lat) && coord(l.lng)
    ? `${Number(l.lat)},${Number(l.lng)}`
    : encodeURIComponent([l.nome, l.end, c && c.nome, c && c.uf].filter(Boolean).join(", "));
  return `https://www.google.com/maps/dir/?api=1&destination=${destino}`;
}

/* os locais do bairro na ordem da tela; o índice de um local aqui é o `data-local` do botão dele */
const locaisDe = (b) => (b && Array.isArray(b.locais) ? b.locais.filter((l) => l && typeof l === "object") : []);

function htmlLocal(l, c, i) {
  const extra = i >= POR_VEZ_LOCAIS;
  const nome = String(l.nome || "Local de votação");
  const n = normalizarTotais(l);
  const teto = tetoDe(n);
  const { aptos, validos } = n;
  const met = [
    aptos ? `${fmt(aptos)} ${aptos === 1 ? "pessoa vota" : "pessoas votam"} aqui` : "",
    validos && l.lula != null ? `Lula ${pct((Number(l.lula) / validos) * 100)} dos válidos` : "",
  ].filter(Boolean).join(" · ");
  return `<li class="local"${extra ? " data-extra hidden" : ""}>
      <div class="loc-info">
        <p class="loc-nome">${esc(nome)}</p>
        ${l.end ? `<p class="loc-end">${esc(l.end)}</p>` : ""}
        ${met ? `<p class="loc-met">${esc(met)}</p>` : ""}
      </div>
      ${teto ? `<p class="loc-ate"><span class="loc-ate-pre">até</span> <b>${fmt(teto)}</b> <span class="loc-ate-un">${teto === 1 ? "voto" : "votos"}</span></p>` : ""}
      <div class="loc-acoes">
        <a class="btn tinta loc-rota" href="${esc(urlRota(l, c))}" target="_blank" rel="noopener" data-rota aria-label="${esc(`Como chegar: ${nome} (abre o mapa em outra aba)`)}">Como chegar</a>
        <button type="button" class="zap-link" data-zap="local" data-local="${i}" aria-label="${esc(`Chamar gente pra ${nome} (manda no zap)`)}">Chamar pra cá</button>
      </div>
    </li>`;
}

export function htmlLocais(e) {
  const b = e.bairro;
  const locais = locaisDe(b);
  if (!locais.length) return "";
  const c = e.cidade;
  const itens = locais.map((l, i) => htmlLocal(l, c, i)).join("");
  const resto = locais.length - POR_VEZ_LOCAIS;
  return `
  <section class="cartaz locais rasgo-baixo torto-a" id="locais" data-indice="Locais" aria-labelledby="locaisT">
    <h2 id="locaisT" tabindex="-1">Por onde começar</h2>
    <p class="sub">Locais de votação de ${esc(nomeBairro(b))}, de onde tem mais voto pra buscar para onde tem menos. “Até” é o teto: quem faltou, anulou, votou em branco ou em outro nome.</p>
    <ol class="locais-lista">${itens}</ol>
    ${resto > 0 ? `<button type="button" class="mais" data-mais-locais>ver os outros ${fmt(resto)}</button>` : ""}
    <p class="loc-contexto">A conversa é no entorno: rua, feira, ponto de ônibus. Dentro do local de votação, nada de abordar eleitor. E a escola não é a casa de cada morador: tem gente que vota aqui e mora em outro bairro.</p>
    <p class="proc">${fichaTse(2026)}</p>
  </section>`;
}

/* convite para um local (o `i`-ésimo da tela): nome e endereço aparecem na lista; quem vota e o teto são os do local */
export function textoZapLocal(e, i) {
  const l = locaisDe(e.bairro)[Number(i)];
  if (!l) return "";
  const n = normalizarTotais(l), teto = tetoDe(n);
  const quem = [
    n.aptos ? `${fmt(n.aptos)} ${n.aptos === 1 ? "pessoa vota" : "pessoas votam"} aqui.` : "",
    teto ? `Tem até ${plural(teto, "voto", "votos")} pra buscar.` : "",
  ].filter(Boolean).join(" ");
  const b = e.bairro, c = e.cidade;
  return `Bora pra ${l.nome || "um local de votação"}${l.end ? ` (${l.end})` : ""}, em ${nomeBairro(b)} (${c.nome}-${c.uf})?` +
    (quem ? ` ${quem}` : "") +
    "\nA conversa é no entorno: rua, feira, ponto de ônibus. Dentro do local de votação, nada de abordar eleitor.\n\nVeja o bairro:";
}

/* "ver os outros" abre o resto no mesmo lugar; "Como chegar" só conta o clique, sem nome, endereço ou coordenada */
export function ligarLocais(raiz) {
  raiz.addEventListener("click", (ev) => {
    const alvo = ev.target instanceof Element ? ev.target : null;
    if (!alvo) return;
    if (alvo.closest("[data-rota]")) { track("local_rota", {}); return; }
    const mais = alvo.closest("[data-mais-locais]");
    if (!mais) return;
    const sec = mais.closest("#locais");
    if (!sec) return;
    const extras = [...sec.querySelectorAll("li[data-extra]")];
    extras.forEach((li) => { li.hidden = false; li.removeAttribute("data-extra"); });
    mais.remove();
    const primeiro = extras[0] && extras[0].querySelector("a");
    if (primeiro) primeiro.focus();
  });
}
