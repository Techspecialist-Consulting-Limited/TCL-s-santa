// A one-sheet Excel file from a table of text: bold header, fitted columns, header kept in view.
// An .xlsx is a zip of small XML files; stored uncompressed, so no library is needed.
const xlsx = (() => {
  const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc32 = bytes => (bytes.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

  function zip(files) {
    const encoder = new TextEncoder(), parts = [], directory = [];
    // Numbers are written low byte first, as [value, width] pairs.
    const record = (...fields) => Uint8Array.from(fields.flatMap(([value, width]) =>
      Array.from({ length: width }, (_, i) => (value >>> (8 * i)) & 255)));
    let offset = 0;
    for (const [path, text] of files) {
      const name = encoder.encode(path), data = encoder.encode(text);
      // version, UTF-8 names, stored, time, date (1 January 1980), checksum, sizes, name, extra
      const shared = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [33, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
      const local = record([0x04034b50, 4], ...shared);
      parts.push(local, name, data);
      directory.push(record([0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
      offset += local.length + name.length + data.length;
    }
    const size = directory.reduce((total, part) => total + part.length, 0);
    const end = record([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]);
    const all = [...parts, ...directory, end];
    const out = new Uint8Array(all.reduce((total, part) => total + part.length, 0));
    all.reduce((at, part) => (out.set(part, at), at + part.length), 0);
    return out;
  }

  // Text cells are never read as formulas. Control characters are not allowed in XML.
  const escape = value => String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const column = i => String.fromCharCode(65 + i); // up to 26 columns

  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const DOCS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

  function build(sheetName, table) {
    const last = column(table[0].length - 1) + table.length;
    const widths = table[0].map((_, i) => Math.min(70, Math.max(12, ...table.map(row => String(row[i] ?? '').length)) + 3));
    const rows = table.map((row, r) => `<row r="${r + 1}">${row.map((value, c) =>
      `<c r="${column(c)}${r + 1}" t="inlineStr"${r ? '' : ' s="1"'}><is><t xml:space="preserve">${escape(value)}</t></is></c>`).join('')}</row>`).join('');

    return zip([
      ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/></Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${DOCS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${DOCS}"><sheets><sheet name="${escape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${DOCS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${DOCS}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14285A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`],
    ]);
  }

  return { build, zip };
})();
if (typeof module === 'object' && module.exports) module.exports = xlsx;
