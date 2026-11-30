import { useEffect, useState } from 'react';
import { api, getToken } from './api';

export function useServerList(path, enabled = true, refreshMs = 10000) {
  const requestKey = `${path}:${getToken() ?? ''}`;
  const [data, setData] = useState({ key: '', rows: [] });
  const [settledKey, setSettledKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!enabled) return () => { active = false; };

    const load = async () => {
      try {
        const result = await api(path);
        if (active) {
          setData({ key: requestKey, rows: result });
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setSettledKey(requestKey);
      }
    };

    load();
    window.addEventListener('move-data-change', load);
    const interval = refreshMs ? window.setInterval(load, refreshMs) : null;
    return () => {
      active = false;
      window.removeEventListener('move-data-change', load);
      if (interval) window.clearInterval(interval);
    };
  }, [path, enabled, refreshMs, requestKey]);

  const current = enabled && settledKey === requestKey;
  return {
    rows: current && data.key === requestKey ? data.rows : [],
    loading: enabled && !current,
    error: current ? error : '',
  };
}
