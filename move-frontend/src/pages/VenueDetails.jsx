import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { deleteVenue } from '../data/api';
import { useTable, useUser } from '../data/db';
import { useNearby } from '../data/geo';
import Reviews from '../components/Reviews';
import FavButton from '../components/FavButton';
import { RatingBadge } from '../components/Stars';
import ListingImage from '../components/ListingImage';
import { Page, Card, Btn, Empty, peso, fmtDist, fmtDate, fmtTime, sportOf, SportIcon } from '../components/ui';

export default function VenueDetails() {
  const { id } = useParams();
  const routeLocation = useLocation();
  const user = useUser();
  const venues = useTable('venues');
  const matches = useTable('matches');
  const { list: nearby } = useNearby({ withinRadius: false });
  const venue = nearby.find((v) => v.id === id) ?? venues.find((v) => v.id === id);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deletedName, setDeletedName] = useState('');
  const canDelete = Boolean(venue && user && (user.isAdmin || venue.addedBy === user.id));

  const removeVenue = async () => {
    if (!window.confirm(`Delete ${venue.name}?`)) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteVenue(venue.id);
      setDeletedName(venue.name);
    } catch (requestError) {
      setDeleteError(requestError.message);
    } finally {
      setDeleting(false);
    }
  };

  if (deletedName) {
    return (
      <Page title="Court deleted" back={false}>
        <Card>
          <p role="status" className="mb-4 text-sm font-semibold text-[#006948]">{deletedName} was deleted successfully.</p>
          <Btn to="/map">Browse courts</Btn>
        </Card>
      </Page>
    );
  }

  if (!venue) {
    return (
      <Page title="Venue not found">
        <Empty title="We couldn't find that venue" action={<Btn to="/map">Browse venues</Btn>} />
      </Page>
    );
  }

  const upcoming = matches.filter((m) => m.venueId === venue.id);

  return (
    <Page
      title={venue.name}
      subtitle={venue.area}
      actions={(
        <div className="flex flex-wrap justify-end gap-2">
          <FavButton venueId={venue.id} withLabel />
          {canDelete && <Btn to={`/venue/${encodeURIComponent(venue.id)}/edit`} variant="soft">Edit Court</Btn>}
          {canDelete && <Btn variant="danger" disabled={deleting} onClick={removeVenue}>{deleting ? 'Deleting…' : 'Delete court'}</Btn>}
        </div>
      )}
    >
      {deleteError && <p role="alert" className="mb-3 text-sm font-semibold text-[#ba1a1a]">{deleteError}</p>}
      {routeLocation.state?.notice && <p role="status" className="mb-3 text-sm font-semibold text-[#006948]">{routeLocation.state.notice}</p>}
      <Card>
        {venue.image && <ListingImage image={venue.image} alt={`${venue.name} photo`} className="mb-3 max-h-72 w-full rounded-xl object-cover" />}
        <div className="flex items-start justify-between">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">{venue.sports.map((s) => <span key={s} className="inline-flex items-center gap-1.5"><SportIcon sport={s} size={18} /> {sportOf(s).label}</span>)}</p>
          <p className="text-2xl font-extrabold text-[#006948]">{peso(venue.price)}<span className="text-xs font-semibold text-[#565e74]"> / court / hr</span></p>
        </div>
        <div className="mt-2"><RatingBadge venueId={venue.id} /></div>
        <p className="mt-2 text-sm text-[#565e74]">{venue.courts ? `${venue.courts} courts · ` : ''}{fmtDist(venue.distanceKm)} from you</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {venue.amenities.map((a) => <span key={a} className="rounded-full bg-[#dce9ff] px-3 py-1 text-xs font-semibold">{a}</span>)}
        </div>
        <div className="mt-4"><Btn to={`/book/${venue.id}`}>Book court</Btn></div>
      </Card>

      <Reviews venue={venue} />

      <h2 className="mb-2 mt-6 font-bold">Open play here</h2>
      {upcoming.length === 0 ? (
        <Empty title="No games scheduled" action={<Btn to="/host">Host play</Btn>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {upcoming.map((m) => (
            <Card key={m.id}>
              {m.image && <ListingImage image={m.image} alt={`${m.title} photo`} className="mb-3 h-28 w-full rounded-xl object-cover" />}
              <h3 className="font-bold">{m.title}</h3>
              <p className="text-sm text-[#565e74]">{fmtDate(m.date)}, {fmtTime(m.time)} · {m.level}</p>
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}
