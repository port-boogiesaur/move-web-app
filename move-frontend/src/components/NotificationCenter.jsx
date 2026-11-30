import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IoClose, IoNotifications } from 'react-icons/io5';
import { api } from '../data/api';
import { NotificationCountsContext } from '../data/notifications';

const friendEvent = (request) => {
  const eventKey = `${request.id}:${request.updatedAt ?? request.createdAt ?? ''}`;
  return {
    source: 'friend',
    eventKey,
    id: `notification:${eventKey}`,
    message: `${request.user?.name ?? 'Someone'} added you`,
    description: 'View your friend requests',
    to: '/friends',
  };
};

const joinRequestEvent = (activity, participant) => {
  const eventKey = `open-play:${participant.id}`;
  return {
    source: 'open-play',
    eventKey,
    id: `notification:${eventKey}`,
    message: `${participant.user?.name ?? 'Someone'} wants to join your Open Play`,
    description: 'Review the join request',
    to: `/open-play/${activity.id}`,
  };
};

function readSeenEvents(storageKey) {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : []);
  } catch (error) {
    console.warn('Failed to read notification history:', error.message);
    return new Set();
  }
}

export function NotificationBadge({ count, label, className = '' }) {
  if (!count) return null;
  const ariaLabel = label ?? `${count} pending notifications`;
  return (
    <span aria-label={ariaLabel} className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ba1a1a] px-1.5 text-[11px] font-bold text-white ${className}`}>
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
  const [counts, setCounts] = useState({
    friendRequestCount: 0,
    openPlayRequestCount: 0,
    totalAttentionCount: 0,
  });
  const [notifications, setNotifications] = useState([]);
  const currentNotification = notifications[0];
  const currentNotificationId = currentNotification?.id;

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    let requestInFlight = false;
    const storageKey = `move_seen_notifications:${userId}`;
    const seenInMemory = readSeenEvents(storageKey);
    readSeenEvents(`move_seen_friend_request_notifications:${userId}`)
      .forEach((eventKey) => seenInMemory.add(eventKey));

    const load = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const [friendResult, activityResult] = await Promise.allSettled([
          api('/friends/requests'),
          api('/activities'),
        ]);
        if (!active) return;

        const freshCandidates = [];
        const liveEventKeys = new Set();
        const successfulSources = new Set();

        if (friendResult.status === 'fulfilled' && Array.isArray(friendResult.value?.incoming)) {
          const incoming = friendResult.value.incoming;
          successfulSources.add('friend');
          setCounts((current) => ({
            ...current,
            friendRequestCount: incoming.length,
            totalAttentionCount: incoming.length + current.openPlayRequestCount,
          }));
          incoming.forEach((request) => {
            const event = friendEvent(request);
            liveEventKeys.add(event.eventKey);
            freshCandidates.push(event);
          });
        } else {
          console.warn('MOVE friend notifications:', friendResult.status === 'rejected'
            ? friendResult.reason?.message
            : 'Unexpected friend-request response');
        }

        if (activityResult.status === 'fulfilled' && Array.isArray(activityResult.value)) {
          const hostRequests = activityResult.value.flatMap((activity) => (
            activity.organizerId === userId
              ? (activity.participants ?? [])
                .filter((participant) => participant.status === 'PENDING' && participant.userId !== userId)
                .map((participant) => joinRequestEvent(activity, participant))
              : []
          ));
          successfulSources.add('open-play');
          setCounts((current) => ({
            ...current,
            openPlayRequestCount: hostRequests.length,
            totalAttentionCount: current.friendRequestCount + hostRequests.length,
          }));
          hostRequests.forEach((event) => {
            liveEventKeys.add(event.eventKey);
            freshCandidates.push(event);
          });
        } else {
          console.warn('MOVE Open Play notifications:', activityResult.status === 'rejected'
            ? activityResult.reason?.message
            : 'Unexpected activity response');
        }

        const fresh = freshCandidates.filter((event) => !seenInMemory.has(event.eventKey));
        freshCandidates.forEach((event) => seenInMemory.add(event.eventKey));

        setNotifications((current) => {
          const live = current.filter((notification) => (
            !successfulSources.has(notification.source) || liveEventKeys.has(notification.eventKey)
          ));
          const queuedKeys = new Set(live.map((notification) => notification.eventKey));
          const added = fresh
            .filter((event) => !queuedKeys.has(event.eventKey));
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
    window.addEventListener('move-notification-change', load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('move-social-change', load);
      window.removeEventListener('move-notification-change', load);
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
    <NotificationCountsContext.Provider value={counts}>
      {children}
      {currentNotification && (
        <ActionableNotificationToast
          notification={currentNotification}
          onOpen={() => open(currentNotification)}
          onDismiss={() => dismiss(currentNotification.id)}
        />
      )}
    </NotificationCountsContext.Provider>
  );
}
