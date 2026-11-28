import React, { useEffect, useRef } from 'react';
import { extractFormattedPasteText } from '../utils/chatFormatting';

interface AutoExpandChatTextareaProps {
  value: string;
  onChange: (value: string) => void;
  onSend?: () => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  maxHeightPx?: number;
  minRows?: number;
  className?: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  ariaLabel?: string;
}

/**
 * Multi-line auto-expanding chat textarea that:
 * 1. Never sends on plain Enter (Enter always inserts a new line).
 * 2. Sends ONLY via explicit button click or Ctrl+Enter / Cmd+Enter.
 * 3. Preserves exact line breaks, blank lines, indentation, spaces, lists, bold, and code on paste.
 */
export const AutoExpandChatTextarea: React.FC<AutoExpandChatTextareaProps> = ({
  value,
  onChange,
  onSend,
  placeholder = 'Type a message...',
  disabled = false,
  autoFocus = false,
  maxHeightPx = 220,
  minRows = 1,
  className = '',
  inputRef,
  ariaLabel
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef || internalRef;

  // Smoothly auto-expand textarea height to fit content up to maxHeightPx
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, maxHeightPx);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeightPx ? 'auto' : 'hidden';
  }, [value, maxHeightPx, textareaRef]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Plain Enter (or Shift+Enter): DO NOT send — insert newline natively in textarea
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      if (onSend && value.trim()) {
        e.preventDefault();
        onSend();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const extracted = extractFormattedPasteText(e.clipboardData);
    if (extracted === null) return;

    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;

    e.preventDefault();
    const nextValue = value.slice(0, start) + extracted + value.slice(end);
    onChange(nextValue);

    const nextCursorPos = start + extracted.length;
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (target) {
        target.selectionStart = nextCursorPos;
        target.selectionEnd = nextCursorPos;
      }
    });
  };

  return (
    <textarea
      ref={textareaRef}
      rows={minRows}
      value={value}
      disabled={disabled}
      autoFocus={autoFocus}
      aria-label={ariaLabel || placeholder}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      className={`resize-none [tab-size:4] transition-[height] duration-100 ease-out ${className}`}
    />
  );
};
