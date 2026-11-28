import React from 'react';

export type ChatBubbleVariant = 'light' | 'inverted' | 'whatsapp-light' | 'whatsapp-sent';

interface FormattedChatTextProps {
  text: string;
  variant?: ChatBubbleVariant;
  className?: string;
}

/**
 * Parses inline markdown-like spans (**bold** and `inline code`) into safe React nodes.
 * Preserves whitespace, spacing, and indentation verbatim via parent `white-space: pre-wrap`.
 */
function renderInlineTokens(
  segment: string,
  variant: ChatBubbleVariant,
  keyPrefix: string
): React.ReactNode[] {
  const inlineCodeClass =
    variant === 'inverted'
      ? 'px-1.5 py-0.5 rounded bg-blue-950/70 text-yellow-200 font-mono text-[0.9em] border border-white/15'
      : variant === 'whatsapp-sent'
        ? 'px-1.5 py-0.5 rounded bg-emerald-950/15 dark:bg-black/30 text-emerald-950 dark:text-emerald-200 font-mono text-[0.9em]'
        : 'px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-blue-950 dark:text-yellow-300 font-mono text-[0.9em] border border-slate-200/80 dark:border-slate-700';

  const nodes: React.ReactNode[] = [];
  // Matches either `inline code` or **bold text** (non-greedy, single-line for bold)
  const tokenRegex = /(`[^`\n]+`|\*\*[^\n*](?:[^\n]*?[^\n*])?\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(segment)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(segment.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code key={`${keyPrefix}-code-${idx++}`} className={inlineCodeClass}>
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      nodes.push(
        <strong key={`${keyPrefix}-bold-${idx++}`} className="font-black">
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < segment.length) {
    nodes.push(segment.slice(lastIndex));
  }

  return nodes;
}

/**
 * Renders chat message content with `white-space: pre-wrap` and safe React rich-text
 * formatting for fenced code blocks (```...```), inline code (`...`), bold (**...**),
 * lists, paragraphs, indentation, and blank lines. Zero dangerouslySetInnerHTML usage.
 */
export const FormattedChatText: React.FC<FormattedChatTextProps> = ({
  text,
  variant = 'light',
  className = ''
}) => {
  const normalized = (text || '').replace(/\r\n?/g, '\n');

  const codeBlockClass =
    variant === 'inverted'
      ? 'my-1.5 p-2.5 rounded-xl bg-blue-950/80 text-yellow-100 border border-white/15 font-mono text-[11px] sm:text-xs whitespace-pre-wrap break-words overflow-x-auto [tab-size:4]'
      : variant === 'whatsapp-sent'
        ? 'my-1.5 p-2.5 rounded-xl bg-emerald-950/10 dark:bg-black/30 text-slate-900 dark:text-slate-100 border border-emerald-700/20 font-mono text-[11px] sm:text-xs whitespace-pre-wrap break-words overflow-x-auto [tab-size:4]'
        : 'my-1.5 p-2.5 rounded-xl bg-slate-900 text-slate-100 border border-slate-700 font-mono text-[11px] sm:text-xs whitespace-pre-wrap break-words overflow-x-auto [tab-size:4]';

  // Split by fenced code blocks ```lang?\n...```
  const fenceRegex = /```(?:[a-zA-Z0-9_+-]+)?\n?([\s\S]*?)```/g;
  const segments: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let blockCount = 0;

  while ((match = fenceRegex.exec(normalized)) !== null) {
    if (match.index > lastIdx) {
      const before = normalized.slice(lastIdx, match.index);
      segments.push(
        <React.Fragment key={`txt-${blockCount++}`}>
          {renderInlineTokens(before, variant, `seg-${blockCount}`)}
        </React.Fragment>
      );
    }

    const codeBody = match[1].replace(/^\n/, '').replace(/\n$/, '');
    segments.push(
      <pre key={`pre-${blockCount++}`} className={codeBlockClass}>
        <code>{codeBody}</code>
      </pre>
    );

    lastIdx = fenceRegex.lastIndex;
  }

  if (lastIdx < normalized.length) {
    const rest = normalized.slice(lastIdx);
    segments.push(
      <React.Fragment key={`txt-${blockCount++}`}>
        {renderInlineTokens(rest, variant, `seg-${blockCount}`)}
      </React.Fragment>
    );
  }

  return (
    <div
      className={`whitespace-pre-wrap break-words [tab-size:4] leading-relaxed ${className}`}
    >
      {segments.length > 0 ? segments : normalized}
    </div>
  );
};
