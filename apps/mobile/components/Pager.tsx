import React, { useEffect } from 'react';
import { View } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';
import type { LiveState } from '../hooks/useLiveData';
import { Btn, Txt } from '../features/payments/kit';

interface PagerProps {
  /** Starts at 0. */
  page: number;
  hasMore: boolean;
  /** Shown as "page 2 of 5" when it is known. */
  totalPages?: number;
  onChange: (page: number) => void;
}

/** Previous and next. Hidden when everything fits on one page. */
export function Pager({ page, hasMore, totalPages, onChange }: PagerProps) {
  const { t, locale } = useLocale();
  if (page === 0 && !hasMore) return null;
  return (
    <View style={{ gap: 8 }}>
      {totalPages !== undefined && (
        <Txt size={13} tone="textSecondary" align="center">
          {t('admin:pager.position', {
            page: formatNumber(page + 1, locale),
            total: formatNumber(totalPages, locale),
          })}
        </Txt>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn
          flex
          kind="secondary"
          label={t('admin:pager.previous')}
          disabled={page === 0}
          onPress={() => onChange(page - 1)}
        />
        <Btn
          flex
          kind="secondary"
          label={t('admin:pager.next')}
          disabled={!hasMore}
          onPress={() => onChange(page + 1)}
        />
      </View>
    </View>
  );
}

/** Goes one page back when the last item of a page is gone. */
export function useStepBack(
  status: LiveState['status'],
  count: number,
  page: number,
  setPage: (page: number) => void
) {
  useEffect(() => {
    if (status === 'ready' && count === 0 && page > 0) setPage(page - 1);
  }, [status, count, page, setPage]);
}
