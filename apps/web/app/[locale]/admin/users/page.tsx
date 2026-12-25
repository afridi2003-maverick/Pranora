'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Modal } from '@pranora/ui';
import { EmptyState, PageHeading } from '../../../../components/dashboard';
import { AdminPager } from '../../../../components/AdminPager';
import { useSession } from '../../../../hooks/useSession';
import { useStepBack } from '../../../../hooks/useStepBack';
import { isAdminRole, USER_ROLES } from '../../../../lib/adminRoles';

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
  const { t, locale, isBangla } = useLocale();
  const { authFetch, user: currentAdmin } = useSession();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [search, setSearch] = useState('');
  /** What is searched for: `search`, once typing has stopped. */
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [restricting, setRestricting] = useState<'suspended' | 'blocked' | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const latestLoad = useRef(0);

  useEffect(() => {
    if (search === query) return;
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);

  const openUser = (user: AdminUserRow | null) => {
    setSelectedUser(user);
    setRestricting(null);
    setDialogError(null);
  };

  const loadUsers = useCallback(async () => {
    // A slow answer to an older search must not replace a newer one
    const load = ++latestLoad.current;
    const isOld = () => load !== latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search: query,
        status: statusFilter,
        role: roleFilter,
      });
      const res = await authFetch(`/api/admin/users?${qs.toString()}`);
      const data = await res.json();
      if (isOld()) return;
      if (!res.ok) throw new Error();
      setUsers(data.users || []);
      setTotal(data.total || 0);
    } catch {
      if (isOld()) return;
      setUsers([]);
      setError(t('common:load.failed'));
    } finally {
      if (!isOld()) setLoading(false);
    }
  }, [authFetch, page, query, statusFilter, roleFilter, t]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  // Pages start at 1 here and at 0 in useStepBack
  const stepTo = useCallback((index: number) => setPage(index + 1), []);
  useStepBack(loading ? 'loading' : error ? 'error' : 'ready', users.length, page - 1, stepTo);

  const updateUser = async (id: string, payload: Record<string, unknown>) => {
    setBusyId(id);
    setDialogError(null);
    try {
      const res = await authFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      await loadUsers();
      openUser(null);
    } catch {
      setDialogError(t('common:load.actionFailed'));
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
      if (!res.ok) throw new Error();
      setDeleteTarget(null);
      setSelectedUser(null);
      await loadUsers();
    } catch {
      setDeleteTarget(null);
      setError(t('common:load.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <PageHeading
        title={t('dash-admin:nav.users')}
        text={
          isBangla
            ? `মোট ${formatNumber(total, locale)} জন ব্যবহারকারী`
            : `${formatNumber(total, locale)} total users`
        }
      />

      {/* Filters */}
      <Card className="p-4 border border-stroke-subtle bg-app-card grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <Input
            aria-label={isBangla ? 'ব্যবহারকারী খুঁজুন' : 'Search users'}
            placeholder={
              isBangla ? 'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন...' : 'Search name, email, or phone...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label={isBangla ? 'অবস্থা' : 'Status'}
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
        >
          <option value="all">{isBangla ? 'সব অবস্থা' : 'All Statuses'}</option>
          <option value="active">{isBangla ? 'সক্রিয়' : 'Active'}</option>
          <option value="suspended">{isBangla ? 'সাসপেন্ডেড' : 'Suspended'}</option>
          <option value="blocked">{isBangla ? 'ব্লকড' : 'Blocked'}</option>
        </select>
        <select
          aria-label={isBangla ? 'ভূমিকা' : 'Role'}
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
        >
          <option value="all">{isBangla ? 'সব রোল' : 'All Roles'}</option>
          {USER_ROLES.map((role) => (
            <option key={role} value={role}>
              {t(`admin:users.role.${role}`)}
            </option>
          ))}
        </select>
      </Card>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-base text-danger"
        >
          {error}
        </p>
      )}

      {/* Table / List */}
      <Card className="border border-stroke-subtle bg-app-card overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-content-secondary animate-pulse">
            {isBangla ? 'ব্যবহারকারী লোড হচ্ছে...' : 'Loading users...'}
          </div>
        ) : users.length === 0 ? (
          <EmptyState title={isBangla ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No users found'} />
        ) : (
          <table className="w-full min-w-[680px] text-left text-base">
            <thead className="border-b border-stroke-subtle text-sm text-content-secondary">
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
                return (
                  <tr key={u.id} className="hover:bg-app-elevated/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-content-primary">
                        {u.full_name || (isBangla ? 'নাম নেই' : 'Unnamed')}
                        {isSelf ? ` (${t('admin:users.you')})` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm text-content-secondary">
                      <p>{u.email || '—'}</p>
                      <p>{u.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r.role}
                            className={`px-2 py-0.5 rounded-full text-sm font-semibold ${
                              isAdminRole(r.role)
                                ? 'bg-accent/20 text-accent'
                                : 'bg-app-elevated text-content-secondary'
                            }`}
                          >
                            {t(`admin:users.role.${r.role}` as 'admin:users.role.owner')}
                            {r.status !== 'verified' &&
                              ` (${t(`admin:content.state.${r.status}` as 'admin:content.state.pending')})`}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-sm font-semibold ${
                          u.account_status === 'active'
                            ? 'bg-app-tinted text-accent'
                            : u.account_status === 'suspended'
                              ? 'bg-warning-soft text-warning'
                              : 'bg-danger-soft text-danger'
                        }`}
                      >
                        {t(`admin:users.status.${u.account_status}`)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="secondary" onClick={() => openUser(u)}>
                          {isBangla ? 'বিস্তারিত' : 'Details'}
                        </Button>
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
      <AdminPager page={page} totalPages={totalPages} onChange={setPage} />

      {/* User Detail Modal */}
      {selectedUser && (
        <Modal
          isOpen
          onClose={() => openUser(null)}
          title={selectedUser.full_name || (isBangla ? 'নাম নেই' : 'Unnamed')}
        >
          <div className="space-y-4">
            <div className="space-y-1 text-base text-content-secondary">
              <p className="break-all">{selectedUser.email || selectedUser.phone}</p>
              <p className="break-all text-sm">ID: {selectedUser.id}</p>
              <p>
                {t('admin:users.joined')}: {formatDateTime(selectedUser.created_at, locale)}
              </p>
              <p>
                {t('admin:users.accountStatus')}:{' '}
                <strong className="text-content-primary">
                  {t(`admin:users.status.${selectedUser.account_status}`)}
                </strong>
              </p>
            </div>

            {dialogError && (
              <p
                role="alert"
                className="rounded-xl border border-danger-line bg-danger-soft p-3 text-base text-danger"
              >
                {dialogError}
              </p>
            )}

            {restricting ? (
              <div className="space-y-3 border-t border-stroke-subtle pt-3">
                <p className="text-base text-content-primary">
                  {t(
                    restricting === 'suspended'
                      ? 'admin:users.confirmSuspend'
                      : 'admin:users.confirmBlock',
                    {
                      name:
                        selectedUser.full_name || selectedUser.email || selectedUser.phone || '—',
                    }
                  )}
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="ghost"
                    disabled={busyId === selectedUser.id}
                    onClick={() => {
                      setRestricting(null);
                      setDialogError(null);
                    }}
                  >
                    {t('admin:users.back')}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busyId === selectedUser.id}
                    onClick={() => updateUser(selectedUser.id, { account_status: restricting })}
                  >
                    {t(restricting === 'suspended' ? 'admin:users.suspend' : 'admin:users.block')}
                  </Button>
                </div>
              </div>
            ) : selectedUser.roles.some((r) => isAdminRole(r.role)) ? (
              <p className="border-t border-stroke-subtle pt-3 text-sm text-content-secondary">
                {t('dash-admin:adminTargetNote')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stroke-subtle">
                <Button
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => updateUser(selectedUser.id, { account_status: 'active' })}
                >
                  {t('admin:users.activate')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => setRestricting('suspended')}
                >
                  {t('admin:users.suspend')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busyId === selectedUser.id}
                  onClick={() => setRestricting('blocked')}
                >
                  {t('admin:users.block')}
                </Button>
                <Button
                  variant="secondary"
                  className="text-danger border-danger-line"
                  onClick={() => {
                    setDeleteTarget(selectedUser);
                    setSelectedUser(null);
                  }}
                >
                  {t('admin:users.delete')}
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Modal
          isOpen
          onClose={() => setDeleteTarget(null)}
          title={isBangla ? 'ব্যবহারকারী মুছে ফেলবেন?' : 'Delete this user permanently?'}
        >
          <div className="space-y-4">
            <p className="text-sm text-content-secondary">
              {deleteTarget.email || deleteTarget.phone || deleteTarget.id}
            </p>
            <p className="text-sm text-content-primary">{t('admin:users.deleteWarning')}</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="danger"
                disabled={busyId === deleteTarget.id}
                onClick={confirmDelete}
              >
                {isBangla ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
