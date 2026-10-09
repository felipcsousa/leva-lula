/* Formatação e escape. Todo texto vindo da API passa por esc() antes de entrar em innerHTML. */

export const B = "Flávio Bolsonaro";

export const fmt = (n) => (n == null || Number.isNaN(Number(n)) ? "—" : Number(n).toLocaleString("pt-BR"));

export const pct = (x) =>
  x == null || Number.isNaN(Number(x))
    ? "—"
    : Number(x).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

/* pontos percentuais com 1 casa: 8,3 */
export const pts = (x) =>
  x == null || Number.isNaN(Number(x)) ? "—" : Math.abs(Number(x)).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/* nome sem acento, maiúsculo, espaços únicos — para comparar cidades */
export function norm(s) {
  return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
}

export function fmtMi(v) {
  if (v >= 1e6) return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (v >= 1e3) return "R$ " + Math.round(v / 1e3).toLocaleString("pt-BR") + " mil";
  return "R$ " + Math.round(v).toLocaleString("pt-BR");
}

export const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${fmt(n)} ${varios}`);

export const caminhoBairro = (cd, g) => `/b/${encodeURIComponent(cd)}/${encodeURIComponent(g)}`;
export const caminhoCidade = (cd) => `/c/${encodeURIComponent(cd)}`;

export const TIPO_ROTULO = {
  virar: "Pra virar",
  urna: "Levar à urna",
  base: "Base firme",
  baixa: "Pouca prioridade",
  sem_dado: "Sem dado",
};

export function nomeBairro(b) {
  if (!b) return "";
  return b.nome || (b.rural ? "Zona rural" : "Bairro sem nome");
}

/* quem está na frente: "lula" | "flavio" | "empate" | null */
export function lider(r) {
  if (!r || r.p_lula == null || r.p_flavio == null) return null;
  if (r.p_lula > r.p_flavio) return "lula";
  if (r.p_flavio > r.p_lula) return "flavio";
  return "empate";
}
