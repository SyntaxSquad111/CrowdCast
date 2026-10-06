import { useAuth } from '@clerk/react';
import { Navigate, useLocation } from 'react-router-dom';

const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

function ProtectedRouteContent({ children }) {
  const { isLoaded, isSignedIn } = useAuth();
  const location = useLocation();

  if (!isLoaded) {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)', textAlign: 'center' }}>
          <p>Loading authentication…</p>
        </div>
      </main>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export default function ProtectedRoute({ children }) {
  if (!CLERK_ENABLED) {
    return (
      <main className="page-main">
        <div className="container" style={{ paddingTop: 'var(--space-16)' }}>
          <h1 className="page-title">Authentication setup required</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>
            Add VITE_CLERK_PUBLISHABLE_KEY to client/.env.local before opening staff pages.
          </p>
        </div>
      </main>
    );
  }

  return <ProtectedRouteContent>{children}</ProtectedRouteContent>;
}
