import { useId, useState, type FormEvent } from 'react';
import { toApiError } from '../api/client';
import { Alert } from '../components/ui';

const MAX_REASON = 300;

interface Props {
  /** Chữ trên nút, cũng là tên thao tác */
  label: string;
  tone?: 'primary' | 'danger' | 'outline';
  /** Hậu quả của thao tác, hiện khi mở ô nhập lý do */
  warning?: string;
  onConfirm: (reason: string) => Promise<unknown>;
  /** Gọi sau khi thành công (tải lại dữ liệu, báo kết quả) */
  onDone: (result: unknown) => void;
}

/** Nút thao tác quản trị: bấm mở ô nhập lý do (bắt buộc, ghi vào nhật ký), xác nhận mới gửi */
export default function ReasonAction({ label, tone = 'outline', warning, onConfirm, onDone }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setOpen(false);
    setReason('');
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    if (!text) {
      setError('Hãy ghi lý do.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await onConfirm(text);
      close();
      onDone(result);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className={`btn btn--sm btn--${tone}`} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }

  return (
    <form className="reason-form" onSubmit={submit}>
      {warning && <p className="reason-form__warning">{warning}</p>}
      <label className="label" htmlFor={id}>
        Lý do {label.toLowerCase()} (ghi vào nhật ký)
      </label>
      <textarea
        id={id}
        className="input"
        rows={2}
        maxLength={MAX_REASON}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setError(null);
        }}
        autoFocus
      />
      {error && <Alert>{error}</Alert>}
      <div className="reason-form__actions">
        <button type="submit" className={`btn btn--sm btn--${tone === 'outline' ? 'primary' : tone}`} disabled={busy}>
          {busy ? 'Đang xử lý…' : `Xác nhận: ${label.toLowerCase()}`}
        </button>
        <button type="button" className="btn btn--sm btn--link" onClick={close} disabled={busy}>
          Hủy
        </button>
      </div>
    </form>
  );
}
