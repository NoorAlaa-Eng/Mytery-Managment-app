import { useCallback, useMemo, useState } from 'react';
import DataTable from '../components/DataTable';
import { LoadError, LoadingRows, Notice } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import Toolbar from '../components/Toolbar';
import { TextInput } from '../components/Form';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

function Metric({ label, value, note, tone }) {
  return (
    <div className={`finance-metric${tone ? ` finance-metric--${tone}` : ''}`}>
      <p className="finance-metric-label">{label}</p>
      <p className="finance-metric-value">{value}</p>
      {note ? <p className="finance-metric-note">{note}</p> : null}
    </div>
  );
}

export default function FinancialOverviewPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const period = useMemo(() => ({ from: from || undefined, to: to || undefined }), [from, to]);
  const loader = useCallback(() => api.financialOverview(period), [period]);
  const overview = useApiResource(loader);

  const data = overview.data;
  const ageingColumns = [
    { header: 'Ageing', render: (row) => row.bucket },
    { header: 'Invoices', align: 'right', render: (row) => formatNumber(row.invoiceCount) },
    { header: 'Outstanding', align: 'right', render: (row) => formatCurrency(row.amount) },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Financial overview"
        description="Incoming client revenue and outgoing shopper costs for the selected period, with the receivables position as it stands today."
      />

      <Toolbar
        actions={(
          <span className="panel-meta">
            {data
              ? data.period.from
                ? `${formatDate(data.period.from)} — ${formatDate(data.period.to)}`
                : `All time — ${formatDate(data.period.to)}`
              : 'Loading period…'}
          </span>
        )}
      >
        <label className="field-inline">
          <span>From</span>
          <TextInput type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Period start" />
        </label>
        <label className="field-inline">
          <span>To</span>
          <TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Period end" />
        </label>
      </Toolbar>

      {overview.status === 'error' ? <LoadError error={overview.error} onRetry={overview.reload} /> : null}
      {overview.status === 'loading' ? <LoadingRows rows={5} /> : null}

      {overview.status === 'success' ? (
        <>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Incoming — accounts receivable</h2>
                <p className="panel-sub">
                  Invoiced counts invoices issued in the period; collected counts money actually received in it.
                  Outstanding and overdue are the position today, whatever the period.
                </p>
              </div>
            </div>
            <div className="panel-body">
              <div className="finance-grid">
                <Metric label="Invoiced" value={formatCurrency(data.receivables.invoiced)} note={`${formatNumber(data.receivables.invoiceCount)} issued invoices`} />
                <Metric label="Collected" value={formatCurrency(data.receivables.collected)} note="Money received from brands" tone="positive" />
                <Metric label="Outstanding receivables" value={formatCurrency(data.receivables.outstanding)} note={`${formatNumber(data.receivables.openInvoiceCount)} open invoices`} tone="warning" />
                <Metric label="Overdue" value={formatCurrency(data.receivables.overdue)} note={`${formatNumber(data.receivables.overdueCount)} invoices past due`} tone="critical" />
                <Metric label="Drafts / void" value={`${formatNumber(data.receivables.draftCount)} / ${formatNumber(data.receivables.voidCount)}`} note="Never counted as revenue" />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Outgoing — accounts payable</h2>
                <p className="panel-sub">Shopper fees for assignments dated in the period, against what has actually been paid to shoppers.</p>
              </div>
            </div>
            <div className="panel-body">
              <div className="finance-grid">
                <Metric label="Shopper fees" value={formatCurrency(data.payables.shopperFees)} note="Agreed assignment fees" />
                <Metric label="Paid to shoppers" value={formatCurrency(data.payables.shopperPaid)} note="Settled in the period" />
                <Metric label="Still owed to shoppers" value={formatCurrency(data.payables.shopperOutstanding)} note={`${formatCurrency(data.payables.shopperPending)} already scheduled`} />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Gross campaign margin</h2>
                <p className="panel-sub">
                  Revenue minus shopper cost — a gross margin, not profit: agency operating costs are outside this
                  system. Collected basis uses money received; invoiced basis uses issued invoices.
                </p>
              </div>
            </div>
            <div className="panel-body">
              <div className="finance-grid">
                <Metric
                  label="Margin on collected revenue"
                  value={formatCurrency(data.profitability.grossMarginCollected)}
                  note="Collected − shopper fees"
                  tone={data.profitability.grossMarginCollected >= 0 ? 'positive' : 'critical'}
                />
                <Metric
                  label="Margin on invoiced revenue"
                  value={formatCurrency(data.profitability.grossMarginInvoiced)}
                  note="Invoiced − shopper fees"
                  tone={data.profitability.grossMarginInvoiced >= 0 ? 'positive' : 'critical'}
                />
                <Metric label="Campaign-attributed revenue" value={formatCurrency(data.profitability.campaignAttributedRevenue)} note="Invoiced lines linked to a campaign" />
                <Metric label="General service revenue" value={formatCurrency(data.profitability.generalServiceRevenue)} note="Invoice lines with no campaign" />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Receivables ageing</h2>
                <p className="panel-sub">Open invoice value grouped by how long it has been past its due date.</p>
              </div>
            </div>
            <DataTable
              label="Receivables ageing"
              columns={ageingColumns}
              rows={data.receivables.ageing}
              rowKey={(row) => row.bucket}
              empty={<div className="empty-state"><p className="empty-title">Nothing outstanding.</p><p className="empty-copy">Every issued invoice has been settled.</p></div>}
            />
          </section>

          {data.receivables.outstanding === 0 && data.receivables.draftCount > 0 ? (
            <Notice tone="info" title="Drafts are not receivables">
              {formatNumber(data.receivables.draftCount)} draft invoices are waiting to be issued; they become money owed only once issued.
            </Notice>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
