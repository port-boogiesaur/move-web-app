import { useMemo } from 'react';
import { api } from './api';
import { useUser } from './db';
import { useServerList } from './useServerList';
import { checkPlayAchievements } from './achievements';

const pad = (n) => String(n).padStart(2, '0');
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parse = (value) => { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day); };
export const todayISO = () => iso(new Date());
export const addDays = (value, amount) => { const date = parse(value); date.setDate(date.getDate() + amount); return iso(date); };
export function weekStart(value = todayISO()) {
  const date = parse(value);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return iso(date);
}
export const fmtWeek = (start) => {
  const format = (value) => parse(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
  return `${format(start)} – ${format(addDays(start, 6))}`;
};

export function usePlays() {
  const user = useUser();
  const { rows } = useServerList('/plays', Boolean(user), 10000);
  return useMemo(() => [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [rows]);
}

export function streakOf(plays) {
  const weeks = new Set(plays.map((play) => weekStart(play.date)));
  const thisWeek = weekStart();
  let currentWeek = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let current = 0;
  while (weeks.has(currentWeek)) { current++; currentWeek = addDays(currentWeek, -7); }
  const sorted = [...weeks].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((week, index) => {
    run = index > 0 && addDays(sorted[index - 1], 7) === week ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return { current, best, playedThisWeek: weeks.has(thisWeek) };
}

export async function logPlay({ sport, date = todayISO(), matchId = null }) {
  if (date > todayISO()) return { ok: false, error: 'You can only log games that already happened.' };
  try {
    await api('/plays', { method: 'POST', body: { sport, date, activityId: matchId } });
    window.dispatchEvent(new Event('move-data-change'));
    const plays = await api('/plays');
    const streak = streakOf(plays);
    await checkPlayAchievements({ total: plays.length, streak: streak.current });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export async function deletePlay(id) {
  await api(`/plays/${encodeURIComponent(id)}`, { method: 'DELETE' });
  window.dispatchEvent(new Event('move-data-change'));
}

export function useLeaderboard({ weekOffset = 0, scope = 'everyone' }) {
  const start = addDays(weekStart(), weekOffset * 7);
  const path = `/plays/leaderboard?weekStart=${encodeURIComponent(start)}&scope=${encodeURIComponent(scope)}`;
  const { rows, loading, error } = useServerList(path, true, 15000);
  const ranked = useMemo(() => {
    const sorted = [...rows].sort((a, b) => b.games - a.games || Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name));
    return sorted.map((entry) => ({
      ...entry,
      rank: sorted.findIndex((candidate) => candidate.games === entry.games) + 1,
    }));
  }, [rows]);
  return { rows: ranked, ws: start, me: ranked.find((entry) => entry.isMe) ?? { rank: 0, games: 0, name: '' }, loading, error };
}
