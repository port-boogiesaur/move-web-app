import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IoAddCircleOutline,
  IoArrowBack,
  IoArrowForward,
  IoHeartOutline,
  IoPeopleOutline,
  IoStatsChartOutline,
  IoTennisballOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { useActivities } from '../data/activities';
import { useFavorites } from '../data/favorites';
import { useNearby } from '../data/geo';
import { useSettings, useTable, useUser } from '../data/db';
import { useSocial } from '../data/social';
import { useReviews } from '../data/reviews';
import { getTournamentStatus, useTournaments } from '../data/tournaments';
import { useUserCount } from '../data/userCount';
import { Btn, fmtDate, fmtDist, fmtTime, sportOf, SportIcon } from '../components/ui';
import ListingImage from '../components/ListingImage';

const Hero3DModel = lazy(() => import('../components/Hero3DModel'));

const actions = [
  { to: '/host', label: 'Host Play', Icon: IoAddCircleOutline, tint: 'bg-[#dae2fd]' },
  { to: '/players', label: 'Find Players', Icon: IoPeopleOutline, tint: 'bg-[#d3e4fe]' },
  { to: '/tourneys', label: 'Tournaments', Icon: IoTrophyOutline, tint: 'bg-[#ffddb8]' },
  { to: '/saved', label: 'Saved Courts', Icon: IoHeartOutline, tint: 'bg-[#ffdad6]' },
  { to: '/leaderboard', label: 'Leaderboard', Icon: IoStatsChartOutline, tint: 'bg-[#e8def8]' },
];

