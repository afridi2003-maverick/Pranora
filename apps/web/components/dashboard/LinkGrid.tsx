import React from 'react';
import Link from 'next/link';
import { ArrowRight } from '@pranora/ui';

export interface LinkGridItem {
  href: string;
  label: string;
}

/** A plain set of links to existing pages. */
export function LinkGrid({ items }: { items: LinkGridItem[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className="flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border border-stroke-subtle bg-app-card px-4 py-3 text-base font-semibold text-content-primary transition-colors hover:border-stroke-active"
          >
            {item.label}
            <ArrowRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
