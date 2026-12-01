import { api } from './api';
import { useServerList } from './useServerList';
import { checkReviewAchievement } from './achievements';

export const SURFACES = ['Hard court (acrylic)', 'Indoor wood', 'Synthetic / PU mat', 'Concrete', 'Clay', 'Grass', 'Glass padel court'];
export const MAX_PHOTOS = 3;

export function shrinkImage(file, max = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file?.type?.startsWith('image/')) return reject(new Error('Not an image'));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = URL.createObjectURL(file);
  });
}

export async function saveReview(venueId, { rating, text, surface, photos }) {
  await api(`/locations/${encodeURIComponent(venueId)}/reviews`, {
    method: 'PUT',
    body: { rating, text: text.trim(), surface: surface || null, photos },
  });
  await checkReviewAchievement();
  window.dispatchEvent(new Event('move-data-change'));
  return { ok: true };
}

export async function deleteReview(id) {
  await api(`/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
  window.dispatchEvent(new Event('move-data-change'));
}

export function useReviews(venueId, refreshMs = 10000) {
  const { rows } = useServerList(
    `/locations/${encodeURIComponent(venueId ?? '')}/reviews`,
    Boolean(venueId),
    refreshMs,
  );
  return rows.map((review) => ({ ...review, author: review.user?.name ?? 'MOVE player' }));
}

export function useRating(venueId) {
  const list = useReviews(venueId);
  const count = list.length;
  return { count, avg: count ? list.reduce((n, review) => n + review.rating, 0) / count : 0 };
}

export function surfaceOf(venue, reviews = []) {
  if (venue.surface) return venue.surface;
  const tally = {};
  reviews.forEach((review) => {
    if (review.surface) tally[review.surface] = (tally[review.surface] ?? 0) + 1;
  });
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
