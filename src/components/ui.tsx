import { useEffect, useRef, type ReactNode } from 'react';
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
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useDragToDismiss(headRef, bodyRef, onClose);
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
      style={drag.offset ? { transform: `translateY(${drag.offset}px)`, transition: drag.animate ? 'transform 0.2s ease' : 'none' } : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="sheet-inner">
          <header className="sheet-head" ref={headRef}>
            <span className="grabber" aria-hidden="true" />
            <h2>{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>
          <div className="sheet-body" ref={bodyRef}>
            {children}
          </div>
          {footer && <footer className="sheet-foot">{footer}</footer>}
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

export const num = (v: string): number | undefined => {
  if (v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
