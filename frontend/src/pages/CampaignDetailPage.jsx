import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import DataTable from '../components/DataTable';
import Dialog from '../components/Dialog';
import { Field, Select, TextArea, TextInput } from '../components/Form';
import { DetailGrid, LoadError, LoadingRows, Notice, Section } from '../components/Feedback';
import PageHeader from '../components/PageHeader';
import StatusPill from '../components/StatusPill';
import Can from '../auth/Can';
import { PERMISSIONS } from '../auth/permissions';
import { useApiResource } from '../hooks/useApiResource';
import { useListResource } from '../hooks/useListResource';
import { api } from '../services/api';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

const TYPE_LABELS = { score: 'Score', text: 'Text', yes_no: 'Yes / no' };

export default function CampaignDetailPage() {
  const { id } = useParams();
  const campaignId = Number(id);

  const campaign = useApiResource(useCallback(() => api.getCampaign(campaignId), [campaignId]));
  const brandId = campaign.data?.brandId ?? null;
  const brandBranches = useApiResource(
    useCallback(
      () => (brandId ? api.listBranches({ brandId, pageSize: 100 }) : Promise.resolve({ items: [], meta: { total: 0 } })),
      [brandId]
    )
  );
  const criteriaLibrary = useListResource(api.listCriteria, { status: 'active', pageSize: 100 });
  const assignments = useListResource(api.listAssignments, { campaignId, pageSize: 100 });

  const [notice, setNotice] = useState(null);
  const [noticeTone, setNoticeTone] = useState('info');
  const [removingId, setRemovingId] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [editError, setEditError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [branchOpen, setBranchOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({ branchId: '', plannedVisitCount: '2', scheduledStartDate: '', scheduledEndDate: '' });
  const [branchError, setBranchError] = useState(null);

  const [branchEdit, setBranchEdit] = useState(null);
  const [branchEditError, setBranchEditError] = useState(null);

  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [criteriaRows, setCriteriaRows] = useState([]);
  const [criteriaError, setCriteriaError] = useState(null);

  useEffect(() => {
    if (!campaign.data) return;
    setEditForm({
      campaignName: campaign.data.campaignName,
      description: campaign.data.description ?? '',
      startDate: campaign.data.startDate,
      endDate: campaign.data.endDate,
      status: campaign.data.status,
    });
  }, [campaign.data]);

  const reloadAll = () => {
    campaign.reload();
    assignments.reload();
  };

  const usedBranchIds = new Set((campaign.data?.branches ?? []).map((branch) => branch.branchId));
  const availableBranches = (brandBranches.data?.items ?? []).filter((branch) => !usedBranchIds.has(branch.branchId));

  const saveEdit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setEditError(null);
    try {
      await api.updateCampaign(campaignId, {
        campaignName: editForm.campaignName,
        description: editForm.description || null,
        startDate: editForm.startDate,
        endDate: editForm.endDate,
        status: editForm.status,
      });
      setEditOpen(false);
      setNotice('Campaign updated.');
      reloadAll();
    } catch (error) {
      setEditError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const addBranch = async (event) => {
    event.preventDefault();
    setSaving(true);
    setBranchError(null);
    try {
      await api.addCampaignBranch(campaignId, {
        branchId: Number(branchForm.branchId),
        plannedVisitCount: Number(branchForm.plannedVisitCount),
        scheduledStartDate: branchForm.scheduledStartDate || null,
        scheduledEndDate: branchForm.scheduledEndDate || null,
      });
      setBranchOpen(false);
      setBranchForm({ branchId: '', plannedVisitCount: '2', scheduledStartDate: '', scheduledEndDate: '' });
      setNotice('Branch added to the campaign.');
      reloadAll();
    } catch (error) {
      setBranchError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const removeBranch = async (link) => {
    if (!window.confirm(`Remove ${link.branchName} from this campaign?`)) return;
    setNotice(null);
    setRemovingId(link.campaignBranchId);
    try {
      await api.removeCampaignBranch(campaignId, link.campaignBranchId);
      setNoticeTone('info');
      setNotice(`${link.branchName} removed from the campaign.`);
      reloadAll();
    } catch (error) {
      setNoticeTone('critical');
      setNotice(error.message);
    } finally {
      setRemovingId(null);
    }
  };

  const openBranchEdit = (branch) => {
    setBranchEdit({
      campaignBranchId: branch.campaignBranchId,
      branchName: branch.branchName,
      plannedVisitCount: String(branch.plannedVisitCount),
      scheduledStartDate: branch.scheduledStartDate ?? '',
      scheduledEndDate: branch.scheduledEndDate ?? '',
    });
    setBranchEditError(null);
  };

  const saveBranchEdit = async (event) => {
    event.preventDefault();
    if (!branchEdit) return;
    setSaving(true);
    setBranchEditError(null);
    try {
      await api.updateCampaignBranch(campaignId, branchEdit.campaignBranchId, {
        plannedVisitCount: Number(branchEdit.plannedVisitCount),
        scheduledStartDate: branchEdit.scheduledStartDate || null,
        scheduledEndDate: branchEdit.scheduledEndDate || null,
      });
      setBranchEdit(null);
      setNotice(`${branchEdit.branchName} updated.`);
      reloadAll();
    } catch (error) {
      setBranchEditError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const openCriteria = () => {
    setCriteriaRows(
      (campaign.data?.criteria ?? []).map((criterion, index) => ({
        criterionId: criterion.criterionId,
        weight: String(criterion.weight),
        isRequired: criterion.isRequired,
        displayOrder: criterion.displayOrder ?? index + 1,
      }))
    );
    setCriteriaError(null);
    setCriteriaOpen(true);
  };

  const criteriaTotal = useMemo(() => {
    const library = new Map((criteriaLibrary.data?.items ?? []).map((item) => [item.criterionId, item]));
    return criteriaRows.reduce((sum, row) => {
      const item = library.get(Number(row.criterionId));
      return item && item.responseType !== 'text' ? sum + (Number(row.weight) || 0) : sum;
    }, 0);
  }, [criteriaRows, criteriaLibrary.data]);

  const saveCriteria = async (event) => {
    event.preventDefault();
    setSaving(true);
    setCriteriaError(null);
    try {
      await api.setCampaignCriteria(
        campaignId,
        criteriaRows.map((row, index) => ({
          criterionId: Number(row.criterionId),
          weight: Number(row.weight),
          isRequired: Boolean(row.isRequired),
          displayOrder: index + 1,
        }))
      );
      setCriteriaOpen(false);
      setNotice('Evaluation criteria updated.');
      reloadAll();
    } catch (error) {
      setCriteriaError(error.message);
    } finally {
      setSaving(false);
    }
  };

  if (campaign.status === 'error') {
    return (
      <div className="page">
        <PageHeader title="Campaign" actions={<Link className="button button--ghost" to="/campaigns">Back to campaigns</Link>} />
        <LoadError error={campaign.error} onRetry={campaign.reload} />
      </div>
    );
  }

  if (campaign.status === 'loading' || !campaign.data) {
    return (
      <div className="page">
        <PageHeader title="Campaign" />
        <section className="panel"><LoadingRows rows={6} /></section>
      </div>
    );
  }

  const data = campaign.data;
  const branchColumns = [
    {
      header: 'Branch',
      render: (branch) => (
        <>
          <span className="cell-strong">{branch.branchName}</span>
          <span className="cell-muted">{branch.address}</span>
        </>
      ),
    },
    { header: 'City', render: (branch) => branch.city, className: 'cell-nowrap' },
    { header: 'Planned visits', align: 'right', render: (branch) => formatNumber(branch.plannedVisitCount) },
    {
      header: 'Schedule',
      className: 'cell-nowrap',
      render: (branch) =>
        branch.scheduledStartDate || branch.scheduledEndDate
          ? `${formatDate(branch.scheduledStartDate)} – ${formatDate(branch.scheduledEndDate)}`
          : <span className="muted">Campaign window</span>,
    },
    { header: 'Assignments', align: 'right', render: (branch) => formatNumber(branch.assignmentCount ?? 0) },
    {
      header: '',
      align: 'right',
      render: (branch) => (
        <span className="row-actions">
          <Can permission={PERMISSIONS.campaignBranchesUpdate}>
            <button type="button" className="link-button" onClick={() => openBranchEdit(branch)}>
              Edit
            </button>
          </Can>
          {(branch.assignmentCount ?? 0) === 0 ? (
            <Can permission={PERMISSIONS.campaignBranchesDelete} fallback={<span className="muted">In use</span>}>
              <button type="button" className="link-button" onClick={() => removeBranch(branch)} disabled={removingId === branch.campaignBranchId}>
                {removingId === branch.campaignBranchId ? 'Removing…' : 'Remove'}
              </button>
            </Can>
          ) : (
            <span className="muted">In use</span>
          )}
        </span>
      ),
    },
  ];

  const criteriaColumns = [
    {
      header: 'Criterion',
      render: (criterion) => <span className="cell-strong">{criterion.criterionName}</span>,
    },
    { header: 'Response', render: (criterion) => TYPE_LABELS[criterion.responseType] ?? criterion.responseType },
    { header: 'Weight', align: 'right', render: (criterion) => formatNumber(criterion.weight) },
    { header: 'Required', render: (criterion) => (criterion.isRequired ? 'Yes' : 'No') },
  ];

  const assignmentColumns = [
    { header: 'Shopper', render: (row) => <span className="cell-strong">{row.shopperName}</span> },
    { header: 'Branch', render: (row) => row.branchName },
    { header: 'Deadline', className: 'cell-nowrap', render: (row) => formatDate(row.deadline) },
    { header: 'Fee', align: 'right', render: (row) => formatCurrency(row.feeAmount) },
    { header: 'Paid', align: 'right', render: (row) => formatCurrency(row.paidAmount) },
    { header: 'Status', render: (row) => <StatusPill status={row.status} /> },
  ];

  return (
    <div className="page">
      <PageHeader
        title={data.campaignName}
        description={`${data.brand.brandName} · ${formatDate(data.startDate)} – ${formatDate(data.endDate)}`}
        actions={
          <>
            <Link className="button button--ghost" to="/campaigns">Back to campaigns</Link>
            <Can permission={PERMISSIONS.campaignsUpdate}>
              <button type="button" className="button button--primary" onClick={() => setEditOpen(true)}>
                Edit campaign
              </button>
            </Can>
          </>
        }
      />

      {notice ? <Notice tone={noticeTone} onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      <section className="panel">
        <DetailGrid
          columns={3}
          items={[
            { label: 'Status', value: <StatusPill status={data.status} /> },
            { label: 'Industry', value: data.brand.industryType ?? '—' },
            { label: 'Scored weight', value: `${formatNumber(data.scoredWeightTotal)} / 100` },
            { label: 'Branches', value: formatNumber(data.branchCount) },
            { label: 'Criteria', value: formatNumber(data.criteriaCount) },
            { label: 'Assignments', value: formatNumber(data.assignmentCount) },
          ]}
        />
        {data.description ? (
          <div className="panel-body" style={{ borderTop: '1px solid var(--border-soft)' }}>
            <p className="panel-sub" style={{ marginTop: 0 }}>{data.description}</p>
          </div>
        ) : null}
      </section>

      <Section
        title="Participating branches"
        description="Only branches belonging to the campaign brand can be added."
        actions={
          <Can permission={PERMISSIONS.campaignBranchesCreate}>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => { setBranchError(null); setBranchOpen(true); }}
              disabled={availableBranches.length === 0}
              title={availableBranches.length === 0 ? 'Every branch of this brand is already in the campaign.' : undefined}
            >
              <Plus size={15} aria-hidden="true" />
              Add branch
            </button>
          </Can>
        }
      >
        <DataTable
          label="Campaign branches"
          columns={branchColumns}
          rows={data.branches}
          rowKey={(branch) => branch.campaignBranchId}
          empty={<div className="empty-state"><p className="empty-title">No branches attached yet.</p><p className="empty-copy">Add at least one branch before assignments can be created.</p></div>}
        />
      </Section>

      <Section
        title="Evaluation criteria"
        description="Weights of scored criteria must add up to exactly 100; narrative criteria carry weight 0."
        actions={
          <Can permission={PERMISSIONS.campaignCriteriaUpdate}>
            <button type="button" className="button button--ghost" onClick={openCriteria}>
              Configure criteria
            </button>
          </Can>
        }
      >
        <DataTable
          label="Campaign criteria"
          columns={criteriaColumns}
          rows={data.criteria}
          rowKey={(criterion) => criterion.campaignCriterionId}
          empty={<div className="empty-state"><p className="empty-title">No criteria configured.</p><p className="empty-copy">A campaign cannot be activated until its criteria are configured.</p></div>}
        />
      </Section>

      <Section
        title="Assignments"
        description="Shopper assignments for this campaign, across all of its branches."
        actions={<Link className="button button--ghost" to="/assignments">Open assignments</Link>}
      >
        {assignments.status === 'loading' ? <LoadingRows rows={3} /> : null}
        {assignments.status === 'error' ? <LoadError error={assignments.error} onRetry={assignments.reload} /> : null}
        {assignments.status === 'success' ? (
          <DataTable
            label="Campaign assignments"
            columns={assignmentColumns}
            rows={assignments.data.items}
            rowKey={(row) => row.assignmentId}
            empty={<div className="empty-state"><p className="empty-title">No assignments yet.</p><p className="empty-copy">Assign a shopper to one of the campaign branches to begin fieldwork.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={editOpen && Boolean(editForm)}
        title="Edit campaign"
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setEditOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="campaign-edit-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </>
        }
      >
        {editForm ? (
          <form id="campaign-edit-form" className="form-grid" onSubmit={saveEdit}>
            {editError ? <div className="field field--full"><Notice tone="critical">{editError}</Notice></div> : null}
            <Field label="Campaign name" htmlFor="edit-name" required className="field--full">
              <TextInput id="edit-name" value={editForm.campaignName} onChange={(event) => setEditForm({ ...editForm, campaignName: event.target.value })} required />
            </Field>
            <Field label="Start date" htmlFor="edit-start" required>
              <TextInput id="edit-start" type="date" value={editForm.startDate} onChange={(event) => setEditForm({ ...editForm, startDate: event.target.value })} required />
            </Field>
            <Field label="End date" htmlFor="edit-end" required>
              <TextInput id="edit-end" type="date" min={editForm.startDate} value={editForm.endDate} onChange={(event) => setEditForm({ ...editForm, endDate: event.target.value })} required />
            </Field>
            <Field label="Status" htmlFor="edit-status" className="field--full">
              <Select id="edit-status" value={editForm.status} onChange={(event) => setEditForm({ ...editForm, status: event.target.value })}>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </Field>
            <Field label="Description" htmlFor="edit-description" className="field--full">
              <TextArea id="edit-description" value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} maxLength={5000} />
            </Field>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        open={branchOpen}
        title="Add branch to campaign"
        description={`Only ${data.brand.brandName} branches are listed.`}
        onClose={() => setBranchOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setBranchOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="campaign-branch-form" className="button button--primary" disabled={saving || !branchForm.branchId}>
              {saving ? 'Adding…' : 'Add branch'}
            </button>
          </>
        }
      >
        <form id="campaign-branch-form" className="form-grid" onSubmit={addBranch}>
          {branchError ? <div className="field field--full"><Notice tone="critical">{branchError}</Notice></div> : null}
          <Field label="Branch" htmlFor="branch-select" required className="field--full">
            <Select id="branch-select" value={branchForm.branchId} onChange={(event) => setBranchForm({ ...branchForm, branchId: event.target.value })} required>
              <option value="" disabled>Select a branch</option>
              {availableBranches.map((branch) => (
                <option key={branch.branchId} value={branch.branchId}>
                  {branch.branchName} — {branch.city}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Planned visits" htmlFor="branch-visits" required>
            <TextInput id="branch-visits" type="number" min="1" max="999" value={branchForm.plannedVisitCount} onChange={(event) => setBranchForm({ ...branchForm, plannedVisitCount: event.target.value })} required />
          </Field>
          <div />
          <Field label="Schedule start" htmlFor="branch-start" hint="Optional; must stay inside the campaign window.">
            <TextInput id="branch-start" type="date" min={data.startDate} max={data.endDate} value={branchForm.scheduledStartDate} onChange={(event) => setBranchForm({ ...branchForm, scheduledStartDate: event.target.value })} />
          </Field>
          <Field label="Schedule end" htmlFor="branch-end">
            <TextInput id="branch-end" type="date" min={branchForm.scheduledStartDate || data.startDate} max={data.endDate} value={branchForm.scheduledEndDate} onChange={(event) => setBranchForm({ ...branchForm, scheduledEndDate: event.target.value })} />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(branchEdit)}
        title={branchEdit ? `Edit ${branchEdit.branchName}` : 'Edit branch'}
        description="Planned visits and the branch schedule stay inside the campaign window."
        onClose={() => setBranchEdit(null)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setBranchEdit(null)} disabled={saving}>Cancel</button>
            <button type="submit" form="branch-edit-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save branch'}
            </button>
          </>
        }
      >
        {branchEdit ? (
          <form id="branch-edit-form" className="form-grid" onSubmit={saveBranchEdit}>
            {branchEditError ? <div className="field field--full"><Notice tone="critical">{branchEditError}</Notice></div> : null}
            <Field label="Planned visits" htmlFor="branch-edit-visits" required>
              <TextInput
                id="branch-edit-visits"
                type="number"
                min="1"
                max="999"
                value={branchEdit.plannedVisitCount}
                onChange={(event) => setBranchEdit({ ...branchEdit, plannedVisitCount: event.target.value })}
                required
              />
            </Field>
            <div />
            <Field label="Schedule start" htmlFor="branch-edit-start" hint="Optional; must stay inside the campaign window.">
              <TextInput
                id="branch-edit-start"
                type="date"
                min={data.startDate}
                max={data.endDate}
                value={branchEdit.scheduledStartDate}
                onChange={(event) => setBranchEdit({ ...branchEdit, scheduledStartDate: event.target.value })}
              />
            </Field>
            <Field label="Schedule end" htmlFor="branch-edit-end">
              <TextInput
                id="branch-edit-end"
                type="date"
                min={branchEdit.scheduledStartDate || data.startDate}
                max={data.endDate}
                value={branchEdit.scheduledEndDate}
                onChange={(event) => setBranchEdit({ ...branchEdit, scheduledEndDate: event.target.value })}
              />
            </Field>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        open={criteriaOpen}
        size="wide"
        title="Configure evaluation criteria"
        description={`Scored weight total: ${formatNumber(criteriaTotal)} / 100`}
        onClose={() => setCriteriaOpen(false)}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={() => setCriteriaOpen(false)} disabled={saving}>Cancel</button>
            <button
              type="submit"
              form="criteria-form"
              className="button button--primary"
              disabled={saving || criteriaRows.length === 0 || criteriaTotal !== 100}
            >
              {saving ? 'Saving…' : 'Save criteria'}
            </button>
          </>
        }
      >
        <form id="criteria-form" className="stack" onSubmit={saveCriteria}>
          {criteriaLibrary.status === 'loading' ? <Notice tone="info">Loading the criteria library…</Notice> : null}
          {criteriaLibrary.status === 'error' ? (
            <Notice tone="critical">Could not load the criteria library: {criteriaLibrary.error.message}</Notice>
          ) : null}
          {criteriaError ? <Notice tone="critical">{criteriaError}</Notice> : null}
          <div className="stack" style={{ gap: 'var(--space-2)' }}>
            {criteriaRows.map((row, index) => {
              const item = (criteriaLibrary.data?.items ?? []).find((criterion) => criterion.criterionId === Number(row.criterionId));
              const isText = item?.responseType === 'text';
              return (
                <div className="criteria-row" key={`${row.criterionId}-${index}`}>
                  <Select
                    value={row.criterionId}
                    aria-label="Criterion"
                    onChange={(event) => {
                      const next = [...criteriaRows];
                      next[index] = { ...next[index], criterionId: event.target.value };
                      setCriteriaRows(next);
                    }}
                  >
                    <option value="" disabled>Select a criterion</option>
                    {(criteriaLibrary.data?.items ?? []).map((criterion) => (
                      <option key={criterion.criterionId} value={criterion.criterionId}>
                        {criterion.criterionName} ({TYPE_LABELS[criterion.responseType]})
                      </option>
                    ))}
                  </Select>
                  <TextInput
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    aria-label="Weight"
                    value={isText ? '0' : row.weight}
                    disabled={isText}
                    onChange={(event) => {
                      const next = [...criteriaRows];
                      next[index] = { ...next[index], weight: event.target.value };
                      setCriteriaRows(next);
                    }}
                  />
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(row.isRequired)}
                      onChange={(event) => {
                        const next = [...criteriaRows];
                        next[index] = { ...next[index], isRequired: event.target.checked };
                        setCriteriaRows(next);
                      }}
                    />
                    Required
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Remove criterion"
                    onClick={() => setCriteriaRows(criteriaRows.filter((_, position) => position !== index))}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="form-actions" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className="button button--ghost"
              disabled={criteriaLibrary.status !== 'success'}
              onClick={() => {
                const used = new Set(criteriaRows.map((row) => Number(row.criterionId)));
                const next = (criteriaLibrary.data?.items ?? []).find((criterion) => !used.has(criterion.criterionId));
                if (next) setCriteriaRows([...criteriaRows, { criterionId: next.criterionId, weight: '0', isRequired: true }]);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              Add criterion
            </button>
            <span className={`numeric ${criteriaTotal === 100 ? 'text-positive' : 'text-warning'}`}>
              Total {formatNumber(criteriaTotal)}
            </span>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
