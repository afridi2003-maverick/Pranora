'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';

type ContentTab = 'adoption' | 'rescue' | 'reviews' | 'providers';

export default function AdminContentPage() {
  const { isBangla } = useLocale();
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
      if (!res.ok) throw new Error(data.error || 'Failed to load content');
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load content');
    } finally {
      setLoading(false);
    }
  }, [authFetch, tab, page]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const handleAction = async (id: string, action: 'approve' | 'reject' | 'hide' | 'unhide') => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch('/api/admin/content', {
        method: 'PATCH',
        body: JSON.stringify({ type: tab, id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      await loadContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      await loadContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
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
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setPage(1);
              setTab(t.id);
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-btn-primary text-btn-primary-text border-transparent'
                : 'bg-app-card border-stroke-subtle text-content-secondary hover:text-content-primary'
            }`}
          >
            {isBangla ? t.labelBn : t.labelEn}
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
                  {item.title || item.name_en || item.name_bn || item.species || item.comment || item.id}
                </p>
                <p className="text-xs text-content-secondary">
                  ID: <span className="font-mono">{String(item.id).slice(0, 8)}</span> ·{' '}
                  {item.status ? `Status: ${item.status}` : ''}
                  {typeof item.verified === 'boolean' ? (item.verified ? 'Verified' : 'Pending') : ''}
                  {typeof item.is_hidden === 'boolean' ? (item.is_hidden ? 'Hidden' : 'Visible') : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {tab === 'reviews' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId === item.id}
                    onClick={() => handleAction(item.id, item.is_hidden ? 'unhide' : 'hide')}
                  >
                    {item.is_hidden ? 'Unhide' : 'Hide'}
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item.id, 'approve')}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item.id, 'reject')}
                    >
                      Reject
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="text-red-400 border-red-500/40"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                >
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-content-secondary">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
