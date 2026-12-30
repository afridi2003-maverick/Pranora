/**
 * Sample data for the doctor, pet shop and rescuer demos. It lives in this browser tab only: a demo
 * has no access token, so nothing here can reach the server or the database.
 */
import {
  LOW_STOCK_AT,
  MOCK_SHOP_PRODUCTS,
  isOpenCase,
  sortByUrgency,
  type ActiveRescueCase,
  type AnimalReportRow,
  type AvailabilityException,
  type BookingDetails,
  type ClinicDoctor,
  type DigitalPrescriptionInput,
  type DoctorOnlineConsult,
  type DoctorPatient,
  type DoctorVisit,
  type DoctorVisitQuery,
  type DoctorWorkplace,
  type MedicalRecordRow,
  type MyShop,
  type MyVetProfile,
  type Page,
  type PrescribingVet,
  type PrescriptionVisit,
  type ProviderDashboardStats,
  type ProviderEarningsSummary,
  type ProviderLocationRow,
  type ProviderPayoutItem,
  type ProviderRow,
  type RescueAssignmentRow,
  type RescueAssignmentWithReport,
  type RescueCaseRow,
  type RescueCaseUpdateRow,
  type RescueCaseWithReport,
  type RescuerProfileRow,
  type RescuerTotals,
  type ScheduleRule,
  type SerialQueueItem,
  type ShopOverview,
  type ShopProductQuery,
} from '@pranora/api';
import type { RescueOutcome, RescueStatus, SpeciesType } from '@pranora/types';
import type { OrderStatus, Product, ProductInput, ShopOrder } from '@pranora/validation';
import type { ClinicSetupData } from '../features/dashboard-doctor/ClinicSetup';
import { toDhakaDate } from './booking';
import { updateDemoRow } from './demoAdmin';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const phone = (n: number) => `+880170000000${n}`;

/** A time of day in Dhaka, some days from now. */
const at = (days: number, time: string) =>
  new Date(
    `${toDhakaDate(new Date(Date.now() + days * 24 * HOUR))}T${time}:00+06:00`
  ).toISOString();

export type DemoBooking = BookingDetails & DoctorVisit & { species: SpeciesType };

interface DemoCase {
  /** The same as the case's id, so a row can be changed by it. */
  id: string;
  assignment: RescueAssignmentRow;
  rescueCase: RescueCaseRow;
  report: AnimalReportRow;
  updates: (RescueCaseUpdateRow & {
    author_name?: string;
    author_role?: string;
  })[];
}

const LOCATION_ID = 'demo-location';
const PROVIDER_ID = 'demo-provider-1';
const VET_ID = 'demo-vet';
const RESCUER_ID = 'demo-rescuer-pranora';

