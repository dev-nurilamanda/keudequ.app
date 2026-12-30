/**
 * Penulis berkas Excel (.xlsx) kecil, murni, tanpa pustaka tambahan: ZIP tanpa kompresi berisi XML.
 * Cukup untuk pembukuan sebulan (beberapa ratus baris).
 */
export type Style = 'text' | 'title' | 'subtitle' | 'muted' | 'bold' | 'head' | 'headRight' | 'code' | 'date' | 'num' | 'sum' | 'sumNum' | 'total' | 'totalNum' | 'right';
/** `f` = rumus tanpa "=". `v` tetap diisi hasilnya, supaya pratinjau (WhatsApp, HP) yang tidak menghitung rumus tetap menampilkan angka. */
export type XCell = { v?: string | number; f?: string; s?: Style } | null;
export type XSheet = { name: string; widths: number[]; rows: XCell[][]; /** Baris judul tabel (mulai 1): dibekukan, diulang saat dicetak, bisa disaring. */ headRow?: number; filterTo?: number };

const NUM = 164;
const DAY = 165;
// [font, fill, border, format, rata]
const STYLES: Record<Style, [number, number, number, number, string?]> = {
  text: [0, 0, 0, 0],
  title: [2, 0, 0, 0],
  subtitle: [3, 0, 0, 0],
  muted: [4, 0, 0, 0],
  bold: [1, 0, 0, 0],
  head: [5, 2, 0, 0],
  headRight: [5, 2, 0, 0, 'right'],
  code: [0, 0, 0, 0, 'left'],
  date: [0, 0, 0, DAY, 'left'],
  num: [0, 0, 0, NUM],
  sum: [1, 0, 1, 0],
  sumNum: [1, 0, 1, NUM],
  total: [1, 3, 2, 0],
  totalNum: [1, 3, 2, NUM],
  right: [0, 0, 0, 0, 'right'],
};
const STYLE_ID = Object.fromEntries(Object.keys(STYLES).map((k, i) => [k, i])) as Record<Style, number>;

// Karakter kendali dilarang di XML: satu saja membuat Excel menolak seluruh berkas.
const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const col = (i: number) => String.fromCharCode(65 + i); // sampai Z, cukup di sini

/** "2026-12-21" → nomor hari Excel. */
export const excelDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000) + 25_569;
};

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';

function cellXml(c: XCell, ref: string) {
  if (!c) return '';
  const s = ` s="${STYLE_ID[c.s ?? 'text']}"`;
  const f = c.f ? `<f>${esc(c.f)}</f>` : '';
  if (typeof c.v === 'number') return `<c r="${ref}"${s}>${f}<v>${c.v}</v></c>`;
  if (c.v === undefined) return `<c r="${ref}"${s}/>`;
  if (f) return `<c r="${ref}"${s} t="str">${f}<v>${esc(c.v)}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`;
}

function sheetXml(s: XSheet, first: boolean) {
  const pane = s.headRow ? `<pane ySplit="${s.headRow}" topLeftCell="A${s.headRow + 1}" activePane="bottomLeft" state="frozen"/>` : '';
  const rows = s.rows.map((r, i) => (r.length ? `<row r="${i + 1}">${r.map((c, k) => cellXml(c, `${col(k)}${i + 1}`)).join('')}</row>` : '')).join('');
  const filter = s.headRow && s.filterTo ? `<autoFilter ref="A${s.headRow}:${col(s.widths.length - 1)}${s.filterTo}"/>` : '';
  return (
    `${XML}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView showGridLines="0"${first ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
    `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${rows}</sheetData>${filter}<pageMargins left="0.6" right="0.6" top="0.7" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="9" fitToHeight="0"/></worksheet>`
  );
}

const font = (size: number, x = '') => `<font>${x.includes('b') ? '<b/>' : ''}<sz val="${size}"/><color rgb="${x.includes('w') ? 'FFFFFFFF' : x.includes('m') ? 'FF56616B' : 'FF101418'}"/><name val="Arial"/><family val="2"/></font>`;
const solid = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
const border = (top: string, bottom: string) => `<border><left/><right/>${top ? `<top style="${top}"><color auto="1"/></top>` : '<top/>'}${bottom ? `<bottom style="${bottom}"><color auto="1"/></bottom>` : '<bottom/>'}<diagonal/></border>`;
const stylesXml = () =>
  `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="${NUM}" formatCode="#,##0;(#,##0);&quot;-&quot;"/><numFmt numFmtId="${DAY}" formatCode="dd/mm/yyyy"/></numFmts>` +
  `<fonts count="6">${font(10)}${font(10, 'b')}${font(14, 'b')}${font(12, 'b')}${font(10, 'm')}${font(10, 'bw')}</fonts>` +
  `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${solid('FF101418')}${solid('FFE7F7EF')}</fills>` +
  `<borders count="3">${border('', '')}${border('thin', '')}${border('thin', 'double')}</borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="${Object.keys(STYLES).length}">${Object.values(STYLES)
    .map(([f, fill, b, n, h]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${h ? ` applyAlignment="1"><alignment horizontal="${h}"/></xf>` : '/>'}`)
    .join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function xlsx(sheets: XSheet[]): Uint8Array {
  const names = sheets
    .map((s, i) => {
      const q = `'${s.name}'!`;
      const filter = s.headRow && s.filterTo ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q}$A$${s.headRow}:$${col(s.widths.length - 1)}$${s.filterTo}</definedName>` : '';
      return filter + (s.headRow ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${q}$${s.headRow}:$${s.headRow}</definedName>` : '');
    })
    .join('');
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`,
    ],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    [
      'xl/workbook.xml',
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', stylesXml()],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, i === 0)]),
  ]);
}

/** UTF-8 tanpa TextEncoder (tidak bergantung pada versi Hermes). */
function utf8(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    let c = ch.codePointAt(0)!;
    if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd; // emoji terpotong
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(files: [name: string, text: string][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let at = 0;
  const le = (...v: [size: 2 | 4, n: number][]) => Uint8Array.from(v.flatMap(([size, n]) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255)));
  for (const [path, text] of files) {
    const name = utf8(path);
    const data = utf8(text);
    // versi, tanda, tanpa kompresi, jam 00.00, 1 Jan 1980, crc, ukuran ×2, panjang nama, tambahan
    const info: [2 | 4, number][] = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    const local = le([4, 0x04034b50], ...info);
    parts.push(local, name, data);
    central.push(le([4, 0x02014b50], [2, 20], ...info, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), name);
    at += local.length + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const all = [...parts, ...central, le([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0])];
  const out = new Uint8Array(at + size + 22);
  let i = 0;
  for (const p of all) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}
