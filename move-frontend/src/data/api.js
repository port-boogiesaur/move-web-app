// Talks to the MOVE backend (move-backend). Venues and games come from the server and are
// copied into the local tables, so pages keep reading them with useTable() like before.
// Features with backend endpoints use the API; remaining prototypes use local tables.
import { db, getSession, setSession } from './db';

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(/\/$/, '');
const TOKEN_KEY = 'move_db_token';
const listingImageUrl = (image) => (
  typeof image === 'string' && (image.startsWith('/locations/') || image.startsWith('/activities/'))
    ? `${BASE}${image}`
    : image
);

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('move-social-change'));
  window.dispatchEvent(new Event('move-data-change'));
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Can't reach the server. Is move-backend running?");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    // token expired or the server's JWT_SECRET changed: log out
    setToken(null);
    setSession(null);
  }
  if (!res.ok) throw new Error(data.message ?? `Server error (${res.status})`);
  return data;
}

// ---- server rows -> the shapes the pages already use ----
const sportKey = (activityType) => activityType?.name.toLowerCase() ?? 'other';
const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseCoordinate = (value, min, max) => {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
    (typeof value === 'string' && !value.trim())) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= min && coordinate <= max ? coordinate : null;
};

// The backend has no skill level column yet, so it rides in the description.
const LEVEL_PREFIX = 'Skill level: ';
const levelOf = (description) => (description?.startsWith(LEVEL_PREFIX) ? description.slice(LEVEL_PREFIX.length).split('\n')[0] : 'Any');
const descriptionOf = (description) => {
  if (!description?.startsWith(LEVEL_PREFIX)) return description ?? '';
  return description.includes('\n') ? description.slice(description.indexOf('\n') + 1) : '';
};

export function toVenue(location, activities) {
  const details = location.facilityDetails;
  const sports = location.sports?.length
    ? location.sports
    : [...new Set(activities.filter((a) => a.locationId === location.id).map((a) => sportKey(a.activityType)))];
  return {
    id: location.id,
    name: location.name,
    area: location.address,
    description: location.description,
    lat: parseCoordinate(location.latitude, -90, 90),
    lng: parseCoordinate(location.longitude, -180, 180),
    type: location.type,
    sports,
    price: Number(details?.rates?.replace(/[^\d.]/g, '')) || 0,
    courts: location.courtCount ?? null,
    surface: location.surface ?? null,
    amenities: details?.amenities ? details.amenities.split(',').map((a) => a.trim()).filter(Boolean) : [],
    bookingUrl: details?.bookingUrl ?? null,
    contact: details?.contactInfo ?? null,
    addedBy: location.createdById,
    image: listingImageUrl(location.image) ?? null,
  };
}

const listingImagePayload = (image) => (
  typeof image === 'string' &&
  (image.startsWith(`${BASE}/locations/`) || image.startsWith(`${BASE}/activities/`))
    ? undefined
    : image ?? null
);

export function toMatch(activity) {
  const start = new Date(activity.startTime);
  const people = activity.participants ?? [];
  const named = (status) => people.filter((p) => p.status === status).map((p) => p.user.name);
  return {
    id: activity.id,
    title: activity.title,
    sport: sportKey(activity.activityType),
    venueId: activity.locationId,
    venueName: activity.location?.name,
    date: localDate(start),
    time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    level: levelOf(activity.description),
    description: descriptionOf(activity.description),
    image: listingImageUrl(activity.image) ?? null,
    spots: activity.maxParticipants == null ? null : activity.maxParticipants + 1,
    host: activity.organizer.name,
    hostId: activity.organizerId,
    joined: [activity.organizer.name, ...named('ACCEPTED')],
    pending: named('PENDING'),
    participants: people.map((participant) => ({
      id: participant.id,
      userId: participant.userId,
      name: participant.user.name,
      status: participant.status,
    })),
    participantCount: 1 + (activity.acceptedParticipantCount ?? people.filter((participant) => participant.status === 'ACCEPTED').length),
    userParticipationStatus: people.find((participant) => participant.userId === getSession())?.status ?? null,
    status: activity.status,
  };
}

