import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { LoadError, LoadingRows, Notice } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import { useApiResource } from '../hooks/useApiResource';
import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { addDaysDateOnly, formatCurrency, formatDate, formatNumber, todayDateOnly } from '../utils/format';

const PRICING_TYPES = [
  { value: 'fixed', label: 'Fixed fee' },
  { value: 'per_visit', label: 'Per visit' },
  { value: 'custom', label: 'Custom charge' },
];

const emptyItem = () => ({ campaignId: '', description: '', pricingType: 'fixed', quantity: '1', unitPrice: '' });

const lineTotal = (item) => {
  const quantity = Number(item.quantity);
  const price = Number(item.unitPrice);
  if (!Number.isFinite(quantity) || !Number.isFinite(price)) return 0;
  return Math.round(quantity * price * 100) / 100;
};

export default function InvoicesPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const canCreate = hasPermission(PERMISSIONS.invoicesCreate);
  const canUpdate = hasPermission(PERMISSIONS.invoicesUpdate);
  const canIssue = hasPermission(PERMISSIONS.invoicesIssue);
  const canVoid = hasPermission(PERMISSIONS.invoicesVoid);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [notice, setNotice] = useState(null);
  const debouncedSearch = useDebouncedValue(search);

  const params = useMemo(
    () => ({ search: debouncedSearch, status, brandId: brandFilter || undefined, pageSize: 100 }),
    [debouncedSearch, status, brandFilter]
  );
  const invoices = useListResource(api.listInvoices, params);
  const clients = useApiResource(api.clientDirectory);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [form, setForm] = useState({ brandId: '', notes: '', items: [emptyItem()] });
  const [campaigns, setCampaigns] = useState([]);

  const brandOptions = clients.data ?? [];

  const loadCampaigns = useCallback(async (brandId) => {
    if (!brandId) { setCampaigns([]); return; }
    try {
      const result = await api.listCampaigns({ brandId, pageSize: 100 });
      setCampaigns(result.items);
    } catch {
      setCampaigns([]);
    }
  }, []);

  useEffect(() => {
    loadCampaigns(form.brandId);
  }, [form.brandId, loadCampaigns]);

  const openCreate = () => {
    setEditing(null);
    setForm({ brandId: brandOptions[0] ? String(brandOptions[0].brandId) : '', notes: '', items: [emptyItem()] });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = async (invoice) => {
    setFormError(null);
    try {
      const detail = await api.getInvoice(invoice.invoiceId);
      setEditing(detail);
      setForm({
        brandId: String(detail.brandId),
        notes: detail.notes ?? '',
        items: detail.items.map((item) => ({
          campaignId: item.campaignId ? String(item.campaignId) : '',
          description: item.description,
          pricingType: item.pricingType,
          quantity: String(item.quantity),
          unitPrice: String(item.unitPrice),
        })),
      });
      setFormOpen(true);
    } catch (error) {
      setNotice(error.message);
    }
  };

  const updateItem = (index, patch) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, position) => (position === index ? { ...item, ...patch } : item)),
    }));
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload = {
      brandId: Number(form.brandId),
      notes: form.notes || null,
      items: form.items.map((item) => ({
        campaignId: item.campaignId ? Number(item.campaignId) : null,
        description: item.description,
        pricingType: item.pricingType,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    };
    try {
      if (editing) {
        await api.updateInvoice(editing.invoiceId, payload);
        setNotice('Draft invoice updated.');
      } else {
        await api.createInvoice(payload);
        setNotice('Draft invoice created. Issue it when the client has agreed the total.');
      }
      setFormOpen(false);
      invoices.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const issue = async (invoice) => {
    if (!window.confirm(`Issue ${invoice.invoiceNumber} for ${formatCurrency(invoice.invoiceTotal)}? An issued invoice can no longer be edited.`)) return;
    try {
      const today = todayDateOnly();
      const due = addDaysDateOnly(30);
      await api.issueInvoice(invoice.invoiceId, { issueDate: today, dueDate: due });
      setNotice(`${invoice.invoiceNumber} issued, due ${formatDate(due)}.`);
      invoices.reload();
    } catch (error) {
      setNotice(error.message);
    }
  };

  const voidInvoice = async (invoice) => {
    if (!window.confirm(`Void ${invoice.invoiceNumber}? This cannot be undone.`)) return;
    try {
      await api.voidInvoice(invoice.invoiceId, { reason: 'Voided from the invoice list.' });
      setNotice(`${invoice.invoiceNumber} voided.`);
      invoices.reload();
    } catch (error) {
      setNotice(error.message);
    }
  };

  const columns = [
    { header: 'Invoice', render: (row) => (<><span className="cell-strong">{row.invoiceNumber}</span><span className="cell-muted">{row.brandName}</span></>) },
    { header: 'Issued', render: (row) => (row.issueDate ? formatDate(row.issueDate) : <span className="muted">—</span>), className: 'cell-nowrap' },
    { header: 'Due', render: (row) => (row.dueDate ? formatDate(row.dueDate) : <span className="muted">—</span>), className: 'cell-nowrap' },
    { header: 'Total', align: 'right', render: (row) => formatCurrency(row.invoiceTotal) },
    { header: 'Paid', align: 'right', render: (row) => formatCurrency(row.paidTotal) },
    { header: 'Balance', align: 'right', render: (row) => formatCurrency(row.outstandingAmount) },
    { header: 'Status', render: (row) => <StatusPill status={row.status} /> },
    {
      header: '',
      align: 'right',
      render: (row) => (
        <span className="row-actions">
          {row.status === 'draft' && canUpdate ? (
            <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); openEdit(row); }}>Edit</button>
          ) : null}
          {row.status === 'draft' && canIssue ? (
            <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); issue(row); }}>Issue</button>
          ) : null}
          {(row.status === 'draft' || row.status === 'issued') && canVoid && row.allocationCount === 0 ? (
            <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); voidInvoice(row); }}>Void</button>
          ) : null}
        </span>
      ),
    },
  ];

  const formTotal = form.items.reduce((sum, item) => sum + lineTotal(item), 0);

  return (
    <div className="page">
      <PageHeader
        title="Client invoices"
        description="Invoices issued to client brands. A draft is not revenue: the balance becomes receivable only when the invoice is issued."
        actions={canCreate ? (
          <button type="button" className="button button--primary" onClick={openCreate} disabled={brandOptions.length === 0}>
            <Plus size={15} aria-hidden="true" />
            New draft invoice
          </button>
        ) : null}
      />

      {notice ? <Notice tone="info" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <section className="panel">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search by invoice number or brand"
          actions={<span className="panel-meta">{formatNumber(invoices.data?.meta?.total ?? 0)} invoices</span>}
        >
          <Select value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} aria-label="Filter by brand">
            <option value="">All brands</option>
            {brandOptions.map((brand) => (<option key={brand.brandId} value={brand.brandId}>{brand.brandName}</option>))}
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="issued">Issued</option>
            <option value="partially_paid">Partially paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="void">Void</option>
          </Select>
        </Toolbar>

        {invoices.status === 'error' ? <LoadError error={invoices.error} onRetry={invoices.reload} /> : null}
        {invoices.status === 'loading' ? <LoadingRows /> : null}
        {invoices.status === 'success' ? (
          <DataTable
            label="Client invoices"
            columns={columns}
            rows={invoices.data.items}
            rowKey={(row) => row.invoiceId}
            onRowClick={(row) => navigate(`/invoices/${row.invoiceId}`)}
            rowLabel={(row) => `Open invoice ${row.invoiceNumber}`}
            empty={<div className="empty-state"><p className="empty-title">No invoices to show.</p><p className="empty-copy">Adjust the filters, or create a draft invoice for a client brand.</p></div>}
          />
        ) : null}
      </section>

      <Dialog
        open={formOpen}
        title={editing ? `Edit ${editing.invoiceNumber}` : 'New draft invoice'}
        description="Each line is stored as billed: description, quantity and unit price never change after the invoice is issued."
        size="wide"
        onClose={() => setFormOpen(false)}
        footer={(
          <>
            <button type="button" className="button button--ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="invoice-form" className="button button--primary" disabled={saving || !form.brandId || form.items.length === 0}>
              {saving ? 'Saving…' : `Save draft · ${formatCurrency(formTotal)}`}
            </button>
          </>
        )}
      >
        <form id="invoice-form" className="form-grid" onSubmit={submitForm}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          <Field label="Client brand" htmlFor="invoice-brand" required>
            <Select
              id="invoice-brand"
              value={form.brandId}
              onChange={(event) => setForm({ ...form, brandId: event.target.value })}
              disabled={Boolean(editing)}
              required
            >
              <option value="" disabled>Select a brand</option>
              {brandOptions.map((brand) => (<option key={brand.brandId} value={brand.brandId}>{brand.brandName}</option>))}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="invoice-notes" hint="Optional reference shown on the invoice.">
            <TextInput id="invoice-notes" value={form.notes} maxLength={500} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
          </Field>

          <div className="field field--full">
            <div className="invoice-items-head">
              <span className="field-label">Invoice items</span>
              <button
                type="button"
                className="link-button"
                onClick={() => setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))}
              >
                <Plus size={13} aria-hidden="true" /> Add line
              </button>
            </div>
            <div className="invoice-items">
              {form.items.map((item, index) => (
                <div className="invoice-item-row" key={index}>
                  <Select
                    aria-label={`Campaign for line ${index + 1}`}
                    value={item.campaignId}
                    onChange={(event) => updateItem(index, { campaignId: event.target.value })}
                  >
                    <option value="">No campaign (general service)</option>
                    {campaigns.map((campaign) => (<option key={campaign.campaignId} value={campaign.campaignId}>{campaign.campaignName}</option>))}
                  </Select>
                  <TextInput
                    aria-label={`Description for line ${index + 1}`}
                    placeholder="Billed service"
                    value={item.description}
                    maxLength={255}
                    onChange={(event) => updateItem(index, { description: event.target.value })}
                    required
                  />
                  <Select aria-label={`Pricing type for line ${index + 1}`} value={item.pricingType} onChange={(event) => updateItem(index, { pricingType: event.target.value })}>
                    {PRICING_TYPES.map((type) => (<option key={type.value} value={type.value}>{type.label}</option>))}
                  </Select>
                  <TextInput
                    aria-label={`Quantity for line ${index + 1}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.quantity}
                    onChange={(event) => updateItem(index, { quantity: event.target.value })}
                    required
                  />
                  <TextInput
                    aria-label={`Unit price for line ${index + 1}`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Unit price"
                    value={item.unitPrice}
                    onChange={(event) => updateItem(index, { unitPrice: event.target.value })}
                    required
                  />
                  <span className="invoice-item-total">{formatCurrency(lineTotal(item))}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove line ${index + 1}`}
                    onClick={() => setForm((current) => ({ ...current, items: current.items.filter((_, position) => position !== index) }))}
                    disabled={form.items.length === 1}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
            <p className="field-hint">Line totals are calculated on the server; a brand may only be billed for its own campaigns.</p>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
