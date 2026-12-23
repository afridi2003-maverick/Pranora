import type { TypedSupabaseClient } from './client';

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
      const [head = '', content = ''] = photo.split(',', 2);
      const type = head.slice(5).split(';')[0] || 'image/jpeg';
      const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
      const path = `${folder}/${crypto.randomUUID()}.${type.split('/')[1]}`;

      const bucket = client.storage.from('photos');
      const { error } = await bucket.upload(path, bytes, { contentType: type });
      if (error) throw new Error(`Photo upload failed: ${error.message}`);
      return bucket.getPublicUrl(path).data.publicUrl;
    })
  );
}
