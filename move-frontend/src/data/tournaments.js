import { api, getToken } from './api';
import { useUser } from './db';
import { useServerList } from './useServerList';

const pad = (value) => String(value).padStart(2, '0');
const localDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const dateHasPassed = (value, now) => {
  if (!value) return false;
  const endOfDay = new Date(`${value}T23:59:59.999`);
  return !Number.isNaN(endOfDay.getTime()) && endOfDay < now;
};

export function getTournamentStatus(tournament, now = new Date()) {
  if (dateHasPassed(tournament.date, now)) return 'Completed';
  if (dateHasPassed(tournament.registrationDeadline, now)) return 'Registration closed';
  return 'Registration open';
}

export function useTournaments() {
  const user = useUser();
  const { rows, loading, error } = useServerList('/tournaments');
  const tournaments = rows.map((row) => {
    const tracking = row.registrations ?? [];
    return {
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      sport: row.activityType.name.toLowerCase(),
      gameFormat: row.gameFormat ?? 'Singles',
      venueId: row.location.id,
      venueName: row.location.name,
      date: localDate(row.date),
      registrationDeadline: row.registrationDeadline ? localDate(row.registrationDeadline) : null,
      fee: row.entryFee,
      slots: row.slots,
      organizerName: row.organizer.name,
      externalRegistrationUrl: row.externalRegistrationUrl ?? null,
      trackedPlayers: tracking.map((registration) => registration.name),
      trackingCount: tracking.length,
      trackedByMe: tracking.some((registration) => registration.userId === user?.id),
    };
  });
  return { tournaments, loading, error };
}

export async function createTournament({
  name,
  sport,
  gameFormat,
  venueId,
  date,
  registrationDeadline,
  description,
  fee,
  slots,
  externalRegistrationUrl,
}) {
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
      gameFormat,
      description,
      date: new Date(`${date}T00:00:00`).toISOString(),
      registrationDeadline: registrationDeadline
        ? new Date(`${registrationDeadline}T23:59:59.999`).toISOString()
        : null,
      externalRegistrationUrl: externalRegistrationUrl || null,
      entryFee: Number(fee),
      slots: Number(slots),
    },
  });
  window.dispatchEvent(new Event('move-data-change'));
}

export async function toggleTournamentTracking(tournamentId, tracked) {
  await api(`/tournaments/${encodeURIComponent(tournamentId)}/registrations`, {
    method: tracked ? 'DELETE' : 'POST',
  });
  window.dispatchEvent(new Event('move-data-change'));
}
