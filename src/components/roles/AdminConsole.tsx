import React, { useEffect, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatIstDateTime, formatPaise } from '../../utils/money';

export const AdminConsole: React.FC = () => {
  const {
    activeTenant,
    adminTab,
    tenantUsers,
    tenantRestaurants,
    orders,
    ads,
    extraChargePaise,
    tenantIssues,
    tenantAuditEvents,
    adminUsersLoading,
    adminUsersError,
    retryLoadAdminUsers,
    toggleUserStatus,
    approveWorker,
    toggleRestaurantActive,
    retryWorkerAssignment,
    setExtraChargePaise,
    updateAd,
    resolveSupportIssue,
  } = useRituals();

  const [chargeRupees, setChargeRupees] = useState(String(extraChargePaise / 100));
  const [chargeFeedback, setChargeFeedback] = useState('');
  const [retryFeedback, setRetryFeedback] = useState('');
  const [approvalFeedback, setApprovalFeedback] = useState('');
  const [approvingWorkerId, setApprovingWorkerId] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const tenantAd = ads.find((a) => a.tenantId === activeTenant.id);
  const [adHeadline, setAdHeadline] = useState(tenantAd?.headline ?? '');
  const [adBody, setAdBody] = useState(tenantAd?.body ?? '');
  const [adMsg, setAdMsg] = useState('');

  useEffect(() => {
    setChargeRupees(String(extraChargePaise / 100));
  }, [extraChargePaise]);

  useEffect(() => {
    if (!tenantAd) return;
    setAdHeadline(tenantAd.headline);
    setAdBody(tenantAd.body);
  }, [tenantAd?.id, tenantAd?.headline, tenantAd?.body]);

  const showActionResult = (result: { ok: boolean; error?: string }, success: string) => {
    setActionFeedback({
      ok: result.ok,
      msg: result.ok ? success : result.error ?? 'The change could not be saved.',
    });
  };

  const workers = tenantUsers.filter((u) => u.role === 'worker');
  const pendingOrders = orders.filter(
    (o) => o.tenantId === activeTenant.id && o.fulfillmentStatus === 'packed' && !o.assignedWorkerId
  );

  const handleApproveWorker = async (workerId: string) => {
    setApprovingWorkerId(workerId);
    setApprovalFeedback('');
    const result = await approveWorker(workerId);
    setApprovalFeedback(
      result.ok ? 'Delivery worker approved.' : result.error ?? 'Could not approve delivery worker.'
    );
    setApprovingWorkerId('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-light-secondary">
            Admin governance · {activeTenant.name}
          </span>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            Operations &amp; configuration
          </h1>
        </div>
        {actionFeedback && (
          <p
            className={`rounded px-3 py-2 text-xs font-semibold ${actionFeedback.ok ? 'bg-light-secondary-container text-light-secondary' : 'bg-light-error-container text-light-error'}`}
            role={actionFeedback.ok ? 'status' : 'alert'}
          >
            {actionFeedback.msg}
          </p>
        )}
      </div>

      {adminTab === 'users' && (
        <section aria-label="Manage campus users" className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              Tenant accounts ({tenantUsers.length})
            </h2>
          </div>
          <div className="divide-y divide-light-outline-variant">
            {tenantUsers.map((u) => (
              <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm text-light-on-surface">
                    {u.name} <span className="font-mono text-xs text-light-on-surface-variant">({u.publicId})</span>
                  </p>
                  <p className="text-xs text-light-on-surface-variant">
                    Role: {u.role} · Status: {u.status}
                  </p>
                </div>
                {u.role === 'worker' && u.status === 'pending' ? (
                  <span className="text-xs text-light-on-surface-variant">
                    {u.emailVerified ? 'Awaiting administrator approval' : 'Email verification pending'}
                  </span>
                ) : u.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      void toggleUserStatus(u.id).then((result) =>
                        showActionResult(result, 'User status saved.')
                      );
                    }}
                    className={`px-3 py-1.5 rounded text-xs font-semibold border ${
                      u.status === 'active'
                        ? 'border-light-outline-variant text-light-error hover:bg-light-error-container'
                        : 'bg-light-secondary text-light-on-secondary border-light-secondary'
                    }`}
                  >
                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {adminTab === 'restaurants' && (
        <section aria-label="Manage restaurants" className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
          {tenantRestaurants.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-light-on-surface">{r.name}</p>
                <p className="text-xs text-light-on-surface-variant">
                  Fee: {formatPaise(r.deliveryFeePaise)} · {r.active ? 'Active' : 'Deactivated'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void toggleRestaurantActive(r.id).then((result) =>
                    showActionResult(result, 'Restaurant status saved.')
                  );
                }}
                className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low"
              >
                {r.active ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          ))}
        </section>
      )}

      {adminTab === 'workers' && (
        <div className="flex flex-col gap-4">
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
            <div className="flex items-center justify-between gap-3 p-4">
              <h2 className="font-headline text-lg font-bold text-light-on-surface">
                Delivery workers
              </h2>
              <button
                type="button"
                onClick={retryLoadAdminUsers}
                disabled={adminUsersLoading}
                className="rounded border border-light-outline-variant px-3 py-1.5 text-xs font-semibold text-light-on-surface disabled:opacity-60"
              >
                {adminUsersLoading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
            {adminUsersError && (
              <p className="px-4 py-3 text-xs font-semibold text-light-error" role="alert">
                Could not load campus users: {adminUsersError}
              </p>
            )}
            {approvalFeedback && (
              <p className="px-4 py-3 text-xs font-semibold text-light-secondary" role="status">
                {approvalFeedback}
              </p>
            )}
            {workers.map((w) => (
              <div key={w.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm text-light-on-surface">
                    {w.name} ({w.publicId})
                  </p>
                  <p className="text-xs text-light-on-surface-variant">Status: {w.status}</p>
                </div>
                {w.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => void handleApproveWorker(w.id)}
                    disabled={!w.emailVerified || approvingWorkerId === w.id}
                    className="px-3 py-1.5 rounded bg-light-secondary text-light-on-secondary text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {approvingWorkerId === w.id
                      ? 'Approving…'
                      : w.emailVerified
                        ? 'Approve worker'
                        : 'Verify email first'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void toggleUserStatus(w.id).then((result) =>
                        showActionResult(result, 'Worker status saved.')
                      );
                    }}
                    className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-on-surface"
                  >
                    {w.status === 'active' ? 'Deactivate worker' : 'Activate worker'}
                  </button>
                )}
              </div>
            ))}
            {workers.length === 0 && (
              <p className="p-4 text-xs text-light-on-surface-variant">
                No delivery workers have registered for this campus yet.
              </p>
            )}
          </section>

          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
            <h3 className="font-title text-base font-bold text-light-on-surface">
              Pending worker assignments ({pendingOrders.length})
            </h3>
            {retryFeedback && <p className="text-xs font-semibold text-light-secondary">{retryFeedback}</p>}
            {pendingOrders.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant">
                All packed orders have assigned delivery workers.
              </p>
            ) : (
              pendingOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-2 p-3 rounded bg-light-surface-container-low">
                  <span className="font-mono text-xs">{o.orderCode} · {o.meetingPoint}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void retryWorkerAssignment(o.id).then((res) => {
                        setRetryFeedback(res.ok ? `Assigned worker to ${o.orderCode}` : res.error ?? 'Failed');
                      });
                    }}
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                  >
                    Retry assignment
                  </button>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {adminTab === 'ads' && tenantAd && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4 max-w-2xl">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              Campus home banner
            </h2>
            <button
              type="button"
              onClick={() => {
                void updateAd(tenantAd.id, { active: !tenantAd.active }).then((result) =>
                  showActionResult(result, 'Banner visibility saved.')
                );
              }}
              className={`px-3 py-1.5 rounded text-xs font-semibold ${
                tenantAd.active
                  ? 'bg-light-secondary text-light-on-secondary'
                  : 'border border-light-outline-variant text-light-on-surface'
              }`}
            >
              {tenantAd.active ? 'Visible on Home' : 'Hidden'}
            </button>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const result = await updateAd(tenantAd.id, { headline: adHeadline, body: adBody });
              setAdMsg(result.ok ? 'Campus promotion updated.' : result.error ?? 'Could not update banner.');
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="text"
              value={adHeadline}
              onChange={(e) => setAdHeadline(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={adBody}
              onChange={(e) => setAdBody(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2 text-sm"
            />
            {adMsg && <p className="text-xs font-semibold text-light-secondary">{adMsg}</p>}
            <button
              type="submit"
              className="self-start px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
            >
              Save banner
            </button>
          </form>
        </section>
      )}

      {adminTab === 'charges' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3 max-w-md">
          <h2 className="font-headline text-lg font-bold text-light-on-surface">
            Platform extra charges
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            Applies to future confirmed orders only. Existing frozen order totals remain untouched (FR-ADM-02).
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const paise = Math.round(Number(chargeRupees) * 100);
              const res = await setExtraChargePaise(paise);
              setChargeFeedback(
                res.ok ? `Updated to ${formatPaise(res.data ?? paise)} for future orders.` : res.error ?? 'Invalid'
              );
            }}
            className="flex items-center gap-2"
          >
            <input
              type="number"
              min="0"
              step="1"
              value={chargeRupees}
              onChange={(e) => setChargeRupees(e.target.value)}
              className="w-28 rounded border border-light-outline-variant px-3 py-2 text-sm font-mono tabular-nums"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
            >
              Update (₹)
            </button>
          </form>
          {chargeFeedback && <p className="text-xs font-semibold text-light-secondary">{chargeFeedback}</p>}
        </section>
      )}

      {adminTab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Customer Issues (FR-SUP-01) */}
          <section className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              Reported issues ({tenantIssues.length})
            </h2>
            {tenantIssues.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant">No open order issues.</p>
            ) : (
              tenantIssues.map((iss) => (
                <div key={iss.id} className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold">{iss.orderCode}</span>
                    <span className="font-semibold text-light-secondary capitalize">{iss.status}</span>
                  </div>
                  <p className="text-xs text-light-on-surface">{iss.description}</p>
                  {iss.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => {
                        void resolveSupportIssue(iss.id).then((result) =>
                          showActionResult(result, 'Issue marked resolved.')
                        );
                      }}
                      className="self-start px-3 py-1 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                    >
                      Mark resolved
                    </button>
                  )}
                </div>
              ))
            )}
          </section>

          {/* Append-only Audit Trail (FR-AUD-01 - zero OTPs/secrets logged) */}
          <section className="lg:col-span-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant">
              <h2 className="font-headline text-lg font-bold text-light-on-surface">
                Audit trail (no OTPs/secrets)
              </h2>
            </div>
            <div className="divide-y divide-light-outline-variant max-h-[480px] overflow-y-auto">
              {tenantAuditEvents.map((evt) => (
                <div key={evt.id} className="p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-light-on-surface">{evt.action}</span>{' '}
                    <span className="text-light-on-surface-variant">
                      by {evt.actorPublicId} ({evt.role}) on {evt.entityId}
                    </span>
                    {evt.reason && <span className="text-light-error ml-1">· {evt.reason}</span>}
                  </div>
                  <div className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                    {evt.requestId} · {formatIstDateTime(evt.timestampMs)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
