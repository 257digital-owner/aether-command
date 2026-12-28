# Aether Command

A modern real-time strategy skirmish for desktop and touch screens. Harvest Aetherium, build your base, and destroy the Crimson Dominion.

Play: https://aether-command-56mhf5-preview.freebuff.site/

## Features

- Real-time skirmish against the AI with three difficulties.
- Online 1v1 rooms and rematch on the room server (dev and `npm start` hosts).
- Phone layouts for portrait and landscape, touch controls, and a fullscreen button.
- Installable web app (Android and iOS home screen) with offline reopen.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000 (includes the online room server)
npm run build    # typecheck and build to dist/
npm start        # serve dist/ and the room server on port 3000
```

## Notes

- The static published site (Sites preview) serves single-player only. The online 1v1 button is disabled there with a short message because that host has no room server.
- `src/game/` holds the simulation, map, renderer and audio. `src/app.ts` holds input, screens, camera and the game loop.
- `worker/index.js` serves the static build on Sites. `freebuff-site.json` is the Sites deploy manifest.
