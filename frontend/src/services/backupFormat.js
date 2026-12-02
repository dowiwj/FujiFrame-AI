import { normalizeJournal } from "./journal.js";
import { normalizeFilmRecipe } from "./filmRecipe.js";
import { draftValues } from "./photoDraft.js";

const MAGIC = new TextEncoder().encode("FUJIFRAME\n");
const HEADER_SIZE = MAGIC.length + 4;
export const MAX_BACKUP_BYTES = 256 * 1024 * 1024;
export const MAX_BACKUP_PHOTOS = 500;
const MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;

function object(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Thông tin sao lưu không hợp lệ.");
  return value;
}

function timestamp(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Thời gian trong bản sao lưu không hợp lệ.");
  return value;
}

function details(value) {
  object(value);
  if (typeof value.name !== "string" || !value.name.trim() || value.name.length > 1024) {
    throw new Error("Tên ảnh trong bản sao lưu không hợp lệ.");
  }
  const drafts = {};
  if (value.drafts !== undefined) {
    object(value.drafts);
    for (const kind of ["journal", "recipe"]) {
      if (value.drafts[kind] === undefined) continue;
      const record = object(value.drafts[kind]);
      drafts[kind] = { values: draftValues(kind, record.values), updatedAt: timestamp(record.updatedAt) };
    }
  }
  return { name: value.name, addedAt: timestamp(value.addedAt),
    journal: value.journal === undefined ? {} : normalizeJournal(object(value.journal)),
    recipe: value.recipe == null ? null : normalizeFilmRecipe(object(value.recipe)), drafts };
}

async function checksum(blob) {
  const bytes = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function encodeBackup(entries, onProgress = () => {}) {
  if (!entries.length) throw new Error("Gallery chưa có ảnh để sao lưu.");
  if (entries.length > MAX_BACKUP_PHOTOS) throw new Error("Một bản sao lưu hỗ trợ tối đa 500 ảnh.");
  let total = HEADER_SIZE;
  for (const { blob } of entries) {
    if (!(blob instanceof Blob) || !blob.size || blob.size > MAX_IMAGE_BYTES) throw new Error("Ảnh gốc trống hoặc vượt quá 32 MiB.");
    total += blob.size;
  }
  if (total > MAX_BACKUP_BYTES) throw new Error("Thư viện vượt giới hạn sao lưu 256 MiB.");
  const photos = [];
  for (const [index, { photo, blob }] of entries.entries()) {
    photos.push({ ...details(photo), size: blob.size, sha256: await checksum(blob) });
    onProgress(index + 1, entries.length);
  }
  const manifest = new TextEncoder().encode(JSON.stringify({ format: "fujiframe-gallery", version: 1,
    createdAt: new Date().toISOString(), photos }));
  if (manifest.length > MAX_MANIFEST_BYTES || total + manifest.length > MAX_BACKUP_BYTES) {
    throw new Error("Bản sao lưu vượt giới hạn dung lượng cho phép.");
  }
  const header = new Uint8Array(HEADER_SIZE);
  header.set(MAGIC);
  new DataView(header.buffer).setUint32(MAGIC.length, manifest.length, true);
  return new Blob([header, manifest, ...entries.map(entry => entry.blob)], { type: "application/octet-stream" });
}

// Inspect only the bounded manifest. Image hashes and decoding are checked before import.
export async function inspectBackup(file) {
  if (!(file instanceof Blob) || file.size < HEADER_SIZE || file.size > MAX_BACKUP_BYTES) {
    throw new Error("Tệp sao lưu trống, không hợp lệ hoặc vượt quá 256 MiB.");
  }
  const header = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer());
  if (!MAGIC.every((byte, index) => header[index] === byte)) throw new Error("Đây không phải tệp sao lưu FujiFrame.");
  const length = new DataView(header.buffer).getUint32(MAGIC.length, true);
  if (!length || length > MAX_MANIFEST_BYTES || HEADER_SIZE + length > file.size) throw new Error("Phần thông tin sao lưu bị hỏng.");
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.slice(HEADER_SIZE, HEADER_SIZE + length).arrayBuffer()));
  } catch { throw new Error("Không thể đọc thông tin sao lưu."); }
  object(manifest);
  if (manifest.format !== "fujiframe-gallery" || manifest.version !== 1) throw new Error("Phiên bản sao lưu chưa được hỗ trợ.");
  if (!Array.isArray(manifest.photos) || !manifest.photos.length || manifest.photos.length > MAX_BACKUP_PHOTOS) {
    throw new Error("Bản sao lưu phải chứa từ 1 đến 500 ảnh.");
  }
  let offset = HEADER_SIZE + length;
  const entries = manifest.photos.map(value => {
    const photo = details(value);
    if (!Number.isSafeInteger(value.size) || value.size <= 0 || value.size > MAX_IMAGE_BYTES
      || typeof value.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value.sha256)) throw new Error("Thông tin ảnh sao lưu không hợp lệ.");
    const end = offset + value.size;
    if (end > file.size) throw new Error("Tệp sao lưu bị thiếu dữ liệu ảnh.");
    const blob = file.slice(offset, end);
    offset = end;
    return { photo, blob, sha256: value.sha256 };
  });
  if (offset !== file.size) throw new Error("Tệp sao lưu chứa dữ liệu thừa không hợp lệ.");
  return { entries, size: file.size };
}

export async function verifyBackupImage(entry) {
  if (await checksum(entry.blob) !== entry.sha256) throw new Error(`Ảnh “${entry.photo.name}” bị hỏng hoặc đã thay đổi trong tệp sao lưu.`);
}
