import React from 'react';
import {
  autoGenerateSpeciesSchedule,
  listPetVaccinations,
  recordVaccination,
  type PetRow,
  type VaccinationRow,
} from '@pranora/api';
import { LoadGate } from '../components/LoadGate';
import { VaccineListScreen } from '../features/health';
import { View } from '../features/theme/primitives';
import { useLiveData } from '../hooks/useLiveData';
import { useMyPets } from '../hooks/useMyPets';
import { SAMPLE_VACCINES } from '../lib/samples';

export default function VaccinationScreen() {
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();
  const petId = selectedPet?.id;

  const [vaccinations, state] = useLiveData<VaccinationRow[]>(
    async (client) => {
      if (!petId) return [];
      const res = await listPetVaccinations(client, petId);
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    { empty: [], sample: (petId && SAMPLE_VACCINES[petId]) || [], deps: [petId] }
  );

  const generate = async (id: string, species: string) => {
    let count = 0;
    const res = await state.save(async (client) => {
      const made = await autoGenerateSpeciesSchedule(client, id, species as PetRow['species']);
      count = made.count;
      return made;
    });
    return { count, ...res };
  };

  return (
    <View className="flex-1 bg-white">
      <LoadGate
        state={petsState.status === 'ready' && state.status === 'error' ? state : petsState}
        needsPet={{ hasPet: pets.length > 0 }}
      >
        <VaccineListScreen
          pets={pets}
          selectedPet={selectedPet}
          onSelectPet={setSelectedPet}
          vaccinations={vaccinations}
          onAutoGenerate={generate}
          onRecordDose={(payload) => state.save((client) => recordVaccination(client, payload))}
          loading={state.status === 'loading'}
        />
      </LoadGate>
    </View>
  );
}
