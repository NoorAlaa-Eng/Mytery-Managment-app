import { useEffect, useState } from 'react';
import Dialog from '../components/Dialog';
import { Field, TextArea } from '../components/Form';
import { Notice } from '../components/Feedback';

/**
 * Break-glass confirmation.
 *
 * A break-glass action is never submitted silently: the reason is mandatory, it is sent as
 * `x-emergency-reason`, and the backend records it with `is_emergency = true`.
 */
export default function EmergencyReasonDialog({
  open,
  title = 'Break-glass action',
  description,
  confirmLabel = 'Record with reason',
  error,
  pending = false,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setLocalError(null);
    }
  }, [open]);

  function submit(event) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 8) {
      setLocalError('Give a clear reason of at least 8 characters; it is stored in the audit trail.');
      return;
    }
    onConfirm(trimmed);
  }

  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={pending ? undefined : onCancel}
      footer={
        <>
          <button type="button" className="button button--ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
          <button type="submit" form="emergency-reason-form" className="button button--primary" disabled={pending}>
            {pending ? 'Recording…' : confirmLabel}
          </button>
        </>
      }
    >
      <form id="emergency-reason-form" className="form-grid" onSubmit={submit}>
        <div className="field field--full">
          <Notice tone="warning" title="This is an emergency override">
            Your role does not hold this permission normally. The action, your identity, your role and this reason are
            written to the audit trail and flagged as an emergency.
          </Notice>
        </div>
        {error ? (
          <div className="field field--full">
            <Notice tone="critical">{error}</Notice>
          </div>
        ) : null}
        {localError ? (
          <div className="field field--full">
            <Notice tone="critical">{localError}</Notice>
          </div>
        ) : null}
        <Field label="Reason" htmlFor="emergency-reason" required className="field--full" hint="Why is this override necessary right now?">
          <TextArea
            id="emergency-reason"
            className="emergency-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </Field>
      </form>
    </Dialog>
  );
}
