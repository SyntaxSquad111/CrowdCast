import { SignIn } from '@clerk/react';

const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

export default function Login() {
  return (
    <main className="page-main">
      <div className="container" style={{ paddingTop: 'var(--space-12)', display: 'flex', justifyContent: 'center' }}>
        {CLERK_ENABLED ? (
          <SignIn />
        ) : (
          <section className="card" style={{ maxWidth: 520, width: '100%' }}>
            <h1 className="page-title">Staff sign-in</h1>
            <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>
              Clerk is not configured yet. Add VITE_CLERK_PUBLISHABLE_KEY to client/.env.local.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
