/**
 * Rules behind the doctor, vendor and rescuer dashboards.
 * Who may read what is proven in supabase/tests/doctor_access.sql, vendor_access.sql,
 * rescue_access.sql and rescuer_dashboard.sql.
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  canOpenWorkPage,
  getDashboardAccess,
  pickWorkRole,
  readSignupRoles,
  rolesForWorkPage,
  signinPath,
  signupRolePath,
  type DashboardKey,
} from '../../packages/api/src/auth/dashboards.ts';
import { hoursOverlap, visitTimes } from '../../packages/api/src/booking/scheduleRules.ts';
import {
  canJoinVisitCall,
  canMarkConsultAbsent,
  consultAcceptState,
  consultPayment,
  consultStatusKey,
  isDoctorProviderType,
  newestFirst,
  pickBusiness,
  receivedTotal,
  toPage,
} from '../../packages/api/src/provider/doctorRules.ts';
import { accountMenu } from '../../apps/mobile/features/layout/account-menu.ts';
import { requestRole } from '../../packages/api/src/auth/index.ts';
import { withOfferPreviews } from '../../packages/api/src/rescue/offers.ts';
import { isOpenCase, sortByUrgency } from '../../packages/api/src/rescue/rescuerRules.ts';
import {
  canCancelOrder,
  canMarkCashReceived,
  nextOrderStatus,
  productSearchFilter,
} from '../../packages/api/src/shop/vendorRules.ts';
import { nextJobSteps } from '../../packages/api/src/services/jobs.ts';
import { signUpSchema } from '../../packages/validation/src/auth.ts';
import { ProductInputSchema } from '../../packages/validation/src/shop.ts';

test('Roles chosen at sign up: several are kept, and unknown ones cannot be asked for', () => {
  assert.strictEqual(signupRolePath('consumer'), null);
  assert.strictEqual(signupRolePath('vendor'), '/provider/onboarding');
  assert.strictEqual(signupRolePath('shelter'), '/shelter/onboarding');
  assert.strictEqual(signupRolePath('doctor'), '/onboarding/roles?apply=doctor');
  assert.deepStrictEqual(readSignupRoles('vendor,doctor'), ['doctor', 'vendor']);
  assert.deepStrictEqual(readSignupRoles('admin,superadmin,doctor'), ['doctor']);
  assert.deepStrictEqual(readSignupRoles(null), []);
});

test('After sign in: the page the person came from, or their own dashboard', () => {
  const home = '/bn/dashboard';
  assert.strictEqual(signinPath(null, home), home);
  assert.strictEqual(signinPath('/bn/pets', home), '/bn/pets');
  assert.strictEqual(signinPath('/bn/dashboard/doctor', home), home);
  assert.strictEqual(signinPath('/bn/shelter/dashboard?x=1', '/'), '/');
  assert.strictEqual(signinPath('/bn/notifications', home), home);
});

test('Someone with a clinic and a shop: each page uses its own business', () => {
  const shop = { id: 'shop', type: 'pet_shop' };
  const groomer = { id: 'groomer', type: 'groomer' };
  const clinic = { id: 'clinic', type: 'vet_clinic' };

  assert.strictEqual(pickBusiness([shop, groomer, clinic], 'clinic')?.id, 'clinic');
  assert.strictEqual(pickBusiness([clinic, shop], 'shop')?.id, 'shop');
  assert.strictEqual(pickBusiness([shop, groomer], 'clinic')?.id, 'groomer');
  assert.strictEqual(pickBusiness([shop], 'clinic'), null);
  assert.strictEqual(pickBusiness([clinic], 'shop'), null);
});

test('Someone with several businesses gets the one they chose, but never of the wrong kind', () => {
  const first = { id: 'first', type: 'vet_clinic' };
  const second = { id: 'second', type: 'vet_clinic' };
  const shop = { id: 'shop', type: 'pet_shop' };

  assert.strictEqual(pickBusiness([first, shop, second], 'clinic', 'second')?.id, 'second');
  assert.strictEqual(pickBusiness([first, shop, second], 'clinic', 'shop')?.id, 'first');
  assert.strictEqual(pickBusiness([first, shop, second], 'clinic', 'gone')?.id, 'first');
});

test('Doctor: a call opens 10 minutes before the visit and closes an hour after', () => {
  const start = Date.parse('2026-12-24T10:00:00Z');
  const visit = { type: 'online', status: 'confirmed', startsAt: new Date(start).toISOString() } as const;
  const minutes = (n: number) => start + n * 60_000;

  assert.strictEqual(canJoinVisitCall(visit, minutes(-11)), false);
  assert.strictEqual(canJoinVisitCall(visit, minutes(-10)), true);
  assert.strictEqual(canJoinVisitCall(visit, minutes(60)), true);
  assert.strictEqual(canJoinVisitCall(visit, minutes(61)), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, status: 'pending' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, status: 'cancelled_by_owner' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, type: 'slot' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, startsAt: null }, start), false);
});

test('Doctor: a waiting consultation can be accepted until half an hour after its time', () => {
  const start = Date.parse('2026-12-24T10:00:00Z');
  const consult = { status: 'pending_payment', scheduledAt: new Date(start).toISOString() };
  const minutes = (n: number) => start + n * 60_000;

  assert.strictEqual(consultAcceptState(consult, minutes(-600)), 'open');
  assert.strictEqual(consultAcceptState(consult, minutes(30)), 'open');
  assert.strictEqual(consultAcceptState(consult, minutes(31)), 'closed');
  assert.strictEqual(consultAcceptState({ ...consult, status: 'confirmed' }, start), 'closed');
  assert.strictEqual(consultAcceptState({ ...consult, status: 'cancelled' }, start), 'closed');
});

test('Doctor: an online payment holds a consultation only until its time is over', () => {
  const start = Date.parse('2026-12-24T10:00:00Z');
  const minutes = (n: number) => start + n * 60_000;
  const paying = (until: number) => ({
    status: 'pending_payment',
    scheduledAt: new Date(start).toISOString(),
    onlinePaymentUntil: new Date(minutes(until)).toISOString(),
  });

  assert.strictEqual(consultAcceptState(paying(-60), minutes(-61)), 'paying');
  assert.strictEqual(consultAcceptState(paying(-60), minutes(-60)), 'open', 'an abandoned payment lets go');
  assert.strictEqual(consultAcceptState({ ...paying(-60), onlinePaymentUntil: null }, minutes(-61)), 'open');
  assert.strictEqual(consultAcceptState(paying(30), minutes(29)), 'paying');
  // Started after the call time: the vet can never accept, so nothing is promised
  assert.strictEqual(consultAcceptState(paying(31), minutes(10)), 'closed');
  assert.strictEqual(consultAcceptState({ ...paying(-60), status: 'confirmed' }, minutes(-61)), 'closed');
});

test('Doctor: only businesses run by doctors use the doctor dashboard', () => {
  assert.strictEqual(isDoctorProviderType('freelance_vet'), true);
  assert.strictEqual(isDoctorProviderType('pet_shop'), false);
  assert.strictEqual(isDoctorProviderType(null), false);
});

test('Rescuer request: saved as pending, and never as approved by the person', async () => {
  const sent: unknown[] = [];
  const clientWith = (error: { message: string; code: string } | null) =>
    ({
      from: (table: string) => ({
        insert: async (row: unknown) => {
          sent.push([table, row]);
          return { error };
        },
      }),
    }) as never;

  assert.deepStrictEqual(await requestRole(clientWith(null), 'u1', 'rescuer'), { success: true });
  assert.deepStrictEqual(sent, [
    ['user_roles', { user_id: 'u1', role: 'rescuer', status: 'pending' }],
  ]);
  const again = await requestRole(clientWith({ message: 'duplicate', code: '23505' }), 'u1', 'rescuer');
  assert.strictEqual(again.success, false);
  assert.strictEqual(again.code, '23505');
});

test('Menus: a page shared by two dashboards keeps the menu of the one in use', () => {
  const both = getDashboardAccess(
    [{ role: 'provider', status: 'verified' }],
    ['vet_clinic', 'pet_shop']
  );
  assert.strictEqual(pickWorkRole(['doctor', 'vendor'], both, 'vendor'), 'vendor');
  assert.strictEqual(pickWorkRole(['doctor', 'vendor'], both, 'doctor'), 'doctor');
  // The last dashboard has no menu for this page, but the person still holds another role that does
  assert.strictEqual(pickWorkRole(['doctor', 'vendor'], both, 'consumer'), 'doctor');
  assert.strictEqual(pickWorkRole(['vendor'], both, 'doctor'), 'vendor');
});

test('Menus: visitors, plain providers, shelters and unverified people get no work menu', () => {
  const all = ['doctor', 'vendor', 'rescuer'] as const;
  const none = (roles: { role: string; status: string }[], types: string[] = []) =>
    assert.strictEqual(pickWorkRole([...all], getDashboardAccess(roles, types), 'doctor'), null);
  none([]);
  none([{ role: 'provider', status: 'verified' }]);
  none([{ role: 'provider', status: 'verified' }], ['groomer']);
  none([{ role: 'shelter', status: 'verified' }]);
  none([{ role: 'rescuer', status: 'pending' }]);
  none([{ role: 'vet', status: 'rejected' }]);
});

test('Work pages: only the people they belong to can open them', () => {
  const opens = (path: string, role: string, status: string, types: string[] = []) =>
    canOpenWorkPage(getDashboardAccess([{ role, status }], types), rolesForWorkPage(path)!);

  for (const path of ['/provider/dashboard', '/provider/payouts', '/shelter/dashboard', '/shelter/rescue-queue']) {
    assert.strictEqual(opens(path, 'owner', 'verified'), false, path);
    assert.strictEqual(opens(path, 'rescuer', 'verified'), false, path);
  }
  assert.strictEqual(opens('/provider/bookings', 'vet', 'verified'), true);
  assert.strictEqual(opens('/provider/dashboard', 'provider', 'verified', ['groomer']), true);
  assert.strictEqual(opens('/shelter/dashboard', 'provider', 'verified', ['vet_clinic']), false);
  // A shop is paid through the shared payouts page but has no visits
  assert.strictEqual(opens('/provider/payouts', 'provider', 'verified', ['pet_shop']), true);
  assert.strictEqual(opens('/provider/bookings', 'provider', 'verified', ['pet_shop']), false);
  // Newly registered people may look around, refused ones may not
  assert.strictEqual(opens('/shelter/dashboard', 'shelter', 'pending'), true);
  assert.strictEqual(opens('/provider/schedule', 'provider', 'pending', ['vet_clinic']), true);
  assert.strictEqual(opens('/shelter/dashboard', 'shelter', 'rejected'), false);
  assert.strictEqual(opens('/provider/dashboard', 'provider', 'suspended', ['vet_clinic']), false);
  // Registering, and reviewing applications for your own adoption post, stay open to everyone
  for (const path of ['/provider/onboarding', '/shelter/onboarding', '/adoption/review']) {
    assert.strictEqual(rolesForWorkPage(path), null, path);
  }
});

test('Paging: the extra row only says that another page follows', () => {
  assert.deepStrictEqual(toPage([1, 2, 3], 2), { items: [1, 2], hasMore: true });
  assert.deepStrictEqual(toPage([1, 2], 2), { items: [1, 2], hasMore: false });
});

test('Rescuer: an offer shows its preview, an accepted case its full report', () => {
  const preview = {
    assignment_id: 'offer',
    report_id: 'report-1',
    species: 'dog',
    approx_lat: 23.71,
    approx_lng: 90.41,
  };
  const items = withOfferPreviews(
    [
      { id: 'offer', status: 'offered', rescue_case: { id: 'case-1', report: null } },
      { id: 'mine', status: 'accepted', rescue_case: { id: 'case-2', report: { id: 'report-2', contact_phone: '+8801700000000' } } },
      { id: 'withdrawn', status: 'withdrawn', rescue_case: { id: 'case-3', report: null } },
      { id: 'hidden', status: 'offered', rescue_case: null },
    ],
    [preview]
  );

  assert.deepStrictEqual(items.map((i) => i.assignment.id), ['offer', 'mine']);
  assert.strictEqual(items[0]!.report.id, 'report-1');
  assert.strictEqual(items[0]!.report.contact_phone, null);
  assert.strictEqual(items[0]!.report.lat, 23.71);
  assert.strictEqual(items[1]!.report.contact_phone, '+8801700000000');
});

test('Vendor: an order moves one step at a time and is cancelled only before it is sent', () => {
  assert.strictEqual(nextOrderStatus('placed'), null);
  assert.strictEqual(nextOrderStatus('confirmed'), 'shipped');
  assert.strictEqual(nextOrderStatus('shipped'), 'delivered');
  assert.strictEqual(nextOrderStatus('delivered'), 'returned');
  assert.strictEqual(nextOrderStatus('cancelled'), null);
  assert.strictEqual(nextOrderStatus('returned'), null);
  assert.strictEqual(canCancelOrder('confirmed'), true);
  assert.strictEqual(canCancelOrder('shipped'), false);
});

test('Vendor: only cash that is still owed can be marked as received', () => {
  const order = { status: 'delivered', payment_method: 'cash', payment_status: 'pending' } as const;
  assert.strictEqual(canMarkCashReceived(order), true);
  assert.strictEqual(canMarkCashReceived({ ...order, payment_method: 'bkash' }), false);
  assert.strictEqual(canMarkCashReceived({ ...order, payment_status: 'paid' }), false);
  assert.strictEqual(canMarkCashReceived({ ...order, status: 'cancelled' }), false);
});

test('Vendor: a search cannot add its own filter conditions', () => {
  assert.strictEqual(productSearchFilter('  '), null);
  assert.strictEqual(productSearchFilter('cat food'), 'name_bn.ilike."%cat food%",name_en.ilike."%cat food%"');
  assert.strictEqual(
    productSearchFilter('a",price.eq.1'),
    'name_bn.ilike."%a\\",price.eq.1%",name_en.ilike."%a\\",price.eq.1%"'
  );
  assert.ok(productSearchFilter('50%')!.includes('50\\\\%'));
});

test('Vendor: product details are checked before they are sent', () => {
  const product = {
    name_bn: 'খাবার',
    name_en: 'Food',
    description_bn: null,
    description_en: null,
    category: 'food',
    species: ['dog'],
    price: 99.99,
    sale_price: 80,
    stock: 0,
    images: [],
    requires_prescription: false,
    is_active: true,
  };
  const accepts = (change: object) => ProductInputSchema.safeParse({ ...product, ...change }).success;

  assert.strictEqual(accepts({}), true);
  assert.strictEqual(accepts({ sale_price: null }), true);
  assert.strictEqual(accepts({ sale_price: 99.99 }), false);
  assert.strictEqual(accepts({ price: -1, sale_price: null }), false);
  assert.strictEqual(accepts({ price: NaN, sale_price: null }), false);
  assert.strictEqual(accepts({ stock: -1 }), false);
  assert.strictEqual(accepts({ stock: 1.5 }), false);
  assert.strictEqual(accepts({ name_bn: '  ' }), false);
  assert.strictEqual(accepts({ species: [] }), false);
  assert.strictEqual(accepts({ images: ['javascript:alert(1)'] }), false);
});

test('Rescuer: the most urgent case comes first, then the one waiting longest', () => {
  const item = (id: string, urgency: 'critical' | 'high' | 'medium' | 'low', hour: number) => ({
    id,
    report: { urgency, created_at: `2026-12-24T0${hour}:00:00Z` },
  });
  const items = [item('low', 'low', 1), item('newer', 'high', 5), item('older', 'high', 2), item('critical', 'critical', 9)];

  assert.deepStrictEqual(sortByUrgency(items).map((i) => i.id), ['critical', 'older', 'newer', 'low']);
  assert.strictEqual(items[0]!.id, 'low', 'the given list is left as it was');
});

test('Rescuer: closed, rejected and merged cases need no more work', () => {
  assert.strictEqual(isOpenCase('assigned'), true);
  assert.strictEqual(isOpenCase('rescue_in_progress'), true);
  assert.strictEqual(isOpenCase('closed'), false);
  assert.strictEqual(isOpenCase('rejected'), false);
  assert.strictEqual(isOpenCase('duplicate'), false);
});

test('Sitter and trainer: a job starts on its day, not before, and an ended one has no next step', () => {
  const steps = (status: Parameters<typeof nextJobSteps>[0]['status'], startDate = '2026-01-10') =>
    nextJobSteps({ status, startDate }, '2026-01-10');
  assert.deepStrictEqual(steps('pending'), ['confirmed', 'cancelled']);
  assert.deepStrictEqual(steps('confirmed'), ['in_progress', 'cancelled']);
  assert.deepStrictEqual(steps('confirmed', '2026-01-11'), ['cancelled']);
  assert.deepStrictEqual(steps('in_progress'), ['completed']);
  assert.deepStrictEqual(steps('completed'), []);
  assert.deepStrictEqual(steps('cancelled'), []);
});

test('Doctor: online times follow the hours the doctor set, in Dhaka time', () => {
  const hours = { startTime: '19:00', endTime: '20:10', slotMinutes: 20 };
  // The last ten minutes are too short for a visit
  assert.deepStrictEqual(visitTimes(hours, '2027-01-03'), [
    '2027-01-03T13:00:00.000Z',
    '2027-01-03T13:20:00.000Z',
    '2027-01-03T13:40:00.000Z',
  ]);
  assert.deepStrictEqual(visitTimes({ ...hours, endTime: '19:10' }, '2027-01-03'), []);
});

test('Doctor: hours that touch do not clash, hours that cross do', () => {
  const clinic = { startTime: '09:00', endTime: '18:00' };
  assert.strictEqual(hoursOverlap(clinic, { startTime: '18:00', endTime: '20:00' }), false);
  assert.strictEqual(hoursOverlap(clinic, { startTime: '17:30', endTime: '20:00' }), true);
  assert.strictEqual(hoursOverlap(clinic, { startTime: '', endTime: '20:00' }), false);
});

test('Doctor: only money already received is counted, and the newest payment comes first', () => {
  const consult = { id: 'c', petName: 'Moti', ownerName: 'Nadia', scheduledAt: '2027-01-02T13:00:00+00:00', feeBdt: 500 };
  const owed = consultPayment({ ...consult, paymentStatus: 'pending' });
  const paid = { ...consultPayment({ ...consult, paymentStatus: 'paid' }), at: '2027-01-02T20:00:00+06:00' };
  assert.strictEqual(owed.isPaid, false);
  assert.strictEqual(receivedTotal([owed, paid, { amount: 0.1, isPaid: true }, { amount: 0.2, isPaid: true }]), 500.3);
  assert.deepStrictEqual(newestFirst([owed, paid]), [paid, owed]);
});

test('Doctor: a call nobody came to can be closed from 15 minutes after its time', () => {
  const start = Date.parse('2027-01-02T13:00:00Z');
  const consult = { status: 'confirmed', scheduledAt: new Date(start).toISOString() };
  assert.strictEqual(canMarkConsultAbsent(consult, start + 14 * 60_000), false);
  assert.strictEqual(canMarkConsultAbsent(consult, start + 15 * 60_000), true);
  assert.strictEqual(canMarkConsultAbsent({ ...consult, status: 'in_call' }, start + 3_600_000), false);
  assert.strictEqual(consultStatusKey({ status: 'cancelled', ownerAbsentAt: consult.scheduledAt }), 'absent');
  assert.strictEqual(consultStatusKey({ status: 'cancelled' }), 'cancelled');
});

test('Sign up: the chosen account type is sent, and only known ones', () => {
  const details = {
    fullName: 'Test Person',
    phone: '01712345678',
    email: 'person@example.test',
    password: 'test-only-1',
    confirmPassword: 'test-only-1',
  };
  const read = (accountType?: string) => signUpSchema.safeParse({ ...details, accountType });
  assert.strictEqual(read('doctor').data?.accountType, 'doctor');
  assert.strictEqual(read().success, true);
  assert.strictEqual(read('superadmin').success, false);
});

test('App menu: only pet owners have the pages of a pet owner', () => {
  const routes = (allowed: DashboardKey[]) =>
    accountMenu({ allowed, isVet: false, isWorker: false }).flatMap((group) => group.items.map((item) => item.route));
  assert.ok(routes(['consumer']).includes('/pets'));
  for (const allowed of [[], ['doctor'], ['admin']] as DashboardKey[][]) {
    assert.ok(!routes(allowed).includes('/pets'), allowed.join());
    assert.ok(routes(allowed).includes('/onboarding/roles'), allowed.join());
  }
});
