import { useRef, useState } from "react";
import { inspectBackup, MAX_BACKUP_BYTES, MAX_BACKUP_PHOTOS } from "../services/backupFormat.js";
import { exportGalleryBackup, importGalleryBackup } from "../services/galleryBackup.js";

export default function GalleryBackup({ ready, busy, photos, onRun }) {
  const input = useRef(null);
  const [candidate, setCandidate] = useState(null);
  const [scope, setScope] = useState("all");
  const [collection, setCollection] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const collections = [...new Set(photos.map(photo => photo.journal?.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  const selected = scope === "all" ? photos : scope === "collection"
    ? photos.filter(photo => (photo.journal?.collection || "") === collection)
    : photos.filter(photo => selectedIds.has(photo.id));
  const originalBytes = selected.reduce((total, photo) => total + (photo.size || 0), 0);
  const tooLarge = selected.length > MAX_BACKUP_PHOTOS || originalBytes >= MAX_BACKUP_BYTES;

  function togglePhoto(id, checked) {
    setSelectedIds(current => {
      const next = new Set(current);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  }

  function chooseFile(file) {
    if (!file) return;
    setCandidate(null);
    void onRun(async progress => {
      progress("Đang đọc thông tin sao lưu…");
      const archive = await inspectBackup(file);
      setCandidate({ file, count: archive.entries.length, size: archive.size });
      return { message: "Đã đọc thông tin sao lưu. Chọn Nhập để kiểm tra ảnh và khôi phục." };
    });
  }

  function exportBackup() {
    if (!selected.length || tooLarge) return;
    const ids = selected.map(photo => photo.id);
    void onRun(async progress => {
      progress("Đang mở thư viện để sao lưu…");
      const blob = await exportGalleryBackup((done, total) => progress(`Đang đóng gói ảnh ${done} / ${total}…`), ids);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `fujiframe-${new Date().toISOString().replaceAll(":", "-")}.fujiframe`;
      document.body.append(link);
      try { link.click(); } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      return { message: "Đã tạo bản sao lưu và gửi yêu cầu tải xuống. Kiểm tra tệp trong thư mục tải xuống của trình duyệt." };
    });
  }

  function importBackup() {
    if (!candidate) return;
    void onRun(async progress => {
      progress("Đang kiểm tra bản sao lưu…");
      const count = await importGalleryBackup(candidate.file,
        (done, total) => progress(`Đang kiểm tra ảnh ${done} / ${total}…`));
      setCandidate(null);
      return { changed: true, message: `Đã nhập ${count} ảnh từ bản sao lưu. Ảnh có sẵn được giữ nguyên.` };
    });
  }

  return <details className="gallery-backup">
    <summary>Sao lưu thư viện</summary>
    <p>Chọn phạm vi sao lưu bên dưới, độc lập với bộ lọc Gallery. Tệp chứa ảnh gốc với EXIF, nhật ký, Film Recipe và bản nháp. Xử lý hoàn toàn trên trình duyệt.</p>
    <p>Tối đa 256 MiB / 500 ảnh mỗi tệp. Lưu bản sao ở nơi riêng tư; tệp không được mã hóa.</p>
    <fieldset className="backup-selection" disabled={!ready || busy}>
      <legend>Ảnh cần sao lưu</legend>
      <label>Phạm vi sao lưu
        <select value={scope} onChange={event => setScope(event.target.value)}>
          <option value="all">Toàn bộ Gallery</option>
          <option value="collection">Theo bộ sưu tập</option>
          <option value="manual">Chọn từng ảnh</option>
        </select>
      </label>
      {scope === "collection" && <label>Bộ sưu tập sao lưu
        <select value={collection} onChange={event => setCollection(event.target.value)}>
          <option value="">Ảnh chưa có bộ sưu tập</option>
          {collection && !collections.includes(collection) && <option value={collection}>{collection} (không còn ảnh)</option>}
          {collections.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>}
      {scope === "manual" && <>
        <div className="journal-actions">
          <button type="button" className="read-button" onClick={() => setSelectedIds(new Set(photos.map(photo => photo.id)))}>Chọn tất cả ảnh</button>
          <button type="button" className="read-button" onClick={() => setSelectedIds(new Set())}>Bỏ chọn tất cả</button>
        </div>
        <div className="backup-photo-list" role="group" aria-label="Chọn ảnh để sao lưu">
          {photos.map(photo => <label key={photo.id}>
            <input type="checkbox" checked={selectedIds.has(photo.id)} onChange={event => togglePhoto(photo.id, event.target.checked)} />
            <span>{photo.journal?.title || photo.name}<small>{photo.name}{photo.journal?.collection ? ` · ${photo.journal.collection}` : ""}</small></span>
          </label>)}
        </div>
      </>}
    </fieldset>
    <p role="status">Đã chọn {selected.length} ảnh · {(originalBytes / 1024 / 1024).toFixed(2)} MiB ảnh gốc. Tệp xuất sẽ lớn hơn do có thông tin nhật ký và bản nháp.</p>
    {tooLarge && <p role="alert">Lựa chọn vượt giới hạn sao lưu. Hãy chọn ít ảnh hơn và xuất thành nhiều tệp.</p>}
    <div className="journal-actions">
      <button type="button" className="read-button" disabled={!ready || busy || !selected.length || tooLarge} onClick={exportBackup}>Xuất bản sao lưu</button>
      <button type="button" className="read-button" disabled={!ready || busy} onClick={() => input.current.click()}>Chọn bản sao lưu</button>
    </div>
    <input ref={input} type="file" accept=".fujiframe" aria-label="Chọn tệp sao lưu Gallery" hidden
      onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = ""; }} />
    {candidate && <div className="backup-preview">
      <p><strong>{candidate.file.name}</strong> · {candidate.count} ảnh · {candidate.size < 1024 * 1024
        ? `${(candidate.size / 1024).toFixed(1)} KiB` : `${(candidate.size / 1024 / 1024).toFixed(2)} MiB`}</p>
      <p>Nhập sẽ thêm bản sao với ID mới. Nhập lại cùng tệp sẽ tạo ảnh trùng; ảnh có sẵn không bị ghi đè.</p>
      <div className="journal-actions">
        <button type="button" className="read-button" disabled={busy} onClick={importBackup}>Nhập {candidate.count} ảnh</button>
        <button type="button" className="read-button" disabled={busy} onClick={() => setCandidate(null)}>Bỏ chọn tệp</button>
      </div>
    </div>}
  </details>;
}
