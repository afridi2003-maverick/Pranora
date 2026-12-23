'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { AdminPager } from '../../../../components/AdminPager';
import { useSession } from '../../../../hooks/useSession';

type ContentTab = 'adoption' | 'rescue' | 'reviews' | 'providers';
type ContentAction = 'approve' | 'reject' | 'hide' | 'unhide';

/** The state of an item and the actions the server allows in that state. */
function describe(tab: ContentTab, item: any): { state: string; actions: ContentAction[] } {
  if (tab === 'reviews') {
    return item.is_hidden
      ? { state: 'hidden', actions: ['unhide'] }
      : { state: 'visible', actions: ['hide'] };
  }
  const state: string = tab === 'providers' ? item.verification : item.status;
  const can = {
    adoption: { approve: ['draft', 'withdrawn', 'removed'], reject: ['draft', 'available', 'withdrawn'] },
    rescue: { approve: ['submitted', 'rejected'], reject: ['submitted', 'under_review'] },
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
  const { t, isBangla } = useLocale();
  const { authFetch } = useSession();

  const [tab, setTab] = useState<ContentTab>('adoption');
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/content?type=${tab}&page=${page}&pageSize=15`);
      const data = await res.json();
      if (!res.ok) throw new Error();
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch {
      setItems([]);
      setError(t('common:load.failed'));
    } finally {
      setLoading(false);
    }
  }, [authFetch, tab, page, t]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const handleAction = async (id: string, action: ContentAction) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch('/api/admin/content', {
        method: 'PATCH',
        body: JSON.stringify({ type: tab, id, action }),
      });
      await loadContent();
      if (!res.ok) setError(t(res.status === 409 ? 'admin:content.changed' : 'common:load.actionFailed'));
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(isBangla ? 'আপনি কি এটি মুছে ফেলতে চান?' : 'Delete this record permanently?')) {
      return;
    }
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/content?type=${tab}&id=${id}`, {
        method: 'DELETE',
      });
      await loadContent();
      if (!res.ok) setError(t(res.status === 409 ? 'admin:content.inUse' : 'common:load.actionFailed'));
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: ContentTab; labelBn: string; labelEn: string }> = [
    { id: 'adoption', labelBn: 'দত্তক লিস্টিং', labelEn: 'Adoption Listings' },
    { id: 'rescue', labelBn: 'উদ্ধার রিপোর্ট', labelEn: 'Rescue Reports' },
    { id: 'reviews', labelBn: 'রিভিউ', labelEn: 'Reviews' },
    { id: 'providers', labelBn: 'ক্লিনিক/প্রোভাইডার', labelEn: 'Providers' },
  ];

  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'কন্টেন্ট ও ডেটা ব্যবস্থাপনা' : 'Content & Data Management'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla ? `মোট ${total} টি রেকর্ড` : `${total} records`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((option) => (
          <button
            key={option.id}
            onClick={() => {
              setPage(1);
              setTab(option.id);
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              tab === option.id
                ? 'bg-btn-primary text-btn-primary-text border-transparent'
                : 'bg-app-card border-stroke-subtle text-content-secondary hover:text-content-primary'
            }`}
          >
            {isBangla ? option.labelBn : option.labelEn}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <Card className="p-8 text-center text-sm text-content-secondary animate-pulse">
          {isBangla ? 'ডেটা লোড হচ্ছে...' : 'Loading records...'}
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-content-secondary">
          {isBangla ? 'কোনো রেকর্ড পাওয়া যায়নি।' : 'No records found.'}
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className="p-4 border border-stroke-subtle bg-app-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-content-primary truncate">
                  {(isBangla ? item.title_bn || item.name_bn : item.title_en || item.name_en) ||
                    item.title_en ||
                    item.title_bn ||
                    item.name_en ||
                    item.name_bn ||
                    item.comment ||
                    item.description ||
                    item.species ||
                    item.id}
                </p>
                <p className="text-xs text-content-secondary">
                  ID: <span className="font-mono">{String(item.id).slice(0, 8)}</span> ·{' '}
                  {t(`admin:content.state.${describe(tab, item).state}` as 'admin:content.state.pending')}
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
                  className="text-red-700 dark:text-red-300 border-red-500/40"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                >
                  {t('admin:content.action.delete')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AdminPager page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
