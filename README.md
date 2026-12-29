# Ninety Bar

A survival game on the surface of Venus. It is 465 °C, the air presses in at about 92 bar, and your
rover starts dying the moment it lands. Grab samples, fix what breaks, get back to the lander, launch.
Then spend what you earned, go further, and find out what has been ticking down there.

- Four regions, one per act of the story, with two endings
- A different repair game for each of the five parts
- Eight upgrade lines, five tools (carry two), odd jobs, and 16 curios to find

Built with React Three Fiber and Vite. All models, textures and sounds are generated in code.

## Play

```sh
npm install
npm run dev
```

| Key | Does |
|---|---|
| W A S D or arrows | Drive and steer |
| Space or E | Brake (descent), drill, launch |
| R | Stop, then repair the broken part. Each part shows its own keys |
| 1 and 2 | Use a tool |
| F | Flush coolant to drop heat |
| Q | Drop the least valuable sample |
| Esc or P | Pause |
| M | Sound on or off |

At the station, G starts the descent and 1 to 6 switch tabs.

Phones and tablets get on-screen controls.

## Work on it

- [DESIGN.md](DESIGN.md) has the rules and the code map.
- [STORY.md](STORY.md) has the whole story. It spoils everything.
- `src/game/config.ts` holds every tuning number.
- `npm test` runs the simulation tests, including a bot that plays the whole story 100 times to check the balance.
- `npm run build` typechecks and builds to `dist/`.
- With `npx vite --port 5317` running, these drive the real game in Chrome with real key presses:
  - `node scripts/playthrough.mjs plains` plays a whole run. Also takes `dunes`, `highlands`, `lose`, and
    `rift 3 answer` or `rift 3 silence` for the endings.
  - `node scripts/touch-stick.mjs` checks that the thumb stick always lets go.
  - `node scripts/ui-input.mjs` checks the controls, and `node scripts/ui-shots.mjs` pictures every screen.
