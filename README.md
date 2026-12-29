# Aether Command

A modern real-time strategy skirmish for desktop and touch screens. Harvest Aetherium, build your base, and destroy the Crimson Dominion.

Play (web): https://aether-command-56mhf5-preview.freebuff.site/

Play (Godot 4 web export): https://aether-command-godot-bp3qse-preview.freebuff.site/

## Features

- Real-time skirmish against the AI with three difficulties.
- Online 1v1 rooms and rematch through a small Node room server (host and guest only relay messages; the host runs the battle).
- A 30-second reconnect window in online play: after a network drop the client rejoins the same seat, and the host sends a fresh snapshot so the battle continues.
- Phone layouts for portrait and landscape, touch controls, and a fullscreen button.
- Installable web app (Android and iOS home screen) with offline reopen.

## Godot 4 project

`godot/` is a native **Godot 4.8** project of the game: a single-player skirmish against the Crimson Dominion AI with the same 54×54 isometric map, units, structures, costs, damage table, difficulties, fog of war and wave logic as the web game.

1. Install Godot 4.8 (standard build) from https://godotengine.org/download.
2. Open Godot, choose **Import**, and select `godot/project.godot`.
3. Press **F5** and pick a difficulty (Cadet, Veteran or Commander).

Play the Godot project in a browser: https://aether-command-godot-bp3qse-preview.freebuff.site/

Controls and the file map are in [godot/README.md](godot/README.md). `godot/export_presets.cfg` includes a **Web** preset: install the 4.8 export templates and use **Project → Export** to build an HTML5 version.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000 (includes the online room server)
npm run build    # typecheck and build to dist/
npm start        # serve dist/ and the room server on port 3000
```

## Host the room server (Render, free)

The published Sites page has no Node server, so its Worker forwards `/ws` and `/api/online` to a room server running at `ROOM_ORIGIN`. The default address is `https://aether-command-rooms.onrender.com`.

1. Create a Render account at https://render.com and connect GitHub.
2. Open https://render.com/deploy?repo=https://github.com/257digital-owner/aether-command and apply the Blueprint (`render.yaml`).
3. When the service is live, open the published site. The 1v1 button turns on.

Notes:

- The Render Free plan costs $0. It sleeps after 15 minutes without traffic and wakes in about a minute. The GitHub Action `keepalive.yml` pings it every 10 minutes to keep it awake. Render Starter ($7/month) stays on without pings.
- If Render gives the service a different hostname, set the Site variable `ROOM_ORIGIN` (Sites -> Settings) or change `DEFAULT_ROOM_ORIGIN` in `worker/index.js`, then redeploy. Make the same change to the repository variable `ROOM_ORIGIN` for the keepalive ping.
- `src/game/` holds the simulation, map, renderer and audio. `src/app.ts` holds input, screens, camera and the game loop.
- `worker/index.js` serves the static build on Sites and proxies the room server. `freebuff-site.json` is the Sites deploy manifest.
