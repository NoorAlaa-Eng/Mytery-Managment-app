const TONES = {
  active: 'positive',
  approved: 'positive',
  completed: 'positive',
  paid: 'positive',
  assigned: 'info',
  submitted: 'info',
  awaiting_review: 'info',
  in_progress: 'warning',
  correction_required: 'warning',
  pending: 'warning',
  partially_paid: 'warning',
  invited: 'warning',
  cancelled: 'critical',
  rejected: 'critical',
  failed: 'critical',
  overdue: 'critical',
  disabled: 'critical',
  issued: 'info',
  draft: 'neutral',
  void: 'neutral',
  inactive: 'neutral',
};

export default function StatusPill({ status }) {
  const tone = TONES[status] ?? 'neutral';
  const label = String(status ?? 'unknown').replaceAll('_', ' ');

  return (
    <span className={`status status--${tone}`}>
      <span className="status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
