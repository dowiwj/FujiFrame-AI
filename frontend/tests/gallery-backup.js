import { preparePhoto, savePhoto, gallerySnapshot, deletePhoto, addRestoredPhotos } from "../src/services/gallery.js";
import { encodeBackup, inspectBackup } from "../src/services/backupFormat.js";
import { exportGalleryBackup, importGalleryBackup } from "../src/services/galleryBackup.js";

const prefix = `backup-test-${crypto.randomUUID()}`;
const results = [];
function assert(value, message) { if (!value) throw new Error(message); }
async function rejects(operation) {
  try { await operation(); } catch { return; }
  throw new Error("Expected failure");
}
async function ownRecords() {
  return (await gallerySnapshot()).filter(entry => entry.photo.name.startsWith(prefix));
}
async function check(name, run) {
  try { await run(); results.push(`PASS ${name}`); }
  catch (error) { results.push(`FAIL ${name}: ${error.message}`); }
}

try {
  const canvas = document.createElement("canvas");
  canvas.width = 30; canvas.height = 20;
  canvas.getContext("2d").fillRect(0, 0, 30, 20);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  const photo = { ...await preparePhoto(new File([blob], `${prefix}.png`, { type: "image/png" })),
    journal: { title: "Saved title", collection: "Test collection" }, recipe: { color: "0", source: "manual" },
    drafts: { journal: { values: { title: "  Recovery  " }, updatedAt: 100 },
      recipe: { values: { wbShift: "+2, -3" }, updatedAt: 200 } } };
  await savePhoto(photo, blob);
  const backup = await encodeBackup([{ photo, blob }]);

  await check("Export includes the persisted original and both draft types", async () => {
    const exported = await inspectBackup(await exportGalleryBackup());
    const own = exported.entries.find(entry => entry.photo.name === photo.name);
    assert(own, "Missing test photo from export");
    assert(own.photo.drafts.journal.values.title === "  Recovery  ", "Journal draft changed");
    assert(own.photo.drafts.recipe.values.wbShift === "+2, -3", "Recipe draft changed");
    assert(await own.blob.text() === await blob.text(), "Original bytes changed");
  });

  await check("Repeated imports create new IDs and preserve existing records", async () => {
    assert(await importGalleryBackup(backup) === 1, "Wrong import count");
    assert(await importGalleryBackup(backup) === 1, "Wrong repeated import count");
    const copies = await ownRecords();
    assert(copies.length === 3 && new Set(copies.map(entry => entry.photo.id)).size === 3, "IDs collided");
    for (const entry of copies) {
      assert(entry.photo.journal.title === "Saved title", "Changed saved journal");
      assert(entry.photo.recipe.color === "0", "Lost recipe zero");
      assert(entry.photo.drafts.journal.values.title === "  Recovery  ", "Lost recovery draft");
      assert(entry.photo.width === 30 && entry.photo.height === 20, "Incorrect decoded dimensions");
      assert(entry.photo.thumbnail instanceof Blob, "Missing regenerated thumbnail");
      const actual = new Uint8Array(await entry.blob.arrayBuffer());
      const expected = new Uint8Array(await blob.arrayBuffer());
      assert(actual.length === expected.length && actual.every((byte, index) => byte === expected[index]), "Changed original bytes");
    }
  });

  await check("Selected export reads only selected originals and deduplicates IDs", async () => {
    const reads = [];
    const originalGet = IDBObjectStore.prototype.get;
    let exported;
    try {
      IDBObjectStore.prototype.get = function(key) {
        if (this.name === "originals") reads.push(key);
        return originalGet.call(this, key);
      };
      exported = await inspectBackup(await exportGalleryBackup(undefined, [photo.id, photo.id]));
    } finally { IDBObjectStore.prototype.get = originalGet; }
    assert(exported.entries.length === 1, "Export included unselected or duplicate photos");
    assert(reads.length === 1 && reads[0] === photo.id, "Read unselected original blobs");
    assert(exported.entries[0].photo.drafts.journal.values.title === "  Recovery  ", "Lost selected photo draft");
  });

  await check("Empty, malformed and missing selections cannot silently export all photos", async () => {
    for (const ids of [[], [null], "all", [photo.id, crypto.randomUUID()]]) {
      await rejects(() => exportGalleryBackup(undefined, ids));
    }
  });

  await check("A corrupt second image adds no partial import", async () => {
    const pair = await encodeBackup([{ photo, blob }, { photo, blob }]);
    const bytes = new Uint8Array(await pair.arrayBuffer());
    bytes[bytes.length - 1] ^= 255;
    const before = (await ownRecords()).length;
    await rejects(() => importGalleryBackup(new Blob([bytes])));
    assert((await ownRecords()).length === before, "Corruption left partially imported photos");
  });

  await check("A matching checksum cannot make non-image content importable", async () => {
    const badImage = await encodeBackup([{ photo, blob: new Blob(["not an image"]) }]);
    const before = (await ownRecords()).length;
    await rejects(() => importGalleryBackup(badImage));
    assert((await ownRecords()).length === before, "Invalid image was saved");
  });

  await check("An asynchronous duplicate-key error preserves the existing photo and rolls back new records", async () => {
    const before = (await ownRecords()).length;
    await rejects(() => addRestoredPhotos([
      { photo: { ...photo, id: crypto.randomUUID() }, blob },
      { photo: { ...photo, journal: { title: "Must not replace" } }, blob },
    ]));
    const after = await ownRecords();
    assert(after.length === before, "Duplicate key left a partial batch");
    assert(after.find(entry => entry.photo.id === photo.id).photo.journal.title === "Saved title", "Overwrote existing photo");
  });

  await check("A synchronous storage failure rolls back the entire batch", async () => {
    const pair = await encodeBackup([{ photo, blob }, { photo, blob }]);
    const before = (await ownRecords()).length;
    const originalAdd = IDBObjectStore.prototype.add;
    let originalWrites = 0;
    try {
      IDBObjectStore.prototype.add = function(value, ...args) {
        if (this.name === "originals" && ++originalWrites === 2) throw new DOMException("Simulated quota failure", "QuotaExceededError");
        return originalAdd.call(this, value, ...args);
      };
      await rejects(() => importGalleryBackup(pair));
    } finally { IDBObjectStore.prototype.add = originalAdd; }
    assert((await ownRecords()).length === before, "Storage failure left partially imported records");
  });
} catch (error) {
  results.push(`FAIL setup: ${error.message}`);
} finally {
  // Read photos directly so a failing test with missing originals can still clean up.
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open("fujiframe-gallery", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const photos = await new Promise((resolve, reject) => {
    const request = database.transaction("photos").objectStore("photos").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.close();
  for (const photo of photos.filter(photo => photo.name.startsWith(prefix))) await deletePhoto(photo.id);
}
document.querySelector("#results").textContent = results.join("\n");
document.documentElement.dataset.result = results.some(line => line.startsWith("FAIL")) ? "failed" : "passed";
