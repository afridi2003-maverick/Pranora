import React from 'react';
import { PawPrint } from '@pranora/ui';
import { IconTile } from './IconTile';

export interface EmptyStateProps {
  title: string;
  text?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-stroke-medium bg-app-card px-5 py-6 text-center">
      <IconTile Icon={PawPrint} />
      <p className="mt-3 text-base font-semibold text-content-primary">{title}</p>
      {text && <p className="mt-1 text-sm text-content-secondary">{text}</p>}
      {action && <div className="mt-2 flex justify-center">{action}</div>}
    </div>
  );
}
