import React, { useMemo, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatIstTime, formatPaise } from '../../utils/money';

export const WorkerConsole: React.FC = () => {
  const {
    currentUser,
    restaurants,
    users,
    orders,
    workerTab,
    markOrderComing,
    verifyDeliveryOtp,
    recordCashCollection,
  } = useRituals();

  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [otpMessages, setOtpMessages] = useState<Record<string, { ok: boolean; msg: string }>>({});

  const assignedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.assignedWorkerId === currentUser.id &&
          (workerTab === 'assigned'
            ? o.fulfillmentStatus !== 'delivered' || o.cashStatus === 'due'
            : o.fulfillmentStatus === 'delivered')
      ),
    [orders, currentUser.id, workerTab]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-light-secondary">
            Delivery worker workspace
          </span>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            {workerTab === 'assigned' ? 'Assigned deliveries' : 'Delivery history'}
          </h1>
        </div>
        <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
          {assignedOrders.length} job{assignedOrders.length === 1 ? '' : 's'}
        </span>
      </div>

      {assignedOrders.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-sm text-light-on-surface-variant">
          No jobs in this queue. Packed orders assigned to {currentUser.publicId} will appear here.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {assignedOrders.map((order) => {
            const rest = restaurants.find((r) => r.id === order.restaurantId);
            const host = users.find((u) => u.id === order.hostUserId);
            const msg = otpMessages[order.id];

            return (
              <article
                key={order.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4 shadow-sm"
              >
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-light-on-surface-variant">
                      {order.orderCode} · {formatIstTime(order.createdAtMs)}
                    </span>
                    <h2 className="font-title text-lg font-bold text-light-on-surface">
                      {rest?.name} → {order.meetingPoint}
                    </h2>
                    <p className="text-xs text-light-on-surface-variant">
                      Host contact: <span className="font-mono font-semibold">{host?.publicId}</span> ·{' '}
                      {order.participants.length} participant{order.participants.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  {/* Separate Delivery & Cash States (FR-PAY-02) */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold capitalize">
                      {order.fulfillmentStatus}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        order.cashStatus === 'recorded'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      Cash: {order.cashStatus}
                    </span>
                  </div>
                </header>

                {/* Step 1: Start Coming (FR-FUL-04) */}
                {order.fulfillmentStatus === 'assigned' && (
                  <button
                    type="button"
                    onClick={() => {
                      void markOrderComing(order.id).then((res) => {
                        setOtpMessages((previous) => ({
                          ...previous,
                          [order.id]: {
                            ok: res.ok,
                            msg: res.ok ? 'Delivery status updated.' : res.error ?? 'Could not update order.',
                          },
                        }));
                      });
                    }}
                    className="w-full py-2.5 px-4 rounded bg-light-secondary text-light-on-secondary text-sm font-semibold hover:bg-light-tertiary transition-colors"
                  >
                    Mark as coming to {order.meetingPoint}
                  </button>
                )}

                {/* Step 2: Host OTP Handover Verification (FR-FUL-06) */}
                {order.fulfillmentStatus === 'coming' && (
                  <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-2">
                    <span className="text-xs font-semibold text-light-on-surface">
                      Enter 4-digit host delivery OTP (attempts: {order.otpAttempts}/3)
                    </span>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const res = await verifyDeliveryOtp(order.id, otpInputs[order.id] ?? '');
                        setOtpMessages((prev) => ({
                          ...prev,
                          [order.id]: {
                            ok: res.ok,
                            msg: res.ok ? 'Handover verified!' : res.error ?? 'Invalid OTP',
                          },
                        }));
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={4}
                        disabled={order.otpLocked}
                        value={otpInputs[order.id] ?? ''}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="4-digit OTP"
                        className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm font-mono tracking-widest tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={order.otpLocked}
                        className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container disabled:opacity-45 whitespace-nowrap"
                      >
                        Verify handover
                      </button>
                    </form>
                    {msg && (
                      <p
                        className={`text-xs font-semibold ${
                          msg.ok ? 'text-light-secondary' : 'text-light-error'
                        }`}
                      >
                        {msg.msg}
                      </p>
                    )}
                  </div>
                )}

                {/* Step 3: Offline Cash Collection Record (FR-PAY-01, FR-PAY-02) */}
                <div className="rounded bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-2 border border-light-outline-variant">
                  <div>
                    <span className="text-xs text-light-on-surface-variant block">
                      Offline cash due
                    </span>
                    <span className="font-mono text-base font-bold text-light-on-surface tabular-nums">
                      {formatPaise(order.totalOrderPaise)}
                    </span>
                  </div>

                  {order.cashStatus === 'due' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void recordCashCollection(order.id, 'disputed', order.cashCollectedPaise).then((res) => {
                            setOtpMessages((previous) => ({
                              ...previous,
                              [order.id]: {
                                ok: res.ok,
                                msg: res.ok ? 'Shortage reported.' : res.error ?? 'Could not report shortage.',
                              },
                            }));
                          });
                        }}
                        className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-error bg-light-surface-container-lowest"
                      >
                        Report shortage
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void recordCashCollection(order.id, 'recorded', order.totalOrderPaise).then((res) => {
                            setOtpMessages((previous) => ({
                              ...previous,
                              [order.id]: {
                                ok: res.ok,
                                msg: res.ok ? 'Cash collection saved.' : res.error ?? 'Could not save cash collection.',
                              },
                            }));
                          });
                        }}
                        className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                      >
                        Record cash received
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-light-secondary">
                      {order.cashStatus === 'recorded'
                        ? `Collected ${formatPaise(order.cashCollectedPaise)}`
                        : 'Disputed / escalated to admin'}
                    </span>
                  )}
                </div>
                {otpMessages[order.id] && order.fulfillmentStatus !== 'coming' && (
                  <p
                    className={`text-xs font-semibold ${otpMessages[order.id].ok ? 'text-light-secondary' : 'text-light-error'}`}
                    role={otpMessages[order.id].ok ? 'status' : 'alert'}
                  >
                    {otpMessages[order.id].msg}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
