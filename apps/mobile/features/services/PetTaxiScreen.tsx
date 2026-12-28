import React, { useState } from 'react';
import { Switch, StyleSheet } from 'react-native';
import { View, Text, ScrollView, TextInput, TouchableOpacity } from '../theme/primitives';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  estimatePetTaxiFare,
  requestPetTaxi,
  getMyPetTaxiRides,
  type PetTaxiRide,
  type PetTaxiVehicle,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppButton } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { ChoiceChip } from '../booking/ChoiceChip';

export function PetTaxiScreen() {
  const { t, isBangla } = useLocale();
  const router = useRouter();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();

  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [vehicleType, setVehicleType] = useState<PetTaxiVehicle>('ac_car');
  const [needsCrate, setNeedsCrate] = useState(true);
  const [roundTrip, setRoundTrip] = useState(false);
  const [rides, ridesState] = useLiveData<PetTaxiRide[]>(getMyPetTaxiRides, { empty: [], sample: [] });
  const [isBooking, setIsBooking] = useState(false);
  const [lastRide, setLastRide] = useState<PetTaxiRide | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const estimatedFare = estimatePetTaxiFare(vehicleType, 7, roundTrip, needsCrate);

  const handleBook = async () => {
    setErrorMsg(null);
    setLastRide(null);
    if (!selectedPet) {
      setErrorMsg(t('pets:needPet.message'));
      return;
    }
    if (pickupAddress.trim().length < 4 || dropoffAddress.trim().length < 4) {
      setErrorMsg(
        isBangla
          ? 'পিকআপ এবং গন্তব্যের ঠিকানা অন্তত ৪ অক্ষরের হতে হবে।'
          : 'Pickup and dropoff addresses must be at least 4 characters.'
      );
      return;
    }
    setIsBooking(true);
    const result = await ridesState.save(async (client) => {
      const created = await requestPetTaxi(client, {
        petId: selectedPet.id,
        pickupAddress: pickupAddress.trim(),
        dropoffAddress: dropoffAddress.trim(),
        vehicleType,
        needsCrate,
        roundTrip,
        scheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        estimatedFareBdt: estimatedFare,
        paymentMethod: 'sslcommerz',
      });
      setLastRide(created);
    });
    setIsBooking(false);
    if (result.error) setErrorMsg(result.error);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{isBangla ? 'পেট ট্যাক্সি' : 'Pet Taxi'}</Text>
      <Text style={styles.subtitle}>
        {isBangla
          ? 'ক্লিনিক, গ্রুমিং বা বাসায় নিরাপদ পোষ্য পরিবহন'
          : 'Safe, pet-friendly transport to clinics, groomers, or home'}
      </Text>

      {errorMsg && (
        <View style={[styles.banner, { backgroundColor: '#fee2e2' }]}>
          <Text style={[styles.bannerText, { color: '#b91c1c' }]}>{errorMsg}</Text>
        </View>
      )}

      {lastRide && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            {isBangla
              ? `পেট ট্যাক্সি বুক হয়েছে — আনুমানিক ভাড়া ৳${lastRide.estimatedFareBdt}`
              : `Pet Taxi requested — Estimated fare ৳${lastRide.estimatedFareBdt}`}
          </Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>{t('booking:selectPet')}</Text>
        <LoadGate state={petsState}>
          {pets.length === 0 ? (
            <>
              <Text style={styles.switchLabel}>{t('pets:needPet.message')}</Text>
              <AppButton
                variant="outline"
                title={t('pets:needPet.action')}
                onPress={() => router.navigate('/pets' as never)}
              />
            </>
          ) : (
            <View style={styles.petRow}>
              {pets.map((pet) => (
                <ChoiceChip
                  key={pet.id}
                  label={pet.name}
                  isSelected={pet.id === selectedPet?.id}
                  onPress={() => setSelectedPet(pet)}
                />
              ))}
            </View>
          )}
        </LoadGate>

        <Text style={styles.label}>{isBangla ? 'পিকআপ ঠিকানা' : 'Pickup Address'}</Text>
        <TextInput
          style={styles.input}
          value={pickupAddress}
          onChangeText={setPickupAddress}
        />

        <Text style={styles.label}>{isBangla ? 'গন্তব্যের ঠিকানা' : 'Dropoff Address'}</Text>
        <TextInput
          style={styles.input}
          value={dropoffAddress}
          onChangeText={setDropoffAddress}
        />

        <Text style={styles.label}>{isBangla ? 'গাড়ির ধরন' : 'Vehicle Type'}</Text>
        <View style={styles.vehicleRow}>
          {(['bike_carrier', 'ac_car', 'van'] as const).map((v) => (
            <TouchableOpacity
              key={v}
              style={[styles.vehicleBtn, vehicleType === v && styles.vehicleBtnActive]}
              onPress={() => setVehicleType(v)}
            >
              <Text
                style={[
                  styles.vehicleText,
                  vehicleType === v && styles.vehicleTextActive,
                ]}
              >
                {v === 'bike_carrier'
                  ? isBangla
                    ? 'বাইক'
                    : 'Bike'
                  : v === 'ac_car'
                    ? isBangla
                      ? 'এসি কার'
                      : 'AC Car'
                    : isBangla
                      ? 'ভ্যান'
                      : 'Van'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            {isBangla ? 'পেট ক্যারিয়ার (+৳৮০)' : 'Sanitized Crate (+৳80)'}
          </Text>
          <Switch value={needsCrate} onValueChange={setNeedsCrate} />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            {isBangla ? 'রাউন্ড ট্রিপ' : 'Round Trip'}
          </Text>
          <Switch value={roundTrip} onValueChange={setRoundTrip} />
        </View>

        <View style={styles.fareRow}>
          <Text style={styles.fareLabel}>
            {isBangla ? 'আনুমানিক ভাড়া' : 'Estimated Fare'}
          </Text>
          <Text style={styles.fareValue}>৳{estimatedFare}</Text>
        </View>

        <TouchableOpacity
          style={[styles.bookBtn, isBooking && styles.bookBtnBusy]}
          disabled={isBooking}
          onPress={handleBook}
        >
          <Text style={styles.bookBtnText}>
            {isBangla ? 'পেট ট্যাক্সি বুক করুন' : 'Book Pet Taxi'}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>
        {isBangla ? 'আমার পেট ট্যাক্সি রাইডসমূহ' : 'My Pet Taxi Rides'}
      </Text>
      {rides.map((r) => (
        <View key={r.id} style={styles.rideCard}>
          <Text style={styles.rideRoute}>
            {r.pickupAddress} → {r.dropoffAddress}
          </Text>
          <Text style={styles.rideMeta}>
            {r.vehicleType.replace('_', ' ')} • ৳{r.estimatedFareBdt} • {r.status}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b' },
  banner: { backgroundColor: '#d1fae5', padding: 12, borderRadius: 10 },
  bannerText: { color: '#065f46', fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#ffffff',
  },
  petRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vehicleRow: { flexDirection: 'row', gap: 8 },
  vehicleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  vehicleBtnActive: { backgroundColor: '#2F7B53' },
  vehicleText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  vehicleTextActive: { color: '#ffffff' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchLabel: { fontSize: 14, color: '#0f172a' },
  fareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  fareLabel: { fontSize: 14, color: '#64748b' },
  fareValue: { fontSize: 20, fontWeight: '700', color: '#2F7B53' },
  bookBtn: {
    backgroundColor: '#2F7B53',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  bookBtnBusy: { opacity: 0.6 },
  bookBtnText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#0f172a', marginTop: 4 },
  rideCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rideRoute: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  rideMeta: { fontSize: 12, color: '#64748b', marginTop: 3 },
});
