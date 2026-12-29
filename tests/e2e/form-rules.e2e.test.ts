/** Rules that stop a wrong prescription or weekly schedule from being saved. */

import test from 'node:test';
import assert from 'node:assert';
import { toDhakaDate } from '../../apps/web/lib/booking.ts';
import { dhakaDay } from '../../packages/i18n/src/formatters.ts';
import { isEmptyMedicine, missingFromMedicine } from '../../packages/api/src/health/prescriptionRules.ts';
import { dayProblem } from '../../packages/api/src/booking/scheduleRules.ts';
import { AccountInputSchema } from '../../packages/validation/src/account.ts';
import { EditAdoptionListingSchema } from '../../packages/validation/src/adoption.ts';
import { wrongOpeningDay } from '../../packages/validation/src/clinic-setup.ts';
import { ArticleInputSchema } from '../../packages/validation/src/tips.ts';
import { VetProfileInputSchema } from '../../packages/validation/src/vet.ts';

test('Prescription: a started row needs a medicine and a dosage, an unused row nothing', () => {
  const empty = { medicine: ' ', dosage: '', frequency: '', duration_days: null, instructions: '' };
  assert.strictEqual(isEmptyMedicine(empty), true);
  assert.deepStrictEqual(missingFromMedicine(empty), { medicine: false, dosage: false });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, medicine: 'Cefpet' }), {
    medicine: false,
    dosage: true,
  });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, dosage: '1 tab' }), {
    medicine: true,
    dosage: false,
  });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, duration_days: 7 }), {
    medicine: true,
    dosage: true,
  });
});

test('Schedule: an open day needs real hours, room for a visit and whole numbers', () => {
  const day = {
    weekday: 0,
    startTime: '09:00',
    endTime: '18:00:00',
    mode: 'slot' as const,
    slotMinutes: 20,
    capacity: 1,
  };
  assert.strictEqual(dayProblem(day), null);
  assert.strictEqual(dayProblem({ ...day, startTime: '' }), 'noTimes');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:00' }), 'badTimes');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:05' }), 'tooShort');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:20' }), null);
  for (const capacity of [0, 11, 1.5, NaN]) {
    assert.strictEqual(dayProblem({ ...day, capacity }), 'badCapacity');
  }
  for (const maxSerials of [0, 201, null]) {
    assert.strictEqual(dayProblem({ ...day, mode: 'serial', maxSerials }), 'badSerials');
  }
  assert.strictEqual(dayProblem({ ...day, mode: 'serial', maxSerials: 200 }), null);
});

test('Dates: between midnight and 6 am the date is already the new day in Dhaka', () => {
  const night = new Date('2026-12-24T19:30:00Z');
  assert.strictEqual(toDhakaDate(night), '2026-12-25');
  assert.strictEqual(dhakaDay(0, night), '2026-12-25');
  assert.strictEqual(dhakaDay(1, night), '2026-12-26');
});

test('Doctor profile: online visits need a fee, and numbers stay within the database limits', () => {
  const profile = {
    full_name_bn: null,
    degrees: 'DVM',
    specialization: null,
    experience_years: null,
    consultation_fee: null,
    online_consult: false,
    photo_url: null,
  };
  const wrong = (change: object) =>
    VetProfileInputSchema.safeParse({ ...profile, ...change }).error?.issues.map((i) => i.path[0]) ?? [];
  assert.deepStrictEqual(wrong({}), []);
  assert.deepStrictEqual(wrong({ online_consult: true, consultation_fee: 500 }), []);
  assert.deepStrictEqual(wrong({ online_consult: true }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ online_consult: true, consultation_fee: 0 }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ consultation_fee: NaN }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ experience_years: 71 }), ['experience_years']);
  assert.deepStrictEqual(wrong({ photo_url: 'javascript:alert(1)' }), ['photo_url']);
});

test('Clinic hours: an open day must close after it opens, a closed day needs nothing', () => {
  const day = { id: null, weekday: 3, openTime: '09:00', closeTime: '18:00', isOpen: true };
  assert.strictEqual(wrongOpeningDay([day]), null);
  assert.strictEqual(wrongOpeningDay([day, { ...day, weekday: 4, closeTime: '09:00' }]), 4);
  assert.strictEqual(wrongOpeningDay([{ ...day, openTime: '9' }]), 3);
  assert.strictEqual(wrongOpeningDay([{ ...day, closeTime: '', isOpen: false }]), null);
});

test('Account: a typed number is stored with +880, and a wrong one is refused', () => {
  const account = {
    full_name: 'Nadia',
    phone: '01712345678',
    district_id: null,
    sms_opt_in: false,
    avatar_url: null,
  };
  assert.strictEqual(AccountInputSchema.parse(account).phone, '+8801712345678');
  assert.strictEqual(AccountInputSchema.parse({ ...account, phone: null }).phone, null);
  assert.ok(!AccountInputSchema.safeParse({ ...account, phone: '' }).success);
  assert.ok(!AccountInputSchema.safeParse({ ...account, full_name: ' ' }).success);
});

test('Adoption post: one title in either language is enough', () => {
  const post = {
    title_bn: 'বিড়াল',
    title_en: null,
    description_bn: null,
    description_en: null,
    age_months: null,
    district_id: 1,
    is_vaccinated: false,
    is_neutered: false,
    photos: [],
  };
  assert.ok(EditAdoptionListingSchema.safeParse(post).success);
  assert.ok(!EditAdoptionListingSchema.safeParse({ ...post, title_bn: null }).success);
});

test('Article: the web address is plain and the cover is a safe link', () => {
  const article = {
    slug: 'cat-diet-2',
    title_bn: 'ক',
    title_en: 'A',
    excerpt_bn: null,
    excerpt_en: null,
    body_bn: 'ক',
    body_en: 'A',
    category: 'diet',
    read_time_minutes: 3,
    cover_url: null,
    is_featured: false,
  };
  assert.ok(ArticleInputSchema.safeParse(article).success);
  assert.ok(!ArticleInputSchema.safeParse({ ...article, slug: 'Cat Diet' }).success);
  assert.ok(!ArticleInputSchema.safeParse({ ...article, category: 'all' }).success);
  assert.ok(!ArticleInputSchema.safeParse({ ...article, cover_url: 'http://x.test/a.jpg' }).success);
});
