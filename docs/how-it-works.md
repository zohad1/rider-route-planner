# How it works

## From messages to deliveries

An empty line, a new message of WhatsApp or a new number in a list begins the next delivery. In each one the program looks for a place, a phone number, an amount and a time, and takes them out. What is left is the name.

- A place can be a link with numbers in it, two numbers, a Plus Code, or a short link. Short links say nothing by themselves, so the server follows them.
- "Rs 1,150" is looked for before "8 Rs". So the 8 in "I-8, Rs 1,150" is not money.
- "Before 3" is in the afternoon, because nobody delivers at 3 in the night.

The page shows what it found before anything is added.

## The map

The server asks OpenStreetMap for all roads around the deliveries that a motorbike may use. For 10 kilometres around the middle of Islamabad and Rawalpindi, that is 30,183 roads and an answer of 17.7 MB. The server packs it: corners become small steps from one to the next, and each name is there once. The phone loads 0.65 MB, once.

## Ways

Each kind of road has a speed for a motorbike in a city, from 45 km/h on large roads to 11 km/h on driveways. Dijkstra's method finds the quickest way from each stop to all others. To make this quick on a phone, corners without a crossing are joined into one piece first. One-way roads are respected, and that is why the way from A to B can be longer than from B to A.

## The order

1. Begin with "always to the nearest".
2. Move one to three stops to another position, or turn a part of the way around, as long as this makes it better.
3. Cut the order at a few random points and put it together in another way, and improve it again. Keep it if it is better. The app does this for 1.2 seconds.

If somebody was promised a time, a minute late counts as much as twenty minutes on the road. When the day changes, the search begins with the order from before, so the list does not jump around.

The method is called iterated local search. It cannot prove that there is no shorter way. For 25 tasks with 11 stops we tried all orders, and it had found the best one each time.

## Streets by name

"House 5, Street 12, G-9/1" has a street that exists in every sector of the city. The program looks for the area first and then for the nearest street with this name. As the map does not say which sector a street belongs to, it answers "Street 12, near G-9/2" and shows it, and the rider decides.

## How well it works

Ten days for each line, the middle one, and the smallest and largest in brackets. "Nearest" is a rider who always goes to the nearest next stop. The computer is a laptop. A phone needs several times as long.

On the real roads of Islamabad and Rawalpindi, stops at random corners of residential streets:

| Stops | Nearest | This program | Less road | Less time | Finding all ways | Finding the order |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | 110.1 km | 90.6 km | 16% (1% to 27%) | 13% (4% to 20%) | 151 ms | 10 ms |
| 30 | 157.0 km | 121.5 km | 22% (10% to 31%) | 17% (7% to 22%) | 279 ms | 41 ms |
| 45 | 184.2 km | 149.6 km | 23% (11% to 27%) | 17% (7% to 21%) | 403 ms | 99 ms |
| 60 | 201.7 km | 173.5 km | 19% (13% to 24%) | 14% (11% to 18%) | 576 ms | 160 ms |

In made-up towns, which are smaller and have straight streets:

| Stops | Nearest | This program | Less road | Less time |
| --- | --- | --- | --- | --- |
| 15 | 39.5 km | 36.7 km | 6% (0% to 11%) | 6% (0% to 8%) |
| 30 | 55.8 km | 47.4 km | 15% (2% to 20%) | 12% (3% to 17%) |
| 45 | 68.1 km | 56.1 km | 17% (10% to 26%) | 13% (5% to 19%) |
| 60 | 76.5 km | 63.8 km | 18% (12% to 20%) | 13% (9% to 14%) |

A good rider who knows the town does better than "nearest". How much is left to save then, we have not measured.

## What it cannot do

- **No rider has used it for a real day yet**, and no real short link of Google Maps was opened in our tests. They were only pretended.
- It does not know about traffic, closed roads, gates of housing societies, or roads that are missing on OpenStreetMap.
- The times are from fixed speeds. They were not compared with real rides.
- It does not read house numbers. It leads to the street, not to the door.
- It does not speak turns. For that, "Go there" opens Google Maps, which needs internet or a map that was loaded there.
- All deliveries have to be within about 15 kilometres of their middle.
- A day begins now. If you paste the deliveries on the evening before, a promise for 3 o'clock looks broken until midnight.
- There is one rider and one day. It does not share parcels between riders.
- The public map server is run by volunteers and is sometimes busy. The page then says so, and a second try usually helps.
