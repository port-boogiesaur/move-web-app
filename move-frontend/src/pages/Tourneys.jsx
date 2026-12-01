import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getTournamentStatus, toggleTournamentTracking, useTournaments } from '../data/tournaments';
import { Page, Card, Btn, SportChips, Empty, peso, fmtDate, sportOf, SportIcon } from '../components/ui';

export default function Tourneys() {
  const { tournaments, loading, error: loadError } = useTournaments();
  const [sport, setSport] = useState('all');
  const [view, setView] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const list = tournaments
    .filter((t) => view === 'all' || t.trackedByMe)
    .filter((t) => sport === 'all' || t.sport === sport)
    .sort((a, b) => a.date.localeCompare(b.date));

  const toggleTracking = async (t) => {
    setBusyId(t.id);
    setError('');
    try {
      await toggleTournamentTracking(t.id, t.trackedByMe);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <Page title="Tourneys" subtitle="Tournaments around Cebu" actions={<Btn to="/tourneys/new">Add tournament</Btn>}>
      <div className="mb-3 flex gap-2" role="group" aria-label="Tournament list">
        {[
          { key: 'all', label: 'All tournaments' },
          { key: 'mine', label: 'My Tournaments' },
        ].map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={view === option.key}
            onClick={() => setView(option.key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${view === option.key ? 'bg-[#006948] text-white shadow-sm' : 'bg-white text-[#0b1c30] shadow-sm ring-1 ring-[#0b1c30]/5 hover:bg-[#e5eeff]'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <SportChips value={sport} onChange={setSport} />
      {(error || loadError) && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{error || loadError}</p>}
      {loading && tournaments.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#565e74]">Loading tournaments…</p>
      ) : list.length === 0 ? (
        <Empty
          title={view === 'mine' ? 'No tracked tournaments yet' : 'No tournaments for this sport'}
          hint={view === 'mine' ? 'Track a tournament to keep it in My Tournaments.' : 'Check back soon.'}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((t) => {
            const status = getTournamentStatus(t);
            return (
              <Card key={t.id} className="relative">
                <Link
                  to={`/tourneys/${encodeURIComponent(t.id)}`}
                  aria-label={`View ${t.name} tournament details`}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#006948]"
                />
                <div className="pointer-events-none relative z-10">
                  <p className="text-xs font-bold text-[#006948]"><SportIcon sport={t.sport} /> {sportOf(t.sport).label} · {t.gameFormat}</p>
                  <h3 className="mt-1 text-lg font-bold">{t.name}</h3>
                  <p className="text-sm text-[#565e74]">{fmtDate(t.date)} · {t.venueName}</p>
                  <p className="mt-1 text-sm">{peso(t.fee)} entry · {t.trackingCount} interested in MOVE · max {t.slots} participants/teams</p>
                  <p className="mt-1 text-xs font-semibold text-[#565e74]">{status}</p>
                  <div className="mt-3">
                    <Btn
                      variant={t.trackedByMe ? 'soft' : 'primary'}
                      className="pointer-events-auto relative z-10"
                      disabled={busyId === t.id}
                      onClick={(event) => { event.stopPropagation(); toggleTracking(t); }}
                    >
                      {busyId === t.id ? 'Saving…' : t.trackedByMe ? 'Remove tracking' : 'Track in MOVE'}
                    </Btn>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}
