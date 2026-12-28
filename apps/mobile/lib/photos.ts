import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

export const MAX_PHOTOS = 6;
const LONGEST_SIDE = 1600;

/** The content of each picked photo, by its address on the phone. Forms keep only the short address. */
const contents = new Map<string, string>();

/**
 * Writes the photo again as a smaller JPEG. The picker copies the place where the photo
 * was taken into its file, and photos are public, so its own file must never be sent.
 */
async function clean(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const { uri, width, height } = asset;
  const resize = width >= height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE };
  const isLarge = Math.max(width, height) > LONGEST_SIDE;
  const result = await manipulateAsync(uri, isLarge ? [{ resize }] : [], {
    base64: true,
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  if (!result.base64) throw new Error('The photo could not be read');
  contents.set(result.uri, `data:image/jpeg;base64,${result.base64}`);
  return result.uri;
}

/** Opens the camera or the gallery. Nothing is sent yet. */
export async function pickPhotos(
  source: PhotoSource,
  limit: number
): Promise<{ photos: string[]; problem?: 'denied' | 'failed' }> {
  const photos: string[] = [];
  try {
    if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return { photos, problem: 'denied' };
    }
    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({
            quality: 1,
            allowsMultipleSelection: limit > 1,
            selectionLimit: limit,
          });
    // One at a time: several full-size photos together can use up a small phone's memory
    for (const asset of (picked.assets ?? []).slice(0, limit)) photos.push(await clean(asset));
    return { photos };
  } catch {
    return { photos, problem: 'failed' };
  }
}

/** Turns the photos of a form into what the API stores. Web addresses stay as they are. */
export function photosToSend(photos: string[] | null | undefined): string[] {
  return (photos ?? []).map((photo) => {
    if (/^https?:/.test(photo)) return photo;
    const content = contents.get(photo);
    if (!content) throw new Error('Photo upload failed: the photo is no longer on this phone');
    return content;
  });
}

/** True when the photos stopped the form, not the rest of it. */
export function isPhotoError(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith('Photo upload failed');
}
