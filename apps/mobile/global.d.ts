/// <reference types="nativewind/types" />


declare module 'lucide-react-native/dist/esm/icons/*.mjs' {
  const icon: import('lucide-react-native').LucideIcon;
  export default icon;
}

// Expo replaces process.env.EXPO_PUBLIC_* when bundling
declare const process: { env: Record<string, string | undefined> };
