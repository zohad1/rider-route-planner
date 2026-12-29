# Architecture

```mermaid
flowchart LR
  chat[Copied messages] -->|readChat| stops[Stops]
  stops -->|short links| links[API: places]
  osm[(OpenStreetMap)] --> towns[API: towns]
  towns -->|packed roads, once| store[(IndexedDB)]
  store --> worker[Planner, in a worker]
  stops --> worker
  worker -->|order, times, line| day[Day and map]
  store -->|Finder| place[Finding a street]
```

| Folder | What is in it |
| --- | --- |
| `packages/route` | The engine. It knows nothing about a browser, and has no dependencies |
| `apps/api` | Packs maps and follows short links. It keeps nothing |
| `apps/web` | The website. `features` has one folder for each page, `lib` has storage, the worker and the wording |
| `api/index.ts` | The same API as one function for Vercel |
| `lab` | Measurements |
| `docs/adr` | Decisions, with what they were compared with |

## The engine

| File | Task |
| --- | --- |
| `chat.ts`, `pluscode.ts` | Deliveries out of messages |
| `roads.ts` | The question for the map server, and reading its answer |
| `graph.ts` | Packs a town into flat lists of numbers, and finds ways in it |
| `file.ts` | The town as a small file |
| `order.ts` | A good order of the stops |
| `find.ts` | Streets and areas by their names |
| `example.ts` | Makes up towns and messages for the tests, the measurements and the example |

## The API

| Address | Answer |
| --- | --- |
| `GET /api/towns/33.65/73.06/10` | The packed roads up to 10 km around this place. Sizes are 4, 7, 10 and 15. Places have two decimals, so that riders in one area share an answer, which is kept for 30 days |
| `POST /api/places` | Up to 40 short links of Google Maps, and where they lead |
| `GET /api/health` | Whether it runs |

It opens only addresses of Google Maps, at most five steps deep. So nobody can use it to reach other servers.

## Rules

- A day is saved after each change. If the phone goes off, nothing is lost.
- Names, phone numbers, addresses and money never leave the phone, except when the rider opens a chat or a call.
- What the phone sends: short links, and the middle of the deliveries, rounded to about a kilometre.
- The service worker keeps the app itself, so it opens without internet.
