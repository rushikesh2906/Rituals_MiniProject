import React from 'react';
import { useRituals } from '../store/ritualsStore';
import { formatIstTime } from '../utils/money';

interface NotificationsPopoverProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({ open, onClose }) => {
  const { userNotifications, markNotificationsRead, setCustomerTab } = useRituals();

  if (!open) return null;

  return (
    <div
      className="fixed top-20 right-4 sm:right-8 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 shadow-sm flex flex-col gap-3"
      role="dialog"
      aria-label="Notifications"
    >
      <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
        <span className="font-title text-base font-semibold text-light-on-surface">Notifications</span>
        <div className="flex items-center gap-3">
          {userNotifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={markNotificationsRead}
              className="text-xs font-semibold text-light-secondary hover:underline whitespace-nowrap shrink-0"
            >
              Mark read
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-light-primary hover:underline whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
      </div>

      {userNotifications.length === 0 ? (
        <p className="text-sm text-light-on-surface-variant py-4 text-center">
          No invitations or status updates yet.
        </p>
      ) : (
        <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
          {userNotifications.map((notif) => (
            <button
              key={notif.id}
              type="button"
              onClick={() => {
                markNotificationsRead();
                if (notif.type === 'group_invite') setCustomerTab('groups');
                if (notif.type === 'order_status') setCustomerTab('orders');
                onClose();
              }}
              className={`text-left p-2.5 rounded border transition-colors ${
                notif.read
                  ? 'bg-light-surface-container-lowest border-light-outline-variant'
                  : 'bg-light-surface-container-low border-light-primary/40'
              } hover:bg-light-surface-container`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sm text-light-on-surface truncate">{notif.title}</p>
                <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0 tabular-nums">
                  {formatIstTime(notif.createdAtMs).replace(' IST', '')}
                </span>
              </div>
              <p className="text-light-on-surface-variant text-xs mt-0.5">{notif.body}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
