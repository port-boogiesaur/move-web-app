import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { addVenue, api, toVenue, updateVenue } from '../data/api';
import { checkCourtAchievements } from '../data/achievements';
import { SPORTS } from '../data/seed';
import { SURFACES } from '../data/reviews';
import { Page, Card, Btn, Field, inputCls, SportIcon } from '../components/ui';
import { useUser } from '../data/db';
import CourtLocationPicker from '../components/CourtLocationPicker';
import CourtLocationSearch from '../components/CourtLocationSearch';
import ListingImageEditor from '../components/ListingImageEditor';

const isValidCoordinate = (value, min, max) => {
  if (value == null || String(value).trim() === '') return false;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= min && coordinate <= max;
};
const normalizedName = (name) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export default function AddCourt() {
  const navigate = useNavigate();
  const user = useUser();
  const { id } = useParams();
  const editing = Boolean(id);
  const [ownerId, setOwnerId] = useState(null);
  const [form, setForm] = useState({ name: '', area: '', price: 300, courts: 2, amenities: '', bookingUrl: '', surface: '', lat: '', lng: '', image: null });
  const [sports, setSports] = useState(['pickleball']);
  const [loading, setLoading] = useState(editing);
  const [geoError, setGeoError] = useState('');
  const [error, setError] = useState('');
  const [locationNotice, setLocationNotice] = useState('');
  const [suggestionForName, setSuggestionForName] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api(`/locations/${encodeURIComponent(id)}`).then((location) => {
      if (!active) return;
      const rates = location.facilityDetails?.rates ?? '';
      setForm({
        name: location.name ?? '',
        area: location.address ?? '',
        price: String(rates).match(/\d+(?:\.\d+)?/)?.[0] ?? '',
        courts: location.courtCount ?? '',
        amenities: location.facilityDetails?.amenities ?? '',
        bookingUrl: location.facilityDetails?.bookingUrl ?? '',
        surface: location.surface ?? '',
        lat: location.latitude ?? '',
        lng: location.longitude ?? '',
        image: toVenue(location, []).image,
      });
      setOwnerId(location.createdById ?? null);
      setSports(location.sports?.length ? location.sports : ['pickleball']);
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);
  const set = (k) => (e) => {
    setForm((current) => ({ ...current, [k]: e.target.value }));
    if (k === 'lat' || k === 'lng') {
      setSuggestionForName('');
      setError('');
    }
  };
  const changeName = (name) => {
    const selectedNameChanged = suggestionForName && normalizedName(name) !== suggestionForName;
    setForm((current) => ({
      ...current,
      name,
      ...(selectedNameChanged ? { area: '', lat: '', lng: '' } : {}),
    }));
    if (selectedNameChanged) {
      setSuggestionForName('');
      setLocationNotice('The court name changed. Choose a matching suggestion or place the pin again.');
    }
    setError('');
  };
  const setLocation = ({ latitude, longitude }) => {
    setForm((current) => ({ ...current, lat: latitude, lng: longitude }));
    setSuggestionForName('');
    setLocationNotice('');
    setError('');
    setGeoError('');
  };
  const selectSuggestion = (suggestion) => {
    setForm((current) => ({
      ...current,
      area: suggestion.address,
      lat: suggestion.latitude,
      lng: suggestion.longitude,
    }));
    setSuggestionForName(normalizedName(form.name));
    setLocationNotice('');
    setError('');
    setGeoError('');
  };
  const toggle = (key) => setSports((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));

  const useMyLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) return setGeoError('Your browser does not support location.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setLocation({ latitude: coords.latitude, longitude: coords.longitude }),
      () => setGeoError('Location is blocked. Allow it in your browser settings.'),
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isValidCoordinate(form.lat, -90, 90) || !isValidCoordinate(form.lng, -180, 180)) {
      setError('Pin the court on the map or enter valid latitude and longitude.');
      return;
    }
    setSaving(true);
    try {
      const details = {
        ...form,
        name: form.name.trim(),
        area: form.area.trim(),
        amenities: form.amenities.split(',').map((amenity) => amenity.trim()).filter(Boolean).join(', '),
        bookingUrl: form.bookingUrl.trim(),
        sports,
      };
      if (editing) {
        await updateVenue(id, details);
        navigate(`/venue/${encodeURIComponent(id)}`, { state: { notice: 'Court details updated successfully.' } });
      } else {
        await addVenue(details);
        await checkCourtAchievements();
        navigate('/book');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const hasValidCoordinates = isValidCoordinate(form.lat, -90, 90) &&
    isValidCoordinate(form.lng, -180, 180);

  if (editing && !loading && !user?.isAdmin && (!user || ownerId !== user.id)) {
    return (
      <Page title="Edit court">
        <Card>
          <p role="alert" className="mb-4 text-sm font-semibold text-[#ba1a1a]">{error || 'Only the court creator or an admin can edit this listing.'}</p>
          <Btn to={`/venue/${encodeURIComponent(id)}`}>Back to court</Btn>
        </Card>
      </Page>
    );
  }

  return (
    <Page title={editing ? 'Edit court' : 'Add court'} subtitle={editing ? 'Update this court listing' : 'List a court so players can find it'}>
      <Card>
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          <CourtLocationSearch query={form.name} onQueryChange={changeName} onSelect={selectSuggestion} />
          <Field label="Area"><input required className={inputCls} value={form.area} onChange={set('area')} placeholder="Ward 2, Minglanilla" /></Field>
          <div className="md:col-span-2">
            <span className="mb-1 block text-xs font-bold text-[#3d4a42]">Sports</span>
            <div className="flex flex-wrap gap-2">
              {SPORTS.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  onClick={() => toggle(s.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${sports.includes(s.key) ? 'bg-[#006948] text-white' : 'bg-[#e5eeff]'}`}
                >
                  <SportIcon sport={s.key} /> {s.label}
                </button>
              ))}
            </div>
          </div>
          <Field label="Price per court / hr (₱)"><input type="number" min="0" required={!editing} className={inputCls} value={form.price} onChange={set('price')} /></Field>
          <Field label="Number of courts"><input type="number" min="1" required={!editing} className={inputCls} value={form.courts} onChange={set('courts')} /></Field>
          <Field label="Court surface (optional)">
            <select className={inputCls} value={form.surface} onChange={set('surface')}>
              <option value="">Not sure</option>
              {SURFACES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Booking link"><input type="url" required={!editing} className={inputCls} value={form.bookingUrl} onChange={set('bookingUrl')} placeholder="https://..." /></Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Amenities (comma separated)"><input className={inputCls} value={form.amenities} onChange={set('amenities')} placeholder="Lighting, Parking" /></Field>
          </div>
          <div className="md:col-span-2">
            <ListingImageEditor value={form.image} onChange={(image) => setForm((current) => ({ ...current, image }))} />
          </div>
          <CourtLocationPicker latitude={form.lat} longitude={form.lng} onSelect={setLocation} />
          {locationNotice && <p role="status" className="text-sm text-[#565e74] md:col-span-2">{locationNotice}</p>}
          <Field label="Latitude"><input type="number" min="-90" max="90" step="any" className={inputCls} value={form.lat} onChange={set('lat')} /></Field>
          <Field label="Longitude"><input type="number" min="-180" max="180" step="any" className={inputCls} value={form.lng} onChange={set('lng')} /></Field>
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <Btn type="button" variant="soft" onClick={useMyLocation}>Use my location for the pin</Btn>
            {geoError && <span role="alert" className="text-sm font-semibold text-[#ba1a1a]">{geoError}</span>}
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-[#ba1a1a] md:col-span-2">{error}</p>}
          {!hasValidCoordinates && (
            <p className="text-sm text-[#565e74] md:col-span-2">
              Choose a location suggestion or place a valid pin on the map before saving this court.
            </p>
          )}
          <div className="md:col-span-2"><Btn type="submit" disabled={!sports.length || saving || loading || !hasValidCoordinates}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add court'}</Btn></div>
        </form>
      </Card>
    </Page>
  );
}
