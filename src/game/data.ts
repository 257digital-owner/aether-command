// Core definitions for Aether Command.

export type Team = 'player' | 'enemy';
export type DifficultyId = 'cadet' | 'veteran' | 'commander';
export type DamageType = 'bullet' | 'rocket' | 'shell' | 'artillery' | 'grenade' | 'pulse';
export type ArmorClass = 'infantry' | 'vehicle' | 'building';
export type UnitCategory = 'infantry' | 'vehicle';
export type UnitTypeId = 'rifleman' | 'rocketeer' | 'grenadier' | 'buggy' | 'titan' | 'juggernaut' | 'harvester';
export type BuildingTypeId = 'hub' | 'power' | 'refinery' | 'barracks' | 'factory' | 'radar' | 'turret';

export interface UnitDef {
  id: UnitTypeId;
  name: string;
  role: string;
  blurb: string;
  cost: number;
  buildTime: number;
  hp: number;
  speed: number;
  range: number;
  damage: number;
  cooldown: number;
  damageType: DamageType;
  splash?: number;
  sight: number;
  category: UnitCategory;
  radius: number;
  projSpeed?: number;
  turret?: boolean;
  cargo?: number;
  prereq?: BuildingTypeId;
  icon: string;
}

export interface BuildingWeapon {
  damage: number;
  cooldown: number;
  range: number;
  damageType: DamageType;
  projSpeed?: number;
  splash?: number;
}

export interface BuildingDef {
  id: BuildingTypeId;
  name: string;
  role: string;
  blurb: string;
  cost: number;
  buildTime: number;
  hp: number;
  w: number;
  h: number;
  power: number;
  sight: number;
  prereq?: BuildingTypeId;
  icon: string;
  weapon?: BuildingWeapon;
  buildable: boolean;
  barHeight: number;
}

export const UNIT_ORDER: UnitTypeId[] = ['rifleman', 'rocketeer', 'grenadier', 'buggy', 'titan', 'juggernaut', 'harvester'];

export const UNITS: Record<UnitTypeId, UnitDef> = {
  rifleman: {
    id: 'rifleman', name: 'Rifleman', role: 'Line Infantry', icon: 'rifleman',
    blurb: 'Cheap, dependable rifle squad core. Strong against infantry, weak against armor.',
    cost: 120, buildTime: 3.2, hp: 145, speed: 1.95, range: 3.8, damage: 14, cooldown: 0.55,
    damageType: 'bullet', sight: 6.5, category: 'infantry', radius: 0.26,
  },
  rocketeer: {
    id: 'rocketeer', name: 'Rocketeer', role: 'Anti-Armor Infantry', icon: 'rocketeer',
    blurb: 'Shoulder-launched rockets tear through vehicles and structures. Keep behind the front line.',
    cost: 240, buildTime: 5.0, hp: 125, speed: 1.65, range: 4.9, damage: 46, cooldown: 1.75,
    damageType: 'rocket', sight: 7.0, category: 'infantry', radius: 0.28, projSpeed: 7.8,
  },
  grenadier: {
    id: 'grenadier', name: 'Grenadier', role: 'Area Denial', icon: 'grenadier',
    blurb: 'Lobs fragmentation grenades that punish clustered infantry. Limited effect on armor.',
    cost: 210, buildTime: 4.4, hp: 140, speed: 1.7, range: 4.6, damage: 32, cooldown: 1.5,
    damageType: 'grenade', splash: 1.3, sight: 6.5, category: 'infantry', radius: 0.28, projSpeed: 4.2,
  },
  buggy: {
    id: 'buggy', name: 'Ranger Buggy', role: 'Fast Recon', icon: 'buggy',
    blurb: 'Very fast scout with a light autocannon. Ideal for scouting and chasing harvesters.',
    cost: 320, buildTime: 5.2, hp: 240, speed: 2.95, range: 4.3, damage: 18, cooldown: 0.42,
    damageType: 'bullet', sight: 8.6, category: 'vehicle', radius: 0.33,
  },
  titan: {
    id: 'titan', name: 'Titan MBT', role: 'Main Battle Tank', icon: 'titan',
    blurb: 'Your armored backbone. Heavy cannon, solid protection, and a rotating turret.',
    cost: 650, buildTime: 8.8, hp: 590, speed: 1.35, range: 5.2, damage: 74, cooldown: 1.7,
    damageType: 'shell', splash: 0.35, sight: 7.2, category: 'vehicle', radius: 0.42, projSpeed: 12, turret: true,
  },
  juggernaut: {
    id: 'juggernaut', name: 'Juggernaut', role: 'Siege Artillery', icon: 'juggernaut',
    blurb: 'Long-range artillery. Outranges turrets and crushes buildings, but is slow and fragile alone.',
    cost: 950, buildTime: 12, hp: 440, speed: 0.86, range: 8.6, damage: 115, cooldown: 3.6,
    damageType: 'artillery', splash: 1.95, sight: 8.8, category: 'vehicle', radius: 0.46, projSpeed: 5.5, turret: true, prereq: 'radar',
  },
  harvester: {
    id: 'harvester', name: 'Harvester', role: 'Aetherium Logistics', icon: 'harvester',
    blurb: 'Automatically mines Aetherium and returns it to the nearest Refinery. Unarmed.',
    cost: 900, buildTime: 10, hp: 720, speed: 1.5, range: 0, damage: 0, cooldown: 0,
    damageType: 'bullet', sight: 5.5, category: 'vehicle', radius: 0.46, cargo: 300,
  },
};

