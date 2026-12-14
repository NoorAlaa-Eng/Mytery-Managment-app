import { useMemo, useState } from 'react';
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

import { useListResource } from '../hooks/useListResource';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatNumber } from '../utils/format';

const EMPTY_FORM = { criterionName: '', description: '', responseType: 'score', maxScore: '5', status: 'active' };

const TYPE_LABELS = { score: 'Score', text: 'Text', yes_no: 'Yes / no' };

export default function CriteriaPage() {
  const [search, setSearch] = useState('');
  const [responseType, setResponseType] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, responseType, status, pageSize: 100 }),
    [debouncedSearch, responseType, status]
  );
  const criteria = useListResource(api.listCriteria, params);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const openEdit = (criterion) => {
    setEditing(criterion);
    setForm({
      criterionName: criterion.criterionName,
      description: criterion.description ?? '',
      responseType: criterion.responseType,
      maxScore: criterion.maxScore === null ? '' : String(criterion.maxScore),
      status: criterion.status,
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
        criterionName: form.criterionName,
        description: form.description || null,
        status: form.status,
      };
      if (form.responseType === 'score') {
        payload.maxScore = Number(form.maxScore);
      } else {
        payload.maxScore = null;
      }

      if (editing) {
        await api.updateCriterion(editing.criterionId, payload);
        setNotice(`Updated ${payload.criterionName}.`);
      } else {
        await api.createCriterion({ ...payload, responseType: form.responseType });
        setNotice(`Created ${payload.criterionName}.`);
      }
      closeDialog();
      criteria.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Criterion',
      render: (criterion) => (
        <>
          <span className="cell-strong">{criterion.criterionName}</span>
          <span className="cell-muted">{criterion.description ?? 'No description'}</span>
        </>
      ),
    },
    { header: 'Response', render: (criterion) => TYPE_LABELS[criterion.responseType] ?? criterion.responseType },
    {
      header: 'Max score',
      align: 'right',
      render: (criterion) => (criterion.maxScore === null ? <span className="muted">—</span> : formatNumber(criterion.maxScore)),
    },
    { header: 'Campaigns', align: 'right', render: (criterion) => formatNumber(criterion.campaignCount) },
    { header: 'Status', render: (criterion) => <StatusPill status={criterion.status} /> },
    {
      header: '',
      align: 'right',
      render: (criterion) => (
        <Can permission={PERMISSIONS.criteriaUpdate} fallback={<span className="muted">-</span>}>
          <button type="button" className="link-button" onClick={() => openEdit(criterion)}>
            Edit
          </button>
        </Can>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Evaluation criteria"
        description="A reusable library. Each campaign selects its own subset and assigns weights that add up to 100."
        actions={
          <Can permission={PERMISSIONS.criteriaCreate}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New criterion
            </button>
          </Can>
        }
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <Section title="Criteria library" description="Score criteria carry a maximum score; narrative criteria do not.">
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search criteria"
          actions={<span className="panel-meta">{formatNumber(criteria.data?.meta?.total ?? 0)} criteria</span>}
        >
          <Select value={responseType} onChange={(event) => setResponseType(event.target.value)} aria-label="Filter by response type">
            <option value="">All response types</option>
            <option value="score">Score</option>
            <option value="yes_no">Yes / no</option>
            <option value="text">Text</option>
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Toolbar>

        {criteria.status === 'error' ? <LoadError error={criteria.error} onRetry={criteria.reload} /> : null}
        {criteria.status === 'loading' ? <LoadingRows /> : null}
        {criteria.status === 'success' ? (
          <DataTable
            label="Evaluation criteria"
            columns={columns}
            rows={criteria.data.items}
            rowKey={(criterion) => criterion.criterionId}
            empty={<div className="empty-state"><p className="empty-title">No criteria to show.</p><p className="empty-copy">Adjust the response type or status filter, or add a criterion.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={editing !== undefined}
        title={editing ? 'Edit criterion' : 'New criterion'}
        description="The response type is fixed after creation because recorded answers depend on it."
        onClose={closeDialog}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="criterion-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create criterion'}
            </button>
          </>
        }
      >
        <form id="criterion-form" className="form-grid" onSubmit={submit}>
          {formError ? (
            <div className="field field--full">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}
          <Field label="Criterion name" htmlFor="criterion-name" required className="field--full">
            <TextInput
              id="criterion-name"
              value={form.criterionName}
              onChange={(event) => setForm({ ...form, criterionName: event.target.value })}
              required
              maxLength={150}
            />
          </Field>
          <Field label="Description" htmlFor="criterion-description" className="field--full" hint="Shown to shoppers on the evaluation form.">
            <TextArea
              id="criterion-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              maxLength={5000}
            />
          </Field>
          <Field label="Response type" htmlFor="criterion-type" required>
            <Select
              id="criterion-type"
              value={form.responseType}
              onChange={(event) => setForm({ ...form, responseType: event.target.value })}
              disabled={Boolean(editing)}
            >
              <option value="score">Score</option>
              <option value="yes_no">Yes / no</option>
              <option value="text">Text</option>
            </Select>
          </Field>
          {form.responseType === 'score' ? (
            <Field label="Maximum score" htmlFor="criterion-max" required>
              <TextInput
                id="criterion-max"
                type="number"
                min="0.01"
                max="100"
                step="0.5"
                value={form.maxScore}
                onChange={(event) => setForm({ ...form, maxScore: event.target.value })}
                required
              />
            </Field>
          ) : null}
          <Field label="Status" htmlFor="criterion-status">
            <Select
              id="criterion-status"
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
