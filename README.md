# emberline-arcade

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/amamiyabrothers/emberline-arcade/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/amamiyabrothers/emberline-arcade/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

EMBERLINE — Last Light of the Hollow: an original arcade game. You are the keeper of the last lighthouse in a dark hollow. Shadow wisps drift in from the dark to snuff the light — burn them with the lantern beam before they reach it. Move the keeper around the lighthouse ring (WASD / arrows / click-drag), aim the beam with the mouse, and hold Space to overcharge: a beam three times wide for three times the score, then four seconds with no beam at all. Chain kills inside two seconds to raise the combo multiplier up to x9, and burn wisps close to the light for double points. Waves escalate with weavers, splitters, shielded wisps, and a Hollow Titan every fifth wave. Three light charges. No second lamp.

## How to play

| Control | Does |
| --- | --- |
| WASD / arrow keys | Walk the keeper around the lighthouse ring (W/S move in and out) |
| Mouse | Aim the lantern beam (click-drag also steers the keeper) |
| Hold Space / mouse button | Overcharge — 3x wide beam, 3x score, then 4s overheated with no beam |
| P / Esc | Pause · R — restart instantly · M — mute |

Score: wisp 10, near-miss burn (within 26px of the light) 20, splitter child 5, Hollow Titan 500 — each times the combo multiplier (up to x9) and times 3 while overcharging. A wave cleared pays 25 times the wave number. Lose a light charge whenever a wisp reaches the lighthouse; lose all three and the light goes out.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests, no external assets — Canvas 2D and WebAudio synth only. `?seed=N` fixes the spawn pattern; `?shot=play|titan|overcharge|end&seed=7` stages the four screenshot scenes.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
