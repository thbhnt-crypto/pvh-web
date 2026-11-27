import type { ReactNode } from 'react';

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/).map((part, i) => part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('*') && part.endsWith('*') ? <em key={i}>{part.slice(1, -1)}</em> : part);
}

/** Text-only rich markup. Raw HTML, script, and embedded event handlers are never interpreted. */
export function RichText({ text }: { text: string }) {
  return <div style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>{text.split(/\r?\n/).map((line, i) => {
    if (line.startsWith('## ')) return <h2 key={i}>{inline(line.slice(3))}</h2>;
    if (line.startsWith('### ')) return <h3 key={i}>{inline(line.slice(4))}</h3>;
    if (line.startsWith('> ')) return <blockquote key={i} style={{ borderLeft: '3px solid #0b57d0', paddingLeft: 16 }}>{inline(line.slice(2))}</blockquote>;
    if (line.startsWith('- ')) return <ul key={i}><li>{inline(line.slice(2))}</li></ul>;
    return <p key={i} style={{ whiteSpace: 'pre-wrap' }}>{line ? inline(line) : <br />}</p>;
  })}</div>;
}
