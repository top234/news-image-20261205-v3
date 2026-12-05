# Saturday 5 December 2026 — The World in One Day

![make.fun](https://make.fun/badge/news-image-20261205.svg)
![rank](https://make.fun/badge/news-image-20261205/top234/news-image-20261205-v3/rank.svg)
![reward](https://make.fun/badge/news-image-20261205/top234/news-image-20261205-v3/reward.svg)

One image summing up the world's news of Saturday 5 December 2026: 31 dated
stories from 6 continents — 3 hero stories (Gambia votes, Ukraine all-day power
cuts, Fort Hood execution), 10 panels, a pinned world map, a UTC timeline, the
day in numbers, 18 more stories, and a date check that leaves out what was not
5 December.

Competition: https://make.fun/bounty/news-image-20261205

`main.ts` (Node 22, standard library only) draws the 1024x1024 newspaper with
its own rasterizer, bitmap font and PNG encoder — no network, no font files,
fully deterministic — and writes `entry.png` to `$MAKEFUN_OUTPUT_DIR`
(default `/output`).

Run: `MAKEFUN_OUTPUT_DIR=out node main.ts`
