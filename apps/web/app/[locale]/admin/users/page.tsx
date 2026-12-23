'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';

interface AdminUserRow {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  locale: string;
  account_status: 'active' | 'suspended' | 'blocked';
  created_at: string;
  roles: Array<{ role: string; status: string }>;
}

export default function AdminUsersPage() {
  const { isBangla } = useLocale();
  const { authFetch, user: currentAdmin } = useSession();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search,
        status: statusFilter,
        role: roleFilter,
      });
      const res = await authFetch(`/api/admin/users?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      setUsers(data.users || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading users');
    } finally {
      setLoading(false);
    }
  }, [authFetch, page, search, statusFilter, roleFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const updateUser = async (
    id: string,
    payload: Record<string, unknown>
  ) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      await loadUsers();
      setSelectedUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setDeleteTarget(null);
      setSelectedUser(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'ব্যবহারকারী ব্যবস্থাপনা' : 'User Management'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla ? `মোট ${total} জন ব্যবহারকারী` : `${total} total users`}
        </p>
      </div>

      {/* Filters */}
      <Card className="p-4 border border-stroke-subtle bg-app-card grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder={isBangla ? 'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন...' : 'Search name, email, or phone...'}
            value={search}
            onChange={(e: any) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-xl border border-stroke-subtle bg-app-elevated px-3 py-2 text-sm text-content-primary"
        >
          <option value="all">{isBangla ? 'সব অবস্থা' : 'All Statuses'}</option>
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
          className="rounded-xl border border-stroke-subtle bg-app-elevated px-3 py-2 text-sm text-content-primary"
        >
          <option value="all">{isBangla ? 'সব রোল' : 'All Roles'}</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="vet">Vet</option>
          <option value="shelter">Shelter</option>
          <option value="rescuer">Rescuer</option>
        </select>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Table / List */}
      <Card className="border border-stroke-subtle bg-app-card overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-content-secondary animate-pulse">
            {isBangla ? 'ব্যবহারকারী লোড হচ্ছে...' : 'Loading users...'}
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-content-secondary">
            {isBangla ? 'কোনো ব্যবহারকারী পাওয়া যায়নি।' : 'No users found.'}
          </div>
        ) : (
          <table className="w-full text-left text-sm min-w-[680px]">
            <thead className="border-b border-stroke-subtle text-xs uppercase text-content-secondary">
              <tr>
                <th className="px-4 py-3">{isBangla ? 'ব্যবহারকারী' : 'User'}</th>
                <th className="px-4 py-3">{isBangla ? 'যোগাযোগ' : 'Contact'}</th>
                <th className="px-4 py-3">{isBangla ? 'রোল' : 'Roles'}</th>
                <th className="px-4 py-3">{isBangla ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3 text-right">{isBangla ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stroke-subtle">
              {users.map((u) => {
                const isSelf = u.id === currentAdmin?.id;
                const hasAdmin = u.roles.some((r) => r.role === 'admin' && r.status === 'verified');
                return (
                  <tr key={u.id} className="hover:bg-app-elevated/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-content-primary">
                        {u.full_name || (isBangla ? 'নাম নেই' : 'Unnamed')}
                        {isSelf ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] font-mono text-content-disabled">{u.id.slice(0, 8)}…</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-content-secondary">
                      <p>{u.email || '—'}</p>
                      <p>{u.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r.role}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.role === 'admin'
                                ? 'bg-accent/20 text-accent'
                                : 'bg-app-elevated text-content-secondary'
                            }`}
                          >
                            {r.role}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          u.account_status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : u.account_status === 'suspended'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {u.account_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setSelectedUser(u)}>
                          {isBangla ? 'বিস্তারিত' : 'Details'}
                        </Button>
                        {!isSelf && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === u.id}
                            onClick={() =>
                              updateUser(u.id, {
                                role: 'admin',
                                role_action: hasAdmin ? 'revoke' : 'grant',
                              })
                            }
                          >
                            {hasAdmin ? 'Remove Admin' : 'Make Admin'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-content-secondary">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 border border-stroke-medium bg-app-card space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-content-primary">
                  {selectedUser.full_name || 'Unnamed User'}
                </h2>
                <p className="text-xs text-content-secondary">{selectedUser.email || selectedUser.phone}</p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-content-secondary hover:text-content-primary text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="text-xs space-y-1 text-content-secondary">
              <p>ID: <span className="font-mono text-content-primary">{selectedUser.id}</span></p>
              <p>Joined: {new Date(selectedUser.created_at).toLocaleString()}</p>
              <p>Status: <strong className="text-content-primary">{selectedUser.account_status}</strong></p>
            </div>

            {selectedUser.id !== currentAdmin?.id && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stroke-subtle">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => updateUser(selectedUser.id, { account_status: 'active' })}
                >
                  Unblock / Active
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => updateUser(selectedUser.id, { account_status: 'suspended' })}
                >
                  Suspend (7d)
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => updateUser(selectedUser.id, { account_status: 'blocked' })}
                >
                  Block
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="text-red-400 border-red-500/40"
                  onClick={() => setDeleteTarget(selectedUser)}
                >
                  Delete User
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="w-full max-w-sm p-6 border border-red-500/40 bg-app-card space-y-4">
            <h2 className="text-lg font-bold text-red-400">
              {isBangla ? 'ব্যবহারকারী মুছে ফেলবেন?' : 'Delete User Permanently?'}
            </h2>
            <p className="text-sm text-content-secondary">
              {deleteTarget.email || deleteTarget.phone || deleteTarget.id}
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDeleteTarget(null)}>
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                size="sm"
                variant="primary"
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={busyId === deleteTarget.id}
                onClick={confirmDelete}
              >
                {isBangla ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
