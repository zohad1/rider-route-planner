import { useEffect, useSyncExternalStore } from 'react';
import AddPage from './features/add/AddPage.tsx';
import DayPage from './features/day/DayPage.tsx';
import { useDay } from './features/day/useDay.ts';
import PlacePage from './features/place/PlacePage.tsx';

const listen = (change: () => void) => {
  addEventListener('hashchange', change);
  return () => removeEventListener('hashchange', change);
};

/** Addresses are `#/`, `#/add`, and `#/place/<stop>`, or `#/place/start` for the beginning. */
export default function App() {
  const route = useSyncExternalStore(listen, () => location.hash);
  const [, page, id] = route.split('/');
  const days = useDay();
  const { day, town } = days;
  // A new page begins at the top.
  useEffect(() => {
    if (route !== undefined) scrollTo(0, 0);
  }, [route]);
  if (day === undefined) return null;
  if (!day?.stops.length || page === 'add') return <AddPage days={days} />;
  if (page === 'place' && id && town) return <PlacePage days={days} town={town} id={id} />;
  return <DayPage days={days} />;
}
