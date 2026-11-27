# Diff two texts faster

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/ahmadcrypto/diff-speed-01-run-20261126-entry/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/ahmadcrypto/diff-speed-01-run-20261126-entry/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A faster drop-in for makefun-diff 1.0.0: `solve.js` (dependency-free ES module) returns exactly makefun-diff's patch for every `{ old, new }` input, and `main.ts` (Node 22) reads every case from `/input/cases.json` and writes the answers to `/output/answers.json`. Same exact rule — Myers greedy search with deletion preferred on ties, common prefix/suffix trim, same patch format — implemented as a trace Myers over interned line ids instead of jsdiff-style path objects.
