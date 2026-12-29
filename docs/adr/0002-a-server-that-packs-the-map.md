# 2. A server that packs the map

## The question

The roads come from the Overpass API of OpenStreetMap. Should the phone ask it directly?

## Compared, for 10 km around the middle of Islamabad and Rawalpindi

| Way | Loaded by the phone | Against |
| --- | --- | --- |
| The phone asks directly | 17.7 MB, not compressed | Expensive on a prepaid SIM, and each rider makes work for a server of volunteers |
| Ready files for some cities | 0.65 MB | Only for towns that somebody prepared |
| Our own function asks, packs, and lets the answer be kept for 30 days | 0.65 MB | There is a server to run |

## Decided

Our own function. Places are rounded to two decimals and there are four sizes, so riders of one area get the same answer from the cache, and the public server is asked only once.

Packing took a few hundred milliseconds, the public server a few seconds. The function therefore gets up to 60 seconds.
