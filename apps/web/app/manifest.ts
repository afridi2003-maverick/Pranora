import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    // Android writes this under the icon while the app opens
    name: 'Pranora',
    short_name: 'Pranora',
    description: 'Find verified vets, emergency rescue, pet adoption, sitting, and health records in Bangladesh.',
    start_url: '/',
    display: 'standalone',
    // Same as the loading screen (.app-intro) that follows it
    background_color: '#F6F7F2',
    theme_color: '#2F6B45',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
