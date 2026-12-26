import React from 'react';
import {
  addPet,
  deletePet,
  editPet,
  getPetOwnershipHistory,
  listBreeds,
  transferPetOwnership,
  type BreedRow,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { PetListScreen } from '../../features/pets';
import { View } from '../../features/theme/primitives';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useSession } from '../../hooks/useSession';
import { SAMPLE_BREEDS, SAMPLE_HISTORY } from '../../lib/samples';

export default function PetsScreen() {
  const { supabase } = useSession();
  const { pets, petsState } = useMyPets();
  // Without this list the form still takes a breed as text
  const [breeds] = useLiveData<BreedRow[]>(async (client) => (await listBreeds(client)).data, {
    empty: [],
    sample: SAMPLE_BREEDS,
  });

  return (
    <View className="flex-1 bg-white">
      <LoadGate state={petsState}>
        <PetListScreen
          pets={pets}
          breeds={breeds}
          onAddPet={(payload) => petsState.save((client) => addPet(client, payload))}
          onEditPet={(id, payload) => petsState.save((client) => editPet(client, { id, ...payload }))}
          onDeletePet={(id) => petsState.save((client) => deletePet(client, id))}
          onTransferPet={(payload) => petsState.save((client) => transferPetOwnership(client, payload))}
          onFetchHistory={async (petId) =>
            supabase ? (await getPetOwnershipHistory(supabase, petId)).data : SAMPLE_HISTORY[petId] ?? []
          }
          refreshing={petsState.refreshing}
          onRefresh={petsState.refresh}
        />
      </LoadGate>
    </View>
  );
}
