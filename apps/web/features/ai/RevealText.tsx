import React from 'react';

const WORD_MS = 45;
/** Long answers go faster, so nobody waits for the last line. */
const LONGEST_MS = 2000;

/** How long the text takes to appear. */
export const revealTime = (text: string) => Math.min(text.split(/\s+/).length * WORD_MS, LONGEST_MS);

/**
 * Shows an answer word by word. The whole text is in the page from the start, so a screen reader
 * reads it once and nothing moves while the words fade in.
 */
export function RevealText({ text }: { text: string }) {
  const parts = text.split(/(\s+)/);
  const step = revealTime(text) / Math.max(1, parts.length);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          part
        ) : (
          <span key={i} className="chat-word" style={{ animationDelay: `${Math.round(i * step)}ms` }}>
            {part}
          </span>
        )
      )}
    </>
  );
}
