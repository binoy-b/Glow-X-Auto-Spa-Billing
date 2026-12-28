import { useEffect, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { useRequestLoading } from './BrandLoader.jsx';

export function PasswordInput({ id, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <input id={id} {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
        aria-pressed={visible}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn icon sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmText = 'Confirm', danger = false, onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onCancel}
      footer={<>
        <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className={'btn' + (danger ? ' danger' : ' primary')} onClick={confirm} disabled={busy}>
          {busy ? 'Please wait…' : confirmText}
        </button>
      </>}>
      <p className="confirm-message">{message}</p>
    </Modal>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return <div id={id} className="field-error" role="alert">{children}</div>;
}

export function Stat({ icon: Icon, tone = 'cyan', label, value, sub, subClass }) {
  return (
    <div className="card stat">
      <div className={`ico i-${tone}`}><Icon size={20} /></div>
      <div className="lbl">{label}</div>
      <div className="val">{value}</div>
      {sub && <div className={'sub ' + (subClass || '')}>{sub}</div>}
    </div>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return <div className={'toast' + (toast.err ? ' err' : '')}>{toast.msg}</div>;
}

export function Empty({ icon: Icon, text }) {
  const isLoading = useRequestLoading();
  if (isLoading) return null;

  return (
    <div className="empty">
      {Icon && <Icon size={36} />}
      <div>{text}</div>
    </div>
  );
}

export function StatusBadge({ status }) {
  const cls = status === 'Paid' ? 'b-green' : status === 'Pending' ? 'b-amber' : 'b-red';
  return <span className={'badge ' + cls}>{status}</span>;
}

import { useCallback } from 'react';
export function useToast() {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 2600);
  }, []);
  return [toast, show];
}
