import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IoChatbubbles, IoCheckmarkCircle } from 'react-icons/io5';
import { getSettings, useUser } from '../data/db';
import { deleteActivity, requestToJoin, updateParticipation } from '../data/api';
import { useActivities } from '../data/activities';
import GameReminder from '../components/GameReminder';
import { setGameReminder } from '../data/reminders';
import { usePlays, logPlay, todayISO, addDays } from '../data/plays';
import { Page, Card, Btn, SportChips, Empty, FriendsJoining, fmtDate, fmtTime, sportOf, SportIcon } from '../components/ui';

export default function OpenPlay() {
  const { activities: matches, loading, error: loadError } = useActivities();
  const user = useUser();
  const plays = usePlays();
  const [sport, setSport] = useState('all');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState({});
  const [busyParticipation, setBusyParticipation] = useState('');
  const [deletingActivity, setDeletingActivity] = useState('');
  const [notice, setNotice] = useState('');

  const list = matches
    .filter((m) => sport === 'all' || m.sport === sport)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));

  // The host accepts or declines join requests on the server.
  const join = async (m) => {
    setBusy(m.id);
    setError({});
    try {
      await requestToJoin(m.id);
      if (getSettings().notifyGames !== false) setGameReminder(m, 60);
    } catch (err) {
      setError({ [m.id]: err.message });
    } finally {
      setBusy(null);
    }
  };

  const decide = async (participationId, status) => {
    setBusyParticipation(participationId);
    setError({});
    try {
      await updateParticipation(participationId, status);
    } catch (requestError) {
      setError({ [participationId]: requestError.message });
    } finally {
      setBusyParticipation('');
    }
  };

  const removeActivity = async (activity) => {
    if (!window.confirm(`Delete "${activity.title}"? Its participants, invitations, booking proof, and game chat will also be removed.`)) return;
    setDeletingActivity(activity.id);
    setError({});
    setNotice('');
    try {
      await deleteActivity(activity.id);
      setNotice(`"${activity.title}" was deleted.`);
    } catch (requestError) {
      setError({ [activity.id]: requestError.message });
    } finally {
      setDeletingActivity('');
    }
  };

  return (
    <Page
      title="Open play"
      subtitle="Join a game or host your own"
      back={false}
      actions={<Btn to="/host">Host play</Btn>}
    >
      <SportChips value={sport} onChange={setSport} />
      {loadError && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{loadError}</p>}
      {notice && <p role="status" className="mb-3 text-sm font-semibold text-[#006948]">{notice}</p>}
      {loading && list.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#565e74]">Loading open play…</p>
      ) : list.length === 0 ? (
        <Empty title="No games yet" hint="Be the first to host one." action={<Btn to="/host">Host play</Btn>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((m) => {
            const isHost = m.hostId === user?.id;
            const canDelete = isHost || user?.isAdmin === true;
            const isIn = isHost || m.userParticipationStatus === 'ACCEPTED';
            const requested = m.userParticipationStatus === 'PENDING';
            const open = m.status === 'CONFIRMED';
            const left = m.spots == null ? null : m.spots - m.participantCount;
            return (
              <Card key={m.id}>
                <p className="text-xs font-bold text-[#006948]"><SportIcon sport={m.sport} /> {sportOf(m.sport).label} · {m.level}</p>
                <h3 className="mt-1 text-lg font-bold"><Link className="hover:underline" to={`/open-play/${m.id}`}>{m.title}</Link></h3>
                <p className="text-sm text-[#565e74]">
                  {fmtDate(m.date)}, {fmtTime(m.time)} · {m.venueName ?? 'Venue TBA'}
                </p>
                <p className="mt-1 text-sm">Hosted by {m.host} · {left === null ? `${m.participantCount} joined` : left > 0 ? `${left} spots left` : 'Full'}</p>
                <FriendsJoining names={m.joined} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {isHost ? (
                    <span className="inline-flex items-center gap-1.5 px-2 text-sm font-bold text-[#006948]"><IoCheckmarkCircle size={18} /> Your game</span>
                  ) : m.userParticipationStatus === 'ACCEPTED' ? (
                    <span className="inline-flex items-center gap-1.5 px-2 text-sm font-bold text-[#006948]"><IoCheckmarkCircle size={18} /> You're in</span>
                  ) : requested ? (
                    <Btn variant="soft" disabled>Request sent</Btn>
                  ) : m.userParticipationStatus === 'DECLINED' ? (
                    <Btn variant="danger" disabled>Request declined</Btn>
                  ) : m.userParticipationStatus === 'REMOVED' ? (
                    <Btn variant="soft" disabled>Participation removed</Btn>
                  ) : !open ? (
                    <Btn variant="soft" disabled>Not accepting requests</Btn>
                  ) : (
                    <Btn disabled={!user || (left !== null && left <= 0) || busy === m.id} onClick={() => join(m)}>{busy === m.id ? 'Sending…' : 'Ask to join'}</Btn>
                  )}
                  {isIn && <Btn to={`/chat/room/${m.id}`} variant="soft"><IoChatbubbles size={16} /> Game chat</Btn>}
                  {isIn && plays.some((p) => p.matchId === m.id) && <span className="inline-flex items-center gap-1.5 px-2 text-sm font-bold text-[#006948]"><IoCheckmarkCircle size={18} /> Checked in</span>}
                  {isIn && !plays.some((p) => p.matchId === m.id) && m.date <= todayISO() && m.date >= addDays(todayISO(), -14) && (
                    <Btn onClick={async () => {
                      const result = await logPlay({ sport: m.sport, date: m.date, matchId: m.id });
                      if (!result.ok) setError({ [m.id]: result.error });
                    }}>Check in</Btn>
                  )}
                  {canDelete && (
                    <Btn variant="danger" disabled={deletingActivity === m.id} onClick={() => removeActivity(m)}>
                      {deletingActivity === m.id ? 'Deleting…' : 'Delete'}
                    </Btn>
                  )}
                </div>
                {error[m.id] && <p role="alert" className="mt-2 text-sm font-semibold text-[#ba1a1a]">{error[m.id]}</p>}
                {isIn && <GameReminder match={m} />}
                {isHost && m.participants.some((participant) => participant.status === 'PENDING') && (
                  <div className="mt-4 border-t border-[#e5eeff] pt-3">
                    <h4 className="mb-2 text-sm font-bold">Join requests</h4>
                    <ul className="space-y-2">
                      {m.participants.filter((participant) => participant.status === 'PENDING').map((participant) => (
                        <li key={participant.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span>{participant.name}</span>
                          <span className="flex gap-2">
                            <Btn disabled={busyParticipation === participant.id} onClick={() => decide(participant.id, 'ACCEPTED')}>Accept</Btn>
                            <Btn variant="danger" disabled={busyParticipation === participant.id} onClick={() => decide(participant.id, 'DECLINED')}>Decline</Btn>
                          </span>
                          {error[participant.id] && <span role="alert" className="w-full text-[#ba1a1a]">{error[participant.id]}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}
