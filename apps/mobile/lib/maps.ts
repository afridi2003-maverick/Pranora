import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * Whether a map may be drawn. On Android, Google Maps closes the whole app when it has no key,
 * so screens show a message or a list instead. iPhones use Apple Maps, and Expo Go brings its own key.
 */
export const canShowMap =
  Platform.OS !== 'android' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  Boolean(process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim());
