export default function EmptyState({ title, children, action }) {
  return (
    <div className="empty-state">
      <p className="empty-title">{title}</p>
      <p className="empty-copy">{children}</p>
      {action}
    </div>
  );
}
