/* Lambe-lambe: cartaz só de texto, desenhado em canvas, para imprimir (A4, PDF) e postar (stories, PNG).
   Estilo do lambe feito à mão pelo dono do projeto: fundo branco limpo, Archivo 900 em caixa alta, manchete enorme à
   esquerda, barra vermelha de largura total, fecho menor à direita, caixa vermelha com o "13" no canto de baixo e a
   assinatura em cinza no canto oposto. Cor: o adversário em azul, Lula e os destaques positivos em vermelho.
   O desenho é todo em coordenadas do formato (A4 2480×3508 a 300 dpi, stories 1080×1920) e o canvas só aplica uma
   escala: a miniatura, o PDF e o PNG saem do mesmo desenho. Não há sorteio: a mesma mensagem, cidade, formato e cor
   geram sempre a mesma imagem.
   O PNG do stories fica em cache quando a miniatura é desenhada, para o clique chamar navigator.share ainda dentro da
   ativação do usuário. O PDF (canvas grande) só é gerado no clique. */
import { esc, caminhoCidade, caminhoBairro } from "./formato.js";
import { track } from "./rastro.js";
import { lambesDaTela, textoPlano } from "./lambes-textos.js";
import { montarPdf } from "./pdf.js";

const ARCHIVO = '"Archivo","Arial Black","Helvetica Neue",sans-serif';

/* x0..y1: área útil. A4: 10 mm de margem de segurança (a impressora caseira não imprime até a borda).
   Stories: nada essencial nos 250 px de cima nem nos 340 px de baixo.
   barra: espessura da barra vermelha; caixa: altura da caixa do "13"; sig: corpo da assinatura. */
const FORMATOS = {
  a4: { w: 2480, h: 3508, x0: 118, x1: 2362, y0: 118, y1: 3390, barra: 76, caixa: 430, sig: 50, gap: 70 },
  stories: { w: 1080, h: 1920, x0: 64, x1: 1016, y0: 262, y1: 1570, barra: 34, caixa: 190, sig: 27, gap: 30 },
};

const PALETA = {
  branco: {
    fundo: "#ffffff", texto: "#111111", azul: "#1a237e", verm: "#c1121f", caixa: "#c1121f", caixaTexto: "#ffffff", cinza: "#666666",
  },
  preto: {
    fundo: "#111111", texto: "#ffffff", azul: "#7886ff", verm: "#ee3340", caixa: "#c1121f", caixaTexto: "#ffffff", cinza: "#a8a8a8",
  },
};

let cor = "branco"; // vale para todos os lambes da tela, A4 e stories
let local = null;   // grupo "onde vai colar" aberto; se a tela nova tiver o mesmo grupo, a escolha é mantida

/* ---------- fontes ---------- */
let fontes = null;
function carregarFontes() {
  if (!fontes) {
    fontes = Promise.resolve().then(() => {
      if (!document.fonts || !document.fonts.load) return;
      return Promise.all([
        document.fonts.load("900 100px Archivo", "ÁÂÃÀÇÉÊÍÓÔÕÚ0123456789%·–"),
        document.fonts.load("700 40px Archivo", "ãçéí·–"),
      ]);
    }).catch(() => { /* sem as fontes: desenha com o fallback */ });
  }
  return fontes;
}

function fontesProntas() {
  try { return !document.fonts || !document.fonts.check || (document.fonts.check("900 100px Archivo") && document.fonts.check("700 40px Archivo")); }
  catch (e) { return true; }
}

/* Archivo no peso e no espaçamento (fração do corpo) pedidos; medir e desenhar usam a mesma configuração */
function usarFonte(ctx, peso, fs, espaco = 0) {
  ctx.font = `${peso} ${fs.toFixed(2)}px ${ARCHIVO}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(espaco * fs).toFixed(2)}px`;
}

/* altura das maiúsculas do Archivo 900 por unidade de corpo */
function razaoCap(ctx) {
  usarFonte(ctx, 900, 200);
  const a = ctx.measureText("H").actualBoundingBoxAscent;
  return a > 0 ? a / 200 : .7;
}

/* ---------- texto: marcação, quebra e ajuste ---------- */
/* "~FLÁVIO~ VOTOU *LULA*." -> palavras, cada uma uma lista de pedaços {s, c} (c: "a" azul, "v" vermelho, null);
   a pontuação gruda na palavra anterior */
