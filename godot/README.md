# Aether Command — Godot 4 project

This folder is a self-contained **Godot 4 (4.8)** project of Aether Command: a single-player
real-time strategy skirmish against the Crimson Dominion AI. It is a native port of the web game
in the repository root (`src/game/`): same factions, units, structures, costs, damage tables,
54×54 isometric map, crystal fields, difficulty settings, fog of war and AI wave logic.

## Open and run

1. Install Godot 4.8 (standard build) from https://godotengine.org/download.
2. Open Godot, choose **Import**, and select `godot/project.godot` (or `project.godot` if you opened this folder as the project).
3. Press **F5** (Run Project). Pick a difficulty on the start screen.

The project uses the GL Compatibility renderer and draws everything with 2D vector shapes,
so there are no external assets, plugins or imports to install.

Play the hosted web export: https://aether-command-godot-bp3qse-preview.freebuff.site/

To build a browser version yourself, install the Godot 4.8 export templates (**Editor → Manage Export Templates**)
and use **Project → Export → Web**. `export_presets.cfg` already holds the Web preset (no thread
support needed, so any static file server can host the export). The folder was checked with Godot
4.8.stable: headless import and scene run, a scripted skirmish (economy, production, placement,
orbital strike, AI waves, win/lose) and the Web export played in a browser.

## Controls

| Input | Action |
| --- | --- |
| Left click | Select a unit or structure (Shift adds to the selection) |
| Left drag | Box-select your units |
| Right click | Move, attack a visible enemy, or send harvesters to a crystal field / back to work |
| `A` then left click | Attack-move: move and engage any enemy met on the way |
| `S` | Stop selected units |
| `H` | Selected harvesters resume automatic mining |
| `F` then left click | Orbital Strike (needs a Radar Uplink; 70 s cooldown) |
| `P` | Pause / resume |
| `Space` | Jump camera to your Command Hub |
| Arrow keys, middle-drag, minimap | Pan camera |
| Mouse wheel | Zoom |
| `Esc` / right click | Cancel placement, targeting or selection |

## What is in the project

| File | Purpose |
| --- | --- |
| `project.godot` | Project file (1280×720 viewport, canvas_items stretch, GL Compatibility). |
| `export_presets.cfg` | Web export preset. |
| `scenes/main.tscn` | Main scene. Everything else is built from code. |
| `scripts/data.gd` | Units, buildings, damage table, difficulties, orbital strike, team palettes. |
| `scripts/game_map.gd` | 54×54 isometric map generation, crystal fields, lakes, rocks, A* pathfinding, fog of war. |
| `scripts/sim.gd` | Simulation: economy, harvesting, production queues, power, combat, projectiles, turrets, AI waves, orbital strike, win/lose. |
| `scripts/world_view.gd` | Isometric renderer: terrain, structures, units, effects, selection, placement ghosts. |
| `scripts/hud.gd` | HUD, start screen, result screen, build/train buttons, alerts, minimap. |
| `scripts/main.gd` | Input, camera, selection and the main loop. |

## Economy and combat rules (same as the web game)

- Harvesters mine **68 Aetherium/s** (300 cargo) and return it to the nearest Refinery. The AI gets a difficulty income bonus.
- Low power slows production and construction to 55%.
- Buildings: Fusion Plant, Refinery, Barracks, War Factory, Sentinel Turret, Radar Uplink. Only one structure builds at a time.
- Units: Rifleman, Rocketeer, Grenadier (Barracks); Ranger Buggy, Titan MBT, Juggernaut (War Factory; Juggernaut needs Radar); Harvester. Queue cap is 5 per category.
- Damage types use the same multipliers against infantry / vehicle / building armor. Bullets and pulse fire hit instantly; rockets, shells, grenades and artillery are simulated projectiles with splash.
- The Crimson Dominion trickles credits, trains units at its Barracks/Factory, and sends growing attack waves at your structures. Destroy every enemy structure to win; lose all of yours and the sector falls.

## Differences from the web version

- Single-player skirmish only. Online 1v1 rooms stay in the web game (`server/rooms.mjs`).
- Simplified vector art (no sprite painter), no sound effects or music.
- No base-building AI for the Crimson Dominion (same as the web skirmish: it reinforces and attacks).