function createState(bn: boolean) {
  const tx = (bangla: string, english: string) => (bn ? bangla : english);
  const since = ago(24 * 200);

  // ── Doctor and clinic ──
  const booking = (
    n: number,
    [petName, species, ownerName]: [string, SpeciesType, string],
    startsAt: string,
    rest: Partial<DemoBooking>
  ): DemoBooking => ({
    id: `demo-booking-${n}`,
    code: `PRN-DEMO0${n}`,
    ownerId: `demo-owner-${n}`,
    ownerName,
    petId: `demo-pet-${n}`,
    petName,
    species,
    locationId: LOCATION_ID,
    vetId: VET_ID,
    providerServiceId: 'demo-service',
    serviceNameEn: 'Checkup',
    serviceNameBn: 'চেকআপ',
    type: 'slot',
    status: 'confirmed',
    startsAt,
    endsAt: null,
    serialNo: null,
    addressId: null,
    problemNote: null,
    attachments: [],
    price: 500,
    paymentMethod: 'cash',
    paymentStatus: 'pending',
    cancelReason: null,
    createdAt: ago(n * 5),
    updatedAt: ago(n * 5),
    ...rest,
  });

  const moti: [string, SpeciesType, string] = [
    tx('মতি', 'Moti'),
    'cat',
    tx('নাদিয়া ইসলাম', 'Nadia Islam'),
  ];
  const tiger: [string, SpeciesType, string] = [
    tx('টাইগার', 'Tiger'),
    'dog',
    tx('রাফি আহমেদ', 'Rafi Ahmed'),
  ];
  const mimi: [string, SpeciesType, string] = [
    tx('মিমি', 'Mimi'),
    'cat',
    tx('সুমনা হক', 'Sumona Haque'),
  ];
  const rocky: [string, SpeciesType, string] = [
    tx('রকি', 'Rocky'),
    'dog',
    tx('তানভীর হাসান', 'Tanvir Hasan'),
  ];
  const lali: [string, SpeciesType, string] = [
    tx('লালি', 'Lali'),
    'cat',
    tx('ফারিহা নূর', 'Fariha Noor'),
  ];
  const bilu: [string, SpeciesType, string] = [
    tx('বিলু', 'Bilu'),
    'cat',
    tx('আরিফ হোসেন', 'Arif Hossain'),
  ];

  const bookings: DemoBooking[] = [
    booking(1, rocky, at(1, '11:00'), {
      status: 'pending',
      problemNote: tx('দুই দিন ধরে কান চুলকাচ্ছে।', 'Scratching its ear for two days.'),
    }),
    booking(2, lali, at(2, '16:30'), {
      status: 'pending',
      serviceNameEn: 'Vaccination',
      serviceNameBn: 'টিকা',
      price: 800,
    }),
    booking(3, bilu, at(0, '09:30'), {
      type: 'serial',
      serialNo: 6,
      status: 'completed',
      paymentStatus: 'paid',
    }),
    booking(4, moti, at(0, '10:00'), {
      type: 'serial',
      serialNo: 7,
      status: 'in_progress',
      problemNote: tx('গতকাল থেকে খাচ্ছে না।', 'Not eating since yesterday.'),
    }),
    booking(5, tiger, at(0, '10:30'), { type: 'serial', serialNo: 8 }),
    booking(6, mimi, at(0, '17:00'), {
      serviceNameEn: 'Dental check',
      serviceNameBn: 'দাঁতের পরীক্ষা',
      price: 700,
    }),
    booking(7, bilu, new Date(Date.now() + 5 * 60_000).toISOString(), {
      type: 'online',
      serviceNameEn: 'Video visit',
      serviceNameBn: 'ভিডিও ভিজিট',
      paymentMethod: 'bkash',
      paymentStatus: 'paid',
      price: 400,
    }),
    booking(8, mimi, at(-3, '12:00'), {
      status: 'completed',
      paymentStatus: 'paid',
    }),
  ];

  const consults: DoctorOnlineConsult[] = [
    {
      id: 'demo-consult-0',
      petName: tx('মতি', 'Moti'),
      callMode: 'video',
      complaint: tx('কান চুলকাচ্ছে', 'Itchy ears'),
      scheduledAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      feeBdt: 500,
      paymentStatus: 'pending',
      status: 'confirmed',
    },
    {
      id: 'demo-consult-1',
      petName: tx('সোনা', 'Sona'),
      callMode: 'video',
      complaint: tx('গতকাল থেকে খাচ্ছে না', 'Not eating since yesterday'),
      scheduledAt: at(1, '18:00'),
      feeBdt: 500,
      paymentStatus: 'pending',
      status: 'pending_payment',
    },
    {
      id: 'demo-consult-2',
      petName: tx('পুষি', 'Pushi'),
      callMode: 'audio',
      complaint: tx('টিকার পর একটু দুর্বল', 'A little weak after a vaccine'),
      scheduledAt: at(-2, '19:00'),
      feeBdt: 500,
      paymentStatus: 'paid',
      status: 'completed',
    },
  ];

  const workplace: DoctorWorkplace = {
    vetId: VET_ID,
    ownedProviderId: PROVIDER_ID,
    locationId: LOCATION_ID,
    nameEn: 'Demo Pet Clinic',
    nameBn: 'ডেমো পেট ক্লিনিক',
  };

  const vet: PrescribingVet = {
    vetId: VET_ID,
    nameBn: 'ডা. সামিয়া করিম',
    nameEn: 'Dr. Samia Karim',
    degrees: 'DVM',
    bvcRegNo: 'BVC-0000',
  };

  const vetProfile: MyVetProfile = {
    id: VET_ID,
    nameEn: vet.nameEn,
    nameBn: vet.nameBn,
    bvcRegNo: vet.bvcRegNo,
    degrees: vet.degrees,
    specialization: tx('ছোট প্রাণী', 'Small animals'),
    experienceYears: 6,
    photoUrl: null,
    consultationFee: 500,
    onlineConsult: true,
  };

  const doctors: ClinicDoctor[] = [
    {
      id: VET_ID,
      nameEn: vetProfile.nameEn,
      nameBn: vetProfile.nameBn,
      bvcRegNo: vetProfile.bvcRegNo,
      specialization: vetProfile.specialization,
    },
  ];

  const setup: ClinicSetupData = {
    locationId: LOCATION_ID,
    contact: {
      phone: phone(1),
      address_en: 'House 0, Road 0, Dhanmondi, Dhaka',
      address_bn: 'বাসা ০, রোড ০, ধানমন্ডি, ঢাকা',
      is_24h: false,
      has_emergency: true,
      offers_home_visit: false,
    },
    periods: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      id: `demo-hours-${weekday}`,
      weekday,
      openTime: '09:00',
      closeTime: '18:00',
      isOpen: weekday !== 5,
    })),
    services: [
      {
        serviceId: 1,
        nameEn: 'Checkup',
        nameBn: 'চেকআপ',
        price: 500,
        durationMin: 20,
        isActive: true,
      },
    ],
    catalogue: [
      { id: 1, name_en: 'Checkup', name_bn: 'চেকআপ' },
      { id: 2, name_en: 'Vaccination', name_bn: 'টিকা' },
    ],
  };

  const clinic: { profile: ProviderRow; location: ProviderLocationRow } = {
    profile: {
      id: PROVIDER_ID,
      owner_user_id: 'demo-doctor-pranora',
      type: 'vet_clinic',
      name_en: workplace.nameEn,
      name_bn: workplace.nameBn,
      description_en: null,
      description_bn: null,
      logo_url: null,
      phone: phone(1),
      whatsapp: null,
      email: null,
      website: null,
      trade_license_no: null,
      is_government: false,
      verification: 'verified',
      rating_avg: 4.8,
      rating_count: 32,
      created_at: since,
      updated_at: since,
    },
    location: {
      id: LOCATION_ID,
      provider_id: PROVIDER_ID,
      name_en: workplace.nameEn,
      name_bn: workplace.nameBn,
      address_en: 'House 0, Road 0, Dhanmondi, Dhaka',
      address_bn: 'বাসা ০, রোড ০, ধানমন্ডি, ঢাকা',
      upazila_id: 1,
      phone: phone(1),
      is_24h: false,
      has_emergency: true,
      offers_home_visit: false,
      home_visit_radius_km: null,
      species_treated: ['cat', 'dog'],
      photos: [],
      cancel_cutoff_hours: 2,
      is_active: true,
      created_at: since,
      updated_at: since,
    },
  };

  const rules: ScheduleRule[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    startTime: '09:00',
    endTime: '18:00',
    mode: weekday === 4 ? 'serial' : 'slot',
    slotMinutes: 20,
    capacity: 1,
    maxSerials: weekday === 4 ? 40 : null,
    locationId: LOCATION_ID,
    isActive: weekday !== 5,
  }));

  const exceptions: AvailabilityException[] = [
    {
      id: 'demo-holiday-1',
      locationId: LOCATION_ID,
      date: toDhakaDate(new Date(Date.now() + 10 * 24 * HOUR)),
      isClosed: true,
      note: tx('ক্লিনিক সংস্কার', 'Clinic repairs'),
    },
  ];

  const records: MedicalRecordRow[] = [
    {
      id: 'demo-record-1',
      pet_id: 'demo-pet-4',
      booking_id: null,
      rescue_case_id: null,
      vet_id: VET_ID,
      visit_date: at(-40, '12:00').slice(0, 10),
      findings: tx('হালকা জ্বর ছিল', 'Mild fever'),
      diagnosis: tx('পেটের সমস্যা', 'Upset stomach'),
      treatment: tx('নরম খাবার আর প্রচুর পানি', 'Soft food and plenty of water'),
      notes: null,
      attachments: [],
      created_by: 'demo-doctor-pranora',
      created_at: ago(24 * 40),
      vet: { id: VET_ID, name_en: vet.nameEn, name_bn: vet.nameBn },
      prescriptions: [],
    },
  ];

  // ── Earnings ──
  const earnings: ProviderEarningsSummary = {
    providerId: PROVIDER_ID,
    grossEarnings: 45000,
    platformCommission: 2250,
    netEarnings: 42750,
    paidOut: 25000,
    pendingPayout: 5000,
    availableBalance: 12750,
    commissionRate: 0.05,
    currency: 'BDT',
  };
  const payout = (
    n: number,
    amount: number,
    hours: number,
    rest: Partial<ProviderPayoutItem>
  ): ProviderPayoutItem => ({
    id: `demo-payout-${n}`,
    provider_id: PROVIDER_ID,
    amount,
    commission_deducted: 0,
    net_amount: amount,
    currency: 'BDT',
    status: 'completed',
    payout_method: 'bkash',
    account_details: { accountNumber: phone(2) },
    transaction_reference: null,
    processed_at: null,
    notes: null,
    created_at: ago(hours),
    ...rest,
  });
  const payouts = [
    payout(1, 5000, 20, { status: 'pending' }),
    payout(2, 25000, 24 * 8, {
      transaction_reference: 'DEMO-0002',
      processed_at: ago(24 * 7),
    }),
  ];

  // ── Pet shop ──
  const shop: MyShop = {
    id: MOCK_SHOP_PRODUCTS[0]!.provider_id,
    nameEn: 'Demo Pet Shop',
    nameBn: 'ডেমো পেট শপ',
    isVerified: true,
  };
  const products: Product[] = MOCK_SHOP_PRODUCTS.slice(0, 6).map((product, index) => ({
    ...product,
    provider_id: shop.id,
    stock: index === 1 ? 3 : product.stock,
    is_active: index !== 3,
  }));
  const order = (
    n: number,
    productIndex: number,
    hours: number,
    rest: Partial<ShopOrder>
  ): ShopOrder => {
    const product = products[productIndex]!;
    const unitPrice = product.sale_price ?? product.price;
    const id = `demo-order-${n}`;
    return {
      id,
      code: `ORD-DEMO0${n}`,
      owner_id: `demo-customer-${n}`,
      provider_id: shop.id,
      shipping_address: tx('বাসা ০, রোড ০, ঢাকা', 'House 0, Road 0, Dhaka'),
      phone: phone(n),
      status: 'placed',
      subtotal: unitPrice,
      delivery_fee: 60,
      total: unitPrice + 60,
      payment_method: 'cash',
      payment_status: 'pending',
      advance_amount: 60,
      advance_paid_at: ago(hours),
      created_at: ago(hours),
      items: [
        {
          id: `${id}-item`,
          order_id: id,
          product_id: product.id,
          quantity: 1,
          unit_price: unitPrice,
          product,
        },
      ],
      ...rest,
    };
  };
  const orders = [
    order(1, 0, 0.5, {
      advance_paid_at: null,
      notes: tx('বিকেলের পর পাঠাবেন', 'Please send after the afternoon'),
    }),
    order(2, 1, 0.8, {}),
    order(3, 2, 20, {
      status: 'confirmed',
      payment_method: 'bkash',
      payment_status: 'paid',
      advance_paid_at: null,
    }),
    order(4, 4, 50, { status: 'shipped' }),
    order(5, 5, 90, { status: 'delivered', payment_status: 'paid' }),
  ];

  // ── Rescuer ──
  const rescue = (
    n: number,
    status: 'offered' | 'accepted',
    report: Pick<AnimalReportRow, 'kind' | 'species' | 'urgency' | 'description' | 'area_text'>,
    closed?: { outcome: RescueOutcome; hours: number }
  ): DemoCase => {
    const id = `demo-case-${n}`;
    const caseStatus: RescueStatus = closed
      ? 'closed'
      : status === 'offered'
        ? 'assigned'
        : 'rescue_in_progress';
    const created = ago(closed ? closed.hours + 6 : n);
    const updated = ago(closed ? closed.hours : n / 2);
    return {
      id,
      assignment: {
        id: `demo-assignment-${n}`,
        case_id: id,
        rescuer_id: RESCUER_ID,
        assigned_by: 'demo-admin-pranora',
        status,
        decline_reason: null,
        responded_at: status === 'offered' ? null : updated,
        created_at: created,
      },
      rescueCase: {
        id,
        report_id: `demo-report-${n}`,
        status: caseStatus,
        shelter_id: null,
        assigned_rescuer_id: status === 'offered' ? null : RESCUER_ID,
        pet_id: null,
        outcome: closed?.outcome ?? null,
        outcome_note: null,
        closed_at: closed ? updated : null,
        created_at: created,
        updated_at: updated,
      },
      report: {
        id: `demo-report-${n}`,
        reporter_id: `demo-reporter-${n}`,
        pet_id: null,
        last_seen_at: created,
        contact_phone: phone(n),
        photos: [],
        location: null,
        upazila_id: null,
        district_id: null,
        status: caseStatus,
        duplicate_of: null,
        reviewed_by: null,
        reviewed_at: null,
        escalated_at: null,
        created_at: created,
        updated_at: updated,
        ...report,
      },
      updates:
        status === 'offered'
          ? []
          : [
              {
                id: `demo-update-${n}`,
                case_id: id,
                author_id: RESCUER_ID,
                author_name: tx('ডেমো উদ্ধারকারী', 'Demo rescuer'),
                author_role: 'rescuer',
                status: 'rescue_in_progress',
                note: tx('ঘটনাস্থলে রওনা হয়েছি।', 'On my way to the place.'),
                photos: [],
                created_at: updated,
              },
            ],
    };
  };

  const cases: DemoCase[] = [
    rescue(1, 'accepted', {
      kind: 'injured',
      species: 'dog',
      urgency: 'critical',
      description: tx(
        'রাস্তার পাশে আহত কুকুর, হাঁটতে পারছে না।',
        'Injured dog by the road, unable to walk.'
      ),
      area_text: tx('মিরপুর ১০, ঢাকা', 'Mirpur 10, Dhaka'),
    }),
    rescue(2, 'offered', {
      kind: 'abandoned',
      species: 'cat',
      urgency: 'high',
      description: tx('একটি বাক্সে তিনটি বিড়ালছানা।', 'Three kittens in a box.'),
      area_text: tx('ধানমন্ডি ২৭, ঢাকা', 'Dhanmondi 27, Dhaka'),
    }),
    rescue(3, 'offered', {
      kind: 'injured',
      species: 'bird',
      urgency: 'medium',
      description: tx('ডানায় আঘাত পাওয়া টিয়া।', 'A parakeet with a hurt wing.'),
      area_text: tx('মোহাম্মদপুর, ঢাকা', 'Mohammadpur, Dhaka'),
    }),
    rescue(4, 'accepted', {
      kind: 'found',
      species: 'dog',
      urgency: 'medium',
      description: tx('গলায় বেল্ট আছে, মালিক খুঁজছি।', 'Wears a collar, looking for the owner.'),
      area_text: tx('উত্তরা সেক্টর ৭, ঢাকা', 'Uttara Sector 7, Dhaka'),
    }),
    rescue(
      5,
      'accepted',
      {
        kind: 'injured',
        species: 'cat',
        urgency: 'high',
        description: tx('পায়ে আঘাত ছিল।', 'Had a hurt leg.'),
        area_text: tx('বনানী, ঢাকা', 'Banani, Dhaka'),
      },
      { outcome: 'treated', hours: 72 }
    ),
  ];

  const rescuer: RescuerProfileRow = {
    user_id: RESCUER_ID,
    base_location: 'saved',
    district_id: null,
    radius_km: 10,
    species: ['dog', 'cat'],
    is_available: true,
    updated_at: since,
  };

  return {
    bn,
    bookings,
    consults,
    workplace,
    vet,
    vetProfile,
    doctors,
    setup,
    clinic,
    rules,
    exceptions,
    records,
    earnings,
    payouts,
    shop,
    products,
    orders,
    cases,
    rescuer,
  };
}

