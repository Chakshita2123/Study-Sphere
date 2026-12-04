import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface MarkdownContentProps {
  content: string;
  className?: string;
  inline?: boolean;
}

function renderInline(text: string): ReactNode[] {
  // Tokenize inline **bold**, `code`, and *italic* safely without dangerouslySetInnerHTML
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`md-inline-${keyIdx++}`}
          className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`md-inline-${keyIdx++}`} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`md-inline-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function MarkdownContent({ content, className, inline = false }: MarkdownContentProps) {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (!normalized) return null;

  if (inline) {
    return <span className={className}>{renderInline(normalized)}</span>;
  }

  // Split out fenced code blocks first
  const segments = normalized.split(/(```[\s\S]*?```)/g);

  return (
    <div className={cn('space-y-3 text-sm leading-relaxed text-foreground', className)}>
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const codeBody =
            firstNewline !== -1 ? inner.slice(firstNewline + 1).trimEnd() : inner.trim();
          return (
            <pre
              key={`seg-${segIdx}`}
              className="overflow-x-auto rounded-control border bg-muted/60 p-3.5 font-mono text-xs leading-relaxed text-foreground"
            >
              <code>{codeBody}</code>
            </pre>
          );
        }

        const blocks = segment.split(/\n{2,}/).filter((b) => b.trim().length > 0);
        return blocks.map((block, blkIdx) => {
          const lines = block.split('\n').map((l) => l.trimEnd());
          const first = lines[0]?.trim() ?? '';

          if (/^#{1,3}\s+/.test(first) && lines.length === 1) {
            const headingText = first.replace(/^#{1,3}\s+/, '');
            return (
              <h4
                key={`blk-${segIdx}-${blkIdx}`}
                className="font-display text-sm font-semibold tracking-tight text-foreground"
              >
                {renderInline(headingText)}
              </h4>
            );
          }

          if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
            return (
              <ul
                key={`blk-${segIdx}-${blkIdx}`}
                className="list-disc space-y-1.5 pl-5 text-sm text-foreground"
              >
                {lines.map((l, liIdx) => (
                  <li key={liIdx}>{renderInline(l.replace(/^\s*[-*•]\s+/, ''))}</li>
                ))}
              </ul>
            );
          }

          if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
            return (
              <ol
                key={`blk-${segIdx}-${blkIdx}`}
                className="list-decimal space-y-1.5 pl-5 text-sm text-foreground"
              >
                {lines.map((l, liIdx) => (
                  <li key={liIdx}>{renderInline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>
                ))}
              </ol>
            );
          }

          return (
            <p key={`blk-${segIdx}-${blkIdx}`} className="whitespace-pre-line">
              {renderInline(block)}
            </p>
          );
        });
      })}
    </div>
  );
}
