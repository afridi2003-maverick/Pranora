import type {
  DoctorOnlineConsult,
  DoctorPatient,
  DoctorVisit,
  DoctorWorkplace,
} from '@pranora/api';

// Shown only in demo mode; signed-in people always see their own data.

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

export const SAMPLE_WORKPLACE: DoctorWorkplace = {
  vetId: 'demo-vet',
  ownedProviderId: 'demo-provider-1',
  locationId: 'demo-location',
  nameEn: 'Demo Pet Clinic',
  nameBn: 'ডেমো পেট ক্লিনিক',
};

function visit(id: string, petName: string, minutes: number, rest: Partial<DoctorVisit>): DoctorVisit {
  return {
    id,
    code: id.toUpperCase(),
    petId: `pet-${id}`,
    petName,
    ownerName: null,
    serviceNameEn: 'Checkup',
    serviceNameBn: 'চেকআপ',
    type: 'slot',
    status: 'confirmed',
    startsAt: minutesFromNow(minutes),
    serialNo: null,
    problemNote: null,
    ...rest,
  };
}

export const sampleToday = (): DoctorVisit[] => [
  visit('demo-1', 'Moti', -20, { type: 'serial', serialNo: 7, status: 'in_progress' }),
  visit('demo-2', 'Tiger', 10, { type: 'serial', serialNo: 8 }),
  visit('demo-3', 'Mimi', 60, {}),
];

export const sampleRequests = (): DoctorVisit[] => [
  visit('demo-4', 'Rocky', 26 * 60, { status: 'pending' }),
];

export const sampleOnline = (): DoctorVisit[] => [visit('demo-5', 'Bilu', 5, { type: 'online' })];

export const sampleConsults = (): DoctorOnlineConsult[] => [
  {
    id: 'demo-consult-1',
    petName: 'Sona',
    callMode: 'video',
    complaint: 'Not eating since yesterday',
    scheduledAt: minutesFromNow(180),
    status: 'pending_payment',
  },
];

export const samplePatient = (): DoctorPatient => ({
  id: 'demo-pet',
  name: 'Moti',
  species: 'dog',
  gender: 'male',
  dateOfBirth: '2023-05-10',
  weightKg: 14.5,
  allergies: null,
  records: [],
  vaccinations: [],
});