type DemoWork = ReturnType<typeof createState>;

const states: { bn?: DemoWork; en?: DemoWork } = {};

/** Changes stay until the page is reloaded, also after opening another page. */
export function demoWork(): DemoWork {
  const locale = window.location.pathname.startsWith('/en') ? 'en' : 'bn';
  return (states[locale] ??= createState(locale === 'bn'));
}

function pageOf<T>(rows: T[], page = 0, pageSize = 20): Page<T> {
  const start = page * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    hasMore: rows.length > start + pageSize,
  };
}

// ── Doctor and clinic ──

export function demoVisits({
  statuses,
  types,
  from,
  to,
  page,
  pageSize,
}: DoctorVisitQuery): Page<DoctorVisit> {
  const rows = demoWork()
    .bookings.filter(
      (row) =>
        (!statuses || statuses.includes(row.status)) &&
        (!types || types.includes(row.type)) &&
        (!from || (row.startsAt ?? '') >= from) &&
        (!to || (row.startsAt ?? '') < to)
    )
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
  return pageOf(rows, page, pageSize);
}

export function changeDemoBooking(id: string, change: Partial<DemoBooking>): void {
  updateDemoRow(demoWork().bookings, id, change);
}

export function acceptDemoConsult(id: string): void {
  updateDemoRow(demoWork().consults, id, { status: 'confirmed' });
}

