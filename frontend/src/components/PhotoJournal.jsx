import { useEffect, useState } from "react";
import { JOURNAL_FIELDS } from "../services/journal.js";
import usePhotoDraft from "../hooks/usePhotoDraft.js";

export default function PhotoJournal({ photo, onSave, onEditStateChange }) {
  const { draft, editing, ready, loading, pending, discarding, backupMessage, backupError,
    startEditing, changeField, flushDraft, finishEditing, discardDraft, retryBackup } = usePhotoDraft(photo.id, "journal", photo.journal);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const dirty = editing && JOURNAL_FIELDS.some(({ key }) => (draft[key] || "") !== (photo.journal?.[key] || ""));
  const busy = saving || discarding;
  const navigationBlocked = busy || pending || loading;

  useEffect(() => {
    onEditStateChange({ dirty, saving: navigationBlocked });
  }, [dirty, navigationBlocked, onEditStateChange]);
  useEffect(() => () => onEditStateChange({ dirty: false, saving: false }), [onEditStateChange]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      await flushDraft();
      await onSave(photo.id, draft);
      finishEditing();
      setMessage("Đã lưu nhật ký ảnh.");
    } catch (error) {
      setError(error.message || "Không thể lưu nhật ký. Hãy thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="photo-journal" aria-label="Nhật ký ảnh">
    <h2>Nhật ký ảnh</h2>
    <p className="gallery-exif">Thông tin do bạn nhập, lưu riêng với EXIF và ảnh gốc.</p>
    {editing ? <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {JOURNAL_FIELDS.map(({ key, label, maxLength }) => <label key={key}>
          <span>{label}</span>
          {key === "description" ? <textarea rows={4} maxLength={maxLength} value={draft[key] || ""}
            onChange={event => changeField(key, event.target.value)} /> :
            <input type="text" maxLength={maxLength} value={draft[key] || ""}
              onChange={event => changeField(key, event.target.value)} />}
        </label>)}
        <div className="journal-actions"><button type="submit">{saving ? "Đang lưu…" : "Lưu nhật ký"}</button>
          <button type="button" onClick={() => { setError(""); void discardDraft(); }}>{discarding ? "Đang bỏ bản nháp…" : "Hủy"}</button></div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form> : <>
      {photo.journal?.collection && <p><span className="journal-label">Bộ sưu tập</span>{photo.journal.collection}</p>}
      {photo.journal?.location && <p>{photo.journal.location}</p>}
      {photo.journal?.description && <p className="journal-description">{photo.journal.description}</p>}
      <button type="button" disabled={!ready} onClick={() => { setError(""); setMessage(""); startEditing(); }}>Chỉnh sửa nhật ký</button>
    </>}
    <p role="status">{backupMessage}</p>
    {backupError && <div role="alert"><p>{backupError}</p><button type="button" disabled={busy || pending} onClick={retryBackup}>Thử lại bản nháp</button></div>}
    <p role="status">{message}</p>
  </section>;
}
