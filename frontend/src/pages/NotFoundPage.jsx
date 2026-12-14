import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="not-found">
      <div>
        <p className="not-found-code">404</p>
        <h1 className="not-found-title">That page does not exist.</h1>
        <p className="not-found-copy">The address may be mistyped, or the page is not part of this build yet.</p>
        <div className="not-found-action">
          <Link to="/" className="button button--primary">
            Back to operations overview
          </Link>
        </div>
      </div>
    </div>
  );
}
