import React from 'react';

export interface SafeAiMarkdownProps {
  text: string;
}

/**
 * Bộ hiển thị tập con Markdown an toàn tuyệt đối bằng React Elements (0 dangerouslySetInnerHTML, chống XSS 100%).
 * Hỗ trợ: **in đậm**, *in nghiêng*, `mã nội tuyến`, tiêu đề #..###, danh sách không thứ tự (- / * / •),
 * danh sách có thứ tự (1. / 2.), và đoạn văn xuống dòng.
 */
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

  const lines = text.replace(/\r\n/g, '\n').split('\n');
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
