import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { IoAddCircleOutline, IoBusinessOutline, IoTennisballOutline, IoPeopleOutline, IoTrophyOutline, IoArrowForward, IoHeartOutline, IoStatsChartOutline } from 'react-icons/io5';
import { useActivities } from '../data/activities';
import { useTable } from '../data/db';
import { getTournamentStatus, useTournaments } from '../data/tournaments';
import { useUserCount } from '../data/userCount';
import { Btn, fmtDate, fmtTime, sportOf } from '../components/ui';

const Hero3DModel = lazy(() => import('../components/Hero3DModel'));

const actions = [
  { to: '/host', label: 'Host Play', Icon: IoAddCircleOutline, tint: 'bg-[#dae2fd]' },
  { to: '/players', label: 'Find Players', Icon: IoPeopleOutline, tint: 'bg-[#d3e4fe]' },
  { to: '/tourneys', label: 'Tourneys', Icon: IoTrophyOutline, tint: 'bg-[#ffddb8]' },
  { to: '/saved', label: 'Saved Courts', Icon: IoHeartOutline, tint: 'bg-[#ffdad6]' },
  { to: '/leaderboard', label: 'Leaderboard', Icon: IoStatsChartOutline, tint: 'bg-[#e8def8]' },
];

const quickActions = [
  { to: '/open-play', label: 'Find a Game', Icon: IoTennisballOutline, tint: 'bg-[#85f8c4]' },
  { to: '/book', label: 'Find a Court', Icon: IoBusinessOutline, tint: 'bg-[#d3e4fe]' },
  { to: '/players', label: 'Find Players', Icon: IoPeopleOutline, tint: 'bg-[#dae2fd]' },
  { to: '/tourneys', label: 'Join a Tourney', Icon: IoTrophyOutline, tint: 'bg-[#ffddb8]' },
];

