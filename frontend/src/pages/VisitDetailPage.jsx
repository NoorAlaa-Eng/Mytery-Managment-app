import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Field, Select, TextArea, TextInput } from '../components/Form';
import { DetailGrid, LoadError, LoadingRows, Notice } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

export default function VisitDetailPage() {
  const { id } = useParams();
  const visitId = Number(id);
  const visit = useApiResource(useCallback(() => api.getVisit(visitId), [visitId]));

  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [missing, setMissing] = useState([]);

  useEffect(() => {
    if (!visit.data) return;
    const next = {};
    visit.data.criteria.forEach((criterion) => {
      next[criterion.campaignCriterionId] = {
        score: criterion.response?.score === null || criterion.response?.score === undefined ? '' : String(criterion.response.score),
        answerValue: criterion.response?.answerValue ?? '',
        comments: criterion.response?.comments ?? '',
      };
    });
    setValues(next);
  }, [visit.data]);

  const isDraft = visit.data?.status === 'draft';

  const answeredCount = useMemo(
    () =>
      Object.values(values).filter(
        (value) => value.score !== '' || (value.answerValue !== '' && value.answerValue !== null)
      ).length,
    [values]
  );

  const buildResponses = () =>
    (visit.data?.criteria ?? []).map((criterion) => {
      const value = values[criterion.campaignCriterionId] ?? {};
      const isScore = criterion.responseType === 'score';
      const hasScore = isScore && value.score !== '' && value.score !== undefined;
      const hasAnswer = !isScore && value.answerValue;
      return {
        campaignCriterionId: criterion.campaignCriterionId,
        score: hasScore ? Number(value.score) : null,
        answerValue: hasAnswer ? value.answerValue : null,
        comments: value.comments || null,
      };
    });

  const saveDraft = async (showNotice = true) => {
    setError(null);
    setMissing([]);
    const responses = buildResponses();
    if (responses.length === 0) {
      setError('Add at least one response before saving.');
      return false;
    }
    await api.saveVisitResponses(visitId, responses);
    if (showNotice) setNotice('Draft responses saved.');
    visit.reload();
    return true;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDraft();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    setMissing([]);
    try {
      const saved = await saveDraft(false);
      if (!saved) return null;
      const updated = await api.submitVisit(visitId);
      setNotice('Report submitted for review.');
      visit.reload();
      return updated;
    } catch (submitError) {
      setError(submitError.message);
      if (submitError.details?.missing) setMissing(submitError.details.missing);
      return null;
    } finally {
      setSaving(false);
    }
  };

  if (visit.status === 'error') {
    return (
      <div className="page">
        <PageHeader title="Visit" actions={<Link className="button button--ghost" to="/visits">Back to visits</Link>} />
        <LoadError error={visit.error} onRetry={visit.reload} />
      </div>
    );
  }

  if (visit.status === 'loading' || !visit.data) {
    return (
      <div className="page">
        <PageHeader title="Visit" />
        <section className="panel"><LoadingRows rows={6} /></section>
      </div>
    );
  }

  const data = visit.data;

  return (
    <div className="page">
      <PageHeader
        title={`Visit ${data.visitNumber} · ${data.assignment.campaignName}`}
        description={`${data.assignment.brandName} · ${data.assignment.branchName}, ${data.assignment.city} · ${formatDate(data.visitDate)}`}
        actions={
          <>
            <Link className="button button--ghost" to="/visits">Back to visits</Link>
            {!isDraft ? <Link className="button button--primary" to="/reviews">Open review queue</Link> : null}
          </>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}
      {error ? <Notice tone="critical">{error}</Notice> : null}
      {missing.length > 0 ? <Notice tone="warning" title="Still missing">{missing.join(' · ')}</Notice> : null}

      <section className="panel">
        <DetailGrid
          columns={3}
          items={[
            { label: 'Status', value: <StatusPill status={data.status} /> },
            { label: 'Shopper', value: `${data.assignment.shopperName} · ${data.assignment.shopperPhone}` },
            { label: 'Deadline', value: formatDate(data.assignment.deadline) },
            { label: 'Fee', value: formatCurrency(data.assignment.feeAmount) },
            { label: 'Assignment', value: <StatusPill status={data.assignment.status} /> },
            { label: 'Criteria', value: formatNumber(data.criteria.length) },
            { label: 'Submitted', value: data.submittedAt ? formatDate(data.submittedAt) : 'Not submitted' },
          ]}
        />
        {data.generalNotes ? (
          <div className="panel-body" style={{ borderTop: '1px solid var(--border-soft)' }}>
            <p className="panel-sub" style={{ marginTop: 0 }}>{data.generalNotes}</p>
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Evaluation</h2>
            <p className="panel-sub">
              {isDraft
                ? `Answer the campaign criteria, then submit the report for review. ${formatNumber(answeredCount)} of ${formatNumber(data.criteria.length)} answered.`
                : 'Submitted responses are read-only. Corrections are handled through a new review round or a follow-up visit.'}
            </p>
          </div>
          {isDraft ? (
            <div className="panel-actions">
              <Can permission={PERMISSIONS.visitResponsesSave}>
                <button type="button" className="button button--ghost" onClick={handleSave} disabled={saving}>
                  {saving ? 'Saving…' : 'Save draft'}
                </button>
              </Can>
              <Can permission={PERMISSIONS.visitsSubmit}>
                <button type="button" className="button button--primary" onClick={handleSubmit} disabled={saving}>
                  Submit report
                </button>
              </Can>
            </div>
          ) : null}
        </div>

        <div className="score-grid">
          {data.criteria.map((criterion) => {
            const value = values[criterion.campaignCriterionId] ?? { score: '', answerValue: '', comments: '' };
            const update = (patch) =>
              setValues((previous) => ({
                ...previous,
                [criterion.campaignCriterionId]: { ...value, ...patch },
              }));

            return (
              <div className="score-item" key={criterion.campaignCriterionId}>
                <div className="score-item-head">
                  <span className="score-name">{criterion.criterionName}</span>
                  <span className="score-meta">
                    {criterion.responseType === 'score'
                      ? `Score out of ${formatNumber(criterion.maxScore)} · weight ${formatNumber(criterion.weight)}`
                      : criterion.responseType === 'yes_no'
                        ? `Yes / no · weight ${formatNumber(criterion.weight)}`
                        : 'Narrative · weight 0'}
                    {criterion.isRequired ? ' · required' : ''}
                  </span>
                  {criterion.description ? <span className="score-meta">{criterion.description}</span> : null}
                </div>
                <div className="score-inputs">
                  {isDraft && criterion.responseType === 'score' ? (
                    <Field label="Score" htmlFor={`score-${criterion.campaignCriterionId}`}>
                      <TextInput
                        id={`score-${criterion.campaignCriterionId}`}
                        type="number"
                        min="0"
                        max={criterion.maxScore ?? 5}
                        step="0.5"
                        value={value.score}
                        onChange={(event) => update({ score: event.target.value })}
                        style={{ width: '6.5rem' }}
                      />
                    </Field>
                  ) : null}
                  {isDraft && criterion.responseType === 'yes_no' ? (
                    <Field label="Answer" htmlFor={`answer-${criterion.campaignCriterionId}`}>
                      <Select
                        id={`answer-${criterion.campaignCriterionId}`}
                        value={value.answerValue}
                        onChange={(event) => update({ answerValue: event.target.value })}
                      >
                        <option value="">Not answered</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </Select>
                    </Field>
                  ) : null}
                  {!isDraft ? (
                    <span className="cell-strong numeric">
                      {criterion.responseType === 'score'
                        ? criterion.response?.score ?? '—'
                        : criterion.response?.answerValue ?? '—'}
                    </span>
                  ) : null}
                </div>

                {isDraft ? (
                  <div className="score-comment">
                    {criterion.responseType === 'text' ? (
                      <Field label="Narrative answer" htmlFor={`text-${criterion.campaignCriterionId}`}>
                        <TextArea
                          id={`text-${criterion.campaignCriterionId}`}
                          value={value.answerValue}
                          onChange={(event) => update({ answerValue: event.target.value })}
                          maxLength={5000}
                        />
                      </Field>
                    ) : (
                      <Field label="Comment" htmlFor={`comment-${criterion.campaignCriterionId}`}>
                        <TextInput
                          id={`comment-${criterion.campaignCriterionId}`}
                          value={value.comments}
                          onChange={(event) => update({ comments: event.target.value })}
                          maxLength={5000}
                        />
                      </Field>
                    )}
                  </div>
                ) : criterion.response?.comments ? (
                  <p className="score-comment score-meta">{criterion.response.comments}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Review history</h2>
            <p className="panel-sub">Decision rounds are append-only; earlier rounds are never overwritten.</p>
          </div>
          <span className="panel-meta">{formatNumber(data.reviews.length)} rounds</span>
        </div>
        {data.reviews.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">No review recorded yet.</p>
            <p className="empty-copy">A reviewer will approve the report or return it for corrections.</p>
          </div>
        ) : (
          <div className="panel-body">
            <div className="pipeline">
              {data.reviews.map((review) => (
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
        )}
      </section>
    </div>
  );
}
