/* Card de stories do simulador: PNG 1080×1920 em canvas, com a paleta e as fontes de imagem.js.
   O layout é uma pilha de blocos: cada bloco recebe onde começar (y) e devolve onde a pilha continua. O rodapé (aviso e
   endereço) fica ancorado no pé do card, mas desce se o que vem de cima passar da âncora. */
import { B, fmt } from "./formato.js";
import { PALETA, carregarFontes, usarFonte } from "./imagem.js";
import { AVISO, fraseDe, frasePessoas, rotuloGrupo } from "./simulador-texto.js";

const W = 1080, H = 1920, X0 = 64, X1 = 1016, LARG = X1 - X0;
const TOPO = 292;         // a linha de base do título
const ANCORA_AVISO = 1296, ANCORA_ENDERECO = 1546;

/* ---------- texto em canvas ---------- */
function medir(ctx, s, peso, fs, espaco = 0) { usarFonte(ctx, peso, fs, espaco); return ctx.measureText(s).width; }
/* o maior corpo (de max a min, de 2 em 2) em que o texto cabe em larg */
function ajustar(ctx, s, peso, max, min, larg, espaco = 0) {
  let fs = max;
  while (fs > min && medir(ctx, s, peso, fs, espaco) > larg) fs -= 2;
  return fs;
}
function quebrar(ctx, s, peso, fs, larg) {
  const linhas = [];
  let atual = "";
  for (const p of s.split(/\s+/)) {
    const t = atual ? `${atual} ${p}` : p;
    if (atual && medir(ctx, t, peso, fs) > larg) { linhas.push(atual); atual = p; } else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}
function escrever(ctx, s, x, y, { peso = 900, fs, cor, alinhar = "left", espaco = 0 }) {
  usarFonte(ctx, peso, fs, espaco);
  ctx.fillStyle = cor;
  ctx.textAlign = alinhar;
  ctx.fillText(s, x, y);
}
/* as linhas quebradas em larg, uma abaixo da outra a cada `passo`; devolve o y depois da última */
function paragrafo(ctx, s, y, { peso = 900, fs, cor, passo }) {
  for (const ln of quebrar(ctx, s, peso, fs, LARG)) { escrever(ctx, ln, X0, y, { peso, fs, cor }); y += passo; }
  return y;
}

/* as hipóteses do cenário, uma linha cada: "40% de quem não foi votar" */
function hipoteses(r, t) {
  const l = r.grupos.filter((g) => g.pct > 0).map((g) => `${g.pct}% ${rotuloGrupo(g, t).nome.replace(/^De /, "de ")}`);
  // no máximo 3 linhas (2 hipóteses + "e mais N"): o aviso e o endereço do rodapé precisam de espaço
  return l.length > 3 ? [...l.slice(0, 2), `e mais ${l.length - 2} grupos`] : l;
}

/* ---------- blocos: ({ ctx, E, esc, r }, y) => y ---------- */
function blocoTitulo({ ctx, E }, y) {
  escrever(ctx, "SIMULADOR DA VIRADA", X0, y, { fs: 34, cor: E.cinza, espaco: .08 });
  return y;
}

/* o escopo: uma linha grande; nome comprido quebra em duas; a faixa vermelha fecha o bloco */
function blocoEscopo({ ctx, E, esc }, y) {
  const onde = esc.rotulo.toUpperCase();
  let fs = ajustar(ctx, onde, 900, 112, 64, LARG);
  const linhas = medir(ctx, onde, 900, fs) > LARG ? quebrar(ctx, onde, 900, fs = 64, LARG).slice(0, 2) : [onde];
  for (const ln of linhas) { y += fs * 1.02; escrever(ctx, ln, X0, y, { fs, cor: E.texto }); }
  y += 30;
  ctx.fillStyle = E.verm;
  ctx.fillRect(0, y, W, 34);
  return y + 34 + 70;
}

/* o placar do cenário: nomes, números, "×" e a barra de proporção */
function blocoPlacar({ ctx, E, r }, y) {
  const meio = (LARG - 80) / 2;
  const nL = fmt(r.lula), nF = fmt(r.flavio);
  const fsNum = Math.min(ajustar(ctx, nL, 900, 150, 56, meio), ajustar(ctx, nF, 900, 150, 56, meio));
  escrever(ctx, "LULA", X0, y, { fs: 32, cor: E.verm, espaco: .06 });
  escrever(ctx, B.toUpperCase(), X1, y, { fs: 32, cor: E.azul, alinhar: "right", espaco: .06 });
  y += 28 + fsNum * .72;
  escrever(ctx, nL, X0, y, { fs: fsNum, cor: E.verm });
  escrever(ctx, nF, X1, y, { fs: fsNum, cor: E.azul, alinhar: "right" });
  escrever(ctx, "×", W / 2, y - fsNum * .06, { fs: Math.min(70, fsNum * .6), cor: E.cinza, alinhar: "center" });
  y += 36;
  const soma = r.lula + r.flavio || 1;
  const wL = Math.max(8, Math.round((LARG * r.lula) / soma));
  ctx.fillStyle = E.verm; ctx.fillRect(X0, y, wL, 28);
  ctx.fillStyle = E.azul; ctx.fillRect(X0 + wL, y, LARG - wL, 28);
  return y + 28 + 78;
}

/* o veredito, em duas linhas: "FALTAM" / "27.005 VOTOS" */
function blocoVeredito({ ctx, E, r }, y) {
  const [pre, num] = fraseDe(r);
  const fs = Math.min(
    ajustar(ctx, pre.toUpperCase(), 900, 128, 56, LARG),
    ajustar(ctx, num.toUpperCase(), 900, 128, 56, LARG),
  );
  y += fs * .72;
  escrever(ctx, pre.toUpperCase(), X0, y, { fs, cor: E.texto });
  y += fs * .98;
  escrever(ctx, num.toUpperCase(), X0, y, { fs, cor: E.verm });
  return y + 62;
}

/* o cenário em gente: quantas conversas e de quem vêm os votos */
function blocoGente({ ctx, E, esc, r }, y) {
  if (r.convertidos <= 0) {
    escrever(ctx, "1º TURNO COMO FOI, SEM NENHUM VOTO TRAZIDO.", X0, y, { fs: 30, cor: E.cinza });
    return y + 46;
  }
  y = paragrafo(ctx, frasePessoas(r).toUpperCase(), y, { fs: 36, cor: E.texto, passo: 46 }) + 6;
  for (const h of hipoteses(r, esc.t)) y = paragrafo(ctx, h.toUpperCase(), y, { peso: 700, fs: 28, cor: E.cinza, passo: 38 });
  return y;
}

/* o aviso que não sai do card */
function blocoAviso({ ctx, E }, y) {
  const caixa = 104;
  ctx.fillStyle = E.caixa;
  ctx.fillRect(X0, y, LARG, caixa);
  const fs = ajustar(ctx, "CENÁRIO, NÃO PREVISÃO.", 900, 58, 36, LARG - 56);
  escrever(ctx, "CENÁRIO, NÃO PREVISÃO.", X0 + 28, y + caixa / 2 + fs * .36, { fs, cor: E.caixaTexto });
  return paragrafo(ctx, AVISO, y + caixa + 40, { peso: 700, fs: 28, cor: E.cinza, passo: 38 });
}

function blocoEndereco({ ctx, E }, y) {
  const host = (typeof location !== "undefined" && location.host) || "";
  escrever(ctx, `${host}/simulador`.toUpperCase(), X0, y, { fs: 32, cor: E.texto, espaco: .04 });
  return y;
}

/* o bloco começa na âncora ou, se a pilha já passou dela, `folga` abaixo de onde a pilha parou */
const ancorado = (ancora, folga, bloco) => (g, y) => bloco(g, Math.max(y + folga, ancora));

const PILHA = [
  blocoTitulo, blocoEscopo, blocoPlacar, blocoVeredito, blocoGente,
  ancorado(ANCORA_AVISO, 36, blocoAviso),
  ancorado(ANCORA_ENDERECO, 20, blocoEndereco),
];

/* O card do cenário `r` (de simular) no escopo `esc`; devolve o canvas, ou null sem canvas. */
export async function desenharCard(esc, r) {
  await carregarFontes();
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const E = PALETA.branco;
  ctx.fillStyle = E.fundo;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  const g = { ctx, E, esc, r };
  PILHA.reduce((y, bloco) => bloco(g, y), TOPO);
  return canvas;
}
