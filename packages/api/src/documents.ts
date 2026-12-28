import type { TypedSupabaseClient } from './client';
import { readDataUrl } from './photos.ts';

/** Matches the limits of the private `documents` bucket. */
export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const LINK_SECONDS = 300;

/** Already uploaded in this visit, so sending a form again does not store a file twice. */
const stored = new WeakMap<Blob, string>();

/** Uploads licences and other private papers and returns their paths, in the same order. */
export async function storeDocuments(
  client: TypedSupabaseClient,
  files: Blob[]
): Promise<string[]> {
  if (!files.length) return [];
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) throw new Error('Sign in to add documents');
  const folder = auth.user.id;

  return Promise.all(
    files.map(async (file) => {
      const earlier = stored.get(file);
      if (earlier?.startsWith(`${folder}/`)) return earlier;

      const path = `${folder}/${crypto.randomUUID()}.${DOCUMENT_TYPES[file.type]}`;
      const { error } = await client.storage
        .from('documents')
        .upload(path, file, { contentType: file.type });
      if (error) throw new Error(`Document upload failed: ${error.message}`);
      stored.set(file, path);
      return path;
    })
  );
}

/** The app may run without crypto.randomUUID. The name only has to be free: access is checked by folder. */
function newDocumentName(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16)
  );
}

/** Uploads papers photographed with the app, given as data URLs, and returns their paths. */
export async function storeDocumentPhotos(
  client: TypedSupabaseClient,
  photos: string[]
): Promise<string[]> {
  if (!photos.length) return [];
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) throw new Error('Sign in to add documents');
  const folder = auth.user.id;

  return Promise.all(
    photos.map(async (photo) => {
      const { type, bytes } = readDataUrl(photo);
      const path = `${folder}/${newDocumentName()}.${DOCUMENT_TYPES[type]}`;
      const { error } = await client.storage.from('documents').upload(path, bytes, { contentType: type });
      if (error) throw new Error(`Document upload failed: ${error.message}`);
      return path;
    })
  );
}

/** False for links that people typed before uploads existed. Those are never opened. */
export function isStoredDocument(path: string): boolean {
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(path);
}

/** A link that works for five minutes. Only the owner and admins can get one. */
export async function getDocumentLink(client: TypedSupabaseClient, path: string): Promise<string> {
  const { data, error } = await client.storage
    .from('documents')
    .createSignedUrl(path, LINK_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}