function analisar(texto) {
  const palavras = [];
  let colar = false, cor = null;
  for (const tk of String(texto).toUpperCase().split(/([~*])/)) {
    if (tk === "~" || tk === "*") { const k = tk === "~" ? "a" : "v"; cor = cor === k ? null : k; continue; }
    for (const p of tk.split(/(\s+)/)) {
      if (!p) continue;
      if (/^\s+$/.test(p)) { colar = false; continue; }
      if (colar && palavras.length) palavras[palavras.length - 1].push({ s: p, c: cor });
      else palavras.push([{ s: p, c: cor }]);
      colar = true;
    }
  }
  // número curto ("6", "25") e letra solta ("A", "O", "É") não ficam sozinhos no fim da linha: grudam na palavra seguinte
  const saida = [];
  let preso = false;
  for (const w of palavras) {
    if (preso && saida.length) { const ant = saida[saida.length - 1]; ant.push({ s: "\u00a0", c: ant[ant.length - 1].c }, ...w); }
    else saida.push(w);
    preso = /^(\d{1,2}|[AOEÉ])$/.test(w.map((p) => p.s).join(""));
  }
  return saida;
}

const larguraPalavra = (ctx, w) => w.reduce((s, p) => s + ctx.measureText(p.s).width, 0);

/* quantas linhas a quebra gulosa usa (Infinity se alguma palavra não cabe sozinha) */
function linhasGulosas(ws, esp, larg) {
  let n = 1, atual = 0;
  for (let i = 0; i < ws.length; i++) {
    if (ws[i] > larg) return Infinity;
    if (i && atual + esp + ws[i] > larg) { n++; atual = ws[i]; } else atual += (i ? esp : 0) + ws[i];
  }
  return n;
}

/* exatamente n linhas, minimizando a soma dos quadrados da folga: linhas de tamanho parecido.
   ruim[j]: quebrar antes da palavra j racharia um trecho colorido (ex.: "SEU VOTO DECIDE"); custa caro. */
function equilibrar(ws, esp, larg, n, ruim) {
  const m = ws.length;
  const soma = [0];
  ws.forEach((w, i) => soma.push(soma[i] + w));
  const larguraLinha = (i, j) => soma[j] - soma[i] + esp * (j - i - 1);
  const custo = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  const ant = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  custo[0][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let j = k; j <= m; j++) {
      for (let i = k - 1; i < j; i++) {
        const w = larguraLinha(i, j);
        if (w > larg || custo[k - 1][i] === Infinity) continue;
        const c = custo[k - 1][i] + (larg - w) * (larg - w) + (i > 0 && ruim[i] ? larg * larg * .4 : 0);
        if (c < custo[k][j]) { custo[k][j] = c; ant[k][j] = i; }
      }
    }
  }
  if (custo[n][m] === Infinity) return null;
  const linhas = [];
  for (let k = n, j = m; k > 0; k--) { linhas.unshift([ant[k][j], j]); j = ant[k][j]; }
  return linhas;
}

const ACENTO = /[ÁÀÂÃÉÊÍÓÔÕÚ]/;

/* Um bloco de texto em Archivo 900 no corpo fs, em linhas equilibradas que cabem em larg (ou null se alguma palavra
   não cabe). Devolve as linhas [i, j), a largura de cada uma e a altura do bloco, com folga para acentos e cedilha. */
