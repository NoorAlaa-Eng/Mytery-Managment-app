export function Notice({ tone = 'info', title, children, onDismiss }) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'critical' ? 'alert' : 'status'}>
      <div className="notice-text">
        {title ? <p className="notice-title">{title}</p> : null}
        {children ? <p className="notice-copy">{children}</p> : null}
      </div>
      {onDismiss ? (
        <button type="button" className="notice-dismiss" onClick={onDismiss}>
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

export function DetailGrid({ items, columns = 2 }) {
  return (
    <dl className={`detail-grid detail-grid--${columns}`}>
      {items.filter(Boolean).map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({ title, description, actions, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{title}</h2>
          {description ? <p className="panel-sub">{description}</p> : null}
        </div>
        {actions ? <div className="panel-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function LoadError({ error, onRetry }) {
  return (
    <div className="error-state" role="alert">
      <p className="error-title">Could not load this data</p>
      <p className="error-copy">
        {error?.message ? `${error.message}. ` : ''}Check that the API on port 5000 is running, then try again.
      </p>
      <div className="error-actions">
        <button type="button" className="button button--ghost" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

export function LoadingRows({ rows = 4 }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="skeleton skeleton-line" key={index} style={{ width: `${92 - index * 9}%` }} />
      ))}
    </div>
  );
}
