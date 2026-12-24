'use strict';
/* En enkel, giltig PDF med några textrader. Används när mallar ska renderas i demon.
   Inte kommunens mall, bara en illustration. */
const esc = s => String(s).replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
function toLatin1(s) { return Buffer.from(String(s), 'latin1').toString('latin1'); }
function pdf(rows) {
  const lines = rows.slice(0, 52).map((r, i) => `BT /F1 ${i === 0 ? 15 : 10} Tf 50 ${790 - i * 14.5} Td (${esc(toLatin1(r))}) Tj ET`).join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  const stream = Buffer.from(lines, 'latin1');
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream.toString('latin1')}\nendstream`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
module.exports = { pdf };
