import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '@/shared/i18n/LangContext';

/** Native <dialog>: focus trap, Esc to close and backdrop come from the browser. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLang();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // No close() on cleanup: unmounting removes the dialog, and in dev StrictMode's extra cleanup would fire
    // a "close" event that immediately dismissed the freshly opened dialog.
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="modal-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="modal__head">
        <h2 id="modal-title">{title}</h2>
        <button type="button" className="modal__x" onClick={onClose} aria-label={t('close')}>✕</button>
      </div>
      <div className="modal__body">{children}</div>
    </dialog>
  );
}
