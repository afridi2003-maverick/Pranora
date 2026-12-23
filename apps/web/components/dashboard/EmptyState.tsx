import React from 'react';

export interface EmptyStateProps {
  title: string;
  text?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-stroke-medium bg-app-card px-5 py-8 text-center">
      <p className="text-base font-semibold text-content-primary">{title}</p>
      {text && <p className="mt-1 text-sm text-content-secondary">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
