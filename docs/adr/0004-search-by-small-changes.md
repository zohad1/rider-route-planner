# 4. Search the order by small changes

## The question

The number of possible orders of 40 stops has 48 digits. Which method finds a good one on a phone?

## Compared

| Way | For | Against |
| --- | --- | --- |
| Always to the nearest | A few lines | 16 to 29% more road on the real map, with a long way home at the end |
| Exact methods | Prove that nothing is better | Too slow, or megabytes of a solver, and promised times make them harder |
| Small changes, with random cuts in between | A good order after some milliseconds, and it gets better as long as one waits. Promised times are only numbers | No proof |

## Decided

Small changes. For 25 tasks with 11 stops, where all orders can be tried, it found the best one each time.

The search aims at time, not at kilometres. So now and then its way is a little longer, but quicker.
