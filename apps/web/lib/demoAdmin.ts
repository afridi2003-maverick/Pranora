/**
 * Sample data for the admin and super admin demos. It lives in this browser tab only: a demo has no
 * access token, so nothing here can reach the server or the database.
 */
import type { Sale } from '../features/admin-accounts';
import {
  MOCK_ARTICLES,
  MOCK_SHOP_PRODUCTS,
  awaitsApproval,
  needsAdvance,
  toPage,
  type Page,
} from '@pranora/api';
import type {
  AdminOrder,
  AdminOrderView,
  ContentReportItem,
  PendingRoleRequest,
  ProviderEarningsSummary,
  ProviderPayoutItem,
  PendingBusiness,
  ProviderPendingDoc,
  RefundRequestItem,
  AcceptedRescue,
  UrgentRescueReportItem,
} from '@pranora/api';
import type { Article } from '@pranora/validation';
import type { AdminRole } from './adminRoles';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_MAINTENANCE } from './appSettings';
import { isInAudience, readAudience } from './announcementAudience';
import { demoConsultEarnings } from './demoWork';

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const phone = (n: number) => `+880170000000${n}`;

interface DemoUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  locale: string;
  account_status: 'active' | 'suspended' | 'blocked';
  created_at: string;
  roles: Array<{ role: string; status: string }>;
}

