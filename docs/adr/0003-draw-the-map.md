# 3. Draw the map ourselves

## The question

How does a map get on the screen?

## Compared

| Way | For | Against |
| --- | --- | --- |
| Pictures from a tile server | Looks like a map at once | Needs internet for each new part. The free servers do not allow storing them |
| A map library with vector tiles | Beautiful, turns and tilts | Hundreds of kilobytes, and tiles from somewhere |
| A canvas with the roads that are on the phone for the search anyway | Nothing more to load, works without internet, and shows only what a rider needs | Names along roads and moving with two fingers are our own work. No parks, rivers or buildings |

## Decided

A canvas. The roads are there already, and the whole website is about 85 kB of compressed code.
