import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import EmergencyReasonDialog from '../auth/EmergencyReasonDialog';
import { EMERGENCY_PERMISSIONS, PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { LoadError, LoadingRows, Notice } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import Toolbar from '../components/Toolbar';
import { useApiResource } from '../hooks/useApiResource';
import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber, todayDateOnly } from '../utils/format';

const METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
  { value: 'other', label: 'Other' },
];

const today = () => todayDateOnly();

export default function ClientPaymentsPage() {
  const { hasPermission, canUseEmergency } = usePermission();
  const canRecord = hasPermission(PERMISSIONS.clientPaymentsRecord);
  const breakGlass = canUseEmergency(EMERGENCY_PERMISSIONS.clientPaymentsRecord);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(() => ({ search: debouncedSearch, brandId: brandFilter || undefined, pageSize: 100 }), [debouncedSearch, brandFilter]);
  const payments = useListResource(api.listClientPayments, params);
  const clients = useApiResource(api.clientDirectory);
  const brandOptions = clients.data ?? [];

  const [notice, setNotice] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [reasonError, setReasonError] = useState(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [form, setForm] = useState({ brandId: '', paymentDate: today(), amount: '', paymentMethod: 'bank_transfer', transactionReference: '', notes: '' });
  const [openInvoices, setOpenInvoices] = useState([]);
  const [allocations, setAllocations] = useState({});

  const loadOpenInvoices = useCallback(async (brandId) => {
    if (!brandId) { setOpenInvoices([]); return; }
    try {
      setOpenInvoices(await api.openInvoices(brandId));
    } catch (error) {
      setOpenInvoices([]);
      setNotice(error.message);
    }
  }, []);

  useEffect(() => {
    loadOpenInvoices(form.brandId);
  }, [form.brandId, loadOpenInvoices]);

  const allocationTotal = Object.values(allocations).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const amountEntered = Number(form.amount || 0);
  const allocationBalanced = allocationTotal > 0 && Math.abs(allocationTotal - amountEntered) < 0.005;

  const openRecord = () => {
    setForm({ brandId: brandOptions[0] ? String(brandOptions[0].brandId) : '', paymentDate: today(), amount: '', paymentMethod: 'bank_transfer', transactionReference: '', notes: '' });
    setAllocations({});
    setFormError(null);
    setFormOpen(true);
  };

  const submit = async (emergencyReason) => {
    setSaving(true);
    setFormError(null);
    setReasonError(null);
    const payload = {
      brandId: Number(form.brandId),
      paymentDate: form.paymentDate,
      amount: Number(form.amount),
      paymentMethod: form.paymentMethod,
      transactionReference: form.transactionReference || null,
      notes: form.notes || null,
      allocations: Object.entries(allocations)
        .filter(([, amount]) => Number(amount) > 0)
        .map(([invoiceId, amount]) => ({ invoiceId: Number(invoiceId), amount: Number(amount) })),
    };
    try {
      await api.createClientPayment(payload, { emergencyReason });
      setFormOpen(false);
      setReasonOpen(false);
      setNotice(emergencyReason ? 'Client payment recorded as a break-glass action.' : 'Client payment recorded.');
      payments.reload();
    } catch (error) {
      if (emergencyReason) setReasonError(error.message);
      else setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    if (!allocationBalanced) {
      setFormError('The allocations must add up to the amount received.');
      return;
    }
    if (!canRecord) {
      setReasonError(null);
      setReasonOpen(true);
      return;
    }
    await submit(null);
  };

  const columns = [
    { header: 'Received', render: (row) => (<><span className="cell-strong">{formatDate(row.paymentDate)}</span><span className="cell-muted">{row.brandName}</span></>) },
    { header: 'Amount', align: 'right', render: (row) => formatCurrency(row.amount) },
    { header: 'Applied to', render: (row) => row.allocations.map((allocation) => allocation.invoiceNumber).join(', ') || <span className="muted">—</span> },
    { header: 'Method', render: (row) => row.paymentMethod?.replaceAll('_', ' ') ?? <span className="muted">—</span> },
    { header: 'Reference', render: (row) => row.transactionReference ?? <span className="muted">—</span> },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Client payments"
        description="Money actually received from client brands. Every receipt is applied in full to the invoices it settles, so nothing is left unapplied."
        actions={(canRecord || breakGlass) ? (
          <button type="button" className="button button--primary" onClick={openRecord} disabled={brandOptions.length === 0}>
            <Plus size={15} aria-hidden="true" />
            Record client payment
          </button>
        ) : null}
      />

      {notice ? <Notice tone="info" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <section className="panel">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search by reference, notes or brand"
          actions={<span className="panel-meta">{formatNumber(payments.data?.meta?.total ?? 0)} receipts</span>}
        >
          <Select value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} aria-label="Filter by brand">
            <option value="">All brands</option>
            {brandOptions.map((brand) => (<option key={brand.brandId} value={brand.brandId}>{brand.brandName}</option>))}
          </Select>
        </Toolbar>

        {payments.status === 'error' ? <LoadError error={payments.error} onRetry={payments.reload} /> : null}
        {payments.status === 'loading' ? <LoadingRows /> : null}
        {payments.status === 'success' ? (
          <DataTable
            label="Client payments"
            columns={columns}
            rows={payments.data.items}
            rowKey={(row) => row.clientPaymentId}
            empty={<div className="empty-state"><p className="empty-title">No client payments recorded.</p><p className="empty-copy">Record a receipt when the money arrives and apply it to the invoices it settles.</p></div>}
          />
        ) : null}
      </section>

      <Dialog
        open={formOpen}
        title="Record a client payment"
        description="Record the money only when it has actually been received, then spread it across the open invoices of that brand. The allocations must add up to the amount received."
        size="wide"
        onClose={() => setFormOpen(false)}
        footer={(
          <>
            <button type="button" className="button button--ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="client-payment-form" className="button button--primary" disabled={saving || !form.brandId || !allocationBalanced}>
              {saving ? 'Recording…' : 'Record payment'}
            </button>
          </>
        )}
      >
        <form id="client-payment-form" className="form-grid" onSubmit={onSubmit}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          <Field label="Client brand" htmlFor="client-payment-brand" required>
            <Select id="client-payment-brand" value={form.brandId} onChange={(event) => { setForm({ ...form, brandId: event.target.value }); setAllocations({}); }} required>
              <option value="" disabled>Select a brand</option>
              {brandOptions.map((brand) => (<option key={brand.brandId} value={brand.brandId}>{brand.brandName}</option>))}
            </Select>
          </Field>
          <Field label="Received on" htmlFor="client-payment-date" required hint="A receipt cannot be dated in the future.">
            <TextInput id="client-payment-date" type="date" max={today()} value={form.paymentDate} onChange={(event) => setForm({ ...form, paymentDate: event.target.value })} required />
          </Field>
          <Field label="Amount received" htmlFor="client-payment-amount" required>
            <TextInput id="client-payment-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required />
          </Field>
          <Field label="Method" htmlFor="client-payment-method" required>
            <Select id="client-payment-method" value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value })}>
              {METHODS.map((method) => (<option key={method.value} value={method.value}>{method.label}</option>))}
            </Select>
          </Field>
          <Field label="Transaction reference" htmlFor="client-payment-reference" hint="Unique when supplied.">
            <TextInput id="client-payment-reference" value={form.transactionReference} maxLength={100} onChange={(event) => setForm({ ...form, transactionReference: event.target.value })} />
          </Field>
          <Field label="Notes" htmlFor="client-payment-notes">
            <TextInput id="client-payment-notes" value={form.notes} maxLength={500} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
          </Field>

          <div className="field field--full">
            <div className="invoice-items-head">
              <span className="field-label">Apply to open invoices</span>
              <span className={allocationBalanced ? 'panel-meta' : 'finance-over-allocated'}>
                Applied {formatCurrency(allocationTotal)} of {formatCurrency(amountEntered)}
              </span>
            </div>
            {openInvoices.length === 0 ? (
              <p className="field-hint">This brand has no issued invoice with an outstanding balance, so a receipt cannot be recorded.</p>
            ) : (
              <div className="invoice-items">
                {openInvoices.map((invoice) => (
                  <div className="invoice-item-row invoice-item-row--allocation" key={invoice.invoiceId}>
                    <span className="cell-strong">{invoice.invoiceNumber}</span>
                    <span className="cell-muted">Due {formatDate(invoice.dueDate)}</span>
                    <span className="cell-muted">Balance {formatCurrency(invoice.outstandingAmount)}</span>
                    <TextInput
                      type="number"
                      min="0"
                      step="0.01"
                      max={invoice.outstandingAmount}
                      aria-label={`Allocate to ${invoice.invoiceNumber}`}
                      placeholder="0.00"
                      value={allocations[invoice.invoiceId] ?? ''}
                      onChange={(event) => setAllocations({ ...allocations, [invoice.invoiceId]: event.target.value })}
                    />
                  </div>
                ))}
              </div>
            )}
            <p className="field-hint">
              The lines must add up to the amount received. A receipt is never left partly unapplied.
            </p>
          </div>
        </form>
      </Dialog>

      <EmergencyReasonDialog
        open={reasonOpen}
        title="Record a client payment"
        description="Break-glass financial operation"
        confirmLabel="Record payment"
        error={reasonError}
        pending={saving}
        onCancel={() => setReasonOpen(false)}
        onConfirm={(reason) => submit(reason)}
      />
    </div>
  );
}