function createState(bn: boolean) {
  const tx = (bangla: string, english: string) => (bn ? bangla : english);
  const person = (
    n: number,
    name: string,
    roles: string[],
    account_status: DemoUser['account_status'] = 'active'
  ): DemoUser => ({
    id: `demo000${n}-0000-4000-8000-00000000000${n}`,
    full_name: name,
    email: `person${n}@example.com`,
    phone: phone(n),
    locale: 'bn',
    account_status,
    created_at: ago(n * 30),
    roles: ['owner', ...roles].map((role) => ({ role, status: 'verified' })),
  });

  const users = [
    person(1, tx('নাদিয়া ইসলাম', 'Nadia Islam'), []),
    person(2, tx('রাফি আহমেদ', 'Rafi Ahmed'), ['rescuer']),
    person(3, tx('ডা. সামিয়া করিম', 'Dr. Samia Karim'), ['vet']),
    person(4, tx('তানভীর হাসান', 'Tanvir Hasan'), ['provider']),
    person(5, tx('মিম আক্তার', 'Mim Akter'), [], 'suspended'),
    person(6, tx('আশ্রয় শেল্টার', 'Ashroy Shelter'), ['shelter']),
    person(7, tx('ফারহান কবির', 'Farhan Kabir'), ['admin']),
    person(8, tx('সাদিয়া রহমান', 'Sadia Rahman'), ['admin']),
  ];

  const rescue: UrgentRescueReportItem[] = [
    {
      id: 'demo-rescue-1',
      kind: 'injured',
      species: 'dog',
      urgency: 'critical',
      description: tx(
        'রাস্তার পাশে আহত কুকুর, হাঁটতে পারছে না।',
        'Injured dog by the road, unable to walk.'
      ),
      area_text: tx('মিরপুর ১০, ঢাকা', 'Mirpur 10, Dhaka'),
      created_at: ago(1),
    },
    {
      id: 'demo-rescue-2',
      kind: 'abandoned',
      species: 'cat',
      urgency: 'high',
      description: tx('একটি বাক্সে তিনটি বিড়ালছানা পাওয়া গেছে।', 'Three kittens found in a box.'),
      area_text: tx('ধানমন্ডি ২৭, ঢাকা', 'Dhanmondi 27, Dhaka'),
      created_at: ago(5),
    },
  ].map((report, index) => ({
    ...report,
    reporter_id: users[index]!.id,
    reporter_name: users[index]!.full_name,
    reporter_phone: users[index]!.phone,
    contact_phone: users[index]!.phone,
    last_seen_at: report.created_at,
    photos: [],
    district_id: null,
    upazila_id: null,
    status: 'submitted',
  })) as UrgentRescueReportItem[];

  const acceptedRescues: AcceptedRescue[] = (
    [
      ['assigned', 'offered', 'rabbit', 'high', tx('পায়ে আঘাত পাওয়া খরগোশ।', 'Rabbit with a hurt leg.')],
      [
        'rescue_in_progress',
        'accepted',
        'dog',
        'critical',
        tx('ড্রেনে আটকে পড়া কুকুরছানা।', 'Puppy stuck in a drain.'),
      ],
      ['under_review', 'declined', 'cat', 'medium', tx('ছাদে আটকে পড়া বিড়াল।', 'Cat stuck on a roof.')],
    ] as const
  ).map(([status, answer, species, urgency, description], index) => ({
    id: `demo-accepted-${index + 1}`,
    status,
    outcome: null,
    updated_at: ago(index + 1),
    report: {
      ...rescue[0]!,
      id: `demo-accepted-report-${index + 1}`,
      species,
      urgency,
      description,
      status,
      created_at: ago(index + 4),
      lat: 23.8,
      lng: 90.4,
    },
    offer: {
      status: answer,
      decline_reason: answer === 'declined' ? tx('আজ শহরের বাইরে আছি।', 'I am out of town today.') : null,
      created_at: ago(index + 2),
      responded_at: answer === 'offered' ? null : ago(index + 1),
      rescuer_name: users[2]!.full_name,
      rescuer_phone: users[2]!.phone,
    },
  }));

  const roleRequests: PendingRoleRequest[] = (
    [
      [1, 'rescuer', 8],
      [4, 'vet', 30],
    ] as const
  ).map(([n, role, hours]) => ({
    user_id: users[n - 1]!.id,
    role,
    status: 'pending',
    created_at: ago(hours),
    verified_at: null,
    verified_by: null,
    licence_number: role === 'vet' ? 'BVC-0000' : null,
    full_name: users[n - 1]!.full_name,
    phone: users[n - 1]!.phone,
    avatar_url: null,
  }));

  const businesses: PendingBusiness[] = [
    {
      id: 'demo-business-1',
      type: 'pet_shop',
      name_en: 'Demo Farm and Pet Shop',
      name_bn: 'ডেমো খামার ও পেট শপ',
      phone: '+8801700000000',
      trade_license_no: 'DEMO-LICENCE-1',
      created_at: ago(2),
    },
  ];

  const providerDocs: ProviderPendingDoc[] = [
    {
      id: 'demo-doc-1',
      provider_id: 'demo-clinic-1',
      vet_id: null,
      doc_type: 'trade_license',
      file_path: '',
      status: 'pending',
      reviewed_by: null,
      review_note: null,
      created_at: ago(20),
      provider_name_en: 'Demo Pet Clinic',
      provider_name_bn: 'ডেমো পেট ক্লিনিক',
      provider_verification: 'pending',
    },
  ];

  const reports: ContentReportItem[] = (
    [
      [
        'demo-report-1',
        'adoption_listing',
        'scam',
        'open',
        3,
        tx('দত্তকের আগে টাকা চাওয়া হয়েছে।', 'Asked for money before the adoption.'),
        tx('পার্সিয়ান বিড়াল, জরুরি', 'Persian cat, urgent'),
      ],
      [
        'demo-report-2',
        'provider',
        'inaccurate_info',
        'open',
        26,
        tx('ঠিকানা ও সময় ভুল।', 'Wrong address and opening hours.'),
        tx('ডেমো পেট ক্লিনিক', 'Demo Pet Clinic'),
      ],
      [
        'demo-report-3',
        'review',
        'spam',
        'actioned',
        70,
        tx('বিজ্ঞাপন পোস্ট করা হয়েছে।', 'Posted an advertisement.'),
        tx('রিভিউ', 'Review'),
      ],
    ] as const
  ).map(([id, target_type, reason, status, hours, details, target_title]) => ({
    id,
    reporter_id: users[0]!.id,
    reporter_name: users[0]!.full_name,
    reporter_phone: users[0]!.phone,
    target_type,
    target_id: id,
    target_title,
    reason,
    details,
    evidence_urls: [],
    status,
    moderator_id: null,
    moderator_notes: null,
    action_taken: status === 'actioned' ? 'removed' : 'none',
    resolved_at: null,
    created_at: ago(hours),
    updated_at: ago(hours),
  }));

  const refunds: RefundRequestItem[] = (
    [
      [
        'demo-refund-1',
        800,
        'requested',
        6,
        tx('ক্লিনিক অ্যাপয়েন্টমেন্ট বাতিল করেছে।', 'The clinic cancelled the appointment.'),
      ],
      ['demo-refund-2', 1250, 'processed', 90, tx('দুইবার টাকা কাটা হয়েছে।', 'Charged twice.')],
    ] as const
  ).map(([id, amount, refund_status, hours, refund_reason], index) => ({
    id,
    booking_id: null,
    user_id: users[index]!.id,
    amount,
    refund_amount: amount,
    refund_status,
    refund_reason,
    refund_admin_note: null,
    refunded_at: null,
    refund_tran_id: null,
    gateway_tran_id: `DEMO-TXN-${index + 1}`,
    method: 'bkash',
    created_at: ago(hours),
    customer_name: users[index]!.full_name,
    customer_phone: users[index]!.phone,
  }));

  const orders = (
    [
      [1, 'placed', true, 1],
      [2, 'placed', true, 3],
      [3, 'placed', false, 0.4],
      [4, 'confirmed', true, 26],
    ] as const
  ).map(([n, status, isPaid, hours]): AdminOrder => {
    const product = MOCK_SHOP_PRODUCTS[n]!;
    const price = product.sale_price ?? product.price;
    const id = `demo-admin-order-${n}`;
    return {
      id,
      code: `ORD-DEMO1${n}`,
      owner_id: n === 2 ? null : users[n - 1]!.id,
      guest_email: n === 2 ? 'guest@example.com' : null,
      provider_id: 'demo-shop-1',
      shop: { name_bn: 'ডেমো পেট শপ', name_en: 'Demo Pet Shop' },
      shipping_address: tx('বাসা ০, রোড ০, ঢাকা', 'House 0, Road 0, Dhaka'),
      phone: phone(n),
      status,
      subtotal: price,
      delivery_fee: 60,
      total: price + 60,
      payment_method: 'cash',
      payment_status: 'pending',
      advance_amount: 60,
      advance_paid_at: isPaid ? ago(hours) : null,
      receipt_sent_at: status === 'confirmed' ? ago(hours - 1) : null,
      created_at: ago(hours),
      items: [
        { id: `${id}-item`, order_id: id, product_id: product.id, quantity: 1, unit_price: price, product },
      ],
    };
  });

  const payouts = (
    [
      // Together with demoSales() these make up the sample accounts
      ['demo-payout-1', 'shop', 14450, 'pending', 10],
      ['demo-payout-2', 'clinic', 1775, 'pending', 30],
      ['demo-payout-3', 'shop', 15000, 'completed', 120],
      ['demo-payout-4', 'clinic', 1000, 'completed', 200],
    ] as const
  ).map(([id, business, amount, status, hours]) => ({
    id,
    provider_id: `demo-${business}-1`,
    provider_name:
      business === 'shop'
        ? tx('ডেমো পেট শপ', 'Demo Pet Shop')
        : tx('ডা. ডেমো', 'Dr. Demo'),
    amount,
    commission_deducted: 0,
    net_amount: amount,
    currency: 'BDT',
    status,
    payout_method: 'bkash',
    account_details: { accountNumber: '01700-000000' },
    transaction_reference: status === 'completed' ? 'DEMO-REF-1' : null,
    processed_at: null,
    notes: null,
    created_at: ago(hours),
  })) as ProviderPayoutItem[];

  const audit = (
    [
      [
        'ADMIN_ROLE_GRANT',
        'user_roles',
        4,
        { role: 'admin', reason: tx('নতুন সাপোর্ট দলের সদস্য', 'New member of the support team') },
      ],
      ['UPDATE', 'app_settings', 28, { key: 'feature_flags' }],
      ['UPDATE', 'providers', 52, { verification: 'verified' }],
    ] as const
  ).map(([action, table_name, hours, new_data], index) => ({
    id: index + 1,
    actor_id: users[6]!.id,
    actor_name: users[6]!.full_name,
    action,
    table_name,
    record_id: null,
    old_data: null,
    new_data: { ...new_data } as Record<string, string>,
    ip_address: null,
    created_at: ago(hours),
  }));

  return {
    users,
    rescue,
    acceptedRescues,
    verifications: { roleRequests, providerDocs, businesses },
    reports,
    refunds,
    orders,
    payouts,
    audit,
    articles: MOCK_ARTICLES.slice(0, 3).map((article) => ({ ...article })) as Article[],
    content: {
      suggestions: [
        {
          id: 'demo-suggestion-1',
          status: 'draft',
          name: 'Demo Animal Clinic',
          address: 'Road 0, Mirpur, Dhaka',
          phone: phone(9),
        },
      ],
      adoption: [
        {
          id: 'demo-adoption-1',
          status: 'available',
          title_en: 'Friendly kitten',
          title_bn: 'মিশুক বিড়ালছানা',
        },
        { id: 'demo-adoption-2', status: 'draft', title_en: 'Two rabbits', title_bn: 'দুটি খরগোশ' },
      ],
      rescue: [
        { id: 'demo-case-1', status: 'submitted', description: rescue[0]!.description },
        { id: 'demo-case-2', status: 'closed', description: rescue[1]!.description },
      ],
      reviews: [
        {
          id: 'demo-review-1',
          is_hidden: false,
          comment: tx('খুব যত্ন নিয়ে দেখেছেন।', 'Very careful and kind.'),
        },
      ],
      providers: [
        {
          id: 'demo-clinic-1',
          verification: 'pending',
          name_en: 'Demo Pet Clinic',
          name_bn: 'ডেমো পেট ক্লিনিক',
        },
        {
          id: 'demo-shop-1',
          verification: 'verified',
          name_en: 'Demo Pet Shop',
          name_bn: 'ডেমো পেট শপ',
        },
      ],
    } as Record<string, Array<Record<string, unknown> & { id: string }>>,
    settings: [
      { key: 'maintenance_mode', value: DEFAULT_MAINTENANCE as unknown },
      { key: 'feature_flags', value: DEFAULT_FEATURE_FLAGS as unknown },
    ],
  };
}

