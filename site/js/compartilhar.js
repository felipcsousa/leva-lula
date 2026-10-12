/* Mandar para fora do site: o WhatsApp com o texto pronto e o link da tela atual (menu do aparelho ou, sem ele, copiado).
   Fica fora de formato.js (que não abre janela) e de rastro.js (que é só analytics). */
import { track } from "./rastro.js";

export const abrirZap = (texto) => window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener");

/* copia `texto`; sem a API do navegador (http, aparelho antigo), tenta o jeito antigo. Devolve se conseguiu. */
async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch (e) { /* sem API ou sem permissão: tenta o jeito antigo */ }
  const foco = document.activeElement;
  const ta = document.createElement("textarea");
  ta.value = texto;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed; top:0; left:0; opacity:0";
  document.body.appendChild(ta);
  ta.select();
  try { return document.execCommand("copy"); } catch (e) { return false; } finally {
    ta.remove();
    if (foco instanceof HTMLElement) foco.focus({ preventScroll: true });
  }
}

/* Compartilha a URL da tela atual (no simulador, ela já leva o cenário). Devolve como foi:
   "share" (menu do aparelho), "copia" (link copiado), "" (a pessoa fechou o menu) ou null (não deu para nenhum dos dois).
   `tela` ("home" | "bairro" | "cidade" | "simulador") e `via` são tudo o que vai para o analytics: nunca a URL. */
export async function compartilharLink({ tela, texto }) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: document.title, text: texto, url: location.href });
      track("compartilhou_link", { via: "share", tela });
      return "share";
    } catch (e) {
      if (e && e.name === "AbortError") return "";
      /* o menu falhou por outro motivo: cai para copiar o link */
    }
  }
  if (!(await copiar(location.href))) return null;
  track("compartilhou_link", { via: "copia", tela });
  return "copia";
}
