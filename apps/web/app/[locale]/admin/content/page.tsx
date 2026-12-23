'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, EmptyState, Input, Modal } from '@pranora/ui';

interface ContentItem {
  id: string;
  type: 'providers' | 'adoption_listings' | 'products' | 'animal_reports';
  title: string;
  subtitle: string;
  status: string;
  ownerName: string;
  location?: string;
  updatedAt: string;
}

export default function AdminContentPage() {
  const { isBangla } = useLocale();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editItem, setEditItem] = useState<ContentItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ContentItem | null>(null);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '10',
        type: typeFilter,
        search,
      });
      const resp = await fetch(`/api/admin/content?${qs.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = (await resp.json()) as {
        items?: ContentItem[];
        total?: number;
        totalPages?: number;
        error?: string;
      };
      if (!resp.ok) throw new Error(json.error || 'Failed to load content.');
      setItems(json.items ?? []);
      setTotal(json.total ?? 0);
      setTotalPages(json.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch content.');
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, search]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const handleStatusChange = async (item: ContentItem, status: string) => {
    setBusy(true);
    try {
      const resp = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: item.id, status }),
      });
      if (!resp.ok) throw new Error('Status update failed');
      await loadContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setBusy(true);
    try {
      const resp = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: editItem.id,
          title: editTitle,
          subtitle: editSubtitle,
          status: editStatus,
        }),
      });
      if (!resp.ok) throw new Error('Save failed');
      setEditItem(null);
      await loadContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const resp = await fetch(`/api/admin/content?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!resp.ok) throw new Error('Delete failed');
      setDeleteTarget(null);
      await loadContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-content-primary">
          🗂️ {isBangla ? 'কনটেন্ট ও ডেটা ব্যবস্থাপনা' : 'Content & Data Management'}
        </h1>
        <p className="text-xs text-content-secondary">
          {isBangla
            ? `ক্লিনিক, দত্তক তালিকা, পণ্য ও উদ্ধার রিপোর্ট (${total} টি আইটেম)`
            : `Clinics, adoption listings, shop products, and rescue reports (${total} items)`}
        </p>
      </div>

      <Card className="p-4 bg-app-card border border-stroke-subtle flex flex-col sm:flex-row gap-3">
        <Input
          type="text"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder={isBangla ? 'শিরোনাম বা মালিকের নাম...' : 'Search title, details, or owner...'}
          className="flex-1"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setPage(1);
            setTypeFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-stroke-subtle bg-app-bg text-sm text-content-primary"
        >
          <option value="all">{isBangla ? 'সব ধরন' : 'All Categories'}</option>
          <option value="providers">Providers / Clinics</option>
          <option value="adoption_listings">Adoption Listings</option>
          <option value="products">Shop Products</option>
          <option value="animal_reports">Rescue Reports</option>
        </select>
      </Card>

      {error && (
        <div className="p-3 text-sm rounded-lg border border-red-300 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-app-card border border-stroke-subtle animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={isBangla ? 'কোনো কনটেন্ট নেই' : 'No Content Items Found'}
          description={isBangla ? 'ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।' : 'Adjust your search or category filter.'}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className="p-4 bg-app-card border border-stroke-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip variant="neutral" size="sm">
                    {item.type}
                  </Chip>
                  <span className="font-semibold text-sm text-content-primary">{item.title}</span>
                  <Chip
                    variant={
                      ['verified', 'available', 'active', 'approved'].includes(item.status)
                        ? 'success'
                        : item.status === 'rejected'
                        ? 'error'
                        : 'warning'
                    }
                    size="sm"
                  >
                    {item.status}
                  </Chip>
                </div>
                <div className="text-xs text-content-secondary">
                  {item.subtitle} • {item.ownerName}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  onClick={() =>
                    void handleStatusChange(
                      item,
                      item.type === 'adoption_listings'
                        ? 'available'
                        : item.type === 'products'
                        ? 'active'
                        : 'verified'
                    )
                  }
                >
                  {isBangla ? 'অনুমোদন' : 'Approve'}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => void handleStatusChange(item, 'rejected')}
                >
                  {isBangla ? 'বাতিল' : 'Reject'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditItem(item);
                    setEditTitle(item.title);
                    setEditSubtitle(item.subtitle);
                    setEditStatus(item.status);
                  }}
                >
                  {isBangla ? 'সম্পাদনা' : 'Edit'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(item)}>
                  🗑️
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ← Prev
          </Button>
          <span className="text-xs text-content-secondary">
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next →
          </Button>
        </div>
      )}

      <Modal isOpen={Boolean(editItem)} onClose={() => setEditItem(null)} title="Edit Content Item">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">Title</label>
            <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">Subtitle</label>
            <Input value={editSubtitle} onChange={(e) => setEditSubtitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">Status</label>
            <Input value={editStatus} onChange={(e) => setEditStatus(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditItem(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" isLoading={busy}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Content Item"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              Delete "{deleteTarget.title}" permanently?
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button size="sm" variant="danger" isLoading={busy} onClick={() => void handleDelete()}>
                Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