type DemoState = ReturnType<typeof createState>;
const states: Partial<Record<'bn' | 'en', DemoState>> = {};

/** The sample data in the language of the address. Changes stay until the page is reloaded. */
export function demoState(): DemoState {
  const locale = window.location.pathname.startsWith('/en') ? 'en' : 'bn';
  return (states[locale] ??= createState(locale === 'bn'));
}

export function demoAdminOrders(view: AdminOrderView, page: number): Page<AdminOrder> {
  const shown: Record<AdminOrderView, (order: AdminOrder) => boolean> = {
    waiting: awaitsApproval,
    unpaid: needsAdvance,
    approved: (order) => !['placed', 'cancelled'].includes(order.status),
    all: () => true,
  };
  const found = demoState().orders.filter(shown[view]);
  return toPage(found.slice(page * 20).map((order) => ({ ...order })), 20);
}

/** Changes one row of a sample queue, or removes it when there is nothing left to do. */
export function updateDemoRow<T extends { id: string }>(
  rows: T[],
  id: string,
  change: Partial<T> | null
): void {
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return;
  if (change) rows[index] = { ...rows[index]!, ...change };
  else rows.splice(index, 1);
}

const isHolder = (user: DemoUser) => user.roles.some((r) => /^(admin|superadmin)$/.test(r.role));

