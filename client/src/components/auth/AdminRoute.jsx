import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@clerk/react';
import { authApi } from '../../api';

const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

function AdminRouteContent({ children }) {
  const { isLoaded, isSignedIn } = useAuth();
  const location = useLocation();
  const [role, setRole] = useState(null);
  const [loadingRole, setLoadingRole] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    if (!isSignedIn) {
      setLoadingRole(false);
      return undefined;
    }

    authApi.me()
      .then((response) => {
        if (mounted) setRole(response.data?.organization_role || null);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoadingRole(false);
      });

    return () => {
      mounted = false;
    };
  }, [isSignedIn]);

  if (!isLoaded || loadingRole) {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)', textAlign: 'center' }}>
          <p>Checking admin permissions…</p>
        </div>
      </main>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (error) {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)' }}>
          <h1 className="page-title">Unable to verify permissions</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>{error}</p>
        </div>
      </main>
    );
  }

  if (role !== 'org:admin') {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)', textAlign: 'center' }}>
          <h1 className="page-title">Admin access required</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>
            Your CrowdCast account can use staff operations, but slot management is restricted to administrators.
          </p>
        </div>
      </main>
    );
  }

  return children;
}

export default function AdminRoute({ children }) {
  if (!CLERK_ENABLED) {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)' }}>
          <h1 className="page-title">Authentication setup required</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>
            Add VITE_CLERK_PUBLISHABLE_KEY to client/.env.local before opening admin pages.
          </p>
        </div>
      </main>
    );
  }

  return <AdminRouteContent>{children}</AdminRouteContent>;
}
