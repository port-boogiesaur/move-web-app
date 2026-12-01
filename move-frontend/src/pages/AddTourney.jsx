import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTable, useUser } from '../data/db';
import { SPORTS } from '../data/seed';
import { checkTourneyAchievement } from '../data/achievements';
import { createTournament } from '../data/tournaments';
import { Page, Card, Btn, Field, Empty, inputCls } from '../components/ui';

const today = () => new Date().toISOString().slice(0, 10);
const GAME_FORMATS = {
  pickleball: ['Singles', 'Doubles', 'Mixed Doubles'],
  badminton: ['Singles', 'Doubles', 'Mixed Doubles'],
  padel: ['Singles', 'Doubles', 'Mixed Doubles'],
  tennis: ['Singles', 'Doubles', 'Mixed Doubles'],
  basketball: ['3 vs 3', '5 vs 5'],
};

export default function AddTourney() {
  const navigate = useNavigate();
  const venues = useTable('venues');
  const user = useUser();
  const [form, setForm] = useState({
    name: '',
    sport: 'pickleball',
    gameFormat: 'Singles',
    venueId: '',
    date: today(),
    registrationDeadline: '',
    description: '',
    fee: 500,
    slots: 16,
    externalLinkMode: 'na',
    externalRegistrationUrl: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const setSport = (event) => {
    const sport = event.target.value;
    const formats = GAME_FORMATS[sport];
    setForm((current) => ({
      ...current,
      sport,
      gameFormat: formats.includes(current.gameFormat) ? current.gameFormat : formats[0],
    }));
  };

  if (!venues.length) return <Page title="Add tournament"><Empty title="Add a court first" action={<Btn to="/courts/new">Add court</Btn>} /></Page>;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await createTournament({
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        venueId: form.venueId || venues[0].id,
        externalRegistrationUrl: form.externalLinkMode === 'url' ? form.externalRegistrationUrl.trim() : null,
      });
      await checkTourneyAchievement();
      navigate('/tourneys');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page title="Add tournament" subtitle="Set up a tournament for players to register">
      <Card>
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Tournament name"><input required className={inputCls} value={form.name} onChange={set('name')} /></Field>
          </div>
          <Field label="Sport">
            <select className={inputCls} value={form.sport} onChange={setSport}>
              {SPORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Game format">
            <select className={inputCls} value={form.gameFormat} onChange={set('gameFormat')}>
              {GAME_FORMATS[form.sport].map((format) => <option key={format}>{format}</option>)}
            </select>
          </Field>
          <Field label="Venue">
            <select className={inputCls} value={form.venueId || venues[0].id} onChange={set('venueId')}>
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" min={today()} required className={inputCls} value={form.date} onChange={set('date')} /></Field>
          <Field label="Registration deadline (optional)">
            <input type="date" min={today()} className={inputCls} value={form.registrationDeadline} onChange={set('registrationDeadline')} />
          </Field>
          <Field label="Entry fee (₱)"><input type="number" min="0" required className={inputCls} value={form.fee} onChange={set('fee')} /></Field>
          <Field label="Maximum participants or teams"><input type="number" min="2" required className={inputCls} value={form.slots} onChange={set('slots')} /></Field>
          <div className="md:col-span-2">
            <Field label="Tournament description (optional)">
              <textarea rows="3" maxLength="5000" className={inputCls} value={form.description} onChange={set('description')} />
            </Field>
          </div>
          <Field label="External registration">
            <select className={inputCls} value={form.externalLinkMode} onChange={set('externalLinkMode')}>
              <option value="na">N/A — no external registration link</option>
              <option value="url">Provide a registration URL</option>
            </select>
          </Field>
          {form.externalLinkMode === 'url' && (
            <Field label="Registration URL">
              <input
                type="url"
                required
                className={inputCls}
                value={form.externalRegistrationUrl}
                onChange={set('externalRegistrationUrl')}
                placeholder="https://..."
              />
            </Field>
          )}
          <p className="text-sm text-[#565e74] md:col-span-2">Organizer: {user?.name ?? 'Your account'}</p>
          {error && <p role="alert" className="text-sm font-semibold text-[#ba1a1a] md:col-span-2">{error}</p>}
          <div className="md:col-span-2"><Btn type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add tournament'}</Btn></div>
        </form>
      </Card>
    </Page>
  );
}
