/* Artes pro zap: cartaz de lambe-lambe desenhado em canvas (1080×1350, 4:5) e o compartilhamento da imagem.
   Tudo é determinístico: a semente vem de c.cd + tema.id, então a mesma cidade/tema sempre gera o mesmo cartaz.
   O blob do PNG é guardado em cache quando a miniatura é desenhada, para o clique em "Mandar essa arte" chamar
   navigator.share ainda dentro da ativação do usuário. */
import { esc, caminhoCidade } from "./formato.js";
import { track } from "./rastro.js";
import { temasDaCidade, descricaoTema } from "./artes-textos.js";

const W = 1080, H = 1350;
const ANTON = '"Anton","Arial Narrow",sans-serif';
const ARCHIVO = '"Archivo","Helvetica Neue",sans-serif';
const COR = {
  muro: "#413c36", papel: "#ede4d0", papel2: "#e6dbc4", papel3: "#f1e9d8",
  verm: "#c1121f", vermEsc: "#8f0d17", tinta: "#1a1512", tinta2: "#4a423a",
};

/* ---------- semente e sorteio ---------- */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function sorteio(semente) {
  let a = semente | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- fontes ---------- */
let fontes = null;
function carregarFontes() {
  if (!fontes) {
    fontes = Promise.resolve().then(() => {
      if (!document.fonts || !document.fonts.load) return;
      return Promise.all([
        document.fonts.load("400 100px Anton", "ÃÇÉÍ0123456789"),
        document.fonts.load("900 40px Archivo", "ãçéí"),
        document.fonts.load("700 40px Archivo", "ãçéí"),
        document.fonts.load("600 40px Archivo", "ãçéí"),
      ]);
    }).catch(() => { /* sem as fontes: desenha com o fallback */ });
  }
  return fontes;
}

function fontesProntas() {
  try { return !document.fonts || !document.fonts.check || (document.fonts.check("400 100px Anton") && document.fonts.check("900 40px Archivo")); }
  catch (e) { return true; }
}

const fAnton = (px) => `400 ${Math.round(px)}px ${ANTON}`;
const fArchivo = (peso, px) => `${peso} ${Math.round(px)}px ${ARCHIVO}`;

/* ---------- medida e quebra de linha ---------- */
function quebrar(ctx, texto, larg) {
  const palavras = String(texto).split(/\s+/).filter(Boolean);
  const cabe = (s) => ctx.measureText(s).width <= larg;
  const linhas = [];
  let atual = "";
  for (let p of palavras) {
    while (!cabe(p) && p.length > 1) { // palavra maior que a linha: parte por caracteres (último recurso)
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

/* maior fonte (de max até min) em que o texto cabe em maxLinhas, sem partir palavra */
function ajustarTexto(ctx, texto, { fonte, max, min, larg, maxLinhas, lh }) {
  const palavras = String(texto).split(/\s+/).filter(Boolean);
  let fs = Math.max(min, Math.round(max));
  for (;; fs -= 2) {
    if (fs < min) fs = min;
    ctx.font = fonte(fs);
    const inteira = palavras.every((w) => ctx.measureText(w).width <= larg);
    const linhas = quebrar(ctx, texto, larg);
    if ((inteira && linhas.length <= maxLinhas) || fs <= min) {
      return { fs, linhas, passo: fs * lh };
    }
  }
}

/* uma linha só: maior fonte em que a largura cabe */
function ajustarLinha(ctx, texto, { fonte, max, min, larg }) {
  let fs = Math.max(min, Math.round(max));
  for (; fs > min; fs -= 2) {
    ctx.font = fonte(fs);
    if (ctx.measureText(texto).width <= larg) return fs;
  }
  return min;
}

const altura = (ctx, texto) => {
  const m = ctx.measureText(texto);
  return m.actualBoundingBoxAscent || 0;
};

/* ---------- fundo: o muro ---------- */
function pintarMuro(ctx, r) {
  ctx.fillStyle = COR.muro;
  ctx.fillRect(0, 0, W, H);
  const manchas = [[W * .15, H * .1, 520, "rgba(0,0,0,.34)"], [W * .9, H * .92, 620, "rgba(0,0,0,.4)"], [W * .6, H * .45, 420, "rgba(120,100,82,.14)"]];
  for (const [x, y, rr, cor] of manchas) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, cor); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // cartazes velhos colados por baixo: só nas bordas, quase imperceptíveis
  const velhos = ["#2c2420", "#4b4036", "#352c26", "#51463a", "#2a211d"];
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(r() * W, r() * H);
    ctx.rotate((r() - .5) * .12);
    ctx.globalAlpha = .55;
    ctx.fillStyle = velhos[i % velhos.length];
    ctx.fillRect(-110 - r() * 90, -150 - r() * 100, 220 + r() * 180, 300 + r() * 200);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(0,0,0,.07)";
  for (let i = 0; i < 380; i++) {
    ctx.beginPath(); ctx.arc(r() * W, r() * H, 1 + r() * 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

/* ---------- a folha de papel ---------- */
const PX0 = 64, PX1 = 1016, PY0 = 64, PY1 = 1292;
const CX0 = PX0 + 60, CX1 = PX1 - 60, LARG = CX1 - CX0;

/* contorno da folha: borda de cima sempre rasgada, a de baixo só às vezes */
function contornoFolha(r) {
  const topo = [], baixo = [];
  for (let x = PX0; x < PX1; x += 18 + r() * 14) topo.push([x, PY0 + 3 + r() * 15 + (r() > .86 ? r() * 9 : 0)]);
  topo.push([PX1, PY0 + 6 + r() * 8]);
  const rasga = r() > .45;
  for (let x = PX1; x > PX0; x -= 18 + r() * 14) baixo.push([x, rasga ? PY1 - 3 - r() * 14 - (r() > .88 ? r() * 8 : 0) : PY1 - r() * 3]);
  baixo.push([PX0, rasga ? PY1 - 6 - r() * 8 : PY1]);
  return { topo, baixo, rasga };
}

function tracarFolha(ctx, g) {
  ctx.beginPath();
  g.topo.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  g.baixo.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
}

function pintarFolha(ctx, g, r) {
  // fibra clara na borda rasgada
  tracarFolha(ctx, g);
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#f8f2e4"; ctx.lineWidth = 9; ctx.stroke();
  ctx.fillStyle = COR.papel; ctx.fill();
  ctx.save();
  tracarFolha(ctx, g); ctx.clip();
  // manchas de cola e tempo
  for (let i = 0; i < 6; i++) {
    const x = PX0 + r() * (PX1 - PX0), y = PY0 + r() * (PY1 - PY0), rr = 120 + r() * 220;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, "rgba(140,110,60,.075)"); gr.addColorStop(1, "rgba(140,110,60,0)");
    ctx.fillStyle = gr; ctx.fillRect(PX0, PY0, PX1 - PX0, PY1 - PY0);
  }
  // dobra horizontal
  const yd = PY0 + (PY1 - PY0) * (.48 + r() * .08);
  ctx.fillStyle = "rgba(0,0,0,.055)"; ctx.fillRect(PX0, yd, PX1 - PX0, 2);
  ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(PX0, yd + 2, PX1 - PX0, 2);
  // grão
  ctx.fillStyle = "rgba(90,70,40,.06)";
  for (let i = 0; i < 700; i++) ctx.fillRect(PX0 + r() * (PX1 - PX0), PY0 + r() * (PY1 - PY0), 1 + r() * 2, 1 + r() * 2);
  ctx.restore();
}

/* meia-tom: pontos que crescem da esquerda para a direita e somem nas bordas de cima e de baixo */
function meiaTom(ctx, x0, y0, x1, y1) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  ctx.fillStyle = "rgba(26,21,18,.15)";
  const passo = 14;
  for (let y = y0 + passo / 2, ln = 0; y < y1; y += passo, ln++) {
    const fy = Math.pow(Math.sin(Math.PI * (y - y0) / (y1 - y0)), .6);
    for (let x = x0 + (ln % 2 ? passo / 2 : 0); x < x1; x += passo) {
      const fx = (x - x0) / (x1 - x0);
      const rr = (.8 + 4.2 * fx) * fy;
      if (rr < .7) continue;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/* fita adesiva translúcida num canto (sem amarelo: fita cinza-papel) */
function fita(ctx, x, y, ang, r) {
  const w = 176, h = 54;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 5; i++) ctx.lineTo(-w / 2 + (i % 2 ? 6 : 0), -h / 2 + (h * i) / 5);
  ctx.lineTo(w / 2, h / 2);
  for (let i = 5; i >= 0; i--) ctx.lineTo(w / 2 - (i % 2 ? 0 : 6), -h / 2 + (h * i) / 5);
  ctx.closePath();
  ctx.fillStyle = "rgba(226,220,204,.58)"; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.14)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { const yy = -h / 2 + 9 + i * 18 + r() * 3; ctx.beginPath(); ctx.moveTo(-w / 2 + 14, yy); ctx.lineTo(w / 2 - 14, yy); ctx.stroke(); }
  ctx.restore();
}

/* ---------- planta: mede tudo numa escala k e devolve as posições ---------- */
const Y_INI = PY0 + 54, Y_FIM = PY1 - 44;

function planejar(ctx, tema, c, linha, k) {
  const p = { k };
  const fontesTxt = [`Fato: ${tema.fonteFato}`, `Número: ${linha.fonte}`];
  if (tema.comLula && tema.comLula.fonte) fontesTxt.splice(1, 0, `Lula: ${tema.comLula.fonte}`);

  // tarja vermelha com a cidade
  const nome = `${c.nome} · ${c.uf}`.toUpperCase();
  const tagLarg = (CX1 + 34) - CX0 - 36;
  p.tagFs = ajustarLinha(ctx, nome, { fonte: fAnton, max: 52, min: 26, larg: tagLarg });
  p.tagTexto = nome;
  p.tagH = 80;

  // título
  p.titulo = ajustarTexto(ctx, tema.titulo.toUpperCase().replace(/×/g, "X"), { fonte: fAnton, max: 128 * k, min: 54, larg: LARG, maxLinhas: 3, lh: 1.04 });
  ctx.font = fAnton(p.titulo.fs);
  p.titulo.cap = altura(ctx, "H");
  p.titulo.h = p.titulo.cap + (p.titulo.linhas.length - 1) * p.titulo.passo + p.titulo.fs * .08;
  p.reguaH = 12;

  // número
  p.numFs = ajustarLinha(ctx, linha.numero, { fonte: fAnton, max: 340 * k, min: 90, larg: LARG });
  ctx.font = fAnton(p.numFs);
  p.numAsc = altura(ctx, linha.numero) || p.numFs * .8;
  p.numPad = 34;
  p.numH = p.numAsc + p.numPad * 2;

  // texto da cidade
  p.texto = ajustarTexto(ctx, linha.texto, { fonte: (px) => fArchivo(900, px), max: 50 * k, min: 28, larg: LARG, maxLinhas: 3, lh: 1.16 });
  ctx.font = fArchivo(900, p.texto.fs);
  p.texto.asc = altura(ctx, "Hg") || p.texto.fs * .75;
  p.texto.h = p.texto.asc + (p.texto.linhas.length - 1) * p.texto.passo + p.texto.fs * .24;

  // complemento (etiqueta de papel)
  if (linha.complemento) {
    const padC = 16;
    p.comp = ajustarTexto(ctx, linha.complemento, { fonte: (px) => fArchivo(700, px), max: 36 * k, min: 24, larg: LARG - padC * 2 - 8, maxLinhas: 2, lh: 1.2 });
    ctx.font = fArchivo(700, p.comp.fs);
    p.comp.asc = altura(ctx, "Hg") || p.comp.fs * .75;
    p.comp.larg = Math.min(LARG, Math.ceil(Math.max(...p.comp.linhas.map((l) => ctx.measureText(l).width))) + padC * 2 + 8);
    p.comp.pad = padC;
    p.comp.h = p.comp.asc + (p.comp.linhas.length - 1) * p.comp.passo + p.comp.fs * .24 + padC * 2;
  }

  // bloco do fato (tarja de tinta)
  const padF = 32;
  const medirBloco = (texto) => {
    const b = ajustarTexto(ctx, texto, { fonte: (px) => fArchivo(700, px), max: 50 * k, min: 28, larg: LARG - padF * 2, maxLinhas: 5, lh: 1.26 });
    ctx.font = fArchivo(700, b.fs);
    b.asc = altura(ctx, "Hg") || b.fs * .75;
    b.pad = padF;
    b.h = b.asc + (b.linhas.length - 1) * b.passo + b.fs * .24 + padF * 2;
    return b;
  };
  p.fato = medirBloco(tema.fato);
  // contraste "× Lula" (tarja vermelha), quando o tema tem
  if (tema.comLula && tema.comLula.texto) {
    p.lula = medirBloco(tema.comLula.texto);
    p.lula.fs = p.fato.fs = Math.min(p.lula.fs, p.fato.fs); // os dois lados no mesmo corpo
    p.fato = Object.assign(medirBlocoFixo(ctx, tema.fato, p.fato.fs, padF), {});
    p.lula = medirBlocoFixo(ctx, tema.comLula.texto, p.fato.fs, padF);
    p.seloLula = (tema.comLula.selo || "Governo Lula · 2023–2026").toUpperCase();
    p.gapVs = 42;
  }
  p.selo = (tema.selo || "FATO").toUpperCase();
  p.fatoSaliencia = 24; // a etiqueta "FATO" pendura acima do bloco

  // rodapé: fontes em Archivo 600 (23px, nunca menos que 22) e assinatura
  ctx.font = fArchivo(600, 23);
  p.rodape = { fs: 23, passo: 30, blocos: fontesTxt.map((t) => quebrar(ctx, t, LARG)) };
  const nLinhas = p.rodape.blocos.reduce((s, b) => s + b.length, 0);
  p.rodape.h = nLinhas * 30 + 6;
  p.assinaturaH = 148; // tarja "VOTE 13"
  p.rodapeTotal = 22 + p.rodape.h + 14 + p.assinaturaH + 9;

  // gaps base entre os blocos: tarja|título|régua|número|texto|(complemento)|fato|rodapé
  p.gaps = [30, 24, 10, 22, linha.complemento ? 16 : 0, 46 + p.fatoSaliencia * 0, 24];
  const fixo = p.tagH + p.titulo.h + p.reguaH + p.numH + p.texto.h + (p.comp ? p.comp.h : 0) + p.fato.h + p.fatoSaliencia + (p.lula ? p.gapVs + p.fatoSaliencia + p.lula.h : 0) + p.rodapeTotal;
  p.total = fixo + p.gaps.reduce((s, g) => s + g, 0);
  return p;
}

/* escolhe a maior escala em que tudo cabe; sobra de altura vira respiro entre os blocos */
function planoFinal(ctx, tema, c, linha) {
  let p = null;
  for (let k = 1; k >= .46; k -= .04) {
    p = planejar(ctx, tema, c, linha, k);
    if (p.total <= Y_FIM - Y_INI) break;
  }
  const sobra = Y_FIM - Y_INI - p.total;
  if (sobra > 0) {
    const ativos = p.gaps.map((g, i) => (g > 0 ? i : -1)).filter((i) => i >= 0);
    const extra = Math.min(sobra / ativos.length, 44);
    ativos.forEach((i) => { p.gaps[i] += extra; });
    p.total += extra * ativos.length;
  }
  return p;
}

/* ---------- pintura de cada bloco ---------- */
function escreverLinhas(ctx, linhas, x, base, passo) {
  linhas.forEach((l, i) => ctx.fillText(l, x, base + i * passo));
}

function pintarTarja(ctx, p, y, r) {
  const x0 = PX0 - 14, x1 = CX1 + 34;
  ctx.save();
  ctx.translate(x0, y + p.tagH / 2);
  ctx.rotate(-.022 + (r() - .5) * .01);
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(7, 9 - p.tagH / 2, x1 - x0, p.tagH); // sombra dura
  ctx.fillStyle = COR.verm; ctx.fillRect(0, -p.tagH / 2, x1 - x0, p.tagH);
  ctx.fillStyle = COR.vermEsc; ctx.fillRect(0, p.tagH / 2 - 7, x1 - x0, 7);
  ctx.font = fAnton(p.tagFs);
  ctx.textBaseline = "alphabetic";
  const asc = altura(ctx, "H");
  ctx.fillStyle = "rgba(26,21,18,.38)"; ctx.fillText(p.tagTexto, CX0 - x0 + 3, asc / 2 - 3 + 3); // chapa de estêncil deslocada
  ctx.fillStyle = COR.papel; ctx.fillText(p.tagTexto, CX0 - x0, asc / 2 - 3);
  ctx.restore();
}

/* bloco na largura toda com corpo fixo (os dois lados do "×" usam o mesmo tamanho de letra) */
function medirBlocoFixo(ctx, texto, fs, pad) {
  ctx.font = fArchivo(700, fs);
  const linhas = quebrar(ctx, texto, LARG - pad * 2);
  const asc = altura(ctx, "Hg") || fs * .75, passo = fs * 1.26;
  return { fs, linhas, passo, asc, pad, h: asc + (linhas.length - 1) * passo + fs * .24 + pad * 2 };
}

/* tarja de fato com a etiqueta de autoria pendurada: preta (Bolsonaro) ou vermelha (Lula) */
function pintarFato(ctx, f, selo, y, r, fundo = COR.tinta, corSelo = COR.verm) {
  const x = CX0, w = LARG, h = f.h;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-.014);
  // bloco de tinta com borda levemente irregular
  const j = () => (r() - .5) * 7;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + j(), -h / 2 + j());
  ctx.lineTo(-w / 6 + j(), -h / 2 + j());
  ctx.lineTo(w / 5 + j(), -h / 2 + j());
  ctx.lineTo(w / 2 + j(), -h / 2 + j());
  ctx.lineTo(w / 2 + j(), 0 + j());
  ctx.lineTo(w / 2 + j(), h / 2 + j());
  ctx.lineTo(w / 6 + j(), h / 2 + j());
  ctx.lineTo(-w / 3 + j(), h / 2 + j());
  ctx.lineTo(-w / 2 + j(), h / 2 + j());
  ctx.lineTo(-w / 2 + j(), 0 + j());
  ctx.closePath();
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.save(); ctx.translate(7, 9); ctx.fill(); ctx.restore();
  ctx.fillStyle = fundo; ctx.fill();
  ctx.fillStyle = COR.papel;
  ctx.font = fArchivo(700, f.fs);
  ctx.textBaseline = "alphabetic";
  escreverLinhas(ctx, f.linhas, -w / 2 + f.pad, -h / 2 + f.pad + f.asc, f.passo);
  // etiqueta pendurada no canto: de quem é o fato
  ctx.font = fAnton(ajustarLinha(ctx, selo, { fonte: fAnton, max: 34, min: 22, larg: w - 28 - 34 - 20 }));
  const tw = ctx.measureText(selo).width + 34;
  ctx.save();
  ctx.translate(-w / 2 + 28, -h / 2 - 8);
  ctx.rotate(-.05);
  ctx.fillStyle = corSelo; ctx.fillRect(0, -30, tw, 48);
  ctx.fillStyle = COR.papel; ctx.fillText(selo, 17, 8);
  ctx.restore();
  ctx.restore();
}

function pintarComplemento(ctx, p, y) {
  const c = p.comp;
  ctx.save();
  ctx.translate(CX0, y);
  ctx.rotate(-.012);
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(5, 6, c.larg, c.h);
  ctx.fillStyle = COR.papel3; ctx.fillRect(0, 0, c.larg, c.h);
  ctx.strokeStyle = COR.tinta; ctx.lineWidth = 4; ctx.strokeRect(2, 2, c.larg - 4, c.h - 4);
  ctx.fillStyle = COR.tinta;
  ctx.font = fArchivo(700, c.fs);
  escreverLinhas(ctx, c.linhas, c.pad + 4, c.pad + c.asc, c.passo);
  ctx.restore();
}

/* host em Archivo 700, encolhendo até caber ao lado do "VOTE 13" */
function ajustarLinhaFonte(ctx, texto, larg) {
  return fArchivo(700, ajustarLinha(ctx, texto, { fonte: (px) => fArchivo(700, px), max: 25, min: 16, larg }));
}

function pintarRodape(ctx, p, y) {
  ctx.save();
  ctx.strokeStyle = COR.tinta; ctx.lineWidth = 3; ctx.setLineDash([14, 9]);
  ctx.beginPath(); ctx.moveTo(CX0, y + 2); ctx.lineTo(CX1, y + 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = fArchivo(600, p.rodape.fs);
  ctx.fillStyle = COR.tinta2;
  ctx.textBaseline = "alphabetic";
  let yy = y + 22 + 22;
  for (const bloco of p.rodape.blocos) { escreverLinhas(ctx, bloco, CX0, yy, p.rodape.passo); yy += bloco.length * p.rodape.passo; }
  // chamada de voto: tarja vermelha de ponta a ponta, com a assinatura dentro
  const yt = y + 22 + p.rodape.h + 14, ht = p.assinaturaH;
  ctx.fillStyle = COR.tinta; ctx.fillRect(CX0 + 8, yt + 9, LARG, ht); // desregistro
  ctx.fillStyle = COR.verm; ctx.fillRect(CX0, yt, LARG, ht);
  ctx.fillStyle = COR.papel;
  ctx.font = fAnton(118);
  ctx.fillText("VOTE 13", CX0 + 30, yt + ht - 24);
  const host = (typeof location !== "undefined" && location.host) || "";
  ctx.textAlign = "right";
  ctx.font = fAnton(40);
  ctx.fillText("LEVA LULA", CX1 - 28, yt + (host ? 62 : 84));
  if (host) {
    ctx.font = ajustarLinhaFonte(ctx, host, LARG - 30 - 28 - 470);
    ctx.fillText(host, CX1 - 28, yt + 100);
  }
  ctx.textAlign = "left";
  ctx.restore();
}

/* ---------- a arte inteira ---------- */
function pintar(ctx, tema, c, linha) {
  const r = sorteio(hash(`${c.cd}|${tema.id}`));
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  pintarMuro(ctx, r);

  const g = contornoFolha(r);
  const ang = (r() - .5) * .036; // até ±1°
  const cx = (PX0 + PX1) / 2, cy = (PY0 + PY1) / 2;
  const girar = () => { ctx.translate(cx, cy); ctx.rotate(ang); ctx.translate(-cx, -cy); };

  // sombra dura da folha, deslocada no eixo da tela
  ctx.save();
  ctx.translate(11, 15); girar(); tracarFolha(ctx, g);
  ctx.fillStyle = "rgba(0,0,0,.46)"; ctx.fill();
  ctx.restore();

  ctx.save();
  girar();
  pintarFolha(ctx, g, r);

  const p = planoFinal(ctx, tema, c, linha);
  let y = Y_INI;

  pintarTarja(ctx, p, y, r); y += p.tagH + p.gaps[0];

  // título
  ctx.fillStyle = COR.tinta;
  ctx.font = fAnton(p.titulo.fs);
  escreverLinhas(ctx, p.titulo.linhas, CX0, y + p.titulo.cap, p.titulo.passo);
  y += p.titulo.h + p.gaps[1];

  // régua vermelha
  ctx.fillStyle = COR.verm; ctx.fillRect(CX0, y, 150, p.reguaH);
  y += p.reguaH + p.gaps[2];

  // número, dominante, sobre o meia-tom
  meiaTom(ctx, PX0, y, PX1, y + p.numH);
  ctx.font = fAnton(p.numFs);
  const base = y + p.numPad + p.numAsc;
  ctx.fillStyle = "rgba(26,21,18,.9)"; ctx.fillText(linha.numero, CX0 + 6, base + 7); // desregistro da tinta preta
  ctx.fillStyle = COR.verm; ctx.fillText(linha.numero, CX0, base);
  y += p.numH + p.gaps[3];

  // texto da cidade
  ctx.fillStyle = COR.tinta;
  ctx.font = fArchivo(900, p.texto.fs);
  escreverLinhas(ctx, p.texto.linhas, CX0, y + p.texto.asc, p.texto.passo);
  y += p.texto.h + p.gaps[4];

  if (p.comp) { pintarComplemento(ctx, p, y); y += p.comp.h + p.gaps[5]; } else y += p.gaps[5];

  y += p.fatoSaliencia;
  pintarFato(ctx, p.fato, p.selo, y, r); y += p.fato.h;
  if (p.lula) {
    const meio = y + p.gapVs / 2 + 4;
    y += p.gapVs + p.fatoSaliencia;
    pintarFato(ctx, p.lula, p.seloLula, y, r, COR.verm, COR.tinta); y += p.lula.h;
    // o "VS" carimbado na emenda dos dois blocos
    ctx.save();
    ctx.translate(CX1 - 74, meio);
    ctx.rotate(.08);
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fillStyle = COR.papel; ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = COR.tinta; ctx.stroke();
    ctx.fillStyle = COR.tinta; ctx.font = fAnton(46); ctx.textAlign = "center";
    ctx.fillText("VS", 0, 18);
    ctx.restore();
  }
  y += p.gaps[6];

  pintarRodape(ctx, p, y);

  // fitas nos cantos
  fita(ctx, PX0 + 30, PY0 + 12, -.66, r);
  fita(ctx, PX1 - 30, PY0 + 16, .6, r);
  if (!g.rasga) fita(ctx, PX1 - 40, PY1 - 14, -.55, r);
  ctx.restore();
}

/* ---------- API: desenho + cache do blob ---------- */
const blobs = new Map();
const chaveBlob = (tema, c) => `${c.cd}:${tema.id}`;

function paraBlob(canvas) {
  return new Promise((res) => {
    try { canvas.toBlob((b) => res(b || null), "image/png"); } catch (e) { res(null); }
  });
}

/* desenha o cartaz no canvas (1080×1350) e guarda o PNG em cache; devolve o blob (ou null) */
export async function desenharArte(canvas, tema, c) {
  const linha = tema.linha || tema.linhaCidade(c);
  if (!linha) return null;
  await carregarFontes();
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  pintar(ctx, tema, c, linha);
  const chave = chaveBlob(tema, c);
  if (blobs.has(chave)) return blobs.get(chave);
  const b = await paraBlob(canvas);
  if (b && fontesProntas()) blobs.set(chave, b); // cartaz desenhado com fonte de fallback não fica em cache
  return b;
}

async function gerarBlob(tema, c) {
  const cache = blobs.get(chaveBlob(tema, c));
  if (cache) return cache;
  const canvas = document.createElement("canvas");
  return desenharArte(canvas, tema, c);
}

function baixar(blob, nome, tema, c, avisar) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  avisar("Imagem salva — é só anexar no WhatsApp");
  track("compartilhou_arte", { tema: tema.id, municipio: c.nome, uf: c.uf, modo: "download" });
  return "download";
}

/* o blob já está em cache no clique: o share é chamado de forma síncrona, ainda dentro da ativação do usuário */
function enviar(blob, tema, c, avisar) {
  const nome = `leva-lula-${tema.id}-${c.cd}.png`;
  let arquivo = null;
  try { arquivo = new File([blob], nome, { type: "image/png" }); } catch (e) { arquivo = null; }
  const texto = `Leva Lula — ${c.nome}-${c.uf}: confira o seu bairro.\n${location.origin}${caminhoCidade(c.cd)}`;
  if (arquivo && navigator.share && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    return navigator.share({ files: [arquivo], text: texto })
      .then(() => { track("compartilhou_arte", { tema: tema.id, municipio: c.nome, uf: c.uf, modo: "share" }); return "share"; })
      .catch((err) => {
        // cancelou, ou tocou de novo com o menu ainda aberto: silêncio
        if (err && (err.name === "AbortError" || err.name === "InvalidStateError")) return null;
        return baixar(blob, nome, tema, c, avisar);
      });
  }
  return Promise.resolve(baixar(blob, nome, tema, c, avisar));
}

let enviando = false; // um envio por vez: toque repetido não dispara download

/* "Mandar essa arte": compartilha a imagem pelo menu do aparelho ou, sem isso, baixa o PNG */
export function compartilharArte(tema, c, { avisar = () => {} } = {}) {
  if (enviando) return Promise.resolve(null);
  enviando = true;
  const solta = () => { enviando = false; };
  const pronto = blobs.get(chaveBlob(tema, c));
  let p;
  try {
    p = pronto ? enviar(pronto, tema, c, avisar) : gerarBlob(tema, c).then((b) => {
      if (!b) { avisar("Não deu pra gerar a imagem — tenta de novo."); return null; }
      return enviar(b, tema, c, avisar);
    });
  } catch (e) { p = Promise.reject(e); }
  return p.catch(() => { avisar("Não deu pra mandar a imagem — tenta de novo."); return null; }).finally(solta);
}

/* ---------- tela: seção "Leve no zap" e desenho preguiçoso das miniaturas ---------- */
export function htmlArtes(e) {
  const c = e.cidade;
  const temas = temasDaCidade(c);
  if (!temas.length) return "";
  const itens = temas.map((t, i) => `<li class="arte ${i % 2 ? "torta-b" : "torta-a"}">
      <canvas width="${W}" height="${H}" role="img" data-arte-tela="${esc(t.id)}" aria-label="${esc(descricaoTema(t, c))}"></canvas>
      <p class="arte-rotulo">${esc(t.rotulo)}</p>
      <button type="button" class="btn" data-arte="${esc(t.id)}" aria-label="Mandar a arte ${esc(t.rotulo)} no zap">Mandar essa arte</button>
    </li>`).join("");
  return `
  <section class="cartaz artes rasgo-topo rasgo-baixo torto-b" id="cartaz-artes" aria-labelledby="artesT">
    <h2 id="artesT" tabindex="-1">Leve no zap</h2>
    <p class="sub">Cartazes com o número da sua cidade — toque para mandar.</p>
    <ul class="artes-grade">${itens}</ul>
    <p class="artes-status" id="artesStatus" role="status" aria-live="polite"></p>
    <p class="proc"><span class="ficha">Fonte de cada número impressa no cartaz</span></p>
  </section>`;
}

const ociosa = () => new Promise((res) => {
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => res(), { timeout: 150 });
  else setTimeout(res, 40);
});

let obsArtes = null;
let geracao = 0;

/* desliga o observador e invalida desenhos em andamento (nova tela ou saída da cidade) */
export function soltarArtes() {
  geracao++;
  if (obsArtes) { obsArtes.disconnect(); obsArtes = null; }
}

/* liga o desenho das miniaturas: só quando a seção chega perto da tela, um canvas por vez, em tempo ocioso */
export function montarArtes(raiz, c) {
  soltarArtes();
  const sec = raiz.querySelector("#cartaz-artes");
  if (!sec) return;
  const minha = geracao;
  const temas = temasDaCidade(c);
  const desenhar = async () => {
    for (const tema of temas) {
      if (minha !== geracao) return;
      const cv = sec.querySelector(`canvas[data-arte-tela="${tema.id}"]`);
      if (!cv || !cv.isConnected) return;
      try { await desenharArte(cv, tema, c); } catch (err) { /* miniatura fica em branco; o clique tenta de novo */ }
      if (minha !== geracao) return;
      await ociosa();
    }
  };
  const iniciar = () => ociosa().then(() => (minha === geracao ? desenhar() : null));
  if (typeof IntersectionObserver !== "function") { iniciar(); return; }
  obsArtes = new IntersectionObserver((entradas) => {
    if (!entradas.some((x) => x.isIntersecting)) return;
    obsArtes.disconnect(); obsArtes = null;
    iniciar();
  }, { rootMargin: "300px 0px" });
  obsArtes.observe(sec);
}

/* mensagem na região aria-live da seção; limpa antes para o leitor de tela repetir o mesmo aviso */
export function avisarArte(raiz, msg) {
  const s = raiz.querySelector("#artesStatus");
  if (!s) return;
  s.textContent = "";
  setTimeout(() => { s.textContent = msg; }, 40);
}
