import React from 'react';

/** A titled part of a work dashboard. */
export function WorkSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-xl font-bold text-content-primary">
        {title}
      </h2>
      {children}
    </section>
  );
}
