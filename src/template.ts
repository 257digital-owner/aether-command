import { icon } from './icons';
import { DIFFICULTIES } from './game/data';

export const CONTROL_ROWS: [string, string][] = [
  ['Left click / drag', 'Select units or structures'],
  ['Right click', 'Move · attack target · harvest crystal'],
  ['Double click', 'Select all units of that type on screen'],
  ['Right click (structure)', 'Set a rally point for new units'],
  ['A + click', 'Attack-move to a position'],
  ['S', 'Stop current orders'],
  ['H', 'Send harvesters back to work'],
  ['F', 'Arm Orbital Strike (needs Radar Uplink)'],
  ['Arrow keys', 'Pan the battlefield · or drag the minimap'],
  ['Mouse wheel', 'Zoom in and out'],
  ['Space', 'Jump to the latest alert'],
  ['Tab', 'Switch build catalog'],
  ['1 – 7', 'Queue card in the active catalog'],
  ['Esc / right click', 'Cancel placement · open menu'],
];

export const TOUCH_ROWS: [string, string][] = [
  ['Tap a unit', 'Select it · double-tap to select all of its type'],
  ['Tap ground', 'Move selected units'],
  ['Tap an enemy', 'Attack the target'],
  ['Tap a crystal field', 'Send selected harvesters to mine'],
  ['Tap ground (structure)', 'Set its rally point'],
  ['Drag with one finger', 'Pan the battlefield'],
  ['Pinch two fingers', 'Zoom in and out'],
  ['Tap a card', 'Place a structure · queue a unit'],
];

/** Mouse and keyboard rows on desktop; touch rows on phones and tablets. */
export function controlsGridHTML(): string {
  const rows = (list: [string, string][]) => list.map(([k, v]) => `<div class="manual-row"><kbd>${k}</kbd><span>${v}</span></div>`).join('');
  return `<div class="manual-grid manual-desktop">${rows(CONTROL_ROWS)}</div><div class="manual-grid manual-touch">${rows(TOUCH_ROWS)}</div>`;
}

