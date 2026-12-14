import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../services/api';

export default function AppShell() {
  const health = useApiResource(api.getHealth);

  return (
    <div className="app-shell">
      <Sidebar health={health} />
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
