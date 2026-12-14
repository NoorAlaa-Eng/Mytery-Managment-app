import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PERMISSIONS } from '../auth/permissions';
import { usePermission } from '../auth/usePermission';
import DataTable from '../components/DataTable';
import { DetailGrid, LoadError, LoadingRows, Notice } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { addDaysDateOnly, formatCurrency, formatDate, formatNumber, todayDateOnly } from '../utils/format';

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const canIssue = hasPermission(PERMISSIONS.invoicesIssue);
  const canVoid = hasPermission(PERMISSIONS.invoicesVoid);
  const [notice, setNotice] = useState(null);

  const loader = useCallback(() => api.getInvoice(id), [id]);
  const invoice = useApiResource(loader);
  const data = invoice.data;

  const issue = async () => {
    if (!window.confirm(`Issue ${data.invoiceNumber} for ${formatCurrency(data.invoiceTotal)}? An issued invoice can no longer be edited.`)) return;
    try {
      const today = todayDateOnly();
      const due = addDaysDateOnly(30);
      await api.issueInvoice(id, { issueDate: today, dueDate: due });
      setNotice('Invoice issued. It can now receive payments.');
      invoice.reload();
    } catch (error) {
      setNotice(error.message);
    }
  };

  const voidInvoice = async () => {
    if (!window.confirm(`Void ${data.invoiceNumber}? This cannot be undone.`)) return;
    try {
      await api.voidInvoice(id, { reason: 'Voided from the invoice detail.' });
      setNotice('Invoice voided.');
      invoice.reload();
    } catch (error) {
      setNotice(error.message);
    }
  };

  const itemColumns = [
    {
      header: 'Service',
      render: (row) => (
        <>
          <span className="cell-strong">{row.description}</span>
          <span className="cell-muted">{row.campaignName ?? 'General service — no campaign'}</span>
        </>
      ),
    },
    { header: 'Pricing', render: (row) => row.pricingType.replaceAll('_', ' ') },
    { header: 'Qty', align: 'right', render: (row) => formatNumber(row.quantity) },
    { header: 'Unit price', align: 'right', render: (row) => formatCurrency(row.unitPrice) },
    { header: 'Line total', align: 'right', render: (row) => formatCurrency(row.lineTotal) },
    { header: 'Collected', align: 'right', render: (row) => formatCurrency(row.collectedAmount) },
  ];

  const paymentColumns = [
    { header: 'Received', render: (row) => formatDate(row.paymentDate), className: 'cell-nowrap' },
    { header: 'Method', render: (row) => row.paymentMethod?.replaceAll('_', ' ') ?? <span className="muted">—</span> },
    { header: 'Reference', render: (row) => row.transactionReference ?? <span className="muted">—</span> },
    { header: 'Receipt', align: 'right', render: (row) => formatCurrency(row.paymentAmount) },
    { header: 'Allocated', align: 'right', render: (row) => formatCurrency(row.allocatedAmount) },
  ];

  return (
    <div className="page">
      <PageHeader
        title={data ? data.invoiceNumber : 'Invoice'}
        description={data ? `${data.brandName} · ${data.itemCount} billed lines` : 'Loading invoice…'}
        actions={(
          <div className="page-action-group">
            <button type="button" className="button button--ghost" onClick={() => navigate('/invoices')}>
              <ArrowLeft size={15} aria-hidden="true" />
              All invoices
            </button>
            {data && data.documentStatus === 'draft' && canIssue ? (
              <button type="button" className="button button--primary" onClick={issue}>Issue invoice</button>
            ) : null}
            {data && data.documentStatus !== 'void' && canVoid && data.allocationCount === 0 ? (
              <button type="button" className="button button--ghost" onClick={voidInvoice}>Void</button>
            ) : null}
          </div>
        )}
      />

      {notice ? <Notice tone="info" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}
      {invoice.status === 'error' ? <LoadError error={invoice.error} onRetry={invoice.reload} /> : null}
      {invoice.status === 'loading' ? <LoadingRows rows={4} /> : null}

      {invoice.status === 'success' ? (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Invoice position</h2>
                <p className="panel-sub">
                  {data.status === 'draft'
                    ? 'A draft is not a receivable until it is issued.'
                    : 'Balance = invoice total − allocated client payments.'}
                </p>
              </div>
              <StatusPill status={data.status} />
            </div>
            <div className="panel-body">
              <div className="finance-grid">
                <div className="finance-metric"><p className="finance-metric-label">Invoice total</p><p className="finance-metric-value">{formatCurrency(data.invoiceTotal)}</p></div>
                <div className="finance-metric finance-metric--positive"><p className="finance-metric-label">Paid</p><p className="finance-metric-value">{formatCurrency(data.paidTotal)}</p><p className="finance-metric-note">{formatNumber(data.allocationCount)} allocations</p></div>
                <div className={`finance-metric${data.outstandingAmount > 0 ? ' finance-metric--warning' : ''}`}><p className="finance-metric-label">Balance</p><p className="finance-metric-value">{formatCurrency(data.outstandingAmount)}</p></div>
                {data.status === 'overdue' ? (
                  <div className="finance-metric finance-metric--critical"><p className="finance-metric-label">Overdue</p><p className="finance-metric-value">{formatNumber(data.daysOverdue)} days</p><p className="finance-metric-note">Past the due date of {formatDate(data.dueDate)}</p></div>
                ) : null}
              </div>
              <DetailGrid
                columns={3}
                items={[
                  { label: 'Document state', value: data.documentStatus },
                  { label: 'Issue date', value: data.issueDate ? formatDate(data.issueDate) : 'Not issued' },
                  { label: 'Due date', value: data.dueDate ? formatDate(data.dueDate) : 'Not issued' },
                  { label: 'Currency', value: data.currencyCode },
                  { label: 'Last payment', value: data.lastPaymentDate ? formatDate(data.lastPaymentDate) : 'None' },
                  { label: 'Notes', value: data.notes ?? '—' },
                ]}
              />
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Invoice items</h2>
                <p className="panel-sub">Stored as billed: later campaign changes never rewrite an issued invoice. Collected is this line&apos;s share of the payments received.</p>
              </div>
            </div>
            <DataTable
              label="Invoice items"
              columns={itemColumns}
              rows={data.items}
              rowKey={(row) => row.invoiceItemId}
              empty={<div className="empty-state"><p className="empty-title">No items.</p></div>}
            />
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Payments received</h2>
                <p className="panel-sub">Every allocation that settles this invoice, newest last.</p>
              </div>
            </div>
            <DataTable
              label="Invoice payments"
              columns={paymentColumns}
              rows={data.payments}
              rowKey={(row) => row.allocationId}
              empty={<div className="empty-state"><p className="empty-title">Nothing received yet.</p><p className="empty-copy">Record a client payment and allocate it to this invoice.</p></div>}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
