// Dynamic Expo config (MAP P0 follow-up).
//
// The static configuration lives in app.json. app.json is plain JSON and cannot
// read environment variables, so the Android Google Maps API key — which
// react-native-maps needs on Android (PROVIDER_DEFAULT = Google Maps there;
// iOS uses Apple Maps and needs no key) — is injected here at build time from
// EXPO_PUBLIC_GOOGLE_MAPS_API_KEY. Expo passes the resolved app.json as `config`,
// and this function returns the merged result, so app.json stays the single
// source of truth for everything else.
const fs = require('fs');
const path = require('path');

const REQUIRED = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_API_URL',
];
/** Preview builds work without it: the app then shows lists instead of maps (lib/maps.ts). */
const REQUIRED_IN_PRODUCTION = ['EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'];

/** On the EAS build server .env does not exist. Without these the app would show samples, so stop there. */
function checkBuildSettings() {
  if (process.env.EAS_BUILD !== 'true') return;
  if (!['preview', 'production'].includes(process.env.EAS_BUILD_PROFILE)) return;
  const isProduction = process.env.EAS_BUILD_PROFILE === 'production';
  const missing = [...REQUIRED, ...(isProduction ? REQUIRED_IN_PRODUCTION : [])].filter((name) => {
    const value = process.env[name];
    return !value || value.includes('placeholder');
  });
  if (missing.length > 0) throw new Error(`Set these EAS environment variables first: ${missing.join(', ')}`);

  // Pasted twice, the key still looks filled in, but then nobody can log in. A JWT has three parts.
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY.trim();
  if (/\s/.test(key) || ![1, 3].includes(key.split('.').length)) {
    throw new Error('EXPO_PUBLIC_SUPABASE_ANON_KEY is not one whole key. Paste it again in EAS.');
  }
}

module.exports = ({ config }) => {
  checkBuildSettings();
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

  // Firebase settings, needed for push on Android. On EAS this is a file variable.
  const googleServices = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  if (fs.existsSync(path.resolve(__dirname, googleServices))) android.googleServicesFile = googleServices;

  return { ...config, android };
};
