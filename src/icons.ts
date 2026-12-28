// Crisp inline line-art icons for the interface.

const wrap = (body: string): string =>
  `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS: Record<string, string> = {
  brand: wrap('<path d="M16 2.5 28 9v14l-12 6.5L4 23V9z"/><path d="M16 8.5 22.5 12v8L16 23.5 9.5 20v-8z"/><path d="M16 13.5 18.8 15v3L16 19.5 13.2 18v-3z" fill="currentColor" stroke="none"/>'),
  hub: wrap('<path d="M16 3.5 27 9.5v13L16 28.5 5 22.5v-13z"/><path d="M16 9.5l6 3.3v6.4l-6 3.3-6-3.3v-6.4z"/><path d="M16 3.5v6M23 25.6l-5-3.1"/><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none"/>'),
  power: wrap('<path d="M10 27h12M11 14h9l3 13H8z"/><path d="M12 14c0-4 2-6 3.5-9 1.5 3 3.5 5 3.5 9"/><path d="M21 3l-4 6h4l-2 5 6-7h-4z" fill="currentColor" stroke="none"/>'),
  refinery: wrap('<path d="M5 27V15l5-3v15M10 27V9h6v18M16 27h11V17l-5-4h-6"/><path d="M20 17h4v4h-4z"/><path d="M23 5l3 4-3 4-3-4z" fill="currentColor" stroke="none"/><path d="M4 27h24"/>'),
  barracks: wrap('<path d="M5 27V14l11-7 11 7v13z"/><path d="M5 14h22M18 27v-8h5v8"/><path d="M13 19h3v3h-3zM13 14h4"/><path d="M24 7V2l5 2-5 2" fill="currentColor" stroke="none"/>'),
  factory: wrap('<path d="M4 27V12l6 3V9l6 4V8l7 4 5 3v12z"/><path d="M8 27v-6h7v6M18 16h7v5h-7z"/><circle cx="21.5" cy="18.5" r="1.6"/><path d="M3 27h26"/>'),
  radar: wrap('<path d="M16 27V15M10 27h12l-2-5h-8z"/><path d="M9 9c1-4 5-6 9-6M7 12c1-6 7-10 13-9"/><path d="M20 5c5 2 7 6 6 12"/><path d="M16 15 26 8" stroke-width="2.2"/><circle cx="16" cy="15" r="2" fill="currentColor" stroke="none"/>'),
  turret: wrap('<path d="M7 27h18l-3-9H10z"/><path d="M11 18V9h10v9"/><path d="M15 9V3M20 9V3M13 12h8"/><circle cx="16" cy="14" r="2" fill="currentColor" stroke="none"/><path d="M3 22l3-1M29 22l-3-1"/>'),
  rifleman: wrap('<circle cx="15" cy="7.5" r="4"/><path d="M10 13h10l2 9H8z"/><path d="M12 22v7M19 22l1 7M21 16l8-3M23 13l5 2"/><path d="M10 28h4M19 28h4"/>'),
  rocketeer: wrap('<circle cx="13" cy="8" r="4"/><path d="M8 13h10l2 9H6z"/><path d="M11 22v7M18 22l1 7M20 15l9-8M24 11l4 4"/><path d="M27 4l3 1-1 3" fill="currentColor" stroke="none"/>'),
  grenadier: wrap('<circle cx="14" cy="8" r="4"/><path d="M9 13h10l2 10H7z"/><path d="M11 23v6M18 23l1 6M20 17l5-1"/><circle cx="26" cy="13" r="4"/><path d="M26 7v2M26 17v2M20 13h2M30 13h2"/>'),
  buggy: wrap('<path d="M3 22l3-8h7l4-4h7l3 5h3v7z"/><path d="M11 14l3-4h5l3 4" /><circle cx="8" cy="23" r="3"/><circle cx="24" cy="23" r="3"/><path d="M18 10V6h4M3 19h25"/>'),
  titan: wrap('<path d="M4 22l3-7h18l4 3v5z"/><circle cx="8" cy="24" r="2.4"/><circle cx="13" cy="24" r="2.4"/><circle cx="20" cy="24" r="2.4"/><circle cx="25" cy="24" r="2.4"/><path d="M9 15V11h10v4M19 13h10"/><path d="M22 11v4"/>'),
  juggernaut: wrap('<path d="M3 23l4-7h17l4 3v5z"/><circle cx="7" cy="25" r="2.2"/><circle cx="12" cy="25" r="2.2"/><circle cx="19" cy="25" r="2.2"/><circle cx="24" cy="25" r="2.2"/><path d="M12 16l5-6M25 10l5-3M26 13l4-2M27 16l3-1"/><path d="M15 12h7v5h-7z"/>'),
  harvester: wrap('<path d="M3 23l2-9h10l3-3h7l4 5v7z"/><path d="M16 14h10v9H16z"/><circle cx="8" cy="24" r="3"/><circle cx="23" cy="24" r="3"/><path d="M19 17l2-2 2 2-2 3z" fill="currentColor" stroke="none"/><path d="M10 14v5h4"/>'),
  strike: wrap('<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="4"/><path d="M16 2v8M16 22v8M2 16h8M22 16h8"/><path d="M16 8v5l3 3"/>'),
  attack: wrap('<circle cx="16" cy="16" r="8"/><path d="M16 3v7M16 22v7M3 16h7M22 16h7"/><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none"/>'),
  stop: wrap('<rect x="9" y="9" width="14" height="14" rx="1"/><path d="M5 16h4M23 16h4M16 5v4M16 23v4"/>'),
  harvest: wrap('<path d="M16 4l6 8-6 8-6-8z"/><path d="M8 22l4 3M24 22l-4 3M16 24v5"/><path d="M16 8l2.5 4L16 16l-2.5-4z" fill="currentColor" stroke="none"/>'),
  shield: wrap('<path d="M16 3l10 4v8c0 6-4 10-10 14C10 25 6 21 6 15V7z"/><path d="M11 15l4 4 6-8"/>'),
  lock: wrap('<rect x="7" y="14" width="18" height="13" rx="2"/><path d="M11 14v-3a5 5 0 0 1 10 0v3M16 20v3"/>'),
  sound: wrap('<path d="M5 12h5l6-5v18l-6-5H5z"/><path d="M20 11c2 2 2 8 0 10M23 7c4 4 4 14 0 18"/>'),
  mute: wrap('<path d="M5 12h5l6-5v18l-6-5H5z"/><path d="M21 12l6 8M27 12l-6 8"/>'),
  menu: wrap('<path d="M5 8h22M5 16h22M5 24h22"/>'),
  fullscreen: wrap('<path d="M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7"/>'),
  pause: wrap('<rect x="8" y="6" width="5" height="20" rx="1"/><rect x="19" y="6" width="5" height="20" rx="1"/>'),
  play: wrap('<path d="M9 5l17 11L9 27z"/>'),
  restart: wrap('<path d="M26 16a10 10 0 1 1-3-7.5"/><path d="M26 5v6h-6"/>'),
  home: wrap('<path d="M4 15 16 5l12 10"/><path d="M7 13v14h7v-8h4v8h7V13"/>'),
  close: wrap('<path d="M7 7l18 18M25 7 7 25"/>'),
  mouse: wrap('<rect x="7" y="4" width="18" height="24" rx="9"/><path d="M16 4v9M7 14h18"/>'),
  clock: wrap('<circle cx="16" cy="16" r="11"/><path d="M16 9v8l5 3"/>'),
  warning: wrap('<path d="M16 4 29 27H3z"/><path d="M16 12v7M16 22.5v.5"/>'),
  check: wrap('<path d="M6 17l6 6L26 8"/>'),
  help: wrap('<circle cx="16" cy="16" r="12"/><path d="M12 12a4 4 0 1 1 6 3.5c-1.2.7-2 1.4-2 3M16 22v.5"/>'),
  network: wrap('<circle cx="7" cy="23" r="3.2"/><circle cx="16" cy="8" r="3.2"/><circle cx="25" cy="23" r="3.2"/><path d="M9.2 20.2l4.8-8.2M22.8 20.2 18 12M10.2 23h11.6"/><circle cx="16" cy="23" r="1.4" fill="currentColor" stroke="none"/>'),
};

export function icon(name: string): string {
  return ICONS[name] ?? ICONS.help;
}
