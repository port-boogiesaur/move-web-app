import { createContext, useContext } from 'react';

export const NotificationCountsContext = createContext({
  friendRequestCount: 0,
  openPlayRequestCount: 0,
  totalAttentionCount: 0,
});

export function useNotificationCounts() {
  return useContext(NotificationCountsContext);
}
