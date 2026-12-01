import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, deleteActivity, requestToJoin, toMatch, updateParticipation } from '../data/api';
import { useUser } from '../data/db';
import { Page, Card, Btn, Empty, fmtDate, fmtTime, SportIcon, sportOf } from '../components/ui';
import ListingImage from '../components/ListingImage';

export default function ActivityDetails() {
  const { activityId } = useParams();
  const routeLocation = useLocation();
  const user = useUser();
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deletedTitle, setDeletedTitle] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const row = await api(`/activities/${encodeURIComponent(activityId)}`);
        if (active) {
          setActivity({ raw: row, match: toMatch(row) });
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    window.addEventListener('move-data-change', load);
    const interval = window.setInterval(load, 8000);
    return () => {
      active = false;
      window.removeEventListener('move-data-change', load);
      window.clearInterval(interval);
    };
  }, [activityId]);

  const perform = async (key, action) => {
    setBusy(key);
    setError('');
    try {
      await action();
      const row = await api(`/activities/${encodeURIComponent(activityId)}`);
      setActivity({ raw: row, match: toMatch(row) });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  };

  const removeActivity = async (title) => {
    if (!window.confirm(`Delete "${title}"? Its participants, invitations, booking proof, and game chat will also be removed.`)) return;
    setDeleting(true);
    setError('');
    try {
      await deleteActivity(activityId);
      setDeletedTitle(title);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeleting(false);
    }
  };

  if (deletedTitle) {
    return (
      <Page title="Open play deleted" back={false}>
        <Card>
          <p role="status" className="mb-4 text-sm font-semibold text-[#006948]">"{deletedTitle}" was deleted.</p>
          <Btn to="/open-play">Back to open play</Btn>
        </Card>
      </Page>
    );
  }

  if (loading && !activity) return <Page title="Open play"><p className="py-8 text-center">Loading activity…</p></Page>;
  if (!activity) {
    return <Page title="Open play"><Empty title={error || 'Activity not found'} action={<Btn to="/open-play">Back to open play</Btn>} /></Page>;
  }

  const { raw, match } = activity;
  const isHost = user?.id === raw.organizerId;
  const canDelete = isHost || user?.isAdmin === true;
  const canEdit = canDelete;
  const joined = isHost || match.userParticipationStatus === 'ACCEPTED';
  const spots = raw.maxParticipants == null ? null : raw.maxParticipants + 1;
  const remaining = spots == null ? null : spots - match.participantCount;
  const start = new Date(raw.startTime);

  return (
    <Page title="Open play details" subtitle={raw.status.replaceAll('_', ' ').toLowerCase()}>
      {error && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{error}</p>}
      {routeLocation.state?.notice && <p role="status" className="mb-3 text-sm font-semibold text-[#006948]">{routeLocation.state.notice}</p>}
      <Card>
        {match.image && <ListingImage image={match.image} alt={`${raw.title} photo`} className="mb-3 max-h-80 w-full rounded-xl object-cover" />}
        <p className="text-sm font-bold text-[#006948]"><SportIcon sport={match.sport} /> {sportOf(match.sport).label} · {match.level}</p>
        <h2 className="mt-1 text-2xl font-extrabold">{raw.title}</h2>
        <p className="mt-2 text-sm text-[#565e74]">
          {fmtDate(match.date)}, {fmtTime(match.time)} · Hosted by {raw.organizer.name}
        </p>
        <p className="mt-1 text-sm">
          <Link className="font-semibold text-[#006948] underline" to={`/venue/${raw.locationId}`}>{raw.location.name}</Link>
          {raw.location.address ? ` · ${raw.location.address}` : ''}
        </p>
        {match.description && <p className="mt-3 whitespace-pre-wrap text-sm">{match.description}</p>}
        <p className="mt-3 text-sm font-semibold">
          {match.participantCount} joined{spots == null ? '' : ` · ${remaining} spots remaining`}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {isHost ? (
            <span className="rounded-full bg-[#dce9ff] px-4 py-2 text-sm font-bold">You host this game</span>
          ) : match.userParticipationStatus === 'ACCEPTED' ? (
            <span className="rounded-full bg-[#85f8c4] px-4 py-2 text-sm font-bold">You're in</span>
          ) : match.userParticipationStatus === 'PENDING' ? (
            <span className="rounded-full bg-[#dce9ff] px-4 py-2 text-sm font-bold">Request sent</span>
          ) : match.userParticipationStatus ? (
            <span className="rounded-full bg-[#dce9ff] px-4 py-2 text-sm font-bold">Request {match.userParticipationStatus.toLowerCase()}</span>
          ) : (
            <Btn
              disabled={!user || raw.status !== 'CONFIRMED' || start <= new Date() || remaining !== null && remaining <= 0 || busy === 'join'}
              onClick={() => perform('join', () => requestToJoin(match.id))}
            >
              {busy === 'join' ? 'Sending…' : 'Ask to join'}
            </Btn>
          )}
          {joined && <Btn to={`/chat/room/${match.id}`} variant="soft">Game chat</Btn>}
          {canEdit && <Btn to={`/open-play/${encodeURIComponent(match.id)}/edit`} variant="soft">Edit Open Play</Btn>}
          {canDelete && <Btn variant="danger" disabled={deleting} onClick={() => removeActivity(raw.title)}>{deleting ? 'Deleting…' : 'Delete'}</Btn>}
          <Btn to="/open-play" variant="soft">Back to open play</Btn>
        </div>
      </Card>

      <h2 className="mb-2 mt-6 font-bold">Participants</h2>
      {match.participants.length === 0 ? (
        <Empty title="No participants yet" hint="The host is ready for players to request a spot." />
      ) : (
        <div className="grid gap-2">
          {match.participants.map((participant) => (
            <Card key={participant.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="font-semibold">{participant.name}{participant.userId === raw.organizerId ? ' · Host' : ''}</span>
              <span className="text-sm text-[#565e74]">{participant.status.toLowerCase()}</span>
              {isHost && participant.status === 'PENDING' && (
                <span className="flex gap-2">
                  <Btn disabled={busy === participant.id} onClick={() => perform(participant.id, () => updateParticipation(participant.id, 'ACCEPTED'))}>Accept</Btn>
                  <Btn variant="danger" disabled={busy === participant.id} onClick={() => perform(participant.id, () => updateParticipation(participant.id, 'DECLINED'))}>Decline</Btn>
                </span>
              )}
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}
