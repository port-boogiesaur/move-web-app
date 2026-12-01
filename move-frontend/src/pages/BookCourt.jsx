import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTable, useUser } from '../data/db';
import { useNearby } from '../data/geo';
import { Page, Card, Btn, Field, Empty, VenueCard, inputCls, peso } from '../components/ui';
import { LEADS, addBookingReminder } from '../data/reminders';
import { todayISO } from '../data/plays';

export default function BookCourt() {
  const { venueId } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const storedVenues = useTable('venues');
  const { list: nearbyVenues } = useNearby({ withinRadius: false });
  const venueDistances = new Map(nearbyVenues.map((court) => [court.id, court.distanceKm]));
  const venues = storedVenues.map((court) => ({ ...court, distanceKm: venueDistances.get(court.id) }));
  const [picked, setPicked] = useState(venueId ?? '');
  const [rem, setRem] = useState({ date: todayISO(), time: '18:00', leadMin: 60 });
  const [remSaved, setRemSaved] = useState(false);

  const venue = venues.find((v) => v.id === (venueId || picked)) ?? venues[0];
  const myVenues = venues.filter((v) => v.addedBy === user?.id);
  const availableVenues = venues.filter((v) => v.addedBy !== user?.id);

  return (
    <Page
      title="Book a Court"
      subtitle="Browse courts, book directly, and manage courts you added"
      actions={<Btn to="/courts/new" className="shrink-0 whitespace-nowrap px-3 py-2.5 text-xs sm:text-sm">+ Add Court</Btn>}
    >
      <section>
        <h2 className="mb-2 text-xl font-bold">Available Courts</h2>
        {availableVenues.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {availableVenues.map((court) => <VenueCard key={court.id} venue={court} />)}
          </div>
        ) : (
          <Empty title="No other courts are available yet" hint="Add a court or check back later." action={<Btn to="/courts/new">+ Add Court</Btn>} />
        )}
      </section>

      <section className="mt-6 border-t border-[#e1e4e9] pt-5">
        <h2 className="mb-2 text-xl font-bold">Courts You Added</h2>
        {myVenues.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {myVenues.map((court) => <VenueCard key={court.id} venue={court} />)}
          </div>
        ) : (
          <Empty title="You haven't added any courts yet" hint="Courts you create will appear here." action={<Btn to="/courts/new">+ Add Court</Btn>} />
        )}
      </section>

      {venue && (
        <section className="mt-6 border-t border-[#e1e4e9] pt-5">
          <h2 className="mb-2 text-xl font-bold">Book a court</h2>
          <Card>
            <Field label="Venue">
              <select
                className={inputCls}
                value={venue.id}
                onChange={(event) => {
                  setPicked(event.target.value);
                  if (venueId) navigate(`/book/${event.target.value}`, { replace: true });
                }}
              >
                {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </Field>

            <div className="mt-4 rounded-xl bg-[#eff4ff] p-3">
              <p className="font-bold">{venue.name}</p>
              <p className="text-sm text-[#565e74]">{venue.area} · {peso(venue.price)} per court / hr</p>
              {venue.bookingUrl && <p className="mt-2 break-all text-sm text-[#006948]">{venue.bookingUrl}</p>}
            </div>

            <div className="mt-4">
              {venue.bookingUrl ? (
                <a
                  href={venue.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-full bg-[#006948] px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_14px_rgba(0,105,72,0.3)] transition hover:bg-[#00855d] active:scale-95"
                >
                  Book now
                </a>
              ) : (
                <p className="text-sm font-semibold text-[#565e74]">This venue has no booking link yet.</p>
              )}
            </div>
          </Card>

          <Card className="mt-4">
            <h2 className="font-bold">Booked a court? Set a reminder</h2>
            <p className="mb-3 text-sm text-[#565e74]">We can't see bookings made on the venue's site, so tell us when you're playing.</p>
            <form
              className="grid items-end gap-3 sm:grid-cols-4"
              onSubmit={(event) => { event.preventDefault(); addBookingReminder({ title: `Court at ${venue.name}`, ...rem }); setRemSaved(true); }}
            >
              <Field label="Date"><input type="date" min={todayISO()} required className={inputCls} value={rem.date} onChange={(event) => { setRem({ ...rem, date: event.target.value }); setRemSaved(false); }} /></Field>
              <Field label="Time"><input type="time" required className={inputCls} value={rem.time} onChange={(event) => { setRem({ ...rem, time: event.target.value }); setRemSaved(false); }} /></Field>
              <Field label="Remind me">
                <select className={inputCls} value={rem.leadMin} onChange={(event) => setRem({ ...rem, leadMin: Number(event.target.value) })}>
                  {LEADS.map((lead) => <option key={lead.min} value={lead.min}>{lead.label}</option>)}
                </select>
              </Field>
              <Btn type="submit">Set reminder</Btn>
            </form>
            {remSaved && <p className="mt-2 text-sm font-semibold text-[#006948]">Reminder set. Manage it under <Link className="underline" to="/saved">Saved</Link>.</p>}
          </Card>
        </section>
      )}
    </Page>
  );
}
