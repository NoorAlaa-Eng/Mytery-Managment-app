import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';

import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatNumber } from '../utils/format';

const EMPTY_FORM = { brandId: '', branchName: '', city: '', address: '', status: 'active' };

export default function BranchesPage() {
  const [search, setSearch] = useState('');
  const [brandId, setBrandId] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);

  const brandList = useListResource(api.listBrands, { pageSize: 100 });
  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, brandId, status, pageSize: 100 }),
    [debouncedSearch, brandId, status]
  );
  const branches = useListResource(api.listBranches, params);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, brandId: brandId || String(brandList.data?.items?.[0]?.brandId ?? '') });
    setFormError(null);
  };

  const openEdit = (branch) => {
    setEditing(branch);
    setForm({
      brandId: String(branch.brandId),
      branchName: branch.branchName,
      city: branch.city,
      address: branch.address,
      status: branch.status,
    });
    setFormError(null);
  };

  const closeDialog = () => {
    setEditing(undefined);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        brandId: Number(form.brandId),
        branchName: form.branchName,
        city: form.city,
        address: form.address,
        status: form.status,
      };
      if (editing) {
        await api.updateBranch(editing.branchId, payload);
        setNotice(`Updated ${payload.branchName}.`);
      } else {
        await api.createBranch(payload);
        setNotice(`Created ${payload.branchName}.`);
      }
      closeDialog();
      branches.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Branch',
      render: (branch) => (
        <>
          <span className="cell-strong">{branch.branchName}</span>
          <span className="cell-muted">{branch.address}</span>
        </>
      ),
    },
    { header: 'Brand', render: (branch) => branch.brandName },
    { header: 'City', render: (branch) => branch.city, className: 'cell-nowrap' },
    { header: 'Campaigns', align: 'right', render: (branch) => formatNumber(branch.campaignCount) },
    { header: 'Status', render: (branch) => <StatusPill status={branch.status} /> },
    {
      header: '',
      align: 'right',
      render: (branch) => (
        <Can permission={PERMISSIONS.branchesUpdate} fallback={<span className="muted">-</span>}>
          <button type="button" className="link-button" onClick={() => openEdit(branch)}>
            Edit
          </button>
        </Can>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Branches"
        description="Every branch belongs to exactly one brand, so campaigns can only use branches from their own brand."
        actions={
          <Can permission={PERMISSIONS.branchesCreate}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New branch
            </button>
          </Can>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <Section title="Branch directory" description="Every branch belongs to one brand and can be attached to that brand's campaigns.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search branches, cities or addresses"
          actions={<span className="panel-meta">{formatNumber(branches.data?.meta?.total ?? 0)} branches</span>}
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
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Toolbar>

        {branches.status === 'error' ? <LoadError error={branches.error} onRetry={branches.reload} /> : null}
        {branches.status === 'loading' ? <LoadingRows /> : null}
        {branches.status === 'success' ? (
          <DataTable
            label="Branches"
            columns={columns}
            rows={branches.data.items}
            rowKey={(branch) => branch.branchId}
            empty={<div className="empty-state"><p className="empty-title">No branches to show.</p><p className="empty-copy">Adjust the brand, status or search filter, or add a branch.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={editing !== undefined}
        title={editing ? 'Edit branch' : 'New branch'}
        description="The brand cannot change once the branch is attached to a campaign."
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="branch-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create branch'}
            </button>
          </>
        }
      >
        <form id="branch-form" className="form-grid" onSubmit={submit}>
          {formError ? (
            <div className="field field--full">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}
          <Field
            label="Brand"
            htmlFor="branch-brand"
            required
            className="field--full"
            hint={editing?.campaignCount > 0 ? 'Locked: this branch is already attached to a campaign.' : undefined}
          >
            <Select
              id="branch-brand"
              value={form.brandId}
              onChange={(event) => setForm({ ...form, brandId: event.target.value })}
              required
              disabled={Boolean(editing?.campaignCount)}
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
          <Field label="Branch name" htmlFor="branch-name" required>
            <TextInput
              id="branch-name"
              value={form.branchName}
              onChange={(event) => setForm({ ...form, branchName: event.target.value })}
              required
              maxLength={150}
            />
          </Field>
          <Field label="City" htmlFor="branch-city" required>
            <TextInput
              id="branch-city"
              value={form.city}
              onChange={(event) => setForm({ ...form, city: event.target.value })}
              required
              maxLength={100}
            />
          </Field>
          <Field label="Address" htmlFor="branch-address" required className="field--full">
            <TextInput
              id="branch-address"
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              required
              maxLength={255}
            />
          </Field>
          <Field label="Status" htmlFor="branch-status">
            <Select
              id="branch-status"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