function bloco(ctx, palavras, fs, espaco, larg, cap, mais = 0) {
  usarFonte(ctx, 900, fs, espaco);
  const esp = ctx.measureText("\u00a0").width;
  const ws = palavras.map((w) => larguraPalavra(ctx, w));
  const gulosas = linhasGulosas(ws, esp, larg);
  if (gulosas === Infinity) return null;
  const n = Math.min(gulosas + mais, palavras.length); // mais: quebra alternativa, com linhas a mais
  const ruim = palavras.map((w, i) => {
    const ult = i ? palavras[i - 1][palavras[i - 1].length - 1].c : null;
    return !!ult && ult === w[0].c;
  });
  const linhas = equilibrar(ws, esp, larg, n, ruim);
  if (!linhas) return null;
  const txt = ([i, j]) => palavras.slice(i, j).map((w) => w.map((p) => p.s).join("")).join(" ");
  // quebra forçada não deixa palavrinha sozinha numa linha ("SE", "DIA", "25,")
  if (mais && linhas.length > 1 && linhas.some((l) => txt(l).length <= 3)) return null;
  const acento = linhas.some((l) => ACENTO.test(txt(l)));
  const passo = fs * (acento ? .97 : .9); // com acento na caixa alta a entrelinha precisa de ar
  const topo = ACENTO.test(txt(linhas[0])) ? fs * .22 : 0;
  const base = /Ç/.test(txt(linhas[n - 1])) ? fs * .17 : 0;
  const capPx = cap * fs;
  const larguras = linhas.map(([i, j]) => ws.slice(i, j).reduce((s, w) => s + w, 0) + esp * (j - i - 1));
  const racha = linhas.some(([i]) => i > 0 && ruim[i]); // quebrou um trecho colorido no meio
  return { fs, espaco, linhas, larguras, esp, passo, topo, capPx, racha, h: topo + capPx + (n - 1) * passo + base };
}

/* Maior manchete que cabe em larg × alt junto com a barra e o fecho; o que sobrar de altura vai pro fecho, que cresce
   até o corpo da manchete (nunca menos de 42%). A manchete e o fecho são testados com a quebra normal e com 1 linha a mais;
   vence a combinação com mais área de texto (manchete + fecho). Devolve {a: manchete, b: fecho|null, g1, g2}. */
function compor(ctx, ph, pf, F, larg, alt, cap) {
  const g1 = F.barra * .5, g2 = F.barra * .55;
  const area = (x) => (x ? x.larguras.reduce((s, w) => s + w, 0) * x.capPx : 0);
  const tenta = (f1, mais) => {
    const a = bloco(ctx, ph, f1, -.02, larg, cap, mais);
    if (!a) return null;
    const sobra = alt - a.h - g1 - F.barra - g2;
    if (sobra < 0) return null;
    if (!pf) return { a, b: null };
    // fecho: o maior corpo que cabe, de preferência sem rachar um trecho colorido ("SEU VOTO DECIDE" numa linha só)
    const cabe = (r, inteiro) => { const b = bloco(ctx, pf, f1 * r, -.012, larg, cap); return b && b.h <= sobra && !(inteiro && b.racha) ? b : null; };
    if (!cabe(.42)) return null;
    const maior = (inteiro) => {
      let b = cabe(1, inteiro);
      if (b) return b;
      let lo = .42, hi = 1;
      for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (cabe(m, inteiro)) lo = m; else hi = m; }
      return cabe(lo, inteiro);
    };
    const bf = maior(false), bi = cabe(.42, true) ? maior(true) : null;
    let b = bi && bi.fs >= bf.fs * .8 ? bi : bf; // inteiro, a menos que custe mais de 20% do corpo
    // fecho já no corpo da manchete e ainda sobra folha: quebra em mais linhas (sem rachar trecho colorido)
    if (b.fs >= f1 * .999) {
      for (let mf = 1; mf <= 1; mf++) {
        const b2 = bloco(ctx, pf, b.fs, -.012, larg, cap, mf);
        if (!b2 || b2.h > sobra || b2.racha || b2.linhas.length <= b.linhas.length) break;
        b = b2;
      }
    }
    return { a, b };
  };
  const cands = [];
  for (let mais = 0; mais <= 1; mais++) {
    let lo = 6, hi = alt / cap, melhor = tenta(lo, mais);
    if (!melhor) continue;
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      const r = tenta(m, mais);
      if (r) { lo = m; melhor = r; } else hi = m;
    }
    cands.push(melhor);
  }
  // manchete no máximo (até 8% abaixo do melhor corpo); entre as quebras, a que enche mais a folha
  const topo = Math.max(...cands.map((c) => c.a.fs));
  const enche = (c) => c.a.h + (c.b ? c.b.h : 0);
  let vence = null;
  for (const c of cands) if (c.a.fs >= topo * .92 && (!vence || enche(c) > enche(vence) * 1.01)) vence = c;
  return { ...vence, g1, g2 };
}

