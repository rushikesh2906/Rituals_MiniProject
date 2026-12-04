import React from 'react';

export const AuthGate: React.FC = () => (
  <main className="min-h-screen bg-light-surface flex items-center justify-center p-4">
    <section className="w-full max-w-xl rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-5">
        <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-primary text-light-on-primary font-display text-lg">
          R
        </span>
        <div>
          <h1 className="font-headline text-2xl font-bold text-light-on-surface">Rituals</h1>
          <p className="text-sm text-light-on-surface-variant">Account access</p>
        </div>
      </div>
      <p className="text-sm text-light-on-surface-variant">
        Demo accounts and sample data have been removed. The frontend is not yet connected to the
        backend authentication API, so sign-in and registration are currently unavailable here.
        See <code>backend/ROLE_ACCESS.txt</code> for the supported account setup and registration
        details.
      </p>
    </section>
  </main>
);
