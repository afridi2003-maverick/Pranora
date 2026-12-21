export type {
  PetTaxiVehicle,
  PetTaxiStatus,
  RequestPetTaxiInput,
} from '@pranora/validation';
import { requestPetTaxiSchema } from '@pranora/validation';
import type {
  PetTaxiVehicle,
  PetTaxiStatus,
  RequestPetTaxiInput,
} from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { buildGatewayUrl } from '../payments/sslcommerz';

export interface PetTaxiRide {
  id: string;
  petId: string;
  petName: string;
  pickupAddress: string;
  dropoffAddress: string;
  vehicleType: PetTaxiVehicle;
  needsCrate: boolean;
  roundTrip: boolean;
  scheduledAt: string;
  estimatedFareBdt: number;
  paymentMethod: 'cash' | 'sslcommerz';
  paymentStatus: 'pending' | 'paid';
  status: PetTaxiStatus;
  driverName?: string;
  driverPhone?: string;
  checkoutUrl?: string;
  createdAt: string;
}

async function getAuthenticatedUserId(
  client: TypedSupabaseClient | null | undefined
): Promise<string | null> {
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

export function estimatePetTaxiFare(
  vehicleType: PetTaxiVehicle,
  distanceKm: number,
  roundTrip: boolean,
  needsCrate: boolean
): number {
  const safeDistance = Number.isFinite(distanceKm) ? Math.max(1, Math.min(100, distanceKm)) : 1;
  const base =
    vehicleType === 'bike_carrier' ? 150 : vehicleType === 'ac_car' ? 350 : 600;
  const perKm =
    vehicleType === 'bike_carrier' ? 25 : vehicleType === 'ac_car' ? 45 : 70;
  const oneWay = Math.round(base + safeDistance * perKm);
  const tripFare = roundTrip ? Math.round(oneWay * 1.8) : oneWay;
  return tripFare + (needsCrate ? 80 : 0);
}

export async function requestPetTaxi(
  client: TypedSupabaseClient,
  input: RequestPetTaxiInput,
  options?: {
    petName?: string;
    customerName?: string;
    customerPhone?: string;
    originUrl?: string;
    locale?: string;
  }
): Promise<PetTaxiRide> {
  const parsed = requestPetTaxiSchema.parse(input);
  const locale = options?.locale === 'en' ? 'en' : 'bn';
  const origin = options?.originUrl ?? 'https://pranora.com.bd';
  const userId = await getAuthenticatedUserId(client);

  let createdId = `taxi-${Date.now()}`;
  let status: PetTaxiStatus = 'requested';
  let createdAt = new Date().toISOString();

  if (userId) {
    const { data, error } = await (
      client.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: any; error: { message: string } | null }>
    )('request_pet_taxi', {
      p_pet_id: parsed.petId,
      p_pickup_address: parsed.pickupAddress,
      p_dropoff_address: parsed.dropoffAddress,
      p_vehicle_type: parsed.vehicleType,
      p_needs_crate: parsed.needsCrate,
      p_round_trip: parsed.roundTrip,
      p_scheduled_at: parsed.scheduledAt,
      p_estimated_fare_bdt: parsed.estimatedFareBdt,
      p_payment_method: parsed.paymentMethod,
    });

    if (error) {
      throw new Error(`Failed to request Pet Taxi: ${error.message}`);
    }
    if (data) {
      createdId = data.id;
      status = data.status ?? 'requested';
      createdAt = data.created_at ?? createdAt;
    }
  }

  let checkoutUrl: string | undefined;
  if (parsed.paymentMethod === 'sslcommerz') {
    const gateway = buildGatewayUrl({
      transactionId: `TAXI-${Date.now()}`,
      amount: parsed.estimatedFareBdt,
      customerName: options?.customerName ?? 'Pet Owner',
      customerPhone: options?.customerPhone ?? '+8801700000000',
      productName: `Pranora Pet Taxi (${parsed.vehicleType})`,
      successUrl: `${origin}/${locale}/checkout/callback`,
      failUrl: `${origin}/${locale}/checkout/callback?status=FAILED`,
      cancelUrl: `${origin}/${locale}/checkout/callback?status=CANCELLED`,
      ipnUrl: `${origin}/api/payments/ipn`,
    });
    checkoutUrl = gateway.GatewayPageURL;
  }

  return {
    id: createdId,
    petId: parsed.petId,
    petName: options?.petName ?? 'মতি (Moti)',
    pickupAddress: parsed.pickupAddress,
    dropoffAddress: parsed.dropoffAddress,
    vehicleType: parsed.vehicleType,
    needsCrate: parsed.needsCrate,
    roundTrip: parsed.roundTrip,
    scheduledAt: parsed.scheduledAt,
    estimatedFareBdt: parsed.estimatedFareBdt,
    paymentMethod: parsed.paymentMethod,
    paymentStatus: 'pending',
    status,
    checkoutUrl,
    createdAt,
  };
}

export async function getMyPetTaxiRides(
  client: TypedSupabaseClient
): Promise<PetTaxiRide[]> {
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const { data, error } = await (client as any)
      .from('pet_taxi_rides')
      .select('*')
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load Pet Taxi rides: ${error.message}`);
    }

    return (data ?? []).map((row: any) => ({
      id: row.id,
      petId: row.pet_id ?? '',
      petName: 'Pet',
      pickupAddress: row.pickup_address,
      dropoffAddress: row.dropoff_address,
      vehicleType: row.vehicle_type,
      needsCrate: row.needs_crate,
      roundTrip: row.round_trip,
      scheduledAt: row.scheduled_at,
      estimatedFareBdt: row.estimated_fare_bdt,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      status: row.status,
      driverName: row.driver_name ?? undefined,
      driverPhone: row.driver_phone ?? undefined,
      createdAt: row.created_at,
    }));
  }

  return [
    {
      id: 'taxi-001',
      petId: '550e8400-e29b-41d4-a716-446655440201',
      petName: 'মতি (Moti)',
      pickupAddress: 'Road 7, Dhanmondi, Dhaka',
      dropoffAddress: 'PranoraCare Veterinary Clinic, Gulshan 2',
      vehicleType: 'ac_car',
      needsCrate: true,
      roundTrip: false,
      scheduledAt: new Date(Date.now() + 7200 * 1000).toISOString(),
      estimatedFareBdt: 750,
      paymentMethod: 'sslcommerz',
      paymentStatus: 'paid',
      status: 'driver_assigned',
      driverName: 'রফিকুল ইসলাম (Rafiqul Islam)',
      driverPhone: '+8801711223344',
      createdAt: new Date(Date.now() - 1800 * 1000).toISOString(),
    },
  ];
}
