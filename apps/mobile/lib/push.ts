import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { hasPushDevice, removePushDevice, savePushPhone, type TypedSupabaseClient } from '@pranora/api';

/** The Expo token of this phone, kept while push is on. */
const TOKEN_KEY = 'pranora-push-token';

const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

/** False until the app has its Expo project ID; the setting stays hidden then. */
export const isPushConfigured = Platform.OS !== 'web' && Boolean(projectId);

export type PushState = 'blocked' | 'off' | 'on';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function fetchToken(): Promise<string> {
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export async function readPushState(client: TypedSupabaseClient): Promise<PushState> {
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? 'off' : 'blocked';
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  return token && (await hasPushDevice(client, token)) ? 'on' : 'off';
}

/** Asks for permission, so call it from a tap. */
export async function turnPushOn(client: TypedSupabaseClient): Promise<PushState> {
  if (Platform.OS === 'android') {
    // Android 13 only asks for permission once there is a channel
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Pranora',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? 'off' : 'blocked';

  const token = await fetchToken();
  await savePushPhone(client, token);
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return 'on';
}

export async function turnPushOff(client: TypedSupabaseClient): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await removePushDevice(client, token);
  await AsyncStorage.removeItem(TOKEN_KEY);
}

/** When the app opens: a phone can get a new token, or still belong to the person before. */
export async function refreshPush(client: TypedSupabaseClient): Promise<void> {
  if (!isPushConfigured) return;
  const saved = await AsyncStorage.getItem(TOKEN_KEY);
  if (!saved || !(await Notifications.getPermissionsAsync()).granted) return;
  const token = await fetchToken();
  if (token === saved && (await hasPushDevice(client, token))) return;
  await savePushPhone(client, token);
  await AsyncStorage.setItem(TOKEN_KEY, token);
  if (token !== saved) await removePushDevice(client, saved);
}

/** For signing out: the next person here must not get these notifications, but a bad connection must not keep anyone signed in. */
export async function forgetPushOnSignOut(client: TypedSupabaseClient): Promise<void> {
  const limit = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([turnPushOff(client).catch(() => undefined), limit]);
}
