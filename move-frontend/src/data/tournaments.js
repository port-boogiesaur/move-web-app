import { api, getToken } from './api';
import { useUser } from './db';
import { useServerList } from './useServerList';

export function useTournaments() {
  const user = useUser();
  const { rows, loading, error } = useServerList('/tournaments');
  const tournaments = rows.map((row) => ({
    id: row.id,
    name: row.name,
    sport: row.activityType.name.toLowerCase(),
    venueId: row.location.id,
    venueName: row.location.name,
    date: row.date.slice(0, 10),
    dateTime: row.date,
    fee: row.entryFee,
    slots: row.slots,
    organizerName: row.organizer.name,
    registered: row.registrations.map((registration) => registration.name),
    registeredByMe: row.registrations.some((registration) => registration.userId === user?.id),
  }));
  return { tournaments, loading, error };
}

export async function createTournament({ name, sport, venueId, date, fee, slots }) {
  if (!getToken()) throw new Error('Log in to create a tournament.');
  const types = await api('/activity-types');
  const activityType = types.find((type) => type.name.toLowerCase() === sport.toLowerCase());
  if (!activityType) throw new Error(`The server doesn't know the sport "${sport}" yet.`);
  await api('/tournaments', {
    method: 'POST',
    body: {
      name,
      activityTypeId: activityType.id,
      locationId: venueId,
      date: new Date(`${date}T00:00:00`).toISOString(),
      entryFee: Number(fee),
      slots: Number(slots),
    },
  });
  window.dispatchEvent(new Event('move-data-change'));
}

export async function toggleTournamentRegistration(tournamentId, registered) {
  await api(`/tournaments/${encodeURIComponent(tournamentId)}/registrations`, {
    method: registered ? 'DELETE' : 'POST',
  });
  window.dispatchEvent(new Event('move-data-change'));
}