function pageOf<T>(rows: T[], params: URLSearchParams): T[] {
  const size = Number(params.get('pageSize')) || 15;
  const start = ((Number(params.get('page')) || 1) - 1) * size;
  return rows.slice(start, start + size);
}

function stats(state: DemoState) {
  return {
    urgentRescues: state.rescue.length,
    pendingVerifications:
      state.verifications.roleRequests.length +
      state.verifications.providerDocs.length +
      state.verifications.businesses.length,
    openReports: state.reports.filter((r) => r.status === 'open').length,
    refundRequests: state.refunds.filter((r) => r.refund_status === 'requested').length,
    pendingPayouts: state.payouts.filter((p) => p.status === 'pending').length,
    totalUsers: state.users.length,
    newUsersToday: 1,
    newUsersWeek: 5,
    activeUsers: 6,
    totalPets: 14,
    totalBookings: 23,
    totalOrders: 11,
    openRescues: 3,
    adoptionListings: state.content.adoption!.length,
  };
}

function overview(state: DemoState) {
  const users_by_role: Record<string, number> = {};
  for (const { role } of state.users.flatMap((user) => user.roles)) {
    users_by_role[role] = (users_by_role[role] ?? 0) + 1;
  }
  return {
    users: state.users.length,
    users_restricted: state.users.filter((user) => user.account_status !== 'active').length,
    users_by_role,
    bookings: 23,
    bookings_month: 9,
    orders: 11,
    orders_month: 4,
    revenue: 184500,
    revenue_month: 42300,
    refunded: 1250,
  };
}

