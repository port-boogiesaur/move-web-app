import { useEffect, useState } from 'react';
import { useTable, useProfile, resetDb } from '../data/db';
import { getProfileFromApi, updateProfileOnApi } from '../data/api';
import { SPORTS } from '../data/seed';
import { useNavigate } from 'react-router-dom';
import { logout } from '../data/auth';
import { ACHIEVEMENTS } from '../data/achievements';
import Chibi from '../components/Chibi';
import { NotificationBadge } from '../components/NotificationCenter';
import { useNotificationCounts } from '../data/notifications';
import { IoLockClosed, IoGlobeOutline } from 'react-icons/io5';
import { Page, Card, Btn, Avatar, Field, Empty, inputCls, fmtDate, fmtTime, SportIcon } from '../components/ui';

export default function Profile() {
  const profile = useProfile();
  const matches = useTable('matches');
  const venues = useTable('venues');
  const [form, setForm] = useState(profile);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { friendRequestCount } = useNotificationCounts();

  useEffect(() => {
    let active = true;
    getProfileFromApi()
      .then((serverProfile) => { if (active) setForm(serverProfile); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, []);

  // shrink the photo to 256x256 so it fits in browser storage
  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
      const size = 256, c = document.createElement('canvas');
      c.width = c.height = size;
      const side = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      updateProfileOnApi({ avatar: c.toDataURL('image/jpeg', 0.85) })
        .catch((requestError) => setError(requestError.message));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  };
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setSaved(false); };
  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateProfileOnApi({
        name: form.name.trim() || 'Player One',
        area: form.area,
        level: form.level,
        sport: form.sport,
      });
      setSaved(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const removePhoto = async () => {
    setError('');
    try {
      await updateProfileOnApi({ avatar: null });
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const myGames = matches.filter((m) => m.joined.includes(profile.name));
  const venueName = (id) => venues.find((v) => v.id === id)?.name ?? 'Venue';

  return (
    <Page
      title="Profile"
      back={false}
      actions={<div className="flex flex-wrap justify-end gap-2"><Btn to="/saved" variant="soft">Saved</Btn><Btn to="/leaderboard" variant="soft">Leaderboard</Btn><Btn to="/friends" variant="soft">Friends <NotificationBadge count={friendRequestCount} label={`${friendRequestCount} pending friend requests`} /></Btn><Btn to="/settings" variant="soft">Settings</Btn></div>}
    >
      <p className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#565e74]">{profile.isPrivate ? <><IoLockClosed /> Private profile</> : <><IoGlobeOutline /> Public profile</>} · change in Settings</p>
      <Card className="mb-4 flex items-center gap-4">
        <Avatar name={profile.name} src={profile.avatar} size={80} />
        <div className="min-w-0">
          <p className="truncate font-bold">
            {profile.name}
            {profile.isAdmin && <span className="ml-2 inline-flex items-center rounded-full bg-[#ffddb8] px-2 py-0.5 align-middle text-[10px] font-extrabold tracking-wider text-[#7a3e00]">ADMIN</span>}
          </p>
          <p className="truncate text-sm text-[#565e74]">{profile.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center rounded-full bg-[#e5eeff] px-4 py-2 text-sm font-bold hover:bg-[#d3e4fe]">
              {profile.avatar ? 'Change photo' : 'Add photo'}
              <input type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
            </label>
            {profile.avatar && <Btn variant="soft" onClick={removePhoto}>Remove</Btn>}
          </div>
        </div>
      </Card>
      <Card>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={save}
        >
          <Field label="Display name"><input className={inputCls} value={form.name} onChange={set('name')} /></Field>
          <Field label="Home area"><input className={inputCls} value={form.area} onChange={set('area')} /></Field>
          <Field label="Main sport">
            <select className={inputCls} value={form.sport} onChange={set('sport')}>
              {SPORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Skill level">
            <select className={inputCls} value={form.level} onChange={set('level')}>
              {['Beginner', 'Intermediate', 'Advanced'].map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <div className="flex items-center gap-3 md:col-span-2">
            <Btn type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Btn>
            {saved && <span className="text-sm font-semibold text-[#006948]">Saved</span>}
          </div>
        </form>
      </Card>

      {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#ba1a1a]">{error}</p>}
      <h2 className="mb-2 mt-6 font-bold">Trophy case · {(profile.achievements ?? []).length}/{ACHIEVEMENTS.length}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const got = (profile.achievements ?? []).includes(a.id);
          return (
            <Card key={a.id} className={`flex items-center gap-3 ${got ? '' : 'opacity-50'}`}>
              <div className={got ? '' : 'grayscale'}><Chibi who={a.who} size={44} wave={false} /></div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{got ? <a.Icon className="inline align-[-2px] text-[#a36700]" /> : <IoLockClosed className="inline align-[-2px]" />} {a.title}</p>
                <p className="text-xs text-[#565e74]">{a.text}</p>
              </div>
            </Card>
          );
        })}
      </div>

      <h2 className="mb-2 mt-6 font-bold">Games I joined</h2>
      {myGames.length === 0 ? (
        <Empty title="You haven't joined a game" action={<Btn to="/open-play">Find open play</Btn>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {myGames.map((m) => (
            <Card key={m.id}>
              <h3 className="font-bold"><SportIcon sport={m.sport} /> {m.title}</h3>
              <p className="text-sm text-[#565e74]">{fmtDate(m.date)}, {fmtTime(m.time)} · {venueName(m.venueId)}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        <Btn variant="danger" onClick={() => { logout(); navigate('/login'); }}>Log out</Btn>
        <Btn variant="soft" onClick={() => { if (window.confirm('Reset all demo data? Your joined games and added data will be cleared.')) { resetDb(); setForm(profile); } }}>
          Reset demo data
        </Btn>
      </div>
    </Page>
  );
}
