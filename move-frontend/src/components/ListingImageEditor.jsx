import { useRef, useState } from 'react';
import ListingImage from './ListingImage';
import { SPORTS } from '../data/seed';

const MAX_SOURCE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_SIZE = 700 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImage(file) {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  if (file.size === 0 || file.size > MAX_SOURCE_SIZE) {
    throw new Error('Choose an image smaller than 10 MB.');
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error('This image could not be opened.');
  } finally {
    URL.revokeObjectURL(url);
  }

  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('This image has invalid dimensions.');
  }

  const initialScale = Math.min(1, 1600 / image.naturalWidth, 1200 / image.naturalHeight);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image compression is not supported in this browser.');

  for (let attempt = 0; attempt < 7; attempt += 1) {
    const scale = initialScale * (0.82 ** attempt);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', Math.max(0.5, 0.84 - attempt * 0.06));
    });
    if (blob && blob.size <= MAX_IMAGE_SIZE) return readAsDataUrl(blob);
  }
  throw new Error('This image could not be compressed to a safe size.');
}

export default function ListingImageEditor({ value, onChange }) {
  const inputRef = useRef(null);
  const [choosingSample, setChoosingSample] = useState(false);
  const [error, setError] = useState('');
  const hasImage = Boolean(value);

  const selectFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      onChange(await compressImage(file));
      setChoosingSample(false);
    } catch (uploadError) {
      setError(uploadError.message);
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs font-bold text-[#3d4a42]">Image</span>
      <div className="flex flex-wrap items-center gap-3">
        <div className="h-20 w-28 overflow-hidden rounded-xl bg-[#e8f0eb] ring-1 ring-[#0b1c30]/10">
          <ListingImage
            image={value}
            alt="Listing preview"
            className="h-full w-full object-cover"
            fallback={<div className="flex h-full items-center justify-center px-2 text-center text-xs text-[#565e74]">No image selected</div>}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded-xl bg-[#e5eeff] px-3 py-2 text-sm font-bold text-[#0b1c30]" onClick={() => inputRef.current?.click()}>
            {hasImage ? 'Replace Image' : 'Upload Photo'}
          </button>
          <button
            type="button"
            className="rounded-xl bg-[#e5eeff] px-3 py-2 text-sm font-bold text-[#0b1c30]"
            aria-expanded={choosingSample}
            onClick={() => setChoosingSample((current) => !current)}
          >
            Choose MOVE Sample
          </button>
          {hasImage && (
            <button type="button" className="rounded-xl px-3 py-2 text-sm font-bold text-[#ba1a1a]" onClick={() => { onChange(null); setError(''); }}>
              Remove Image
            </button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={selectFile}
      />
      {choosingSample && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SPORTS.map((sport) => (
            <button
              type="button"
              key={sport.key}
              className="flex items-center gap-2 rounded-xl border border-[#d6e0d9] bg-white p-2 text-left text-sm font-semibold hover:border-[#006948]"
              onClick={() => { onChange(`move-sample:${sport.key}`); setChoosingSample(false); setError(''); }}
            >
              <ListingImage image={`move-sample:${sport.key}`} alt="" className="h-10 w-14 rounded-lg object-cover" />
              {sport.label}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-[#ba1a1a]">{error}</p>}
    </div>
  );
}
