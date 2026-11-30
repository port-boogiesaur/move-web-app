import { api, toMatch } from './api';
import { useUser } from './db';
import { useServerList } from './useServerList';

const notifyRooms = () => window.dispatchEvent(new Event('move-data-change'));

export async function sendRoomMessage(activityId, text) {
  const content = text.trim();
  if (!content) return;
  await api(`/activities/${encodeURIComponent(activityId)}/messages`, {
    method: 'POST',
    body: { content },
  });
  notifyRooms();
}

export function useRoomMessages(activityId) {
  const user = useUser();
  const { rows } = useServerList(
    `/activities/${encodeURIComponent(activityId)}/messages`,
    Boolean(activityId && user),
    5000,
  );
  return rows.map((message) => ({
    id: message.id,
    senderId: message.senderId,
    from: message.senderId === user?.id ? 'me' : 'them',
    author: message.sender?.name ?? '',
    text: message.content,
    createdAt: message.createdAt,
    read: true,
  }));
}

export function useRooms() {
  const user = useUser();
  const { rows } = useServerList('/activities/rooms', Boolean(user), 10000);
  return rows.map((row) => ({
    match: toMatch(row.activity),
    last: row.lastMessage ? {
      id: row.lastMessage.id,
      senderId: row.lastMessage.senderId,
      from: row.lastMessage.senderId === user?.id ? 'me' : 'them',
      author: row.lastMessage.sender?.name ?? '',
      text: row.lastMessage.content,
      createdAt: row.lastMessage.createdAt,
    } : null,
    unread: 0,
  }));
}

export const useRoomUnread = () => 0;
