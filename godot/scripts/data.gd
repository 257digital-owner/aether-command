class_name AethData
extends RefCounted
## Game definitions for Aether Command (Godot port of src/game/data.ts).

const UNIT_ORDER: Array[String] = ["rifleman", "rocketeer", "grenadier", "buggy", "titan", "juggernaut", "harvester"]
const BUILDING_ORDER: Array[String] = ["power", "refinery", "barracks", "factory", "turret", "radar"]
const INFANTRY_TYPES: Array[String] = ["rifleman", "rocketeer", "grenadier"]
const VEHICLE_TYPES: Array[String] = ["buggy", "titan", "juggernaut", "harvester"]

const PLAYER_FACTION := "Vanguard Initiative"
const ENEMY_FACTION := "Crimson Dominion"
const START_CREDITS := 3000
const MAX_QUEUE := 5

const UNITS := {
	"rifleman": {
		"name": "Rifleman", "role": "Line Infantry", "icon": "R",
		"blurb": "Cheap, dependable rifle squad core. Strong against infantry, weak against armor.",
		"cost": 120, "build_time": 3.2, "hp": 145.0, "speed": 1.95, "range": 3.8, "damage": 14.0,
		"cooldown": 0.55, "damage_type": "bullet", "splash": 0.0, "sight": 6.5, "category": "infantry",
		"radius": 0.26, "proj_speed": 0.0, "turret": false, "cargo": 0.0, "prereq": "",
	},
	"rocketeer": {
		"name": "Rocketeer", "role": "Anti-Armor Infantry", "icon": "K",
		"blurb": "Shoulder-launched rockets tear through vehicles and structures. Keep behind the front line.",
		"cost": 240, "build_time": 5.0, "hp": 125.0, "speed": 1.65, "range": 4.9, "damage": 46.0,
		"cooldown": 1.75, "damage_type": "rocket", "splash": 0.0, "sight": 7.0, "category": "infantry",
		"radius": 0.28, "proj_speed": 7.8, "turret": false, "cargo": 0.0, "prereq": "",
	},
	"grenadier": {
		"name": "Grenadier", "role": "Area Denial", "icon": "G",
		"blurb": "Lobs fragmentation grenades that punish clustered infantry. Limited effect on armor.",
		"cost": 210, "build_time": 4.4, "hp": 140.0, "speed": 1.70, "range": 4.6, "damage": 32.0,
		"cooldown": 1.5, "damage_type": "grenade", "splash": 1.3, "sight": 6.5, "category": "infantry",
		"radius": 0.28, "proj_speed": 4.2, "turret": false, "cargo": 0.0, "prereq": "",
	},
	"buggy": {
		"name": "Ranger Buggy", "role": "Fast Recon", "icon": "B",
		"blurb": "Very fast scout with a light autocannon. Ideal for scouting and chasing harvesters.",
		"cost": 320, "build_time": 5.2, "hp": 240.0, "speed": 2.95, "range": 4.3, "damage": 18.0,
		"cooldown": 0.42, "damage_type": "bullet", "splash": 0.0, "sight": 8.6, "category": "vehicle",
		"radius": 0.33, "proj_speed": 0.0, "turret": false, "cargo": 0.0, "prereq": "",
	},
	"titan": {
		"name": "Titan MBT", "role": "Main Battle Tank", "icon": "T",
		"blurb": "Your armored backbone. Heavy cannon, solid protection, and a rotating turret.",
		"cost": 650, "build_time": 8.8, "hp": 590.0, "speed": 1.35, "range": 5.2, "damage": 74.0,
		"cooldown": 1.7, "damage_type": "shell", "splash": 0.35, "sight": 7.2, "category": "vehicle",
		"radius": 0.42, "proj_speed": 12.0, "turret": true, "cargo": 0.0, "prereq": "",
	},
	"juggernaut": {
		"name": "Juggernaut", "role": "Siege Artillery", "icon": "J",
		"blurb": "Long-range artillery. Outranges turrets and crushes buildings, but is slow and fragile alone.",
		"cost": 950, "build_time": 12.0, "hp": 440.0, "speed": 0.86, "range": 8.6, "damage": 115.0,
		"cooldown": 3.6, "damage_type": "artillery", "splash": 1.95, "sight": 8.8, "category": "vehicle",
		"radius": 0.46, "proj_speed": 5.5, "turret": true, "cargo": 0.0, "prereq": "radar",
	},
	"harvester": {
		"name": "Harvester", "role": "Aetherium Logistics", "icon": "H",
		"blurb": "Automatically mines Aetherium and returns it to the nearest Refinery. Unarmed.",
		"cost": 900, "build_time": 10.0, "hp": 720.0, "speed": 1.5, "range": 0.0, "damage": 0.0,
		"cooldown": 0.0, "damage_type": "bullet", "splash": 0.0, "sight": 5.5, "category": "vehicle",
		"radius": 0.46, "proj_speed": 0.0, "turret": false, "cargo": 300.0, "prereq": "",
	},
}

