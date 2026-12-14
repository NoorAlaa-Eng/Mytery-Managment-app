import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { visibleNavigationSections } from '../config/navigation';
import { useAuth } from '../auth/AuthContext';
import { applicationRoleLabel } from '../auth/permissions';

function healthLabel(health) {
  if (health.status === 'success') return 'Database connected';
  if (health.status === 'error') return 'Database unreachable';
  return 'Checking database';
}

function healthClass(health) {
  if (health.status === 'success') return 'health health--ok';
  if (health.status === 'error') return 'health health--error';
  return 'health';
}

export default function Sidebar({ health }) {
  const { employee, applicationRole, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const sections = visibleNavigationSections({ hasPermission });

  async function onLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  }

  return (
    <aside className="sidebar">
      <Link to="/" className="brand" aria-label="Mystery Shopper — dashboard">
        <span className="brand-mark" aria-hidden="true">
          M
        </span>
        <span className="brand-text">
          <span className="brand-name">Mystery Shopper</span>
          <span className="brand-sub">Agency operations</span>
        </span>
      </Link>

      <nav className="nav" aria-label="Primary navigation">
        {sections.map((section) => (
          <div className="nav-section" key={section.label}>
            <p className="nav-section-label">{section.label}</p>
            <ul className="nav-list">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={item.label}
                      aria-label={item.label}
                      className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                    >
                      <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className={healthClass(health)} title={health.error?.message}>
          <span className="health-dot" aria-hidden="true" />
          <span className="sidebar-footer-text">{healthLabel(health)}</span>
        </span>
        <span className="sidebar-env sidebar-footer-text">Local workspace</span>

        <div className="session-block">
          <div>
            <p className="session-name" title={employee?.email ?? undefined}>{employee?.fullName ?? 'Signed in'}</p>
            <p className="session-role">{applicationRoleLabel(applicationRole)}</p>
          </div>
          <button type="button" className="session-logout" onClick={onLogout} disabled={signingOut}>
            <LogOut size={14} aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </div>
    </aside>
  );
}
