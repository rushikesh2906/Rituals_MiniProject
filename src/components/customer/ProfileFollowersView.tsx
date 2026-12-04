import React, { useMemo, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import type { User } from '../../types/rituals';
import { formatPaise } from '../../utils/money';

export const ProfileFollowersView: React.FC = () => {
  const {
    currentUser,
    activeTenant,
    tenantUsers,
    tenantFollows,
    customerOrders,
    lookupPublicProfile,
    toggleFollow,
    logout,
  } = useRituals();

  const [lookupInput, setLookupInput] = useState('');
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupResult, setLookupResult] = useState<User | null>(null);
  const [followError, setFollowError] = useState('');
  const [followBusy, setFollowBusy] = useState(false);

  const followingUsers = useMemo(() => {
    const ids = new Set(
      tenantFollows.filter((f) => f.followerId === currentUser.id).map((f) => f.followingId)
    );
    return tenantUsers.filter((u) => ids.has(u.id));
  }, [tenantFollows, tenantUsers, currentUser.id]);

  // Compute realized delivery savings on group orders > 1 participant
  const totalSavedPaise = useMemo(() => {
    return customerOrders.reduce((acc, ord) => {
      if (ord.participants.length <= 1) return acc;
      const own = ord.participants.find((p) => p.userId === currentUser.id);
      if (!own) return acc;
      return acc + Math.max(0, ord.deliveryFeePaise - own.deliverySharePaise);
    }, 0);
  }, [customerOrders, currentUser.id]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFollowError('');
    setLookupAttempted(true);
    setLookupResult(null);
    const result = await lookupPublicProfile(lookupInput);
    if (!result.ok) {
      setFollowError(result.error ?? 'Could not search for that student.');
      return;
    }
    setLookupResult(result.data ?? null);
  };

  const handleToggleFollow = async (targetId: string) => {
    setFollowBusy(true);
    setFollowError('');
    const result = await toggleFollow(targetId);
    if (!result.ok) setFollowError(result.error ?? 'Could not update following.');
    setFollowBusy(false);
  };

  const isFollowingUser = (targetId: string) =>
    tenantFollows.some((f) => f.followerId === currentUser.id && f.followingId === targetId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 5 Columns: Student Identity Card */}
      <section
        aria-label="Your student profile"
        className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
      >
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-light-primary text-light-on-primary font-display text-xl font-bold shrink-0">
            {currentUser.initials}
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-xl font-bold text-light-on-surface truncate">
              {currentUser.name}
            </h1>
            <p className="font-mono text-xs text-light-secondary truncate">
              {currentUser.publicId} · {currentUser.emailVerified ? 'Email OTP verified' : 'Pending OTP'}
            </p>
          </div>
        </div>

        <div className="rounded bg-light-surface-container-low p-3 flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-light-on-surface-variant">Campus</span>
            <span className="font-semibold text-light-on-surface">{activeTenant.name}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-light-on-surface-variant">Email</span>
            <span className="font-mono text-xs text-light-on-surface truncate">{currentUser.email}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-light-on-surface-variant">Total delivery saved</span>
            <span className="font-mono text-xs font-semibold text-light-secondary tabular-nums">
              {formatPaise(totalSavedPaise)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full py-2.5 px-4 rounded border border-light-outline-variant text-light-error text-sm font-semibold hover:bg-light-error-container transition-colors"
        >
          Sign out &amp; revoke session
        </button>
      </section>

      {/* Right 7 Columns: Public ID Lookup & Followers */}
      <section aria-label="Friends and followers" className="lg:col-span-7 flex flex-col gap-4">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <h2 className="font-headline text-lg font-bold text-light-on-surface">
            Find friends by public ID
          </h2>
          <form onSubmit={handleLookup} className="flex items-center gap-2">
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter exact public ID (e.g., @kabir_99)"
              className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container whitespace-nowrap shrink-0"
            >
              Lookup
            </button>
          </form>

          {lookupAttempted && (
            lookupResult ? (
              <div className="p-3 rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm text-light-on-surface">{lookupResult.name}</p>
                  <p className="font-mono text-xs text-light-on-surface-variant">
                    {lookupResult.publicId} · {activeTenant.shortName}
                  </p>
                </div>
                {lookupResult.id === currentUser.id ? (
                  <span className="text-xs font-semibold text-light-on-surface-variant">You</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow(lookupResult.id)}
                    disabled={followBusy}
                    className={`px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap ${
                      isFollowingUser(lookupResult.id)
                        ? 'border border-light-outline-variant text-light-on-surface bg-light-surface-container-lowest'
                        : 'bg-light-primary text-light-on-primary'
                    }`}
                  >
                    {isFollowingUser(lookupResult.id) ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-light-on-surface-variant">
                No verified student found in {activeTenant.shortName} with that exact public ID.
              </p>
            )
          )}

          {followError && <p className="text-xs font-semibold text-light-error">{followError}</p>}
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <h3 className="font-title text-base font-bold text-light-on-surface">
            Following ({followingUsers.length})
          </h3>

          {followingUsers.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant">
              You are not following anyone yet. Look up a classmate&apos;s exact public ID above.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-light-outline-variant">
              {followingUsers.map((friend) => (
                <div key={friend.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm text-light-on-surface">{friend.name}</p>
                    <span className="font-mono text-xs text-light-on-surface-variant">
                      {friend.publicId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow(friend.id)}
                    disabled={followBusy}
                    className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    Following
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
