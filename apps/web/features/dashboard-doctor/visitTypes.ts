import type { BookingType } from '@pranora/api';

export const DAY_MS = 24 * 60 * 60_000;

/** Visits where the doctor and the animal meet, at the clinic or at home. */
export const OFFLINE_TYPES: BookingType[] = ['slot', 'serial', 'home_visit'];
