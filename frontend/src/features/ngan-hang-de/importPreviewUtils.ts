import { parseTrueFalseAnswer } from './labels';
import type { ImportFileFormat, QuestionDifficulty, QuestionType } from './types';

export interface PreviewQuestionItem {
  lineNumber: number;
  type: QuestionType;
  difficulty: QuestionDifficulty | null;
  topic: string | null;
  content: string;
  optionsSummary: string;
  answerKey: string;
}

export interface ImportLineError {
  lineNumber: number;
  message: string;
}

export interface ImportPreviewReport {
  format: ImportFileFormat;
  validItems: PreviewQuestionItem[];
  errors: ImportLineError[];
  note?: string;
}

const VALID_TYPES = new Set<string>(['MCQ', 'TRUE_FALSE_4', 'SHORT_ANSWER', 'ESSAY']);
const VALID_DIFFS = new Set<string>(['NB', 'TH', 'VD', 'VDC']);

export function detectImportFormat(fileName: string, fallback: ImportFileFormat = 'XLSX'): ImportFileFormat {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.xlsx')) return 'XLSX';
  if (lower.endsWith('.csv')) return 'CSV';
  if (lower.endsWith('.xml')) return 'MOODLE_XML';
  if (lower.endsWith('.gift') || lower.endsWith('.txt')) return 'GIFT';
  return fallback;
}

export function previewCsvQuestions(rawText: string, defaultTopic?: string): ImportPreviewReport {
  const text = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
  const rows = parseCsvRowsWithLineNumbers(text);
  return validateTabularRows(rows, 'CSV', defaultTopic);
}

function parseCsvRowsWithLineNumbers(text: string): Array<{ lineNumber: number; cells: string[] }> {
  const rows: Array<{ lineNumber: number; cells: string[] }> = [];
  let currentCells: string[] = [];
  let cur = '';
  let inQuotes = false;
  let lineNo = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') lineNo += 1;
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentCells.push(cur.trim());
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && i + 1 < text.length && text[i + 1] === '\n') {
        i += 1;
      }
      currentCells.push(cur.trim());
      cur = '';
      if (currentCells.some((c) => c.length > 0)) {
        rows.push({ lineNumber: rowStartLine, cells: currentCells });
      }
      currentCells = [];
      lineNo += 1;
      rowStartLine = lineNo;
    } else {
      cur += ch;
    }
  }

  if (cur.length > 0 || currentCells.length > 0) {
    currentCells.push(cur.trim());
    if (currentCells.some((c) => c.length > 0)) {
      rows.push({ lineNumber: rowStartLine, cells: currentCells });
    }
  }
  return rows;
}

