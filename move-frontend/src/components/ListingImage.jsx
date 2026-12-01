const SAMPLE_SPORTS = new Set(['pickleball', 'basketball', 'badminton', 'padel', 'tennis']);

function listingImageSource(image) {
  if (typeof image !== 'string') return null;
  const sampleSport = image.match(/^move-sample:(pickleball|basketball|badminton|padel|tennis)$/)?.[1];
  if (sampleSport && SAMPLE_SPORTS.has(sampleSport)) return `/move-samples/${sampleSport}.svg`;
  return image.startsWith('data:image/jpeg;base64,') || /^https?:\/\//.test(image) ? image : null;
}

export default function ListingImage({ image, alt = '', className = '', fallback = null }) {
  const src = listingImageSource(image);
  if (!src) return fallback;
  return <img src={src} alt={alt} className={className} />;
}
