import React from 'react';
import { HomeView } from './customer/HomeView';

export const AuthGate: React.FC = () => (
  <div className="min-h-screen bg-light-surface">
    <header className="bg-light-surface-container-lowest border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-primary text-light-on-primary font-display text-lg">
            R
          </span>
          <div>
            <h1 className="font-headline text-xl font-bold text-light-on-surface">Rituals</h1>
            <p className="text-xs text-light-on-surface-variant">Campus food &amp; group orders</p>
          </div>
        </div>
        <span className="text-xs font-semibold text-light-on-surface-variant">Guest browse</span>
      </div>
    </header>
    <main className="max-w-7xl mx-auto px-4 lg:px-6 py-5 lg:py-6 flex flex-col gap-5">
      <p className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-3 text-sm text-light-on-surface-variant">
        You can browse the website. Live listings and account features will appear when the backend
        API is connected; demo accounts and sample listings are not shown.
      </p>
      <HomeView readOnly />
    </main>
  </div>
);