export function validateTabularRows(
  rows: Array<{ lineNumber: number; cells: string[] }>,
  format: ImportFileFormat,
  defaultTopic?: string,
): ImportPreviewReport {
  const validItems: PreviewQuestionItem[] = [];
  const errors: ImportLineError[] = [];

  if (rows.length === 0) {
    errors.push({ lineNumber: 1, message: 'Tệp trống, không có dòng dữ liệu câu hỏi nào.' });
    return { format, validItems, errors };
  }

  let startIdx = 0;
  const firstHeader = (rows[0].cells[0] ?? '').trim().toLowerCase();
  if (firstHeader === 'type' || firstHeader === 'loại' || firstHeader === 'loai') {
    startIdx = 1;
  }

  for (let i = startIdx; i < rows.length; i += 1) {
    const { lineNumber, cells } = rows[i];
    const cell = (idx: number) => (cells[idx] ?? '').trim();

    const typeRaw = cell(0).toUpperCase();
    const diffRaw = cell(1).toUpperCase();
    const topic = cell(2) || defaultTopic?.trim() || null;
    const content = cell(3);
    const optA = cell(4);
    const optB = cell(5);
    const optC = cell(6);
    const optD = cell(7);
    const ans = cell(8);

    if (!typeRaw) {
      errors.push({ lineNumber, message: 'Thiếu loại câu hỏi (cột 1: MCQ, TRUE_FALSE_4, SHORT_ANSWER hoặc ESSAY).' });
      continue;
    }
    if (!VALID_TYPES.has(typeRaw)) {
      errors.push({
        lineNumber,
        message: `Loại câu hỏi "${cell(0)}" không hợp lệ (chỉ chấp nhận MCQ, TRUE_FALSE_4, SHORT_ANSWER, ESSAY).`,
      });
      continue;
    }
    if (diffRaw && !VALID_DIFFS.has(diffRaw)) {
      errors.push({
        lineNumber,
        message: `Mức độ "${cell(1)}" không hợp lệ (chỉ chấp nhận NB, TH, VD, VDC hoặc để trống).`,
      });
      continue;
    }
    if (!content) {
      errors.push({ lineNumber, message: 'Nội dung đề bài (cột 4) không được để trống.' });
      continue;
    }

    const type = typeRaw as QuestionType;
    const difficulty = diffRaw ? (diffRaw as QuestionDifficulty) : null;

    if (type === 'MCQ') {
      if (!optA || !optB) {
        errors.push({ lineNumber, message: 'Câu hỏi MCQ phải có tối thiểu phương án A và B (cột 5, 6).' });
        continue;
      }
      const ansUpper = ans.toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(ansUpper)) {
        errors.push({
          lineNumber,
          message: `Đáp án đúng MCQ "${ans || '(trống)'}" không hợp lệ (phải là A, B, C hoặc D).`,
        });
        continue;
      }
      validItems.push({
        lineNumber,
        type,
        difficulty,
        topic,
        content,
        optionsSummary: [optA && `A: ${optA}`, optB && `B: ${optB}`, optC && `C: ${optC}`, optD && `D: ${optD}`]
          .filter(Boolean)
          .join(' | '),
        answerKey: ansUpper,
      });
    } else if (type === 'TRUE_FALSE_4') {
      if (!optA || !optB || !optC || !optD) {
        errors.push({ lineNumber, message: 'Câu Đúng/Sai 4 ý cần đủ 4 mệnh đề a, b, c, d (cột 5..8).' });
        continue;
      }
      const tfMap = parseTrueFalseAnswer(ans);
      if (Object.keys(tfMap).length < 4) {
        errors.push({
          lineNumber,
          message: `Đáp án Đúng/Sai "${ans || '(trống)'}" chưa đủ 4 ý (ví dụ hợp lệ: a:T,b:F,c:T,d:F).`,
        });
        continue;
      }
      validItems.push({
        lineNumber,
        type,
        difficulty,
        topic,
        content,
        optionsSummary: `a) ${optA} | b) ${optB} | c) ${optC} | d) ${optD}`,
        answerKey: ans,
      });
    } else if (type === 'SHORT_ANSWER') {
      if (!ans) {
        errors.push({ lineNumber, message: 'Câu trả lời ngắn bắt buộc có đáp án chuẩn ở cột 9 (answerKey).' });
        continue;
      }
      validItems.push({
        lineNumber,
        type,
        difficulty,
        topic,
        content,
        optionsSummary: 'Học sinh điền kết quả ngắn',
        answerKey: ans,
      });
    } else {
      validItems.push({
        lineNumber,
        type: 'ESSAY',
        difficulty,
        topic,
        content,
        optionsSummary: 'Tự luận (Giáo viên chấm điểm & nhận xét)',
        answerKey: ans || '(Hướng dẫn chấm mở)',
      });
    }
  }

  if (validItems.length === 0 && errors.length === 0) {
    errors.push({ lineNumber: 1, message: 'Không tìm thấy dòng câu hỏi dữ liệu nào sau dòng tiêu đề.' });
  }

  return { format, validItems, errors };
}

