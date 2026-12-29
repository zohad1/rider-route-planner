# 1. Find the ways on the phone

## The question

A day with 40 stops needs about 1,600 ways between them. Who finds them?

## Compared

| Way | For | Against |
| --- | --- | --- |
| A service with a price for each request | Knows traffic | Costs money for each rider and day, needs a key and internet, and somebody else learns all addresses |
| A free public routing server | No work | Its rules do not allow an app with many users, and it stops working in a dead spot |
| Straight lines instead of roads | Very simple | Wrong where it matters: a stop on the other side of a highway looks near |
| Own search in the browser | No price, no internet, and addresses stay on the phone | The roads have to fit on the phone, and there is no traffic |

## Decided

Own search in the browser.

The first version needed 3.3 seconds for 41 stops on the real map. Joining corners without a crossing, and flat lists of numbers instead of objects, brought it to about 0.4 seconds.
