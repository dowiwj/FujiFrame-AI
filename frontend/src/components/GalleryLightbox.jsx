import { useEffect, useRef, useState } from "react";
import { getOriginal } from "../services/gallery.js";
import { formatExif } from "../services/exif.js";
import PhotoJournal from "./PhotoJournal.jsx";
import FilmRecipe from "./FilmRecipe.jsx";

export default function GalleryLightbox({ photos, initialId, onClose, onSaveJournal, onSaveRecipe }) {
  const [id, setId] = useState(initialId);
  const [source, setSource] = useState(null);
  const [error, setError] = useState("");
  const [journalEdit, setJournalEdit] = useState({ dirty: false, saving: false });
  const [recipeEdit, setRecipeEdit] = useState({ dirty: false, saving: false });
  const dialog = useRef(null);
  const touch = useRef(null);
  const index = photos.findIndex(photo => photo.id === id);
  const photo = photos[index];
  const saving = journalEdit.saving || recipeEdit.saving;
  const dirty = journalEdit.dirty || recipeEdit.dirty;
  const photoExists = Boolean(photo);

  useEffect(() => {
    if (!dirty && !saving) return;
    const warnBeforeUnload = event => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [dirty, saving]);
  useEffect(() => {
    const element = dialog.current;
    const focus = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal(); document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; focus?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    let active = true;
    let url;
    setSource(null); setError("");
    if (!photoExists) { onClose(); return; }
    getOriginal(id).then(blob => {
      if (active) { url = URL.createObjectURL(blob); setSource({ id, url }); }
    }).catch(() => { if (active) setError("Không thể tải ảnh gốc."); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [id, photoExists, onClose]);
  function move(direction) {
    const next = photos[index + direction];
    if (next && canLeave()) setId(next.id);
  }
  function canLeave() {
    if (saving) return false;
    if (!dirty) return true;
    const subject = journalEdit.dirty && recipeEdit.dirty ? "nhật ký ảnh và Film Recipe"
      : journalEdit.dirty ? "nhật ký ảnh" : "Film Recipe";
    return window.confirm(`Rời ảnh khi ${subject} chưa lưu chính thức? Bản nháp đã sao lưu sẽ được giữ để tiếp tục khi mở lại ảnh.`);
  }
  function close() {
    if (canLeave()) onClose();
  }
  return <dialog ref={dialog} className="gallery-lightbox" aria-label="Xem ảnh Gallery" onCancel={event => { event.preventDefault(); close(); }}
    onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); close(); return; }
      if (event.target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); move(event.key === "ArrowLeft" ? -1 : 1); }
    }}>
    <div className="gallery-lightbox-toolbar"><span aria-live="polite">{String(index + 1).padStart(2, "0")} / {String(photos.length).padStart(2, "0")}</span><button aria-label="Đóng Lightbox" disabled={saving} onClick={close} autoFocus>×</button></div>
    <div className="gallery-lightbox-image" onTouchStart={event => {
      touch.current = event.touches.length === 1 ? event.touches[0] : null;
    }} onTouchMove={event => {
      if (event.touches.length !== 1) touch.current = null;
    }} onTouchCancel={() => { touch.current = null; }} onTouchEnd={event => {
      const start = touch.current; const end = event.changedTouches[0]; touch.current = null;
      if (start && end && event.touches.length === 0 && Math.abs(end.clientX - start.clientX) > 60 && Math.abs(end.clientY - start.clientY) < 60) move(end.clientX < start.clientX ? 1 : -1);
    }}>
      {error ? <p role="alert">{error}</p> : source?.id === id ? <img src={source.url} alt={photo?.name} onError={() => setError("Không thể hiển thị ảnh.")} /> : <p role="status">Đang tải ảnh…</p>}
    </div>
    <div className="gallery-lightbox-toolbar"><button aria-label="Ảnh trước" disabled={saving || index <= 0} onClick={() => move(-1)}>←</button><button aria-label="Ảnh tiếp theo" disabled={saving || index >= photos.length - 1} onClick={() => move(1)}>→</button></div>
    <p>{photo?.journal?.title || photo?.name}</p><p className="gallery-exif">{formatExif(photo?.metadata)}</p>
    {photo && <PhotoJournal key={photo.id} photo={photo} onSave={onSaveJournal} onEditStateChange={setJournalEdit} />}
    {photo && <FilmRecipe key={`recipe-${photo.id}`} photoId={photo.id} recipe={photo.recipe} onSave={values => onSaveRecipe(photo.id, values)} onEditStateChange={setRecipeEdit} />}
  </dialog>;
}