export function shellHTML(): string {
  const diff = (id: keyof typeof DIFFICULTIES, sub: string) =>
    `<button type="button" role="radio" aria-checked="${id === 'veteran' ? 'true' : 'false'}" class="diff-option${id === 'veteran' ? ' active' : ''}" data-diff="${id}">
      <strong>${DIFFICULTIES[id].name}</strong>
      <em>${sub}</em>
    </button>`;

  return `
  <canvas id="game-canvas" aria-label="Battlefield"></canvas>
  <div id="map-vignette" aria-hidden="true"></div>

  <!-- ============ IN-GAME HUD ============ -->
  <div id="hud" class="hud" aria-hidden="true">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">${icon('brand')}</div>
        <div class="brand-text">
          <strong>AETHER COMMAND</strong>
          <span id="brand-sub">VANGUARD TACTICAL NET // SECTOR 07</span>
        </div>
      </div>
      <div class="topstats">
        <div class="stat credits pill">
          <i class="gem">${icon('crystal')}</i>
          <span class="stat-body"><span class="stat-label">AETHERIUM</span><span class="stat-value" id="credits">3,000</span></span>
        </div>
        <div class="stat power pill" id="power-stat">
          <i class="stat-ico">${icon('power')}</i>
          <span class="stat-body"><span class="stat-label">POWER GRID</span><span class="stat-value"><span id="power-text">40 / 210</span><span class="meter"><i id="power-fill"></i></span></span></span>
        </div>
        <div class="stat dominion pill">
          <i class="stat-ico">${icon('target')}</i>
          <span class="stat-body"><span class="stat-label" id="dominion-label">DOMINION FORCES</span><span class="stat-value"><span id="dominion-text">9 TARGETS</span><span class="meter danger"><i id="dominion-fill"></i></span></span></span>
        </div>
      </div>
      <div class="topclock stat timer">
        <i class="stat-ico">${icon('clock')}</i>
        <span class="stat-body"><span class="stat-label">MISSION CLOCK</span><span class="stat-value mono" id="timer">00:00</span></span>
      </div>
      <div class="topactions">
        <div id="net-chip" class="net-chip hidden"></div>
        <button type="button" id="btn-strike" class="btn-strike" title="Orbital Strike [F] — requires Radar Uplink">
          ${icon('strike')}<span id="strike-label">ORBITAL STRIKE</span><kbd>F</kbd>
        </button>
        <button type="button" id="btn-sound" class="icon-btn" title="Toggle sound" aria-label="Toggle sound">${icon('sound')}</button>
        <button type="button" id="btn-fullscreen" class="icon-btn btn-fullscreen" title="Toggle fullscreen" aria-label="Toggle fullscreen">${icon('fullscreen')}</button>
        <button type="button" id="btn-menu" class="icon-btn" title="Mission menu [Esc]" aria-label="Open mission menu">${icon('menu')}</button>
      </div>
    </header>

    <div class="objectives glass" id="objectives">
      <button type="button" class="obj-toggle" id="obj-toggle" aria-expanded="true" aria-controls="obj-body">
        <span class="eyebrow" id="obj-eyebrow">OPERATION IRON VEIL</span>
        <span class="obj-toggle-ico">${icon('target')}</span>
      </button>
      <div class="obj-body" id="obj-body">
        <div class="obj-primary">
          <span class="obj-num">01</span>
          <div>
            <strong id="obj-title">Destroy the Crimson Dominion</strong>
            <span id="obj-count">9 structures remaining</span>
          </div>
        </div>
        <div class="obj-bar"><i id="obj-fill"></i></div>
        <div class="obj-secondary" id="obj-hub"><span class="dot"></span><span>Protect Vanguard Command Hub</span></div>
      </div>
    </div>

    <div id="alerts" class="alerts" aria-live="polite"></div>
    <div id="mode-banner" class="mode-banner hidden"></div>
    <div id="net-banner" class="net-banner hidden" role="status"></div>
    <div id="rotate-hint" class="rotate-hint" role="note">
      <span>ROTATE YOUR PHONE SIDEWAYS FOR A WIDER VIEW</span>
      <button type="button" id="rotate-hint-ok">OK</button>
    </div>

    <aside class="sidebar" id="sidebar" aria-label="Command sidebar">
      <button type="button" class="drawer-handle" id="drawer-handle" aria-label="Toggle build menu" aria-expanded="false" aria-controls="drawer-body">
        <span class="handle-grip" aria-hidden="true"></span>
        <span class="handle-label">BUILD MENU</span>
        <span class="handle-chev" aria-hidden="true">${icon('structures')}</span>
      </button>
      <div class="side-body" id="drawer-body">
        <div class="side-head"><span>COMMAND UPLINK</span><span class="side-status"><i></i>LIVE</span></div>
        <nav class="tabs" role="tablist" aria-label="Build catalog">
          <button type="button" class="tab active" data-tab="base" role="tab">${icon('structures')}<span>STRUCTURES</span></button>
          <button type="button" class="tab" data-tab="infantry" role="tab">${icon('infantry')}<span>INFANTRY</span></button>
          <button type="button" class="tab" data-tab="vehicle" role="tab">${icon('armor')}<span>ARMOR</span></button>
        </nav>
        <div id="cards" class="cards"></div>
        <div id="bay-status" class="bay-status"></div>
        <div class="mini-wrap">
          <div class="mini-head"><span>TACTICAL MAP</span><span id="mini-sector" class="mini-live">S-07 // LIVE</span></div>
          <div class="minimap-frame" id="minimap-frame" role="button" tabindex="0" aria-label="Tactical minimap. Tap to enlarge on phone.">
            <canvas id="minimap" aria-label="Tactical minimap"></canvas>
            <div class="mini-scan" aria-hidden="true"></div>
            <span class="mini-corner tl"></span><span class="mini-corner tr"></span><span class="mini-corner bl"></span><span class="mini-corner br"></span>
          </div>
          <div class="mini-coords"><span id="mini-coords">GRID 26 · 31</span><span>CLICK TO JUMP</span></div>
        </div>
        <div class="side-hints">
          <span><kbd>TAB</kbd> CATALOG</span><span><kbd>1–7</kbd> BUILD</span><span><kbd>A</kbd> ATTACK</span>
          <span><kbd>S</kbd> STOP</span><span><kbd>SPACE</kbd> ALERT</span><span><kbd>ESC</kbd> MENU</span>
        </div>
      </div>
    </aside>

    <section id="selection" class="selection-panel glass" aria-label="Selection">
      <div id="sel-empty" class="sel-empty">
        <span class="sel-mouse">${icon('mouse')}</span>
        <div>
          <strong>NO UNIT SELECTED</strong>
          <p class="sel-help-desktop">Left-click or drag a box to select. Double-click a unit to select all of its type on screen. Right-click ground to move, an enemy to attack, or crystal to harvest. With a Barracks or War Factory selected, right-click sets its rally point.</p>
          <p class="sel-help-touch">Tap a unit to select it. Double-tap to select all of its type. With units selected, tap ground to move, an enemy to attack, or crystal to harvest. With a Barracks or War Factory selected, tap the ground to set its rally point.</p>
        </div>
      </div>
      <div id="sel-content" class="sel-content hidden">
        <div class="sel-portrait" id="sel-portrait"></div>
        <div class="sel-main">
          <div class="sel-title"><strong id="sel-name">RIFLEMAN</strong><span id="sel-role">Line Infantry</span><em id="sel-tag">VANGUARD</em></div>
          <div class="hp-row"><span class="hp-bar"><i id="sel-hp-fill"></i></span><span id="sel-hp-text">145 / 145</span></div>
          <div class="sel-stats" id="sel-stats"></div>
        </div>
        <div class="sel-actions" id="sel-actions">
          <button type="button" class="action-btn" data-action="attack" title="Attack-move [A]">${icon('attack')}<span>ATTACK</span><kbd>A</kbd></button>
          <button type="button" class="action-btn" data-action="stop" title="Stop orders [S]">${icon('stop')}<span>STOP</span><kbd>S</kbd></button>
          <button type="button" class="action-btn" data-action="harvest" title="Harvest crystal [H]">${icon('harvest')}<span>HARVEST</span><kbd>H</kbd></button>
        </div>
      </div>
    </section>
  </div>

  <!-- ============ MAIN MENU ============ -->
  <div id="menu" class="menu">
    <div class="menu-shade" aria-hidden="true"></div>
    <div class="menu-grade" aria-hidden="true"></div>
    <header class="menu-top">
      <div class="menu-brand">
        <span class="brand-mark crest">${icon('brand')}</span>
        <div><strong>VANGUARD TACTICAL SYSTEMS</strong><span>TACTICAL OPERATIONS NETWORK // BUILD 2089.12</span></div>
      </div>
      <div class="menu-top-right"><span class="live-dot"></span>LIVE FEED · SECTOR 07 <span class="sep">/</span> <span id="menu-clock">22:47</span></div>
    </header>
    <main class="menu-main">
      <section class="hero">
        <div class="hero-kicker"><span></span>TACTICAL COMMAND SIMULATION</div>
        <h1 class="hero-title"><span class="title-aether">AETHER</span><span class="title-command">COMMAND</span></h1>
        <div class="hero-tagline"><i></i>HARVEST · FORTIFY · CONQUER</div>
        <p class="hero-copy">A modern real-time strategy skirmish. Mine glowing Aetherium, raise a strike base, and break the Crimson Dominion before they overrun your Command Hub.</p>
        <div class="diff-block">
          <div class="diff-label"><span>MISSION DIFFICULTY</span><em id="diff-tagline">VETERAN · A fair fight</em></div>
          <div class="diff-options" id="diff-options" role="radiogroup" aria-label="Mission difficulty">
            ${diff('cadet', 'FIRST DEPLOYMENT')}
            ${diff('veteran', 'INTENDED PLAY')}
            ${diff('commander', 'NO MERCY')}
          </div>
          <p class="diff-detail" id="diff-detail">${DIFFICULTIES.veteran.detail}</p>
        </div>
        <div class="hero-actions">
          <button type="button" id="btn-deploy" class="btn-deploy"><span class="deploy-glow"></span><span class="deploy-label">DEPLOY TO SECTOR 07</span><span class="deploy-arrow">→</span></button>
          <div class="hero-row">
            <button type="button" id="btn-mp" class="btn-ghost btn-mp">${icon('network')} MULTIPLAYER 1v1</button>
            <button type="button" id="btn-manual" class="btn-ghost">${icon('help')} FIELD MANUAL</button>
          </div>
          <p id="mp-unavailable" class="mp-unavailable hidden">Online 1v1 is not available on this site. Play the skirmish against the AI instead.</p>
        </div>
        <div class="hero-facts">
          <div><strong>07</strong><span>STRUCTURES</span></div>
          <div><strong>07</strong><span>UNIT CLASSES</span></div>
          <div><strong>01</strong><span>ORBITAL STRIKE</span></div>
          <div><strong>∞</strong><span>WAYS TO WIN</span></div>
        </div>
      </section>
      <aside class="brief-panel" aria-label="Field brief">
        <div class="brief-head"><span>FIELD BRIEF // 01</span><i>LIVE</i></div>
        <div class="radar-box" aria-hidden="true">
          <div class="radar-ring r1"></div><div class="radar-ring r2"></div><div class="radar-ring r3"></div>
          <div class="radar-axis a"></div><div class="radar-axis b"></div>
          <div class="radar-sweep"></div>
          <span class="radar-blip b1"></span><span class="radar-blip b2"></span><span class="radar-blip enemy b3"></span><span class="radar-blip enemy b4"></span>
          <span class="radar-tag t1">VANGUARD</span><span class="radar-tag t2 enemy">CRIMSON</span>
        </div>
        <h3>OPERATION <span>IRON VEIL</span></h3>
        <p>The Dominion has fortified Sector 07 around a vast Aetherium field. Establish your forward base, build a strike force, and remove their command presence.</p>
        <ul class="brief-list">
          <li><span>01</span><div><strong>Extract</strong>Aetherium fuels every structure, tank, and tactic.</div></li>
          <li><span>02</span><div><strong>Fortify</strong>Fusion Plants power your base. Sentinel Turrets hold the line.</div></li>
          <li><span>03</span><div><strong>Dominate</strong>Unlock the Radar Uplink and call down an Orbital Strike.</div></li>
        </ul>
        <div class="brief-foot"><span>VANGUARD INITIATIVE</span><i>VS</i><em>CRIMSON DOMINION</em></div>
      </aside>
    </main>
    <footer class="menu-foot">
      <span>© 2089 VANGUARD TACTICAL SYSTEMS · ALL SECTORS MONITORED</span>
      <span>ARROWS PAN · WHEEL ZOOM · RMB COMMAND · TAB CATALOG</span>
    </footer>
  </div>

  <div id="modal-root" class="modal-root hidden" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-backdrop" id="modal-backdrop"></div>
    <div class="modal-card" id="modal-card"></div>
  </div>
  `;
}
