'use client';

import React, { createContext, useContext } from 'react';
import type { LucideIcon } from '@pranora/ui';
import { IconTile } from './IconTile';

/** The icon of the open menu link. DashboardShell sets it; pages without a menu have none. */
export const PageIconContext = createContext<LucideIcon | null>(null);

/** The h1 of a page shown inside a DashboardShell that hides its own title. */
export function PageHeading({ title, text }: { title: string; text?: string }) {
  const Icon = useContext(PageIconContext);
  return (
    <div className="flex items-center gap-4">
      {Icon && <IconTile Icon={Icon} size="lg" className="hidden sm:inline-flex" />}
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">{title}</h1>
        {text && <p className="text-base text-content-secondary">{text}</p>}
      </div>
    </div>
  );
}
