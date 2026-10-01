import { useEffect, useState } from 'react';
import { UserButton } from '@clerk/react';
import { authApi } from '../api';

export default function StaffDashboard() {
  const [authState, setAuthState] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    authApi.me()
      .then((response) => {
        if (mounted) setAuthState(response.data);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <main className="page-main">
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div>
            <h1 className="page-title">Staff Dashboard</h1>
            <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
              Authentication foundation is active. Analytics and alerts come next.
            </p>
          </div>
          <UserButton />
        </div>

        <section className="card" style={{ marginTop: 'var(--space-8)' }}>
          <h2>Current Clerk session</h2>

          {error ? (
            <p style={{ color: 'var(--color-danger)', marginTop: 'var(--space-4)' }}>{error}</p>
          ) : !authState ? (
            <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>
              Loading account information…
            </p>
          ) : (
            <dl style={{ marginTop: 'var(--space-4)', display: 'grid', gap: 'var(--space-3)' }}>
              <div><dt>User ID</dt><dd>{authState.user_id}</dd></div>
              <div><dt>Organization</dt><dd>{authState.organization_slug || 'No active organization'}</dd></div>
              <div><dt>Role</dt><dd>{authState.organization_role || 'No organization role'}</dd></div>
            </dl>
          )}
        </section>
      </div>
    </main>
  );
}
