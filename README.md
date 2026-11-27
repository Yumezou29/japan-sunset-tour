# japan-sunset-tour

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Yumezou29/japan-sunset-tour/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Yumezou29/japan-sunset-tour/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Japan Sunset Tour · 夕焼け日本**

A small-plane flight game over a miniature Japan at dusk. Take off from Tokyo Bay, fly west into the
setting sun through lantern rings past lit landmarks (the broadcast tower, the orange lattice tower,
Mount Fuji, Kyoto's pagoda and great gate, Osaka's castle) and land on the island runway in Osaka Bay.

Three missions: **Sunset Tour** (8 rings, takeoff to landing), **Fuji Circuit** (a lap of Fuji on 35% fuel)
and **Kansai Final** (a gusty crosswind approach). Scored on time, touchdown, centreline, airframe and fuel,
ranked S to C.

## Play

    node serve.ts        # then open http://localhost:8080

| Key | Action |
| --- | --- |
| W / S, ↑ / ↓ | nose down / up |
| A / D, ← / → | roll |
| Q / E | rudder |
| R / F, mouse wheel | throttle |
| G | flaps (up, half, full) |
| B / Space | wheel brakes |
| C | chase / cockpit view |
| drag with left mouse | fly the stick |
| P / Esc, T, M | pause, restart, sound |

## Layout

`game/src`: one job per file. `world.js` builds `terrain.js`, `sky.js`, `city.js`, `landmarks.js` and
`runway.js`; `flight.js` is the flight model; `aircraft.js` the plane; `mission.js` rings and scoring;
`hud.js` and `screens.js` the 2D overlay; `camera.js`, `input.js`, `audio.js`; `shots.js` stages the
screenshot scenes; `main.js` runs the loop. three.js r158 is vendored as `game/vendor/three.min.js`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