const BUILDINGS := {
	"hub": {
		"name": "Command Hub", "role": "Base Command", "icon": "C",
		"blurb": "Heart of your operation. Provides power and command uplink. Lose it and the sector falls.",
		"cost": 0, "build_time": 0.0, "hp": 2800.0, "w": 3, "h": 3, "power": 60.0, "sight": 10.0,
		"prereq": "", "buildable": false, "bar_height": 86.0, "weapon": null,
	},
	"power": {
		"name": "Fusion Plant", "role": "Power Generation", "icon": "P",
		"blurb": "Adds +150 power to the grid. Low power slows all production.",
		"cost": 300, "build_time": 5.0, "hp": 650.0, "w": 2, "h": 2, "power": 150.0, "sight": 5.5,
		"prereq": "", "buildable": true, "bar_height": 56.0, "weapon": null,
	},
	"refinery": {
		"name": "Refinery", "role": "Resource Processing", "icon": "R",
		"blurb": "Processes Aetherium and includes one free Harvester. Build more for a stronger economy.",
		"cost": 850, "build_time": 7.5, "hp": 950.0, "w": 3, "h": 2, "power": -40.0, "sight": 6.5,
		"prereq": "", "buildable": true, "bar_height": 54.0, "weapon": null,
	},
	"barracks": {
		"name": "Barracks", "role": "Infantry Production", "icon": "B",
		"blurb": "Trains Riflemen, Rocketeers, and Grenadiers.",
		"cost": 400, "build_time": 5.0, "hp": 700.0, "w": 2, "h": 2, "power": -30.0, "sight": 6.5,
		"prereq": "", "buildable": true, "bar_height": 46.0, "weapon": null,
	},
	"factory": {
		"name": "War Factory", "role": "Vehicle Production", "icon": "F",
		"blurb": "Builds Rangers, Titan tanks, Juggernauts, and replacement Harvesters.",
		"cost": 900, "build_time": 8.0, "hp": 1150.0, "w": 3, "h": 2, "power": -60.0, "sight": 6.5,
		"prereq": "", "buildable": true, "bar_height": 50.0, "weapon": null,
	},
	"radar": {
		"name": "Radar Uplink", "role": "Advanced Tech", "icon": "D",
		"blurb": "Unlocks the Juggernaut siege artillery and the Orbital Strike. Requires a War Factory.",
		"cost": 700, "build_time": 7.0, "hp": 750.0, "w": 2, "h": 2, "power": -80.0, "sight": 11.0,
		"prereq": "factory", "buildable": true, "bar_height": 82.0, "weapon": null,
	},
	"turret": {
		"name": "Sentinel Turret", "role": "Base Defense", "icon": "S",
		"blurb": "Automated pulse cannon. Excellent against ground units and a strong deterrent.",
		"cost": 450, "build_time": 4.5, "hp": 560.0, "w": 1, "h": 1, "power": -25.0, "sight": 7.6,
		"prereq": "", "buildable": true, "bar_height": 34.0,
		"weapon": {"damage": 38.0, "cooldown": 0.95, "range": 6.3, "damage_type": "pulse", "proj_speed": 0.0, "splash": 0.0},
	},
}

