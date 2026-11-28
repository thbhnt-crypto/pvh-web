import * as zlib from 'node:zlib';

export interface ParsedXlsxSheet {
  name: string;
  path: string;
  /** 0-based dense rows of cell text values (row 1 col A => rows[0][0]) */
  rows: string[][];
}

export interface ParsedXlsxWorkbook {
  sheets: ParsedXlsxSheet[];
  getSheet: (nameOrIndex: string | number) => ParsedXlsxSheet | undefined;
  getCell: (sheetNameOrIndex: string | number, cellRef: string) => string;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function colLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export function colIndexToLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function parseCellRef(ref: string): { colIdx: number; rowNum: number } {
  const m = /^([A-Za-z]+)(\d+)$/.exec(ref.trim());
  if (!m) {
    throw new Error(`Invalid Excel cell reference: ${ref}`);
  }
  return {
    colIdx: colLettersToIndex(m[1]),
    rowNum: parseInt(m[2], 10),
  };
}

/**
 * Unzips all entries from a ZIP/XLSX buffer via Central Directory (supports Java ZipOutputStream data descriptors).
 */
export function unzipEntries(buf: Buffer): Map<string, Buffer> {
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP/XLSX archive: End of Central Directory (EOCD) not found');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = new Map<string, Buffer>();
  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    const sig = buf.readUInt32LE(ptr);
    if (sig !== 0x02014b50) {
      throw new Error(`Invalid Central Directory header signature at offset ${ptr}`);
    }
    const compressionMethod = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const fileNameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);

    const fileName = buf.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf8');
    ptr += 46 + fileNameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;

    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Invalid Local File Header at offset ${localHeaderOffset} for ${fileName}`);
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compSlice = buf.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      entries.set(fileName, Buffer.from(compSlice));
    } else if (compressionMethod === 8) {
      entries.set(fileName, zlib.inflateRawSync(compSlice));
    } else {
      throw new Error(`Unsupported ZIP compression method ${compressionMethod} for ${fileName}`);
    }
  }

  return entries;
}

/**
 * Packs a Map<entryName, rawBuffer> into a standard valid ZIP/XLSX Buffer using Node native zlib.
 */
export function zipEntries(entries: Map<string, Buffer>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  let count = 0;

  for (const [name, raw] of entries.entries()) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = zlib.deflateRawSync(raw);
    const crc = zlib.crc32(raw) >>> 0;

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4); // version needed 2.0
    localHdr.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHdr.writeUInt16LE(8, 8); // DEFLATE
    localHdr.writeUInt16LE(0, 10); // mod time
    localHdr.writeUInt16LE(0x5d7c, 12); // mod date
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(comp.length, 18);
    localHdr.writeUInt32LE(raw.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    const localHeaderOffset = offset;
    localParts.push(localHdr, nameBuf, comp);
    offset += localHdr.length + nameBuf.length + comp.length;

    const cdHdr = Buffer.alloc(46);
    cdHdr.writeUInt32LE(0x02014b50, 0);
    cdHdr.writeUInt16LE(20, 4); // version made by
    cdHdr.writeUInt16LE(20, 6); // version needed
    cdHdr.writeUInt16LE(0x0800, 8); // UTF-8
    cdHdr.writeUInt16LE(8, 10); // DEFLATE
    cdHdr.writeUInt16LE(0, 12);
    cdHdr.writeUInt16LE(0x5d7c, 14);
    cdHdr.writeUInt32LE(crc, 16);
    cdHdr.writeUInt32LE(comp.length, 20);
    cdHdr.writeUInt32LE(raw.length, 24);
    cdHdr.writeUInt16LE(nameBuf.length, 28);
    cdHdr.writeUInt16LE(0, 30);
    cdHdr.writeUInt16LE(0, 32);
    cdHdr.writeUInt16LE(0, 34);
    cdHdr.writeUInt16LE(0, 36);
    cdHdr.writeUInt32LE(0, 38);
    cdHdr.writeUInt32LE(localHeaderOffset, 42);

    centralParts.push(cdHdr, nameBuf);
    count++;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function parseSharedStrings(xml: string): string[] {
  const result: string[] = [];
  const siRegex = /<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1];
    const tRegex = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g;
    let text = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      text += decodeXmlEntities(tMatch[1]);
    }
    result.push(text);
  }
  return result;
}

function resolveWorksheetPaths(entries: Map<string, Buffer>): Array<{ name: string; path: string }> {
  const wbXml = entries.get('xl/workbook.xml')?.toString('utf8') ?? '';
  const relsXml = entries.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? '';

  const relMap = new Map<string, string>();
  const relTagRegex = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/g;
  let rm: RegExpExecArray | null;
  while ((rm = relTagRegex.exec(relsXml)) !== null) {
    const attrs = rm[1];
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) {
      const normalized = target.startsWith('/')
        ? target.replace(/^\/+/, '')
        : target.startsWith('xl/')
          ? target
          : `xl/${target.replace(/^\.\//, '')}`;
      relMap.set(id, normalized);
    }
  }

