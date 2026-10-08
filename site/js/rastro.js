/* GA4. Nunca envia CEP: só município, UF, bairro e tipo. Analytics nunca bloqueia a página. */
export function track(evento, params = {}) {
  try {
    if (typeof window.gtag === "function") window.gtag("event", evento, params);
  } catch (e) { /* silencioso */ }
}