export const BUILDING_ORDER: BuildingTypeId[] = ['power', 'refinery', 'barracks', 'factory', 'turret', 'radar', 'hub'];

export const BUILDINGS: Record<BuildingTypeId, BuildingDef> = {
  hub: {
    id: 'hub', name: 'Command Hub', role: 'Base Command', icon: 'hub',
    blurb: 'Heart of your operation. Provides power and command uplink. Lose it and the sector falls.',
    cost: 0, buildTime: 0, hp: 2800, w: 3, h: 3, power: 60, sight: 10, buildable: false, barHeight: 86,
  },
  power: {
    id: 'power', name: 'Fusion Plant', role: 'Power Generation', icon: 'power',
    blurb: 'Adds +150 power to the grid. Low power slows all production.',
    cost: 300, buildTime: 5, hp: 650, w: 2, h: 2, power: 150, sight: 5.5, buildable: true, barHeight: 56,
  },
  refinery: {
    id: 'refinery', name: 'Refinery', role: 'Resource Processing', icon: 'refinery',
    blurb: 'Processes Aetherium and includes one free Harvester. Build more for a stronger economy.',
    cost: 850, buildTime: 7.5, hp: 950, w: 3, h: 2, power: -40, sight: 6.5, buildable: true, barHeight: 54,
  },
  barracks: {
    id: 'barracks', name: 'Barracks', role: 'Infantry Production', icon: 'barracks',
    blurb: 'Trains Riflemen, Rocketeers, and Grenadiers.',
    cost: 400, buildTime: 5, hp: 700, w: 2, h: 2, power: -30, sight: 6.5, buildable: true, barHeight: 46,
  },
  factory: {
    id: 'factory', name: 'War Factory', role: 'Vehicle Production', icon: 'factory',
    blurb: 'Builds Rangers, Titan tanks, Juggernauts, and replacement Harvesters.',
    cost: 900, buildTime: 8, hp: 1150, w: 3, h: 2, power: -60, sight: 6.5, buildable: true, barHeight: 50,
  },
  radar: {
    id: 'radar', name: 'Radar Uplink', role: 'Advanced Tech', icon: 'radar',
    blurb: 'Unlocks the Juggernaut siege artillery and the Orbital Strike. Requires a War Factory.',
    cost: 700, buildTime: 7, hp: 750, w: 2, h: 2, power: -80, sight: 11, prereq: 'factory', buildable: true, barHeight: 82,
  },
  turret: {
    id: 'turret', name: 'Sentinel Turret', role: 'Base Defense', icon: 'turret',
    blurb: 'Automated pulse cannon. Excellent against ground units and a strong deterrent.',
    cost: 450, buildTime: 4.5, hp: 560, w: 1, h: 1, power: -25, sight: 7.6, buildable: true, barHeight: 34,
    weapon: { damage: 38, cooldown: 0.95, range: 6.3, damageType: 'pulse', projSpeed: 0 },
  },
};

