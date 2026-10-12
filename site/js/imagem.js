/* Imagem em canvas, compartilhada pelos lambes e pelo card do simulador: paleta, fontes, PNG e o fluxo de envio
   (menu de compartilhar do celular ou, sem ele, download). Nada aqui conhece a tela de quem chama. */

const ARCHIVO = '"Archivo","Arial Black","Helvetica Neue",sans-serif';

export const PALETA = {
  branco: {
    fundo: "#ffffff", texto: "#111111", azul: "#1a237e", verm: "#c1121f", caixa: "#c1121f", caixaTexto: "#ffffff", cinza: "#666666",
  },
  preto: {
    fundo: "#111111", texto: "#ffffff", azul: "#7886ff", verm: "#ee3340", caixa: "#c1121f", caixaTexto: "#ffffff", cinza: "#a8a8a8",
  },
};

/* ---------- fontes ---------- */
let fontes = null;
export function carregarFontes() {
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

export function fontesProntas() {
  try { return !document.fonts || !document.fonts.check || (document.fonts.check("900 100px Archivo") && document.fonts.check("700 40px Archivo")); }
  catch (e) { return true; }
}

/* Archivo no peso e no espaçamento (fração do corpo) pedidos; medir e desenhar usam a mesma configuração */
export function usarFonte(ctx, peso, fs, espaco = 0) {
  ctx.font = `${peso} ${fs.toFixed(2)}px ${ARCHIVO}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(espaco * fs).toFixed(2)}px`;
}

/* ---------- arquivo ---------- */
export function paraBlob(canvas, tipo, qualidade) {
  return new Promise((res) => {
    try { canvas.toBlob((b) => res(b || null), tipo, qualidade); } catch (e) { res(null); }
  });
}

export function salvar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- enviar o PNG ----------
   Celular e tablet: é ali que o menu de compartilhar do aparelho entrega a imagem direto pro stories e pro zap.
   No computador o botão baixa o PNG. */
const UA = navigator.userAgent || "";
const IOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const MOVEL = IOS || /Android/i.test(UA) || !!(navigator.userAgentData && navigator.userAgentData.mobile);

let espera = null; // { k, blob }: imagem que ficou pronta depois de o toque ter vencido; o próximo toque só envia

/* a imagem da chave `k` que ficou esperando o segundo toque, ou null */
export const prontaDe = (k) => (espera && espera.k === k ? espera.blob : null);

/* Abre o menu de compartilhar do aparelho com o PNG ou, sem ele, baixa. Com a imagem já em mãos, o share é chamado de
   forma síncrona, ainda dentro da ativação do usuário; se ela precisou ser gerada no clique e o navegador recusou
   (NotAllowedError), a imagem fica guardada (prontaDe(k)) e o segundo toque envia na hora.
   `texto` vai junto da imagem (menos no iOS). `textos`: { salvo, semMenu, toque }, as mensagens ao usuário: baixou,
   baixou num navegador sem menu de compartilhar, e "toque de novo". `avisar(msg)` as mostra.
   Devolve (promessa): "enviado" | "salvo" | "cancelado" | "precisa-toque". */
export function compartilharPng({ blob, nome, texto, k, avisar, textos }) {
  const baixar = () => {
    salvar(blob, nome);
    // navegador de dentro de aplicativo (Instagram, Facebook) no Android não tem menu de compartilhar e costuma barrar o download
    avisar(MOVEL && !navigator.share ? textos.semMenu : textos.salvo);
    return "salvo";
  };
  let arquivo = null;
  try { arquivo = new File([blob], nome, { type: "image/png" }); } catch (e) { arquivo = null; }
  if (!(MOVEL && arquivo && navigator.share && navigator.canShare && navigator.canShare({ files: [arquivo] }))) {
    return Promise.resolve(baixar());
  }
  const dados = { files: [arquivo] };
  // no iOS, texto junto do arquivo faz WhatsApp e Instagram receberem só o texto: vai só a imagem
  if (!IOS) dados.text = texto;
  return navigator.share(dados)
    .then(() => { espera = null; avisar(""); return "enviado"; })
    .catch((err) => {
      const erro = err && err.name;
      // cancelou, ou tocou de novo com o menu ainda aberto: silêncio
      if (erro === "AbortError" || erro === "InvalidStateError") return "cancelado";
      if (erro === "NotAllowedError" && !prontaDe(k)) {
        espera = { k, blob };
        avisar(textos.toque);
        return "precisa-toque";
      }
      espera = null;
      return baixar();
    });
}
