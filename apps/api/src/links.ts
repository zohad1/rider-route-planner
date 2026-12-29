import { numbersIn } from '../../../packages/route/src/chat.ts';
import type { Point } from '../../../packages/route/src/geo.ts';

/** Only these are opened, whatever somebody sends, so that nobody can use this server to look around. */
const HOSTS =
  /^(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.|consent\.)?google\.(?:com|(?:com?\.)?[a-z]{2}))$/;
const STEPS = 5;
const PATIENCE = 5000;

const allowed = (text: string | null, base?: string): URL | null => {
  const url = text === null ? null : URL.parse(text, base);
  return url?.protocol === 'https:' && !url.port && !url.username && HOSTS.test(url.hostname)
    ? url
    : null;
};

/** Follows a short link of a map until an address with numbers in it comes. */
export async function openLink(link: string, get: typeof fetch): Promise<Point | null> {
  let url = allowed(link);
  for (let step = 0; url && step < STEPS; step++) {
    // Sometimes the next address is inside of a question about cookies.
    const inside = url.searchParams.get('continue') ?? url.searchParams.get('link');
    const at = numbersIn(url.href) ?? (inside ? numbersIn(inside) : null);
    if (at) return at;
    const answer = await get(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(PATIENCE),
    }).catch(() => null);
    // Only the address counts. The page itself is not read.
    await answer?.body?.cancel();
    url = allowed(answer?.headers.get('location') ?? null, url.href);
  }
  return null;
}
