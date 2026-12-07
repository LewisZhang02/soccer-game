# Starlight Striker — Neon Night Cup

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/LewisZhang02/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/LewisZhang02/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original five-a-side soccer game for the make.fun bounty
**"Make the best soccer game"** (best-soccer-game-20261207-1600).
It plays offline in a desktop browser from its own static files: no
install, no network request, no library. MIT licensed.

Under the floodlights of the Neon Night Cup, your Starlight side faces
three original clubs — the Crimson Comets, the Azure Rovers and the
Golden Titans. Dribble past markers, thread passes into curved runs,
charge your shots and beat diving keepers, or settle it from the spot.

## Modes

- **Quick Match** — one match with your choice of difficulty
  (Rookie / Pro / Legend), length (90 seconds to 4 minutes) and kit.
- **Star Cup** — three rounds of rising difficulty. Win them all and
  lift the trophy; lose and the run ends.
- **Penalty Shootout** — five kicks each. Place your shots with the
  mouse, then keep goal and pick your dive.

## How to play

- **Move** the ringed player with **WASD** / arrow keys. The ring
  follows your nearest defender; **Q** switches manually.
- **Aim** with the mouse. Hold **mouse** or **Space** to charge a
  shot (watch the power meter), release to strike. Full power flies
  fast but wanders, and shots lift as they charge.
- **Pass** with **E** or right-click: the ball leads the teammate
  nearest your aim, and forwards curve runs in behind for you.
  Hold **Shift** while passing to thread a through pass into the
  runner's path; goals credit the assist in the celebration banner.
- **Skill move** with **R**: spin past a tight marker — tackles
  slide off while the teal ring spins, at a stamina cost. Release
  shots in the teal **perfect zone** of the power meter and the
  strike flies true and hard, with a dotted flight preview while
  you aim.
- **Sprint** with **Shift** while stamina lasts. **Tackle** with
  **F** — a clean poke steals the ball, a late slide gives away a
  free kick. **P** pauses, **H** shows help, **M** mutes.
- The match has a live scoreboard, a momentum meter that swings
  with shots and saves, and a 90-minute clock scaled to
  your chosen length, kick-offs after goals, throw-ins, corners,
  goal kicks, free kicks, saves, woodwork and a golden-goal decider
  when the scores are level at full time. Full-time stats cover
  shots, on-target efforts, expected goals (xG from range and
  angle), possession, saves, tackles, scorers, the player of the
  match, and a shot map plotting every effort where it was struck.

## The simulation

Both teams run a sliding formation shape: the nearest two opponents
press the carrier on higher difficulties, teammates spread into
support lanes, and keepers track the ball, step out, dive and punch
or catch. Carriers under pressure spin away with skill moves,
thread through passes to runners beyond the ball, and pull cutbacks
back from the byline; pressers jockey instead of lunging at a
carrier mid skill-move. Difficulty changes opponent speed, reaction
time, pressing numbers, shot error and keeper skill. The stadium is
a tiered bowl with waving flags, floodlight beams, corner flags and
penalty arcs. Sound is synthesized live with WebAudio — whistle,
kicks, crowd swells, skill whooshes, perfect-strike chimes, the
post's clang and the goal horn — so there are no audio files.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Hand-in check (writes the judge's dossier exactly as the scorer
rebuilds it):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — Node 22 hand-in program: copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`
  via the vendored library.
- `vendor/makefun-game.ts` — make.fun's dossier library, copied
  unchanged from the bounty kit.
- `game/index.html`, `game/style.css` — page shell, glass HUD,
  scoreboard, meters and panels.
- `game/src/config.js` — pitch geometry, kits, rosters, difficulty
  tuning, formations and commentary lines.
- `game/src/world.js` — match simulation: ball physics, posts,
  goals, restarts, tackles, fouls, keeper saves and the clock.
- `game/src/ai.js` — team brain: pressing, support runs, dribbling,
  passing, shooting and keeper positioning.
- `game/src/render.js` — canvas rendering: stadium and crowd,
  striped pitch, animated players, nets, particles and the
  shootout scene.
- `game/src/input.js` — keyboard and mouse state.
- `game/src/audio.js` — synthesized match-day sound.
- `game/src/main.js` — game flow: title, matches, cup, shootout,
  events, banners and screenshot staging.
- `screenshots/` — four real renders of the game (title over a live
  attack, a charged shot, a goal celebration, a shootout dive).
