// Distance from "me" to each venue, and the radius filter.
import { useTable, useSettings, saveSettings } from './db';

export const CITY_CENTERS = {
  'Cebu City': { lat: 10.3157, lng: 123.8854 },
  Mandaue: { lat: 10.3236, lng: 123.9223 },
  'Lapu-Lapu': { lat: 10.3103, lng: 123.9494 },
  Talisay: { lat: 10.2628, lng: 123.8494 },
  Minglanilla: { lat: 10.2447, lng: 123.7961 },
};

const coordinate = (value, min, max) => {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
    (typeof value === 'string' && !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
};

const validPoint = (point) => {
  const lat = coordinate(point?.lat, -90, 90);
  const lng = coordinate(point?.lng, -180, 180);
  return lat === null || lng === null ? null : { lat, lng };
};

export function haversineKm(a, b) {
  const pointA = validPoint(a);
  const pointB = validPoint(b);
  if (!pointA || !pointB) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(pointB.lat - pointA.lat) / 2) ** 2 +
    Math.cos(rad(pointA.lat)) * Math.cos(rad(pointB.lat)) * Math.sin(rad(pointB.lng - pointA.lng) / 2) ** 2;
  const distance = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
  return Number.isFinite(distance) ? distance : null;
}

// Ask the browser for the real position and remember it.
export function locateMe(onError) {
  if (!navigator.geolocation) return onError?.('Your browser does not support location.');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => saveSettings({ myLoc: { lat: coords.latitude, lng: coords.longitude } }),
    () => onError?.('Location is blocked. Allow it in your browser settings and try again.'),
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

// Venues with distanceKm measured from me, nearest first.
export function useNearby({ sport = 'all', withinRadius = true } = {}) {
  const venues = useTable('venues');
  const { city, myLoc, radiusKm } = useSettings();
  const gpsOrigin = validPoint(myLoc);
  const origin = gpsOrigin ?? CITY_CENTERS[city] ?? CITY_CENTERS['Cebu City'];
  const all = venues
    .map((v) => ({ ...v, distanceKm: haversineKm(origin, v) }))
    .filter((v) => sport === 'all' || v.sports.includes(sport))
    .sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY));
  const list = withinRadius ? all.filter((v) => v.distanceKm !== null && v.distanceKm <= radiusKm) : all;
  return { list, total: all.length, origin, radiusKm, usingGps: Boolean(gpsOrigin), city };
}
