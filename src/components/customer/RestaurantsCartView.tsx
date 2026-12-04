import React, { useMemo, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatPaise, splitIntegerPaise } from '../../utils/money';
import { ResilientFoodImage } from '../ResilientFoodImage';

export const RestaurantsCartView: React.FC = () => {
  const {
    nowMs,
    users,
    tenantRestaurants,
    tenantProducts,
    eligibleGroups,
    selectedRestaurantId,
    setCartRestaurant,
    cart,
    setCartMode,
    setCartMeetingPoint,
    updateCartQty,
    validateCartBeforeCheckout,
    acceptPriceChanges,
    checkoutCart,
    extraChargePaise,
    setCustomerTab,
  } = useRituals();

  const [checkoutFeedback, setCheckoutFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [idempotencySeed, setIdempotencySeed] = useState<string>(() => `chk_${Date.now()}`);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const activeRestaurants = useMemo(
    () => tenantRestaurants.filter((r) => r.active),
    [tenantRestaurants]
  );

  const activeRest =
    activeRestaurants.find((r) => r.id === selectedRestaurantId) ?? activeRestaurants[0];

  const menuItems = useMemo(
    () =>
      activeRest
        ? tenantProducts.filter((p) => p.restaurantId === activeRest.id && p.active)
        : [],
    [tenantProducts, activeRest]
  );

  const openGroupsForRest = useMemo(
    () =>
      activeRest
        ? eligibleGroups.filter(
            (g) =>
              g.restaurantId === activeRest.id &&
              g.status === 'open' &&
              g.deadlineUtcMs > nowMs
          )
        : [],
    [eligibleGroups, activeRest, nowMs]
  );

  const selectedGroup =
    openGroupsForRest.find((g) => g.id === cart.groupId) ?? openGroupsForRest[0];

  const isGroupMode = cart.mode === 'group' && Boolean(selectedGroup);
  const effectiveParticipantCount = selectedGroup
    ? selectedGroup.participants.some((p) => p.userId === users[0]?.id)
      ? selectedGroup.participants.length
      : selectedGroup.participants.length + 1
    : 1;

  const subtotalPaise = cart.items.reduce((sum, i) => sum + i.unitPricePaise * i.qty, 0);
  const itemCount = cart.items.reduce((sum, i) => sum + i.qty, 0);

  const deliveryFeePaise = activeRest
    ? isGroupMode
      ? splitIntegerPaise(activeRest.deliveryFeePaise, Math.max(1, effectiveParticipantCount))[0]
      : activeRest.deliveryFeePaise
    : 0;

  const extraSharePaise =
    itemCount === 0
      ? 0
      : isGroupMode
      ? splitIntegerPaise(extraChargePaise, Math.max(1, effectiveParticipantCount))[0]
      : extraChargePaise;

  const totalDuePaise = itemCount === 0 ? 0 : subtotalPaise + deliveryFeePaise + extraSharePaise;
  const validation = validateCartBeforeCheckout();

  if (!activeRest) {
    return (
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-8 text-center">
        <p className="text-sm text-light-on-surface-variant">
          No active restaurants in this campus tenant.
        </p>
      </div>
    );
  }

  const handleCheckout = async () => {
    setCheckoutBusy(true);
    try {
      const res = await checkoutCart(idempotencySeed);
      if (!res.ok) {
        setCheckoutFeedback({ ok: false, msg: res.error ?? 'Checkout blocked.' });
        return;
      }
      setIdempotencySeed(`chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      setCheckoutFeedback({
        ok: true,
        msg: isGroupMode
          ? 'Joined group with items! Host finalizes at deadline.'
          : `Order ${res.data?.orderCode ?? ''} confirmed!`,
      });
    } finally {
      setCheckoutBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Restaurant Selector Strip */}
      <section aria-label="Select campus restaurant" className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            Campus menus &amp; cart
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            One restaurant per group or individual order. Prices and stock validated at checkout.
          </p>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" role="tablist" aria-label="Restaurants">
          {activeRestaurants.map((rest) => {
            const active = rest.id === activeRest.id;
            return (
              <button
                key={rest.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCartRestaurant(rest.id);
                  setCheckoutFeedback(null);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                {rest.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Menu (8 cols) + Checkout Cart (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section aria-label="Restaurant menu" className="lg:col-span-8 flex flex-col gap-4">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-20 h-16 rounded overflow-hidden shrink-0 bg-light-surface-container-high">
                <ResilientFoodImage
                  src={activeRest.imageUrl}
                  alt={activeRest.name}
                  title={activeRest.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h2 className="font-headline text-lg font-bold text-light-on-surface truncate">
                  {activeRest.name}
                </h2>
                <p className="text-sm text-light-on-surface-variant">
                  {activeRest.etaLabel} · Delivery fee {formatPaise(activeRest.deliveryFeePaise)}
                  {selectedGroup
                    ? ` (split ${formatPaise(
                        splitIntegerPaise(
                          activeRest.deliveryFeePaise,
                          Math.max(1, effectiveParticipantCount)
                        )[0]
                      )} in open group)`
                    : ''}
                </p>
              </div>
            </div>
            <span className="shrink-0 px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold whitespace-nowrap">
              Open now
            </span>
          </div>

          {menuItems.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center text-sm text-light-on-surface-variant">
              No active items currently listed by this kitchen.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {menuItems.map((product) => {
                const inCart =
                  cart.restaurantId === activeRest.id
                    ? cart.items.find((i) => i.productId === product.id)?.qty ?? 0
                    : 0;
                return (
                  <article
                    key={product.id}
                    className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-title text-base font-semibold text-light-on-surface">
                          {product.name}
                        </h3>
                        <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums shrink-0">
                          {formatPaise(product.pricePaise)}
                        </span>
                      </div>
                      <p className="text-sm text-light-on-surface-variant mt-1">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between">
                      <span className="text-xs font-semibold text-light-secondary">In stock</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutFeedback(null);
                            updateCartQty(product, -1);
                          }}
                          disabled={inCart === 0}
                          aria-label={`Decrease ${product.name}`}
                          className="w-8 h-8 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 font-mono"
                        >
                          −
                        </button>
                        <span className="font-mono text-sm font-semibold w-5 text-center tabular-nums">
                          {inCart}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutFeedback(null);
                            updateCartQty(product, 1);
                          }}
                          aria-label={`Increase ${product.name}`}
                          className="w-8 h-8 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-mono"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 4 Columns: Cart & Checkout */}
        <aside
          aria-label="Your cart"
          className="lg:col-span-4 lg:sticky lg:top-24 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-4 shadow-sm"
        >
          <header className="flex items-center justify-between border-b border-light-outline-variant pb-3">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">Your cart</h2>
            <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
              {itemCount} item{itemCount === 1 ? '' : 's'}
            </span>
          </header>

          {/* Order Mode Toggle */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant"
            role="radiogroup"
            aria-label="Order mode"
          >
            <button
              type="button"
              disabled={openGroupsForRest.length === 0}
              onClick={() => setCartMode('group', selectedGroup?.id)}
              className={`py-2 px-2 rounded text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-45 ${
                isGroupMode
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {selectedGroup
                ? `Group (${formatPaise(
                    splitIntegerPaise(
                      activeRest.deliveryFeePaise,
                      Math.max(1, effectiveParticipantCount)
                    )[0]
                  )})`
                : 'No open group'}
            </button>
            <button
              type="button"
              onClick={() => setCartMode('individual')}
              className={`py-2 px-2 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                !isGroupMode
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Solo ({formatPaise(activeRest.deliveryFeePaise)} fee)
            </button>
          </div>

          {!isGroupMode && (
            <div className="flex flex-col gap-1">
              <label htmlFor="solo-meeting-point" className="text-xs font-semibold text-light-on-surface">
                Campus meeting point
              </label>
              <input
                id="solo-meeting-point"
                type="text"
                value={cart.meetingPoint}
                onChange={(e) => setCartMeetingPoint(e.target.value)}
                placeholder="e.g., North Gate Hostel"
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>
          )}

          {/* Cart Items */}
          <div className="flex flex-col gap-2 text-sm">
            {cart.items.length === 0 ? (
              <p className="text-light-on-surface-variant text-xs">
                Add items from {activeRest.name} to start.
              </p>
            ) : (
              cart.items.map((item) => (
                <div key={item.productId} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {item.qty} × {item.name}
                  </span>
                  <span className="font-mono text-xs tabular-nums shrink-0">
                    {formatPaise(item.unitPricePaise * item.qty)}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* FR-CART-02: Price/Availability Discrepancy Alert */}
          {!validation.valid && cart.items.length > 0 && (
            <div className="rounded bg-light-error-container border border-light-error/30 p-3 flex flex-col gap-2 text-xs text-light-on-error-container">
              <p className="font-semibold">Menu updated since you added items:</p>
              {validation.priceChanges.map((pc) => (
                <p key={pc.productId}>
                  {pc.name}: {formatPaise(pc.oldPricePaise)} → {formatPaise(pc.newPricePaise)}
                </p>
              ))}
              {validation.unavailableItems.length > 0 && (
                <p>Unavailable: {validation.unavailableItems.join(', ')}</p>
              )}
              <button
                type="button"
                onClick={acceptPriceChanges}
                className="self-start px-3 py-1 rounded bg-light-error text-light-on-error font-semibold"
              >
                Accept updated catalog
              </button>
            </div>
          )}

          {/* Totals Breakdown */}
          <div className="rounded bg-light-surface-container-low p-3 flex flex-col gap-1.5 border border-light-outline-variant">
            <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
              <span>Items subtotal</span>
              <span className="font-mono tabular-nums">{formatPaise(subtotalPaise)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-light-secondary">
              <span>
                {isGroupMode
                  ? `Delivery share (${effectiveParticipantCount} joined)`
                  : 'Solo delivery fee'}
              </span>
              <span className="font-mono tabular-nums">
                {itemCount === 0 ? '₹0' : formatPaise(deliveryFeePaise)}
              </span>
            </div>
            {extraSharePaise > 0 && (
              <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
                <span>Campus service charge</span>
                <span className="font-mono tabular-nums">{formatPaise(extraSharePaise)}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1.5 border-t border-light-outline-variant font-title text-sm font-bold text-light-on-surface">
              <span>Cash due at handover</span>
              <span className="font-mono tabular-nums">{formatPaise(totalDuePaise)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={itemCount === 0 || checkoutBusy}
            onClick={handleCheckout}
            className="w-full py-3 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container disabled:opacity-45 transition-colors"
          >
            {checkoutBusy
              ? 'Saving order…'
              : isGroupMode
              ? `Attach to group (${formatPaise(totalDuePaise)})`
              : `Confirm solo order (${formatPaise(totalDuePaise)})`}
          </button>

          {checkoutFeedback && (
            <div
              className={`text-xs text-center font-semibold ${
                checkoutFeedback.ok ? 'text-light-secondary' : 'text-light-error'
              }`}
            >
              <p>{checkoutFeedback.msg}</p>
              {checkoutFeedback.ok && (
                <button
                  type="button"
                  onClick={() => setCustomerTab(isGroupMode ? 'groups' : 'orders')}
                  className="underline mt-1"
                >
                  {isGroupMode ? 'View group status →' : 'View order & OTP →'}
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