export function previewGiftQuestions(rawText: string, defaultTopic?: string): ImportPreviewReport {
  const validItems: PreviewQuestionItem[] = [];
  const errors: ImportLineError[] = [];
  const lines = rawText.split(/\r?\n/);

  let braceDepth = 0;
  let openBraceLine = 1;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const trimmed = lines[idx].trim();
    if (trimmed.startsWith('//')) continue;
    for (const ch of trimmed) {
      if (ch === '{') {
        if (braceDepth === 0) openBraceLine = idx + 1;
        braceDepth += 1;
      } else if (ch === '}') {
        braceDepth -= 1;
        if (braceDepth < 0) {
          errors.push({ lineNumber: idx + 1, message: 'Dấu đóng ngoặc nhọn "}" dư thừa trong cú pháp GIFT.' });
          braceDepth = 0;
        }
      }
    }
  }
  if (braceDepth > 0) {
    errors.push({ lineNumber: openBraceLine, message: 'Thiếu dấu đóng ngoặc nhọn "}" cho khối đáp án GIFT.' });
  }

  const cleaned = rawText.replace(/^\s*\/\/.*$/gm, '');
  const blockRegex = /(?:::([^:]+)::)?\s*([^{]+?)\s*\{([\s\S]*?)\}/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(cleaned)) !== null) {
    const prefix = cleaned.slice(0, match.index);
    const lineNumber = prefix.split(/\r?\n/).length;
    const title = (match[1] ?? '').trim();
    const stem = (match[2] ?? '').trim();
    const body = (match[3] ?? '').trim();
    const topic = title || defaultTopic?.trim() || null;

    if (!stem) {
      errors.push({ lineNumber, message: 'Khối câu hỏi GIFT thiếu nội dung đề bài trước dấu "{".' });
      continue;
    }

    if (!body) {
      validItems.push({
        lineNumber,
        type: 'ESSAY',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'Tự luận GIFT {}',
        answerKey: '(Tự luận)',
      });
      continue;
    }

    const upperBody = body.toUpperCase();
    if (['T', 'TRUE', 'F', 'FALSE'].includes(upperBody)) {
      const isTrue = upperBody.startsWith('T');
      validItems.push({
        lineNumber,
        type: 'MCQ',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'A: Đúng | B: Sai',
        answerKey: isTrue ? 'A' : 'B',
      });
      continue;
    }

    if (!body.includes('~')) {
      const eqMatches = Array.from(body.matchAll(/=([^=~#]+)/g)).map((m) => m[1].trim()).filter(Boolean);
      const ans = eqMatches.length > 0 ? eqMatches.join('|') : body.replace(/^=/, '').trim();
      if (!ans) {
        errors.push({ lineNumber, message: 'Khối câu trả lời ngắn GIFT thiếu đáp án sau dấu "=".' });
        continue;
      }
      validItems.push({
        lineNumber,
        type: 'SHORT_ANSWER',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'Trả lời ngắn GIFT',
        answerKey: ans,
      });
      continue;
    }

    const optMatches = Array.from(body.matchAll(/([=~])([^=~]+)/g));
    const hasCorrect = optMatches.some((m) => m[1] === '=');
    if (optMatches.length < 2) {
      errors.push({ lineNumber, message: 'Câu trắc nghiệm GIFT cần ít nhất 2 phương án (=đúng ~sai).' });
      continue;
    }
    if (!hasCorrect) {
      errors.push({ lineNumber, message: 'Câu trắc nghiệm GIFT chưa đánh dấu đáp án đúng bằng dấu "=".' });
      continue;
    }
    const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
    let correctLabel = 'A';
    const summaryParts: string[] = [];
    optMatches.slice(0, labels.length).forEach((m, idx) => {
      const lbl = labels[idx];
      const txt = m[2].replace(/#.*$/, '').trim();
      if (m[1] === '=') correctLabel = lbl;
      summaryParts.push(`${lbl}: ${txt}`);
    });

    validItems.push({
      lineNumber,
      type: 'MCQ',
      difficulty: null,
      topic,
      content: stem,
      optionsSummary: summaryParts.join(' | '),
      answerKey: correctLabel,
    });
  }

  if (validItems.length === 0 && errors.length === 0) {
    errors.push({
      lineNumber: 1,
      message: 'Không nhận diện được câu hỏi GIFT hợp lệ (cú pháp mẫu: ::Chủ đề:: Nội dung câu hỏi { =Đúng ~Sai }).',
    });
  }

  return { format: 'GIFT', validItems, errors };
}

export function previewMoodleXmlQuestions(rawXml: string, defaultTopic?: string): ImportPreviewReport {
  const validItems: PreviewQuestionItem[] = [];
  const errors: ImportLineError[] = [];

  if (typeof DOMParser === 'undefined') {
    return { format: 'MOODLE_XML', validItems, errors, note: 'Trình duyệt không hỗ trợ DOMParser XML.' };
  }

  const doc = new DOMParser().parseFromString(rawXml, 'application/xml');
  const parserErr = doc.querySelector('parsererror');
  if (parserErr) {
    errors.push({
      lineNumber: 1,
      message: `Cú pháp XML không hợp lệ: ${parserErr.textContent?.trim().slice(0, 140) || 'Lỗi đọc thẻ XML'}.`,
    });
    return { format: 'MOODLE_XML', validItems, errors };
  }

  const qNodes = Array.from(doc.getElementsByTagName('question'));
  if (qNodes.length === 0) {
    errors.push({ lineNumber: 1, message: 'Tệp Moodle XML không có thẻ <question> nào.' });
    return { format: 'MOODLE_XML', validItems, errors };
  }

  const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const childText = (parent: Element, tag: string) => {
    const el = parent.getElementsByTagName(tag)[0];
    if (!el) return '';
    const innerText = el.getElementsByTagName('text')[0];
    return (innerText ? innerText.textContent : el.textContent)?.trim() ?? '';
  };

  qNodes.forEach((qEl, idx) => {
    const qOrder = idx + 1;
    const qType = (qEl.getAttribute('type') ?? '').trim().toLowerCase();
    if (!qType || qType === 'category') return;

    const name = childText(qEl, 'name');
    const stem = stripHtml(childText(qEl, 'questiontext'));
    const topic = name || defaultTopic?.trim() || null;

    if (!stem) {
      errors.push({ lineNumber: qOrder, message: `Thẻ <question> thứ ${qOrder} thiếu nội dung <questiontext>.` });
      return;
    }

    const answerEls = Array.from(qEl.children).filter((c) => c.tagName === 'answer');
    const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

    if (qType === 'multichoice') {
      if (answerEls.length < 2) {
        errors.push({ lineNumber: qOrder, message: `Câu multichoice thứ ${qOrder} cần tối thiểu 2 thẻ <answer>.` });
        return;
      }
      let correct = '';
      const opts: string[] = [];
      answerEls.slice(0, labels.length).forEach((aEl, aIdx) => {
        const frac = Number(aEl.getAttribute('fraction') ?? '0');
        const txtNode = aEl.getElementsByTagName('text')[0];
        const txt = stripHtml((txtNode ? txtNode.textContent : aEl.textContent) ?? '');
        const lbl = labels[aIdx];
        if (frac > 0 && !correct) correct = lbl;
        opts.push(`${lbl}: ${txt}`);
      });
      if (!correct) {
        errors.push({
          lineNumber: qOrder,
          message: `Câu multichoice thứ ${qOrder} chưa có thẻ <answer fraction="100"> đánh dấu đáp án đúng.`,
        });
        return;
      }
      validItems.push({
        lineNumber: qOrder,
        type: 'MCQ',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: opts.join(' | '),
        answerKey: correct,
      });
    } else if (qType === 'shortanswer' || qType === 'numerical') {
      const accepted = answerEls
        .filter((aEl) => Number(aEl.getAttribute('fraction') ?? '0') > 0)
        .map((aEl) => {
          const txtNode = aEl.getElementsByTagName('text')[0];
          return stripHtml((txtNode ? txtNode.textContent : aEl.textContent) ?? '');
        })
        .filter(Boolean);
      if (accepted.length === 0) {
        errors.push({
          lineNumber: qOrder,
          message: `Câu ${qType} thứ ${qOrder} thiếu đáp án có fraction > 0.`,
        });
        return;
      }
      validItems.push({
        lineNumber: qOrder,
        type: 'SHORT_ANSWER',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'Trả lời ngắn Moodle XML',
        answerKey: accepted.join('|'),
      });
    } else if (qType === 'truefalse') {
      let trueCorrect = true;
      for (const aEl of answerEls) {
        const frac = Number(aEl.getAttribute('fraction') ?? '0');
        const txtNode = aEl.getElementsByTagName('text')[0];
        const txt = stripHtml((txtNode ? txtNode.textContent : aEl.textContent) ?? '').toLowerCase();
        if (frac > 0) {
          trueCorrect = txt.startsWith('t') || txt.includes('đúng');
        }
      }
      validItems.push({
        lineNumber: qOrder,
        type: 'MCQ',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'A: Đúng | B: Sai',
        answerKey: trueCorrect ? 'A' : 'B',
      });
    } else if (qType === 'essay') {
      const feedback = stripHtml(childText(qEl, 'generalfeedback'));
      validItems.push({
        lineNumber: qOrder,
        type: 'ESSAY',
        difficulty: null,
        topic,
        content: stem,
        optionsSummary: 'Tự luận Moodle XML',
        answerKey: feedback || '(Tự luận)',
      });
    } else {
      errors.push({
        lineNumber: qOrder,
        message: `Thẻ <question type="${qType}"> thứ ${qOrder} không thuộc các dạng hỗ trợ (multichoice, shortanswer, numerical, truefalse, essay).`,
      });
    }
  });

  if (validItems.length === 0 && errors.length === 0) {
    errors.push({ lineNumber: 1, message: 'Không có câu hỏi hợp lệ nào trong tệp Moodle XML.' });
  }

  return { format: 'MOODLE_XML', validItems, errors };
}

async function readZipEntriesFromXlsx(buffer: ArrayBuffer): Promise<Map<string, string> | null> {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Tệp không có chữ ký ZIP/OOXML hợp lệ (.xlsx).');
  }
  const view = new DataView(buffer);
  const out = new Map<string, string>();
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;

    const flags = view.getUint16(offset + 6, true);
    const compression = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameBytes = bytes.subarray(offset + 30, offset + 30 + fileNameLen);
    const entryName = new TextDecoder('utf-8').decode(nameBytes);
    const dataStart = offset + 30 + fileNameLen + extraLen;

    // If data descriptor bit (bit 3) is set with compressedSize === 0, fall back to server-side XLSX parser
    if ((flags & 0x08) !== 0 && compressedSize === 0) {
      return null;
    }

    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);
    if (entryName.endsWith('.xml')) {
      if (compression === 0) {
        out.set(entryName, new TextDecoder('utf-8').decode(rawSlice));
      } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        await writer.write(rawSlice);
        await writer.close();
        const decompressedBuf = await new Response(ds.readable).arrayBuffer();
        out.set(entryName, new TextDecoder('utf-8').decode(decompressedBuf));
      } else {
        return null;
      }
    }

    offset = dataStart + compressedSize;
  }

  return out;
}

