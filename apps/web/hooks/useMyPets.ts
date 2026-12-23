'use client';

import { useEffect, useState } from 'react';
import { listMyPets, type PetRow } from '@pranora/api';
import { useLiveData } from './useLiveData';

/** The signed-in person's pets, plus which one is selected on the page. */
export function useMyPets(sample: PetRow[]) {
  const [pets, setPets, petsState] = useLiveData<PetRow[]>(
    async (client) => {
      const res = await listMyPets(client);
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    { empty: [], sample }
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedPet = pets.find((p) => p.id === selectedId) ?? pets[0] ?? null;

  useEffect(() => {
    if (selectedId && !pets.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [pets, selectedId]);

  return {
    pets,
    setPets,
    petsState,
    selectedPet,
    setSelectedPet: (pet: PetRow | null) => setSelectedId(pet?.id ?? null),
  };
}
