import type { TypedSupabaseClient } from './client';

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The app's JavaScript engine may have neither atob nor crypto.randomUUID. */
function readBase64(content: string): Uint8Array {
  if (typeof atob === 'function') return Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
  const text = content.replace(/=+$/, '');
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let held = 0;
  let next = 0;
  for (let i = 0; i < text.length; i++) {
    held = ((held << 6) | BASE64.indexOf(text.charAt(i))) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[next++] = held >> bits;
    }
  }
  return bytes;
}

/** The kind and the content of a photo that was picked on this device. */
export function readDataUrl(photo: string): { type: string; bytes: Uint8Array } {
  const [head = '', content = ''] = photo.split(',', 2);
  return { type: head.slice(5).split(';')[0] || 'image/jpeg', bytes: readBase64(content) };
}

function newFileName(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const part = () => Math.random().toString(36).slice(2, 12);
  return `${Date.now().toString(36)}-${part()}${part()}`;
}

/**
 * Stores photos picked on this device and returns their addresses, in the same order.
 * Photos that already have an address are kept as they are.
 */
export async function storePhotos(
  client: TypedSupabaseClient,
  photos: string[] | null | undefined
): Promise<string[]> {
  if (!photos?.some((p) => p.startsWith('data:'))) return photos ?? [];

  const { data: auth } = await client.auth.getUser();
  if (!auth.user) throw new Error('Sign in to add photos');
  const folder = auth.user.id;

  return Promise.all(
    photos.map(async (photo) => {
      if (!photo.startsWith('data:')) return photo;
      const { type, bytes } = readDataUrl(photo);
      const path = `${folder}/${newFileName()}.${type.split('/')[1]}`;

      const bucket = client.storage.from('photos');
      const { error } = await bucket.upload(path, bytes, { contentType: type });
      if (error) throw new Error(`Photo upload failed: ${error.message}`);
      return bucket.getPublicUrl(path).data.publicUrl;
    })
  );
}
