import { useMemo } from 'react';
import { api } from './api';
import { useUser } from './db';
import { useServerList } from './useServerList';
import { checkFavoriteAchievement } from './achievements';

export function useFavorites() {
  const user = useUser();
  const { rows, loading, error } = useServerList('/favorites', Boolean(user));
  const ids = useMemo(() => new Set(rows.map((row) => row.locationId)), [rows]);
  return { ids, has: (id) => ids.has(id), loading, error };
}

export async function toggleFavorite(venueId, save) {
  if (save) {
    await api(`/favorites/${encodeURIComponent(venueId)}`, { method: 'POST' });
    await checkFavoriteAchievement();
  } else {
    await api(`/favorites/${encodeURIComponent(venueId)}`, { method: 'DELETE' });
  }
  window.dispatchEvent(new Event('move-data-change'));
}
