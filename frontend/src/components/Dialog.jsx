import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Dialog({ open, title, description, onClose, children, footer, size = 'default' }) {
  const panelRef = useRef(null);
  // `onClose` is usually an inline arrow function, so its identity changes on every
  // render. Keeping it in a ref lets the effect below depend on `open` alone: otherwise
  // every keystroke inside the dialog re-ran the effect and pulled focus back to the
  // first field.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKeyDown);

    const firstField =
      panelRef.current?.querySelector('.dialog-body input, .dialog-body select, .dialog-body textarea, .dialog-body button') ??
      panelRef.current;
    firstField?.focus();

    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="dialog-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <div
        className={`dialog dialog--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        ref={panelRef}
        tabIndex={-1}
      >
        <div className="dialog-head">
          <div>
            <h2 className="dialog-title" id="dialog-title">{title}</h2>
            {description ? <p className="dialog-description">{description}</p> : null}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer ? <div className="dialog-footer">{footer}</div> : null}
      </div>
    </div>
  );
}
