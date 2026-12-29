# HANDOFF — Aether Command visual and layout upgrade

Date: 2026-12-29. Branch: `freebuff/35175d1959c88f6081f12fbd`.
Scope: layout and graphics only. No gameplay, balance, AI, controls, multiplayer protocol, room code flow or game rules were changed.

## Status by phase

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Tokens, fonts, primitives, icons | Done | `src/tokens.css`, `src/icons.ts` (24px viewBox, 1.75 stroke, square caps), Rajdhani/Barlow/JetBrains Mono via `@fontsource`. |
| 2. Main menu desktop + phone, background grading | Done | `src/template.ts`, `src/style.css`. Desktop: 48px padding, 640px hero, 400px Field Brief, 56px gap. Phone: 20px padding, 62px title, segmented 64px difficulty (no radios), reserved two-line description, sticky-bottom Deploy 60px, 52px ghost buttons. Landscape phone compacted. |
| 3. Multiplayer lobby + states | Done | New two-card layout with VS diamond, cyan/crimson top edges, 64px mono code input, amber Join enabled only with a complete code, calm wake strip, 3-step footer. Focus trap, Escape close, focus return, aria-live status, aria-invalid on failed join, close button. |
| 4. Battle HUD (desktop, tablet, phone portrait, phone landscape) | Done | 56px top bar with resource pills + centered clock, collapsible objectives, 320px sidebar with 2-col cards, framed minimap, selection cluster, 56px command buttons. Tablet 1024: 264px sidebar, objectives chip, 1-col compact cards, minimap 192px. Phone portrait: 44px touch targets, bottom drawer (56px handle, opens ~42%), 3-col cards, 112px minimap that enlarges on tap, 64px selection strip. Landscape phone: 44px top bar, 72px icon rail that opens a 280px overlay drawer, 128px minimap bottom left. |
| 5. Terrain prerender, lighting, fog, props, crystals | Partial | Palette moved to tokens (terrain, rocks, roads, water, crystals, vignette, backdrop). Existing single-canvas terrain prerender kept. Not done: offscreen terrain chunks, true elevation plateaus/cliffs, animated water highlights/foam, extra decal types, dust motes budget knob beyond reduced motion. |
| 6. Building and unit sprite caching | Partial | Hull palette now mirrors `--hull-top/left/right`. Not done: offscreen sprite cache and construction/damage state art (66%/33% smoke, fire flicker, scorch, sparks), harvester fill stages (existing 3-stage fill logic kept). |
| 7. Effects, minimap polish, accessibility, reduced motion | Partial | Minimap restyled (dark base, cyan crystals, cyan/red blips, cyan viewport, alert ping rings). Particle cap 350 desktop / 180 coarse pointer. DPR cap 2 / 1.75. Reduced motion disables screen shake, ambient drift/pulse, CSS animations and the menu/drawer motion. Focus-visible rings added inside chamfered controls. Not done: movable/attack markers, crit floating text, rally dashed path, pooled preallocated draw-order array, full WCAG contrast audit, sprite LOD for coarse pointers. |

## Changed files

- `src/tokens.css` (new): all design tokens, fonts, primitives (chamfer, buttons, kbd, focus rings, reduced motion rules).
- `src/icons.ts`: new 24px icon set; added `crystal`, `target`, `copy`, `wrench`, `structures`, `infantry`, `armor`, `orbitalStrike`, `forward`; kept every icon name used by data/UI.
- `src/main.ts`: imports Rajdhani, Barlow, JetBrains Mono CSS and `tokens.css`.
- `index.html`: theme colour set to `#03070B`.
- `src/template.ts`: new menu markup (segmented difficulty without radio dots, hero row, stat strip, brief card), top bar with pills + clock, collapsible objectives, drawer handle, minimap frame, accessible labels.
- `src/style.css`: rewritten menu, lobby and modal styles using tokens; responsive rules for 1440, 1024, 390 portrait and 844 landscape.
- `src/hud.css`: rewritten HUD styles using tokens; desktop, tablet and phone layouts.
- `src/ui.ts`: lobby markup for all states (host/guest cards, VS, code panel, wake strip, steps, status icons), `setLobbyStatus`, `setLobbyGuestJoined`, difficulty `aria-checked`, objectives collapse, drawer toggle, minimap enlarge, cooldown sweep variable, crystal icon in cards, modal title ids.
- `src/app.ts`: join button validity gating, aria-invalid handling, focus trap, focus return on close/resume, copy button label + copied state, lobby status icons.
- `src/game/data.ts`: faction palette now mirrors tokens; added `SCENE` palette export.
- `src/game/map.ts`: terrain, crystal bed, rock and vignette colours moved to tokens.
- `src/game/renderer.ts`: crystal/glow palette, backdrop, selection colours, minimap palette and alert pings, DPR cap 2 / 1.75, reduced-motion ambient + shake off.
- `src/game/engine.ts`: pooled particle cap 350 / 180.

## Intentional deviations from the brief

- Room codes stay **4 characters** (not 6). The room server, worker and protocol generate and validate 4-character codes; changing that is a multiplayer protocol change and was out of scope. Join enables only when 4 letters are typed.
- Minimap lives in the sidebar frame on desktop, and becomes a separate floating module on phone portrait (112px) and landscape (128px) so it can sit above the selection strip / bottom-left as specified.
- Objectives on tablet start collapsed to a chip (button toggles the full card).
- Phone portrait hides the fullscreen icon button to keep the resource pills readable; landscape/fullscreen still available via orientation prompt and devices.

## Verification

- `npm run build` (`tsc --noEmit && vite build`): passes.
- Browser checks (Playwright against local preview):
  - 1440x900: menu, lobby, battle. Hero 640px, brief 400px, no horizontal overflow, Deploy 300x56. Lobby modal 1120px, input 64px, Join disabled when empty, focus starts on Create, Tab cycles inside the dialog, Escape closes and returns focus to Multiplayer 1v1. Top bar clock does not overlap resource pills (pills end 842, clock 856–1096).
  - 1024x768: sidebar 264px, objectives chip, minimap 192px tall, no clipped tab labels.
  - 390x844: title 62px, copy 15px, segmented difficulty 64px tall with no radio dots, Deploy 350x60, ghost buttons 170x52, no page horizontal scroll. Lobby full-screen sheet; Join disabled until code typed. Battle: tap targets 44px, resources not clipped, minimap 112px above selection strip, drawer opens to 360px (~42%).
  - 844x390: menu, lobby, battle. Top bar 44px, icon rail 72px, minimap 128px bottom left, selection strip beside it, no horizontal overflow.
- Screenshots saved in `screenshots/upgrade/` (menu/lobby/battle at 1440, 1024, 390, 844).

## Known limitations and next steps

1. Battlefield art is improved by palette/atmosphere only; the deep art pass (terrain chunks, elevation plateaus, decals, animated water foam, building damage states, sprite caches) remains. Start with `src/game/map.ts` (`buildTerrainCanvas`) for chunked terrain + cliffs, then cache `StructurePainter`/`UnitPainter` output in offscreen canvases keyed by type/team/turret bucket.
2. Effects polish: move/attack markers, crit floating text, rally dashed path, structure-kill text.
3. Performance: preallocate the entity draw-order array, add coarse-pointer effect scaling, and profile on a real phone (60 fps target).
4. Run a full WCAG AA contrast audit on `--text-2` and `--text-3` against `--panel` (text-3 is used for secondary micro-labels).
5. `docs` and the Godot port were not touched; the web visual identity remains described by tokens that the Godot HUD can mirror later.
6. Deploy: the live site is still the previous build until the changes are pushed and the site is redeployed.
