import assert from "node:assert/strict";
import test from "node:test";
import { encodeBackup, inspectBackup, verifyBackupImage, MAX_BACKUP_BYTES } from "./backupFormat.js";

const photo = { name: "Ảnh thử.png", addedAt: 123, journal: { title: "Title", collection: "Travel" },
  recipe: { color: "0", source: "manual" }, metadata: { gps: "not serialized" },
  drafts: { journal: { values: { title: "  Draft  ", description: "One\nTwo" }, updatedAt: 456 },
    recipe: { values: { wbShift: "+2, -3" }, updatedAt: 789 } } };
const original = new Blob([new Uint8Array([0, 1, 254, 255])]);
const entry = () => ({ photo: structuredClone(photo), blob: original });

function archive(manifest, bytes = original) {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  const header = new Uint8Array(14);
  header.set(new TextEncoder().encode("FUJIFRAME\n"));
  new DataView(header.buffer).setUint32(10, json.length, true);
  return new Blob([header, json, bytes]);
}

async function manifestOf(blob) {
  const header = new DataView(await blob.slice(0, 14).arrayBuffer());
  return JSON.parse(await blob.slice(14, 14 + header.getUint32(10, true)).text());
}

test("binary archive round-trips original bytes, journals, recipe and independent drafts", async () => {
  const progress = [];
  const backup = await encodeBackup([entry(), entry()], (done, total) => progress.push([done, total]));
  const result = await inspectBackup(backup);
  assert.equal(result.entries.length, 2);
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  for (const item of result.entries) {
    await verifyBackupImage(item);
    assert.deepEqual(await item.blob.arrayBuffer(), await original.arrayBuffer());
    assert.deepEqual(item.photo.journal, photo.journal);
    assert.equal(item.photo.recipe.color, "0");
    assert.equal(item.photo.drafts.journal.values.title, "  Draft  ");
    assert.equal(item.photo.drafts.recipe.values.wbShift, "+2, -3");
    assert.equal(item.photo.drafts.journal.updatedAt, 456);
    assert.equal(item.photo.metadata, undefined);
    assert.equal(item.photo.id, undefined);
  }
});

test("a changed image payload fails checksum verification", async () => {
  const backup = await encodeBackup([entry()]);
  const changed = new Blob([backup.slice(0, -1), new Uint8Array([42])]);
  const { entries } = await inspectBackup(changed);
  await assert.rejects(verifyBackupImage(entries[0]), /bị hỏng/);
});

test("rejects truncation, trailing data, foreign headers and invalid JSON", async () => {
  const backup = await encodeBackup([entry()]);
  for (const invalid of [backup.slice(0, 10), backup.slice(0, -1), new Blob([backup, "extra"]), new Blob(["wrong file contents"])]) {
    await assert.rejects(inspectBackup(invalid));
  }
  const header = new Uint8Array(await backup.slice(0, 14).arrayBuffer());
  new DataView(header.buffer).setUint32(10, 1, true);
  await assert.rejects(inspectBackup(new Blob([header, "{", original])));
  new DataView(header.buffer).setUint32(10, 0xffffffff, true);
  await assert.rejects(inspectBackup(new Blob([header, original])));
});

test("validates manifest version, counts, dimensions of payload and manual fields", async () => {
  const manifest = await manifestOf(await encodeBackup([entry()]));
  for (const mutate of [
    value => { value.version = 2; },
    value => { value.photos = []; },
    value => { value.photos = Array(501).fill(value.photos[0]); },
    value => { value.photos[0].size = -1; },
    value => { value.photos[0].size = 33 * 1024 * 1024; },
    value => { value.photos[0].sha256 = "bad"; },
    value => { value.photos[0].addedAt = -1; },
    value => { value.photos[0].name = ""; },
    value => { value.photos[0].journal = []; },
    value => { value.photos[0].recipe.color = {}; },
    value => { value.photos[0].drafts.journal.values.title = "x".repeat(161); },
    value => { value.photos[0].drafts.recipe.updatedAt = "yesterday"; },
  ]) {
    const invalid = structuredClone(manifest);
    mutate(invalid);
    await assert.rejects(inspectBackup(archive(invalid)));
  }
});

test("import whitelists metadata and does not trust IDs, EXIF or thumbnail strings", async () => {
  const manifest = await manifestOf(await encodeBackup([entry()]));
  Object.assign(manifest.photos[0], { id: "existing", metadata: { iso: 99999 }, thumbnail: "https://example.invalid/image" });
  const result = await inspectBackup(archive(manifest));
  assert.equal(result.entries[0].photo.id, undefined);
  assert.equal(result.entries[0].photo.metadata, undefined);
  assert.equal(result.entries[0].photo.thumbnail, undefined);
});

test("enforces archive size and image count before reading image bytes", async () => {
  const tooLarge = new Blob([]);
  Object.defineProperty(tooLarge, "size", { value: MAX_BACKUP_BYTES + 1 });
  await assert.rejects(inspectBackup(tooLarge));
  await assert.rejects(encodeBackup([]));
  await assert.rejects(encodeBackup(Array(501).fill(entry())));
  await assert.rejects(encodeBackup([{ photo, blob: new Blob([]) }]));
  await assert.rejects(encodeBackup([{ photo, blob: tooLarge }]));
});
