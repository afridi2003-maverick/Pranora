import * as Location from 'expo-location';

export interface Place {
  lat: number;
  lng: number;
}

/** Where the phone is now, or null when the person says no or it cannot be found. */
export async function getCurrentPlace(): Promise<Place | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const { coords } = await Location.getCurrentPositionAsync({});
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    return null;
  }
}
