// Getting a photo or recording ready in the browser (task 1.6). The server only receives finished files (CLAUDE.md):
// photos are turned the right way up, scaled to at most 2048 px on the long side and saved as WebP here. Saving again
// also drops the camera's hidden details (such as where the photo was taken). Nothing is added to or removed from what
// the photo shows; light and colour are not touched (CLAUDE.md: images).
import { AUDIO_TYPES, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, MAX_IMAGE_EDGE } from '@petra-city/shared';
import type { MediaView } from '@petra-city/shared';
import { uploadFile } from '../api.ts';

export class MediaError extends Error {}

/** WebP quality steps: the first that fits under the size limit is used. */
const QUALITIES = [0.85, 0.78, 0.7, 0.6];

/** A photo as WebP, at most MAX_IMAGE_EDGE px on its long side. */
export async function photoToWebp(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new MediaError('photo_unreadable');
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new MediaError('photo_unreadable');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (!blob || blob.type !== 'image/webp') throw new MediaError('webp_unsupported');
    if (blob.size <= MAX_IMAGE_BYTES) return { blob, width, height };
  }
  throw new MediaError('file_too_big');
}

/** How long a recording plays, in seconds. */
export function audioDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(audio.duration);
      else reject(new MediaError('audio_unreadable'));
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new MediaError('audio_unreadable'));
    };
    audio.src = url;
  });
}

/** Converts and uploads a photo; the same photo twice is stored once (Q34). */
export async function uploadPhoto(file: File): Promise<MediaView> {
  const { blob, width, height } = await photoToWebp(file);
  const res = await uploadFile<{ media: MediaView }>(
    `/media/upload?kind=image&width=${width}&height=${height}`,
    blob,
    'image/webp',
  );
  return res.media;
}

/** Uploads a recording as it is (MP3, M4A, AAC or OGG). */
export async function uploadAudio(file: File): Promise<MediaView> {
  const type = file.type === 'audio/x-m4a' ? 'audio/mp4' : file.type;
  if (!(type in AUDIO_TYPES)) throw new MediaError('audio_type');
  if (file.size > MAX_AUDIO_BYTES) throw new MediaError('file_too_big');
  const duration = await audioDuration(file);
  const res = await uploadFile<{ media: MediaView }>(
    `/media/upload?kind=audio&duration=${duration.toFixed(2)}`,
    file,
    type,
  );
  return res.media;
}
