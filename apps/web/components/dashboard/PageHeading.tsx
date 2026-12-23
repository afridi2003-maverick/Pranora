import React from 'react';

/** The h1 of a page shown inside a DashboardShell that hides its own title. */
export function PageHeading({ title, text }: { title: string; text?: string }) {
  return (
    <div className="space-y-1">
      <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{title}</h1>
      {text && <p className="text-base text-content-secondary">{text}</p>}
    </div>
  );
}
