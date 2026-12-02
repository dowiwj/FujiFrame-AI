import { savePhoto, deletePhoto, getOriginal, readPhotoDraft, savePhotoDraft,
  discardPhotoDraft, updateJournal, updateFilmRecipe } from "../src/services/gallery.js";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function rejects(operation) {
  try { await operation(); } catch { return; }
  throw new Error("Expected the operation to fail");
}

async function readRecord(id) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fujiframe-gallery", 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("photos", "readonly");
      const record = transaction.objectStore("photos").get(id);
      transaction.oncomplete = () => { database.close(); resolve(record.result); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}

const cases = [
  ["Backups preserve originals, EXIF and published journal values", async id => {
    await savePhotoDraft(id, "journal", { title: "  Draft  ", description: "Line 1\nLine 2" });
    const record = await readRecord(id);
    assert(record.journal.title === "Saved", "Changed the saved title");
    assert(record.metadata.iso === 400, "Changed EXIF");
    assert((await getOriginal(id)).size === 4, "Changed original bytes");
    assert(await (await getOriginal(id)).text() === "test", "Changed original content");
    assert((await readPhotoDraft(id, "journal")).title === "  Draft  ", "Lost draft whitespace");
  }],
  ["Concurrent journal and recipe backups preserve both fields", async id => {
    await Promise.all([savePhotoDraft(id, "journal", { title: "Journal draft" }),
      savePhotoDraft(id, "recipe", { color: "0", wbShift: "+2, -3" })]);
    assert((await readPhotoDraft(id, "journal")).title === "Journal draft", "Lost journal draft");
    assert((await readPhotoDraft(id, "recipe")).color === "0", "Lost recipe zero");
    await discardPhotoDraft(id, "journal");
    assert(await readPhotoDraft(id, "journal") === null, "Cancel did not clear journal");
    assert((await readPhotoDraft(id, "recipe")).wbShift === "+2, -3", "Cancel cleared the other form");
  }],
  ["Save commits normalized values and clears only its own draft", async id => {
    await savePhotoDraft(id, "journal", { title: "  Final  " });
    await savePhotoDraft(id, "recipe", { color: "0" });
    await updateJournal(id, { title: "  Final  " });
    assert((await readRecord(id)).journal.title === "Final", "Journal was not committed");
    assert(await readPhotoDraft(id, "journal") === null, "Saved journal retained its draft");
    assert((await readPhotoDraft(id, "recipe")).color === "0", "Journal save cleared recipe draft");
    await updateFilmRecipe(id, { color: "0" });
    assert((await readRecord(id)).recipe.source === "manual", "Missing recipe provenance");
    assert(await readPhotoDraft(id, "recipe") === null, "Saved recipe retained its draft");
  }],
  ["An aborted save keeps both saved values and the recovery draft", async id => {
    await savePhotoDraft(id, "journal", { title: "Recovery" });
    const originalPut = IDBObjectStore.prototype.put;
    try {
      IDBObjectStore.prototype.put = function (value, ...args) {
        const request = originalPut.call(this, value, ...args);
        if (this.name === "photos" && value.id === id) this.transaction.abort();
        return request;
      };
      await rejects(() => updateJournal(id, { title: "Should roll back" }));
    } finally {
      IDBObjectStore.prototype.put = originalPut;
    }
    assert((await readRecord(id)).journal.title === "Saved", "Failed save changed the journal");
    assert((await readPhotoDraft(id, "journal")).title === "Recovery", "Failed save lost the draft");
  }],
  ["Malformed input leaves an existing draft intact", async id => {
    await savePhotoDraft(id, "journal", { title: "Keep" });
    await rejects(() => savePhotoDraft(id, "journal", { title: "x".repeat(161) }));
    await rejects(() => savePhotoDraft(id, "originals", {}));
    assert((await readPhotoDraft(id, "journal")).title === "Keep", "Invalid write damaged draft");
  }],
  ["A late backup cannot recreate a deleted photo", async id => {
    await savePhotoDraft(id, "journal", { title: "Draft" });
    await deletePhoto(id);
    await rejects(() => savePhotoDraft(id, "journal", { title: "Late write" }));
    assert(await readRecord(id) === undefined, "Deleted photo was recreated");
    await rejects(() => readPhotoDraft(id, "journal"));
    await rejects(() => getOriginal(id));
  }],
];

const results = [];
for (const [name, run] of cases) {
  const id = `draft-test-${crypto.randomUUID()}`;
  try {
    await savePhoto({ id, name: "Storage test fixture", journal: { title: "Saved" },
      metadata: { iso: 400 }, exifVersion: 1, addedAt: Date.now() }, new Blob(["test"]));
    await run(id);
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
  } finally {
    await deletePhoto(id);
  }
}
document.querySelector("#results").textContent = results.join("\n");
document.documentElement.dataset.result = results.some(result => result.startsWith("FAIL")) ? "failed" : "passed";
