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

const EMPTY_FORM = {
  brandName: '',
  industryType: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  status: 'active',
};

export default function BrandsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(() => ({ search: debouncedSearch, status, pageSize: 100 }), [debouncedSearch, status]);
  const brands = useListResource(api.listBrands, params);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const openEdit = (brand) => {
    setEditing(brand);
    setForm({
      brandName: brand.brandName,
      industryType: brand.industryType ?? '',
      contactName: brand.contactName ?? '',
      contactEmail: brand.contactEmail ?? '',
      contactPhone: brand.contactPhone ?? '',
      status: brand.status,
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
        brandName: form.brandName,
        industryType: form.industryType || null,
        contactName: form.contactName || null,
        contactEmail: form.contactEmail || null,
        contactPhone: form.contactPhone || null,
        status: form.status,
      };
      if (editing) {
        await api.updateBrand(editing.brandId, payload);
        setNotice(`Updated ${payload.brandName}.`);
      } else {
        await api.createBrand(payload);
        setNotice(`Created ${payload.brandName}.`);
      }
      closeDialog();
      brands.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Brand',
      render: (brand) => (
        <>
          <span className="cell-strong">{brand.brandName}</span>
          <span className="cell-muted">{brand.industryType ?? 'No industry recorded'}</span>
        </>
      ),
    },
    {
      header: 'Contact',
      render: (brand) =>
        brand.contactName || brand.contactEmail ? (
          <>
            <span>{brand.contactName ?? '—'}</span>
            <span className="cell-muted">{brand.contactEmail ?? brand.contactPhone ?? ''}</span>
          </>
        ) : (
          <span className="muted">Not recorded</span>
        ),
    },
    { header: 'Branches', align: 'right', render: (brand) => formatNumber(brand.branchCount) },
    { header: 'Campaigns', align: 'right', render: (brand) => formatNumber(brand.campaignCount) },
    { header: 'Status', render: (brand) => <StatusPill status={brand.status} /> },
    {
      header: '',
      align: 'right',
      render: (brand) => (
        <Can permission={PERMISSIONS.brandsUpdate} fallback={<span className="muted">-</span>}>
          <button type="button" className="link-button" onClick={() => openEdit(brand)}>
            Edit
          </button>
        </Can>
      ),
    },
  ];

  const dialogOpen = editing !== undefined;

  return (
    <div className="page">
      <PageHeader
        title="Brands"
        description="Client brands, their industry and the branches available to campaigns."
        actions={
          <Can permission={PERMISSIONS.brandsCreate}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New brand
            </button>
          </Can>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <Section title="Brand directory" description="Each brand that commissions campaigns, with its industry and contact details.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search brands or industries"
          actions={<span className="panel-meta">{formatNumber(brands.data?.meta?.total ?? 0)} brands</span>}
        >
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Toolbar>

        {brands.status === 'error' ? <LoadError error={brands.error} onRetry={brands.reload} /> : null}
        {brands.status === 'loading' ? <LoadingRows /> : null}
        {brands.status === 'success' ? (
          <DataTable
            label="Brands"
            columns={columns}
            rows={brands.data.items}
            rowKey={(brand) => brand.brandId}
            empty={<div className="empty-state"><p className="empty-title">No brands to show.</p><p className="empty-copy">Adjust the search or status filter, or create a new brand.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={dialogOpen}
        title={editing ? 'Edit brand' : 'New brand'}
        description="Contact details are optional and stay internal to the agency."
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="brand-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create brand'}
            </button>
          </>
        }
      >
        <form id="brand-form" className="form-grid" onSubmit={submit}>
          {formError ? (
            <div className="field field--full">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}
          <Field label="Brand name" htmlFor="brand-name" required className="field--full">
            <TextInput
              id="brand-name"
              value={form.brandName}
              onChange={(event) => setForm({ ...form, brandName: event.target.value })}
              required
              minLength={2}
              maxLength={150}
            />
          </Field>
          <Field label="Industry" htmlFor="brand-industry" hint="Example: Retail, banking, healthcare.">
            <TextInput
              id="brand-industry"
              value={form.industryType}
              onChange={(event) => setForm({ ...form, industryType: event.target.value })}
              maxLength={100}
            />
          </Field>
          <Field label="Status" htmlFor="brand-status">
            <Select
              id="brand-status"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Contact name" htmlFor="brand-contact">
            <TextInput
              id="brand-contact"
              value={form.contactName}
              onChange={(event) => setForm({ ...form, contactName: event.target.value })}
              maxLength={150}
            />
          </Field>
          <Field label="Contact phone" htmlFor="brand-phone">
            <TextInput
              id="brand-phone"
              value={form.contactPhone}
              onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
              maxLength={30}
            />
          </Field>
          <Field label="Contact email" htmlFor="brand-email" className="field--full">
            <TextInput
              id="brand-email"
              type="email"
              value={form.contactEmail}
              onChange={(event) => setForm({ ...form, contactEmail: event.target.value })}
              maxLength={254}
            />
          </Field>
        </form>
      </Dialog>
    </div>
  );
}
