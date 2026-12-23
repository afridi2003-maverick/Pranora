/** Shown in demo mode only, never to a signed-in person. */
import type { PetRow, ReminderItem } from '@pranora/api';
import { toDhakaDate } from '../../lib/booking';
import type {
  ApplicationItem,
  BookingItem,
  OrderItem,
  ReportItem,
  VaccineItem,
} from './data';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

export const samplePets = (): PetRow[] =>
  [
    { id: 'pet-1', name: 'Milo', species: 'dog', date_of_birth: '2023-05-10' },
    { id: 'pet-2', name: 'Luna', species: 'cat', date_of_birth: '2024-01-15' },
  ].map((pet) => ({ ...pet, photo_url: null }) as unknown as PetRow);

export const sampleBookings = (): BookingItem[] => [
  {
    id: 'demo-booking',
    code: 'PRN-24K7Q9',
    type: 'slot',
    status: 'confirmed',
    starts_at: inDays(2).toISOString(),
    price: 500,
    payment_method: 'cash',
    payment_status: 'pending',
    location: { name_en: 'Demo Pet Clinic', name_bn: 'ডেমো পেট ক্লিনিক', cancel_cutoff_hours: 2 },
    provider_service: { service: { name_en: 'Vet visit', name_bn: 'ডাক্তার দেখানো' } },
    pet: { name: 'Milo' },
  },
];

export const sampleVaccines = (): VaccineItem[] => [
  { id: 'demo-vaccine-1', name: 'Rabies', due_date: toDhakaDate(inDays(-4)), petName: 'Milo' },
  { id: 'demo-vaccine-2', name: 'FVRCP', due_date: toDhakaDate(inDays(12)), petName: 'Luna' },
];

export const sampleReminders = (): ReminderItem[] => [
  {
    id: 'demo-reminder',
    petId: 'pet-2',
    ownerId: 'demo',
    type: 'deworming',
    title: 'Monthly deworming',
    remindAt: inDays(5).toISOString(),
    repeatDays: 30,
    vaccinationId: null,
    isDone: false,
    lastSentAt: null,
    createdAt: inDays(-25).toISOString(),
  },
];

export const sampleOrders = (): OrderItem[] => [
  {
    id: 'demo-order',
    code: 'PR-ORD-4821',
    status: 'shipped',
    total: 3630,
    created_at: inDays(-2).toISOString(),
  },
];

export const sampleApplications = (): ApplicationItem[] => [
  {
    id: 'demo-application',
    status: 'under_review',
    created_at: inDays(-3).toISOString(),
    listing: { title_en: 'Friendly kitten', title_bn: 'মিশুক বিড়ালছানা' },
  },
];

export const sampleReports = (): ReportItem[] => [
  {
    id: 'rep-demo-1',
    kind: 'injured',
    species: 'dog',
    status: 'under_review',
    created_at: inDays(-1).toISOString(),
  },
];
