/* PDF mínimo, sem biblioteca: uma página A4 (595,28 × 841,89 pt) com uma imagem JPEG ocupando a folha inteira.
   O JPEG entra como veio do canvas (/DCTDecode), sem recompressão. Só ASCII fora do fluxo da imagem. */

export const A4_PT = { w: 595.28, h: 841.89 };

/* jpeg: Uint8Array do arquivo JPEG; largura e altura em pixels; devolve os bytes do PDF */
export function montarPdf(jpeg, larg, alt) {
  const enc = new TextEncoder();
  const partes = [];
  const posicoes = [];
  let tamanho = 0;
  const push = (p) => { partes.push(p); tamanho += p.length; };
  const txt = (s) => push(enc.encode(s));
  const objeto = (n, corpo) => { posicoes[n] = tamanho; txt(`${n} 0 obj\n${corpo}\nendobj\n`); };

  const conteudo = `q ${A4_PT.w} 0 0 ${A4_PT.h} 0 0 cm /Im0 Do Q`;

  txt("%PDF-1.4\n");
  push(Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a)); // marca de binário
  objeto(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objeto(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  objeto(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PT.w} ${A4_PT.h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  posicoes[4] = tamanho;
  txt(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${larg} /Height ${alt} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  txt("\nendstream\nendobj\n");
  objeto(5, `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`);

  const xref = tamanho;
  let tabela = "xref\n0 6\n0000000000 65535 f \n";
  for (let n = 1; n <= 5; n++) tabela += String(posicoes[n]).padStart(10, "0") + " 00000 n \n";
  txt(tabela + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const saida = new Uint8Array(tamanho);
  let pos = 0;
  for (const p of partes) { saida.set(p, pos); pos += p.length; }
  return saida;
}
