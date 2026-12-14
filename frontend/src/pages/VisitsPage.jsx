import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextArea, TextInput } from '../components/Form';
import { LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';

import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatDate, formatNumber, todayDateOnly } from '../utils/format';

export default function VisitsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ assignmentId: '', visitDate: '', generalNotes: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(() => ({ search: debouncedSearch, status, pageSize: 100 }), [debouncedSearch, status]);
  const visits = useListResource(api.listVisits, params);
  const assignments = useListResource(api.listAssignments, { pageSize: 100 });

  const openAssignments = (assignments.data?.items ?? []).filter(
    (assignment) => !['completed', 'cancelled'].includes(assignment.status)
  );

  const openCreate = () => {
    setForm({
      assignmentId: String(openAssignments[0]?.assignmentId ?? ''),
      visitDate: todayDateOnly(),
      generalNotes: '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const created = await api.createVisit({
        assignmentId: Number(form.assignmentId),
        visitDate: form.visitDate,
        generalNotes: form.generalNotes || null,
      });
      setDialogOpen(false);
      navigate(`/visits/${created.visitId}`);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Visit',
      render: (visit) => (
        <>
          <span className="cell-strong">{visit.campaignName}</span>
          <span className="cell-muted">{visit.brandName} · {visit.branchName}</span>
        </>
      ),
    },
    { header: 'Shopper', render: (visit) => visit.shopperName },
    {
      header: 'Visit date',
      className: 'cell-nowrap',
      render: (visit) => (
        <>
          <span>{formatDate(visit.visitDate)}</span>
          <span className="cell-muted">Visit {visit.visitNumber}</span>
        </>
      ),
    },
    { header: 'Responses', align: 'right', render: (visit) => formatNumber(visit.responseCount) },
    { header: 'Status', render: (visit) => <StatusPill status={visit.status} /> },
    {
      header: '',
      align: 'right',
      render: (visit) => (
        <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); navigate(`/visits/${visit.visitId}`); }}>
          Open
        </button>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Visits"
        description="Each visit is evaluated against the criteria configured for its campaign, then submitted for review."
        actions={
          <Can permission={PERMISSIONS.visitsCreate}>
            <button
              type="button"
              className="button button--primary"
              onClick={openCreate}
              disabled={openAssignments.length === 0 && assignments.status === 'success'}
              title={openAssignments.length === 0 && assignments.status === 'success' ? 'Every assignment is closed; create an assignment first.' : undefined}
            >
              <Plus size={15} aria-hidden="true" />
              Record visit
            </button>
          </Can>
        }
      />

      <Section title="Visit log" description="Drafts can still be edited; submitted visits are locked and move into review.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search by shopper, campaign or branch"
          actions={<span className="panel-meta">{formatNumber(visits.data?.meta?.total ?? 0)} visits</span>}
        >
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="awaiting_review">Awaiting review</option>
            <option value="correction_required">Correction required</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </Select>
        </Toolbar>

        {visits.status === 'error' ? <LoadError error={visits.error} onRetry={visits.reload} /> : null}
        {visits.status === 'loading' ? <LoadingRows /> : null}
        {visits.status === 'success' ? (
          <DataTable
            label="Visits"
            columns={columns}
            rows={visits.data.items}
            rowKey={(visit) => visit.visitId}
            onRowClick={(visit) => navigate(`/visits/${visit.visitId}`)}
            empty={<div className="empty-state"><p className="empty-title">No visits to show.</p><p className="empty-copy">Adjust the status filter, or record a visit for an open assignment.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={dialogOpen}
        title="Record a visit"
        description="Only assignments that are still open are listed."
        onClose={() => setDialogOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="visit-form" className="button button--primary" disabled={saving || !form.assignmentId}>
              {saving ? 'Creating…' : 'Create visit'}
            </button>
          </>
        }
      >
        <form id="visit-form" className="form-grid" onSubmit={submit}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          <Field label="Assignment" htmlFor="visit-assignment" required className="field--full">
            <Select id="visit-assignment" value={form.assignmentId} onChange={(event) => setForm({ ...form, assignmentId: event.target.value })} required>
              <option value="" disabled>Select an assignment</option>
              {openAssignments.map((assignment) => (
                <option key={assignment.assignmentId} value={assignment.assignmentId}>
                  {assignment.shopperName} — {assignment.campaignName} ({assignment.branchName})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Visit date" htmlFor="visit-date" required>
            <TextInput id="visit-date" type="date" value={form.visitDate} onChange={(event) => setForm({ ...form, visitDate: event.target.value })} required />
          </Field>
          <Field label="General notes" htmlFor="visit-notes" className="field--full">
            <TextArea id="visit-notes" value={form.generalNotes} onChange={(event) => setForm({ ...form, generalNotes: event.target.value })} maxLength={5000} />
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
