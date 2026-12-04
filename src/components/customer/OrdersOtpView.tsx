import React, { useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatIstDateTime, formatPaise } from '../../utils/money';

export const OrdersOtpView: React.FC = () => {
  const { currentUser, users, restaurants, customerOrders, submitSupportIssue } = useRituals();

  const [revealedOrderId, setRevealedOrderId] = useState<string | null>(null);
  const [issueOrderCode, setIssueOrderCode] = useState(customerOrders[0]?.orderCode ?? '');
  const [issueText, setIssueText] = useState('');
  const [issueFeedback, setIssueFeedback] = useState('');

  // Host-only OTP visibility per FR-FUL-05
  const activeHostOrder = customerOrders.find(
    (o) => o.fulfillmentStatus !== 'delivered' && o.hostUserId === currentUser.id
  );
  const activeParticipantOrder = customerOrders.find(
    (o) => o.fulfillmentStatus !== 'delivered'
  );
  const otpCardOrder = activeHostOrder ?? activeParticipantOrder;

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = issueOrderCode || customerOrders[0]?.orderCode || '';
    if (!code) {
      setIssueFeedback('Select an order before submitting an issue.');
      return;
    }
    const res = submitSupportIssue(code, issueText);
    if (res.ok) {
      setIssueText('');
      setIssueFeedback('Issue logged for admin review.');
    } else {
      setIssueFeedback(res.error ?? 'Unable to submit issue.');
    }
  };

  const stepIndex = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 1;
      case 'packed':
      case 'assigned':
        return 2;
      case 'coming':
        return 3;
      case 'delivered':
        return 4;
      default:
        return 1;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 8 Columns: Active & Past Orders */}
      <section aria-label="Your orders" className="lg:col-span-8 flex flex-col gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            Orders &amp; handover
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Track fulfillment states and offline cash status separately. Only group hosts receive the delivery OTP.
          </p>
        </div>

        {customerOrders.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-sm text-light-on-surface-variant">
            No orders placed yet. Browse Campus menus or join a follower group.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {customerOrders.map((order) => {
              const rest = restaurants.find((r) => r.id === order.restaurantId);
              const host = users.find((u) => u.id === order.hostUserId);
              const isHost = order.hostUserId === currentUser.id;
              const ownSnapshot = order.participants.find((p) => p.userId === currentUser.id);
              const currentStep = stepIndex(order.fulfillmentStatus);
              const isActive = order.fulfillmentStatus !== 'delivered';

              return (
                <article
                  key={order.id}
                  className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 ${
                    isActive
                      ? 'border border-light-primary shadow-sm'
                      : 'border border-light-outline-variant'
                  }`}
                >
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        Order {order.orderCode} · {formatIstDateTime(order.createdAtMs)} · Host:{' '}
                        {host?.publicId ?? '@host'}
                        {isHost ? ' (You)' : ''}
                      </span>
                      <h2 className="font-title text-base sm:text-lg font-bold text-light-on-surface">
                        {rest?.name ?? 'Campus Kitchen'} — {order.meetingPoint}
                      </h2>
                    </div>

                    {/* FR-PAY-02: Separate fulfillment and payment states */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                          order.fulfillmentStatus === 'delivered'
                            ? 'bg-light-surface-container text-light-on-surface'
                            : 'bg-light-secondary-container text-light-on-secondary-container'
                        }`}
                      >
                        {order.fulfillmentStatus === 'assigned'
                          ? 'Worker assigned'
                          : order.fulfillmentStatus}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          order.cashStatus === 'recorded'
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : order.cashStatus === 'disputed'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {order.cashStatus === 'recorded'
                          ? 'Cash recorded'
                          : order.cashStatus === 'disputed'
                          ? 'Cash disputed'
                          : 'Cash unpaid'}
                      </span>
                    </div>
                  </header>

                  {/* 4-Step Status Stepper */}
                  {isActive && (
                    <div className="grid grid-cols-4 gap-1.5 text-center text-xs font-semibold">
                      {[
                        { num: 1, label: '1. Confirmed' },
                        { num: 2, label: '2. Packed' },
                        { num: 3, label: '3. Coming' },
                        { num: 4, label: '4. Delivered' },
                      ].map((step) => (
                        <div
                          key={step.num}
                          className={`p-2 rounded ${
                            currentStep === step.num
                              ? 'bg-light-primary text-light-on-primary'
                              : currentStep > step.num
                              ? 'bg-light-secondary-container text-light-on-secondary-container'
                              : 'bg-light-surface-container-low text-light-on-surface-variant'
                          }`}
                        >
                          {step.label}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* FR-ORD-02: Customer sees only own items and own frozen total */}
                  {ownSnapshot && (
                    <div className="rounded bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-semibold text-light-on-surface">
                          {ownSnapshot.items.map((it) => `${it.qty} × ${it.name}`).join(', ')}
                        </p>
                        <p className="text-xs text-light-on-surface-variant">
                          Your share: {formatPaise(ownSnapshot.itemsSubtotalPaise)} items +{' '}
                          {formatPaise(ownSnapshot.deliverySharePaise)} delivery
                          {ownSnapshot.extraChargeSharePaise > 0
                            ? ` + ${formatPaise(ownSnapshot.extraChargeSharePaise)} charge`
                            : ''}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums">
                        {order.cashStatus === 'recorded' ? 'Paid: ' : 'Due: '}
                        {formatPaise(ownSnapshot.totalDuePaise)}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Right 4 Columns: Host Delivery OTP & Issue Reporting */}
      <aside aria-label="Delivery OTP and support" className="lg:col-span-4 lg:sticky lg:top-24 flex flex-col gap-4">
        {otpCardOrder && (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3 shadow-sm">
            <span className="text-xs font-semibold text-light-secondary">
              Host-only handover proof
            </span>
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              Delivery OTP ({otpCardOrder.orderCode})
            </h2>

            {otpCardOrder.hostUserId === currentUser.id ? (
              <>
                <p className="text-sm text-light-on-surface-variant">
                  Share this 4-digit code with the assigned worker only when collecting the order and settling cash.
                </p>
                <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold text-light-primary tracking-widest tabular-nums">
                    {revealedOrderId === otpCardOrder.id ? otpCardOrder.deliveryOtp : '••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedOrderId((prev) =>
                        prev === otpCardOrder.id ? null : otpCardOrder.id
                      )
                    }
                    className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                  >
                    {revealedOrderId === otpCardOrder.id ? 'Hide OTP' : 'Reveal OTP'}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-light-on-surface-variant bg-light-surface-container-low p-3 rounded border border-light-outline-variant">
                Per security policy, only the group host (
                <span className="font-mono font-semibold">
                  {users.find((u) => u.id === otpCardOrder.hostUserId)?.publicId ?? '@host'}
                </span>
                ) can view the delivery OTP.
              </p>
            )}
          </div>
        )}

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <h3 className="font-title text-base font-bold text-light-on-surface">
            Need help with an order?
          </h3>
          <form onSubmit={handleIssueSubmit} className="flex flex-col gap-2.5">
            <select
              aria-label="Order reference"
              value={issueOrderCode}
              onChange={(e) => setIssueOrderCode(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface"
            >
              {customerOrders.map((o) => (
                <option key={o.id} value={o.orderCode}>
                  {o.orderCode} — {restaurants.find((r) => r.id === o.restaurantId)?.name}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={issueText}
              onChange={(e) => setIssueText(e.target.value)}
              placeholder="Describe missing item or cash dispute..."
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface"
            />
            <button
              type="submit"
              className="py-2 px-3 rounded bg-light-surface-container-lowest border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low"
            >
              Submit issue to admin
            </button>
            {issueFeedback && (
              <p className="text-xs font-semibold text-light-secondary">{issueFeedback}</p>
            )}
          </form>
        </div>
      </aside>
    </div>
  );
};
