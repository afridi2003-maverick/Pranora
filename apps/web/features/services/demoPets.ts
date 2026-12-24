import type { PetRow } from '@pranora/api';

/** Shown only in demo mode. */
export const DEMO_PETS: PetRow[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440201',
    owner_id: 'user-1',
    shelter_id: null,
    rescue_case_id: null,
    name: 'Milo',
    species: 'dog',
    breed_id: 1,
    breed_other: null,
    gender: 'male',
    date_of_birth: '2023-05-10',
    birth_approx: false,
    weight_kg: 12.5,
    color: 'Golden Brown',
    photo_url: null,
  } as PetRow,
];