/** Finished work of the two sample businesses. Their totals are added up from these lines. */
function demoSales(accountId: string): Sale[] {
  const isShop = accountId === 'demo-shop-1';
  const amounts = isShop ? [12000, 9000, 10000] : [800, 1200, 1000, 600, 900];
  const products = [
    ['ক্যাট ফুড', 'Cat food'],
    ['ডগ ফুড', 'Dog food'],
    ['ক্যাট লিটার', 'Cat litter'],
  ];
  return amounts.map((amount, n) => {
    // The last two visits of the clinic were paid in cash; a shop's cash orders are not listed
    const online = n < 3 ? amount : 0;
    const kind = isShop ? 'order' : n === 2 ? 'consultation' : 'booking';
    const [name_bn, name_en] = products[n % products.length]!;
    return {
      id: `${accountId}-sale-${n + 1}`,
      kind,
      code: kind === 'consultation' ? null : `DEMO-${isShop ? 'ORD' : 'BK'}-${n + 1}`,
      customer: 'Demo customer',
      happened_at: ago(24 * (n + 1)),
      service_bn: kind === 'booking' ? 'চেম্বারে দেখানো' : null,
      service_en: kind === 'booking' ? 'Clinic visit' : null,
      items: isShop
        ? [{ name_bn: name_bn!, name_en: name_en!, quantity: 2, unit_price: (amount - 60) / 2 }]
        : [],
      delivery_fee: isShop ? 60 : null,
      order_total: isShop ? amount : null,
      amount,
      online,
      cash: amount - online,
      fee: amount * 0.05,
    };
  });
}

function accounts(state: DemoState, params: URLSearchParams) {
  const kind = params.get('kind');
  const rows = [
    {
      id: 'demo-shop-1',
      name_bn: 'ডেমো পেট শপ',
      name_en: 'Demo Pet Shop',
      type: 'pet_shop',
    },
    {
      id: 'demo-clinic-1',
      name_bn: 'ডা. ডেমো',
      name_en: 'Dr. Demo',
      type: 'vet_clinic',
    },
  ]
    .filter(({ type }) => kind === 'all' || (type === 'pet_shop') === (kind === 'shop'))
    .map((row) => {
      const add = (key: 'amount' | 'online' | 'cash' | 'fee') =>
        demoSales(row.id).reduce((total, sale) => total + sale[key], 0);
      const online = add('online');
      const fee = add('fee');
      const paid_out = state.payouts
        .filter((payout) => payout.provider_id === row.id && payout.status === 'completed')
        .reduce((total, payout) => total + payout.net_amount, 0);
      return {
        ...row,
        paid_out,
        sold: add('amount'),
        online,
        cash: add('cash'),
        fee,
        balance: online - fee - paid_out,
      };
    });
  const sum = (key: 'sold' | 'fee' | 'balance') =>
    rows.reduce((total, row) => total + row[key], 0);
  return {
    total: rows.length,
    sold: sum('sold'),
    fee: sum('fee'),
    balance: sum('balance'),
    receivable: 0,
    accounts: rows,
  };
}

