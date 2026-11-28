import React from 'react';

export interface SafeAiMarkdownProps {
  text: string;
}

/**
 * Bộ hiển thị tập con Markdown an toàn tuyệt đối bằng React Elements (0 dangerouslySetInnerHTML, chống XSS 100%).
 * Hỗ trợ: **in đậm**, *in nghiêng*, `mã nội tuyến`, tiêu đề #..###, danh sách không thứ tự (- / * / •),
 * danh sách có thứ tự (1. / 2.), đoạn văn xuống dòng, và lưới an toàn làm sạch ký hiệu LaTeX ($...$, $$...$$).
 */
const LATEX_SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\Delta\b/g, 'Δ'],
  [/\\delta\b/g, 'δ'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\pi\b/g, 'π'],
  [/\\Omega\b/g, 'Ω'],
  [/\\omega\b/g, 'ω'],
  [/\\theta\b/g, 'θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, '∑'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\times\b/g, '×'],
  [/\\cdot\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\infty\b/g, '∞'],
  [/\\notin\b/g, '∉'],
  [/\\in\b/g, '∈'],
  [/\\subset\b/g, '⊂'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\Leftrightarrow\b/g, '⇔'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\(?:rightarrow|to)\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\angle\b/g, '∠'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\circ\b/g, '°'],
];

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

const SUBSCRIPT_DIGITS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

