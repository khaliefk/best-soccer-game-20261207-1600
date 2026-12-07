# Kampung Cup: Golden Boot

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/khaliefk/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/khaliefk/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

Six-a-side village football in the browser: Garuda Merah against Laut Biru on a marked
kampung pitch, with a crowd that bounces when the ball crosses the line. Passing,
pressing, shooting and stamina reward shaping a move rather than chasing the ball:
lead passes into a runner's stride, through balls behind the defence, charged shots
that rise over the keeper, tackles timed against the carrier, and a stamina tank that
makes every sprint a decision. Matches run 1, 2 or 3 minutes on Easy, Normal or Hard,
and a level score at full time goes to a golden goal.

## How to play

- Move: WASD or arrow keys. Sprint: Shift (drains stamina, recovers while walking).
- Pass: J or Z, or a quick mouse click toward the aim point. Through ball: C.
- Shoot: hold K or X (or hold the mouse button) to charge power, release to strike.
  More power means a faster, higher shot.
- Tackle: J when defending. Switch player: L or Space (control also follows the ball).
- Aim: move the mouse; the dashed arrow shows where passes and shots will go.
- Pause: P or Esc. Restart: R. Sound: M. On the title screen, 1/2/3 pick match length
  and Enter starts.

Throw-ins, corners and goal kicks restart play after the ball leaves the pitch, the
keeper dives at shots and distributes after a catch, and the full-time screen shows
shots, passes, tackles, saves and possession for both sides.

## Run it locally

```
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain static files
under `game/` with no build step and no network requests; any static file server works.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library. Entered in the make.fun bounty
[best-soccer-game-20261207-1600](https://make.fun/c/best-soccer-game-20261207-1600).
MIT licensed.
