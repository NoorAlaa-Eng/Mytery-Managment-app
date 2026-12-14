import { useEffect, useMemo, useState } from 'react';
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

import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useListResource } from '../hooks/useListResource';
import { api } from '../services/api';
import { formatDate, formatNumber, todayDateOnly } from '../utils/format';

const EMPTY_FORM = {
  campaignName: '',
  brandId: '',
  startDate: '',
  endDate: '',
  description: '',
  status: 'draft',
};

export default function CampaignsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [brandId, setBrandId] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const brandList = useListResource(api.listBrands, { pageSize: 100 });
  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, status, brandId, pageSize: 100 }),
    [debouncedSearch, status, brandId]
  );
  const campaigns = useListResource(api.listCampaigns, params);

  const openDialog = () => {
    const today = todayDateOnly();
    setForm({ ...EMPTY_FORM, brandId: String(brandList.data?.items?.[0]?.brandId ?? ''), startDate: today, endDate: today });
    setFormError(null);
    setDialogOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openDialog();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const closeDialog = () => {
    setDialogOpen(false);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const created = await api.createCampaign({
        campaignName: form.campaignName,
        brandId: Number(form.brandId),
        startDate: form.startDate,
        endDate: form.endDate,
        description: form.description || null,
        status: form.status,
      });
      closeDialog();
      navigate(`/campaigns/${created.campaignId}`);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Campaign',
      render: (campaign) => (
        <>
          <span className="cell-strong">{campaign.campaignName}</span>
          <span className="cell-muted">{campaign.brandName}</span>
        </>
      ),
    },
    {
      header: 'Window',
      className: 'cell-nowrap',
      render: (campaign) => `${formatDate(campaign.startDate)} – ${formatDate(campaign.endDate)}`,
    },
    { header: 'Branches', align: 'right', render: (campaign) => formatNumber(campaign.branchCount) },
    { header: 'Criteria', align: 'right', render: (campaign) => formatNumber(campaign.criteriaCount) },
    { header: 'Assignments', align: 'right', render: (campaign) => formatNumber(campaign.assignmentCount) },
    { header: 'Status', render: (campaign) => <StatusPill status={campaign.status} /> },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Campaigns"
        description="Plan a campaign for one brand, attach its branches and configure the weighted criteria shoppers will be scored against."
        actions={
          <Can permission={PERMISSIONS.campaignsCreate}>
            <button type="button" className="button button--primary" onClick={openDialog}>
              <Plus size={15} aria-hidden="true" />
              New campaign
            </button>
          </Can>
        }
      />

      <Section title="Campaign pipeline" description="Draft campaigns can be prepared before activation; only active campaigns accept assignments.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search campaigns or brands"
          actions={<span className="panel-meta">{formatNumber(campaigns.data?.meta?.total ?? 0)} campaigns</span>}
        >
          <Select value={brandId} onChange={(event) => setBrandId(event.target.value)} aria-label="Filter by brand">
            <option value="">All brands</option>
            {(brandList.data?.items ?? []).map((brand) => (
              <option key={brand.brandId} value={brand.brandId}>
                {brand.brandName}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </Toolbar>

        {campaigns.status === 'error' ? <LoadError error={campaigns.error} onRetry={campaigns.reload} /> : null}
        {campaigns.status === 'loading' ? <LoadingRows /> : null}
        {campaigns.status === 'success' ? (
          <DataTable
            label="Campaigns"
            columns={columns}
            rows={campaigns.data.items}
            rowKey={(campaign) => campaign.campaignId}
            onRowClick={(campaign) => navigate(`/campaigns/${campaign.campaignId}`)}
            empty={<div className="empty-state"><p className="empty-title">No campaigns to show.</p><p className="empty-copy">Adjust the brand or status filter, or create a campaign.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={dialogOpen}
        title="New campaign"
        description="Branches and criteria are configured on the campaign page right after creation."
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="campaign-form" className="button button--primary" disabled={saving}>
              {saving ? 'Creating…' : 'Create campaign'}
            </button>
          </>
        }
      >
        <form id="campaign-form" className="form-grid" onSubmit={submit}>
          {formError ? (
            <div className="field field--full">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}
          <Field label="Campaign name" htmlFor="campaign-name" required className="field--full">
            <TextInput
              id="campaign-name"
              value={form.campaignName}
              onChange={(event) => setForm({ ...form, campaignName: event.target.value })}
              required
              minLength={3}
              maxLength={150}
            />
          </Field>
          <Field label="Brand" htmlFor="campaign-brand" required>
            <Select
              id="campaign-brand"
              value={form.brandId}
              onChange={(event) => setForm({ ...form, brandId: event.target.value })}
              required
            >
              <option value="" disabled>
                Select a brand
              </option>
              {(brandList.data?.items ?? []).map((brand) => (
                <option key={brand.brandId} value={brand.brandId}>
                  {brand.brandName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="campaign-status" hint="Activation requires configured criteria.">
            <Select
              id="campaign-status"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </Field>
          <Field label="Start date" htmlFor="campaign-start" required>
            <TextInput
              id="campaign-start"
              type="date"
              value={form.startDate}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })}
              required
            />
          </Field>
          <Field label="End date" htmlFor="campaign-end" required>
            <TextInput
              id="campaign-end"
              type="date"
              value={form.endDate}
              min={form.startDate}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
              required
            />
          </Field>
          <Field label="Description" htmlFor="campaign-description" className="field--full" hint="Arabic and English text are both supported.">
            <TextArea
              id="campaign-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              maxLength={5000}
            />
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
