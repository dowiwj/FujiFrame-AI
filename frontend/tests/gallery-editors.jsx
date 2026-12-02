import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import PhotoJournal from "../src/components/PhotoJournal.jsx";
import FilmRecipe from "../src/components/FilmRecipe.jsx";
import { savePhoto, deletePhoto, readPhotoDraft, savePhotoDraft,
  updateJournal, updateFilmRecipe } from "../src/services/gallery.js";

const host = document.querySelector("#editor");
const results = [];
let root;
let navigation;
const reportJournal = state => { navigation.journal = state; };
const reportRecipe = state => { navigation.recipe = state; };
function assert(value, message) { if (!value) throw new Error(message); }
async function waitFor(check, message) {
  const deadline = performance.now() + 4000;
  while (!check()) {
    if (performance.now() > deadline) throw new Error(message);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}
function region(name) { return host.querySelector(`[aria-label="${name}"]`); }
function button(container, text) {
  return [...container.querySelectorAll("button")].find(element => element.textContent === text);
}
function field(container, label) {
  return [...container.querySelectorAll("label")].find(element => element.querySelector("span")?.textContent === label)?.querySelector("input, textarea");
}
function input(element, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}
function Editors({ initialPhoto }) {
  const [photo, setPhoto] = useState(initialPhoto);
  return <>
    <PhotoJournal photo={photo} onEditStateChange={reportJournal}
      onSave={async (id, values) => setPhoto(await updateJournal(id, values))} />
    <FilmRecipe photoId={photo.id} recipe={photo.recipe} onEditStateChange={reportRecipe}
      onSave={async values => setPhoto(await updateFilmRecipe(photo.id, values))} />
  </>;
}
async function mount(photo) {
  root?.unmount();
  navigation = {};
  root = createRoot(host);
  root.render(<Editors initialPhoto={photo} />);
  await waitFor(() => navigation.journal && navigation.recipe &&
    !navigation.journal.saving && !navigation.recipe.saving, "Editors did not finish loading");
}

const cases = [
  ["Remount restores both forms; cancelling one preserves the other", async photo => {
    await savePhotoDraft(photo.id, "journal", { title: "  Recovered title  " });
    await savePhotoDraft(photo.id, "recipe", { wbShift: "+2, -3", color: "0" });
    await mount(photo);
    assert(field(region("Nhật ký ảnh"), "Tiêu đề").value === "  Recovered title  ", "Journal draft changed");
    assert(field(region("Film Recipe"), "WB Shift").value === "+2, -3", "Recipe draft changed");
    button(region("Nhật ký ảnh"), "Hủy").click();
    await waitFor(() => button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký"), "Cancel did not finish");
    assert(await readPhotoDraft(photo.id, "journal") === null, "Cancelled draft still exists");
    assert((await readPhotoDraft(photo.id, "recipe")).color === "0", "Cancel removed other draft");
    await mount(photo);
    assert(button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký"), "Cancelled form was restored");
    assert(field(region("Film Recipe"), "Color").value === "0", "Other form did not recover");
  }],
  ["Rapid changes followed by Save cannot recreate a saved draft", async photo => {
    await mount(photo);
    button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký").click();
    await waitFor(() => field(region("Nhật ký ảnh"), "Tiêu đề"), "Editor did not open");
    const title = field(region("Nhật ký ảnh"), "Tiêu đề");
    input(title, "First");
    input(title, "  Final title  ");
    button(region("Nhật ký ảnh"), "Lưu nhật ký").click();
    await waitFor(() => button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký"), "Save did not finish");
    assert(await readPhotoDraft(photo.id, "journal") === null, "Late backup recreated draft");
    button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký").click();
    await waitFor(() => field(region("Nhật ký ảnh"), "Tiêu đề"), "Editor did not reopen");
    assert(field(region("Nhật ký ảnh"), "Tiêu đề").value === "Final title", "Save committed stale or unnormalized input");
  }],
  ["A failed backup keeps input editable and Retry persists the latest value", async photo => {
    await mount(photo);
    button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký").click();
    await waitFor(() => field(region("Nhật ký ảnh"), "Tiêu đề"), "Editor did not open");
    const originalPut = IDBObjectStore.prototype.put;
    try {
      IDBObjectStore.prototype.put = function(value, ...args) {
        const request = originalPut.call(this, value, ...args);
        if (this.name === "photos" && value.id === photo.id) this.transaction.abort();
        return request;
      };
      input(field(region("Nhật ký ảnh"), "Tiêu đề"), "Recovery after failure");
      await waitFor(() => button(region("Nhật ký ảnh"), "Thử lại bản nháp"), "Missing backup error");
      assert(!field(region("Nhật ký ảnh"), "Tiêu đề").matches(":disabled"), "Backup failure locked input");
    } finally { IDBObjectStore.prototype.put = originalPut; }
    button(region("Nhật ký ảnh"), "Thử lại bản nháp").click();
    await waitFor(() => region("Nhật ký ảnh").textContent.includes("Đã lưu bản nháp trên trình duyệt"), "Retry did not finish");
    assert((await readPhotoDraft(photo.id, "journal")).title === "Recovery after failure", "Retry lost input");
  }],
  ["A failed draft read locks editing until Retry recovers stored values", async photo => {
    await savePhotoDraft(photo.id, "journal", { title: "Keep unread draft" });
    const originalGet = IDBObjectStore.prototype.get;
    try {
      IDBObjectStore.prototype.get = function(key) {
        const request = originalGet.call(this, key);
        if (this.name === "photos" && key === photo.id) this.transaction.abort();
        return request;
      };
      await mount(photo);
      assert(button(region("Nhật ký ảnh"), "Chỉnh sửa nhật ký").disabled, "Unread draft can be overwritten");
      assert(button(region("Nhật ký ảnh"), "Thử lại bản nháp"), "Missing read retry");
    } finally { IDBObjectStore.prototype.get = originalGet; }
    button(region("Nhật ký ảnh"), "Thử lại bản nháp").click();
    await waitFor(() => field(region("Nhật ký ảnh"), "Tiêu đề"), "Retry did not recover draft");
    assert(field(region("Nhật ký ảnh"), "Tiêu đề").value === "Keep unread draft", "Read retry lost stored draft");
  }],
  ["A failed official save retains the form and its recovery draft", async photo => {
    await savePhotoDraft(photo.id, "recipe", { wbShift: "+1, -2" });
    await mount(photo);
    const originalPut = IDBObjectStore.prototype.put;
    try {
      IDBObjectStore.prototype.put = function(value, ...args) {
        const request = originalPut.call(this, value, ...args);
        if (this.name === "photos" && value.id === photo.id) this.transaction.abort();
        return request;
      };
      button(region("Film Recipe"), "Lưu recipe").click();
      await waitFor(() => region("Film Recipe").querySelector("[role=alert]"), "Missing save error");
      assert(field(region("Film Recipe"), "WB Shift").value === "+1, -2", "Failed save lost form input");
    } finally { IDBObjectStore.prototype.put = originalPut; }
    assert((await readPhotoDraft(photo.id, "recipe")).wbShift === "+1, -2", "Failed save removed recovery draft");
    button(region("Film Recipe"), "Lưu recipe").click();
    await waitFor(() => button(region("Film Recipe"), "Chỉnh sửa recipe"), "Save retry failed");
    assert(await readPhotoDraft(photo.id, "recipe") === null, "Successful retry retained draft");
  }],
];

for (const [name, run] of cases) {
  const photo = { id: `editor-test-${crypto.randomUUID()}`, name: "Editor fixture",
    journal: { title: "Saved title" }, addedAt: Date.now(), exifVersion: 1 };
  try {
    await savePhoto(photo, new Blob(["editor fixture"]));
    await run(photo);
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
  } finally {
    root?.unmount();
    root = null;
    await deletePhoto(photo.id);
  }
  document.querySelector("#results").textContent = results.join("\n");
}
document.documentElement.dataset.result = results.some(line => line.startsWith("FAIL")) ? "failed" : "passed";
