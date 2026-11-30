import { createContext, useContext } from 'react';

export const FriendRequestCountContext = createContext(0);

export function useFriendRequestCount() {
  return useContext(FriendRequestCountContext);
}
