import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/adminAuth';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { supabaseAdmin } = ctx;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const safeCount = async (table: string, filter?: (q: any) => any) => {
    try {
      let query = supabaseAdmin.from(table).select('*', { count: 'exact', head: true });
      if (filter) query = filter(query);
      const { count } = await query;
      return count ?? 0;
    } catch {
      return 0;
    }
  };

  const [
    totalUsers,
    newUsersToday,
    newUsersWeek,
    activeUsers,
    totalPets,
    totalBookings,
    totalOrders,
    openRescues,
    pendingVerifications,
    adoptionListings,
  ] = await Promise.all([
    safeCount('profiles'),
    safeCount('profiles', (q) => q.gte('created_at', startOfToday)),
    safeCount('profiles', (q) => q.gte('created_at', startOfWeek)),
    safeCount('profiles', (q) => q.gte('updated_at', startOfWeek)),
    safeCount('pets'),
    safeCount('bookings'),
    safeCount('orders'),
    safeCount('rescue_reports', (q) => q.in('status', ['reported', 'triaged', 'assigned'])),
    safeCount('user_roles', (q) => q.eq('status', 'pending')),
    safeCount('adoption_listings'),
  ]);

  return NextResponse.json({
    totalUsers,
    newUsersToday,
    newUsersWeek,
    activeUsers,
    totalPets,
    totalBookings,
    totalOrders,
    openRescues,
    pendingVerifications,
    adoptionListings,
  });
}
