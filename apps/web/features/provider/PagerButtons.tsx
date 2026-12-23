'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';

interface PagerButtonsProps {
  page: number;
  hasMore: boolean;
  onChange: (page: number) => void;
}

/** Previous and next, shown only when there is more than one page. */
export function PagerButtons({ page, hasMore, onChange }: PagerButtonsProps) {
  const { t } = useLocale();
  if (page === 0 && !hasMore) return null;
  return (
    <div className="flex justify-between gap-2 pt-3">
      <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => onChange(page - 1)}>
        {t('dash-work:doctor.actions.previous')}
      </Button>
      <Button size="sm" variant="ghost" disabled={!hasMore} onClick={() => onChange(page + 1)}>
        {t('dash-work:doctor.actions.next')}
      </Button>
    </div>
  );
}
