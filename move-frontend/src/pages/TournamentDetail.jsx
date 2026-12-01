import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { toggleTournamentRegistration, useTournaments } from '../data/tournaments';
import { Btn, Card, Empty, Page, SportIcon, fmtDate, peso, sportOf } from '../components/ui';

export default function TournamentDetail() {
  const { id } = useParams();
  const { tournaments, loading, error: loadError } = useTournaments();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tournament = tournaments.find((item) => item.id === id);

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      await toggleTournamentRegistration(tournament.id, tournament.registeredByMe);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const dateTime = tournament ? new Date(tournament.dateTime) : null;
  const time = dateTime && !Number.isNaN(dateTime.getTime())
    ? dateTime.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
    : 'Time not available';

  return (
    <Page title={tournament?.name ?? 'Tournament'} subtitle="Tournament details">
      {error && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{error}</p>}
      {loadError && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{loadError}</p>}
      {loading && !tournament ? (
        <p className="py-6 text-center text-sm text-[#565e74]">Loading tournament…</p>
      ) : !tournament ? (
        <Empty
          title={loadError ? 'Tournament could not be loaded' : 'Tournament not found'}
          hint={loadError ? undefined : 'This tournament may have been removed.'}
          action={<Btn to="/tourneys">Back to tournaments</Btn>}
        />
      ) : (
        <Card>
          <p className="text-xs font-bold text-[#006948]"><SportIcon sport={tournament.sport} /> {sportOf(tournament.sport).label}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold text-[#565e74]">Date and time</p>
              <p>{fmtDate(tournament.date)} · {time}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Venue</p>
              <p>{tournament.venueName}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Entry fee</p>
              <p>{peso(tournament.fee)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Registered</p>
              <p>{tournament.registered.length}/{tournament.slots} players</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Organizer</p>
              <p>{tournament.organizerName}</p>
            </div>
          </div>

          <section className="mt-5 border-t border-[#e1e4e9] pt-4">
            <h2 className="font-bold">Registered players</h2>
            {tournament.registered.length ? (
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm">
                {tournament.registered.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-[#565e74]">No players have registered yet.</p>
            )}
          </section>

          <div className="mt-5">
            {tournament.registeredByMe ? (
              <Btn variant="soft" disabled={busy} onClick={toggle}>{busy ? 'Saving…' : 'Withdraw'}</Btn>
            ) : (
              <Btn disabled={busy || tournament.registered.length >= tournament.slots} onClick={toggle}>
                {busy ? 'Saving…' : tournament.registered.length >= tournament.slots ? 'Full' : 'Register'}
              </Btn>
            )}
          </div>
        </Card>
      )}
    </Page>
  );
}