const DIFFICULTIES := {
	"cadet": {
		"name": "CADET", "tagline": "Learn the front",
		"detail": "Relaxed enemy tempo and +500 starting credits. Recommended for a first deployment.",
		"player_credits": 3500.0, "ai_credits": 1600.0, "ai_income": 0.9, "ai_prod_interval": 7.2,
		"ai_prod_speed": 1.15, "ai_cap": 12, "first_wave": 105.0, "wave_interval": 105.0,
		"wave_size": 3, "trickle": 3.0,
	},
	"veteran": {
		"name": "VETERAN", "tagline": "A fair fight",
		"detail": "The Dominion expands steadily and tests your defenses with growing strike waves. The intended experience.",
		"player_credits": 3000.0, "ai_credits": 2100.0, "ai_income": 1.0, "ai_prod_interval": 6.2,
		"ai_prod_speed": 1.0, "ai_cap": 18, "first_wave": 85.0, "wave_interval": 85.0,
		"wave_size": 3, "trickle": 5.0,
	},
	"commander": {
		"name": "COMMANDER", "tagline": "No margin for error",
		"detail": "Faster production, heavier strike waves, and fewer starting credits. For seasoned tacticians.",
		"player_credits": 2600.0, "ai_credits": 2800.0, "ai_income": 1.25, "ai_prod_interval": 4.8,
		"ai_prod_speed": 0.84, "ai_cap": 26, "first_wave": 60.0, "wave_interval": 62.0,
		"wave_size": 4, "trickle": 9.0,
	},
}

const DAMAGE_MULT := {
	"bullet": {"infantry": 1.0, "vehicle": 0.5, "building": 0.25},
	"rocket": {"infantry": 0.55, "vehicle": 1.25, "building": 1.0},
	"shell": {"infantry": 0.6, "vehicle": 1.0, "building": 0.85},
	"artillery": {"infantry": 0.8, "vehicle": 1.0, "building": 1.5},
	"grenade": {"infantry": 1.15, "vehicle": 0.55, "building": 0.65},
	"pulse": {"infantry": 1.0, "vehicle": 0.85, "building": 0.5},
}

const STRIKE := {
	"cooldown": 70.0, "radius": 2.25, "blast_radius": 1.9, "blast_damage": 145.0,
	"blasts": 7, "spread": 1.8, "duration": 2.6,
}

const COLORS := {
	"player": {
		"primary": Color("5fe3ff"), "secondary": Color("1b93c4"), "dark": Color("0d3341"),
		"glow": Color("b6f6ff"), "warm": Color("ffc15a"),
		"hull_top": Color("3b5662"), "hull_left": Color("14242c"), "hull_right": Color("243a45"),
		"hull_trim": Color("5f8290"), "hull_dark": Color("0d181e"), "pad": Color("16252d"),
	},
	"enemy": {
		"primary": Color("ff6559"), "secondary": Color("bf3238"), "dark": Color("3d1318"),
		"glow": Color("ffc2b0"), "warm": Color("ffb347"),
		"hull_top": Color("4b3a3f"), "hull_left": Color("21171a"), "hull_right": Color("34262b"),
		"hull_trim": Color("7b5f66"), "hull_dark": Color("1a1012"), "pad": Color("28191c"),
	},
}

const TERRAIN_GROUND := 0
const TERRAIN_ROCK := 1
const TERRAIN_WATER := 2
const TERRAIN_CRYSTAL := 3


static func other_team(team: String) -> String:
	return "enemy" if team == "player" else "player"


static func unit_producer(type: String) -> String:
	return "barracks" if UNITS[type]["category"] == "infantry" else "factory"


static func team_color(team: String) -> Dictionary:
	return COLORS.get(team, COLORS["player"])
