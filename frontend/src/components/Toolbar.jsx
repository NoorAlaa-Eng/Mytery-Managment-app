export default function Toolbar({ search, onSearch, placeholder = 'Search', children, actions }) {
  return (
    <div className="toolbar">
      <div className="toolbar-filters">
        {onSearch ? (
          <input
            type="search"
            className="input toolbar-search"
            value={search ?? ''}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(event) => onSearch(event.target.value)}
          />
        ) : null}
        {children}
      </div>
      {actions ? <div className="toolbar-actions">{actions}</div> : null}
    </div>
  );
}
