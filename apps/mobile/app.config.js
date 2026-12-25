// Dynamic Expo config (MAP P0 follow-up).
//
// The static configuration lives in app.json. app.json is plain JSON and cannot
// read environment variables, so the Android Google Maps API key — which
// react-native-maps needs on Android (PROVIDER_DEFAULT = Google Maps there;
// iOS uses Apple Maps and needs no key) — is injected here at build time from
// EXPO_PUBLIC_GOOGLE_MAPS_API_KEY. Expo passes the resolved app.json as `config`,
// and this function returns the merged result, so app.json stays the single
// source of truth for everything else.
module.exports = ({ config }) => {
  const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  const android = { ...config.android };
  if (googleMapsApiKey) {
    android.config = {
      ...(android.config ?? {}),
      googleMaps: {
        ...(android.config?.googleMaps ?? {}),
        apiKey: googleMapsApiKey,
      },
    };
  }

  return { ...config, android };
};