export function demoPatient(petId: string): DoctorPatient | null {
  const { bookings, records } = demoWork();
  const visit = bookings.find((row) => row.petId === petId);
  if (!visit) return null;
  return {
    id: petId,
    name: visit.petName ?? '',
    species: visit.species,
    gender: 'male',
    dateOfBirth: '2023-05-10',
    weightKg: visit.species === 'dog' ? 14.5 : 4.2,
    allergies: null,
    records: records.filter((record) => record.pet_id === petId),
    vaccinations: [],
  };
}

export function demoPrescribing(): {
  vet: PrescribingVet;
  visits: PrescriptionVisit[];
} {
  const { bookings, vet, clinic, bn } = demoWork();
  return {
    vet,
    visits: bookings
      .filter((row) => ['confirmed', 'in_progress', 'completed'].includes(row.status))
      .map((row) => ({
        bookingId: row.id,
        bookingCode: row.code,
        petId: row.petId!,
        petName: row.petName ?? '',
        species: row.species,
        ownerName: row.ownerName ?? '',
        clinicName: (bn ? clinic.location.name_bn : null) ?? clinic.location.name_en,
        clinicPhone: clinic.location.phone ?? '',
      })),
  };
}

/** Adds the prescription to the patient's history. */
export function addDemoPrescription(input: DigitalPrescriptionInput): void {
  const { records, vet } = demoWork();
  const id = `demo-record-${Date.now()}`;
  records.unshift({
    id,
    pet_id: input.petId,
    booking_id: input.bookingId ?? null,
    rescue_case_id: null,
    vet_id: VET_ID,
    visit_date: input.visitDate ?? toDhakaDate(new Date()),
    findings: input.findings || null,
    diagnosis: input.diagnosis,
    treatment: null,
    notes: input.advice || null,
    attachments: [],
    created_by: 'demo-doctor-pranora',
    created_at: new Date().toISOString(),
    vet: { id: VET_ID, name_en: vet.nameEn, name_bn: vet.nameBn },
    prescriptions: input.medicines.map((medicine, index) => ({
      id: `${id}-${index}`,
      medical_record_id: id,
      medicine: medicine.medicine,
      dosage: medicine.dosage ?? null,
      frequency: medicine.frequency ?? null,
      duration_days: medicine.duration_days ?? null,
      instructions: medicine.instructions ?? null,
    })),
  });
}

