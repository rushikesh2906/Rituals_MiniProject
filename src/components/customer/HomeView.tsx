import React, { useMemo, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatCountdown, formatIstTime, formatPaise, splitIntegerPaise } from '../../utils/money';
import { ResilientFoodImage } from '../ResilientFoodImage';

export const HomeView: React.FC = () => {
  const {
    nowMs,
    catalogLoading,
    catalogError,
    users,
    tenantRestaurants,
    tenantProducts,
    eligibleGroups,
    activeTenantAd,
    updateCartQty,
    setSelectedRestaurantId,
    setCustomerTab,
    joinGroupWithCart,
  } = useRituals();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'group' | 'snacks' | 'meals'>('all');
  const [addedFlashId, setAddedFlashId] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] = useState<string>('');

  const activeRestaurants = useMemo(
    () => tenantRestaurants.filter((r) => r.active),
    [tenantRestaurants]
  );

  const openGroups = useMemo(
    () => eligibleGroups.filter((g) => g.status === 'open' && g.deadlineUtcMs > nowMs),
    [eligibleGroups, nowMs]
  );

  const featuredInvite = openGroups[0];
  const featuredInviteRest = featuredInvite
    ? activeRestaurants.find((r) => r.id === featuredInvite.restaurantId)
    : undefined;
  const featuredInviteHost = featuredInvite
    ? users.find((u) => u.id === featuredInvite.hostUserId)
    : undefined;

  const filteredRestaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeRestaurants.filter((rest) => {
      const hasOpenGroup = openGroups.some((g) => g.restaurantId === rest.id);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'group' && hasOpenGroup) ||
        (filter === 'snacks' && rest.categories.includes('snacks')) ||
        (filter === 'meals' && rest.categories.includes('meals'));

      if (!matchesFilter) return false;
      if (!q) return true;
      const restProducts = tenantProducts.filter((p) => p.restaurantId === rest.id && p.active);
      return (
        rest.name.toLowerCase().includes(q) ||
        rest.cuisineSummary.toLowerCase().includes(q) ||
        restProducts.some((p) => p.name.toLowerCase().includes(q))
      );
    });
  }, [activeRestaurants, openGroups, filter, query, tenantProducts]);

  const handleQuickAdd = (restId: string) => {
    const item = tenantProducts.find((p) => p.restaurantId === restId && p.active);
    if (!item) return;
    updateCartQty(item, 1);
    setAddedFlashId(restId);
    window.setTimeout(() => setAddedFlashId(null), 900);
  };

  return (
    <div className="flex flex-col gap-6">
      {catalogError && (
        <p className="rounded bg-light-error-container px-4 py-3 text-sm font-semibold text-light-error" role="alert">
          Could not load the campus catalog: {catalogError}
        </p>
      )}

      {/* Top Value Banner & Search Controls */}
      <section aria-label="Campus group overview and search" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Hero Value Proposition (7 cols) - Controlled by Admin Ads (FR-ADM-03) */}
        {activeTenantAd ? (
          <div className="lg:col-span-7 rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 flex flex-wrap sm:flex-nowrap items-center justify-between gap-6">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-secondary">{activeTenantAd.kicker}</span>
              <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface text-balance">
                {activeTenantAd.headline}
              </h1>
              <p className="text-sm text-light-on-surface-variant max-w-prose">
                {activeTenantAd.body}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomerTab('groups')}
              className="shrink-0 inline-flex items-center justify-center px-4 py-3 rounded bg-light-secondary text-light-on-secondary text-sm font-semibold hover:bg-light-tertiary transition-colors whitespace-nowrap"
            >
              {activeTenantAd.ctaLabel}
            </button>
          </div>
        ) : (
          <div className="lg:col-span-7 rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 flex items-center justify-between gap-6">
            <div>
              <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
                Campus food &amp; group orders
              </h1>
              <p className="text-sm text-light-on-surface-variant mt-1">
                Browse active kitchens or coordinate a follower-only drop.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCustomerTab('groups')}
              className="shrink-0 px-4 py-3 rounded bg-light-secondary text-light-on-secondary text-sm font-semibold hover:bg-light-tertiary whitespace-nowrap"
            >
              Start group
            </button>
          </div>
        )}

        {/* Search & Category Filter Column (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          <form
            onSubmit={(e) => e.preventDefault()}
            role="search"
            className="w-full flex items-center gap-2 px-3 py-3 rounded bg-light-surface-container-lowest border border-light-outline-variant focus-within:border-light-primary transition-colors"
          >
            <span className="material-symbols-outlined text-lg text-light-outline" aria-hidden="true">
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search restaurants or items"
              placeholder="Search restaurants, chai, biryani..."
              className="w-full bg-transparent border-0 p-0 text-sm text-light-on-surface placeholder:text-light-outline focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-light-outline hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </form>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5" role="tablist" aria-label="Restaurant categories">
            {(
              [
                { id: 'all', label: 'All campus' },
                { id: 'group', label: 'Open groups' },
                { id: 'snacks', label: 'Snacks & Chai' },
                { id: 'meals', label: 'Meals' },
              ] as const
            ).map((chip) => {
              const selected = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(chip.id)}
                  className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selected
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Two-Zone Grid: Restaurants (8 cols) + Live Follower Group Panel (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Featured Campus Restaurants */}
        <section aria-label="Campus restaurants" className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-headline text-xl font-bold text-light-on-surface">
              Campus restaurants
            </h2>
            <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
              {filteredRestaurants.length} active
            </span>
          </div>

          {filteredRestaurants.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-8 text-center">
              <p className="font-semibold text-sm text-light-on-surface">
                {catalogLoading
                  ? 'Loading campus restaurants…'
                  : catalogError
                    ? 'The campus catalog could not be loaded.'
                    : tenantRestaurants.length === 0
                      ? 'No restaurants have been added to this campus yet.'
                      : 'No matching restaurants in this campus.'}
              </p>
              {tenantRestaurants.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setQuery('');
                  }}
                  className="mt-3 px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {filteredRestaurants.map((rest) => {
                const restGroup = openGroups.find((g) => g.restaurantId === rest.id);
                const firstProduct = tenantProducts.find((p) => p.restaurantId === rest.id && p.active);
                const splitCount = restGroup ? restGroup.participants.length : 1;
                const splitPreview = restGroup
                  ? splitIntegerPaise(rest.deliveryFeePaise, splitCount)[0]
                  : rest.deliveryFeePaise;
                const isFlashing = addedFlashId === rest.id;

                return (
                  <article
                    key={rest.id}
                    className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col hover:border-light-outline transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRestaurantId(rest.id);
                        setCustomerTab('restaurants');
                      }}
                      className="relative aspect-video w-full bg-light-surface-container-high overflow-hidden text-left block"
                    >
                      <ResilientFoodImage
                        src={rest.imageUrl}
                        alt={rest.name}
                        title={rest.name}
                        className="w-full h-full object-cover"
                      />
                      {restGroup && (
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold tabular-nums">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            group
                          </span>
                          {formatCountdown(restGroup.deadlineUtcMs, nowMs)}
                        </span>
                      )}
                    </button>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <header className="flex flex-col gap-1">
                        <div className="flex items-start justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRestaurantId(rest.id);
                              setCustomerTab('restaurants');
                            }}
                            className="text-left font-title text-base font-semibold text-light-on-surface hover:text-light-primary transition-colors"
                          >
                            {rest.name}
                          </button>
                          <span className="shrink-0 font-mono text-xs px-1.5 py-0.5 rounded bg-light-surface-container-low text-light-on-surface tabular-nums">
                            {formatPaise(rest.deliveryFeePaise)}
                          </span>
                        </div>
                        <p className="text-sm text-light-on-surface-variant">
                          {rest.cuisineSummary} · {rest.etaLabel}
                        </p>
                      </header>

                      <div className="pt-2.5 flex flex-col gap-2 border-t border-light-outline-variant">
                        <span className="text-xs font-semibold tabular-nums text-light-secondary">
                          {restGroup
                            ? `Split share: ${formatPaise(splitPreview)} with ${splitCount}`
                            : 'Cash on delivery'}
                        </span>
                        {firstProduct && (
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(rest.id)}
                            className={`w-full inline-flex items-center justify-center px-3 py-2 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                              restGroup
                                ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                            }`}
                          >
                            {isFlashing
                              ? 'Added to cart'
                              : `Add ${firstProduct.name.split(' ')[0]} ${formatPaise(firstProduct.pricePaise)}`}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 4 Columns: Active Follower Group Invite Inspector */}
        <aside aria-label="Active follower group invitation" className="lg:col-span-4 flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between">
            <h2 className="font-headline text-xl font-bold text-light-on-surface">
              Live group invite
            </h2>
            <span className="font-mono text-xs text-light-secondary tabular-nums">
              {openGroups.length} active
            </span>
          </div>

          {featuredInvite && featuredInviteRest ? (
            <article className="w-full rounded-md bg-light-surface-container-lowest border border-light-primary p-4 flex flex-col gap-4 shadow-sm">
              <header className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-light-secondary">
                    Follower-only · {featuredInviteRest.name}
                  </span>
                  <h3 className="font-title text-lg font-bold text-light-on-surface">
                    {featuredInviteHost?.publicId ?? '@host'}&apos;s Group
                  </h3>
                </div>
                <span className="shrink-0 font-mono text-xs px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container tabular-nums">
                  {formatCountdown(featuredInvite.deadlineUtcMs, nowMs)}
                </span>
              </header>

              <div className="rounded bg-light-surface-container-low p-3 flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-on-surface-variant">Meeting point</span>
                  <span className="font-semibold text-light-on-surface text-right">
                    {featuredInvite.meetingPoint}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-on-surface-variant">Deadline (IST)</span>
                  <span className="font-mono text-light-primary tabular-nums">
                    {formatIstTime(featuredInvite.deadlineUtcMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-on-surface-variant">
                    Fee split ({featuredInvite.participants.length} joined)
                  </span>
                  <span className="font-mono text-light-secondary tabular-nums">
                    {formatPaise(featuredInviteRest.deliveryFeePaise)} ÷{' '}
                    {featuredInvite.participants.length} ={' '}
                    {formatPaise(
                      splitIntegerPaise(
                        featuredInviteRest.deliveryFeePaise,
                        featuredInvite.participants.length
                      )[0]
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-on-surface-variant">Payment</span>
                  <span className="font-semibold text-light-on-surface">Offline cash</span>
                </div>
              </div>

              {inviteMessage && (
                <p className="text-xs font-semibold text-light-secondary text-center">
                  {inviteMessage}
                </p>
              )}

              <footer className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = joinGroupWithCart(featuredInvite.id);
                    if (res.ok) {
                      setSelectedRestaurantId(featuredInvite.restaurantId);
                      setCustomerTab('restaurants');
                    } else {
                      setInviteMessage(res.error ?? 'Unable to join.');
                    }
                  }}
                  className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors"
                >
                  Join group &amp; add items
                </button>
              </footer>
            </article>
          ) : (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
              <p className="text-sm text-light-on-surface-variant">
                No active follower group invitations right now. Follow classmates or host a group to split delivery fees.
              </p>
              <button
                type="button"
                onClick={() => setCustomerTab('groups')}
                className="w-full py-2.5 px-4 rounded bg-light-secondary text-light-on-secondary text-sm font-semibold hover:bg-light-tertiary"
              >
                Host a new group
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