/* quebra por largura para a assinatura (palavra maior que a linha é partida por caracteres, último recurso) */
function quebrar(ctx, texto, larg) {
  const cabe = (s) => ctx.measureText(s).width <= larg;
  const linhas = [];
  let atual = "";
  for (let p of String(texto).split(/\s+/).filter(Boolean)) {
    while (!cabe(p) && p.length > 1) {
      let n = p.length;
      while (n > 1 && !cabe(p.slice(0, n))) n--;
      if (atual) { linhas.push(atual); atual = ""; }
      linhas.push(p.slice(0, n));
      p = p.slice(n);
    }
    const t = atual ? atual + " " + p : p;
    if (cabe(t)) atual = t;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/* ---------- pintura ---------- */
const corPeca = (E, c) => (c === "a" ? E.azul : c === "v" ? E.verm : E.texto);

/* uma linha de pedaços coloridos a partir de x, na linha de base y */
function pintarLinha(ctx, E, palavras, [i, j], x, y, esp) {
  for (let w = i; w < j; w++) {
    for (const p of palavras[w]) {
      ctx.fillStyle = corPeca(E, p.c);
      ctx.fillText(p.s, x, y);
      x += ctx.measureText(p.s).width;
    }
    x += esp;
  }
}

/* assinatura: fonte, endereço e "LEVA LULA · CIDADE", do mais claro ao mais forte, alinhadas à direita */
function medirAssinatura(ctx, F, dado, larg) {
  const linhas = [];
  let fs = F.sig;
  if (dado.fonte) {
    for (; ; fs *= .94) {
      usarFonte(ctx, 700, fs);
      linhas.length = 0;
      quebrar(ctx, `Fonte: ${dado.fonte}`, larg).forEach((t) => linhas.push({ t, peso: 700, espaco: 0, fs }));
      if (linhas.length <= 4 || fs < F.sig * .9) break; // sem passar de ~2,6 mm de altura de letra no A4
    }
  }
  if (dado.host) linhas.push({ t: dado.host, peso: 700, espaco: 0, fs: F.sig });
  // "LEVA LULA · CIDADE" encolhe até caber ao lado da caixa do 13
  const nome = `LEVA LULA · ${dado.cidade}`.toUpperCase();
  let fsN = F.sig;
  usarFonte(ctx, 900, fsN, .06);
  while (fsN > F.sig * .5 && ctx.measureText(nome).width > larg) { fsN *= .95; usarFonte(ctx, 900, fsN, .06); }
  linhas.push({ t: nome, peso: 900, espaco: .06, fs: fsN });
  const passo = F.sig * 1.34;
  return { linhas, passo, h: linhas.length * passo - F.sig * .3 };
}

function pintarAssinatura(ctx, F, E, sig) {
  ctx.textAlign = "right"; ctx.fillStyle = E.cinza;
  sig.linhas.forEach((l, i) => {
    usarFonte(ctx, l.peso, l.fs, l.espaco);
    ctx.fillText(l.t, F.x1, F.y1 - (sig.linhas.length - 1 - i) * sig.passo);
  });
  ctx.textAlign = "left";
}

/* caixa vermelha com o "13" branco gigante, no canto de baixo à esquerda */
function medirCaixa(ctx, h, cap) {
  const fs = (h * .5) / cap;
  usarFonte(ctx, 900, fs, .06);
  const w = ctx.measureText("13").width;
  return { fs, w, h, cap, larg: w + h * .62 };
}

function pintarCaixa(ctx, F, E, cx) {
  const y = F.y1 - cx.h;
  ctx.fillStyle = E.caixa; ctx.fillRect(F.x0, y, cx.larg, cx.h);
  usarFonte(ctx, 900, cx.fs, .06);
  ctx.fillStyle = E.caixaTexto; ctx.textAlign = "left";
  ctx.fillText("13", F.x0 + (cx.larg - cx.w) / 2, y + cx.h / 2 + (cx.cap * cx.fs) / 2);
}

/* ---------- o lambe inteiro ---------- */
function pintar(ctx, F, E, dado) {
  const larg = F.x1 - F.x0;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.fillStyle = E.fundo; ctx.fillRect(0, 0, F.w, F.h);
  const cap = razaoCap(ctx);

  // base: a caixa do 13 à esquerda e a assinatura à direita; a mais alta define a altura da faixa de baixo
  let cx = medirCaixa(ctx, F.caixa, cap);
  let sig = medirAssinatura(ctx, F, dado, larg - cx.larg - F.gap);
  const zona = Math.max(F.caixa, sig.h);

  // manchete, barra e fecho no que sobra por cima
  const ph = analisar(dado.texto);
  const pf = dado.fecho ? analisar(dado.fecho) : null;
  const alt = F.y1 - zona - F.gap - F.y0;
  const { a, b, g1, g2 } = compor(ctx, ph, pf, F, larg, alt, cap);

  // texto curto ou com palavra longa deixa folha sobrando: o "13" cresce com parte dela
  const sobra = alt - (a.h + g1 + F.barra + g2 + (b ? b.h : 0));
  const maxExtra = Math.max(0, Math.min(sobra * .8, F.caixa * 2));
  for (const f of [1, .8, .6, .4, .2]) {
    const extra = maxExtra * f;
    if (extra < 1) break;
    const cx2 = medirCaixa(ctx, F.caixa + extra, cap);
    if (cx2.larg > larg * .6) continue; // a caixa não come a assinatura
    const sig2 = medirAssinatura(ctx, F, dado, larg - cx2.larg - F.gap);
    if (sig2.h <= cx2.h && sig2.h <= zona + extra) { cx = cx2; sig = sig2; break; }
  }

  usarFonte(ctx, 900, a.fs, a.espaco);
  a.linhas.forEach((l, k) => pintarLinha(ctx, E, ph, l, F.x0, F.y0 + a.topo + a.capPx + k * a.passo, a.esp));
  const yBarra = F.y0 + a.h + g1;
  ctx.fillStyle = E.caixa; ctx.fillRect(F.x0, yBarra, larg, F.barra);
  if (b) {
    usarFonte(ctx, 900, b.fs, b.espaco);
    const y0 = yBarra + F.barra + g2 + b.topo + b.capPx;
    b.linhas.forEach((l, k) => pintarLinha(ctx, E, pf, l, F.x1 - b.larguras[k], y0 + k * b.passo, b.esp));
  }

  pintarCaixa(ctx, F, E, cx);
  pintarAssinatura(ctx, F, E, sig);
}

/* ---------- API: desenho, PDF e PNG ---------- */
const dadosDe = (item, c, b) => ({
  texto: item.texto, fecho: item.fecho, fonte: item.fonte, cidade: c.nome,
  host: (typeof location !== "undefined" && location.host) || "",
});

/* desenha no canvas, na largura que ele já tem (altura ajustada à proporção do formato) */
async function desenhar(canvas, dado, formato, largura) {
  const F = FORMATOS[formato];
  await carregarFontes();
  canvas.width = largura; canvas.height = Math.round((largura * F.h) / F.w);
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const s = canvas.width / F.w;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  pintar(ctx, F, PALETA[cor], dado);
  return true;
}

function paraBlob(canvas, tipo, qualidade) {
  return new Promise((res) => {
    try { canvas.toBlob((b) => res(b || null), tipo, qualidade); } catch (e) { res(null); }
  });
}

const chave = (item, c, b, formato) => `${c.cd}:${b ? b.g : ""}:${item.id}:${formato}:${cor}`;

const pngs = new Map(); // PNG do stories já pronto

async function gerarPng(item, c, b) {
  const k = chave(item, c, b, "stories");
  if (pngs.has(k)) return pngs.get(k);
  const canvas = document.createElement("canvas");
  if (!(await desenhar(canvas, dadosDe(item, c, b), "stories", FORMATOS.stories.w))) return null;
  const blob = await paraBlob(canvas, "image/png");
  canvas.width = canvas.height = 0;
  if (blob && fontesProntas()) pngs.set(k, blob); // desenhado com fonte de fallback não fica em cache
  return blob;
}

async function gerarPdf(item, c, b) {
  const canvas = document.createElement("canvas");
  if (!(await desenhar(canvas, dadosDe(item, c, b), "a4", FORMATOS.a4.w))) return null;
  const jpg = await paraBlob(canvas, "image/jpeg", .92);
  canvas.width = canvas.height = 0;
  if (!jpg) return null;
  const bytes = montarPdf(new Uint8Array(await jpg.arrayBuffer()), FORMATOS.a4.w, FORMATOS.a4.h);
  return new Blob([bytes], { type: "application/pdf" });
}

function salvar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const nomeArquivo = (item, c, b, ext) => `lambe-${item.id}-${c.cd}${b ? "-" + b.g : ""}-${cor}.${ext}`;
const evento = (item, c, b, formato, modo) => ({ lambe: item.id, formato, cor, modo, municipio: c.nome, uf: c.uf });

/* Celular e tablet: é ali que o menu de compartilhar do aparelho entrega a imagem direto pro stories e pro zap.
   No computador o botão baixa o PNG. */
const UA = navigator.userAgent || "";
const IOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const MOVEL = IOS || /Android/i.test(UA) || !!(navigator.userAgentData && navigator.userAgentData.mobile);

function baixarPng(blob, item, c, b, avisar) {
  salvar(blob, nomeArquivo(item, c, b, "png"));
  // navegador de dentro de aplicativo (Instagram, Facebook) no Android não tem menu de compartilhar e costuma barrar o download
  avisar(MOVEL && !navigator.share
    ? "Imagem salva. Se não baixou, abra o site no Chrome ou no Safari."
    : "Imagem salva — é só postar no stories");
  track("baixou_lambe", evento(item, c, b, "stories", "download"));
  return "download";
}

let espera = null; // { k, blob }: imagem que ficou pronta depois de o toque ter vencido; o próximo toque só envia

/* Abre o menu de compartilhar do aparelho com o PNG. Com a imagem já em cache, o share é chamado de forma síncrona,
   ainda dentro da ativação do usuário; se ela precisou ser gerada no clique e o navegador recusou (NotAllowedError),
   a imagem fica guardada e o segundo toque envia na hora. */
function enviarPng(blob, item, c, b, avisar) {
  const nome = nomeArquivo(item, c, b, "png");
  let arquivo = null;
  try { arquivo = new File([blob], nome, { type: "image/png" }); } catch (e) { arquivo = null; }
  if (!(MOVEL && arquivo && navigator.share && navigator.canShare && navigator.canShare({ files: [arquivo] }))) {
    return Promise.resolve(baixarPng(blob, item, c, b, avisar));
  }
  const dados = { files: [arquivo] };
  // no iOS, texto junto do arquivo faz WhatsApp e Instagram receberem só o texto: vai só a imagem
  if (!IOS) dados.text = `Leva Lula — ${c.nome}-${c.uf}\n${location.origin}${b ? caminhoBairro(c.cd, b.g) : caminhoCidade(c.cd)}`;
  const k = chave(item, c, b, "stories");
  return navigator.share(dados)
    .then(() => { espera = null; avisar(""); track("compartilhou_lambe", evento(item, c, b, "stories", "share")); return "share"; })
    .catch((err) => {
      const erro = err && err.name;
      // cancelou, ou tocou de novo com o menu ainda aberto: silêncio
      if (erro === "AbortError" || erro === "InvalidStateError") return null;
      if (erro === "NotAllowedError" && !(espera && espera.k === k)) {
        espera = { k, blob };
        avisar("Imagem pronta — toque de novo pra enviar");
        return null;
      }
      espera = null;
      return baixarPng(blob, item, c, b, avisar);
    });
}

let ocupado = false; // uma ação por vez: toque repetido não dispara download em dobro

function travar(fazer, avisar) {
  if (ocupado) return Promise.resolve(null);
  ocupado = true;
  let p;
  try { p = fazer(); } catch (e) { p = Promise.reject(e); }
  return p.catch(() => { avisar("Não deu pra gerar o lambe — tenta de novo."); return null; }).finally(() => { ocupado = false; });
}

/* "Baixar A4 (PDF)": gera a folha grande agora, no clique */
function baixarA4(item, c, b, avisar) {
  return travar(async () => {
    avisar("Gerando o PDF…");
    const pdf = await gerarPdf(item, c, b);
    if (!pdf) { avisar("Não deu pra gerar o PDF — tenta de novo."); return null; }
    salvar(pdf, nomeArquivo(item, c, b, "pdf"));
    avisar("PDF salvo — imprima em A4, tamanho real (100%)");
    track("baixou_lambe", evento(item, c, b, "a4", "download"));
    return "download";
  }, avisar);
}

/* "Mandar no stories/zap": menu de compartilhar do aparelho ou, sem isso, baixa o PNG */
function mandarStories(item, c, b, avisar) {
  const k = chave(item, c, b, "stories");
  const pronto = pngs.get(k) || (espera && espera.k === k ? espera.blob : null);
  return travar(() => pronto
    ? enviarPng(pronto, item, c, b, avisar)
    : gerarPng(item, c, b).then((blob) => {
      if (!blob) { avisar("Não deu pra gerar a imagem — tenta de novo."); return null; }
      return enviarPng(blob, item, c, b, avisar);
    }), avisar);
}

/* ---------- tela: seção "Lambe-lambe pra colar e postar" ---------- */
const AVISO = "Cole só onde pode: muro e portão com autorização do dono. Poste, ponto de ônibus, árvore e prédio público são proibidos pela lei eleitoral.";
const MINIATURA = 440; // largura do canvas da miniatura (A4)

/* descrição do lambe para leitor de tela: o texto sem as marcas de cor e a fonte */
const descricao = (item) => {
  const t = textoPlano(item);
  return `Lambe: ${t}${item.fonte ? `${/[.!?]$/.test(t) ? "" : "."} Fonte: ${item.fonte}` : ""}`;
};

const resumo = (item) => { const t = textoPlano(item); return t.length > 56 ? t.slice(0, 55).trim() + "…" : t; };

export function htmlLambes(e) {
  const c = e.cidade;
  const grupos = lambesDaTela(c, e.bairro);
  if (!grupos.length) return "";
  const botaoCor = (v, rotulo) =>
    `<button type="button" class="lambe-cor" data-lambe="cor" data-cor="${v}" aria-pressed="${cor === v}">${rotulo}</button>`;
  // só um grupo aparece por vez: o primeiro da tela (em bairro "urna" já vem na frente) ou o que a pessoa tinha escolhido
  if (!grupos.some((g) => g.id === local)) local = grupos[0].id;
  const chips = grupos.map((g) => {
    const n = g.itens.length;
    return `<button type="button" class="lambe-local" data-lambe="local" data-local="${esc(g.id)}" aria-pressed="${g.id === local}" aria-label="${esc(`${g.curto || g.rotulo}, ${n} ${n === 1 ? "lambe" : "lambes"}`)}">${esc(g.curto || g.rotulo)}<span class="lambe-n" aria-hidden="true">${n}</span></button>`;
  }).join("");
  const html = grupos.map((g, gi) => `
      <div class="lambes-grupo" data-local-grupo="${esc(g.id)}"${g.id === local ? "" : " hidden"}>
        <h3>${esc(g.rotulo)}</h3>
        ${g.onde ? `<p class="lambes-onde">${esc(g.onde)}</p>` : ""}
        <ul class="lambes-grade">${g.itens.map((i, k) => `
          <li class="lambe ${(gi + k) % 2 ? "torta-b" : "torta-a"}">
            <canvas width="${MINIATURA}" height="${Math.round(MINIATURA * FORMATOS.a4.h / FORMATOS.a4.w)}" role="img" data-lambe-tela="${esc(i.id)}" aria-label="${esc(descricao(i))}"></canvas>
            <div class="lambe-botoes">
              <button type="button" class="btn" data-lambe="a4" data-id="${esc(i.id)}" aria-label="${esc("Baixar A4 (PDF): " + resumo(i))}">Baixar A4 (PDF)</button>
              <button type="button" class="btn tinta" data-lambe="stories" data-id="${esc(i.id)}" aria-label="${esc("Mandar no stories ou zap: " + resumo(i))}">Mandar no stories/zap</button>
            </div>
          </li>`).join("")}
        </ul>
      </div>`).join("");
  return `
  <section class="cartaz lambes rasgo-topo rasgo-baixo torto-b" id="cartaz-lambes" data-indice="Lambes" aria-labelledby="lambesT">
    <h2 id="lambesT" tabindex="-1">Lambe-lambe pra colar e postar</h2>
    <p class="sub">Escolha onde vai colar. Uma frase por folha, com a fonte impressa. Imprima em A4 ou mande pro stories e pro zap.</p>
    <p class="lambes-aviso">${esc(AVISO)}</p>
    <div class="lambes-cores" role="group" aria-label="Cor do lambe">
      ${botaoCor("branco", "Fundo branco (gasta menos tinta)")}${botaoCor("preto", "Fundo preto")}
    </div>
    <div class="lambes-locais" role="group" aria-label="Onde vai colar">${chips}</div>
    ${html}
    <p class="lambes-status" id="lambesStatus" role="status" aria-live="polite"></p>
  </section>`;
}

const ociosa = () => new Promise((res) => {
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => res(), { timeout: 150 });
  else setTimeout(res, 40);
});

let obs = null;
let geracao = 0;
let ativo = null; // { sec, e, iniciado }

/* desliga o observador e invalida desenhos em andamento (nova tela ou saída da cidade) */
export function soltarLambes() {
  geracao++;
  ativo = null;
  if (obs) { obs.disconnect(); obs = null; }
}

/* desenha as miniaturas (e deixa o PNG do stories pronto), um canvas por vez, em tempo ocioso */
async function desenharTodos() {
  const a = ativo;
  if (!a) return;
  const minha = ++geracao;
  a.iniciado = true;
  const { cidade: c, bairro: b } = a.e;
  // todos os grupos são desenhados (o PNG em cache é o que deixa o compartilhar funcionar no primeiro toque), mas o que está à vista vai primeiro
  const grupos = lambesDaTela(c, b);
  const aberto = grupos.filter((g) => g.id === local);
  for (const g of [...aberto, ...grupos.filter((x) => x.id !== local)]) {
    for (const item of g.itens) {
      const cv = a.sec.querySelector(`canvas[data-lambe-tela="${item.id}"]`);
      if (minha !== geracao || !cv || !cv.isConnected) return;
      try {
        await desenhar(cv, dadosDe(item, c, b), "a4", MINIATURA);
        if (minha !== geracao) return;
        await ociosa();
        if (minha !== geracao) return;
        await gerarPng(item, c, b);
      } catch (err) { /* miniatura fica em branco; o clique tenta de novo */ }
      if (minha !== geracao) return;
      await ociosa();
    }
  }
}

/* liga o desenho das miniaturas: só quando a seção chega perto da tela */
export function montarLambes(raiz, e) {
  soltarLambes();
  const sec = raiz.querySelector("#cartaz-lambes");
  if (!sec) return;
  ativo = { sec, e, iniciado: false };
  const iniciar = () => ociosa().then(() => desenharTodos());
  if (typeof IntersectionObserver !== "function") { iniciar(); return; }
  obs = new IntersectionObserver((entradas) => {
    if (!entradas.some((x) => x.isIntersecting)) return;
    obs.disconnect(); obs = null;
    iniciar();
  }, { rootMargin: "300px 0px" });
  obs.observe(sec);
}

/* mensagem na região aria-live da seção; limpa antes para o leitor de tela repetir o mesmo aviso */
function avisar(raiz, msg) {
  const s = raiz.querySelector("#lambesStatus");
  if (!s) return;
  s.textContent = "";
  setTimeout(() => { s.textContent = msg; }, 40);
}

function trocarCor(raiz, nova) {
  if (!PALETA[nova] || nova === cor) return;
  cor = nova;
  raiz.querySelectorAll("[data-lambe='cor']").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cor === cor)));
  if (ativo && ativo.iniciado) desenharTodos();
  track("lambe_cor", { cor });
}

