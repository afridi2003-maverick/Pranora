'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';

interface AdminPagerProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

/** Previous and next buttons with the current page number. */
export function AdminPager({ page, totalPages, onChange }: AdminPagerProps) {
  const { t } = useLocale();
  return (
    <div className="flex items-center justify-between text-sm text-content-secondary">
      <span>{t('admin:pager.position', { page, total: totalPages })}</span>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          {t('admin:pager.previous')}
        </Button>
        <Button variant="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          {t('admin:pager.next')}
        </Button>
      </div>
    </div>
  );
}