/** The clinic's bookings today, with the same numbers the database would work out. */
export function demoClinicDay(): {
  profile: ProviderRow;
  location: ProviderLocationRow;
  stats: ProviderDashboardStats;
  serials: SerialQueueItem[];
  bookings: DemoBooking[];
} {
  const { bookings, clinic } = demoWork();
  const day = toDhakaDate(new Date());
  const today = bookings
    .filter((row) => row.startsAt && toDhakaDate(new Date(row.startsAt)) === day)
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!));
  const serials = today.filter(
    (row) =>
      row.type === 'serial' &&
      ['pending', 'confirmed', 'in_progress', 'completed'].includes(row.status)
  );
  const count = (test: (row: DemoBooking) => boolean) => today.filter(test).length;
  return {
    ...clinic,
    bookings: today,
    stats: {
      todayAppointmentsCount: count((row) => row.type === 'slot'),
      activeSerialsCount: serials.filter((row) => row.status !== 'completed').length,
      currentServingSerial:
        serials.find((row) => row.status === 'in_progress')?.serialNo ?? undefined,
      pendingRequestsCount: count((row) => row.status === 'pending'),
      completedTodayCount: count((row) => row.status === 'completed'),
      todayRevenue: today
        .filter((row) => row.paymentStatus === 'paid')
        .reduce((sum, row) => sum + (row.price ?? 0), 0),
    },
    serials: serials.map((row) => ({
      serialNo: row.serialNo!,
      bookingId: row.id,
      code: row.code,
      patientName: row.petName ?? '',
      species: row.species,
      status:
        row.status === 'in_progress'
          ? 'serving'
          : row.status === 'completed'
            ? 'completed'
            : 'waiting',
    })),
  };
}

