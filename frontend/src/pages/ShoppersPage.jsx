import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextInput } from '../components/Form';
import { DetailGrid, LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Toolbar from '../components/Toolbar';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';

import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

const EMPTY_FORM = { fullName: '', phone: '', email: '', city: '', status: 'active' };

export default function ShoppersPage() {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, city, status, pageSize: 100 }),
    [debouncedSearch, city, status]
  );
  const shoppers = useListResource(api.listShoppers, params);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const openEdit = (shopper) => {
    setEditing(shopper);
    setForm({
      fullName: shopper.fullName,
      phone: shopper.phone,
      email: shopper.email ?? '',
      city: shopper.city,
      status: shopper.status,
    });
    setFormError(null);
    setDetail(null);
  };

  const openDetail = async (shopper) => {
    setDetail({ loading: true, shopper: null });
    setDetailLoading(true);
    try {
      const data = await api.getShopper(shopper.shopperId);
      setDetail({ loading: false, shopper: data });
    } catch (error) {
      setDetail({ loading: false, shopper: null, error: error.message });
    } finally {
      setDetailLoading(false);
    }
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
        fullName: form.fullName,
        phone: form.phone,
        email: form.email || null,
        city: form.city,
        status: form.status,
      };
      if (editing) {
        await api.updateShopper(editing.shopperId, payload);
        setNotice(`Updated ${payload.fullName}.`);
      } else {
        await api.createShopper(payload);
        setNotice(`Registered ${payload.fullName}.`);
      }
      closeDialog();
      shoppers.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Shopper',
      render: (shopper) => (
        <>
          <span className="cell-strong">{shopper.fullName}</span>
          <span className="cell-muted">{shopper.email ?? 'No email recorded'}</span>
        </>
      ),
    },
    { header: 'Phone', render: (shopper) => shopper.phone, className: 'cell-nowrap' },
    { header: 'City', render: (shopper) => shopper.city },
    { header: 'Joined', render: (shopper) => formatDate(shopper.joinDate), className: 'cell-nowrap' },
    { header: 'Assignments', align: 'right', render: (shopper) => formatNumber(shopper.assignmentCount) },
    { header: 'Status', render: (shopper) => <StatusPill status={shopper.status} /> },
    {
      header: '',
      align: 'right',
      render: (shopper) => (
        <span className="inline-list">
          <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); openDetail(shopper); }}>
            History
          </button>
          <Can permission={PERMISSIONS.shoppersUpdate}>
            <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); openEdit(shopper); }}>
              Edit
            </button>
          </Can>
        </span>
      ),
    },
  ];

  const historyColumns = [
    {
      header: 'Campaign',
      render: (row) => (
        <>
          <span className="cell-strong">{row.campaignName}</span>
          <span className="cell-muted">{row.branchName}</span>
        </>
      ),
    },
    { header: 'Deadline', render: (row) => formatDate(row.deadline), className: 'cell-nowrap' },
    { header: 'Status', render: (row) => <StatusPill status={row.status} /> },
    { header: 'Visits', align: 'right', render: (row) => formatNumber(row.visitCount) },
    { header: 'Paid', align: 'right', render: (row) => formatCurrency(row.paidAmount) },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Shoppers"
        description="Field shoppers available for assignment, with their contact details and completed fieldwork history."
        actions={
          <Can permission={PERMISSIONS.shoppersCreate}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New shopper
            </button>
          </Can>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <Section title="Shopper directory" description="Phone numbers are required; email addresses are optional and unique when supplied.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search shoppers, phones or emails"
          actions={<span className="panel-meta">{formatNumber(shoppers.data?.meta?.total ?? 0)} shoppers</span>}
        >
          <TextInput
            className="toolbar-search"
            placeholder="Filter by city"
            aria-label="Filter by city"
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Toolbar>

        {shoppers.status === 'error' ? <LoadError error={shoppers.error} onRetry={shoppers.reload} /> : null}
        {shoppers.status === 'loading' ? <LoadingRows /> : null}
        {shoppers.status === 'success' ? (
          <DataTable
            label="Shoppers"
            columns={columns}
            rows={shoppers.data.items}
            rowKey={(shopper) => shopper.shopperId}
            onRowClick={openDetail}
            empty={<div className="empty-state"><p className="empty-title">No shoppers to show.</p><p className="empty-copy">Adjust the city or status filter, or register a shopper.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={editing !== undefined}
        title={editing ? 'Edit shopper' : 'New shopper'}
        description="Demonstration records only; contact details are fictional."
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>Cancel</button>
            <button type="submit" form="shopper-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Register shopper'}
            </button>
          </>
        }
      >
        <form id="shopper-form" className="form-grid" onSubmit={submit}>
          {formError ? <div className="field field--full"><Notice tone="critical">{formError}</Notice></div> : null}
          <Field label="Full name" htmlFor="shopper-name" required className="field--full">
            <TextInput id="shopper-name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required minLength={3} maxLength={150} />
          </Field>
          <Field label="Phone" htmlFor="shopper-phone" required>
            <TextInput id="shopper-phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required maxLength={30} />
          </Field>
          <Field label="City" htmlFor="shopper-city" required>
            <TextInput id="shopper-city" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} required maxLength={100} />
          </Field>
          <Field label="Email" htmlFor="shopper-email" hint="Optional. Must be unique when provided.">
            <TextInput id="shopper-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={254} />
          </Field>
          <Field label="Status" htmlFor="shopper-status">
            <Select id="shopper-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        size="wide"
        title="Shopper profile"
        onClose={() => setDetail(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setDetail(null)}>Close</button>
            {detail?.shopper ? (
              <Can permission={PERMISSIONS.shoppersUpdate}>
                <button type="button" className="button button--primary" onClick={() => openEdit(detail.shopper)}>Edit shopper</button>
              </Can>
            ) : null}
          </>
        }
      >
        {detailLoading ? <LoadingRows rows={3} /> : null}
        {detail?.error ? <Notice tone="critical">{detail.error}</Notice> : null}
        {detail?.shopper ? (
          <div className="stack">
            <DetailGrid
              items={[
                { label: 'Name', value: detail.shopper.fullName },
                { label: 'Status', value: <StatusPill status={detail.shopper.status} /> },
                { label: 'Phone', value: detail.shopper.phone },
                { label: 'Email', value: detail.shopper.email ?? '—' },
                { label: 'City', value: detail.shopper.city },
                { label: 'Joined', value: formatDate(detail.shopper.joinDate) },
                { label: 'Assignments', value: formatNumber(detail.shopper.assignmentCount) },
                { label: 'Paid to date', value: formatCurrency(detail.shopper.totalPaid) },
              ]}
            />
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">Assignment history</h3>
                  <p className="panel-sub">Every campaign branch this shopper has worked on.</p>
                </div>
              </div>
              <DataTable
                label="Shopper assignment history"
                columns={historyColumns}
                rows={detail.shopper.history}
                rowKey={(row) => row.assignmentId}
                empty={<div className="empty-state"><p className="empty-title">No assignments yet.</p></div>}
              />
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
