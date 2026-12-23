import type { TypedSupabaseClient } from '../client';
import type { Json, UserRole, VerificationStatus } from '@pranora/types';

export interface AdminDashboardStats {
  totalUsers: number;
  newUsersToday: number;
  newUsersWeek: number;
  activeUsers: number;
  blockedUsers: number;
  pendingVerifications: number;
  openReports: number;
  urgentRescues: number;
  totalBookings: number;
  totalOrders: number;
}

export type AccountStatus = 'active' | 'suspended' | 'blocked';

export interface AdminManagedUser {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  email_verified: boolean;
  is_blocked: boolean;
  account_status: AccountStatus;
  suspended_reason: string | null;
  blocked_at: string | null;
  last_active_at: string | null;
  created_at: string;
  roles: Array<{ role: UserRole; status: VerificationStatus }>;
}

export interface AdminAnnouncement {
  id: string;
  title_bn: string;
  title_en: string;
  body_bn: string;
  body_en: string;
  audience: string;
  sent_count: number;
  created_by: string | null;
  created_at: string;
}

export interface AdminAppSetting {
  key: string;
  value: Json;
  updated_at: string;
}

export type AdminContentType = 'providers' | 'adoption_listings' | 'products' | 'animal_reports';

export interface AdminContentItem {
  id: string;
  type: AdminContentType;
  title: string;
  subtitle: string;
  status: string;
  created_at: string;
  raw?: Record<string, unknown>;
}

/**
 * Normalize Pranora's base 'owner' role as standard 'user' alias for RBAC display.
 */
export function normalizeRbacRole(role: string): 'user' | 'admin' | UserRole {
  if (role === 'owner' || role === 'user') return 'user';
  return role as UserRole;
}

export async function getAdminDashboardStats(
  client: TypedSupabaseClient
): Promise<AdminDashboardStats> {
  const { data, error } = await client.rpc('admin_dashboard_stats');
  if (error) throw error;
  return data as AdminDashboardStats;
}

export async function listManagedUsers(
  client: TypedSupabaseClient,
  options: { search?: string; status?: AccountStatus | 'all'; limit?: number; offset?: number } = {}
): Promise<{ users: AdminManagedUser[]; total: number }> {
  const { search = '', status = 'all', limit = 20, offset = 0 } = options;

  let query = client
    .from('profiles')
    .select(
      'id, full_name, phone, email, email_verified, is_blocked, account_status, suspended_reason, blocked_at, last_active_at, created_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status !== 'all') {
    query = query.eq('account_status', status);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    query = query.or(`full_name.ilike.${q},email.ilike.${q},phone.ilike.${q}`);
  }

  const { data, error, count } = await query;
  if (error) throw error;

  const userIds = (data ?? []).map((u) => u.id);
  const rolesMap = new Map<string, Array<{ role: UserRole; status: VerificationStatus }>>();

  if (userIds.length > 0) {
    const { data: roleRows } = await client
      .from('user_roles')
      .select('user_id, role, status')
      .in('user_id', userIds);

    for (const r of roleRows ?? []) {
      const list = rolesMap.get(r.user_id) ?? [];
      list.push({ role: r.role, status: r.status });
      rolesMap.set(r.user_id, list);
    }
  }

  const users: AdminManagedUser[] = (data ?? []).map((row) => ({
    ...row,
    roles: rolesMap.get(row.id) ?? [{ role: 'owner', status: 'verified' }],
  }));

  return { users, total: count ?? users.length };
}

export async function updateManagedUserStatus(
  client: TypedSupabaseClient,
  params: { userId: string; status: AccountStatus; reason?: string }
): Promise<void> {
  const { error } = await client.rpc('admin_update_user_status', {
    p_user_id: params.userId,
    p_status: params.status,
    p_reason: params.reason ?? null,
  });
  if (error) throw error;
}

export async function setManagedUserRole(
  client: TypedSupabaseClient,
  params: { userId: string; role: UserRole; status?: VerificationStatus }
): Promise<void> {
  const { error } = await client.rpc('admin_set_user_role', {
    p_user_id: params.userId,
    p_role: params.role,
    p_status: params.status ?? 'verified',
  });
  if (error) throw error;
}

export async function deleteManagedUser(
  client: TypedSupabaseClient,
  userId: string
): Promise<void> {
  const { error } = await client.from('profiles').delete().eq('id', userId);
  if (error) throw error;
}

export async function listAppSettings(
  client: TypedSupabaseClient
): Promise<AdminAppSetting[]> {
  const { data, error } = await client
    .from('app_config')
    .select('key, value, updated_at')
    .order('key', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AdminAppSetting[];
}

export async function updateAppSetting(
  client: TypedSupabaseClient,
  key: string,
  value: Json
): Promise<AdminAppSetting> {
  const { data, error } = await client
    .from('app_config')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select('key, value, updated_at')
    .single();
  if (error) throw error;
  return data as AdminAppSetting;
}

export async function listAnnouncements(
  client: TypedSupabaseClient,
  limit = 20
): Promise<AdminAnnouncement[]> {
  const { data, error } = await client
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AdminAnnouncement[];
}

export async function broadcastAnnouncement(
  client: TypedSupabaseClient,
  params: {
    titleBn: string;
    titleEn: string;
    bodyBn: string;
    bodyEn: string;
    audience?: string;
  }
): Promise<{ announcementId: string; sentCount: number }> {
  const { data, error } = await client.rpc('admin_broadcast_announcement', {
    p_title_bn: params.titleBn,
    p_title_en: params.titleEn,
    p_body_bn: params.bodyBn,
    p_body_en: params.bodyEn,
    p_audience: params.audience ?? 'all',
  });
  if (error) throw error;
  return data as { announcementId: string; sentCount: number };
}