const replaceTable = (name, rows) => {
  localStorage.setItem(`move_db_${name}`, JSON.stringify(rows));
  window.dispatchEvent(new Event('move-db-change'));
};

// Pull venues and games from the server into the local tables.
export async function syncFromApi() {
  const [locations, activities] = await Promise.all([api('/locations'), api('/activities')]);
  replaceTable('venues', locations.map((l) => toVenue(l, activities)));
  replaceTable('matches', activities.filter((a) => !['CANCELLED', 'REJECTED'].includes(a.status)).map(toMatch));
  window.dispatchEvent(new Event('move-data-change'));
}

const refreshLocalSnapshot = () => {
  syncFromApi().catch((error) => console.warn('MOVE API snapshot refresh:', error.message));
  window.dispatchEvent(new Event('move-data-change'));
};

let activityTypes = null;
async function activityTypeId(sport) {
  activityTypes ??= await api('/activity-types');
  const type = activityTypes.find((t) => t.name.toLowerCase() === sport);
  if (!type) throw new Error(`The server doesn't know the sport "${sport}" yet.`);
  return type.id;
}

export async function hostGame({ title, sport, venueId, date, time, level, spots, description, image }) {
  const start = new Date(`${date}T${time}`);
  await api('/activities', {
    method: 'POST',
    body: {
      activityTypeId: await activityTypeId(sport),
      locationId: venueId,
      title,
      description: `${LEVEL_PREFIX}${level}${description?.trim() ? `\n${description.trim()}` : ''}`,
      date: start.toISOString(),
      startTime: start.toISOString(),
      maxParticipants: spots === '' || spots == null ? null : Number(spots) - 1,
      image: listingImagePayload(image),
    },
  });
  refreshLocalSnapshot();
}

export async function updateGame(activityId, { title, sport, venueId, date, time, level, spots, description, image }) {
  const start = new Date(`${date}T${time}`);
  await api(`/activities/${encodeURIComponent(activityId)}`, {
    method: 'PUT',
    body: {
      activityTypeId: await activityTypeId(sport),
      locationId: venueId,
      title,
      description: `${LEVEL_PREFIX}${level}${description?.trim() ? `\n${description.trim()}` : ''}`,
      date: start.toISOString(),
      startTime: start.toISOString(),
      maxParticipants: spots === '' || spots == null ? null : Number(spots) - 1,
      image: listingImagePayload(image),
    },
  });
  refreshLocalSnapshot();
}

export async function requestToJoin(matchId) {
  await api(`/activity-participants/${matchId}/join`, { method: 'POST' });
  refreshLocalSnapshot();
}

export async function leaveActivity(matchId) {
  await api(`/activity-participants/${encodeURIComponent(matchId)}/leave`, { method: 'DELETE' });
  refreshLocalSnapshot();
}

export async function deleteActivity(activityId) {
  await api(`/activities/${encodeURIComponent(activityId)}`, { method: 'DELETE' });
  refreshLocalSnapshot();
}

export async function updateParticipation(participationId, status) {
  await api(`/activity-participants/${encodeURIComponent(participationId)}`, {
    method: 'PATCH',
    body: { status },
  });
  refreshLocalSnapshot();
  window.dispatchEvent(new Event('move-notification-change'));
}

export async function addVenue({ name, area, price, courts, amenities, bookingUrl, surface, lat, lng, sports, image }) {
  const location = await api('/locations', {
    method: 'POST',
    body: {
      name,
      address: area,
      latitude: Number(lat),
      longitude: Number(lng),
      sports,
      courtCount: Number(courts),
      surface,
      bookingUrl,
      rates: `₱${Number(price)}/hour`,
      amenities,
      image: image ?? null,
    },
  });
  refreshLocalSnapshot();
  return location;
}

