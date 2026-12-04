import React, { useState } from 'react';
import { getRoleDefaultLabel, useRituals } from '../store/ritualsStore';
import type { AdminTab, CustomerTab, ManagerTab, WorkerTab } from '../types/rituals';
import { NotificationsPopover } from './NotificationsPopover';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    currentUser,
    activeTenant,
    users,
    tenants,
    customerTab,
    setCustomerTab,
    managerTab,
    setManagerTab,
    workerTab,
    setWorkerTab,
    adminTab,
    setAdminTab,
    cart,
    unreadCount,
    loginDemoUser,
    switchTenant,
    logout,
  } = useRituals();

  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const cartCount = cart.items.reduce((sum, i) => sum + i.qty, 0);

  const customerNav: Array<{ id: CustomerTab; label: string; mobileLabel: string; icon: string }> = [
    { id: 'home', label: 'Home', mobileLabel: 'Home', icon: 'home' },
    { id: 'restaurants', label: 'Restaurants', mobileLabel: 'Places', icon: 'storefront' },
    { id: 'groups', label: 'Groups', mobileLabel: 'Groups', icon: 'groups' },
    { id: 'orders', label: 'Orders', mobileLabel: 'Orders', icon: 'receipt_long' },
    { id: 'profile', label: 'Profile', mobileLabel: 'Profile', icon: 'person' },
  ];

  const managerNav: Array<{ id: ManagerTab; label: string; icon: string }> = [
    { id: 'orders', label: 'Orders', icon: 'receipt_long' },
    { id: 'products', label: 'Products', icon: 'inventory_2' },
  ];

  const workerNav: Array<{ id: WorkerTab; label: string; icon: string }> = [
    { id: 'assigned', label: 'Assigned deliveries', icon: 'local_shipping' },
    { id: 'history', label: 'History', icon: 'history' },
  ];

  const adminNav: Array<{ id: AdminTab; label: string; icon: string }> = [
    { id: 'users', label: 'Users', icon: 'group' },
    { id: 'restaurants', label: 'Restaurants', icon: 'storefront' },
    { id: 'workers', label: 'Workers', icon: 'local_shipping' },
    { id: 'ads', label: 'Ads', icon: 'campaign' },
    { id: 'charges', label: 'Charges', icon: 'payments' },
    { id: 'audit', label: 'Audit & Issues', icon: 'fact_check' },
  ];

  const roleSwitchUsers = users.filter((u) =>
    ['u-aarav', 'u-ananya', 'u-manager-chai', 'u-worker-dev', 'u-admin'].includes(u.id)
  );

  return (
    <div className="min-h-screen bg-light-surface flex flex-col pb-20 md:pb-0">
      {/* Top Desktop & Mobile Header */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-3 md:py-4 flex items-center justify-between gap-4 lg:gap-8">
          {/* Brand & Identity */}
          <button
            type="button"
            onClick={() => {
              if (currentUser.role === 'customer') setCustomerTab('home');
            }}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            <span
              className="inline-flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded bg-light-primary text-light-on-primary font-display text-lg font-bold shrink-0"
              aria-hidden="true"
            >
              R
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-lg md:text-xl font-bold text-light-on-surface leading-none whitespace-nowrap">
                Rituals
              </span>
              <span className="font-mono text-xs text-light-on-surface-variant whitespace-nowrap mt-0.5">
                {currentUser.publicId} · {activeTenant.shortName}
              </span>
            </span>
          </button>

          {/* Desktop Navigation (Role-Aware per PRD Section 13) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-5 lg:gap-6 overflow-x-auto no-scrollbar">
            {currentUser.role === 'customer' &&
              customerNav.map((item) => {
                const active = customerTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCustomerTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 pb-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-light-primary border-b-2 border-light-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface border-b-2 border-transparent'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-base"
                      style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}

            {currentUser.role === 'manager' &&
              managerNav.map((item) => {
                const active = managerTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setManagerTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 pb-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-light-primary border-b-2 border-light-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface border-b-2 border-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}

            {currentUser.role === 'worker' &&
              workerNav.map((item) => {
                const active = workerTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWorkerTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 pb-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-light-primary border-b-2 border-light-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface border-b-2 border-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}

            {currentUser.role === 'admin' &&
              adminNav.map((item) => {
                const active = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 pb-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-light-primary border-b-2 border-light-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface border-b-2 border-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => {
                setRoleMenuOpen((o) => !o);
                setNotifOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap shrink-0"
              aria-expanded={roleMenuOpen}
            >
              <span>{getRoleDefaultLabel(currentUser.role)}</span>
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                expand_more
              </span>
            </button>

            {currentUser.role === 'customer' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setRoleMenuOpen(false);
                  }}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    notifications
                  </span>
                  {unreadCount > 0 && (
                    <span
                      className="absolute top-2 right-2 w-2 h-2 rounded-full bg-light-primary"
                      aria-hidden="true"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setCustomerTab('restaurants')}
                  aria-label="Open cart"
                  className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    shopping_bag
                  </span>
                  {cartCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-light-primary text-light-on-primary font-mono text-[11px] flex items-center justify-center tabular-nums">
                      {cartCount}
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Role & Campus Switcher Popover */}
      {roleMenuOpen && (
        <div
          className="fixed top-20 right-4 sm:right-8 z-50 w-72 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 shadow-sm flex flex-col gap-3"
          role="dialog"
          aria-label="Switch workspace role or campus"
        >
          <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
            <span className="font-title text-sm font-bold text-light-on-surface">
              Switch workspace role
            </span>
            <button
              type="button"
              onClick={() => setRoleMenuOpen(false)}
              className="text-xs font-semibold text-light-primary"
            >
              Close
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {roleSwitchUsers.map((u) => {
              const active = u.id === currentUser.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    loginDemoUser(u.id);
                    setRoleMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded border text-xs flex items-center justify-between ${
                    active
                      ? 'bg-light-surface-container-low border-light-primary text-light-primary font-semibold'
                      : 'border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  <span>
                    {u.name} ({u.publicId})
                  </span>
                  <span className="font-mono text-[11px]">{getRoleDefaultLabel(u.role)}</span>
                </button>
              );
            })}
          </div>

          {currentUser.role === 'customer' && (
            <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-light-on-surface-variant">
                College tenant isolation
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {tenants.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      switchTenant(t.id);
                      setRoleMenuOpen(false);
                    }}
                    className={`px-2 py-1.5 rounded text-xs font-semibold border ${
                      t.id === activeTenant.id
                        ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                        : 'border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {t.shortName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setRoleMenuOpen(false);
              logout();
            }}
            className="mt-1 w-full py-2 px-3 rounded border border-light-outline-variant text-xs font-semibold text-light-error hover:bg-light-error-container"
          >
            Sign out &amp; test Email OTP
          </button>
        </div>
      )}

      <NotificationsPopover open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 py-5 lg:py-6">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar (<15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-light-surface-container-lowest border-t border-light-outline-variant px-2 py-2 flex items-center justify-around"
      >
        {currentUser.role === 'customer' &&
          customerNav.map((item) => {
            const active = customerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCustomerTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 min-w-[56px] ${
                  active ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                <span
                  className="material-symbols-outlined text-xl"
                  style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold whitespace-nowrap">{item.mobileLabel}</span>
              </button>
            );
          })}

        {currentUser.role === 'manager' &&
          managerNav.map((item) => {
            const active = managerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setManagerTab(item.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 ${
                  active ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}

        {currentUser.role === 'worker' &&
          workerNav.map((item) => {
            const active = workerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkerTab(item.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 ${
                  active ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}

        {currentUser.role === 'admin' &&
          adminNav.slice(0, 5).map((item) => {
            const active = adminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAdminTab(item.id)}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 ${
                  active ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-xl" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
      </nav>
    </div>
  );
};
