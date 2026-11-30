import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IoClose, IoNotifications } from 'react-icons/io5';
import { api } from '../data/api';
import { FriendRequestCountContext } from '../data/notifications';

const eventKeyFor = (request) => `${request.id}:${request.updatedAt ?? request.createdAt ?? ''}`;

function readSeenEvents(storageKey) {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : []);
  } catch (error) {
    console.warn('Failed to read notification history:', error.message);
    return new Set();
  }
}

export function NotificationBadge({ count, className = '' }) {
  if (!count) return null;
  const label = count === 1 ? '1 pending friend request' : `${count} pending friend requests`;
  return (
    <span aria-label={label} className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ba1a1a] px-1.5 text-[11px] font-bold text-white ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function ActionableNotificationToast({ notification, onOpen, onDismiss }) {
  return (
    <div role="status" aria-live="polite" className="fixed right-3 top-20 z-[90] w-[min(92vw,340px)]">
      <div className="flex items-start gap-2 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-[#0b1c30]/10">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#85f8c4] text-[#002114]">
            <IoNotifications size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-bold">{notification.message}</span>
            <span className="block text-sm text-[#565e74]">{notification.description ?? 'View details'}</span>
          </span>
        </button>
        <button type="button" aria-label="Dismiss notification" onClick={onDismiss} className="rounded-full p-1 hover:bg-[#e5eeff]">
          <IoClose size={18} />
        </button>
      </div>
    </div>
  );
}

export default function NotificationCenter({ userId, children }) {
  const navigate = useNavigate();
  const [incomingCount, setIncomingCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const currentNotification = notifications[0];
  const currentNotificationId = currentNotification?.id;

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    let requestInFlight = false;
    const storageKey = `move_seen_friend_request_notifications:${userId}`;
    const seenInMemory = readSeenEvents(storageKey);

    const load = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await api('/friends/requests');
        if (!active) return;
        const incoming = Array.isArray(result.incoming) ? result.incoming : [];
        setIncomingCount(incoming.length);

        const fresh = incoming.filter((request) => !seenInMemory.has(eventKeyFor(request)));
        const liveEventKeys = new Set(incoming.map(eventKeyFor));
        incoming.forEach((request) => seenInMemory.add(eventKeyFor(request)));

        setNotifications((current) => {
          const live = current.filter((notification) => liveEventKeys.has(notification.eventKey));
          const queuedKeys = new Set(live.map((notification) => notification.eventKey));
          const added = fresh
            .filter((request) => !queuedKeys.has(eventKeyFor(request)))
            .map((request) => ({
              id: `friend-request:${eventKeyFor(request)}`,
              eventKey: eventKeyFor(request),
              message: `${request.user?.name ?? 'Someone'} added you`,
              description: 'View your friend requests',
              to: '/friends',
            }));
          return [...live, ...added];
        });

        try {
          localStorage.setItem(storageKey, JSON.stringify([...seenInMemory]));
        } catch (error) {
          console.warn('Failed to save notification history:', error.message);
        }
      } catch (error) {
        if (active) console.warn('MOVE friend notifications:', error.message);
      } finally {
        requestInFlight = false;
      }
    };

    load();
    const interval = window.setInterval(load, 10000);
    window.addEventListener('move-social-change', load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('move-social-change', load);
    };
  }, [userId]);

  useEffect(() => {
    if (!currentNotificationId) return undefined;
    const timeout = window.setTimeout(() => {
      setNotifications((current) => current.filter((notification) => notification.id !== currentNotificationId));
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [currentNotificationId]);

  const dismiss = (notificationId) => {
    setNotifications((current) => current.filter((notification) => notification.id !== notificationId));
  };
  const open = (notification) => {
    dismiss(notification.id);
    navigate(notification.to);
  };

  return (
    <FriendRequestCountContext.Provider value={incomingCount}>
      {children}
      {currentNotification && (
        <ActionableNotificationToast
          notification={currentNotification}
          onOpen={() => open(currentNotification)}
          onDismiss={() => dismiss(currentNotification.id)}
        />
      )}
    </FriendRequestCountContext.Provider>
  );
}
