import React from "react";
import { createRoot } from "react-dom/client";
import Gallery from "../src/components/Gallery.jsx";
import { listPhotos, preparePhoto, savePhoto, deletePhoto, gallerySnapshot } from "../src/services/gallery.js";
import { inspectBackup } from "../src/services/backupFormat.js";
import "../src/index.css";

const host = document.querySelector("#gallery");
const results = [];
const prefix = `workflow-${crypto.randomUUID()}`;
const originals = [];
let root;
let archive;
const originalConfirm = window.confirm;
const originalClick = HTMLAnchorElement.prototype.click;
const tick = () => new Promise(resolve => setTimeout(resolve, 30));
function assert(value, message) { if (!value) throw new Error(message); }
async function waitFor(check, message) {
  const deadline = performance.now() + 5000;
  while (!check()) {
    if (performance.now() > deadline) throw new Error(message);
    await tick();
  }
}
function button(text) { return [...host.querySelectorAll("button")].find(el => el.textContent === text); }
const labeled = name => host.querySelector(`[aria-label="${name}"]`);
const dialog = () => host.querySelector("dialog[open]");
const photoName = () => dialog()?.querySelector("img")?.alt;
async function settled() {
  await waitFor(() => labeled("Đóng Lightbox") && !labeled("Đóng Lightbox").disabled && photoName(), "Lightbox did not finish loading");
}
async function open(index = 0) {
  const opener = labeled(`Mở ảnh ${originals[index].name}`);
  opener.focus(); opener.click();
  await settled();
}
async function close() {
  await settled();
  labeled("Đóng Lightbox").click();
  await waitFor(() => !dialog(), "Lightbox did not close");
}
async function key(key, target = dialog()) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  await tick();
}
async function touch(type, x, y, count = 1) {
  const event = new Event(type, { bubbles: true });
  const point = { clientX: x, clientY: y };
  Object.defineProperties(event, { touches: { value: type === "touchend" ? [] : Array(count).fill(point) }, changedTouches: { value: [point] } });
  dialog().querySelector(".gallery-lightbox-image").dispatchEvent(event);
  await tick();
}
async function select(element, value) {
  element.value = value;
  element.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
}
async function upload(file) {
  const transfer = new DataTransfer(); transfer.items.add(file);
  const input = labeled("Chọn tệp sao lưu Gallery");
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  await waitFor(() => !button("Chọn bản sao lưu").disabled, "File inspection did not finish");
}
async function check(name, run) {
  try { await run(); results.push(`PASS ${name}`); }
  catch (error) { results.push(`FAIL ${name}: ${error.message}`); }
  document.querySelector("#results").textContent = results.join("\n");
}

