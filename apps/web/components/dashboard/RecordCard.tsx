import React from 'react';

interface RecordCardProps {
  /** A time, picture or icon at the start. */
  lead?: React.ReactNode;
  title: string;
  chip?: React.ReactNode;
  /** Lines of text under the title. */
  children?: React.ReactNode;
  /** Buttons: under the text on phones, beside it on wide screens. */
  actions?: React.ReactNode;
  /** Marks the one being worked on now. */
  isCurrent?: boolean;
}

/** One visit, order or product in a list: what it is on the left, what to do on the right. */
export function RecordCard({
  lead,
  title,
  chip,
  children,
  actions,
  isCurrent = false,
}: RecordCardProps) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border bg-app-card p-4 shadow-1 xl:flex-row xl:items-center xl:gap-6 ${
        isCurrent ? 'border-stroke-active' : 'border-stroke-subtle'
      }`}
    >
      <div className="flex min-w-0 flex-1 gap-4">
        {lead}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="min-w-0 break-words text-base font-semibold text-content-primary">
              {title}
            </h3>
            {chip}
          </div>
          {children}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 xl:max-w-[55%] xl:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}
