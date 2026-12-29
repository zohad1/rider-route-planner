import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { townFrom } from '@rider/route/example';

/**
 * Answers like a server of OpenStreetMap, with a town that does not exist. So the tests need no
 * internet, and do not make work for a server that others need. `MAP_FILE` is a saved answer.
 */
const { MAP_PORT, MAP_FILE } = process.env;

const answerFor = (question: string): string => {
  if (MAP_FILE) return readFileSync(MAP_FILE, 'utf8');
  const [, lat, lon] = /around:\d+,([-\d.]+),([-\d.]+)/.exec(question) ?? [];
  const { roads, corners, places } = townFrom(1, { lat: Number(lat), lon: Number(lon) }, 7);
  const oneway = { '-1': '-1', '0': 'no', '1': 'yes' } as const;
  return JSON.stringify({
    elements: [
      ...roads.map((road, id) => ({
        type: 'way',
        id,
        nodes: road.nodes,
        tags: { highway: road.kind, name: road.name, oneway: oneway[`${road.oneway}`] },
      })),
      ...[...corners].map(([id, at]) => ({ type: 'node', id, ...at })),
      ...places.map(({ name, at }, i) => ({
        type: 'node',
        id: 1e6 + i,
        ...at,
        tags: { place: 'suburb', name },
      })),
    ],
  });
};

createServer((request, response) => {
  let body = '';
  request.on('data', (part) => {
    body += part;
  });
  request.on('end', () => {
    response.setHeader('content-type', 'application/json');
    response.end(body ? answerFor(decodeURIComponent(body)) : '{}');
  });
}).listen(Number(MAP_PORT));