try {
  assert((await listPhotos()).length === 0, "Use an empty development origin; existing library was not modified");
  for (let index = 0; index < 2; index++) {
    const canvas = document.createElement("canvas"); canvas.width = 120; canvas.height = 80;
    const context = canvas.getContext("2d"); context.fillStyle = index ? "#86715c" : "#54756f"; context.fillRect(0, 0, 120, 80);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const photo = await preparePhoto(new File([blob], `${prefix}-${index}.png`, { type: "image/png" }));
    photo.journal = { title: `Workflow ${index}`, collection: `Group ${index}` };
    if (index === 0) photo.drafts = { journal: { values: { title: "Recovery title" }, updatedAt: Date.now() } };
    await savePhoto(photo, blob); originals.push(photo);
  }
  root = createRoot(host); root.render(<Gallery />);
  await waitFor(() => labeled(`Mở ảnh ${originals[1].name}`), "Gallery did not load");
  window.confirm = () => true;

  await check("Keyboard navigation respects boundaries and text input; cancel restores focus", async () => {
    await open();
    assert(labeled("Ảnh trước").disabled, "First image has previous enabled");
    const title = dialog().querySelector("input");
    await key("ArrowRight", title);
    assert(photoName() === originals[0].name, "Typing arrow navigated away");
    await key("ArrowRight"); await settled();
    assert(photoName() === originals[1].name && labeled("Ảnh tiếp theo").disabled, "Next image or boundary incorrect");
    await key("ArrowRight"); assert(photoName() === originals[1].name, "Navigated beyond last photo");
    dialog().dispatchEvent(new Event("cancel", { cancelable: true }));
    await waitFor(() => !dialog(), "Native cancel did not close");
    assert(document.activeElement === labeled(`Mở ảnh ${originals[0].name}`), "Focus not returned to opener");
    assert(document.body.style.overflow !== "hidden", "Body scroll remains locked");
  });

  await check("Unsaved edits can reject close/navigation and recover after accepting", async () => {
    await open(); let prompts = 0;
    window.confirm = () => { prompts++; return false; };
    await key("ArrowRight");
    labeled("Đóng Lightbox").click(); await tick();
    await key("Escape", dialog().querySelector("input"));
    assert(prompts === 3 && photoName() === originals[0].name, "Rejected leave changed the photo");
    window.confirm = () => true;
    await key("ArrowRight"); await settled(); await key("ArrowLeft"); await settled();
    assert(dialog().querySelector("input").value === "Recovery title", "Navigation lost draft");
    await key("Escape", dialog().querySelector("input"));
    await waitFor(() => !dialog(), "Escape in editor did not close after confirmation");
  });

  await check("Horizontal swipes navigate; vertical, cancelled and multi-touch gestures do not", async () => {
    await open();
    await touch("touchstart", 200, 100); await touch("touchend", 20, 220);
    assert(photoName() === originals[0].name, "Vertical gesture navigated");
    await touch("touchstart", 200, 100); await touch("touchcancel", 200, 100); await touch("touchend", 20, 100);
    assert(photoName() === originals[0].name, "Cancelled gesture navigated");
    await touch("touchstart", 200, 100, 2); await touch("touchend", 20, 100);
    assert(photoName() === originals[0].name, "Multi-touch gesture navigated");
    await touch("touchstart", 200, 100); await touch("touchend", 20, 100); await settled();
    assert(photoName() === originals[1].name, "Left swipe did not advance");
    await touch("touchstart", 20, 100); await touch("touchend", 200, 100); await settled();
    assert(photoName() === originals[0].name, "Right swipe did not return");
    await close();
  });
  // A failed assertion must not leave a modal blocking the backup checks.
  if (dialog()) await close();

  host.querySelector("summary").click();
  const selects = host.querySelectorAll("select");
  const filter = selects[0]; const scope = selects[1];
  HTMLAnchorElement.prototype.click = function() {
    if (this.download.endsWith(".fujiframe")) {
      archive = fetch(this.href).then(response => response.blob());
    } else originalClick.call(this);
  };
  async function exportFile() {
    archive = null; button("Xuất bản sao lưu").click();
    await waitFor(() => archive && !button("Xuất bản sao lưu").disabled, "Export did not complete");
    return new File([await archive], "workflow.fujiframe");
  }
  let file;
  await check("All/collection/manual export scopes are independent of Gallery filtering", async () => {
    await select(filter, "Group 1");
    file = await exportFile();
    assert((await inspectBackup(file)).entries.length === 2, "All export used Gallery filter");
    await select(scope, "collection");
    await select(host.querySelectorAll(".backup-selection select")[1], "Group 0");
    assert((await inspectBackup(await exportFile())).entries[0].photo.name === originals[0].name, "Collection export used wrong scope");
    await select(scope, "manual");
    assert(button("Xuất bản sao lưu").disabled, "Empty manual selection can export");
    button("Chọn tất cả ảnh").click(); await tick();
    assert((await inspectBackup(await exportFile())).entries.length === 2, "Select all omitted filtered photo");
    button("Bỏ chọn tất cả").click(); await tick();
    assert(button("Xuất bản sao lưu").disabled, "Clear selection did not disable export");
    host.querySelector(".backup-photo-list input").click(); await tick();
    assert((await inspectBackup(await exportFile())).entries.length === 1, "Manual selection exported extra photos");
    await select(filter, "");
  });

  await check("File input preview and import preserve originals and restore drafts with new IDs", async () => {
    assert(file, "Missing exported file"); await upload(file);
    assert(host.querySelector(".backup-preview").textContent.includes("2 ảnh"), "Missing archive preview");
    button("Nhập 2 ảnh").click();
    await waitFor(() => host.querySelector(".request-status").textContent.includes("Đã nhập 2 ảnh"), "Import did not finish");
    const snapshot = await gallerySnapshot();
    assert(snapshot.length === 4 && new Set(snapshot.map(entry => entry.photo.id)).size === 4, "Import replaced existing IDs");
    const source = snapshot.find(entry => entry.photo.id === originals[0].id);
    const copy = snapshot.find(entry => entry.photo.name === originals[0].name && entry.photo.id !== originals[0].id);
    assert(copy.photo.drafts.journal.values.title === "Recovery title", "Imported draft missing");
    const a = new Uint8Array(await source.blob.arrayBuffer()); const b = new Uint8Array(await copy.blob.arrayBuffer());
    assert(a.length === b.length && a.every((value, i) => value === b[i]), "Imported original bytes changed");
    host.querySelectorAll(`[aria-label="Mở ảnh ${originals[0].name}"]`)[1].click(); await settled();
    assert(dialog().querySelector("input").value === "Recovery title", "Imported draft not restored in editor");
    await close();
  });

  await check("Corrupt payload and malformed file show errors without partial import", async () => {
    const before = (await listPhotos()).length;
    const bytes = new Uint8Array(await file.arrayBuffer()); bytes[bytes.length - 1] ^= 255;
    await upload(new File([bytes], "corrupt.fujiframe"));
    button("Nhập 2 ảnh").click();
    await waitFor(() => host.querySelector(".error[role=alert]") && !button("Chọn bản sao lưu").disabled, "Corrupt import has no error");
    assert((await listPhotos()).length === before, "Corrupt archive partially imported");
    await upload(new File(["invalid archive"], "invalid.fujiframe"));
    assert(host.querySelector(".error[role=alert]") && !host.querySelector(".backup-preview"), "Malformed file left stale import preview");
    assert((await listPhotos()).length === before, "Malformed file changed Gallery");
  });
} catch (error) { results.push(`FAIL setup: ${error.message}`); }
finally {
  window.confirm = originalConfirm;
  HTMLAnchorElement.prototype.click = originalClick;
  root?.unmount();
  for (const photo of (await listPhotos()).filter(photo => photo.name.startsWith(prefix))) await deletePhoto(photo.id);
  document.querySelector("#results").textContent = results.join("\n");
  document.documentElement.dataset.result = results.some(line => line.startsWith("FAIL")) ? "failed" : "passed";
}
