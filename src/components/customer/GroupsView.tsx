import React, { useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import {
  formatCountdown,
  formatIstTime,
  formatPaise,
  splitIntegerPaise,
} from '../../utils/money';

export const GroupsView: React.FC = () => {
  const {
    nowMs,
    currentUser,
    users,
    tenantRestaurants,
    eligibleGroups,
    createGroup,
    joinGroupWithCart,
    resolveHostAloneGroup,
    confirmReadyGroup,
    setSelectedRestaurantId,
    setCustomerTab,
  } = useRituals();

  const activeRestaurants = tenantRestaurants.filter((r) => r.active);
  const [restaurantId, setRestaurantId] = useState(activeRestaurants[0]?.id ?? 'rest-chai');
  const [meetingPoint, setMeetingPoint] = useState('Main Quad Bench');
  const [deadlineMins, setDeadlineMins] = useState(30);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createGroup(restaurantId, meetingPoint, deadlineMins);
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error ?? 'Could not create group.' });
      return;
    }
    setFeedback({
      ok: true,
      msg: 'Group created and invitations dispatched to your followers.',
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Columns: Open Follower Groups */}
      <section aria-label="Open follower groups" className="lg:col-span-7 flex flex-col gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            Follower groups
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Only hosts you follow can invite you. Delivery fees split equally in integer paise at deadline.
          </p>
        </div>

        {eligibleGroups.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-sm text-light-on-surface-variant">
            No active or recent follower groups. Follow classmates in Profile or start a new group on the right.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {eligibleGroups.map((group) => {
              const rest = tenantRestaurants.find((r) => r.id === group.restaurantId);
              const host = users.find((u) => u.id === group.hostUserId);
              const isHost = group.hostUserId === currentUser.id;
              const isJoined = group.participants.some((p) => p.userId === currentUser.id);
              const feePaise = rest?.deliveryFeePaise ?? 4000;
              const shares = splitIntegerPaise(feePaise, Math.max(1, group.participants.length));
              const expired = group.status !== 'open' || nowMs >= group.deadlineUtcMs;

              return (
                <article
                  key={group.id}
                  className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 ${
                    isHost || isJoined
                      ? 'border border-light-primary shadow-sm'
                      : 'border border-light-outline-variant'
                  }`}
                >
                  <header className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-light-secondary">
                        {rest?.name ?? 'Campus Kitchen'} · Host: {host?.publicId ?? '@host'}
                        {isHost ? ' (You)' : ''}
                      </span>
                      <h2 className="font-title text-lg font-bold text-light-on-surface">
                        {group.title}
                      </h2>
                    </div>
                    <span
                      className={`font-mono text-xs px-2.5 py-1 rounded-full tabular-nums shrink-0 ${
                        group.status === 'confirmed'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : expired
                          ? 'bg-light-surface-container text-light-on-surface-variant'
                          : 'bg-light-secondary-container text-light-on-secondary-container'
                      }`}
                    >
                      {group.status === 'confirmed'
                        ? 'Confirmed'
                        : group.status === 'closed_awaiting_host'
                        ? 'Awaiting host'
                        : formatCountdown(group.deadlineUtcMs, nowMs)}
                    </span>
                  </header>

                  <div className="grid grid-cols-3 gap-2 rounded bg-light-surface-container-low p-3 text-xs">
                    <div>
                      <span className="text-light-on-surface-variant block">Participants</span>
                      <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums">
                        {group.participants.length} joined
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Fee split (paise)</span>
                      <span className="font-mono text-sm font-semibold text-light-secondary tabular-nums">
                        {formatPaise(feePaise)} ÷ {group.participants.length} ={' '}
                        {formatPaise(shares[0])}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Closes at</span>
                      <span className="font-mono text-sm font-semibold text-light-primary tabular-nums">
                        {formatIstTime(group.deadlineUtcMs)}
                      </span>
                    </div>
                  </div>

                  {/* Host-only closure resolution (PRD Section 10: Host alone at closure) */}
                  {group.status === 'closed_awaiting_host' && isHost && (
                    <div className="rounded bg-light-surface-container border border-light-primary/30 p-3 flex flex-col gap-2">
                      <p className="text-xs font-semibold text-light-on-surface">
                        {group.participants.length === 1
                          ? 'Deadline reached with only you joined. Confirm as solo order (full fee) or cancel?'
                          : `Deadline closed with ${group.participants.length} participants. Freeze totals and send to kitchen?`}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              const res =
                                group.participants.length === 1
                                  ? await resolveHostAloneGroup(group.id, 'convert_solo')
                                  : await confirmReadyGroup(group.id);
                              if (res.ok) setCustomerTab('orders');
                              else setFeedback({ ok: false, msg: res.error ?? 'Could not confirm group.' });
                            })();
                          }}
                          className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                        >
                          {group.participants.length === 1
                            ? `Confirm solo (${formatPaise(feePaise)} fee)`
                            : 'Freeze & confirm order'}
                        </button>
                        {group.participants.length === 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              void resolveHostAloneGroup(group.id, 'cancel').then((res) => {
                                if (!res.ok) setFeedback({ ok: false, msg: res.error ?? 'Could not cancel group.' });
                              });
                            }}
                            className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-error bg-light-surface-container-lowest"
                          >
                            Cancel group
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <footer className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-light-on-surface-variant">
                      Joined:{' '}
                      {group.participants
                        .map((p) => users.find((u) => u.id === p.userId)?.publicId ?? '@student')
                        .join(', ')}
                    </span>

                    <div className="flex items-center gap-2">
                      {isHost && group.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            void confirmReadyGroup(group.id).then((res) => {
                              if (res.ok) setCustomerTab('orders');
                              else setFeedback({ ok: false, msg: res.error ?? 'Could not confirm group.' });
                            });
                          }}
                          className="px-3 py-2 rounded border border-light-secondary text-light-secondary text-xs font-semibold hover:bg-light-secondary-container/30"
                        >
                          Confirm now
                        </button>
                      )}

                      {group.status === 'open' && !expired && (
                        <button
                          type="button"
                          onClick={() => {
                            joinGroupWithCart(group.id);
                            setSelectedRestaurantId(group.restaurantId);
                            setCustomerTab('restaurants');
                          }}
                          className="inline-flex items-center justify-center px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container transition-colors whitespace-nowrap"
                        >
                          {isJoined ? 'Edit items' : 'Join & order'}
                        </button>
                      )}
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Right 5 Columns: Create New Group Form (FR-GRP-01, FR-GRP-02) */}
      <aside
        aria-label="Start a new group"
        className="lg:col-span-5 lg:sticky lg:top-24 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4 shadow-sm"
      >
        <header>
          <span className="text-xs font-semibold text-light-secondary">Host a group</span>
          <h2 className="font-headline text-xl font-bold text-light-on-surface">
            Start a new group order
          </h2>
        </header>

        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="group-rest" className="text-xs font-semibold text-light-on-surface">
              Restaurant
            </label>
            <select
              id="group-rest"
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              {activeRestaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({formatPaise(r.deliveryFeePaise)} fee)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="meeting-point" className="text-xs font-semibold text-light-on-surface">
              Campus meeting point (no GPS required)
            </label>
            <input
              id="meeting-point"
              type="text"
              required
              value={meetingPoint}
              onChange={(e) => setMeetingPoint(e.target.value)}
              placeholder="e.g., North Gate Hostel, Library Steps"
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="deadline-mins" className="text-xs font-semibold text-light-on-surface">
              Group deadline
            </label>
            <select
              id="deadline-mins"
              value={deadlineMins}
              onChange={(e) => setDeadlineMins(Number(e.target.value))}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value={1}>1 minute from now (quick demo)</option>
              <option value={15}>15 minutes from now</option>
              <option value={30}>30 minutes from now</option>
              <option value={45}>45 minutes from now</option>
            </select>
          </div>

          {feedback && (
            <p
              className={`text-xs font-semibold px-3 py-2 rounded ${
                feedback.ok
                  ? 'bg-light-secondary-container/40 text-light-secondary'
                  : 'bg-light-error-container text-light-error'
              }`}
            >
              {feedback.msg}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3 px-4 rounded bg-light-secondary text-light-on-secondary text-sm font-semibold hover:bg-light-tertiary transition-colors"
          >
            Create group &amp; notify followers
          </button>
        </form>
      </aside>
    </div>
  );
};
