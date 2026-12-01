import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { toggleTournamentTracking, useTournaments, getTournamentStatus } from '../data/tournaments';
import { Btn, Card, Empty, Page, SportIcon, fmtDate, peso, sportOf } from '../components/ui';

export default function TournamentDetail() {
  const { id } = useParams();
  const { tournaments, loading, error: loadError } = useTournaments();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tournament = tournaments.find((item) => item.id === id);

  const toggleTracking = async () => {
    setBusy(true);
    setError('');
    try {
      await toggleTournamentTracking(tournament.id, tournament.trackedByMe);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const joinTournament = () => {
    if (!tournament.trackedByMe) {
      setBusy(true);
      setError('');
      toggleTournamentTracking(tournament.id, false)
        .catch((requestError) => setError(requestError.message))
        .finally(() => setBusy(false));
    }
  };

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
          <p className="text-xs font-bold text-[#006948]">
            <SportIcon sport={tournament.sport} /> {sportOf(tournament.sport).label} · {tournament.gameFormat}
          </p>
          {tournament.description && <p className="mt-3 whitespace-pre-wrap text-sm">{tournament.description}</p>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold text-[#565e74]">Date</p>
              <p>{fmtDate(tournament.date)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Registration deadline</p>
              <p>{tournament.registrationDeadline ? fmtDate(tournament.registrationDeadline) : 'No deadline set'}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Registration status</p>
              <p>{getTournamentStatus(tournament)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Location</p>
              <p>{tournament.venueName}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Entry fee</p>
              <p>{peso(tournament.fee)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Maximum participants or teams</p>
              <p>{tournament.slots}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">Organizer</p>
              <p>{tournament.organizerName}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-[#565e74]">In-app tracking</p>
              <p>{tournament.trackingCount} interested in MOVE</p>
            </div>
          </div>

          <section className="mt-5 border-t border-[#e1e4e9] pt-4">
            <h2 className="font-bold">External registration</h2>
            {tournament.externalRegistrationUrl ? (
              getTournamentStatus(tournament) === 'Registration open' ? (
                <a
                  href={tournament.externalRegistrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={joinTournament}
                  className="mt-3 inline-flex items-center justify-center rounded-full bg-[#006948] px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_14px_rgba(0,105,72,0.3)] transition hover:bg-[#00855d] active:scale-95"
                >
                  Join Tournament
                </a>
              ) : (
                <p className="mt-1 break-all text-sm text-[#565e74]">
                  Registration is closed. External link: {tournament.externalRegistrationUrl}
                </p>
              )
            ) : (
              <p className="mt-1 text-sm text-[#565e74]">No external registration link available</p>
            )}
          </section>

          <section className="mt-5 border-t border-[#e1e4e9] pt-4">
            <h2 className="font-bold">Interested in MOVE</h2>
            {tournament.trackedPlayers.length ? (
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm">
                {tournament.trackedPlayers.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-[#565e74]">No one is tracking this tournament yet.</p>
            )}
            <Btn variant={tournament.trackedByMe ? 'soft' : 'primary'} className="mt-4" disabled={busy} onClick={toggleTracking}>
              {busy ? 'Saving…' : tournament.trackedByMe ? 'Remove from My Tournaments' : 'Add to My Tournaments'}
            </Btn>
          </section>
        </Card>
      )}
    </Page>
  );
}
