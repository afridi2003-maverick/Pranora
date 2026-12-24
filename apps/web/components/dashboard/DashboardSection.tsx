import React, { useId } from 'react';

export interface DashboardSectionProps {
  title: string;
  /** Usually a "See all" link. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardSection({ title, action, children }: DashboardSectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="text-lg font-bold text-content-primary">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
