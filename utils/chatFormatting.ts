/**
 * Utilities for preserving exact formatting, indentation, blank lines,
 * lists, bold text, and code when pasting, normalizing, and sending chat messages.
 */

/**
 * Normalizes line endings without collapsing leading indentation on the first
 * content line or stripping internal blank lines and spaces.
 * Removes only leading empty lines and trailing whitespace.
 */
export function normalizeChatMessage(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/^[ \t]*\n+/, '')
    .replace(/[ \t\n]+$/, '');
}

function isGoogleDocsWrapper(el: Element): boolean {
  const id = el.getAttribute('id') || '';
  if (id.startsWith('docs-internal-guid')) return true;
  const style = (el.getAttribute('style') || '').toLowerCase();
  if (el.tagName === 'B' && /font-weight\s*:\s*(normal|400)/.test(style)) {
    return true;
  }
  return false;
}

function walkHtmlNode(node: Node, listDepth = 0, orderedIndex?: number): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\u00a0/g, ' ');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'META' || tag === 'LINK') {
    return '';
  }

  if (tag === 'BR') {
    return '\n';
  }

  // Preserve <pre> code blocks verbatim
  if (tag === 'PRE') {
    const rawCode = (el.textContent || '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
    if (!rawCode) return '';
    return `\n\`\`\`\n${rawCode}\n\`\`\`\n`;
  }

  // Inline <code>
  if (tag === 'CODE') {
    const codeText = (el.textContent || '').replace(/\r\n?/g, '\n');
    if (!codeText) return '';
    if (codeText.includes('\n')) {
      return `\n\`\`\`\n${codeText}\n\`\`\`\n`;
    }
    return `\`${codeText}\``;
  }

  // Lists
  if (tag === 'UL' || tag === 'OL') {
    const isOrdered = tag === 'OL';
    const startAttr = parseInt(el.getAttribute('start') || '1', 10);
    let idx = Number.isNaN(startAttr) ? 1 : startAttr;
    const lines: string[] = [];

    Array.from(el.children).forEach(child => {
      if (child.tagName.toUpperCase() === 'LI') {
        lines.push(walkHtmlNode(child, listDepth, isOrdered ? idx++ : undefined));
      } else {
        const extra = walkHtmlNode(child, listDepth).trim();
        if (extra) lines.push(extra);
      }
    });

    const prefix = listDepth === 0 ? '\n' : '';
    const suffix = listDepth === 0 ? '\n' : '';
    return `${prefix}${lines.join('\n')}${suffix}`;
  }

  if (tag === 'LI') {
    const indent = '  '.repeat(listDepth);
    const marker = orderedIndex !== undefined ? `${orderedIndex}. ` : '• ';
    const parts: string[] = [];
    const nested: string[] = [];

    Array.from(el.childNodes).forEach(child => {
      if (
        child.nodeType === Node.ELEMENT_NODE &&
        ['UL', 'OL'].includes((child as Element).tagName.toUpperCase())
      ) {
        nested.push(walkHtmlNode(child, listDepth + 1));
      } else {
        parts.push(walkHtmlNode(child, listDepth));
      }
    });

    const body = parts.join('').replace(/\n+/g, ' ').trim();
    const head = `${indent}${marker}${body}`;
    return nested.length > 0 ? `${head}\n${nested.join('\n')}` : head;
  }

  // Recursively gather children
  const childrenText = Array.from(el.childNodes)
    .map(child => walkHtmlNode(child, listDepth))
    .join('');

  // Genuine bold formatting (ignore Google Docs font-weight:normal <b> wrapper)
  if ((tag === 'STRONG' || tag === 'B') && !isGoogleDocsWrapper(el)) {
    const trimmed = childrenText.trim();
    if (!trimmed) return childrenText;
    // Keep surrounding spaces outside bold markers
    const leadingSpace = childrenText.match(/^\s*/)?.[0] || '';
    const trailingSpace = childrenText.match(/\s*$/)?.[0] || '';
    if (trimmed.includes('\n')) {
      return childrenText;
    }
    return `${leadingSpace}**${trimmed}**${trailingSpace}`;
  }

  const blockTags = new Set([
    'P',
    'DIV',
    'SECTION',
    'ARTICLE',
    'HEADER',
    'FOOTER',
    'BLOCKQUOTE',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'TR'
  ]);

  if (blockTags.has(tag)) {
    if (!childrenText) return '\n';
    // Avoid doubling newlines if children already end with newline
    const clean = childrenText.replace(/^\n+/, '').replace(/\n+$/, '');
    return `${clean}\n`;
  }

  return childrenText;
}

/**
 * Extracts pasted text while preserving exact line breaks, indentation,
 * blank lines, lists, bold formatting, and code blocks.
 * Returns null if clipboard has no usable text.
 */
export function extractFormattedPasteText(clipboardData: DataTransfer | null): string | null {
  if (!clipboardData) return null;

  const plainRaw = clipboardData.getData('text/plain');
  const htmlRaw = clipboardData.getData('text/html');

  const plain = plainRaw ? plainRaw.replace(/\r\n?/g, '\n') : '';

  if (!htmlRaw || typeof DOMParser === 'undefined') {
    return plain || null;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlRaw, 'text/html');
    const body = doc.body;
    if (!body) return plain || null;

    // Detect if HTML is from a syntax-highlighted code editor (e.g. VS Code / IntelliJ);
    // plain text from code editors already holds 100% exact indentation & line breaks.
    const isCodeEditorHtml =
      Boolean(body.querySelector('[style*="font-family"][style*="monospace"]')) &&
      !body.querySelector('ul, ol, strong, b:not([style*="normal"])');

    if (isCodeEditorHtml && plain) {
      return plain;
    }

    const hasSemanticStructure = Boolean(
      body.querySelector('ul, ol, pre, code, strong, b:not([id^="docs-internal-guid"])')
    );

    const plainHasMarkdownOrIndent =
      plain.includes('```') ||
      plain.includes('**') ||
      /^[ \t]{2,}/m.test(plain);

    // If plain text already has newlines + no unrepresented semantic rich tags, use plain verbatim
    if (plain && !hasSemanticStructure) {
      return plain;
    }

    // If plain already contains markdown/indentation (e.g. copied from markdown/code), keep exact plain text
    if (plain && plainHasMarkdownOrIndent) {
      return plain;
    }

    // Check whether bold is actually real non-normal bold inside HTML
    const hasRealBold = Array.from(body.querySelectorAll('strong, b')).some(
      el => !isGoogleDocsWrapper(el) && (el.textContent || '').trim().length > 0
    );
    const hasListsOrCode = Boolean(body.querySelector('ul, ol, pre, code'));

    // If plain already has newlines and HTML has neither real bold nor lists/code, prefer plain text verbatim
    if (plain && plain.includes('\n') && !hasRealBold && !hasListsOrCode) {
      return plain;
    }

    const walked = walkHtmlNode(body)
      .replace(/\r\n?/g, '\n')
      .replace(/^\n+/, '')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\n+$/, '');

    if (!walked.trim()) {
      return plain || null;
    }

    return walked;
  } catch {
    return plain || null;
  }
}
