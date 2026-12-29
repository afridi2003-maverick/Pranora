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
  const rowsOf = (table: string) =>
    ctx.supabaseAdmin.from(table).select('*', { count: 'exact', head: true });
  type RowQuery = ReturnType<typeof rowsOf>;
  const count = async (table: string, filter: (q: RowQuery) => RowQuery = (q) => q) => {
    const { count: rows, error } = await filter(rowsOf(table));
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
    pendingRoles,
    pendingDocuments,
    pendingBusinesses,
    adoptionListings,
    urgentRescues,
    openReports,
    refundRequests,
    pendingPayouts,
    waitingOrders,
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
    count('user_roles', (q) => q.eq('status', 'pending').neq('role', 'owner').neq('role', 'admin')),
    count('provider_documents', (q) => q.in('status', ['pending', 'draft'])),
    count('providers', (q) => q.eq('verification', 'pending')),
    count('adoption_listings'),
    count('animal_reports', (q) =>
      q.eq('status', 'submitted').in('urgency', ['critical', 'high'])
    ),
    count('content_reports', (q) => q.eq('status', 'open')),
    count('payments', (q) => q.eq('refund_status', 'requested')),
    count('provider_payouts', (q) => q.in('status', ['pending', 'processing'])),
    // As the first tab of the orders page
    count('orders', (q) =>
      q
        .eq('status', 'placed')
        .or('advance_amount.lte.0,advance_paid_at.not.is.null,payment_status.eq.paid')
    ),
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
    pendingVerifications:
      pendingRoles === null || pendingDocuments === null || pendingBusinesses === null
        ? null
        : pendingRoles + pendingDocuments + pendingBusinesses,
    adoptionListings,
    urgentRescues,
    openReports,
    refundRequests,
    pendingPayouts,
    waitingOrders,
  });
}
