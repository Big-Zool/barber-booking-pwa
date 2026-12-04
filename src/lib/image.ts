import { ApiError } from '../data/types';

const MAX_INPUT = 10 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/** Checks a picked photo and shrinks it to a square JPEG (default 256px) for upload. */
export async function toAvatar(file: File, size = 256): Promise<Blob> {
  if (!OK_TYPES.includes(file.type) || file.size > MAX_INPUT) throw new ApiError('invalid_image');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new ApiError('invalid_image');
  }
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ApiError('invalid_image');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new ApiError('invalid_image');
  return blob;
}
