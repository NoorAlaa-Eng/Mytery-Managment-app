import { useCallback, useMemo, useState } from 'react';
import DataTable from '../components/DataTable';
import { LoadError, LoadingRows } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import Toolbar from '../components/Toolbar';
import { Select, TextInput } from '../components/Form';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { formatCurrency, formatDate } from '../utils/format';

function marginTone(value) {
  return value >= 0 ? 'positive' : 'critical';
}

export default function CampaignProfitabilityPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [brandId, setBrandId] = useState('');

  const period = useMemo(
    () => ({ from: from || undefined, to: to || undefined, brandId: brandId || undefined }),
    [from, to, brandId]
  );
  const loader = useCallback(() => api.campaignFinancials(period), [period]);
  const campaigns = useApiResource(loader);
  const clients = useApiResource(api.clientDirectory);

  const columns = [
    {
      header: 'Campaign',
      render: (row) => (
        <>
          <span className="cell-strong">{row.campaignName}</span>
          <span className="cell-muted">{row.brandName} · {row.campaignStatus}</span>
        </>
      ),
    },
    { header: 'Window', render: (row) => `${formatDate(row.startDate)} → ${formatDate(row.endDate)}`, className: 'cell-nowrap' },
    { header: 'Invoiced', align: 'right', render: (row) => formatCurrency(row.invoicedRevenue) },
    { header: 'Collected', align: 'right', render: (row) => formatCurrency(row.collectedRevenue) },
    { header: 'Receivable', align: 'right', render: (row) => formatCurrency(row.outstandingReceivable) },
    { header: 'Shopper cost', align: 'right', render: (row) => formatCurrency(row.shopperCostTotal) },
    {
      header: 'Margin (collected)',
      align: 'right',
      render: (row) => <span className={`finance-margin finance-margin--${marginTone(row.grossMarginCollected)}`}>{formatCurrency(row.grossMarginCollected)}</span>,
    },
    {
      header: 'Margin (invoiced)',
      align: 'right',
      render: (row) => <span className={`finance-margin finance-margin--${marginTone(row.grossMarginInvoiced)}`}>{formatCurrency(row.grossMarginInvoiced)}</span>,
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Campaign profitability"
        description="Client revenue attributed to each campaign against the shopper fees it cost. A gross margin, not profit — agency operating costs are outside this system."
      />

      <Toolbar actions={<span className="panel-meta">{campaigns.data ? `${campaigns.data.length} campaigns` : 'Loading…'}</span>}>
        <label className="field-inline">
          <span>From</span>
          <TextInput type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Campaign window from" />
        </label>
        <label className="field-inline">
          <span>To</span>
          <TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Campaign window to" />
        </label>
        <Select value={brandId} onChange={(event) => setBrandId(event.target.value)} aria-label="Filter by brand">
          <option value="">All brands</option>
          {(clients.data ?? []).map((brand) => (<option key={brand.brandId} value={brand.brandId}>{brand.brandName}</option>))}
        </Select>
      </Toolbar>

      {campaigns.status === 'error' ? <LoadError error={campaigns.error} onRetry={campaigns.reload} /> : null}
      {campaigns.status === 'loading' ? <LoadingRows rows={4} /> : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Revenue and shopper cost by campaign</h2>
            <p className="panel-sub">
              Invoiced revenue counts issued invoice lines linked to the campaign. Collected revenue spreads each
              invoice payment across its lines in proportion to their value, so nothing is counted twice. General
              service lines without a campaign stay unattributed and never appear here.
            </p>
          </div>
        </div>
        {campaigns.status === 'success' ? (
          <DataTable
            label="Campaign profitability"
            columns={columns}
            rows={campaigns.data}
            rowKey={(row) => row.campaignId}
            empty={<div className="empty-state"><p className="empty-title">No campaigns in this window.</p><p className="empty-copy">Adjust the dates or the brand filter.</p></div>}
          />
        ) : null}
      </section>
    </div>
  );
}
