import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/adminAuth';

/** Midnight today in Bangladesh (UTC+6, no daylight saving), whatever timezone the server uses. */
function startOfTodayInDhaka(now: Date): string {
  const offset = 6 * 60 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  return new Date(Math.floor((now.getTime() + offset) / day) * day - offset).toISOString();
}

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const now = new Date();
  const startOfToday = startOfTodayInDhaka(now);
  const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  /** The number of rows, or null when it could not be counted; a failure must not look like zero. */
  const count = async (table: string, filter: (q: any) => any = (q) => q) => {
    const { count: rows, error } = await filter(
      ctx.supabaseAdmin.from(table).select('*', { count: 'exact', head: true })
    );
    if (error) console.error(`[admin] count ${table}`, error);
    return error ? null : (rows ?? null);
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
    count('profiles'),
    count('profiles', (q) => q.gte('created_at', startOfToday)),
    count('profiles', (q) => q.gte('created_at', startOfWeek)),
    count('profiles', (q) => q.gte('updated_at', startOfWeek)),
    count('pets'),
    count('bookings'),
    count('orders'),
    count('animal_reports', (q) =>
      q.in('status', ['submitted', 'under_review', 'assigned', 'rescue_in_progress'])
    ),
    count('user_roles', (q) => q.eq('status', 'pending')),
    count('adoption_listings'),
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
