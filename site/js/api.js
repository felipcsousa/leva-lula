/* Cliente da API. Cada chamada cria o próprio timeout e devolve erros tipados (ApiErro). */

export class ApiErro extends Error {
  /* tipo: "http" | "timeout" | "rede" | "invalido" | "cancelado" */
  constructor(tipo, status = 0, detail = "") {
    super(detail || tipo);
    this.tipo = tipo;
    this.status = status;
    this.detail = detail;
  }
}

async function pedir(url, { timeout = 25000, signal, corpo } = {}) {
  const ctrl = new AbortController();
  let estourou = false;
  const timer = setTimeout(() => { estourou = true; ctrl.abort(); }, timeout);
  const repassa = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener("abort", repassa, { once: true });
  }
  try {
    const init = { signal: ctrl.signal, headers: { Accept: "application/json" } };
    if (corpo !== undefined) {
      init.method = "POST";
      init.body = JSON.stringify(corpo);
      init.headers["Content-Type"] = "application/json";
    }
    const r = await fetch(url, init);
    if (!r.ok) {
      let detail = "";
      try { const j = await r.json(); if (j && typeof j.detail === "string") detail = j.detail; } catch (e) { /* corpo vazio */ }
      throw new ApiErro("http", r.status, detail);
    }
    try { return await r.json(); } catch (e) { throw new ApiErro("invalido", r.status); }
  } catch (e) {
    if (e instanceof ApiErro) throw e;
    if (e && e.name === "AbortError") throw new ApiErro(estourou ? "timeout" : "cancelado");
    throw new ApiErro("rede");
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", repassa);
  }
}

const seg = encodeURIComponent;
export const cep = (c, o) => pedir(`/api/cep/${seg(c)}`, o);
export const municipio = (cd, o) => pedir(`/api/municipio/${seg(cd)}`, o);
export const bairro = (cd, g, o) => pedir(`/api/bairro/${seg(cd)}/${seg(g)}`, o);
export const mapa = (cd, o) => pedir(`/api/mapa/${seg(cd)}`, { timeout: 40000, ...o });
export const cidades = (q, o) => pedir(`/api/cidades?q=${seg(q)}`, o);
export const totais = (o) => pedir("/api/totais", o);
/* lat/lng já chegam arredondados (3 casas) e vão no corpo, não na URL: a posição não cai em log de acesso */
export const perto = (lat, lng, o) => pedir("/api/perto", { ...o, corpo: { lat, lng } });

/* mensagem humana para qualquer erro; `detail` do servidor tem prioridade */
export function mensagemErro(e) {
  if (!(e instanceof ApiErro)) return "Algo deu errado do nosso lado. Tenta de novo.";
  if (e.tipo === "timeout") return "A consulta demorou demais — tenta de novo.";
  if (e.tipo === "rede") return "Sem conexão com o servidor. Confere a internet e tenta em instantes.";
  if (e.tipo === "invalido") return "O servidor respondeu algo que não entendi. Tenta de novo.";
  if (e.detail) return e.detail;
  if (e.status === 429) return "Muitas consultas em pouco tempo — espera um minuto e tenta de novo.";
  if (e.status === 404) return "Não encontrado.";
  if (e.status === 503) return "O serviço de CEP está fora do ar agora — tenta de novo daqui a pouco.";
  return "O servidor teve um problema. Tenta de novo em instantes.";
}
