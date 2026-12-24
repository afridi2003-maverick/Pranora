'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { ArrowRight, Chip, type ChipProps } from '@pranora/ui';
import { DashboardSection, EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import type { LiveState } from '../../hooks/useLiveData';
import { ROWS } from './data';

export const actionLinkClass =
  'inline-flex min-h-[48px] items-center gap-1 text-base font-semibold text-accent underline-offset-4 hover:underline';

interface ListSectionProps<T> {
  title: string;
  seeAll: string;
  state: LiveState;
  items: T[];
  empty: { title: string; text?: string; action?: { href: string; label: string } };
  /** For people who have not started yet: leave the section out until it has something in it. */
  hideWhenEmpty?: boolean;
  /** Shown under the rows, such as a link to add one more. */
  footer?: React.ReactNode;
  /** Return one `<Row>` per item. */
  children: (item: T) => React.ReactNode;
}

/** A few rows with a "See all" link. It loads and fails alone, so the other sections stay. */
export function ListSection<T>({
  title,
  seeAll,
  state,
  items,
  empty,
  hideWhenEmpty = false,
  footer,
  children,
}: ListSectionProps<T>) {
  const { t } = useLocale();
  if (hideWhenEmpty && state.status !== 'error' && items.length === 0) return null;

  return (
    <div className="min-w-0">
      <DashboardSection
        title={title}
        action={
          <Link href={seeAll} className={actionLinkClass}>
            {t('dash-consumer:seeAll')}
            <span className="sr-only">: {title}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      >
        <LoadGate state={state}>
          {items.length === 0 ? (
            <EmptyState
              title={empty.title}
              text={empty.text}
              action={
                empty.action && (
                  <Link href={empty.action.href} className={actionLinkClass}>
                    {empty.action.label}
                  </Link>
                )
              }
            />
          ) : (
            <>
              <ul className="divide-y divide-stroke-subtle rounded-2xl border border-stroke-subtle bg-app-card shadow-1">
                {items.slice(0, ROWS).map(children)}
              </ul>
              {footer}
            </>
          )}
        </LoadGate>
      </DashboardSection>
    </div>
  );
}

interface RowProps {
  title: string;
  detail: string;
  badge?: { label: string; tone: ChipProps['statusType'] };
  icon?: React.ReactNode;
  href?: string;
  /** Buttons and links under the text. Do not combine with `href`. */
  actions?: React.ReactNode;
}

export function Row({ title, detail, badge, icon, href, actions }: RowProps) {
  const content = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-base font-semibold text-content-primary">
          {title}
        </span>
        <span className="block break-words text-sm text-content-secondary">{detail}</span>
      </span>
      {badge && (
        <Chip variant="status" statusType={badge.tone} label={badge.label} className="shrink-0" />
      )}
    </>
  );
  const box = 'flex min-h-[64px] items-center gap-3 px-4 py-3';

  return (
    <li>
      {href ? (
        <Link href={href} className={`${box} rounded-2xl transition-colors hover:bg-app-elevated`}>
          {content}
        </Link>
      ) : (
        <div className={box}>{content}</div>
      )}
      {actions && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-3">{actions}</div>
      )}
    </li>
  );
}
