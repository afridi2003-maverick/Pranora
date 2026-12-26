import React from 'react';
import { Alert } from 'react-native';
import {
  addMedicalRecord,
  addPetDocument,
  deletePetDocument,
  listMedicalRecords,
  listPetDocuments,
  type AddMedicalRecordPayload,
  type MedicalRecordRow,
  type PetDocumentRow,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { LoadGate } from '../components/LoadGate';
import { MedicalHistoryScreen } from '../features/health';
import { View } from '../features/theme/primitives';
import { useLiveData } from '../hooks/useLiveData';
import { useMyPets } from '../hooks/useMyPets';
import { useSession } from '../hooks/useSession';
import { SAMPLE_DOCUMENTS, SAMPLE_RECORDS } from '../lib/samples';

export default function MedicalScreen() {
  const { t } = useLocale();
  const { roles } = useSession();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();
  const petId = selectedPet?.id;
  const isVet = roles.some((r) => r.role === 'vet' && r.status === 'verified');

  const [health, state] = useLiveData(
    async (client) => {
      if (!petId) return { records: [], documents: [] };
      const [records, documents] = await Promise.all([
        listMedicalRecords(client, petId),
        listPetDocuments(client, petId),
      ]);
      const failed = records.error || documents.error;
      if (failed) throw new Error(failed);
      return { records: records.data, documents: documents.data };
    },
    {
      empty: { records: [] as MedicalRecordRow[], documents: [] as PetDocumentRow[] },
      sample: {
        records: (petId && SAMPLE_RECORDS[petId]) || [],
        documents: (petId && SAMPLE_DOCUMENTS[petId]) || [],
      },
      deps: [petId],
    }
  );

  const addRecord = async (payload: AddMedicalRecordPayload) => {
    let isPartlySaved = false;
    const res = await state.save(async (client) => {
      const { data, error } = await addMedicalRecord(client, payload);
      isPartlySaved = Boolean(data && error);
      return data ? {} : { error };
    });
    if (isPartlySaved) Alert.alert(t('health:medicalHistory.prescriptionNotSaved'));
    return res;
  };

  return (
    <View className="flex-1 bg-white">
      <LoadGate
        state={petsState.status === 'ready' && state.status === 'error' ? state : petsState}
        needsPet={{ hasPet: pets.length > 0 }}
      >
        <MedicalHistoryScreen
          pets={pets}
          selectedPet={selectedPet}
          onSelectPet={setSelectedPet}
          medicalRecords={health.records}
          documents={health.documents}
          onUploadDocument={(payload) => state.save((client) => addPetDocument(client, payload))}
          onDeleteDocument={(id) => state.save((client) => deletePetDocument(client, id))}
          onAddMedicalRecord={addRecord}
          isVet={isVet}
          loading={state.status === 'loading'}
        />
      </LoadGate>
    </View>
  );
}
