'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { AssistantAvatar } from './ChatMessage';

/** Shown while the answer is on its way. */
export function ThinkingBubble({ withPhoto }: { withPhoto: boolean }) {
  const { t } = useLocale();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="chat-in flex items-center gap-3">
      <span className="chat-think rounded-full">
        <AssistantAvatar />
      </span>
      <div className="flex items-center gap-3 rounded-3xl rounded-tl-md bg-app-elevated px-5 py-3.5">
        <span className="flex gap-1.5" aria-hidden="true">
          {[0, 160, 320].map((delay) => (
            <span
              key={delay}
              style={{ animationDelay: `${delay}ms` }}
              className="chat-dot h-2.5 w-2.5 rounded-full bg-accent"
            />
          ))}
        </span>
        <span className="text-base text-content-secondary">
          {t(isSlow ? 'ai:thinkingSlow' : withPhoto ? 'ai:thinkingPhoto' : 'ai:thinking')}
        </span>
      </div>
    </div>
  );
}
