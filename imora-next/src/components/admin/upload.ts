import { upload } from '@vercel/blob/client'

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp,image/avif'

/** Sends a photo straight from the browser to Vercel Blob and returns its link. */
export async function uploadPhoto(file: File): Promise<string> {
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')
  const blob = await upload(`imora/${safeName}`, file, { access: 'public', handleUploadUrl: '/api/admin/upload' })
  return blob.url
}