export const VISIBLE_BUILDINGS: BuildingTypeId[] = ['power', 'refinery', 'barracks', 'factory', 'turret', 'radar'];
export const INFANTRY_TYPES: UnitTypeId[] = ['rifleman', 'rocketeer', 'grenadier'];
export const VEHICLE_TYPES: UnitTypeId[] = ['buggy', 'titan', 'juggernaut', 'harvester'];
export const PLAYER_FACTIONS = { player: 'Vanguard Initiative', enemy: 'Crimson Dominion' } as const;

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  tagline: string;
  detail: string;
  playerCredits: number;
  aiCredits: number;
  aiIncome: number;
  aiProdInterval: number;
  aiProdSpeed: number;
  aiCap: number;
  firstWave: number;
  waveInterval: number;
  waveSize: number;
  trickle: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  cadet: {
    id: 'cadet', name: 'CADET', tagline: 'Learn the front',
    detail: 'Relaxed enemy tempo and +500 starting credits. Recommended for a first deployment.',
    playerCredits: 3500, aiCredits: 1600, aiIncome: 0.9, aiProdInterval: 7.2, aiProdSpeed: 1.15,
    aiCap: 12, firstWave: 105, waveInterval: 105, waveSize: 3, trickle: 3,
  },
  veteran: {
    id: 'veteran', name: 'VETERAN', tagline: 'A fair fight',
    detail: 'The Dominion expands steadily and tests your defenses with growing strike waves. The intended experience.',
    playerCredits: 3000, aiCredits: 2100, aiIncome: 1.0, aiProdInterval: 6.2, aiProdSpeed: 1.0,
    aiCap: 18, firstWave: 85, waveInterval: 85, waveSize: 3, trickle: 5,
  },
  commander: {
    id: 'commander', name: 'COMMANDER', tagline: 'No margin for error',
    detail: 'Faster production, heavier strike waves, and fewer starting credits. For seasoned tacticians.',
    playerCredits: 2600, aiCredits: 2800, aiIncome: 1.25, aiProdInterval: 4.8, aiProdSpeed: 0.84,
    aiCap: 26, firstWave: 60, waveInterval: 62, waveSize: 4, trickle: 9,
  },
};

export const DAMAGE_MULT: Record<DamageType, Record<ArmorClass, number>> = {
  bullet: { infantry: 1.0, vehicle: 0.5, building: 0.25 },
  rocket: { infantry: 0.55, vehicle: 1.25, building: 1.0 },
  shell: { infantry: 0.6, vehicle: 1.0, building: 0.85 },
  artillery: { infantry: 0.8, vehicle: 1.0, building: 1.5 },
  grenade: { infantry: 1.15, vehicle: 0.55, building: 0.65 },
  pulse: { infantry: 1.0, vehicle: 0.85, building: 0.5 },
};

export const COLORS = {
  player: {
    primary: '#5fe3ff', secondary: '#1b93c4', dark: '#0d3341', glow: '#b6f6ff', warm: '#ffc15a',
    hullTop: '#3b5662', hullLeft: '#14242c', hullRight: '#243a45', hullTrim: '#5f8290', hullDark: '#0d181e', pad: '#16252d',
  },
  enemy: {
    primary: '#ff6559', secondary: '#bf3238', dark: '#3d1318', glow: '#ffc2b0', warm: '#ffb347',
    hullTop: '#4b3a3f', hullLeft: '#21171a', hullRight: '#34262b', hullTrim: '#7b5f66', hullDark: '#1a1012', pad: '#28191c',
  },
} as const;

export const STRIKE = {
  cooldown: 70,
  radius: 2.25,
  blastRadius: 1.9,
  blastDamage: 145,
  blasts: 7,
  spread: 1.8,
  duration: 2.6,
};

export const START_CREDITS = 3000;