function VenueThumbnail({ venueId, label, sport, image }) {
  const reviews = useReviews(venueId, 0);
  const photo = reviews.find((review) => review.photos?.length)?.photos[0];

  return (
    <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-[#d9f7e8] to-[#dce9ff]">
      {image ? (
        <ListingImage image={image} alt={`${label} photo`} className="h-full w-full object-cover" />
      ) : photo ? (
        <img src={photo} alt={`${label} photo`} className="h-full w-full object-cover" />
      ) : (
        <div role="img" aria-label={`${label} photo unavailable`} className="flex h-full w-full items-center justify-center text-[#006948]">
          <SportIcon sport={sport} size={22} />
        </div>
      )}
    </div>
  );
}

export default function Discover() {
  const matches = useTable('matches');
  const user = useUser();
  const { unit, city } = useSettings();
  const { list: nearbyCourts } = useNearby({ withinRadius: false });
  const courtVenues = nearbyCourts.filter((venue) => venue.type === 'FACILITY');
  const { activities: openPlays, loading: activitiesLoading, error: activitiesError } = useActivities();
  const { tournaments, loading: tournamentsLoading, error: tournamentsError } = useTournaments();
  const { ids: savedCourtIds, loading: favoritesLoading, error: favoritesError } = useFavorites();
  const { friends, loading: friendsLoading, error: friendsError } = useSocial();
  const players = useUserCount();
  const [announcementIndex, setAnnouncementIndex] = useState(0);
  const [announcementHovered, setAnnouncementHovered] = useState(false);
  const touchStartX = useRef(null);
  const suppressSwipeClick = useRef(false);

  useEffect(() => {
    const scrollRoots = [document.documentElement, document.body];
    scrollRoots.forEach((root) => root.classList.add('no-scrollbar'));
    return () => scrollRoots.forEach((root) => root.classList.remove('no-scrollbar'));
  }, []);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const upcomingActivities = openPlays
    .map((activity) => ({
      ...activity,
      startsAt: new Date(`${activity.date}T${activity.time}`),
      remaining: activity.spots == null ? null : activity.spots - activity.participantCount,
    }))
    .filter((activity) =>
      activity.status === 'CONFIRMED' &&
      Number.isFinite(activity.startsAt.getTime()) &&
      activity.startsAt >= now)
    .sort((a, b) => a.startsAt - b.startsAt);

  const happeningNow = upcomingActivities
    .filter((activity) => activity.remaining == null || activity.remaining > 0)
    .slice(0, 6);

  const upcomingTournaments = tournaments
    .map((tournament) => ({
      ...tournament,
      startsAt: new Date(`${tournament.date}T00:00:00`),
      status: getTournamentStatus(tournament, now),
    }))
    .filter((tournament) =>
      Number.isFinite(tournament.startsAt.getTime()) &&
      tournament.startsAt >= today &&
      tournament.status !== 'Completed')
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, 5);

  const announcements = [
    ...happeningNow.map((activity) => {
      const sport = sportOf(activity.sport);
      return {
        id: `activity-${activity.id}`,
        to: `/open-play/${encodeURIComponent(activity.id)}`,
        kind: 'activity',
        sport: activity.sport,
        startsAt: activity.startsAt,
        title: `${sport.label} at ${activity.venueName ?? 'Venue TBA'}`,
        detail: `${activity.remaining == null ? `${activity.participantCount} players joined` : `Need ${activity.remaining} ${activity.remaining === 1 ? 'player' : 'players'}`} · ${fmtDate(activity.date)}, ${fmtTime(activity.time)}`,
      };
    }),
    ...upcomingTournaments
      .filter((tournament) => tournament.status === 'Registration open')
      .map((tournament) => ({
        id: `tournament-${tournament.id}`,
        to: `/tourneys/${encodeURIComponent(tournament.id)}`,
        kind: 'tournament',
        startsAt: tournament.startsAt,
        title: tournament.name,
        detail: `Registration open · ${fmtDate(tournament.date)}`,
      })),
  ]
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, 6);

  const activeAnnouncement = announcements.length
    ? announcements[announcementIndex % announcements.length]
    : null;

  useEffect(() => {
    if (announcements.length < 2 || announcementHovered) return undefined;
    const timeout = window.setTimeout(() => {
      setAnnouncementIndex((index) => (index + 1) % announcements.length);
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [announcementHovered, announcementIndex, announcements.length]);

  const startAnnouncementSwipe = (event) => {
    if (announcements.length > 1 && event.touches.length === 1) {
      touchStartX.current = event.touches[0].clientX;
    }
  };
  const endAnnouncementSwipe = (event) => {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(distance) < 40) return;
    suppressSwipeClick.current = true;
    window.setTimeout(() => { suppressSwipeClick.current = false; }, 400);
    setAnnouncementIndex((index) => distance < 0
      ? (index + 1) % announcements.length
      : (index - 1 + announcements.length) % announcements.length);
  };

  const upcomingUserActivities = user
    ? upcomingActivities.filter((activity) =>
      activity.hostId === user.id || activity.userParticipationStatus === 'ACCEPTED')
    : [];
  const personalMetrics = user ? [
    !favoritesLoading && !favoritesError && {
      label: 'Saved courts',
      value: savedCourtIds.size,
      to: '/saved',
      Icon: IoHeartOutline,
    },
    !tournamentsLoading && !tournamentsError && {
      label: 'Tracked tournaments',
      value: tournaments.filter((tournament) => tournament.trackedByMe).length,
      to: '/tourneys',
      Icon: IoTrophyOutline,
    },
    !friendsLoading && !friendsError && {
      label: 'Friends',
      value: friends.length,
      to: '/friends',
      Icon: IoPeopleOutline,
    },
    !activitiesLoading && !activitiesError && {
      label: 'Upcoming games',
      value: upcomingUserActivities.length,
      to: '/open-play',
      Icon: IoTennisballOutline,
    },
  ].filter(Boolean) : [];
  const personalLoading = favoritesLoading || tournamentsLoading || friendsLoading || activitiesLoading;
  const personalError = favoritesError || tournamentsError || friendsError || activitiesError;

  return (
    <div className="relative isolate w-full overflow-hidden">
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-24 pt-3 sm:px-6 sm:pt-4">
        <section
          aria-label="Live announcements"
          className="mb-3 touch-pan-y overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1c30] to-[#006948] text-white shadow-sm"
          onMouseEnter={() => setAnnouncementHovered(true)}
          onMouseLeave={() => setAnnouncementHovered(false)}
          onTouchStart={startAnnouncementSwipe}
          onTouchEnd={endAnnouncementSwipe}
          onTouchCancel={() => { touchStartX.current = null; }}
          onClickCapture={(event) => {
            if (suppressSwipeClick.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          {activeAnnouncement ? (
            <div className="flex min-h-[72px] items-center gap-2.5 p-3 sm:gap-3 sm:px-4 sm:py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                {activeAnnouncement.kind === 'activity'
                  ? <SportIcon sport={activeAnnouncement.sport} size={20} />
                  : <IoTrophyOutline size={20} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#a8f0cd]">
                  {activeAnnouncement.kind === 'activity' ? 'Open Play' : 'Tournament'}
                </p>
                <h2 className="truncate text-sm font-extrabold sm:text-base">{activeAnnouncement.title}</h2>
                <p className="truncate text-xs text-white/85">{activeAnnouncement.detail}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Link
                  to={activeAnnouncement.to}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#006948] transition hover:bg-[#d7f5e6] sm:px-3"
                >
                  View <IoArrowForward size={13} />
                </Link>
                {announcements.length > 1 && (
                  <div className="flex items-center gap-1" aria-label="Choose announcement">
                    <button
                      type="button"
                      aria-label="Previous announcement"
                      onClick={() => setAnnouncementIndex((index) => (index - 1 + announcements.length) % announcements.length)}
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                    >
                      <IoArrowBack size={11} />
                    </button>
                    {announcements.map((announcement, index) => (
                      <button
                        key={announcement.id}
                        type="button"
                        aria-label={`Show announcement ${index + 1}`}
                        aria-pressed={index === announcementIndex % announcements.length}
                        onClick={() => setAnnouncementIndex(index)}
                        className={`h-1 rounded-full transition-all ${index === announcementIndex % announcements.length ? 'w-4 bg-white' : 'w-1 bg-white/50 hover:bg-white/80'}`}
                      />
                    ))}
                    <button
                      type="button"
                      aria-label="Next announcement"
                      onClick={() => setAnnouncementIndex((index) => (index + 1) % announcements.length)}
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                    >
                      <IoArrowForward size={11} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-16 items-center gap-2.5 p-3 sm:px-4 sm:py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"><IoTrophyOutline size={20} /></span>
              <div className="min-w-0">
                <p className="text-sm font-bold">No live announcements</p>
                <p className="text-xs text-white/80">Open Play and tournament updates will appear here.</p>
              </div>
            </div>
          )}
        </section>

        <section className="mb-4 grid overflow-hidden rounded-3xl bg-transparent shadow-md shadow-[#0b1c30]/5 ring-1 ring-[#0b1c30]/5 md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center gap-2 bg-white p-4 md:p-5">
            <p className="text-sm font-bold text-[#006948]">Cebu weekend open play</p>
            <h1 className="bg-gradient-to-r from-[#0b1c30] via-[#0b1c30] to-[#006948] bg-clip-text text-3xl font-extrabold leading-tight tracking-tight text-transparent md:text-4xl">Open Play Weekend in Cebu</h1>
            <p className="text-sm leading-5 text-[#3d4a42]">Pickleball, padel and basketball runs forming fast across Metro Cebu. Join solo or with a partner.</p>
            <div className="flex flex-wrap gap-2 text-sm font-bold">
              {[[courtVenues.length, 'court venues'], [matches.length, 'games'], [players, 'players']].map(([count, label]) => (
                <span key={label} className="rounded-full bg-[#eff4ff] px-3 py-1 text-[#0b1c30]"><span className="text-[#006948]">{count}</span> {label}</span>
              ))}
            </div>
            <div><Btn to="/open-play" className="px-5 py-2.5">Browse Matches <IoArrowForward /></Btn></div>
          </div>
          <div className="relative aspect-[4/3] min-w-0 overflow-hidden rounded-r-[28px] bg-transparent p-2.5 shadow-[0_8px_20px_rgba(0,105,72,0.22),inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-3px_0_rgba(0,105,72,0.24)] md:aspect-auto md:min-h-[300px]">
            <div className="relative h-full w-full overflow-hidden rounded-[16px] bg-transparent shadow-[inset_0_2px_5px_rgba(0,33,20,0.36),inset_0_1px_0_rgba(255,255,255,0.2)]">
              <div className="absolute inset-0 bg-transparent sm:inset-2">
                <Suspense fallback={null}>
                  <Hero3DModel />
                </Suspense>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#0b1c30]">🔥 Happening Now</h2>
              <p className="text-xs text-[#565e74]">Confirmed games with room for more players</p>
            </div>
            <Link to="/open-play" className="shrink-0 text-sm font-bold text-[#006948] hover:underline">View all <IoArrowForward className="inline" /></Link>
          </div>
          {happeningNow.length ? (
            <div className="-mx-4 flex min-w-0 snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              {happeningNow.map((activity) => {
                const sport = sportOf(activity.sport);
                const participationExists = Boolean(activity.userParticipationStatus);
                const isHost = activity.hostId === user?.id;
                return (
                  <article key={activity.id} className="flex basis-[calc(33.333%_-_0.333rem)] min-w-[220px] snap-start flex-col rounded-2xl bg-white p-3 shadow-sm ring-1 ring-[#0b1c30]/5">
                    {activity.image && <ListingImage image={activity.image} alt={`${activity.title} photo`} className="mb-2 h-16 w-full rounded-lg object-cover" />}
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#006948]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e6f8ee]"><SportIcon sport={activity.sport} size={15} /></span>
                      Open Play · {sport.label}
                    </p>
                    <h3 className="mt-1 truncate text-sm font-bold text-[#0b1c30]" title={activity.title}>{activity.title}</h3>
                    <p className="mt-0.5 truncate text-xs text-[#565e74]" title={activity.venueName ?? 'Venue TBA'}>{activity.venueName ?? 'Venue TBA'}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold text-[#3d4a42]">{fmtDate(activity.date)} · {fmtTime(activity.time)}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#565e74]">
                          {activity.spots == null
                            ? `${activity.participantCount} players joined`
                            : `${activity.participantCount}/${activity.spots} players · ${activity.remaining} ${activity.remaining === 1 ? 'spot' : 'spots'} left`}
                        </p>
                      </div>
                      <Link
                        to={`/open-play/${encodeURIComponent(activity.id)}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#006948] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#00875f]"
                      >
                        {isHost || participationExists ? 'View' : 'Join'} <IoArrowForward size={14} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#565e74] ring-1 ring-[#0b1c30]/5">
              {activitiesLoading ? 'Loading Open Play…' : activitiesError ? 'Open Play is unavailable right now.' : 'No confirmed upcoming games with open spots right now.'}
            </p>
          )}
        </section>

        <div className="mb-4 grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <section className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0b1c30]">📍 Courts Near You</h2>
                <p className="text-xs text-[#565e74]">Closest first · Around {city}</p>
              </div>
              <Link to="/near-me" className="shrink-0 text-sm font-bold text-[#006948] hover:underline">View all <IoArrowForward className="inline" /></Link>
            </div>
            {courtVenues.length ? (
              <div className="grid gap-1.5">
                {courtVenues.slice(0, 3).map((venue) => (
                  <Link
                    key={venue.id}
                    to={`/venue/${encodeURIComponent(venue.id)}`}
                    className="flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl bg-white p-2 shadow-sm ring-1 ring-[#0b1c30]/5 transition hover:shadow-md"
                  >
                    <VenueThumbnail venueId={venue.id} label={venue.name} sport={venue.sports?.[0] ?? 'all'} image={venue.image} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-xs font-bold text-[#0b1c30] sm:text-sm" title={venue.name}>{venue.name}</h3>
                        <span className="shrink-0 rounded-full bg-[#e6f8ee] px-1.5 py-0.5 text-[9px] font-bold text-[#006948]">{fmtDist(venue.distanceKm, unit)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#565e74]" title={venue.area || venue.address}>{venue.area || venue.address || 'Location unavailable'}</p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-[#006948]">
                        {venue.sports?.length ? venue.sports.slice(0, 2).map((sport) => sportOf(sport).label).join(' · ') : 'Sports facility'}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#565e74] ring-1 ring-[#0b1c30]/5">No court locations are available yet.</p>
            )}
          </section>

          <section className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0b1c30]">🏆 Upcoming Tournaments</h2>
                <p className="text-xs text-[#565e74]">Local competitions and registration details</p>
              </div>
              <Link to="/tourneys" className="shrink-0 text-sm font-bold text-[#006948] hover:underline">View all <IoArrowForward className="inline" /></Link>
            </div>
            {upcomingTournaments.length ? (
              <div className="grid gap-1.5">
                {upcomingTournaments.slice(0, 2).map((tournament) => (
                  <Link
                    key={tournament.id}
                    to={`/tourneys/${encodeURIComponent(tournament.id)}`}
                    className="flex min-h-[105px] min-w-0 items-center gap-2 rounded-xl bg-white p-2 shadow-sm ring-1 ring-[#0b1c30]/5 transition hover:shadow-md"
                  >
                    <VenueThumbnail venueId={tournament.venueId} label={tournament.venueName || tournament.name} sport={tournament.sport} />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-xs font-bold text-[#0b1c30] sm:text-sm" title={tournament.name}>{tournament.name}</h3>
                      <p className="truncate text-[10px] font-semibold text-[#006948]">{sportOf(tournament.sport).label} · {tournament.gameFormat}</p>
                      <p className="truncate text-[10px] text-[#565e74]">{fmtDate(tournament.date)} · {tournament.status}</p>
                      {tournament.registrationDeadline && <p className="truncate text-[10px] text-[#565e74]">Deadline {fmtDate(tournament.registrationDeadline)}</p>}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#565e74] ring-1 ring-[#0b1c30]/5">
                {tournamentsLoading ? 'Loading tournaments…' : tournamentsError ? 'Tournaments are unavailable right now.' : 'No upcoming tournaments yet.'}
              </p>
            )}
          </section>
        </div>

        <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
          <section className="min-w-0">
            <div className="mb-2">
              <h2 className="text-lg font-extrabold text-[#0b1c30]">👤 Your MOVE</h2>
              <p className="text-xs text-[#565e74]">A quick look at your activity, MOVE.</p>
            </div>
            {!user ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-3 py-3 shadow-sm ring-1 ring-[#0b1c30]/5">
                <p className="text-sm text-[#565e74]">Log in to see your saved courts, friends, and upcoming games.</p>
                <Link to="/login" className="shrink-0 text-sm font-bold text-[#006948] hover:underline">Log in <IoArrowForward className="inline" /></Link>
              </div>
            ) : personalMetrics.length ? (
              <div className="grid grid-cols-2 divide-x divide-y overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#0b1c30]/5 sm:grid-cols-4 sm:divide-y-0">
                {personalMetrics.map(({ label, value, to, Icon }) => (
                  <Link key={label} to={to} className="flex min-w-0 items-center gap-2 px-2.5 py-2.5 transition hover:bg-[#f7fcf9] sm:px-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eff4ff] text-[#006948]"><Icon size={16} /></span>
                    <span className="min-w-0">
                      <span className="block text-lg font-extrabold leading-tight text-[#0b1c30]">{value}</span>
                      <span className="block truncate text-xs font-semibold text-[#565e74]">{label}</span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white px-3 py-3 text-sm text-[#565e74] shadow-sm ring-1 ring-[#0b1c30]/5">
                {personalLoading ? 'Loading your MOVE activity…' : personalError ? 'Your activity summary is unavailable right now.' : 'Your MOVE activity will appear here.'}
              </p>
            )}
          </section>

          <section className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:mt-[52px] lg:grid-cols-2" aria-label="Discover shortcuts">
            {actions.map(({ to, label, Icon, tint }) => (
              <Link key={to} to={to} className="flex min-w-0 items-center gap-1.5 rounded-xl bg-white p-2 shadow-sm ring-1 ring-[#0b1c30]/5 transition hover:-translate-y-0.5 hover:shadow-md active:scale-95">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tint}`}><Icon size={16} /></span>
                <span className="text-xs font-bold leading-snug sm:text-sm">{label}</span>
              </Link>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
