import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Book } from '../lib/types';
import { useDragToDismiss } from '../lib/gestures';

/** Book cover image, or a typeset placeholder when there is none (or it fails to load). */
export function Cover({ book, size = 'md' }: { book: Pick<Book, 'title' | 'author' | 'coverUrl'>; size?: 'sm' | 'md' | 'lg' }) {
  const hue = [...book.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <div className={`cover cover-${size}`} style={{ ['--cover-hue' as string]: hue }}>
      {book.coverUrl ? (
        <img
          src={book.coverUrl}
          alt=""
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).hidden = true;
          }}
        />
      ) : null}
      <div className="cover-fallback" aria-hidden="true">
        <span className="cover-title">{book.title}</span>
        {size !== 'sm' && <span className="cover-author">{book.author}</span>}
      </div>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'}>
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Modal panel: a bottom sheet on phones (drag it down to close), a centred dialog on wider screens. */
interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Tapping outside the sheet does nothing (for sheets you type into). */
  keepOpenOnOutsideTap?: boolean;
  /** When true, closing without saving (×, Escape, drag down) asks before discarding. */
  unsaved?: boolean;
}

export function Sheet({ open, onClose, title, children, footer, keepOpenOnOutsideTap, unsaved }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const requestClose = () => (unsaved ? setConfirming(true) : onClose());
  useDragToDismiss(ref, headRef, bodyRef, onClose, () => {
    if (!unsaved) return true;
    setConfirming(true);
    return false;
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !keepOpenOnOutsideTap) requestClose();
      }}
    >
      {open && (
        <div className="sheet-inner">
          <header className="sheet-head" ref={headRef}>
            <span className="grabber" aria-hidden="true" />
            <h2>{title}</h2>
            <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close">
              ×
            </button>
          </header>
          <div className="sheet-body" ref={bodyRef}>
            {children}
          </div>
          {confirming ? (
            <footer className="sheet-foot sheet-confirm" role="alertdialog" aria-label="Discard what you wrote?">
              <span className="small">Discard what you wrote?</span>
              <button type="button" className="btn ghost" autoFocus onClick={() => setConfirming(false)}>
                Keep writing
              </button>
              <button type="button" className="btn danger" onClick={onClose}>
                Discard
              </button>
            </footer>
          ) : (
            footer && <footer className="sheet-foot">{footer}</footer>
          )}
        </div>
      )}
    </dialog>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
