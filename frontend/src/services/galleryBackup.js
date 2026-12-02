import { gallerySnapshot, addRestoredPhotos, preparePhoto } from "./gallery.js";
import { encodeBackup, inspectBackup, verifyBackupImage } from "./backupFormat.js";

export async function exportGalleryBackup(onProgress, photoIds = null) {
  return encodeBackup(await gallerySnapshot(photoIds), onProgress);
}

export async function importGalleryBackup(file, onProgress = () => {}) {
  const { entries } = await inspectBackup(file);
  const restored = [];
  for (const [index, entry] of entries.entries()) {
    await verifyBackupImage(entry);
    const original = new File([entry.blob], entry.photo.name);
    // Trust decoded bytes for format, dimensions and EXIF, never archive metadata.
    const photo = await preparePhoto(original);
    const type = { JPEG: "image/jpeg", PNG: "image/png", WebP: "image/webp" }[photo.format];
    restored.push({ photo: { ...photo, ...entry.photo }, blob: new File([entry.blob], entry.photo.name, { type }) });
    onProgress(index + 1, entries.length);
  }
  await addRestoredPhotos(restored);
  return restored.length;
}
