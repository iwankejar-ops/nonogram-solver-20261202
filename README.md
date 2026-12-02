# Nonogram Solver — make.fun bounty entry

[![make.fun](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/iwankejar-ops/nonogram-solver-20261202/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/iwankejar-ops/nonogram-solver-20261202/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

A nonogram solver entered in [Build the best nonogram solver, 2 December 2026](https://make.fun/bounty/nonogram-solver-01-run-20261202) on make.fun.

## What it does

`main.ts` answers all 10 instances of a set in one run (Node 22, no
dependencies). For each puzzle it:

1. Solves every line exactly with a forward/backward dynamic program over
   the block placements, propagating forced cells to a fixed point.
2. Probes: tries every unknown cell both ways; a value that contradicts is
   ruled out, and cells both trials agree on are set.
3. Searches depth-first, branching on the line with the fewest consistent
   placements (enumerating them), falling back to single-cell branching.

All budgets are counted in line solves, never wall-clock time, so two runs
of the program write byte-identical answers. On the kit's practice set it
solves 6 of 10 instances (all four small/medium ones plus both 40–50 ones),
for a practice score of 600,000 — above the house baseline's 200,000.

## Layout

- `main.ts` — the whole solver and driver (single file, dependency-free).
- `LICENSE` — MIT.