/** What the owner of a sample business sees. The admin's sample pages use the same payouts. */
export function demoEarnings(business: 'shop' | 'clinic') {
  const state = demoState();
  const account = accounts(state, new URLSearchParams({ kind: business })).accounts[0]!;
  const payouts = state.payouts.filter((payout) => payout.provider_id === account.id);
  const pendingPayout = payouts
    .filter((payout) => payout.status === 'pending')
    .reduce((total, payout) => total + payout.net_amount, 0);
  const rate = 0.05;
  const { finished, held } =
    business === 'clinic' ? demoConsultEarnings() : { finished: 0, held: 0 };
  const gross = account.online + finished;
  const fee = account.fee + finished * rate;
  const summary: ProviderEarningsSummary = {
    providerId: account.id,
    grossEarnings: gross,
    platformCommission: fee,
    netEarnings: gross - fee,
    paidOut: account.paid_out,
    pendingPayout,
    availableBalance: gross - fee - account.paid_out - pendingPayout,
    heldEarnings: held * (1 - rate),
    commissionRate: rate,
    currency: 'BDT',
  };
  return { summary, payouts };
}

export function requestDemoPayout(
  business: 'shop' | 'clinic',
  amount: number,
  method: ProviderPayoutItem['payout_method'],
  accountNumber: string
): void {
  const { payouts } = demoEarnings(business);
  demoState().payouts.unshift({
    ...payouts[0]!,
    id: `demo-payout-${Date.now()}`,
    amount,
    net_amount: amount,
    status: 'pending',
    payout_method: method,
    account_details: { accountNumber },
    transaction_reference: null,
    processed_at: null,
    created_at: new Date().toISOString(),
  });
}

/** What the admin pages send. Each address uses only some of it. */
interface DemoBody extends Partial<DemoUser> {
  reportId?: string;
  accept?: boolean;
  caseId?: string;
  rescuerId?: string;
  orderId?: string;
  user_id?: string;
  fullName?: string;
  role?: string;
  action?: string;
  type?: string;
  key?: string;
  value?: DemoState['settings'][number]['value'];
  published?: boolean;
  article?: Article;
}

function changeAdmin(state: DemoState, body: DemoBody) {
  if (body.action === 'create') {
    state.users.push({
      id: crypto.randomUUID(),
      full_name: body.fullName ?? '',
      email: body.email ?? '',
      phone: '',
      locale: 'bn',
      account_status: 'active',
      created_at: new Date().toISOString(),
      roles: [{ role: body.role!, status: 'verified' }],
    });
    return;
  }
  const user = state.users.find((entry) => entry.id === body.user_id);
  if (!user) return;
  if (body.action === 'grant') user.roles.push({ role: body.role!, status: 'verified' });
  if (body.action === 'remove') user.roles = user.roles.filter((r) => r.role !== body.role);
  if (body.action === 'suspend') user.account_status = 'suspended';
  if (body.action === 'restore') user.account_status = 'active';
}