  const sheets: Array<{ name: string; path: string }> = [];
  const sheetTagRegex = /<(?:\w+:)?sheet\b([^>]*?)\/?>/g;
  let sm: RegExpExecArray | null;
  let fallbackIdx = 1;
  while ((sm = sheetTagRegex.exec(wbXml)) !== null) {
    const attrs = sm[1];
    const name = decodeXmlEntities(/\bname="([^"]*)"/.exec(attrs)?.[1] ?? `Sheet${fallbackIdx}`);
    const rId = /\br:id="([^"]+)"/.exec(attrs)?.[1] ?? /\bid="([^"]+)"/.exec(attrs)?.[1];
    const path = (rId && relMap.get(rId)) || `xl/worksheets/sheet${fallbackIdx}.xml`;
    sheets.push({ name, path });
    fallbackIdx++;
  }

  if (sheets.length === 0 && entries.has('xl/worksheets/sheet1.xml')) {
    sheets.push({ name: 'Sheet1', path: 'xl/worksheets/sheet1.xml' });
  }
  return sheets;
}

function parseWorksheetRows(xml: string, sharedStrings: string[]): string[][] {
  const rowMap = new Map<number, Map<number, string>>();
  let maxRow = 0;

  const rowRegex = /<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g;
  let rowMatch: RegExpExecArray | null;
  let autoRowNum = 0;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowInner = rowMatch[2];
    const explicitRow = /\br="(\d+)"/.exec(rowAttrs)?.[1];
    const rowNum = explicitRow ? parseInt(explicitRow, 10) : ++autoRowNum;
    autoRowNum = rowNum;
    if (rowNum > maxRow) maxRow = rowNum;

    const colMap = rowMap.get(rowNum) ?? new Map<number, string>();
    const cellRegex = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let cellMatch: RegExpExecArray | null;
    let autoColIdx = 0;

    while ((cellMatch = cellRegex.exec(rowInner)) !== null) {
      const cAttrs = cellMatch[1];
      const cInner = cellMatch[2] ?? '';
      const refAttr = /\br="([A-Za-z]+\d+)"/.exec(cAttrs)?.[1];
      const colIdx = refAttr ? parseCellRef(refAttr).colIdx : autoColIdx;
      autoColIdx = colIdx + 1;

      const cellType = /\bt="([^"]+)"/.exec(cAttrs)?.[1] ?? '';
      let val = '';

      if (cellType === 'inlineStr') {
        const tRegex = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRegex.exec(cInner)) !== null) {
          val += decodeXmlEntities(tm[1]);
        }
      } else {
        const vRaw = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(cInner)?.[1];
        if (vRaw !== undefined) {
          const decoded = decodeXmlEntities(vRaw);
          if (cellType === 's') {
            const sIdx = parseInt(decoded, 10);
            val = sharedStrings[sIdx] ?? '';
          } else if (cellType === 'b') {
            val = decoded === '1' || decoded.toLowerCase() === 'true' ? 'TRUE' : 'FALSE';
          } else {
            val = decoded;
          }
        }
      }

      colMap.set(colIdx, val);
    }

    rowMap.set(rowNum, colMap);
  }

  const rows: string[][] = [];
  for (let r = 1; r <= maxRow; r++) {
    const colMap = rowMap.get(r);
    if (!colMap || colMap.size === 0) {
      rows.push([]);
      continue;
    }
    const maxCol = Math.max(...colMap.keys());
    const rowArr: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      rowArr.push(colMap.get(c) ?? '');
    }
    rows.push(rowArr);
  }
  return rows;
}

/**
 * Parses an `.xlsx` Buffer into sheet names, 2D cell grids, and cell lookup helpers.
 */
export function readXlsxWorkbook(buf: Buffer): ParsedXlsxWorkbook {
  const entries = unzipEntries(buf);
  const sharedStringsXml = entries.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];
  const sheetInfos = resolveWorksheetPaths(entries);

  const sheets: ParsedXlsxSheet[] = sheetInfos.map((info) => {
    const xml = entries.get(info.path)?.toString('utf8') ?? '';
    return {
      name: info.name,
      path: info.path,
      rows: xml ? parseWorksheetRows(xml, sharedStrings) : [],
    };
  });

  const getSheet = (nameOrIndex: string | number): ParsedXlsxSheet | undefined => {
    if (typeof nameOrIndex === 'number') {
      return sheets[nameOrIndex];
    }
    return sheets.find((s) => s.name === nameOrIndex);
  };

  const getCell = (sheetNameOrIndex: string | number, cellRef: string): string => {
    const sheet = getSheet(sheetNameOrIndex);
    if (!sheet) return '';
    const { colIdx, rowNum } = parseCellRef(cellRef);
    return sheet.rows[rowNum - 1]?.[colIdx] ?? '';
  };

  return { sheets, getSheet, getCell };
}

function buildCellXml(cellRef: string, val: string | number | null, existingStyleAttr?: string): string {
  const stylePart = existingStyleAttr ? ` s="${existingStyleAttr}"` : '';
  if (val === null || val === '') {
    return `<c r="${cellRef}"${stylePart}/>`;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return `<c r="${cellRef}"${stylePart}><v>${val}</v></c>`;
  }
  return `<c r="${cellRef}"${stylePart} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(val))}</t></is></c>`;
}

