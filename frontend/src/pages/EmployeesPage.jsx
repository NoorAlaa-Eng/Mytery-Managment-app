import { useMemo, useState } from 'react';
import { Copy, Plus } from 'lucide-react';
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

const ROLE_LABELS = {
  admin: 'Administrator',
  manager: 'Operations manager',
  campaign_manager: 'Campaign manager',
  reviewer: 'Quality reviewer',
  finance: 'Finance officer',
};

const ROLE_ORDER = ['admin', 'manager', 'campaign_manager', 'reviewer', 'finance'];

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  role: 'reviewer',
  status: 'active',
  invite: true,
};

const ACCOUNT_LABELS = {
  invited: 'Invitation pending',
  active: 'Can sign in',
  disabled: 'Sign-in disabled',
};

function accountSummary(employee) {
  if (!employee.account) return 'No account';
  return ACCOUNT_LABELS[employee.account.status] ?? employee.account.status;
}

export default function EmployeesPage() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [linkToHand, setLinkToHand] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const debouncedSearch = useDebouncedValue(search);
  const params = useMemo(
    () => ({ search: debouncedSearch, role, pageSize: 100 }),
    [debouncedSearch, role]
  );
  const employees = useListResource(api.listEmployees, params);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const openEdit = (employee) => {
    setEditing(employee);
    setForm({
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone ?? '',
      role: employee.role,
      status: employee.status,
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
      if (editing) {
        await api.updateEmployee(editing.employeeId, {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || null,
          role: form.role,
          status: form.status,
        });
        setNotice(`Saved changes for ${form.fullName}.`);
      } else {
        const created = await api.createEmployee({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || null,
          role: form.role,
          status: form.status,
          invite: form.invite,
        });
        if (created.invitation) setLinkToHand({ name: created.fullName, ...created.invitation });
        else setNotice(`Created ${created.fullName} without a sign-in account.`);
      }
      closeDialog();
      employees.reload();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const issueLink = async (employee) => {
    setBusyId(employee.employeeId);
    setNotice(null);
    try {
      const result = await api.issueEmployeeAccountLink(employee.employeeId);
      setLinkToHand({ name: employee.fullName, ...result });
      employees.reload();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleAccount = async (employee) => {
    const target = employee.account?.status === 'disabled' ? 'active' : 'disabled';
    setBusyId(employee.employeeId);
    setNotice(null);
    try {
      await api.setEmployeeAccountStatus(employee.employeeId, target);
      setNotice(
        target === 'disabled'
          ? `Sign-in disabled for ${employee.fullName}.`
          : `Sign-in enabled for ${employee.fullName}.`
      );
      employees.reload();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    {
      header: 'Employee',
      render: (employee) => (
        <>
          <span className="cell-strong">{employee.fullName}</span>
          <span className="cell-muted">{employee.email}</span>
        </>
      ),
    },
    {
      header: 'Role',
      render: (employee) => (
        <>
          <span>{ROLE_LABELS[employee.role] ?? employee.role}</span>
          <span className="cell-muted">{accountSummary(employee)}</span>
        </>
      ),
    },
    {
      header: 'Phone',
      render: (employee) => employee.phone ?? <span className="muted">—</span>,
      className: 'cell-nowrap',
    },
    { header: 'Reviews recorded', align: 'right', render: (employee) => formatNumber(employee.reviewCount) },
    { header: 'Status', render: (employee) => <StatusPill status={employee.status} /> },
    {
      header: '',
      align: 'right',
      render: (employee) => (
        <Can permission={PERMISSIONS.employeesManage} fallback={<span className="muted">—</span>}>
          <span className="row-actions">
            <button
              type="button"
              className="link-button"
              onClick={() => openEdit(employee)}
              disabled={busyId === employee.employeeId}
            >
              Edit
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => issueLink(employee)}
              disabled={busyId === employee.employeeId}
            >
              {employee.account?.status === 'active' ? 'Reset link' : 'Invite'}
            </button>
            {employee.account ? (
              <button
                type="button"
                className="link-button"
                onClick={() => toggleAccount(employee)}
                disabled={busyId === employee.employeeId}
              >
                {employee.account.status === 'disabled' ? 'Enable sign-in' : 'Disable sign-in'}
              </button>
            ) : null}
          </span>
        </Can>
      ),
    },
  ];

  const dialogOpen = editing !== undefined;

  return (
    <div className="page">
      <PageHeader
        title="Employees"
        description="Agency staff and their sign-in accounts. A role decides what the person can do; the account decides whether they can sign in."
        actions={(
          <Can permission={PERMISSIONS.employeesManage}>
            <button type="button" className="button button--primary" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              New employee
            </button>
          </Can>
        )}
      />

      {notice ? <Notice tone="positive" onDismiss={() => setNotice(null)}>{notice}</Notice> : null}

      {linkToHand ? (
        <Notice tone="info" title={`Single-use link for ${linkToHand.name}`} onDismiss={() => setLinkToHand(null)}>
          <p className="cell-muted">
            {linkToHand.purpose === 'activation'
              ? 'The employee sets their own password with this link. It is shown once and cannot be retrieved later.'
              : 'Password reset link. It is shown once and cannot be retrieved later.'}
          </p>
          <p>
            <code className="forbidden-permission">{linkToHand.link}</code>
          </p>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => navigator.clipboard?.writeText(linkToHand.link)}
          >
            <Copy size={14} aria-hidden="true" />
            Copy link
          </button>
        </Notice>
      ) : null}

      <Section
        title="Agency team"
        description="Creating an employee also creates an invited account and returns the activation link once."
      >
        <Toolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search by name, email or role"
          actions={<span className="panel-meta">{formatNumber(employees.data?.meta?.total ?? 0)} employees</span>}
        >
          <Select value={role} onChange={(event) => setRole(event.target.value)} aria-label="Filter by role">
            <option value="">All roles</option>
            {ROLE_ORDER.map((value) => (
              <option key={value} value={value}>{ROLE_LABELS[value]}</option>
            ))}
          </Select>
        </Toolbar>

        {employees.status === 'error' ? <LoadError error={employees.error} onRetry={employees.reload} /> : null}
        {employees.status === 'loading' ? <LoadingRows /> : null}
        {employees.status === 'success' ? (
          <DataTable
            label="Employees"
            columns={columns}
            rows={employees.data.items}
            rowKey={(employee) => employee.employeeId}
            empty={<div className="empty-state"><p className="empty-title">No employees to show.</p><p className="empty-copy">Adjust the filters, or add a new employee.</p></div>}
          />
        ) : null}
      </Section>

      <Dialog
        open={dialogOpen}
        title={editing ? `Edit ${editing.fullName}` : 'New employee'}
        description="A role decides permissions; it never changes what the database allows."
        onClose={closeDialog}
        footer={(
          <>
            <button type="button" className="button button--ghost" onClick={closeDialog} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="employee-form" className="button button--primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create employee'}
            </button>
          </>
        )}
      >
        <form id="employee-form" className="form-grid" onSubmit={submit}>
          {formError ? (
            <div className="field field--full">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}

          <Field label="Full name" htmlFor="employee-name" required className="field--full">
            <TextInput
              id="employee-name"
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
              required
              minLength={3}
              maxLength={150}
            />
          </Field>

          <Field label="Work email" htmlFor="employee-email" required>
            <TextInput
              id="employee-email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
              maxLength={254}
            />
          </Field>

          <Field label="Phone" htmlFor="employee-phone" hint="Optional.">
            <TextInput
              id="employee-phone"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              maxLength={30}
            />
          </Field>

          <Field label="Role" htmlFor="employee-role" hint="Changing the role signs the person out.">
            <Select
              id="employee-role"
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
            >
              {ROLE_ORDER.map((value) => (
                <option key={value} value={value}>{ROLE_LABELS[value]}</option>
              ))}
            </Select>
          </Field>

          <Field label="Employment status" htmlFor="employee-status">
            <Select
              id="employee-status"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>

          {editing ? null : (
            <Field label="Sign-in account" htmlFor="employee-invite" className="field--full">
              <label className="cell-muted">
                <input
                  id="employee-invite"
                  type="checkbox"
                  checked={form.invite}
                  onChange={(event) => setForm({ ...form, invite: event.target.checked })}
                />{' '}
                Create an invited account now and return the activation link
              </label>
            </Field>
          )}
        </form>
      </Dialog>
    </div>
  );
}
