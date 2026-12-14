import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import DataTable from '../components/DataTable';
import { LoadError, LoadingRows } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

export default function ReceivablesPage() {
  const navigate = useNavigate();
  const loader = useCallback(() => api.financialReceivables({}), []);
  const receivables = useApiResource(loader);
  const overdueLoader = useCallback(() => api.listInvoices({ status: 'overdue', pageSize: 100 }), []);
  const overdue = useApiResource(overdueLoader);

  const brandColumns = [
    { header: 'Client', render: (row) => (<><span className="cell-strong">{row.brandName}</span><span className="cell-muted">{row.issuedInvoiceCount} issued · {row.draftInvoiceCount} draft</span></>) },
    { header: 'Invoiced', align: 'right', render: (row) => formatCurrency(row.invoiced) },
    { header: 'Collected', align: 'right', render: (row) => formatCurrency(row.collected) },
    { header: 'Outstanding', align: 'right', render: (row) => formatCurrency(row.outstanding) },
    { header: 'Overdue', align: 'right', render: (row) => formatCurrency(row.overdue) },
  ];

  const invoiceColumns = [
    { header: 'Invoice', render: (row) => (<><span className="cell-strong">{row.invoiceNumber}</span><span className="cell-muted">{row.brandName}</span></>) },
    { header: 'Due', render: (row) => formatDate(row.dueDate), className: 'cell-nowrap' },
    { header: 'Overdue', align: 'right', render: (row) => `${formatNumber(row.daysOverdue)} d` },
    { header: 'Total', align: 'right', render: (row) => formatCurrency(row.invoiceTotal) },
    { header: 'Paid', align: 'right', render: (row) => formatCurrency(row.paidTotal) },
    { header: 'Balance', align: 'right', render: (row) => formatCurrency(row.outstandingAmount) },
    { header: 'Status', render: (row) => <StatusPill status={row.status} /> },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Receivables"
        description="What client brands still owe, by brand and by invoice. Drafts and voided invoices are never counted as money owed."
      />

      {receivables.status === 'error' ? <LoadError error={receivables.error} onRetry={receivables.reload} /> : null}
      {receivables.status === 'loading' ? <LoadingRows rows={3} /> : null}

      {receivables.status === 'success' ? (
        <>
          <div className="finance-grid finance-grid--panel">
            <div className="finance-metric"><p className="finance-metric-label">Invoiced</p><p className="finance-metric-value">{formatCurrency(receivables.data.totals.invoiced)}</p></div>
            <div className="finance-metric finance-metric--positive"><p className="finance-metric-label">Collected</p><p className="finance-metric-value">{formatCurrency(receivables.data.totals.collected)}</p></div>
            <div className="finance-metric finance-metric--warning"><p className="finance-metric-label">Outstanding</p><p className="finance-metric-value">{formatCurrency(receivables.data.totals.outstanding)}</p></div>
            <div className="finance-metric finance-metric--critical"><p className="finance-metric-label">Overdue</p><p className="finance-metric-value">{formatCurrency(receivables.data.totals.overdue)}</p></div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Balance by client</h2>
                <p className="panel-sub">Issued invoices only. A brand with only drafts has nothing owed yet.</p>
              </div>
            </div>
            <DataTable
              label="Client balances"
              columns={brandColumns}
              rows={receivables.data.brands.filter((brand) => brand.issuedInvoiceCount > 0 || brand.draftInvoiceCount > 0)}
              rowKey={(row) => row.brandId}
              empty={<div className="empty-state"><p className="empty-title">No client invoices yet.</p></div>}
            />
          </section>
        </>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Overdue invoices</h2>
            <p className="panel-sub">Issued, still short, and past the agreed due date.</p>
          </div>
        </div>
        {overdue.status === 'error' ? <LoadError error={overdue.error} onRetry={overdue.reload} /> : null}
        {overdue.status === 'loading' ? <LoadingRows rows={2} /> : null}
        {overdue.status === 'success' ? (
          <DataTable
            label="Overdue invoices"
            columns={invoiceColumns}
            rows={overdue.data.items}
            rowKey={(row) => row.invoiceId}
            onRowClick={(row) => navigate(`/invoices/${row.invoiceId}`)}
            rowLabel={(row) => `Open invoice ${row.invoiceNumber}`}
            empty={<div className="empty-state"><p className="empty-title">Nothing overdue.</p><p className="empty-copy">Every issued invoice is either paid or still within its payment terms.</p></div>}
          />
        ) : null}
      </section>
    </div>
  );
}
