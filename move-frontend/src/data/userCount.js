import { useEffect, useState } from 'react';
import { api } from './api';

export function useUserCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () => api('/users/count')
      .then(({ count: total }) => { if (active) setCount(total); })
      .catch((error) => console.error('Failed to fetch user count:', error));
    load();
    window.addEventListener('move-data-change', load);
    return () => {
      active = false;
      window.removeEventListener('move-data-change', load);
    };
  }, []);
  return count;
}
