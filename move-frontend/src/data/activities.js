import { toMatch } from './api';
import { useServerList } from './useServerList';

export function useActivities() {
  const { rows, loading, error } = useServerList('/activities', true, 8000);
  return { activities: rows.map(toMatch).filter((activity) => !['CANCELLED', 'REJECTED'].includes(activity.status)), loading, error };
}
