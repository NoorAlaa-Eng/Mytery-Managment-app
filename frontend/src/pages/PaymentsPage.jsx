import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import EmergencyReasonDialog from '../auth/EmergencyReasonDialog';
import { EMERGENCY_PERMISSIONS, PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import { useApiResource } from '../hooks/useApiResource';
import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber, todayDateTimeLocal } from '../utils/format';

export default function PaymentsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    assignmentId: '',
    amount: '',
    paymentStatus: 'paid',
    paymentMethod: 'bank_transfer',
    paymentDate: todayDateTimeLocal(),
    transactionReference: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [settle, setSettle] = useState(null);
  const [settleMethod, setSettleMethod] = useState('bank_transfer');
  const [settleDate, setSettleDate] = useState(todayDateTimeLocal());
  const [settleError, setSettleError] = useState(null);
  const [reasonAction, setReasonAction] = useState(null);
  const [reasonError, setReasonError] = useState(null);
  const { hasPermission, canUseEmergency } = usePermission();
  const canRecord = hasPermission(PERMISSIONS.paymentsRecord);
  const canUpdate = hasPermission(PERMISSIONS.paymentsUpdate);
  const breakGlassRecord = canUseEmergency(EMERGENCY_PERMISSIONS.paymentsRecord);
  const breakGlassUpdate = canUseEmergency(EMERGENCY_PERMISSIONS.paymentsUpdate);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(() => ({ search: debouncedSearch, status, pageSize: 100 }), [debouncedSearch, status]);
  const payments = useListResource(api.listPayments, params);
  const assignments = useListResource(api.listAssignments, { pageSize: 100 });
  const summary = useApiResource(api.getDashboardSummary);

  const eligible = (assignments.data?.items ?? []).filter((assignment) => assignment.eligibleForPayment);
  const selectedAssignment = eligible.find((assignment) => assignment.assignmentId === Number(form.assignmentId));

  const openCreate = () => {
    if (eligible.length === 0) {
      setNotice('No completed assignment currently has every visit approved with a remaining balance. Approve the reports, complete the assignment, then record the payment.');
      return;
    }
    setForm({
      assignmentId: String(eligible[0]?.assignmentId ?? ''),
      amount: eligible[0] ? String(eligible[0].availableToSchedule) : '',
      paymentStatus: 'paid',
      paymentMethod: 'bank_transfer',
      paymentDate: todayDateTimeLocal(),
      transactionReference: '',
    });
    setFormError(null);
    setCreateOpen(true);
  };

  const submitCreate = async (emergencyReason) => {
    setSaving(true);
    setFormError(null);
    setReasonError(null);
    try {
      await api.createPayment(
        {
          assignmentId: Number(form.assignmentId),
          amount: Number(form.amount),
          paymentStatus: form.paymentStatus,
          paymentMethod: form.paymentStatus === 'paid' ? form.paymentMethod : null,
          paymentDate: form.paymentStatus === 'paid' ? new Date(form.paymentDate).toISOString() : null,
          transactionReference: form.transactionReference || null,
        },
        { emergencyReason }
      );
      setCreateOpen(false);
      setReasonAction(null);
      setNotice(emergencyReason ? 'Payment recorded as a break-glass action.' : 'Payment recorded.');
      payments.reload();
      assignments.reload();
      summary.reload();
    } catch (error) {
      if (emergencyReason) setReasonError(error.message);
      else setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const createPayment = async (event) => {
    event.preventDefault();
    if (!canRecord) {
      setReasonError(null);
      setReasonAction('create');
      return;
    }
    await submitCreate(null);
  };

  const submitSettle = async (emergencyReason) => {
    if (!settle) return;
    setSaving(true);
    setSettleError(null);
    setReasonError(null);
    try {
      await api.updatePayment(
        settle.paymentId,
        {
          paymentStatus: 'paid',
          paymentMethod: settleMethod,
          paymentDate: new Date(settleDate).toISOString(),
        },
        { emergencyReason }
      );
      setSettle(null);
      setReasonAction(null);
      setNotice(emergencyReason ? 'Payment settled as a break-glass action.' : 'Payment marked as paid.');
      payments.reload();
      assignments.reload();
      summary.reload();
    } catch (error) {
      if (emergencyReason) setReasonError(error.message);
      else setSettleError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const markPaid = async (event) => {
    event.preventDefault();
    if (!settle) return;
    if (!canUpdate) {
      setReasonError(null);
      setReasonAction('settle');
      return;
    }
    await submitSettle(null);
  };

  const columns = [
    {
      header: 'Assignment',
      render: (row) => (
        <>
          <span className="cell-strong">{row.shopperName}</span>
          <span className="cell-muted">{row.campaignName} · {row.branchName}</span>
        </>
      ),
    },
    { header: 'Amount', align: 'right', render: (row) => formatCurrency(row.amount) },
    { header: 'Fee', align: 'right', render: (row) => formatCurrency(row.feeAmount) },
    { header: 'Method', render: (row) => row.paymentMethod?.replaceAll('_', ' ') ?? <span className="muted">—</span> },
    { header: 'Date', render: (row) => (row.paymentDate ? formatDate(row.paymentDate) : <span className="muted">—</span>), className: 'cell-nowrap' },
    { header: 'Reference', render: (row) => row.transactionReference ?? <span className="muted">—</span> },
    { header: 'Status', render: (row) => <StatusPill status={row.paymentStatus} /> },
    {
      header: '',
      align: 'right',
      render: (row) =>
        row.paymentStatus === 'pending' && (canUpdate || breakGlassUpdate) ? (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setSettle(row);
              setSettleMethod(row.paymentMethod ?? 'bank_transfer');
              setSettleDate(todayDateTimeLocal());
              setSettleError(null);
            }}
          >
            Mark paid
          </button>
        ) : null,
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="A payment can only be recorded once the assignment report is approved, and total payments never exceed the agreed fee."
        actions={
          canRecord || breakGlassRecord ? (
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              Record payment
            </button>
          ) : null
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <EmergencyReasonDialog
        open={reasonAction !== null}
        title={reasonAction === 'settle' ? 'Settle a payment' : 'Record a payment'}
        description="Break-glass payment operation"
        confirmLabel={reasonAction === 'settle' ? 'Mark paid' : 'Record payment'}
        error={reasonError}
        pending={saving}
        onCancel={() => setReasonAction(null)}
        onConfirm={(reason) => (reasonAction === 'settle' ? submitSettle(reason) : submitCreate(reason))}
      />

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Payment position</h2>
            <p className="panel-sub">Live totals from the payment ledger, shown in EGP.</p>
          </div>
        </div>
        <div className="panel-body payment-position">
          {summary.status === 'loading' ? <LoadingRows rows={2} /> : null}
          {summary.status === 'error' ? <LoadError error={summary.error} onRetry={summary.reload} /> : null}
          {summary.status === 'success' ? (
            <>
              <div className="metric-row">
                <span>Paid to date</span>
                <span className="metric-value">{formatCurrency(summary.data?.payments?.paidTotal ?? 0)}</span>
              </div>
              <div className="metric-row">
                <span>Pending installments</span>
                <span className="metric-value">{formatCurrency(summary.data?.payments?.pendingTotal ?? 0)}</span>
              </div>
              <p className="metric-note">
                {formatNumber(summary.data?.payments?.paidCount ?? 0)} paid · {formatNumber(summary.data?.payments?.pendingCount ?? 0)} pending · eligible assignments: {formatNumber(eligible.length)}
              </p>
            </>
          ) : null}
        </div>
      </section>

      <Section title="Payment ledger" description="Every recorded installment, whether paid, pending, failed or cancelled.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search by reference, shopper, campaign or branch"
          actions={<span className="panel-meta">{formatNumber(payments.data?.meta?.total ?? 0)} payments</span>}
        >
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </Toolbar>

        {payments.status === 'error' ? <LoadError error={payments.error} onRetry={payments.reload} /> : null}
        {payments.status === 'loading' ? <LoadingRows /> : null}
        {payments.status === 'success' ? (
          <DataTable
            label="Payments"
            columns={columns}
            rows={payments.data.items}
            rowKey={(row) => row.paymentId}
            empty={<div className="empty-state"><p className="empty-title">No payments to show.</p><p className="empty-copy">Adjust the status filter, or record a payment for an approved assignment.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={createOpen}
        title="Record payment"
        description="Only assignments with an approved report and a remaining balance are listed."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="payment-form" className="button button--primary" disabled={saving || !form.assignmentId}>
              {saving ? 'Recording…' : 'Record payment'}
            </button>
          </>
        }
      >
        <form id="payment-form" className="form-grid" onSubmit={createPayment}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          <Field label="Assignment" htmlFor="payment-assignment" required className="field--full">
            <Select
              id="payment-assignment"
              value={form.assignmentId}
              onChange={(event) => {
                const next = eligible.find((assignment) => assignment.assignmentId === Number(event.target.value));
                setForm({ ...form, assignmentId: event.target.value, amount: next ? String(next.availableToSchedule) : '' });
              }}
              required
            >
              <option value="" disabled>Select an assignment</option>
              {eligible.map((assignment) => (
                <option key={assignment.assignmentId} value={assignment.assignmentId}>
                  {assignment.shopperName} — {assignment.campaignName} (available {formatCurrency(assignment.availableToSchedule)})
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Amount"
            htmlFor="payment-amount"
            required
            hint={selectedAssignment ? `Maximum ${formatCurrency(selectedAssignment.availableToSchedule)} of a ${formatCurrency(selectedAssignment.feeAmount)} fee.` : undefined}
          >
            <TextInput
              id="payment-amount"
              type="number"
              min="0.01"
              step="0.01"
              max={selectedAssignment?.availableToSchedule}
              value={form.amount}
              onChange={(event) => setForm({ ...form, amount: event.target.value })}
              required
            />
          </Field>
          <Field label="Status" htmlFor="payment-status">
            <Select id="payment-status" value={form.paymentStatus} onChange={(event) => setForm({ ...form, paymentStatus: event.target.value })}>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </Select>
          </Field>
          {form.paymentStatus === 'paid' ? (
            <>
              <Field label="Method" htmlFor="payment-method" required>
                <Select id="payment-method" value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="mobile_wallet">Mobile wallet</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
              <Field label="Payment date" htmlFor="payment-date" required>
                <TextInput id="payment-date" type="datetime-local" value={form.paymentDate} onChange={(event) => setForm({ ...form, paymentDate: event.target.value })} required />
              </Field>
            </>
          ) : null}
          <Field label="Transaction reference" htmlFor="payment-reference" className="field--full">
            <TextInput id="payment-reference" value={form.transactionReference} onChange={(event) => setForm({ ...form, transactionReference: event.target.value })} maxLength={100} />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(settle)}
        title="Mark payment as paid"
        description={settle ? `${settle.shopperName} · ${formatCurrency(settle.amount)}` : undefined}
        onClose={() => setSettle(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setSettle(null)} disabled={saving}>Cancel</button>
            <button type="submit" form="settle-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Mark paid'}
            </button>
          </>
        }
      >
        <form id="settle-form" className="form-grid" onSubmit={markPaid}>
          {settleError ? <div className="field field--full"><Notice tone="critical">{settleError}</Notice></div> : null}
          <Field label="Method" htmlFor="settle-method" required>
            <Select id="settle-method" value={settleMethod} onChange={(event) => setSettleMethod(event.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="mobile_wallet">Mobile wallet</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Payment date" htmlFor="settle-date" required>
            <TextInput id="settle-date" type="datetime-local" value={settleDate} onChange={(event) => setSettleDate(event.target.value)} required />
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
