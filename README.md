# Route Planner for Delivery Riders

[![CI](https://github.com/zohad1/rider-route-planner/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/zohad1/rider-route-planner/actions/workflows/ci.yml)

**Try it: [rider-route-planner.vercel.app](https://rider-route-planner.vercel.app)**

**All your drops. One good order.** Paste the messages of your customers. You get a short way through all of them, on real roads. Once the map is on your phone, it works without internet.

![Twelve deliveries in Islamabad and Rawalpindi, in the best order](docs/images/day.webp)

- **Reads messages as they are.** A name, "0300 1234567", "Rs 2,450", "before 3pm" and a link of Google Maps become a delivery. Lists, Plus Codes and plain addresses work, too.
- **Finds "House 5, Street 12, G-9/1".** The names of streets and areas are in the map on the phone. If the map does not know a street, you move the map until the pin is right.
- **Keeps promises.** If somebody was promised a time, the order changes for it. If it cannot be kept, you read that before you leave, not at the door.
- **One thing at a time.** The next stop is large: go there with Google Maps, call, say that you are on your way, delivered, nobody there. After each stop, the rest is planned again.
- **Counts the money.** At the end you see what you collected and from whom, and who was not at home.
- **Works in a dead spot.** Planning happens on the phone. No map tiles are loaded, because the app draws the roads itself.

![On a phone: the day, changing a stop, and finding a street](docs/images/phone.webp)

## Try it without deliveries

**Try a made-up day** makes a town that does not exist, with 18 deliveries in it. It needs no internet.

## How much road it saves

Many riders always go to the nearest next stop. This table compares that with this program on the real roads of Islamabad and Rawalpindi, with stops at random corners up to 10 kilometres from the middle. Each line is the middle one of ten days, with the smallest and the largest in brackets.

| Stops | Always to the nearest | This program | Less road | Less time |
| --- | --- | --- | --- | --- |
| 15 | 110.1 km | 90.6 km | 16% (1% to 27%) | 13% |
| 30 | 157.0 km | 121.5 km | 22% (10% to 31%) | 17% |
| 45 | 184.2 km | 149.6 km | 23% (11% to 27%) | 17% |
| 60 | 201.7 km | 173.5 km | 19% (13% to 24%) | 14% |

In small made-up towns it saves less: 6% with 15 stops and 18% with 60. **No rider has used it for a real day yet.** [How it works](docs/how-it-works.md) also says what it cannot do.

## Run it

You need Node 22.18 or newer.

```bash
npm install
npm run api      # packs the maps, on port 3004
npm run dev      # the website, on port 5173
```

| Command | What it does |
| --- | --- |
| `npm test` | Tests for reading messages, the ways, the order, the map files and the API |
| `npm run test:e2e` | A whole day in Chrome, on a computer and a phone, also without internet. The map server is a pretended one |
| `npm run measure` | Compares the orders in made-up towns. With a saved answer of a map server as a file, on real roads |

## Deploy

One project on Vercel in the free plan: the website as files, and the API as one function. There are no keys.

| Setting | What it is for |
| --- | --- |
| `MAP_SERVER` | Another server with the Overpass API. The public one is used if it is empty |
| `REQUESTS_PER_MINUTE` | How often one address may ask, 30 if it is empty |

## More

- [How it works, and what it cannot do](docs/how-it-works.md)
- [Architecture](docs/architecture.md) and [decisions](docs/adr)
- [Design notes](docs/design.md)

## License

[MIT](LICENSE). The roads are from [OpenStreetMap](https://www.openstreetmap.org/copyright), under the Open Database License.
