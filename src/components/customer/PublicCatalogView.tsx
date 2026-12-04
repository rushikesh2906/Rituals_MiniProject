import React, { useMemo } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatPaise } from '../../utils/money';
import { ResilientFoodImage } from '../ResilientFoodImage';

export const PublicCatalogView: React.FC = () => {
  const {
    tenants,
    tenantsLoading,
    tenantLoadError,
    retryLoadTenants,
    selectedTenantId,
    setSelectedTenantId,
    activeTenant,
    catalogLoading,
    catalogError,
    tenantRestaurants,
    tenantProducts,
  } = useRituals();

  const restaurants = useMemo(
    () => tenantRestaurants.filter((restaurant) => restaurant.active),
    [tenantRestaurants]
  );

  return (
    <div className="min-h-screen bg-light-surface">
      <header className="border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 lg:px-6">
          <a href="/" className="flex items-center gap-3" aria-label="Rituals home">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded bg-light-primary font-display text-lg font-bold text-light-on-primary">
              R
            </span>
            <span>
              <span className="block font-headline text-xl font-bold leading-tight text-light-on-surface">
                Rituals
              </span>
              <span className="block text-xs text-light-on-surface-variant">
                Browse campus menus
              </span>
            </span>
          </a>
          <div className="flex flex-col gap-1">
            <label htmlFor="role-login" className="sr-only">
              Choose account type to sign in
            </label>
            <select
              id="role-login"
              defaultValue=""
              onChange={(event) => {
                if (event.target.value) window.location.assign(event.target.value);
              }}
              className="max-w-52 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2.5 text-sm font-semibold text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="" disabled>
                Sign in as…
              </option>
              <option value="/login">Student</option>
              <option value="/worker-login">Delivery worker</option>
              <option value="/restaurant-login">Restaurant manager</option>
              <option value="/admin">Administrator</option>
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6">
        <section className="flex flex-col justify-between gap-4 rounded-md border border-light-outline-variant bg-light-surface-container-low p-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-headline text-2xl font-bold text-light-on-surface sm:text-3xl">
              Explore campus food
            </h1>
            <p className="mt-1 text-sm text-light-on-surface-variant">
              Browse restaurants and menus freely. Sign in when you are ready to order.
            </p>
          </div>
          <div className="flex min-w-56 flex-col gap-1">
            <label htmlFor="public-campus" className="text-xs font-semibold text-light-on-surface">
              Campus
            </label>
            <select
              id="public-campus"
              value={selectedTenantId}
              onChange={(event) => setSelectedTenantId(event.target.value)}
              disabled={tenantsLoading || tenants.length === 0}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-60"
            >
              {tenants.length === 0 && <option value="">No campuses available</option>}
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {tenantLoadError && (
          <div className="rounded bg-light-error-container px-4 py-3 text-sm text-light-error" role="alert">
            <p>Could not load campuses: {tenantLoadError}</p>
            <button type="button" onClick={retryLoadTenants} className="mt-1 font-semibold underline">
              Retry
            </button>
          </div>
        )}

        {catalogError && (
          <p className="rounded bg-light-error-container px-4 py-3 text-sm text-light-error" role="alert">
            Could not load the {activeTenant.name} catalog: {catalogError}
          </p>
        )}

        {catalogLoading && (
          <p className="text-sm text-light-on-surface-variant" role="status">
            Loading {activeTenant.name} menus…
          </p>
        )}

        {!tenantsLoading && !catalogLoading && !catalogError && !tenantLoadError && restaurants.length === 0 && (
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-8 text-center">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              No restaurants listed yet
            </h2>
            <p className="mt-1 text-sm text-light-on-surface-variant">
              {`${activeTenant.name || 'This campus'} does not have any active restaurants yet.`}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5">
          {restaurants.map((restaurant) => {
            const menu = tenantProducts.filter(
              (product) => product.restaurantId === restaurant.id && product.active
            );
            return (
              <section
                key={restaurant.id}
                className="overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest"
                aria-label={`${restaurant.name} menu`}
              >
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="aspect-video bg-light-surface-container-high md:col-span-4 md:aspect-auto">
                    <ResilientFoodImage
                      src={restaurant.imageUrl}
                      alt={restaurant.name}
                      title={restaurant.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-col justify-center gap-2 p-5 md:col-span-8">
                    <h2 className="font-headline text-xl font-bold text-light-on-surface">
                      {restaurant.name}
                    </h2>
                    <p className="text-sm text-light-on-surface-variant">
                      {restaurant.cuisineSummary}
                    </p>
                    <p className="text-xs font-semibold text-light-secondary">
                      {restaurant.etaLabel} · Delivery fee {formatPaise(restaurant.deliveryFeePaise)}
                    </p>
                  </div>
                </div>

                <div className="border-t border-light-outline-variant p-5">
                  <h3 className="mb-3 font-title text-base font-semibold text-light-on-surface">
                    Menu
                  </h3>
                  {menu.length === 0 ? (
                    <p className="text-sm text-light-on-surface-variant">
                      No active menu items are listed right now.
                    </p>
                  ) : (
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {menu.map((product) => (
                        <li
                          key={product.id}
                          className="flex flex-col justify-between gap-3 rounded border border-light-outline-variant bg-light-surface p-4"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <h4 className="font-title text-sm font-semibold text-light-on-surface">
                                {product.name}
                              </h4>
                              <span className="shrink-0 font-mono text-sm font-semibold text-light-on-surface">
                                {formatPaise(product.pricePaise)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-light-on-surface-variant">
                              {product.description}
                            </p>
                          </div>
                          <a
                            href="/login"
                            className="inline-flex justify-center rounded bg-light-primary px-3 py-2 text-xs font-semibold text-light-on-primary transition-colors hover:bg-light-primary-container"
                          >
                            Sign in to order
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
};