export default function Discover() {
  const venues = useTable('venues');
  const matches = useTable('matches');
  const { activities: openPlays } = useActivities();
  const { tournaments } = useTournaments();
  const players = useUserCount();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const activityAnnouncements = openPlays
    .map((match) => {
      const startsAt = new Date(`${match.date}T${match.time}`);
      const remaining = match.spots == null ? null : match.spots - match.participantCount;
      const sport = sportOf(match.sport);
      return {
        id: `activity-${match.id}`,
        to: `/open-play/${encodeURIComponent(match.id)}`,
        startsAt,
        status: match.status,
        remaining,
        message: remaining == null
          ? `${sport.emoji} ${sport.label} at ${match.venueName ?? 'Venue TBA'} · ${match.participantCount} players joined · ${fmtDate(match.date)}, ${fmtTime(match.time)}`
          : `${sport.emoji} ${sport.label} at ${match.venueName ?? 'Venue TBA'} · Need ${remaining} ${remaining === 1 ? 'player' : 'players'} · ${fmtDate(match.date)}, ${fmtTime(match.time)}`,
      };
    })
    .filter((announcement) =>
      announcement.status === 'CONFIRMED' &&
      Number.isFinite(announcement.startsAt.getTime()) &&
      announcement.startsAt >= now &&
      (announcement.remaining == null || announcement.remaining > 0));

  const tournamentAnnouncements = tournaments
    .filter((tournament) => getTournamentStatus(tournament, now) === 'Registration open')
    .map((tournament) => ({
      id: `tournament-${tournament.id}`,
      to: `/tourneys/${encodeURIComponent(tournament.id)}`,
      startsAt: new Date(`${tournament.date}T00:00:00`),
      message: `🏆 ${tournament.name} · ${fmtDate(tournament.date)} · Registration open`,
    }))
    .filter((announcement) =>
      Number.isFinite(announcement.startsAt.getTime()) && announcement.startsAt >= today);

  const announcements = [...activityAnnouncements, ...tournamentAnnouncements]
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, 8);

  return (
    <div className="relative isolate w-full overflow-hidden">
      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-5 sm:pt-5">
        <section aria-label="Activity and tournament announcements" className="mb-3 flex min-w-0 items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-sm ring-1 ring-[#0b1c30]/5">
          <span className="shrink-0 rounded-full bg-[#d7f5e6] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[#006948]">MOVE updates</span>
          <div
            aria-label="Scroll announcements"
            className="min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth"
            role="region"
            tabIndex={0}
          >
            {announcements.length ? (
              <div className="flex w-max min-w-full gap-2">
                {announcements.map((announcement) => (
                  <Link
                    key={announcement.id}
                    to={announcement.to}
                    className="flex max-w-[75vw] shrink-0 snap-start items-center gap-1.5 rounded-xl bg-[#eff4ff] px-3 py-2 text-sm font-semibold text-[#0b1c30] transition hover:bg-[#e5eeff] sm:max-w-[28rem]"
                  >
                    <span className="min-w-0 truncate">{announcement.message}</span>
                    <IoArrowForward className="shrink-0 text-[#006948]" size={15} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="px-2 py-1 text-sm text-[#565e74]">No upcoming announcements. Check back soon.</p>
            )}
          </div>
        </section>

        <section aria-labelledby="discover-actions-heading" className="mb-4">
          <h2 id="discover-actions-heading" className="mb-2 text-base font-bold">What do you want to do?</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {quickActions.map(({ to, label, Icon, tint }) => (
              <Link
                key={to}
                to={to}
                className="flex min-w-0 items-center gap-2 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-[#0b1c30]/5 transition hover:-translate-y-0.5 hover:shadow-md active:scale-95 sm:gap-2.5 sm:p-3"
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tint}`}><Icon size={19} /></span>
                <span className="min-w-0 break-words text-sm font-bold leading-snug">{label}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="mb-4 grid overflow-hidden rounded-3xl bg-transparent shadow-lg shadow-[#0b1c30]/5 ring-1 ring-[#0b1c30]/5 md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center gap-2.5 bg-white p-5 md:p-6">
            <p className="text-sm font-bold text-[#006948]">Cebu weekend showdown · 40+ matches</p>
            <h1 className="bg-gradient-to-r from-[#0b1c30] via-[#0b1c30] to-[#006948] bg-clip-text text-3xl font-extrabold leading-tight tracking-tight text-transparent md:text-4xl">Open Play Weekend in Cebu</h1>
            <p className="text-sm leading-5 text-[#3d4a42]">Pickleball, padel and basketball runs forming fast across Metro Cebu. Join solo or with a partner.</p>
            <div className="flex flex-wrap gap-2 text-sm font-bold">
              {[[venues.length, 'courts'], [matches.length, 'games'], [players, 'players']].map(([n, l]) => (
                <span key={l} className="rounded-full bg-[#eff4ff] px-3 py-1 text-[#0b1c30]"><span className="text-[#006948]">{n}</span> {l}</span>
              ))}
            </div>
            <div><Btn to="/open-play" className="px-5 py-2.5">Browse Matches <IoArrowForward /></Btn></div>
          </div>
          <div className="relative aspect-[4/3] min-w-0 overflow-hidden rounded-r-[28px] bg-transparent p-3 shadow-[0_8px_20px_rgba(0,105,72,0.22),inset_0_2px_0_rgba(255,255,255,0.45),inset_0_-3px_0_rgba(0,105,72,0.24)] md:aspect-auto md:min-h-[330px]">
            <div className="relative h-full w-full overflow-hidden rounded-[16px] bg-transparent shadow-[inset_0_2px_5px_rgba(0,33,20,0.36),inset_0_1px_0_rgba(255,255,255,0.2)]">
              <div className="absolute inset-0 bg-transparent sm:inset-2">
                <Suspense fallback={null}>
                  <Hero3DModel />
                </Suspense>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {actions.map(({ to, label, Icon, tint }) => (
            <Link key={to} to={to} className="flex items-center gap-2.5 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-[#0b1c30]/5 transition hover:-translate-y-0.5 hover:shadow-md active:scale-95">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tint}`}><Icon size={20} /></span>
              <span className="text-sm font-bold leading-snug">{label}</span>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
