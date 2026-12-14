import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { DetailGrid, LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';

import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useListResource } from '../hooks/useListResource';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber, todayDateOnly } from '../utils/format';

const NEXT_STATUS = {
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export default function AssignmentsPage() {
  const { hasPermission } = usePermission();
  const canUpdate = hasPermission(PERMISSIONS.assignmentsUpdate);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [overdue, setOverdue] = useState(searchParams.get('overdue') === 'true');
  const [notice, setNotice] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ campaignId: '', campaignBranchId: '', shopperId: '', assignedDate: '', deadline: '', feeAmount: '' });
  const [campaignBranches, setCampaignBranches] = useState([]);
  const [branchLoading, setBranchLoading] = useState(false);
  const [branchLoadError, setBranchLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailStatus, setDetailStatus] = useState('');
  const [detailFee, setDetailFee] = useState('');
  const [detailDeadline, setDetailDeadline] = useState('');
  const [detailError, setDetailError] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, status, overdue: overdue ? 'true' : undefined, pageSize: 100 }),
    [debouncedSearch, status, overdue]
  );
  const assignments = useListResource(api.listAssignments, params);
  const campaigns = useListResource(api.listCampaigns, { status: 'active', pageSize: 100 });
  const shoppers = useListResource(api.listShoppers, { status: 'active', pageSize: 100 });

  useEffect(() => {
    if (!form.campaignId) {
      setCampaignBranches([]);
      setBranchLoadError(null);
      return undefined;
    }
    let active = true;
    setBranchLoading(true);
    setBranchLoadError(null);
    api
      .getCampaign(Number(form.campaignId))
      .then((campaign) => {
        if (active) setCampaignBranches(campaign.branches);
      })
      .catch((error) => {
        if (active) {
          setCampaignBranches([]);
          setBranchLoadError(error.message);
        }
      })
      .finally(() => {
        if (active) setBranchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [form.campaignId]);

  const openCreate = () => {
    const today = todayDateOnly();
    setForm({
      campaignId: String(campaigns.data?.items?.[0]?.campaignId ?? ''),
      campaignBranchId: '',
      shopperId: String(shoppers.data?.items?.[0]?.shopperId ?? ''),
      assignedDate: today,
      deadline: today,
      feeAmount: '',
    });
    setFormError(null);
    setCreateOpen(true);
  };

  const openDetail = async (assignment) => {
    setDetail({ loading: true, assignment: null });
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await api.getAssignment(assignment.assignmentId);
      setDetail({ loading: false, assignment: data });
      setDetailStatus(data.status);
      setDetailFee(String(data.feeAmount));
      setDetailDeadline(data.deadline);
    } catch (error) {
      setDetail({ loading: false, assignment: null, error: error.message });
    } finally {
      setDetailLoading(false);
    }
  };

  const createAssignment = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await api.createAssignment({
        campaignBranchId: Number(form.campaignBranchId),
        shopperId: Number(form.shopperId),
        assignedDate: form.assignedDate,
        deadline: form.deadline,
        feeAmount: Number(form.feeAmount),
      });
      setCreateOpen(false);
      setNotice('Assignment created.');
      assignments.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = async () => {
    if (!detail?.assignment) return;
    setSavingStatus(true);
    setDetailError(null);
    try {
      const updated = await api.updateAssignment(detail.assignment.assignmentId, {
        status: detailStatus,
        deadline: detailDeadline,
        feeAmount: Number(detailFee),
      });
      setDetail({ loading: false, assignment: updated });
      setDetailStatus(updated.status);
      setDetailFee(String(updated.feeAmount));
      setDetailDeadline(updated.deadline);
      setNotice('Assignment updated.');
      assignments.reload();
    } catch (error) {
      setDetailError(error.message);
    } finally {
      setSavingStatus(false);
    }
  };

  const columns = [
    {
      header: 'Shopper',
      render: (row) => (
        <>
          <span className="cell-strong">{row.shopperName}</span>
          <span className="cell-muted">{row.campaignName}</span>
        </>
      ),
    },
    {
      header: 'Branch',
      render: (row) => (
        <>
          <span>{row.branchName}</span>
          <span className="cell-muted">{row.city}</span>
        </>
      ),
    },
    { header: 'Deadline', className: 'cell-nowrap', render: (row) => (
      <>
        <span className={row.overdue ? 'cell-strong' : undefined}>{formatDate(row.deadline)}</span>
        {row.overdue ? <span className="cell-muted">Overdue</span> : null}
      </>
    ) },
    { header: 'Fee', align: 'right', render: (row) => formatCurrency(row.feeAmount) },
    { header: 'Paid', align: 'right', render: (row) => formatCurrency(row.paidAmount) },
    { header: 'Visits', align: 'right', render: (row) => formatNumber(row.visitCount) },
    { header: 'Status', render: (row) => <StatusPill status={row.status} /> },
  ];

  const detailAssignment = detail?.assignment;
  const allowedStatuses = detailAssignment
    ? (NEXT_STATUS[detailAssignment.status] ?? []).filter(
        (value) =>
          value !== detailAssignment.status &&
          (value !== 'completed' || detailAssignment.completionEligible)
      )
    : [];
  const completionBlocked =
    detailAssignment &&
    detailAssignment.status === 'in_progress' &&
    !detailAssignment.completionEligible;

  return (
    <div className="page">
      <PageHeader
        title="Assignments"
        description="A shopper is assigned to one campaign branch at a time, with a fee and a deadline inside the campaign window."
        actions={
          <Can permission={PERMISSIONS.assignmentsCreate}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New assignment
            </button>
          </Can>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <Section title="Fieldwork queue" description="Deadlines, visit progress and payment position for every assignment.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search shoppers, campaigns or branches"
          actions={<span className="panel-meta">{formatNumber(assignments.data?.meta?.total ?? 0)} assignments</span>}
        >
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <label className="checkbox">
            <input type="checkbox" checked={overdue} onChange={(event) => setOverdue(event.target.checked)} />
            <span>Overdue only</span>
          </label>
        </Toolbar>

        {assignments.status === 'error' ? <LoadError error={assignments.error} onRetry={assignments.reload} /> : null}
        {assignments.status === 'loading' ? <LoadingRows /> : null}
        {assignments.status === 'success' ? (
          <DataTable
            label="Assignments"
            columns={columns}
            rows={assignments.data.items}
            rowKey={(row) => row.assignmentId}
            onRowClick={openDetail}
            empty={<div className="empty-state"><p className="empty-title">No assignments to show.</p><p className="empty-copy">Adjust the status or overdue filter, or create an assignment.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={createOpen}
        title="New assignment"
        description="Only active campaigns and active shoppers are listed."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="assignment-form" className="button button--primary" disabled={saving || !form.campaignBranchId}>
              {saving ? 'Creating…' : 'Create assignment'}
            </button>
          </>
        }
      >
        <form id="assignment-form" className="form-grid" onSubmit={createAssignment}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          {campaigns.status === 'error' ? <div className="field field--full"><Notice tone="critical">Campaigns could not be loaded: {campaigns.error.message}</Notice></div> : null}
          {shoppers.status === 'error' ? <div className="field field--full"><Notice tone="critical">Shoppers could not be loaded: {shoppers.error.message}</Notice></div> : null}
          <Field label="Campaign" htmlFor="assignment-campaign" required className="field--full">
            <Select
              id="assignment-campaign"
              value={form.campaignId}
              onChange={(event) => setForm({ ...form, campaignId: event.target.value, campaignBranchId: '' })}
              required
            >
              <option value="" disabled>{campaigns.status === 'loading' ? 'Loading campaigns…' : 'Select a campaign'}</option>
              {(campaigns.data?.items ?? []).map((campaign) => (
                <option key={campaign.campaignId} value={campaign.campaignId}>
                  {campaign.campaignName} — {campaign.brandName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Campaign branch" htmlFor="assignment-branch" required className="field--full" hint="Only branches attached to the selected campaign are listed.">
            <Select
              id="assignment-branch"
              value={form.campaignBranchId}
              onChange={(event) => setForm({ ...form, campaignBranchId: event.target.value })}
              required
              disabled={campaignBranches.length === 0}
            >
              <option value="" disabled>
                {branchLoading
                  ? 'Loading branches…'
                  : branchLoadError
                    ? 'Branches could not be loaded'
                    : campaignBranches.length === 0
                      ? 'Select a campaign first'
                      : 'Select a branch'}
              </option>
              {campaignBranches.map((branch) => (
                <option key={branch.campaignBranchId} value={branch.campaignBranchId}>
                  {branch.branchName} — {branch.city}
                </option>
              ))}
            </Select>
          </Field>
          {branchLoadError ? <div className="field field--full"><Notice tone="critical">{branchLoadError}</Notice></div> : null}
          <Field label="Shopper" htmlFor="assignment-shopper" required>
            <Select
              id="assignment-shopper"
              value={form.shopperId}
              onChange={(event) => setForm({ ...form, shopperId: event.target.value })}
              required
            >
              <option value="" disabled>Select a shopper</option>
              {(shoppers.data?.items ?? []).map((shopper) => (
                <option key={shopper.shopperId} value={shopper.shopperId}>
                  {shopper.fullName} — {shopper.city}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fee amount (EGP)" htmlFor="assignment-fee" required hint="Shown in Egyptian pounds; never below recorded payments.">
            <TextInput id="assignment-fee" type="number" min="0" step="0.01" value={form.feeAmount} onChange={(event) => setForm({ ...form, feeAmount: event.target.value })} required />
          </Field>
          <Field label="Assigned date" htmlFor="assignment-start" required>
            <TextInput id="assignment-start" type="date" value={form.assignedDate} onChange={(event) => setForm({ ...form, assignedDate: event.target.value })} required />
          </Field>
          <Field label="Deadline" htmlFor="assignment-deadline" required hint="Must fall inside the campaign window.">
            <TextInput id="assignment-deadline" type="date" min={form.assignedDate} value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} required />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        size="wide"
        title="Assignment detail"
        onClose={() => setDetail(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setDetail(null)}>Close</button>
            {canUpdate ? (
              <button type="button" className="button button--primary" onClick={saveDetails} disabled={savingStatus}>
                {savingStatus ? 'Saving…' : 'Save changes'}
              </button>
            ) : null}
          </>
        }
      >
        {detailLoading ? <LoadingRows rows={4} /> : null}
        {detail?.error ? <Notice tone="critical">{detail.error}</Notice> : null}
        {detailAssignment ? (
          <div className="stack">
            <DetailGrid
              items={[
                { label: 'Shopper', value: detailAssignment.shopperName },
                { label: 'Phone', value: detailAssignment.shopperPhone },
                { label: 'Campaign', value: detailAssignment.campaignName },
                { label: 'Branch', value: `${detailAssignment.branchName}, ${detailAssignment.city}` },
                { label: 'Window', value: `${formatDate(detailAssignment.assignedDate)} – ${formatDate(detailAssignment.deadline)}` },
                { label: 'Status', value: <StatusPill status={detailAssignment.status} /> },
                { label: 'Fee', value: formatCurrency(detailAssignment.feeAmount) },
                { label: 'Paid', value: formatCurrency(detailAssignment.paidAmount) },
                { label: 'Outstanding', value: formatCurrency(detailAssignment.outstandingBalance) },
                { label: 'Report approved', value: detailAssignment.reportApproved ? 'Yes' : 'No' },
                { label: 'Completion eligible', value: detailAssignment.completionEligible ? 'Yes' : 'No' },
                { label: 'Payment eligible', value: detailAssignment.eligibleForPayment ? 'Yes' : 'No' },
                { label: 'Visits', value: `${formatNumber(detailAssignment.submittedVisitCount)} submitted of ${formatNumber(detailAssignment.visitCount)}` },
              ]}
            />
            {detailError ? <Notice tone="critical">{detailError}</Notice> : null}
            {completionBlocked ? (
              <Notice tone="warning" title="Completion is blocked">
                Every visit needs an approved review before this assignment can be completed.
                {detailAssignment.completionBlockers?.length
                  ? ` Waiting on: ${detailAssignment.completionBlockers
                      .map((blocker) =>
                        blocker.reason === 'no_visits'
                          ? 'no visits recorded'
                          : `visit ${blocker.visitNumber} (${String(blocker.reason).replaceAll('_', ' ')})`
                      )
                      .join(', ')}.`
                  : ''}
              </Notice>
            ) : null}
            {canUpdate ? (
              <div className="form-grid">
                <Field label="Deadline" htmlFor="assignment-deadline-edit" required>
                  <TextInput
                    id="assignment-deadline-edit"
                    type="date"
                    min={detailAssignment.assignedDate}
                    value={detailDeadline}
                    onChange={(event) => setDetailDeadline(event.target.value)}
                    required
                  />
                </Field>
                <Field label="Fee amount (EGP)" htmlFor="assignment-fee-edit" required hint="Never below the amount already recorded in payments.">
                  <TextInput
                    id="assignment-fee-edit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={detailFee}
                    onChange={(event) => setDetailFee(event.target.value)}
                    required
                  />
                </Field>
                {allowedStatuses.length > 0 ? (
                  <Field label="Move status to" htmlFor="assignment-status" className="field--full">
                    <Select id="assignment-status" value={detailStatus} onChange={(event) => setDetailStatus(event.target.value)}>
                      <option value={detailAssignment.status}>{detailAssignment.status.replaceAll('_', ' ')}</option>
                      {allowedStatuses.map((value) => (
                        <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
              </div>
            ) : null}
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Visits</h3>
                  <p className="panel-sub">Each visit keeps its own responses and review rounds.</p>
                </div>
              </div>
              <DataTable
                label="Assignment visits"
                columns={[
                  { header: 'Visit', render: (visit) => `Visit ${visit.visitNumber}` },
                  { header: 'Date', render: (visit) => formatDate(visit.visitDate) },
                  { header: 'Submitted', render: (visit) => (visit.submittedAt ? formatDate(visit.submittedAt) : 'Draft') },
                  { header: 'Responses', align: 'right', render: (visit) => formatNumber(visit.responseCount) },
                  {
                    header: 'Latest decision',
                    render: (visit) => (visit.reviews.length ? <StatusPill status={visit.reviews[visit.reviews.length - 1].decision} /> : <span className="muted">Not reviewed</span>),
                  },
                ]}
                rows={detailAssignment.visits}
                rowKey={(visit) => visit.visitId}
                empty={<div className="empty-state"><p className="empty-title">No visits recorded yet.</p></div>}
              />
            </div>
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Payments</h3>
                  <p className="panel-sub">Installments recorded against this assignment.</p>
                </div>
              </div>
              <DataTable
                label="Assignment payments"
                columns={[
                  { header: 'Amount', align: 'right', render: (payment) => formatCurrency(payment.amount) },
                  { header: 'Method', render: (payment) => payment.paymentMethod?.replaceAll('_', ' ') ?? '—' },
                  { header: 'Date', render: (payment) => (payment.paymentDate ? formatDate(payment.paymentDate) : '—') },
                  { header: 'Reference', render: (payment) => payment.transactionReference ?? '—' },
                  { header: 'Status', render: (payment) => <StatusPill status={payment.paymentStatus} /> },
                ]}
                rows={detailAssignment.payments}
                rowKey={(payment) => payment.paymentId}
                empty={<div className="empty-state"><p className="empty-title">No payments recorded.</p></div>}
              />
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
