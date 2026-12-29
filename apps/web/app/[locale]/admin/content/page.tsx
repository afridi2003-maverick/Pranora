'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal } from '@pranora/ui';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { AdminPager } from '../../../../components/AdminPager';
import { useSession } from '../../../../hooks/useSession';
import { useStepBack } from '../../../../hooks/useStepBack';

const CONTENT_TABS = ['adoption', 'rescue', 'reviews', 'providers', 'suggestions'] as const;
type ContentTab = (typeof CONTENT_TABS)[number];
type ContentAction = 'approve' | 'reject' | 'hide' | 'unhide';

/** The columns this page reads. Each kind of content has only some of them. */
interface ContentItem {
  id: string;
  status?: string;
  verification?: string;
  is_hidden?: boolean;
  title_bn?: string | null;
  title_en?: string | null;
  name_bn?: string | null;
  name_en?: string | null;
  name?: string | null;
  address?: string | null;
  phone?: string | null;
  comment?: string | null;
  description?: string | null;
  species?: string | null;
}

/** The state of an item and the actions the server allows in that state. */
function describe(tab: ContentTab, item: ContentItem): { state: string; actions: ContentAction[] } {
  if (tab === 'reviews') {
    return item.is_hidden
      ? { state: 'hidden', actions: ['unhide'] }
      : { state: 'visible', actions: ['hide'] };
  }
  const state = String(tab === 'providers' ? item.verification : item.status);
  const can = {
    adoption: {
      approve: ['draft', 'withdrawn', 'removed'],
      reject: ['draft', 'available', 'withdrawn'],
    },
    rescue: { approve: ['submitted', 'rejected'], reject: ['submitted', 'under_review'] },
    suggestions: {
      approve: ['draft', 'pending', 'rejected'],
      reject: ['draft', 'pending', 'verified'],
    },
    providers: {
      approve: ['draft', 'pending', 'rejected', 'suspended'],
      reject: ['draft', 'pending', 'verified', 'suspended'],
    },
  }[tab];
  return {
    state,
    actions: (['approve', 'reject'] as const).filter((action) => can[action].includes(state)),
  };
}

export default function AdminContentPage() {
  const { t, locale, isBangla } = useLocale();
  const { authFetch } = useSession();

  const tabInLink = useSearchParams()?.get('tab');
  const [tab, setTab] = useState<ContentTab>(
    CONTENT_TABS.find((value) => value === tabInLink) ?? 'adoption'
  );
  const [items, setItems] = useState<ContentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const latestLoad = useRef(0);

  const loadContent = useCallback(async () => {
    // A slow answer for another tab or page must not replace a newer one
    const load = ++latestLoad.current;
    const isOld = () => load !== latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/content?type=${tab}&page=${page}&pageSize=15`);
      const data = await res.json();
      if (isOld()) return;
      if (!res.ok) throw new Error();
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch {
      if (isOld()) return;
      setItems([]);
      setError(t('common:load.failed'));
    } finally {
      if (!isOld()) setLoading(false);
    }
  }, [authFetch, tab, page, t]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  // Pages start at 1 here and at 0 in useStepBack
  const stepTo = useCallback((index: number) => setPage(index + 1), []);
  useStepBack(loading ? 'loading' : error ? 'error' : 'ready', items.length, page - 1, stepTo);

  const handleAction = async (id: string, action: ContentAction) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch('/api/admin/content', {
        method: 'PATCH',
        body: JSON.stringify({ type: tab, id, action }),
      });
      await loadContent();
      if (!res.ok)
        setError(t(res.status === 409 ? 'admin:content.changed' : 'common:load.actionFailed'));
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/content?type=${tab}&id=${id}`, {
        method: 'DELETE',
      });
      await loadContent();
      if (!res.ok)
        setError(t(res.status === 409 ? 'admin:content.inUse' : 'common:load.actionFailed'));
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setBusyId(null);
      setDeleteId(null);
    }
  };

  const tabs: Array<{ id: ContentTab; labelBn: string; labelEn: string }> = [
    { id: 'adoption', labelBn: 'দত্তক লিস্টিং', labelEn: 'Adoption Listings' },
    { id: 'rescue', labelBn: 'উদ্ধার রিপোর্ট', labelEn: 'Rescue Reports' },
    { id: 'reviews', labelBn: 'রিভিউ', labelEn: 'Reviews' },
    { id: 'providers', labelBn: 'ক্লিনিক/প্রোভাইডার', labelEn: 'Providers' },
    {
      id: 'suggestions',
      labelBn: t('dash-admin:suggestions'),
      labelEn: t('dash-admin:suggestions'),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <>
      <PageHeading
        title={t('dash-admin:nav.content')}
        text={
          isBangla
            ? `মোট ${formatNumber(total, locale)} টি রেকর্ড`
            : `${formatNumber(total, locale)} records`
        }
      />
      <FilterTabs
        label={t('dash-admin:nav.content')}
        value={tab}
        onChange={(value) => {
          setPage(1);
          setTab(value);
        }}
        options={tabs.map((option) => ({
          value: option.id,
          label: isBangla ? option.labelBn : option.labelEn,
        }))}
      />

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-base text-danger"
        >
          {error}
        </p>
      )}

      {loading ? (
        <Card className="p-8 text-center text-sm text-content-secondary animate-pulse">
          {isBangla ? 'ডেটা লোড হচ্ছে...' : 'Loading records...'}
        </Card>
      ) : items.length === 0 ? (
        <EmptyState title={isBangla ? 'কোনো রেকর্ড পাওয়া যায়নি' : 'No records found'} />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className="p-4 border border-stroke-subtle bg-app-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <p className="break-words text-base font-semibold text-content-primary">
                  {(isBangla ? item.title_bn || item.name_bn : item.title_en || item.name_en) ||
                    item.title_en ||
                    item.title_bn ||
                    item.name_en ||
                    item.name_bn ||
                    item.name ||
                    item.comment ||
                    item.description ||
                    item.species ||
                    item.id}
                </p>
                {tab === 'suggestions' && (
                  <p className="break-words text-sm text-content-secondary">
                    {[item.address, item.phone].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="text-sm text-content-secondary">
                  {t(
                    `admin:content.state.${describe(tab, item).state}` as 'admin:content.state.pending'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {describe(tab, item).actions.map((action) => (
                  <Button
                    key={action}
                    variant="secondary"
                    disabled={busyId === item.id}
                    onClick={() => handleAction(item.id, action)}
                  >
                    {t(`admin:content.action.${action}`)}
                  </Button>
                ))}
                <Button
                  variant="secondary"
                  className="text-danger border-danger-line"
                  disabled={busyId === item.id}
                  onClick={() => setDeleteId(item.id)}
                >
                  {t('admin:content.action.delete')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AdminPager page={page} totalPages={totalPages} onChange={setPage} />

      <ConfirmModal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && handleDelete(deleteId)}
        title={t('admin:content.deleteTitle')}
        message={t('admin:content.deleteText')}
        confirmLabel={t('admin:content.action.delete')}
        cancelLabel={t('common:actions.cancel')}
        loading={busyId !== null}
      />
    </>
  );
}