function cleanLatexMathExpr(rawExpr: string): string {
  let s = rawExpr.trim();
  // Gỡ \left, \right
  s = s.replace(/\\(?:left|right)\s*([()[\]{}|.])/g, (_, d: string) => (d === '.' ? '' : d));
  // Gỡ \text{...}, \mathrm{...}, \mathbf{...}, \mathit{...}
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\(?:text|mathrm|mathbf|mathit|textbf|textit)\{([^{}]*)\}/g, '$1');
  }
  // Phân số \frac{a}{b}, \dfrac{a}{b}
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num: string, den: string) => {
      const n = num.trim();
      const d = den.trim();
      const nWrap = /^[A-Za-z0-9À-ỹ]+$/.test(n) ? n : `(${n})`;
      const dWrap = /^[A-Za-z0-9À-ỹ]+$/.test(d) ? d : `(${d})`;
      return `${nWrap}/${dWrap}`;
    });
  }
  // Căn bậc \sqrt[n]{x} và \sqrt{x}
  s = s.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, (_, deg: string, rad: string) => {
    const sup = deg
      .trim()
      .split('')
      .map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch)
      .join('');
    const r = rad.trim();
    return /^[A-Za-z0-9À-ỹ]+$/.test(r) ? `${sup}√${r}` : `${sup}√(${r})`;
  });
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_, rad: string) => {
    const r = rad.trim();
    return /^[A-Za-z0-9À-ỹ]+$/.test(r) ? `√${r}` : `√(${r})`;
  });

  for (const [pattern, unicode] of LATEX_SYMBOL_MAP) {
    s = s.replace(pattern, unicode);
  }

  // Lũy thừa & chỉ số dưới đơn giản
  s = s.replace(/\^\{([0-9]+)\}/g, (_, digits: string) =>
    digits
      .split('')
      .map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch)
      .join('')
  );
  s = s.replace(/\^([0-9])/g, (_, d: string) => SUPERSCRIPT_DIGITS[d] ?? `^${d}`);
  s = s.replace(/\^\{([^{}]+)\}/g, '^($1)');

  s = s.replace(/_\{([0-9]+)\}/g, (_, digits: string) =>
    digits
      .split('')
      .map((ch) => SUBSCRIPT_DIGITS[ch] ?? ch)
      .join('')
  );
  s = s.replace(/_([0-9])/g, (_, d: string) => SUBSCRIPT_DIGITS[d] ?? `_${d}`);
  s = s.replace(/_\{([^{}]+)\}/g, '_$1');

  // Khoảng trắng LaTeX và ngoặc nhọn thoát
  s = s
    .replace(/\\(?:quad|qquad|,|;|!)\b/g, ' ')
    .replace(/\\([{}%&#_])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}

function sanitizeLatexInText(input: string): string {
  if (!input || (!input.includes('$') && !input.includes('\\(') && !input.includes('\\['))) {
    return input;
  }

  // Tách giữ nguyên các đoạn mã nội tuyến `...` để không đụng biến môi trường như `$HOME`
  const segments = input.split(/(`[^`\n]+`)/g);
  return segments
    .map((seg) => {
      if (seg.startsWith('`') && seg.endsWith('`')) {
        return seg;
      }
      let out = seg;
      // 1. Khối toán $$...$$ và \[...\]
      out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => cleanLatexMathExpr(expr));
      out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr: string) => cleanLatexMathExpr(expr));
      // 2. Toán nội tuyến $...$ và \(...\)
      out = out.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => cleanLatexMathExpr(expr));
      out = out.replace(/\\\(([^\n]+?)\\\)/g, (_, expr: string) => cleanLatexMathExpr(expr));
      // 3. Nếu còn sót dấu $$ hoặc $ lẻ do biểu thức gãy dòng, bỏ ký hiệu $ để văn bản sạch
      out = out.replace(/\$\$/g, '');
      return out;
    })
    .join('');
}
function renderInlineTokens(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Khớp lần lượt: `code`, **bold**, __bold__, *italic* (không ăn vào **)
  const inlineRegex = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|(?<!\*)\*[^*\n]+\*(?!\*))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = inlineRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-in-${partIdx++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          style={{
            background: '#F1F5F9',
            padding: '1px 5px',
            borderRadius: 4,
            fontSize: '0.92em',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [line];
}

export const SafeAiMarkdown: React.FC<SafeAiMarkdownProps> = ({ text }) => {
  if (!text) return null;

  const cleanedText = sanitizeLatexInText(text);
  const lines = cleanedText.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      idx++;
      continue;
    }

    // 1. Tiêu đề Markdown (#, ##, ###, ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      blocks.push(
        <div
          key={`hd-${idx}`}
          style={{
            fontWeight: 700,
            fontSize: level <= 2 ? 14.5 : 13.8,
            color: '#173B5B',
            marginTop: blocks.length > 0 ? 8 : 0,
            marginBottom: 4,
          }}
        >
          {renderInlineTokens(content, `hd-${idx}`)}
        </div>
      );
      idx++;
      continue;
    }

    // 2. Danh sách không thứ tự (- item, * item, • item)
    if (/^(?:[-•]|\*(?!\*))\s+/.test(trimmed)) {
      const items: Array<{ lineIdx: number; content: string }> = [];
      while (idx < lines.length) {
        const cur = lines[idx].trim();
        const bulletMatch = /^(?:[-•]|\*(?!\*))\s+(.+)$/.exec(cur);
        if (!bulletMatch) break;
        items.push({ lineIdx: idx, content: bulletMatch[1] });
        idx++;
      }
      blocks.push(
        <ul
          key={`ul-${items[0].lineIdx}`}
          style={{
            margin: blocks.length > 0 ? '6px 0' : '0 0 6px 0',
            paddingLeft: 20,
          }}
        >
          {items.map((it) => (
            <li key={`li-${it.lineIdx}`} style={{ marginBottom: 3, lineHeight: 1.55 }}>
              {renderInlineTokens(it.content, `li-${it.lineIdx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 3. Danh sách có thứ tự (1. item, 2) item)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: Array<{ lineIdx: number; content: string }> = [];
      while (idx < lines.length) {
        const cur = lines[idx].trim();
        const numMatch = /^\d+[.)]\s+(.+)$/.exec(cur);
        if (!numMatch) break;
        items.push({ lineIdx: idx, content: numMatch[1] });
        idx++;
      }
      blocks.push(
        <ol
          key={`ol-${items[0].lineIdx}`}
          style={{
            margin: blocks.length > 0 ? '6px 0' : '0 0 6px 0',
            paddingLeft: 20,
          }}
        >
          {items.map((it) => (
            <li key={`oli-${it.lineIdx}`} style={{ marginBottom: 3, lineHeight: 1.55 }}>
              {renderInlineTokens(it.content, `oli-${it.lineIdx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // 4. Đoạn văn thường (gom các dòng liền kề không phải danh sách/tiêu đề/dòng trống)
    const paraLines: Array<{ lineIdx: number; content: string }> = [];
    while (idx < lines.length) {
      const curRaw = lines[idx];
      const curTrim = curRaw.trim();
      if (
        !curTrim ||
        /^(#{1,4})\s+/.test(curTrim) ||
        /^(?:[-•]|\*(?!\*))\s+/.test(curTrim) ||
        /^\d+[.)]\s+/.test(curTrim)
      ) {
        break;
      }
      paraLines.push({ lineIdx: idx, content: curRaw });
      idx++;
    }

    blocks.push(
      <div
        key={`p-${paraLines[0].lineIdx}`}
        style={{
          marginTop: blocks.length > 0 ? 6 : 0,
          lineHeight: 1.55,
        }}
      >
        {paraLines.map((pl, pIdx) => (
          <React.Fragment key={`pl-${pl.lineIdx}`}>
            {pIdx > 0 && <br />}
            {renderInlineTokens(pl.content, `pl-${pl.lineIdx}`)}
          </React.Fragment>
        ))}
      </div>
    );
  }

  return <>{blocks}</>;
};
