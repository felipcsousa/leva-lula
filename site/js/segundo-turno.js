/* O 2º turno como dado: a data vive só aqui. As regras do jogo, o roteiro e o aviso dos lambes leem daqui os textos. */

export const SEGUNDO_TURNO = {
  votacao: { semana: "domingo", dia: 25, mes: "outubro" },
  // até quando vale panfleto, caminhada, carreata e carro de som
  fimDaRua: { semana: "sábado", dia: 24, mes: "outubro", hora: "22h" },
};

const { votacao, fimDaRua } = SEGUNDO_TURNO;

/* as datas já em forma de frase */
export const QUANDO = {
  votacao: `${votacao.semana}, ${votacao.dia} de ${votacao.mes}`,
  votacaoCurta: `${votacao.semana}, ${votacao.dia}`,
  votacaoDaEleicao: `${votacao.semana} da eleição, dia ${votacao.dia}`,
  fimDaRua: `${fimDaRua.semana}, ${fimDaRua.dia} de ${fimDaRua.mes}, às ${fimDaRua.hora}`,
};
