'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, EmptyState, Input, Modal, Textarea } from '@pranora/ui';

interface ManagedUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  role: 'user' | 'admin';
  roles: string[];
  status: 'active' | 'suspended' | 'blocked';
  suspendedReason: string | null;
  lastActiveAt: string | null;
  createdAt: string;
}

export default function AdminUsersPage() {
  const { isBangla } = useLocale();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [reasonNote, setReasonNote] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '10',
        status: statusFilter,
        role: roleFilter,
        search,
      });
      const resp = await fetch(`/api/admin/users?${qs.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = (await resp.json()) as {
        users?: ManagedUser[];
        total?: number;
        totalPages?: number;
        error?: string;
      };
      if (!resp.ok) throw new Error(json.error || 'Failed to load users.');
      setUsers(json.users ?? []);
      setTotal(json.total ?? 0);
      setTotalPages(json.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch users.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, roleFilter, search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleUpdateUser = async (
    userId: string,
    payload: { status?: 'active' | 'suspended' | 'blocked'; role?: 'user' | 'admin'; reason?: string }
  ) => {
    setActionBusy(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId, ...payload }),
      });
      const json = (await resp.json()) as { error?: string; user?: ManagedUser };
      if (!resp.ok) throw new Error(json.error || 'Update failed.');
      setReasonNote('');
      if (json.user && selectedUser?.id === userId) {
        setSelectedUser(json.user);
      }
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    setError(null);
    try {
      const resp = await fetch(`/api/admin/users?userId=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = (await resp.json()) as { error?: string };
      if (!resp.ok) throw new Error(json.error || 'Delete failed.');
      setDeleteTarget(null);
      setSelectedUser(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-content-primary">
            👥 {isBangla ? 'ব্যবহারকারী ব্যবস্থাপনা' : 'User Management'}
          </h1>
          <p className="text-xs text-content-secondary">
            {isBangla ? `মোট ব্যবহারকারী: ${total}` : `Total accounts: ${total}`}
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4 bg-app-card border border-stroke-subtle flex flex-col sm:flex-row gap-3">
        <Input
          type="text"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder={isBangla ? 'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন...' : 'Search name, email, or phone...'}
          className="flex-1"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-stroke-subtle bg-app-bg text-sm text-content-primary"
        >
          <option value="all">{isBangla ? 'সব স্ট্যাটাস' : 'All Statuses'}</option>
          <option value="active">{isBangla ? 'সক্রিয়' : 'Active'}</option>
          <option value="suspended">{isBangla ? 'সাসপেন্ডেড' : 'Suspended'}</option>
          <option value="blocked">{isBangla ? 'ব্লকড' : 'Blocked'}</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-stroke-subtle bg-app-bg text-sm text-content-primary"
        >
          <option value="all">{isBangla ? 'সব রোল' : 'All Roles'}</option>
          <option value="user">user</option>
          <option value="admin">admin</option>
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
      ) : users.length === 0 ? (
        <EmptyState
          title={isBangla ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No Users Found'}
          description={isBangla ? 'অনুসন্ধান ফিল্টার পরিবর্তন করে দেখুন।' : 'Try adjusting your search or filter criteria.'}
        />
      ) : (
        <div className="space-y-3">
          {users.map((u) => (
            <Card
              key={u.id}
              className="p-4 bg-app-card border border-stroke-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-content-primary">{u.fullName}</span>
                  <Chip variant={u.role === 'admin' ? 'info' : 'neutral'} size="sm">
                    {u.role}
                  </Chip>
                  <Chip
                    variant={
                      u.status === 'active'
                        ? 'success'
                        : u.status === 'suspended'
                        ? 'warning'
                        : 'error'
                    }
                    size="sm"
                  >
                    {u.status}
                  </Chip>
                </div>
                <div className="text-xs text-content-secondary truncate">
                  {u.email} {u.phone ? `• ${u.phone}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button size="sm" variant="secondary" onClick={() => setSelectedUser(u)}>
                  {isBangla ? 'বিস্তারিত' : 'Details / Edit'}
                </Button>
                {u.status === 'active' ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={actionBusy}
                    onClick={() => void handleUpdateUser(u.id, { status: 'blocked', reason: 'Blocked by administrator' })}
                  >
                    {isBangla ? 'ব্লক' : 'Block'}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={actionBusy}
                    onClick={() => void handleUpdateUser(u.id, { status: 'active' })}
                  >
                    {isBangla ? 'আনব্লক' : 'Unblock'}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={actionBusy}
                  onClick={() => setDeleteTarget(u)}
                >
                  🗑️
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ← {isBangla ? 'পূর্ববর্তী' : 'Prev'}
          </Button>
          <span className="text-xs text-content-secondary">
            {isBangla ? `পৃষ্ঠা ${page} / ${totalPages}` : `Page ${page} of ${totalPages}`}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {isBangla ? 'পরবর্তী' : 'Next'} →
          </Button>
        </div>
      )}

      {/* User Detail & Role/Status Modal */}
      <Modal
        isOpen={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={isBangla ? 'ব্যবহারকারীর বিস্তারিত' : 'User Details & Actions'}
      >
        {selectedUser && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 text-xs bg-app-elevated p-3 rounded-lg">
              <div>
                <span className="text-content-secondary block">Name</span>
                <strong className="text-content-primary">{selectedUser.fullName}</strong>
              </div>
              <div>
                <span className="text-content-secondary block">Role</span>
                <strong className="text-content-primary">{selectedUser.role}</strong>
              </div>
              <div>
                <span className="text-content-secondary block">Email</span>
                <strong className="text-content-primary break-all">{selectedUser.email}</strong>
              </div>
              <div>
                <span className="text-content-secondary block">Status</span>
                <strong className="text-content-primary">{selectedUser.status}</strong>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                {isBangla ? 'কারণ (সাসপেন্ড/ব্লকের জন্য)' : 'Suspension / Block Reason'}
              </label>
              <Textarea
                rows={2}
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder={isBangla ? 'ঐচ্ছিক নোট...' : 'Optional reason...'}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={actionBusy}
                onClick={() =>
                  void handleUpdateUser(selectedUser.id, {
                    role: selectedUser.role === 'admin' ? 'user' : 'admin',
                  })
                }
              >
                {selectedUser.role === 'admin'
                  ? isBangla
                    ? 'user রোলে নামান'
                    : 'Set Role: user'
                  : isBangla
                  ? 'admin রোল দিন'
                  : 'Promote to admin'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={actionBusy}
                onClick={() =>
                  void handleUpdateUser(selectedUser.id, {
                    status: 'suspended',
                    reason: reasonNote || 'Temporarily suspended',
                  })
                }
              >
                {isBangla ? 'সাসপেন্ড' : 'Suspend'}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={actionBusy}
                onClick={() => void handleUpdateUser(selectedUser.id, { status: 'active' })}
              >
                {isBangla ? 'সক্রিয় করুন' : 'Activate'}
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={actionBusy}
                onClick={() => setDeleteTarget(selectedUser)}
              >
                {isBangla ? 'মুছে ফেলুন' : 'Delete User'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={isBangla ? 'ব্যবহারকারী মুছে ফেলবেন?' : 'Confirm User Deletion'}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              {isBangla
                ? `"${deleteTarget.fullName}" (${deleteTarget.email}) স্থায়ীভাবে মুছে ফেলতে নিশ্চিত করুন।`
                : `Are you sure you want to permanently delete "${deleteTarget.fullName}" (${deleteTarget.email})?`}
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(null)}>
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button size="sm" variant="danger" isLoading={actionBusy} onClick={() => void handleDeleteUser()}>
                {isBangla ? 'স্থায়ীভাবে মুছুন' : 'Delete Permanently'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