/* troca o grupo à vista só mexendo em hidden/aria-pressed: os canvas continuam os mesmos */
function trocarLocal(raiz, novo) {
  if (!novo || novo === local) return;
  const grupos = [...raiz.querySelectorAll(".lambes-grupo")];
  if (!grupos.some((g) => g.dataset.localGrupo === novo)) return;
  local = novo;
  grupos.forEach((g) => { g.hidden = g.dataset.localGrupo !== local; });
  raiz.querySelectorAll("[data-lambe='local']").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.local === local)));
  if (ativo && ativo.iniciado) desenharTodos(); // recomeça pelo grupo recém-aberto; o PNG já em cache não é refeito
  track("lambe_local", { local });
}

/* clique em qualquer botão com data-lambe: "cor", "local", "a4" ou "stories" */
export function acionarLambe(el, e, raiz) {
  const acao = el.dataset.lambe;
  if (acao === "cor") { trocarCor(raiz, el.dataset.cor); return; }
  if (acao === "local") { trocarLocal(raiz, el.dataset.local); return; }
  const c = e.cidade, b = e.bairro;
  const item = c && lambesDaTela(c, b).flatMap((g) => g.itens).find((i) => i.id === el.dataset.id);
  if (!item) return;
  const aviso = (msg) => avisar(raiz, msg);
  if (acao === "a4") baixarA4(item, c, b, aviso);
  else if (acao === "stories") mandarStories(item, c, b, aviso);
}
