/* "De onde pode vir o voto": quem ficou fora do placar (não foi votar, votou em branco, anulou, votou em outro nome).
   Funções puras: bairro -> linhas -> HTML. br, nu e outros são opcionais: sem eles o bloco encolhe para
   abstenção + "outros nomes" (válidos - Lula - Flávio); sem nada disso, some. Os grupos vêm de votos-a-buscar.js.
   Regra de honestidade: o total é o TETO, não previsão, e o outro lado disputa os mesmos votos. */
import { esc, fmt, plural, lider, numPos, fichaTse, nomeBairro, semTags } from "./formato.js";
import { normalizarTotais, gruposDe, tetoDe } from "./votos-a-buscar.js";
import { perfilDoGrupo, rotuloDe } from "./roteiro.js";

/* menor largura (em % da maior linha) da barra: a menor linha ainda aparece */
const BARRA_MINIMA = 3;

/* Cada linha aponta para o perfil do roteiro que o registro de roteiro.js liga ao tipo do grupo, e leva o rótulo dele
   (com o nome do candidato, no "outro"). Estes dois tipos têm texto próprio: sem br e nu, os brancos e nulos entram
   juntos, pela estimativa aptos - abst - válidos; e "outros nomes" não é um candidato só. */
const ROTULO_PROPRIO = { brnu: "Votou em branco ou anulou", "outros-nomes": "Votou em outros nomes" };

/* linhas do bloco, da maior para a menor; cada uma aponta para um perfil do roteiro.
   Devolve { linhas, total, semDono, grupo } ou null quando não há o que mostrar. */
export function linhasOrigem(b) {
  if (!b || b.tipo === "sem_dado" || b.p_lula == null || b.p_flavio == null) return null;
  const n = normalizarTotais(b);
  const total = tetoDe(n);
  if (!total) return null;
  const linhas = gruposDe(n, { separarBrNu: true })
    .map((g) => {
      const perfil = perfilDoGrupo(g.tipo);
      return { perfil: perfil.id, nome: g.nome, rotulo: ROTULO_PROPRIO[g.tipo] || rotuloDe(perfil, g.nome), votos: g.total };
    })
    .sort((x, y) => y.votos - x.votos);

  // quem não está em nenhum candidato: o grupo que "já dá pra virar" sem tirar voto de ninguém
  const grupo = (n.br && n.nu) || (n.estimado && n.brnu) ? "quem faltou, anulou ou votou em branco"
    : n.br ? "quem faltou ou votou em branco"
    : n.nu ? "quem faltou ou anulou"
    : "quem ficou em casa";
  return { linhas, total, semDono: n.abst + n.brnu, grupo };
}

/* o que fecha a frase quando não há virada pra contar (Lula na frente ou empate) */
const FECHO = {
  lula: "Lula está na frente: o jogo aqui é segurar a vantagem e ampliar.",
  empate: "O bairro está empatado: cada voto desse grupo desempata.",
};

/* frase de abertura: a soma e, conforme quem está na frente, "virar" ou "segurar e ampliar" */
export function fraseOrigem(b, o) {
  const soma = `Aqui tem até <b>${plural(o.total, "voto", "votos")}</b> pra buscar.`;
  const ld = lider(b);
  const dif = numPos(b.flavio) - numPos(b.lula);
  if (ld !== "flavio" || dif <= 0) return FECHO[ld] ? `${soma} ${FECHO[ld]}` : soma;

  const diferenca = `<b>${plural(dif, "voto", "votos")}</b>`, grupoSoma = `<b>${fmt(o.semDono)}</b>`;
  if (o.semDono <= dif) return `${soma} A diferença é de ${diferenca}; ${o.grupo} soma ${grupoSoma}, então só esse grupo não vira o bairro.`;
  const p = Math.min(100, Math.ceil(((dif + 1) / o.semDono) * 100));
  const grupo = o.grupo.charAt(0).toUpperCase() + o.grupo.slice(1);
  return `${soma} ${grupo} soma ${grupoSoma}. A diferença é de ${diferenca}: se <b>${p}%</b> dessa gente votar no Lula, o bairro vira.`;
}

export function htmlOrigem(e) {
  const b = e.bairro;
  const o = linhasOrigem(b);
  if (!o) return "";
  const maior = o.linhas[0].votos;
  const itens = o.linhas.map((l) => {
    const rot = esc(l.rotulo);
    const w = Math.max(BARRA_MINIMA, Math.round((l.votos / maior) * 100));
    return `<li><button type="button" class="orig-linha" data-roteiro="${l.perfil}"${l.nome ? ` data-nome="${esc(l.nome)}"` : ""} aria-label="${esc(`${l.rotulo}: ${plural(l.votos, "pessoa", "pessoas")}. Ver o que falar com esse grupo.`)}">` +
      `<span class="orig-rot">${rot}</span><span class="orig-n" aria-hidden="true">${fmt(l.votos)}</span>` +
      `<i class="orig-barra" aria-hidden="true"><i style="width:${w}%"></i></i></button></li>`;
  }).join("");
  return `
  <section class="cartaz origem rasgo-baixo torto-b" id="origem" data-indice="Voto a buscar" aria-labelledby="origemT">
    <h2 id="origemT" tabindex="-1">De onde pode vir o voto</h2>
    <p class="orig-frase">${fraseOrigem(b, o)}</p>
    <ul class="orig-linhas">${itens}</ul>
    <p class="sub orig-teto">É o teto, não uma previsão: nem todo mundo aí vai votar e o outro lado também disputa esses votos. Toque numa linha para ver o que falar com esse grupo.</p>
    <p class="proc">${fichaTse(2026)}</p>
    <div class="botoes"><button type="button" class="btn tinta" data-zap="origem">Mandar o resumo no zap</button></div>
  </section>`;
}

/* o resumo da tela: a frase, os maiores grupos (na ordem da tela) e o aviso de que o total é teto */
const GRUPOS_NO_ZAP = 4;
export function textoZapOrigem(e) {
  const b = e.bairro, c = e.cidade;
  const o = linhasOrigem(b);
  if (!o) return "";
  const grupos = o.linhas.slice(0, GRUPOS_NO_ZAP).map((l) => `${l.rotulo}: ${fmt(l.votos)}`).join(" · ");
  return `${nomeBairro(b)} (${c.nome}-${c.uf}) — de onde pode vir o voto:\n${semTags(fraseOrigem(b, o))}\n${grupos}\nÉ o teto, não uma previsão.\n\nVeja o bairro:`;
}
