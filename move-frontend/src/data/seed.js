// Starter data for the local database. Venues and games are NOT seeded here: they come from
// the MOVE backend (see api.js).
// Edit freely, then bump DB_VERSION in db.js to re-seed.
export const SPORTS = [
  { key: 'pickleball', label: 'Pickleball', emoji: '🏓' },
  { key: 'basketball', label: 'Basketball', emoji: '🏀' },
  { key: 'badminton', label: 'Badminton', emoji: '🏸' },
  { key: 'tennis', label: 'Tennis', emoji: '🎾' },
  { key: 'padel', label: 'Padel', emoji: '🥎' },
];

export const seed = {
  venues: [],
  matches: [],
  players: [],
};

export const defaultProfile = { name: 'Player One', sport: 'pickleball', level: 'Beginner', area: 'Talisay', isPrivate: false, isAdmin: false };
