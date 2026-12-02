import { useEffect, useRef, useState } from "react";
import { discardPhotoDraft, readPhotoDraft, savePhotoDraft } from "../services/gallery.js";

// The parent keys each editor by photo ID. Writes are ordered so a late backup
// cannot recreate a draft after Save or Cancel has removed it.
export default function usePhotoDraft(photoId, kind, savedValues) {
  const [draft, setDraft] = useState(savedValues || {});
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [backupMessage, setBackupMessage] = useState("Đang tìm bản nháp…");
  const [backupError, setBackupError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  const currentDraft = useRef(draft);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setBackupError("");
    setLoading(true);
    setBackupMessage("Đang tìm bản nháp…");
    readPhotoDraft(photoId, kind).then(values => {
      if (!active) return;
      if (values) {
        currentDraft.current = values;
        setDraft(values);
        setEditing(true);
      }
      setReady(true);
      setBackupMessage(values ? "Đã khôi phục bản nháp trên trình duyệt." : "");
    }).catch(() => {
      if (active) {
        setBackupMessage("");
        setBackupError("Không thể đọc bản nháp. Hãy thử lại trước khi chỉnh sửa.");
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [photoId, kind, attempt]);

  function startEditing() {
    if (!ready) return;
    currentDraft.current = savedValues || {};
    setDraft(currentDraft.current);
    setBackupError("");
    setBackupMessage("");
    setEditing(true);
  }

  function backup(values) {
    const request = ++revision.current;
    setPending(true);
    setBackupError("");
    setBackupMessage("Đang lưu bản nháp…");
    queue.current = queue.current.catch(() => {}).then(() => savePhotoDraft(photoId, kind, values));
    queue.current.then(() => {
      if (mounted.current && request === revision.current) {
        setPending(false);
        setBackupMessage("Đã lưu bản nháp trên trình duyệt. Chưa lưu vào nhật ký hoặc recipe.");
      }
    }, () => {
      if (mounted.current && request === revision.current) {
        setPending(false);
        setBackupMessage("");
        setBackupError("Chưa sao lưu được bản nháp. Giữ trang này mở và thử lại hoặc lưu chính thức.");
      }
    });
  }

  function changeField(key, value) {
    const values = { ...currentDraft.current, [key]: value };
    currentDraft.current = values;
    setDraft(values);
    backup(values);
  }

  async function flushDraft() {
    // A backup failure must not prevent the user from trying an explicit save.
    await queue.current.catch(() => {});
  }

  function finishEditing() {
    setEditing(false);
    setBackupMessage("");
    setBackupError("");
  }

  async function discardDraft() {
    setDiscarding(true);
    await flushDraft();
    try {
      await discardPhotoDraft(photoId, kind);
      finishEditing();
    } catch {
      setBackupError("Không thể bỏ bản nháp. Nội dung vẫn được giữ để bạn thử lại.");
    } finally {
      setDiscarding(false);
    }
  }

  return { draft, editing, ready, loading, pending, discarding, backupMessage, backupError,
    startEditing, changeField, flushDraft, finishEditing, discardDraft,
    retryBackup: () => ready ? backup(currentDraft.current) : setAttempt(value => value + 1) };
}
