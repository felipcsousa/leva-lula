/* Formatação e escape. Todo texto vindo da API passa por esc() antes de entrar em innerHTML. */

export const B = "Flávio Bolsonaro";

/* número finito e positivo, ou 0 (null, "", NaN, Infinity e negativos viram 0) */
export const numPos = (x) => { const v = Number(x); return x != null && Number.isFinite(v) && v > 0 ? v : 0; };
export const positivo = (x) => numPos(x) > 0;

export const fmt = (n) => (n == null || Number.isNaN(Number(n)) ? "—" : Number(n).toLocaleString("pt-BR"));

export const pct = (x) =>
  x == null || Number.isNaN(Number(x))
    ? "—"
    : Number(x).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

/* pontos percentuais com 1 casa: 8,3 */
export const pts = (x) =>
  x == null || Number.isNaN(Number(x)) ? "—" : Math.abs(Number(x)).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/* o texto de um trecho de HTML (as frases da tela viram texto de zap) */
export const semTags = (html) => html.replace(/<[^>]+>/g, "");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/* nome sem acento, maiúsculo, espaços únicos — para comparar cidades */
export function norm(s) {
  return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
}

/* função orçamentária (vem do Tesouro sem acento) -> nome que o eleitor usa */
const FUNCAO_CIDADAO = {
  "SAUDE": "saúde", "EDUCACAO": "educação", "TRANSPORTE": "transporte e estradas", "TRANSPORTES": "transporte e estradas",
  "ASSISTENCIA SOCIAL": "assistência social", "SANEAMENTO": "saneamento",
  "URBANISMO": "obra e cidade", "HABITACAO": "moradia", "SEGURANCA PUBLICA": "segurança",
  "DESPORTO E LAZER": "esporte e lazer", "CULTURA": "cultura", "CIENCIA E TECNOLOGIA": "ciência e tecnologia",
  "COMERCIO E SERVICOS": "comércio e serviços", "GESTAO AMBIENTAL": "meio ambiente", "JUDICIARIA": "justiça",
  "ESSENCIAL A JUSTICA": "justiça", "DIREITOS DA CIDADANIA": "direitos da cidadania", "INDUSTRIA": "indústria",
  "ORGANIZACAO AGRARIA": "reforma agrária", "ADMINISTRACAO": "administração",
};
export const nomeFuncao = (f) => FUNCAO_CIDADAO[norm(f)] || String(f).toLowerCase();

export function fmtMi(v) {
  if (v >= 1e6) return "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (v >= 1e3) return "R$ " + Math.round(v / 1e3).toLocaleString("pt-BR") + " mil";
  return "R$ " + Math.round(v).toLocaleString("pt-BR");
}

export const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${fmt(n)} ${varios}`);

/* `vista` é o sufixo da aba (agir, lambes, bairros); o placar, que é o padrão, não leva sufixo */
const sufixo = (vista) => (vista && vista !== "placar" ? `/${vista}` : "");
export const caminhoBairro = (cd, g, vista) => `/b/${encodeURIComponent(cd)}/${encodeURIComponent(g)}${sufixo(vista)}`;
export const caminhoCidade = (cd, vista) => `/c/${encodeURIComponent(cd)}${sufixo(vista)}`;
/* a URL do simulador guarda só o escopo (cidade ou estado), nunca o cenário */
export const caminhoSimulador = ({ cd, uf } = {}) => "/simulador" + (cd ? `?c=${encodeURIComponent(cd)}` : uf ? `?uf=${encodeURIComponent(uf)}` : "");

/* a ficha de fonte que fecha cada bloco de números */
export const fichaTse = (ano = 2026, extra = "") =>
  `<span class="ficha">Fonte: TSE · ${ano} · 1º turno${extra ? " · " + extra : ""}</span>`;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/* "2026-08" -> "ago/2026"; formato desconhecido some */
export function mesRef(ref) {
  const m = String(ref || "").match(/^(\d{4})-(\d{2})/);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return "";
  return `${MESES[Number(m[2]) - 1]}/${m[1]}`;
}

export const TIPO_ROTULO = {
  virar: "Pra Lula virar",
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

/* Investimento federal só dos anos do governo Lula (2023 em diante): 2022 ainda era o governo anterior.
   Devolve {v, rot} ou null quando não há o detalhe ano a ano. */
export function invLula(feitos) {
  const pa = feitos && feitos.investimentos && feitos.investimentos.por_ano;
  if (!pa) return null;
  const anos = Object.keys(pa).filter((a) => Number(a) >= 2023 && Number(pa[a]) > 0).sort();
  if (!anos.length) return null;
  const v = anos.reduce((s, a) => s + Number(pa[a]), 0);
  return { v, anos, rot: anos.length > 1 ? `${anos[0]}–${anos[anos.length - 1]}` : anos[0] };
}
