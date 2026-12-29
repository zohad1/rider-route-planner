import { writeTown } from '../../../packages/route/src/file.ts';
import type { Point } from '../../../packages/route/src/geo.ts';
import { pack } from '../../../packages/route/src/graph.ts';
import { roadsAround, townOf } from '../../../packages/route/src/roads.ts';

const PATIENCE = 50_000;

/** Asks the map server for all roads around a place, and packs them into a small file. */
export async function fetchTown(
  middle: Point,
  km: number,
  server: string,
  get: typeof fetch,
): Promise<Uint8Array | null> {
  const answer = await get(server, {
    method: 'POST',
    headers: { 'user-agent': 'route-planner' },
    body: new URLSearchParams({ data: roadsAround(middle, km * 1000) }),
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (!answer.ok) {
    await answer.body?.cancel();
    throw new Error(`The map server answered ${answer.status}.`);
  }
  const body = (await answer.json()) as { remark?: string };
  // If a question took too long, the answer is only a part of the roads, and says so here.
  if (body.remark) throw new Error('The map server did not finish.');
  const packed = pack(townOf(body));
  return packed.kinds.length ? writeTown(packed) : null;
}
