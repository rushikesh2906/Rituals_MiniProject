import React from 'react';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { GroupsView } from './components/customer/GroupsView';
import { HomeView } from './components/customer/HomeView';
import { OrdersOtpView } from './components/customer/OrdersOtpView';
import { ProfileFollowersView } from './components/customer/ProfileFollowersView';
import { PublicCatalogView } from './components/customer/PublicCatalogView';
import { RestaurantsCartView } from './components/customer/RestaurantsCartView';
import { AdminConsole } from './components/roles/AdminConsole';
import { ManagerConsole } from './components/roles/ManagerConsole';
import { WorkerConsole } from './components/roles/WorkerConsole';
import { RitualsProvider, useRituals } from './store/ritualsStore';
import type { UserRole } from './types/rituals';

type RestrictedRole = Extract<UserRole, 'admin' | 'manager' | 'worker'>;

const RitualsWorkspace: React.FC<{ requiredRole?: RestrictedRole; showAuth: boolean }> = ({
  requiredRole,
  showAuth,
}) => {
  const { session, currentUser, customerTab, logout } = useRituals();

  if (!session.authenticated) {
    return requiredRole || showAuth ? (
      <AuthGate requiredRole={requiredRole} />
    ) : (
      <PublicCatalogView />
    );
  }

  if (requiredRole && currentUser.role !== requiredRole) {
    const workspacePath = {
      customer: '/login',
      manager: '/restaurant-login',
      worker: '/worker-login',
      admin: '/admin',
    }[currentUser.role];
    const workspaceLabel = {
      customer: 'Open student sign-in',
      manager: 'Open restaurant manager sign-in',
      worker: 'Open delivery worker sign-in',
      admin: 'Open administrator sign-in',
    }[currentUser.role];

    return (
      <main className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <section className="max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center">
          <h1 className="font-headline text-xl font-bold text-light-on-surface">
            This page requires a {requiredRole} account
          </h1>
          <p className="mt-2 text-sm text-light-on-surface-variant">
            You are signed in as {currentUser.role}. Sign out to use a different account.
          </p>
          <div className="mt-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={logout}
              className="rounded bg-light-primary px-4 py-2 text-sm font-semibold text-light-on-primary"
            >
              Sign out
            </button>
            <a href={workspacePath} className="text-sm font-semibold text-light-primary underline">
              {workspaceLabel}
            </a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <AppShell>
      {currentUser.role === 'customer' && (
        <>
          {customerTab === 'home' && <HomeView />}
          {customerTab === 'restaurants' && <RestaurantsCartView />}
          {customerTab === 'groups' && <GroupsView />}
          {customerTab === 'orders' && <OrdersOtpView />}
          {customerTab === 'profile' && <ProfileFollowersView />}
        </>
      )}
      {currentUser.role === 'manager' && <ManagerConsole />}
      {currentUser.role === 'worker' && <WorkerConsole />}
      {currentUser.role === 'admin' && <AdminConsole />}
    </AppShell>
  );
};

export default function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const requiredRole: RestrictedRole | undefined =
    pathname === '/admin'
      ? 'admin'
      : pathname === '/restaurant-login'
        ? 'manager'
        : pathname === '/worker-login'
          ? 'worker'
          : undefined;
  const showAuth = pathname === '/login';

  return (
    <RitualsProvider>
      <RitualsWorkspace requiredRole={requiredRole} showAuth={showAuth} />
    </RitualsProvider>
  );
}