function answer(url: URL, method: string, body: DemoBody): unknown {
  const state = demoState();
  const params = url.searchParams;
  const [area, page, id] = url.pathname.replace('/api/', '').split('/');

  if (area === 'admin' && page === 'stats') return stats(state);

  // Only the chosen roles. Further down is the answer for everyone.
  const audience = page === 'announcements' ? readAudience(body.roles) : null;
  if (audience) {
    return { recipients: state.users.filter((user) => isInAudience(audience, user.roles, [])).length };
  }

  if (area === 'admin' && page === 'rescue') {
    const rescuer = state.users[2]!;
    const offer = {
      status: 'offered' as const,
      decline_reason: null,
      created_at: new Date().toISOString(),
      responded_at: null,
      rescuer_name: rescuer.full_name,
      rescuer_phone: rescuer.phone,
    };
    const change = { status: 'assigned' as const, offer, updated_at: offer.created_at };
    if (body.caseId) {
      updateDemoRow(state.acceptedRescues, body.caseId, change);
      return { sent: true };
    }
    const report = state.rescue.find((row) => row.id === body.reportId);
    updateDemoRow(state.rescue, body.reportId!, null);
    if (!report || !body.accept) return { sent: false };
    state.acceptedRescues.unshift({
      ...change,
      id: `demo-case-${report.id}`,
      outcome: null,
      report: { ...report, lat: 23.8, lng: 90.4 },
    });
    return { sent: true };
  }

  if (area === 'admin' && page === 'users') {
    if (method !== 'GET') {
      updateDemoRow(state.users, id!, method === 'DELETE' ? null : body);
      return {};
    }
    const search = (params.get('search') ?? '').trim().toLowerCase();
    const wanted = (key: string) => {
      const value = params.get(key);
      return value && value !== 'all' ? value : null;
    };
    const found = state.users.filter(
      (user) =>
        [user.full_name, user.email, user.phone].some((v) => v.toLowerCase().includes(search)) &&
        (!wanted('status') || user.account_status === wanted('status')) &&
        (!wanted('role') || user.roles.some((r) => r.role === wanted('role')))
    );
    return { users: pageOf(found, params), total: found.length };
  }

  if (area === 'admin' && page === 'content') {
    const type = (body.type ?? params.get('type')) as string;
    const rows = state.content[type] ?? [];
    if (method === 'GET') return { items: pageOf(rows, params), total: rows.length };
    const approved = {
      adoption: 'available',
      rescue: 'under_review',
      providers: 'verified',
      suggestions: 'verified',
    }[type];
    const denied = {
      adoption: 'removed',
      rescue: 'rejected',
      providers: 'rejected',
      suggestions: 'rejected',
    }[type];
    updateDemoRow(
      rows,
      (body.id ?? params.get('id'))!,
      method === 'DELETE'
        ? null
        : type === 'reviews'
          ? { is_hidden: body.action === 'hide' }
          : {
              [type === 'providers' ? 'verification' : 'status']:
                body.action === 'approve' ? approved : denied,
            }
    );
    return {};
  }

  if (area === 'admin' && page === 'articles') {
    const id = (body.id ?? params.get('id'))!;
    if (method === 'GET') {
      return { items: pageOf(state.articles, params), total: state.articles.length };
    }
    if (method === 'DELETE') updateDemoRow(state.articles, id, null);
    else if (method === 'PATCH') {
      const published_at = body.published ? new Date().toISOString() : null;
      updateDemoRow(state.articles, id, { published_at });
    } else if (id) updateDemoRow(state.articles, id, body.article!);
    else {
      const article = { ...body.article!, id: `demo-article-${Date.now()}`, published_at: null };
      state.articles.unshift(article);
    }
    return {};
  }

  if (area === 'admin' && page === 'orders') {
    // A demo sends no email
    return { success: true, email: 'off' };
  }

  if (area === 'admin' && page === 'announcements') return { recipients: state.users.length };

  if (area === 'superadmin' && page === 'overview') return overview(state);

  if (area === 'admin' && page === 'accounts') {
    if (!id) return accounts(state, params);
    const sales = demoSales(id);
    return { sales: pageOf(sales, params), total: sales.length };
  }

  if (area === 'superadmin' && page === 'admins') {
    if (method !== 'GET') changeAdmin(state, body);
    return {
      admins: state.users.filter(isHolder).map((user) => ({
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        active: user.account_status === 'active',
        since: user.created_at,
        roles: user.roles
          .map((r) => r.role)
          .filter((role): role is AdminRole => role === 'admin' || role === 'superadmin'),
      })),
    };
  }

  if (area === 'superadmin' && page === 'audit') {
    const actor = params.get('actor');
    const logs = state.audit.filter(
      (log) =>
        (!actor || actor === 'admins' || log.actor_id === actor) &&
        (!params.get('action') || log.action === params.get('action')) &&
        (!params.get('table') || log.table_name === params.get('table')) &&
        (!params.get('from') || log.created_at.slice(0, 10) >= params.get('from')!) &&
        (!params.get('to') || log.created_at.slice(0, 10) <= params.get('to')!)
    );
    return { logs: pageOf(logs, params), total: logs.length };
  }

  if (area === 'superadmin' && page === 'settings') {
    const row = state.settings.find((setting) => setting.key === body.key);
    if (row) row.value = body.value!;
    return { settings: state.settings, needsMigration: false };
  }
  return null;
}

/** Answers our own admin addresses from the sample data. */
export function demoAdminResponse(input: string, init: RequestInit = {}): Response {
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
  const data = answer(new URL(input, window.location.origin), init.method ?? 'GET', body);
  // A copy, so a page never holds the same objects as the sample data
  return new Response(JSON.stringify(data ?? {}), { status: data === null ? 404 : 200 });
}
