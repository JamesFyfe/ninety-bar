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

| Key | Controller | Does |
|---|---|---|
| W A S D or arrows | Left stick or d-pad. RT and LT also go forward and back | Drive and steer |
| Space or E | A | Brake (descent), drill, launch |
| R | X | Stop, then repair the broken part. Each part shows its own keys |
| 1 and 2 | LB and RB | Use a tool |
| F | Y | Flush coolant to drop heat |
| Q | B | Drop the least valuable sample |
| Esc or P | Menu | Pause |
| M | View | Sound on or off |

At the station, G starts the descent and 1 to 6 switch tabs.

Any controller the browser knows works, and hints switch to its own button names (Xbox, PlayStation or
Nintendo) as soon as you use it. In the menus: d-pad or left stick to move, A to press, B to go back, LB and RB
for the station's tabs, right stick to scroll, Menu for the main button. Browsers keep sound off until
you click or press a key once.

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
