// Crisp inline line-art icons for the interface.
// One style everywhere: 24px viewBox, 1.75px stroke, square caps and joins.

const wrap = (body: string): string =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS: Record<string, string> = {
  brand: wrap('<path d="M12 2.2 21 7.4v9.2L12 21.8 3 16.6V7.4z"/><path d="M12 6.4 17.4 9.5v5L12 17.6 6.6 14.5v-5z"/><path d="M12 10.4 14.4 11.8v2.4L12 15.6 9.6 14.2v-2.4z" fill="currentColor" stroke="none"/>'),
  hub: wrap('<path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z"/><path d="M12 7.5 16.5 10v4L12 16.5 7.5 14v-4z"/><path d="M12 2.5v5M18.5 18.9 15 16.9"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
  power: wrap('<path d="M7 20.5h10M8 10.5h8L18 20.5H6z"/><path d="M9 10.5c0-3 1.6-4.6 3-7 1.4 2.4 3 4 3 7"/><path d="M16.5 2.5 13 7.5h3l-1.5 4 4.5-5.5h-3z" fill="currentColor" stroke="none"/>'),
  refinery: wrap('<path d="M3.5 20.5V11l3.8-2.3v11.8M7.3 20.5V6.5h4.5v14M11.8 20.5h8.7v-8L16.7 9.5h-4.9"/><path d="M15 12.5h3v3h-3z"/><path d="M17.5 3.5 19.7 6.5 17.5 9.5 15.3 6.5z" fill="currentColor" stroke="none"/><path d="M3 20.5h18.5"/>'),
  barracks: wrap('<path d="M3.5 20.5V10.5L12 5l8.5 5.5v10z"/><path d="M3.5 10.5h17M13.5 20.5v-6h3.6v6"/><path d="M9.6 14.4h2.4v2.4H9.6z"/><path d="M18 5V1.8l4 1.6-4 1.6z" fill="currentColor" stroke="none"/>'),
  factory: wrap('<path d="M3 20.5V9l4.5 2.3V6.8l4.5 3V6l5.3 3 3.2 2.3v9.2z"/><path d="M6 20.5v-4.6h5.2v4.6M13.5 12h5.2v3.8h-5.2z"/><circle cx="16.1" cy="13.9" r="1.2"/><path d="M2.5 20.5h19"/>'),
  radar: wrap('<path d="M12 20.5v-9M7.5 20.5h9l-1.5-3.8h-6z"/><path d="M6.8 6.8a7.5 7.5 0 0 1 13 2.5M5.2 9a10 10 0 0 1 16.5-1"/><path d="M15 3.8c3.8 1.5 5.3 4.5 4.5 9"/><path d="m12 11.5 7.4-5.2"/><circle cx="12" cy="11.5" r="1.5" fill="currentColor" stroke="none"/>'),
  turret: wrap('<path d="M5.3 20.5h13.4l-2.2-6.8H7.5z"/><path d="M8.2 13.7V6.8h7.6v6.9"/><path d="M11.2 6.8V2.2M15.2 6.8V2.2M9.8 9h4.4"/><circle cx="12" cy="10.5" r="1.5" fill="currentColor" stroke="none"/><path d="m2.2 16.6 2.2-.8M21.8 16.6l-2.2-.8"/>'),
  rifleman: wrap('<circle cx="11.2" cy="5.6" r="3"/><path d="M7.5 9.8h7.5l1.5 6.8H6z"/><path d="M9 16.6v5.2M14.2 16.6l.8 5.2M15.8 12l6-2.2M17.2 9.8l3.8 1.6"/><path d="M7.5 21h3M14.2 21h3"/>'),
  rocketeer: wrap('<circle cx="9.8" cy="6" r="3"/><path d="M6 10h7.5l1.5 6.8H4.5z"/><path d="M8.2 16.8V22M13.4 16.8l.8 5.2M15 11.2l6.8-6M18 8.2l3 3"/><path d="m20.2 3 2.4.8-.8 2.4z" fill="currentColor" stroke="none"/>'),
  grenadier: wrap('<circle cx="10.5" cy="6" r="3"/><path d="M6.8 10h7.5l1.5 7.5H5.2z"/><path d="M8.2 17.5V22M13.4 17.5l.8 4.5M15 12.8l3.8-.8"/><circle cx="19.5" cy="9.8" r="3"/><path d="M19.5 5.2v1.4M19.5 13v1.4M15 9.8h1.4M22.6 9.8H24"/>'),
  buggy: wrap('<path d="M2.2 16.5 4.5 10.5h5.2L12.8 7.5h5.2L20.2 11h1.6v5.5z"/><path d="M8.2 10.5 10.5 7.5h3.8l2.2 3"/><circle cx="6" cy="17.2" r="2.2"/><circle cx="18" cy="17.2" r="2.2"/><path d="M13.5 7.5V4.5h3M2.2 14.2h19.6"/>'),
  titan: wrap('<path d="M3 16.5 5.2 11.2h13.5l3 2.3v3z"/><circle cx="6" cy="18" r="1.8"/><circle cx="9.8" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/><circle cx="18.8" cy="18" r="1.8"/><path d="M6.8 11.2V8.2h7.5v3M14.3 9.8h7.5"/><path d="M16.5 8.2v3"/>'),
  juggernaut: wrap('<path d="M2.2 17.2 5.2 12h12.7l3 2.3v3z"/><circle cx="5.2" cy="18.8" r="1.7"/><circle cx="9" cy="18.8" r="1.7"/><circle cx="14.2" cy="18.8" r="1.7"/><circle cx="18" cy="18.8" r="1.7"/><path d="m9 12 3.8-4.5M18.8 7.5 22.5 5.2M19.5 9.8l3-.8M20.2 12l2.3-.8"/><path d="M11.2 9h5.2v3.8h-5.2z"/>'),
  harvester: wrap('<path d="M2.2 17.2 3.8 10.5h7.5l2.2-2.2h5.2l3 3.7v5.2z"/><path d="M12 10.5h7.5v6.8H12z"/><circle cx="6" cy="18" r="2.2"/><circle cx="17.2" cy="18" r="2.2"/><path d="m14.2 12.8 1.5-1.5 1.5 1.5-1.5 2.2z" fill="currentColor" stroke="none"/><path d="M7.5 10.5v3.8h3"/>'),
  strike: wrap('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6"/><path d="M12 6v4l2.2 2.2"/>'),
  attack: wrap('<circle cx="12" cy="12" r="6"/><path d="M12 2.2v5.2M12 16.6v5.2M2.2 12h5.2M16.6 12h5.2"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  stop: wrap('<rect x="6.8" y="6.8" width="10.4" height="10.4"/><path d="M3.8 12h3M17.2 12h3M12 3.8v3M12 17.2v3"/>'),
  harvest: wrap('<path d="M12 3 16.5 9 12 15 7.5 9z"/><path d="M6 16.5l3 2.2M18 16.5l-3 2.2M12 18v3.8"/><path d="M12 6l1.9 3L12 12l-1.9-3z" fill="currentColor" stroke="none"/>'),
  shield: wrap('<path d="M12 2.2 19.5 5.2v6c0 4.5-3 7.5-7.5 10.5C7.5 18.7 4.5 15.7 4.5 11.2v-6z"/><path d="m8.2 11.2 3 3 4.5-6"/>'),
  lock: wrap('<rect x="5.2" y="10.5" width="13.6" height="10"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5M12 15v2.2"/>'),
  sound: wrap('<path d="M3.8 9h3.8l4.4-3.8v13.6L7.6 15H3.8z"/><path d="M15 8.2c1.5 1.5 1.5 6 0 7.5M17.2 5.2c3 3 3 10.5 0 13.5"/>'),
  mute: wrap('<path d="M3.8 9h3.8l4.4-3.8v13.6L7.6 15H3.8z"/><path d="m15.8 9 4.5 6M20.3 9l-4.5 6"/>'),
  menu: wrap('<path d="M3.8 6h16.4M3.8 12h16.4M3.8 18h16.4"/>'),
  fullscreen: wrap('<path d="M3.8 9V3.8H9M15 3.8h5.2V9M20.2 15v5.2H15M9 20.2H3.8V15"/>'),
  pause: wrap('<rect x="6" y="4.5" width="3.8" height="15"/><rect x="14.2" y="4.5" width="3.8" height="15"/>'),
  play: wrap('<path d="M6.8 3.8 20.2 12 6.8 20.2z"/>'),
  restart: wrap('<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.6"/><path d="M19.5 3.8V8.5h-4.8"/>'),
  home: wrap('<path d="M3 11.2 12 3.8l9 7.4"/><path d="M5.2 9.8V20.2h5.2v-6h3.2v6h5.2V9.8"/>'),
  close: wrap('<path d="M5.2 5.2 18.8 18.8M18.8 5.2 5.2 18.8"/>'),
  mouse: wrap('<rect x="5.2" y="3" width="13.6" height="18" rx="6.8"/><path d="M12 3v6.8M5.2 10.5h13.6"/>'),
  clock: wrap('<circle cx="12" cy="12" r="8.2"/><path d="M12 6.8v6l3.8 2.2"/>'),
  warning: wrap('<path d="M12 3 22 20.5H2z"/><path d="M12 9v5.2M12 17v.4"/>'),
  check: wrap('<path d="M4.5 12.8 9 17.2 19.5 6"/>'),
  help: wrap('<circle cx="12" cy="12" r="9"/><path d="M9 9.2a3 3 0 1 1 4.5 2.6c-.9.5-1.5 1-1.5 2.2M12 16.6v.4"/>'),
  network: wrap('<circle cx="5.2" cy="17.2" r="2.4"/><circle cx="12" cy="6" r="2.4"/><circle cx="18.8" cy="17.2" r="2.4"/><path d="m6.9 15.1 3.6-6.2M17.1 15.1l-3.6-6.2M7.6 17.2h8.8"/><circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none"/>'),
  crystal: wrap('<path d="M12 2.2 16.5 8 13.5 20.5h-3L7.5 8z"/><path d="M7.5 8h9M12 2.2v18.3"/>'),
  target: wrap('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/><path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4"/>'),
  copy: wrap('<rect x="8.2" y="8.2" width="12" height="12"/><path d="M15.8 8.2V3.8H3.8v12h4.4"/>'),
  // Build tabs
  structures: wrap('<path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z"/><path d="M12 7.5 16.5 10v4L12 16.5 7.5 14v-4z"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
  infantry: wrap('<circle cx="11.2" cy="5.6" r="3"/><path d="M7.5 9.8h7.5l1.5 6.8H6z"/><path d="M9 16.6v5.2M14.2 16.6l.8 5.2M15.8 12l6-2.2"/>'),
  armor: wrap('<path d="M3 16.5 5.2 11.2h13.5l3 2.3v3z"/><circle cx="6" cy="18" r="1.8"/><circle cx="9.8" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/><circle cx="18.8" cy="18" r="1.8"/><path d="M6.8 11.2V8.2h7.5v3M14.3 9.8h7.5"/>'),
  forward: wrap('<path d="M4 12h15M13 5.5 19.5 12 13 18.5"/>'),
};

export function icon(name: string): string {
  return ICONS[name] ?? ICONS.help;
}