export async function updateVenue(locationId, { name, area, price, courts, amenities, bookingUrl, surface, lat, lng, sports, image }) {
  const location = await api(`/locations/${encodeURIComponent(locationId)}`, {
    method: 'PUT',
    body: {
      name,
      address: area,
      latitude: Number(lat),
      longitude: Number(lng),
      sports,
      courtCount: courts === '' || courts == null ? null : Number(courts),
      surface,
      bookingUrl,
      rates: price === '' || price == null ? null : `₱${Number(price)}/hour`,
      amenities,
      image: listingImagePayload(image),
    },
  });
  try {
    await syncFromApi();
  } catch (error) {
    console.warn('MOVE court refresh:', error.message);
  }
  return location;
}

export async function deleteVenue(locationId) {
  await api(`/locations/${encodeURIComponent(locationId)}`, { method: 'DELETE' });
  refreshLocalSnapshot();
}

const profileToLocal = (profile) => ({
  ...profile,
  avatar: profile.profilePicture,
  isAdmin: profile.isAdmin === true,
  level: profile.skillLevel ?? 'Beginner',
  sport: profile.sport ?? 'pickleball',
  area: profile.area ?? '',
  bio: profile.bio ?? '',
  achievements: profile.achievements ?? [],
});

export async function getProfileFromApi() {
  const profile = await api('/profile');
  const local = db.users.get(profile.id);
  if (local) db.users.update(profile.id, profileToLocal(profile));
  else {
    const rows = db.users.all();
    localStorage.setItem('move_db_users', JSON.stringify([...rows, profileToLocal(profile)]));
    window.dispatchEvent(new Event('move-db-change'));
  }
  return profileToLocal(profile);
}

export async function updateProfileOnApi(patch) {
  const body = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.avatar !== undefined) body.profilePicture = patch.avatar;
  if (patch.bio !== undefined) body.bio = patch.bio;
  if (patch.level !== undefined) body.skillLevel = patch.level;
  if (patch.area !== undefined) body.area = patch.area;
  if (patch.sport !== undefined) body.sport = patch.sport;
  if (patch.isPrivate !== undefined) body.isPrivate = patch.isPrivate;
  if (patch.achievements !== undefined) body.achievements = patch.achievements;
  const profile = await api('/profile', { method: 'PATCH', body });
  const local = db.users.get(profile.id);
  if (local) db.users.update(profile.id, profileToLocal(profile));
  else {
    const rows = db.users.all();
    localStorage.setItem('move_db_users', JSON.stringify([...rows, profileToLocal(profile)]));
    window.dispatchEvent(new Event('move-db-change'));
  }
  return profileToLocal(profile);
}

// ---- accounts ----
// The server owns the account. A local row with the same id keeps the app-only extras
// (avatar, sport, level, achievements) that the backend doesn't store yet.
function startSession(user, token) {
  setToken(token);
  const mapped = profileToLocal(user);
  const local = db.users.get(user.id);
  if (local) db.users.update(user.id, mapped);
  else {
    const rows = db.users.all();
    localStorage.setItem('move_db_users', JSON.stringify([...rows, { ...mapped, createdAt: new Date().toISOString() }]));
    window.dispatchEvent(new Event('move-db-change'));
  }
  setSession(user.id);
}

export async function apiLogin({ email, password }) {
  const { token, user } = await api('/auth/login', { method: 'POST', body: { email: email.trim().toLowerCase(), password } });
  startSession(user, token);
}

export async function apiSignup({ name, email, password }) {
  await api('/auth/register', { method: 'POST', body: { name: name.trim() || 'Player One', email: email.trim().toLowerCase(), password } });
  await apiLogin({ email, password });
}

// A session left over from the old browser-only accounts has no token: drop it.
export function dropStaleSession() {
  if (getSession() && !getToken()) setSession(null);
}
