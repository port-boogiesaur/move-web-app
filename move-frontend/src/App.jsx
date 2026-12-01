import { BrowserRouter, Routes, Route, useInRouterContext } from 'react-router-dom';
import Layout from './components/Layout';
import Discover from './pages/Discover';
import MapView from './pages/MapView';
import NearMe from './pages/NearMe';
import OpenPlay from './pages/OpenPlay';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import BookCourt from './pages/BookCourt';
import HostPlay from './pages/HostPlay';
import FindPlayers from './pages/FindPlayers';
import Tourneys from './pages/Tourneys';
import TournamentDetail from './pages/TournamentDetail';
import VenueDetails from './pages/VenueDetails';
import AddCourt from './pages/AddCourt';
import AddTourney from './pages/AddTourney';
import AddPlayer from './pages/AddPlayer';
import Friends from './pages/Friends';
import Chat from './pages/Chat';
import Saved from './pages/Saved';
import Leaderboard from './pages/Leaderboard';
import NotFound from './pages/NotFound';
import ActivityDetails from './pages/ActivityDetails';
import Auth from './pages/Auth';
import AmbientBackground from './components/AmbientBackground';
import { initDb } from './data/db';
import { dropStaleSession, syncFromApi } from './data/api';

initDb(); // creates the local database on first run
dropStaleSession();
syncFromApi().catch((err) => console.warn('MOVE API:', err.message)); // venues + games come from the server

export default function App() {
  const alreadyInRouter = useInRouterContext(); // true if main.jsx already wraps <BrowserRouter>

  const routes = (
    <Routes>
      <Route path="/login" element={<Auth mode="login" />} />
      <Route path="/signup" element={<Auth mode="signup" />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Discover />} />
        <Route path="/map" element={<MapView />} />
        <Route path="/near-me" element={<NearMe />} />
        <Route path="/open-play" element={<OpenPlay />} />
        <Route path="/open-play/:activityId/edit" element={<HostPlay />} />
        <Route path="/open-play/:activityId" element={<ActivityDetails />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/book" element={<BookCourt />} />
        <Route path="/book/:venueId" element={<BookCourt />} />
        <Route path="/host" element={<HostPlay />} />
        <Route path="/players" element={<FindPlayers />} />
        <Route path="/tourneys" element={<Tourneys />} />
        <Route path="/tourneys/:id" element={<TournamentDetail />} />
        <Route path="/venue/:id" element={<VenueDetails />} />
        <Route path="/venue/:id/edit" element={<AddCourt />} />
        <Route path="/courts/new" element={<AddCourt />} />
        <Route path="/tourneys/new" element={<AddTourney />} />
        <Route path="/players/new" element={<AddPlayer />} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/chat/room/:matchId" element={<Chat />} />
        <Route path="/chat/:playerId" element={<Chat />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );

  return alreadyInRouter
    ? (
      <>
        <AmbientBackground />
        {routes}
      </>
    )
    : (
      <BrowserRouter>
        <AmbientBackground />
        {routes}
      </BrowserRouter>
    );
}