/**
 * Clones an `.xlsx` Buffer and updates/inserts cell values (by A1 ref, e.g. `{ D8: 9.5, B7: 'Tên sách' }`)
 * in the target worksheet while keeping all other cells, metadata, styles, and sheets intact.
 */
export function modifyXlsxSheetCells(
  buf: Buffer,
  sheetNameOrIndex: string | number,
  updates: Record<string, string | number | null>
): Buffer {
  const entries = unzipEntries(buf);
  const sheetInfos = resolveWorksheetPaths(entries);
  const targetInfo =
    typeof sheetNameOrIndex === 'number'
      ? sheetInfos[sheetNameOrIndex]
      : sheetInfos.find((s) => s.name === sheetNameOrIndex);

  if (!targetInfo) {
    throw new Error(`Worksheet "${String(sheetNameOrIndex)}" not found in workbook`);
  }

  const sheetXml = entries.get(targetInfo.path)?.toString('utf8');
  if (!sheetXml) {
    throw new Error(`Worksheet XML "${targetInfo.path}" missing in archive`);
  }

  const rowAttrsMap = new Map<number, string>();
  const rowCellsMap = new Map<number, Map<number, { xml: string; style?: string }>>();

  const sheetDataMatch = /<((?:\w+:)?sheetData)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?sheetData>)/.exec(
    sheetXml
  );
  if (!sheetDataMatch) {
    throw new Error(`Worksheet "${targetInfo.path}" has no <sheetData> element`);
  }

  const sheetDataTag = sheetDataMatch[1];
  const sheetDataAttrs = sheetDataMatch[2] ?? '';
  const sheetDataInner = sheetDataMatch[3] ?? '';

  const rowRegex = /<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g;
  let rm: RegExpExecArray | null;
  let autoRow = 0;

  while ((rm = rowRegex.exec(sheetDataInner)) !== null) {
    const rAttrs = rm[1];
    const rInner = rm[2];
    const explicitRow = /\br="(\d+)"/.exec(rAttrs)?.[1];
    const rowNum = explicitRow ? parseInt(explicitRow, 10) : ++autoRow;
    autoRow = rowNum;

    rowAttrsMap.set(rowNum, rAttrs);
    const cols = rowCellsMap.get(rowNum) ?? new Map<number, { xml: string; style?: string }>();

    const cellRegex = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:\w+:)?c>)/g;
    let cm: RegExpExecArray | null;
    let autoCol = 0;
    while ((cm = cellRegex.exec(rInner)) !== null) {
      const fullCellXml = cm[0];
      const cAttrs = cm[1];
      const refAttr = /\br="([A-Za-z]+\d+)"/.exec(cAttrs)?.[1];
      const styleAttr = /\bs="([^"]+)"/.exec(cAttrs)?.[1];
      const colIdx = refAttr ? parseCellRef(refAttr).colIdx : autoCol;
      autoCol = colIdx + 1;
      cols.set(colIdx, { xml: fullCellXml, style: styleAttr });
    }
    rowCellsMap.set(rowNum, cols);
  }

  for (const [rawRef, newVal] of Object.entries(updates)) {
    const { colIdx, rowNum } = parseCellRef(rawRef);
    const normalizedRef = `${colIndexToLetters(colIdx)}${rowNum}`;
    const cols = rowCellsMap.get(rowNum) ?? new Map<number, { xml: string; style?: string }>();
    const prevStyle = cols.get(colIdx)?.style;
    cols.set(colIdx, {
      xml: buildCellXml(normalizedRef, newVal, prevStyle),
      style: prevStyle,
    });
    rowCellsMap.set(rowNum, cols);
  }

  const sortedRowNums = Array.from(rowCellsMap.keys()).sort((a, b) => a - b);
  const serializedRows = sortedRowNums.map((rNum) => {
    const rawAttrs = rowAttrsMap.get(rNum);
    const attrs = rawAttrs
      ? /\br="\d+"/.test(rawAttrs)
        ? rawAttrs
        : ` r="${rNum}"${rawAttrs}`
      : ` r="${rNum}"`;
    const cols = rowCellsMap.get(rNum)!;
    const sortedCols = Array.from(cols.keys()).sort((a, b) => a - b);
    const cellsXml = sortedCols.map((cIdx) => cols.get(cIdx)!.xml).join('');
    return `<row${attrs}>${cellsXml}</row>`;
  });

  const replacementSheetData = `<${sheetDataTag}${sheetDataAttrs}>${serializedRows.join('')}</${sheetDataTag}>`;
  const updatedXml =
    sheetXml.slice(0, sheetDataMatch.index) +
    replacementSheetData +
    sheetXml.slice(sheetDataMatch.index + sheetDataMatch[0].length);

  entries.set(targetInfo.path, Buffer.from(updatedXml, 'utf8'));
  return zipEntries(entries);
}
