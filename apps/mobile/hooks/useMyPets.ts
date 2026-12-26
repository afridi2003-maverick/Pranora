import { useState } from 'react';
import { listMyPets, type PetRow } from '@pranora/api';
import { SAMPLE_PETS } from '../lib/samples';
import { useLiveData } from './useLiveData';

/** The signed-in person's pets, plus which one is selected on the screen. */
export function useMyPets() {
  const [pets, petsState] = useLiveData<PetRow[]>(
    async (client) => {
      const res = await listMyPets(client);
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    { empty: [], sample: SAMPLE_PETS }
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return {
    pets,
    petsState,
    selectedPet: pets.find((pet) => pet.id === selectedId) ?? pets[0] ?? null,
    setSelectedPet: (pet: PetRow | null) => setSelectedId(pet?.id ?? null),
  };
}
