import PageHeader from '../components/PageHeader';
import { Link } from 'react-router-dom';

/**
 * 403 state rendered inside the application shell so navigation stays usable.
 * The message explains the role boundary without disclosing other people's data.
 */
export default function ForbiddenPage({ permission }) {
  return (
    <div className="page">
      <PageHeader
        title="Not available for your role"
        description="This area is restricted. Your role does not include access to it."
      />
      <section className="panel forbidden-panel">
        <h2 className="panel-title">Access denied</h2>
        <p className="panel-sub">
          If you believe you need this access, ask an administrator to review your role. The decision is enforced by
          the API, so the same restriction applies to direct requests.
        </p>
        {permission ? (
          <p className="forbidden-permission">
            Required permission: <code>{permission}</code>
          </p>
        ) : null}
        <div className="panel-actions forbidden-actions">
          <Link to="/" className="button button--primary">
            Back to operations overview
          </Link>
        </div>
      </section>
    </div>
  );
}
