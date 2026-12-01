import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTable, useUser } from '../data/db';
import { api, hostGame, toMatch, updateGame } from '../data/api';
import { SPORTS } from '../data/seed';
import { Page, Card, Btn, Field, inputCls } from '../components/ui';
import ListingImageEditor from '../components/ListingImageEditor';

const today = () => new Date().toISOString().slice(0, 10);

export default function HostPlay() {
  const navigate = useNavigate();
  const user = useUser();
  const { activityId } = useParams();
  const editing = Boolean(activityId);
  const venues = useTable('venues');
  const [organizerId, setOrganizerId] = useState(null);
  const [form, setForm] = useState({ title: '', sport: 'pickleball', venueId: '', date: today(), time: '17:00', level: 'Any', spots: 8, description: '', image: null });
  const [currentVenue, setCurrentVenue] = useState(null);
  const [loading, setLoading] = useState(editing);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((current) => ({ ...current, [k]: e.target.value }));

  useEffect(() => {
    if (!activityId) return undefined;
    let active = true;
    api(`/activities/${encodeURIComponent(activityId)}`).then((activity) => {
      if (!active) return;
      const match = toMatch(activity);
      setOrganizerId(activity.organizerId);
      setCurrentVenue({ id: activity.locationId, name: activity.location.name });
      setForm({
        title: activity.title,
        sport: match.sport,
        venueId: activity.locationId,
        date: match.date,
        time: match.time,
        level: match.level,
        spots: activity.maxParticipants == null ? '' : activity.maxParticipants + 1,
        description: match.description,
        image: match.image,
      });
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [activityId]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const details = { ...form, venueId: form.venueId || venues[0]?.id };
      if (editing) {
        await updateGame(activityId, details);
        navigate(`/open-play/${encodeURIComponent(activityId)}`, { state: { notice: 'Open Play updated successfully.' } });
      } else {
        await hostGame(details);
        navigate('/open-play');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (editing && !loading && !user?.isAdmin && (!user || organizerId !== user.id)) {
    return (
      <Page title="Edit open play">
        <Card>
          <p role="alert" className="mb-4 text-sm font-semibold text-[#ba1a1a]">{error || 'Only the host or an admin can edit this activity.'}</p>
          <Btn to={activityId ? `/open-play/${encodeURIComponent(activityId)}` : '/open-play'}>Back to open play</Btn>
        </Card>
      </Page>
    );
  }

  return (
    <Page title={editing ? 'Edit open play' : 'Host play'} subtitle={editing ? 'Update your open play activity' : 'Set up an open game for other players'}>
      <Card>
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Game title">
              <input required className={inputCls} value={form.title} onChange={set('title')} placeholder="Saturday morning doubles" />
            </Field>
          </div>
          <Field label="Sport">
            <select className={inputCls} value={form.sport} onChange={set('sport')}>
              {SPORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Venue">
            <select className={inputCls} value={form.venueId || venues[0]?.id || ''} onChange={set('venueId')}>
              {[...venues, ...(currentVenue && !venues.some((venue) => venue.id === currentVenue.id) ? [currentVenue] : [])].map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" min={editing ? undefined : today()} required className={inputCls} value={form.date} onChange={set('date')} /></Field>
          <Field label="Start time"><input type="time" required className={inputCls} value={form.time} onChange={set('time')} /></Field>
          <Field label="Skill level">
            <select className={inputCls} value={form.level} onChange={set('level')}>
              {['Any', 'Beginner', 'Intermediate', 'Advanced'].map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Total players (blank for no limit)">
            <input type="number" min="2" max="101" className={inputCls} value={form.spots} onChange={set('spots')} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Description (optional)">
              <textarea rows="3" maxLength="950" className={inputCls} value={form.description} onChange={set('description')} placeholder="Add details players should know" />
            </Field>
          </div>
          <div className="md:col-span-2">
            <ListingImageEditor value={form.image} onChange={(image) => setForm((current) => ({ ...current, image }))} />
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-[#ba1a1a] md:col-span-2">{error}</p>}
          <div className="md:col-span-2"><Btn type="submit" disabled={busy || loading || !(venues.length || form.venueId)}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Post game'}</Btn></div>
        </form>
      </Card>
    </Page>
  );
}
