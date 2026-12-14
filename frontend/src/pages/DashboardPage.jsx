import { RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';
import { deadlineHint, formatCurrency, formatDate, formatLongDate, formatNumber } from '../utils/format';

const PIPELINE_ORDER = ['draft', 'active', 'completed', 'cancelled'];

function DeadlineWatch({ rows }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No assignments are waiting on a deadline."
        action={
          <Link to="/assignments" className="empty-link">
            Open assignments
          </Link>
        }
      >
        Assign shoppers to campaign branches to start tracking due dates, visit progress and fees.
      </EmptyState>
    );
  }

  // Fee amounts are only present for roles holding payments.read.
  const showFees = rows.some((row) => row.feeAmount !== undefined && row.feeAmount !== null);

  return (
    <div className="table-wrap">
      <table className="data-table" aria-label="Upcoming assignment deadlines">
        <thead>
          <tr>
            <th scope="col">Shopper</th>
            <th scope="col">Campaign / branch</th>
            <th scope="col">Due</th>
            <th scope="col">Status</th>
            {showFees ? (
              <th scope="col" className="align-right">
                Fee
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const hint = deadlineHint(row.deadline);
            return (
              <tr key={row.assignmentId}>
                <td>
                  <span className="cell-strong">{row.shopper}</span>
                </td>
                <td>
                  <span className="cell-strong">{row.campaign}</span>
                  <span className="cell-muted">{row.branch}</span>
                </td>
                <td className="cell-nowrap">
                  <span className="cell-strong">{formatDate(row.deadline)}</span>
                  {hint ? <span className="cell-muted">{hint}</span> : null}
                </td>
                <td>
                  <StatusPill status={row.status} />
                </td>
                {showFees ? <td className="align-right">{formatCurrency(row.feeAmount)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CampaignPipeline({ data }) {
  const counts = Object.fromEntries(data.campaignsByStatus.map((item) => [item.status, item.count]));
  const statuses = [...new Set([...PIPELINE_ORDER, ...data.campaignsByStatus.map((item) => item.status)])];
  const hasCampaigns = data.counts.campaigns > 0;
  // The payments block is omitted by the API for roles without payments.read.
  const payments = data.payments ?? null;
  const hasPayments = payments ? payments.paidCount + payments.pendingCount > 0 : false;

  return (
    <>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Campaign pipeline</h2>
          <p className="panel-sub">Campaigns by lifecycle state, from planning to close-out.</p>
        </div>
        <span className="panel-meta">{formatNumber(data.counts.campaigns)} total</span>
      </div>

      {hasCampaigns ? (
        <div className="panel-body">
          <div className="pipeline">
            {statuses.map((status) => (
              <div className="pipeline-row" key={status}>
                <span className="pipeline-label">
                  <span className="pipeline-dot" aria-hidden="true" />
                  {status}
                </span>
                <span className="pipeline-count">{formatNumber(counts[status] ?? 0)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <EmptyState
          title="No campaigns have been planned yet."
          action={
            <Link to="/campaigns" className="empty-link">
              Open campaigns
            </Link>
          }
        >
          A campaign anchors the brand, branches, weighted criteria and the assignments that follow.
        </EmptyState>
      )}

      {payments ? (
        <div className="panel-body">
          <div className="panel-divider" />
          <div className="metric-row">
            <span>Pending payments</span>
            <span className="metric-value">{formatCurrency(payments.pendingTotal)}</span>
          </div>
          <div className="metric-row">
            <span>Paid to date</span>
            <span className="metric-value">{formatCurrency(payments.paidTotal)}</span>
          </div>
          <p className="metric-note">
            {hasPayments
              ? `${formatNumber(payments.pendingCount)} pending · ${formatNumber(payments.paidCount)} paid`
              : 'No payment records yet.'}
          </p>
        </div>
      ) : (
        <div className="panel-body">
          <div className="panel-divider" />
          <p className="metric-note">Payment figures are not part of your role.</p>
        </div>
      )}
    </>
  );
}

function RecentCampaigns({ rows }) {
  return (
    <>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Recent campaigns</h2>
          <p className="panel-sub">The latest campaign windows across all brands.</p>
        </div>
        <span className="panel-meta">{formatNumber(rows.length)} shown</span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No campaigns yet."
          action={
            <Link to="/campaigns" className="empty-link">
              Open campaigns
            </Link>
          }
        >
          Once a campaign is created it appears here with its brand, date window and branch coverage.
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="data-table" aria-label="Recent campaigns">
            <thead>
              <tr>
                <th scope="col">Campaign</th>
                <th scope="col">Brand</th>
                <th scope="col">Window</th>
                <th scope="col" className="align-right">
                  Branches
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.campaignId}>
                  <td>
                    <span className="cell-strong">{row.name}</span>
                  </td>
                  <td>{row.brand}</td>
                  <td className="cell-nowrap">
                    {formatDate(row.startDate)} – {formatDate(row.endDate)}
                  </td>
                  <td className="align-right">{formatNumber(row.branchCount)}</td>
                  <td>
                    <StatusPill status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Snapshot({ counts }) {
  const entries = [
    ['brands', counts.brands],
    ['branches', counts.branches],
    ['shoppers', counts.shoppers],
    ['campaigns', counts.campaigns],
    ['assignments', counts.assignments],
    ['visits', counts.visits],
    ['reviews', counts.reviews],
  ];

  return (
    <div className="snapshot" aria-label="Operations snapshot">
      {entries.map(([label, value]) => (
        <span key={label}>
          <strong>{formatNumber(value)}</strong> {label}
        </span>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="dashboard-work" aria-busy="true" aria-label="Loading operations summary">
      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="skeleton skeleton-line" style={{ width: '150px' }} />
            <div className="skeleton skeleton-line" style={{ width: '230px', marginTop: '8px' }} />
          </div>
        </div>
        <div className="skeleton-stack">
          {Array.from({ length: 5 }).map((_, index) => (
            <div className="skeleton skeleton-line" key={index} style={{ width: `${88 - index * 6}%` }} />
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="skeleton skeleton-line" style={{ width: '130px' }} />
            <div className="skeleton skeleton-line" style={{ width: '200px', marginTop: '8px' }} />
          </div>
        </div>
        <div className="skeleton-stack">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="skeleton skeleton-line" key={index} style={{ width: `${80 - index * 8}%` }} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ErrorPanel({ error, onRetry }) {
  return (
    <div className="error-state" role="alert">
      <p className="error-title">Could not load the operations summary</p>
      <p className="error-copy">
        {error?.message ? `${error.message}. ` : ''}Confirm the Express API is running on port 5000 and the database
        is reachable, then try again.
      </p>
      <div className="error-actions">
        <button type="button" className="button button--ghost" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

function SummaryContent({ data }) {
  return (
    <>
      <div className="dashboard-work">
        <section className="panel" aria-labelledby="deadline-title">
          <div className="panel-head">
            <div>
              <h2 className="panel-title" id="deadline-title">
                Deadline watch
              </h2>
              <p className="panel-sub">Open assignments by nearest deadline.</p>
            </div>
            <span className="panel-meta">{formatNumber(data.counts.openAssignments)} open</span>
          </div>
          <DeadlineWatch rows={data.upcomingDeadlines} />
        </section>

        <section className="panel" aria-labelledby="pipeline-title">
          <CampaignPipeline data={data} />
        </section>
      </div>

      <section className="panel" aria-labelledby="attention-title">
        <div className="panel-head">
          <div>
            <h2 className="panel-title" id="attention-title">
              Needs attention
            </h2>
            <p className="panel-sub">Queues that block fieldwork, review or payment right now.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="pipeline">
            <Link className="pipeline-row" to="/assignments?overdue=true">
              <span className="pipeline-label">
                <span className="pipeline-dot" aria-hidden="true" />
                Overdue assignments
              </span>
              <span className="pipeline-count">{formatNumber(data.counts.overdueAssignments)}</span>
            </Link>
            <Link className="pipeline-row" to="/reviews">
              <span className="pipeline-label">
                <span className="pipeline-dot" aria-hidden="true" />
                Visits awaiting review
              </span>
              <span className="pipeline-count">{formatNumber(data.counts.visitsAwaitingReview)}</span>
            </Link>
            <Link className="pipeline-row" to="/visits?status=correction_required">
              <span className="pipeline-label">
                <span className="pipeline-dot" aria-hidden="true" />
                Reports requiring corrections
              </span>
              <span className="pipeline-count">{formatNumber(data.counts.reportsRequiringCorrections)}</span>
            </Link>
            <Link className="pipeline-row" to="/campaigns?status=active">
              <span className="pipeline-label">
                <span className="pipeline-dot" aria-hidden="true" />
                Active campaigns
              </span>
              <span className="pipeline-count">{formatNumber(data.counts.activeCampaigns)}</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="recent-title">
        <RecentCampaigns rows={data.recentCampaigns} />
      </section>

      <Snapshot counts={data.counts} />
    </>
  );
}

export default function DashboardPage() {
  const summary = useApiResource(api.getDashboardSummary);
  const isLoading = summary.status === 'loading';

  return (
    <div className="page">
      <PageHeader
        title="Operations overview"
        description="What needs attention across live campaigns, assignments and payments right now."
        actions={
          <>
            <span className="page-date">{formatLongDate()}</span>
            <button
              type="button"
              className="button button--ghost"
              onClick={summary.reload}
              disabled={isLoading}
            >
              <RefreshCw size={15} aria-hidden="true" className={isLoading ? 'spin' : undefined} />
              Refresh
            </button>
            <Can permission={PERMISSIONS.campaignsCreate}>
              <Link to="/campaigns?new=1" className="button button--primary">
                New campaign
              </Link>
            </Can>
          </>
        }
      />

      {summary.status === 'error' ? <ErrorPanel error={summary.error} onRetry={summary.reload} /> : null}
      {isLoading ? <DashboardSkeleton /> : null}
      {summary.status === 'success' ? <SummaryContent data={summary.data} /> : null}
    </div>
  );
}