// ── Earnings ──

export function requestDemoPayout(
  amount: number,
  method: ProviderPayoutItem['payout_method'],
  accountNumber: string
): void {
  const { earnings, payouts } = demoWork();
  earnings.availableBalance -= amount;
  earnings.pendingPayout += amount;
  payouts.unshift({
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

// ── Pet shop ──

export function demoShopOverview(): ShopOverview {
  const { orders, products } = demoWork();
  return {
    newOrders: orders.filter((row) => row.status === 'placed').length,
    lowStock: products.filter((row) => row.is_active && row.stock <= LOW_STOCK_AT).length,
    monthEarnings: 8280,
  };
}

export function demoProducts({
  search = '',
  show = 'all',
  page,
  pageSize,
}: ShopProductQuery = {}): Page<Product> {
  const text = search.trim().toLowerCase();
  const rows = demoWork().products.filter(
    (row) =>
      `${row.name_bn} ${row.name_en}`.toLowerCase().includes(text) &&
      (show !== 'hidden' || !row.is_active) &&
      (show !== 'onSale' || row.is_active) &&
      (show !== 'lowStock' || (row.is_active && row.stock <= LOW_STOCK_AT))
  );
  return pageOf(rows, page, pageSize);
}

export function saveDemoProduct(input: ProductInput, id?: string): void {
  const { products, shop } = demoWork();
  if (id) updateDemoRow(products, id, input);
  else
    products.unshift({
      ...input,
      id: crypto.randomUUID(),
      provider_id: shop.id,
    });
}

export function setDemoProductOnSale(id: string, onSale: boolean): void {
  updateDemoRow(demoWork().products, id, { is_active: onSale });
}

export function demoOrders(
  status: OrderStatus | undefined,
  page = 0,
  pageSize = 20
): Page<ShopOrder> {
  return pageOf(
    demoWork().orders.filter((row) => !status || row.status === status),
    page,
    pageSize
  );
}

/** Cancelling puts the products back in stock, as the database does. */
export function changeDemoOrder(id: string, change: Partial<ShopOrder>): void {
  const { orders, products } = demoWork();
  updateDemoRow(orders, id, change);
  if (change.status !== 'cancelled') return;
  for (const item of orders.find((row) => row.id === id)?.items ?? []) {
    const product = products.find((row) => row.id === item.product_id);
    if (product)
      updateDemoRow(products, product.id, {
        stock: product.stock + item.quantity,
      });
  }
}

// ── Rescuer ──

const acceptedCases = () => demoWork().cases.filter((row) => row.assignment.status === 'accepted');

/** As in real use, an offer comes without the reporter's phone number. */
export function demoOffers(): RescueAssignmentWithReport[] {
  return sortByUrgency(
    demoWork()
      .cases.filter((row) => row.assignment.status === 'offered')
      .map((row) => ({
        ...row,
        report: { ...row.report, contact_phone: null },
      }))
  );
}

export function demoActiveCases(): ActiveRescueCase[] {
  return sortByUrgency(
    acceptedCases()
      .filter((row) => isOpenCase(row.rescueCase.status))
      .map(({ rescueCase, report, updates }) => ({
        rescueCase,
        report,
        lastUpdate: updates.at(-1) ?? null,
      }))
  );
}

export function demoFinishedCases(page = 0): Page<RescueCaseWithReport> {
  return pageOf(
    acceptedCases().filter((row) => !isOpenCase(row.rescueCase.status)),
    page,
    10
  );
}

export function demoRescuerTotals(): RescuerTotals {
  return {
    active: demoActiveCases().length,
    finished: demoFinishedCases().items.length,
    declined: demoWork().cases.filter((row) => row.assignment.status === 'declined').length,
  };
}

/** A case this rescuer has accepted, with its history. */
export function demoCase(id: string): Pick<DemoCase, 'rescueCase' | 'report' | 'updates'> | null {
  return acceptedCases().find((row) => row.id === id) ?? null;
}

function changeCase(id: string, change: Partial<RescueCaseRow>): DemoCase | undefined {
  const { cases } = demoWork();
  const row = cases.find((entry) => entry.id === id);
  if (!row) return undefined;
  updateDemoRow(cases, id, {
    rescueCase: {
      ...row.rescueCase,
      ...change,
      updated_at: new Date().toISOString(),
    },
    report: change.status ? { ...row.report, status: change.status } : row.report,
  });
  return cases.find((entry) => entry.id === id);
}

export function answerDemoOffer(assignmentId: string, accept: boolean, reason?: string): void {
  const { cases } = demoWork();
  const row = cases.find((entry) => entry.assignment.id === assignmentId);
  if (!row) return;
  const changed = changeCase(
    row.id,
    accept
      ? { status: 'rescue_in_progress', assigned_rescuer_id: RESCUER_ID }
      : { status: 'under_review' }
  )!;
  updateDemoRow(cases, row.id, {
    assignment: {
      ...changed.assignment,
      status: accept ? 'accepted' : 'declined',
      decline_reason: reason ?? null,
      responded_at: new Date().toISOString(),
    },
  });
}

export function addDemoCaseUpdate(
  id: string,
  {
    note,
    photos,
    status,
  }: { note?: string | null; photos?: string[]; status?: RescueStatus | null }
): void {
  const row = changeCase(id, status ? { status } : {});
  if (!row) return;
  const { cases, bn } = demoWork();
  updateDemoRow(cases, id, {
    updates: [
      ...row.updates,
      {
        id: `demo-update-${Date.now()}`,
        case_id: id,
        author_id: RESCUER_ID,
        author_name: bn ? 'ডেমো উদ্ধারকারী' : 'Demo rescuer',
        author_role: 'rescuer',
        status: status ?? null,
        note: note || null,
        photos: photos ?? [],
        created_at: new Date().toISOString(),
      },
    ],
  });
}

export function closeDemoCase(id: string, outcome: RescueOutcome, note?: string | null): void {
  addDemoCaseUpdate(id, { note, status: 'closed' });
  changeCase(id, {
    outcome,
    outcome_note: note || null,
    closed_at: new Date().toISOString(),
  });
}

export function saveDemoRescuer(change: Partial<RescuerProfileRow>): void {
  Object.assign(demoWork().rescuer, change);
}
