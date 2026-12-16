import { useEffect, useRef, type ReactNode } from 'react';

interface Props { open: boolean; title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }

// Wraps <m-dialog>: `open` shows it, and Escape, the scrim or `close()` call onClose. Children render only while open.
export function Dialog({ open, title, onClose, children, actions }: Props) {
  const el = useRef<any>(null);
  useEffect(() => {
    const d = el.current;
    if (!d) return;
    if (open && !d.open) d.show();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = el.current;
    d?.addEventListener('close', onClose);
    return () => d?.removeEventListener('close', onClose);
  }, [onClose]);
  return (
    <m-dialog ref={el} headline={title}>
      <div className="dialog-body">{open && children}</div>
      <div slot="actions">{actions}</div>
    </m-dialog>
  );
}
