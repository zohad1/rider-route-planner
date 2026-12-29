import type { Point } from '@rider/route';

/** Where the phone is. The sentence in the error says what to do. */
export function whereAmI(): Promise<Point> {
  return new Promise((done, fail) => {
    if (!('geolocation' in navigator))
      return fail(new Error('This phone does not know its place.'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => done({ lat: coords.latitude, lon: coords.longitude }),
      ({ code }) =>
        fail(
          new Error(
            code === 1
              ? 'The website may not see where you are. Allow it, or choose the place on the map.'
              : 'The phone did not find its place. Go outside, or choose the place on the map.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 20_000 },
    );
  });
}
