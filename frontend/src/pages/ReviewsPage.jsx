import { useState } from 'react';
import EmergencyReasonDialog from '../auth/EmergencyReasonDialog';
import { EMERGENCY_PERMISSIONS, PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextArea } from '../components/Form';
import { DetailGrid, LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import { useListResource } from '../hooks/useListResource';
import { api } from '../services/api';
import { formatDate, formatNumber } from '../utils/format';

export default function ReviewsPage() {
  const [tab, setTab] = useState('queue');
  const [notice, setNotice] = useState(null);
  const [selected, setSelected] = useState(null);
  const [visitDetail, setVisitDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [decision, setDecision] = useState('approved');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const { hasPermission, canUseEmergency } = usePermission();
  const canDecide = hasPermission(PERMISSIONS.reviewsDecide);
  const canBreakGlass = canUseEmergency(EMERGENCY_PERMISSIONS.reviewsDecide);

  const queue = useListResource(api.reviewQueue, { pageSize: 100 });
  const history = useListResource(api.listReviews, { pageSize: 100 });

  const openReview = async (row) => {
    setSelected(row);
    setDecision('approved');
    setFeedback('');
    setError(null);
    setVisitDetail(null);
    setLoadingDetail(true);
    try {
      const data = await api.getVisit(row.visitId);
      setVisitDetail(data);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const submitDecision = async (emergencyReason) => {
    setSaving(true);
    setError(null);
    try {
      await api.createReview(
        { visitId: selected.visitId, decision, feedback: feedback || null },
        { emergencyReason }
      );
      setNotice(`Review recorded for visit ${selected.visitNumber}.`);
      setReasonOpen(false);
      setSelected(null);
      setVisitDetail(null);
      queue.reload();
      history.reload();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSaving(false);
    }
  };

  const recordDecision = async (event) => {
    event.preventDefault();
    if (!selected || saving) return;
    if (!canDecide) {
      // Break-glass only: the reason dialog performs the submission.
      setReasonOpen(true);
      return;
    }
    await submitDecision(null);
  };

  const queueColumns = [
    {
      header: 'Report',
      render: (row) => (
        <>
          <span className="cell-strong">{row.campaignName}</span>
          <span className="cell-muted">{row.brandName} · {row.branchName}</span>
        </>
      ),
    },
    { header: 'Shopper', render: (row) => row.shopperName },
    {
      header: 'Submitted',
      className: 'cell-nowrap',
      render: (row) => (
        <>
          <span>{formatDate(row.submittedAt)}</span>
          <span className="cell-muted">Visit {row.visitNumber}</span>
        </>
      ),
    },
    { header: 'Responses', align: 'right', render: (row) => formatNumber(row.responseCount) },
    {
      header: 'State',
      render: (row) => (row.awaitingReview ? <StatusPill status="submitted" /> : <StatusPill status={row.latestDecision} />),
    },
    {
      header: '',
      align: 'right',
      render: (row) => (
        <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); openReview(row); }}>
          Review
        </button>
      ),
    },
  ];

  const historyColumns = [
    { header: 'Decision', render: (row) => <StatusPill status={row.decision} /> },
    { header: 'Round', align: 'right', render: (row) => formatNumber(row.reviewRound) },
    {
      header: 'Report',
      render: (row) => (
        <>
          <span className="cell-strong">{row.campaignName}</span>
          <span className="cell-muted">{row.branchName} · {row.shopperName}</span>
        </>
      ),
    },
    { header: 'Reviewer', render: (row) => row.reviewerName },
    { header: 'Date', render: (row) => formatDate(row.reviewedAt), className: 'cell-nowrap' },
    { header: 'Feedback', render: (row) => row.feedback ?? <span className="muted">—</span> },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Report reviews"
        description="Approve submitted reports or return them for correction. Every decision is appended as a new review round."
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <div className="inline-list" aria-label="Review views">
        <button
          type="button"
          aria-pressed={tab === 'queue'}
          className={`button ${tab === 'queue' ? 'button--primary' : 'button--ghost'}`}
          onClick={() => setTab('queue')}
        >
          Review queue ({formatNumber(queue.data?.meta?.total ?? 0)})
        </button>
        <button
          type="button"
          aria-pressed={tab === 'history'}
          className={`button ${tab === 'history' ? 'button--primary' : 'button--ghost'}`}
          onClick={() => setTab('history')}
        >
          Decision history
        </button>
      </div>

      {tab === 'queue' ? (
        <Section title="Awaiting decision" description="Submitted visits without approval, oldest first.">
          {queue.status === 'error' ? <LoadError error={queue.error} onRetry={queue.reload} /> : null}
          {queue.status === 'loading' ? <LoadingRows /> : null}
          {queue.status === 'success' ? (
            <DataTable
              label="Review queue"
              columns={queueColumns}
              rows={queue.data.items}
              rowKey={(row) => row.visitId}
              onRowClick={openReview}
              empty={<div className="empty-state"><p className="empty-title">Nothing waiting for review.</p><p className="empty-copy">Submitted reports appear here until they are approved.</p></div>}
            />
          ) : null}
        </Section>
      ) : (
        <Section title="Decision history" description="Append-only log of every review round.">
          {history.status === 'error' ? <LoadError error={history.error} onRetry={history.reload} /> : null}
          {history.status === 'loading' ? <LoadingRows /> : null}
          {history.status === 'success' ? (
            <DataTable
              label="Review history"
              columns={historyColumns}
              rows={history.data.items}
              rowKey={(row) => row.reviewId}
              onRowClick={(row) => { setSelected(row); setVisitDetail(null); setError(null); }}
              empty={<div className="empty-state"><p className="empty-title">No decisions recorded yet.</p></div>}
            />
          ) : null}
        </Section>
      )}

      <Dialog
        open={Boolean(selected)}
        size="wide"
        title={visitDetail ? `Review visit ${visitDetail.visitNumber}` : 'Review report'}
        description={selected ? `${selected.campaignName} · ${selected.brandName} · ${selected.shopperName}` : undefined}
        onClose={() => { setSelected(null); setVisitDetail(null); }}
        footer={
          selected?.visitId && visitDetail ? (
            <>
              <button type="button" className="button button--ghost" onClick={() => { setSelected(null); setVisitDetail(null); }} disabled={saving}>
                Cancel
              </button>
              {canDecide ? (
                <button type="submit" form="review-form" className="button button--primary" disabled={saving}>
                  {saving ? 'Recording…' : 'Record decision'}
                </button>
              ) : canBreakGlass ? (
                <button type="button" className="button button--primary" onClick={() => setReasonOpen(true)} disabled={saving}>
                  Record with emergency reason
                </button>
              ) : null}
            </>
          ) : (
            <button type="button" className="button button--ghost" onClick={() => { setSelected(null); setVisitDetail(null); }}>Close</button>
          )
        }
      >
        {loadingDetail ? <LoadingRows rows={4} /> : null}
        {error ? <Notice tone="critical">{error}</Notice> : null}

        {visitDetail ? (
          <div className="stack">
            <DetailGrid
              items={[
                { label: 'Visit date', value: formatDate(visitDetail.visitDate) },
                { label: 'Submitted', value: visitDetail.submittedAt ? formatDate(visitDetail.submittedAt) : 'Draft' },
                { label: 'Status', value: <StatusPill status={visitDetail.status} /> },
                { label: 'Criteria', value: formatNumber(visitDetail.criteria.length) },
              ]}
            />
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Responses</h3>
                </div>
              </div>
              <div className="score-grid">
                {visitDetail.criteria.map((criterion) => (
                  <div className="score-item" key={criterion.campaignCriterionId}>
                    <div className="score-item-head">
                      <span className="score-name">{criterion.criterionName}</span>
                      <span className="score-meta">
                        {criterion.responseType === 'score'
                          ? `Score ${criterion.response?.score ?? '—'} / ${formatNumber(criterion.maxScore)}`
                          : criterion.response?.answerValue ?? 'No answer'}
                      </span>
                    </div>
                    {criterion.response?.comments ? <p className="score-meta">{criterion.response.comments}</p> : null}
                  </div>
                ))}
              </div>
            </div>

            {visitDetail.reviews.length > 0 ? (
              <div className="panel" style={{ boxShadow: 'none' }}>
                <div className="panel-head">
                  <div>
                    <h3 className="panel-title">Earlier rounds</h3>
                    <p className="panel-sub">Kept for audit; new decisions append a round.</p>
                  </div>
                </div>
                <div className="panel-body">
                  <div className="pipeline">
                    {visitDetail.reviews.map((review) => (
                      <div className="pipeline-row" key={review.reviewId}>
                        <span className="pipeline-label">
                          Round {review.reviewRound} · <StatusPill status={review.decision} />
                        </span>
                        <span className="panel-meta">
                          {review.reviewerName} · {formatDate(review.reviewedAt)}
                          {review.feedback ? ` — ${review.feedback}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {['awaiting_review', 'correction_required'].includes(visitDetail.status) && !canDecide && !canBreakGlass ? (
              <Notice tone="warning" title="Your role cannot record review decisions">
                Report decisions belong to the quality reviewer. Ask an administrator if a decision is needed.
              </Notice>
            ) : null}

            {['awaiting_review', 'correction_required'].includes(visitDetail.status) && (canDecide || canBreakGlass) ? (
              <form id="review-form" className="form-grid" onSubmit={recordDecision}>
                {!canDecide ? (
                  <div className="field field--full">
                    <Notice tone="warning" title="Break-glass required">
                      Your role does not hold the review permission. Submitting this decision requires an explicit
                      reason and is recorded as an emergency.
                    </Notice>
                  </div>
                ) : null}
                <Field label="Decision" htmlFor="review-decision" required>
                  <Select id="review-decision" value={decision} onChange={(event) => setDecision(event.target.value)}>
                    <option value="approved">Approve report</option>
                    <option value="correction_required">Request correction</option>
                    <option value="rejected">Reject report</option>
                  </Select>
                </Field>
                <Field
                  label="Feedback"
                  htmlFor="review-feedback"
                  className="field--full"
                  hint={decision === 'approved' ? 'Optional when approving.' : 'Required when returning or rejecting a report.'}
                >
                  <TextArea id="review-feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={5000} />
                </Field>
              </form>
            ) : (
              <Notice tone="positive" title="Decision already final">
                This report has a final decision, so no further review round can be recorded.
              </Notice>
            )}
          </div>
        ) : null}

        <EmergencyReasonDialog
          open={reasonOpen}
          title="Record a review decision"
          description={selected ? `Visit ${selected.visitNumber} ? ${selected.decision ? 'decision' : 'report'}` : undefined}
          confirmLabel="Record decision"
          error={error}
          pending={saving}
          onCancel={() => setReasonOpen(false)}
          onConfirm={submitDecision}
        />

        {selected && !visitDetail && !loadingDetail ? (
          <DetailGrid
            items={[
              { label: 'Decision', value: <StatusPill status={selected.decision} /> },
              { label: 'Round', value: formatNumber(selected.reviewRound) },
              { label: 'Reviewer', value: selected.reviewerName },
              { label: 'Reviewed', value: formatDate(selected.reviewedAt) },
              { label: 'Feedback', value: selected.feedback ?? '—' },
            ]}
          />
        ) : null}
      </Dialog>
    </div>
  );
}
