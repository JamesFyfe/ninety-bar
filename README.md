# Ninety Bar

A short survival game on the surface of Venus. It is 465 °C, the air presses in at about 92 bar, and
your rover starts dying the moment it lands. Grab samples, fix what breaks, get back to the lander,
launch. Then spend what you earned and go further.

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
| R | Repair, then Space inside the amber zone |
| F | Flush coolant to drop heat |
| Q | Drop the least valuable sample |
| Esc or P | Pause |
| M | Sound on or off |

Phones and tablets get on-screen controls.

## Work on it

- [DESIGN.md](DESIGN.md) has the rules and the code map.
- `src/game/config.ts` holds every tuning number.
- `npm test` runs the simulation tests, including a bot that checks the balance over 100 seeds.
- `npm run build` typechecks and builds to `dist/`.
- With `npx vite --port 5317` running, `node scripts/playthrough.mjs win` (or `lose`) plays a whole run
  in Chrome with real key presses.