export async function previewImportFile(
  file: File,
  format: ImportFileFormat,
  defaultTopic?: string,
): Promise<ImportPreviewReport> {
  if (format === 'CSV') {
    const text = await file.text();
    return previewCsvQuestions(text, defaultTopic);
  }
  if (format === 'GIFT') {
    const text = await file.text();
    return previewGiftQuestions(text, defaultTopic);
  }
  if (format === 'MOODLE_XML') {
    const text = await file.text();
    return previewMoodleXmlQuestions(text, defaultTopic);
  }

  // XLSX preview
  try {
    const buffer = await file.arrayBuffer();
    const entries = await readZipEntriesFromXlsx(buffer);
    if (!entries) {
      return {
        format: 'XLSX',
        validItems: [],
        errors: [],
        note: 'Tệp Excel (.xlsx) sử dụng luồng nén mở rộng — máy chủ sẽ kiểm tra chi tiết từng dòng ngay khi bấm Nhập câu hỏi.',
      };
    }

    const sheetXml =
      entries.get('xl/worksheets/sheet1.xml') ??
      Array.from(entries.entries()).find(([k]) => k.startsWith('xl/worksheets/') && k.endsWith('.xml'))?.[1];

    if (!sheetXml) {
      return {
        format: 'XLSX',
        validItems: [],
        errors: [{ lineNumber: 1, message: 'Không tìm thấy trang tính (worksheet) trong tệp .xlsx.' }],
      };
    }

    const sharedStrings: string[] = [];
    const ssXml = entries.get('xl/sharedStrings.xml');
    if (ssXml && typeof DOMParser !== 'undefined') {
      const ssDoc = new DOMParser().parseFromString(ssXml, 'application/xml');
      const siNodes = Array.from(ssDoc.getElementsByTagName('si'));
      for (const si of siNodes) {
        const tNodes = Array.from(si.getElementsByTagName('t'));
        sharedStrings.push(tNodes.map((t) => t.textContent ?? '').join(''));
      }
    }

    const sheetDoc = new DOMParser().parseFromString(sheetXml, 'application/xml');
    const rowNodes = Array.from(sheetDoc.getElementsByTagName('row'));
    const tabularRows: Array<{ lineNumber: number; cells: string[] }> = [];

    for (let rIdx = 0; rIdx < rowNodes.length; rIdx += 1) {
      const rowEl = rowNodes[rIdx];
      const rowNo = Number(rowEl.getAttribute('r') ?? rIdx + 1);
      const cells = Array.from({ length: 10 }, () => '');
      const cellNodes = Array.from(rowEl.getElementsByTagName('c'));

      cellNodes.forEach((cellEl, cFallback) => {
        const ref = (cellEl.getAttribute('r') ?? '').toUpperCase();
        const colMatch = /^([A-Z]+)\d+$/.exec(ref);
        let colIdx = cFallback;
        if (colMatch) {
          colIdx = 0;
          for (const ch of colMatch[1]) {
            colIdx = colIdx * 26 + (ch.charCodeAt(0) - 64);
          }
          colIdx -= 1;
        }
        while (cells.length <= colIdx) cells.push('');
        const cType = cellEl.getAttribute('t');
        let val = '';
        if (cType === 's') {
          const v = cellEl.getElementsByTagName('v')[0]?.textContent?.trim() ?? '';
          const idx = Number(v);
          if (Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length) {
            val = sharedStrings[idx];
          }
        } else if (cType === 'inlineStr') {
          val = Array.from(cellEl.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('');
        } else {
          val = cellEl.getElementsByTagName('v')[0]?.textContent ?? '';
        }
        cells[colIdx] = val.trim();
      });

      if (cells.some((c) => c.length > 0)) {
        tabularRows.push({ lineNumber: rowNo, cells });
      }
    }

    return validateTabularRows(tabularRows, 'XLSX', defaultTopic);
  } catch (err) {
    return {
      format: 'XLSX',
      validItems: [],
      errors: [
        {
          lineNumber: 1,
          message: err instanceof Error ? err.message : 'Tệp .xlsx không đúng định dạng bảng tính Excel.',
        },
      ],
    };
  }
}
