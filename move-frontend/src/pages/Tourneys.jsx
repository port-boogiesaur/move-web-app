import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toggleTournamentRegistration, useTournaments } from '../data/tournaments';
import { Page, Card, Btn, SportChips, Empty, FriendsJoining, peso, fmtDate, sportOf, SportIcon } from '../components/ui';

export default function Tourneys() {
  const { tournaments, loading, error: loadError } = useTournaments();
  const [sport, setSport] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const list = tournaments
    .filter((t) => sport === 'all' || t.sport === sport)
    .sort((a, b) => a.date.localeCompare(b.date));

  const toggle = async (t) => {
    setBusyId(t.id);
    setError('');
    try {
      await toggleTournamentRegistration(t.id, t.registeredByMe);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <Page title="Tourneys" subtitle="Upcoming tournaments around Cebu" actions={<Btn to="/tourneys/new">Add tournament</Btn>}>
      <SportChips value={sport} onChange={setSport} />
      {(error || loadError) && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{error || loadError}</p>}
      {loading && tournaments.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#565e74]">Loading tournaments…</p>
      ) : list.length === 0 ? (
        <Empty title="No tournaments for this sport" hint="Check back soon." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((t) => {
            const isIn = t.registeredByMe;
            const full = t.registered.length >= t.slots;
            return (
              <Card key={t.id} className="relative">
                <Link
                  to={`/tourneys/${encodeURIComponent(t.id)}`}
                  aria-label={`View ${t.name} tournament details`}
                  className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#006948]"
                />
                <div className="pointer-events-none relative z-10">
                  <p className="text-xs font-bold text-[#006948]"><SportIcon sport={t.sport} /> {sportOf(t.sport).label}</p>
                  <h3 className="mt-1 text-lg font-bold">{t.name}</h3>
                  <p className="text-sm text-[#565e74]">{fmtDate(t.date)} · {t.venueName}</p>
                  <p className="mt-1 text-sm">{peso(t.fee)} entry · {t.registered.length}/{t.slots} registered</p>
                  <FriendsJoining names={t.registered} />
                  <div className="mt-3">
                    {isIn ? (
                      <Btn variant="soft" className="pointer-events-auto relative z-10" disabled={busyId === t.id} onClick={(event) => { event.stopPropagation(); toggle(t); }}>Withdraw</Btn>
                    ) : (
                      <Btn className="pointer-events-auto relative z-10" disabled={full || busyId === t.id} onClick={(event) => { event.stopPropagation(); toggle(t); }}>{busyId === t.id ? 'Saving…' : full ? 'Full' : 'Register'}</Btn>
                    )}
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
