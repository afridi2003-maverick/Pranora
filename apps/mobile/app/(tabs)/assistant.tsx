import React from 'react';
import { AIChatScreen } from '../../features/ai';
import { View } from '../../features/theme/primitives';
import { useMyPets } from '../../hooks/useMyPets';

export default function AssistantScreen() {
  const { pets, selectedPet, setSelectedPet } = useMyPets();

  return (
    <View className="flex-1 bg-white">
      <AIChatScreen pets={pets} selectedPet={selectedPet} onSelectPet={setSelectedPet} />
    </View>
  );
}
