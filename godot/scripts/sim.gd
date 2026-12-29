class_name AethSim
extends RefCounted
## Skirmish simulation for Aether Command (port of the local-vs-AI part of src/game/engine.ts).

class Unit:
	var kind := "unit"
	var id: int = 0
	var team := "player"
	var type := "rifleman"
	var x := 0.0
	var y := 0.0
	var hp := 1.0
	var max_hp := 1.0
	var facing := 0.0
	var turret_facing := 0.0
	var cooldown := 0.0
	var scan_timer := 0.0
	var repath_timer := 0.0
	var path: Array = []
	var order: Dictionary = {"type": "idle"}
	var dead := false
	var hit_flash := 0.0
	var recoil := 0.0
	var walking := false
	var h_state := "idle"
	var h_tile := -1
	var refinery_id := -1
	var unload_timer := 0.0
	var cargo := 0.0
	var retry_timer := 0.0

class Building:
	var kind := "building"
	var id: int = 0
	var team := "player"
	var type := "hub"
	var tx := 0
	var ty := 0
	var w := 1
	var h := 1
	var hp := 1.0
	var max_hp := 1.0
	var complete := true
	var build_progress := 1.0
	var build_time := 0.0
	var cooldown := 0.0
	var target_id := 0
	var turret_angle := 0.0
	var scan_timer := 0.0
	var dead := false
	var hit_flash := 0.0
	var dock_tx := 0
	var dock_ty := 0

var map: AethMap
var mode := "menu"            # menu | play | won | lost
var difficulty := "veteran"
var time := 0.0
var next_id := 1
var units: Array = []
var buildings: Array = []
var credits := {"player": 0.0, "enemy": 0.0}
var power := {
	"player": {"produced": 0.0, "used": 0.0, "low": false},
	"enemy": {"produced": 0.0, "used": 0.0, "low": false},
}
var queues := {
	"player": {"infantry": [], "vehicle": []},
	"enemy": {"infantry": [], "vehicle": []},
}
var selected_ids := {}
var placing_type := ""
var attack_move_targeting := false
var strike_targeting := false
var strike_cooldowns := {"player": 0.0, "enemy": 0.0}
var strikes: Array = []
var projectiles: Array = []
var ballistics: Array = []
var alerts: Array = []
var fx: Array = []            # visual effects in isometric pixel space
var ai := {"prod_timer": 5.0, "wave_timer": 55.0, "waves_launched": 0}
var stats := {
	"credits": 0.0, "units_built": 0, "units_lost": 0, "kills": 0,
	"buildings_built": 0, "buildings_lost": 0, "strikes_used": 0,
}
var paused := false
var vision_timer := 0.0
var under_attack_at := -99.0
var low_power_warned := false
var local_team := "player"
var foe_team := "enemy"


func _init(p_map: AethMap) -> void:
	map = p_map


# ------------------------------------------------------------------ setup

func start_skirmish(diff: String) -> void:
	difficulty = diff if AethData.DIFFICULTIES.has(diff) else "veteran"
	mode = "play"
	paused = false
	_reset_world()
	var d: Dictionary = AethData.DIFFICULTIES[difficulty]
	credits = {"player": d["player_credits"], "enemy": d["ai_credits"]}
	ai = {"prod_timer": 4.5, "wave_timer": d["first_wave"], "waves_launched": 0}
	add_alert("Command Hub online. Establish your base.", "info")
	add_alert("Harvesters auto-mine Aetherium. Right-click a crystal field to redirect.", "info")


func _reset_world() -> void:
	time = 0.0
	next_id = 1
	units = []
	buildings = []
	queues = {"player": {"infantry": [], "vehicle": []}, "enemy": {"infantry": [], "vehicle": []}}
	strike_cooldowns = {"player": 0.0, "enemy": 0.0}
	selected_ids = {}
	placing_type = ""
	attack_move_targeting = false
	strike_targeting = false
	strikes = []
	projectiles = []
	ballistics = []
	alerts = []
	fx = []
	stats = {"credits": 0.0, "units_built": 0, "units_lost": 0, "kills": 0, "buildings_built": 0, "buildings_lost": 0, "strikes_used": 0}
	vision_timer = 0.0
	low_power_warned = false
	under_attack_at = -99.0
	power = {
		"player": {"produced": 0.0, "used": 0.0, "low": false},
		"enemy": {"produced": 0.0, "used": 0.0, "low": false},
	}
	map.reset()

	# Player forward operating base.
	add_building("player", "hub", 15, 39, true, true)
	add_building("player", "refinery", 11, 39, true, true)
	add_building("player", "power", 18, 38, true, true)
	add_building("player", "turret", 20, 41, true, true)
	var p_ref: Building = get_building("player", "refinery")
	spawn_unit("player", "harvester", p_ref.dock_tx + 0.5, p_ref.dock_ty + 0.5, 0.5)
	spawn_unit("player", "rifleman", 15.5, 43.5, 0.4)
	spawn_unit("player", "rifleman", 16.5, 43.5, 0.2)
	spawn_unit("player", "rocketeer", 17.5, 43.5, 0.1)

	# Crimson Dominion fortress (mirrored, plus support structures).
	add_building("enemy", "hub", 36, 12, true, true)
	add_building("enemy", "refinery", 40, 13, true, true)
	add_building("enemy", "power", 34, 14, true, true)
	add_building("enemy", "power", 34, 9, true, true)
	add_building("enemy", "barracks", 38, 9, true, true)
	add_building("enemy", "factory", 30, 14, true, true)
	add_building("enemy", "radar", 34, 18, true, true)
	add_building("enemy", "turret", 32, 17, true, true)
	add_building("enemy", "turret", 36, 16, true, true)
	var e_ref: Building = get_building("enemy", "refinery")
	spawn_unit("enemy", "harvester", e_ref.dock_tx + 0.5, e_ref.dock_ty + 0.5, 0.8)
	spawn_unit("enemy", "harvester", 41.5, 15.5, 2.2)
	spawn_unit("enemy", "rifleman", 34.5, 16.5, 2.6)
	spawn_unit("enemy", "rifleman", 35.5, 16.5, 2.6)
	spawn_unit("enemy", "rocketeer", 33.5, 16.5, 2.6)
	spawn_unit("enemy", "buggy", 33.5, 17.5, 2.4)

	# Relocate any pre-placed unit that sits on a blocked tile.
	for u in units:
		if map.blocked_at_frac(u.x, u.y):
			var np := map.nearest_passable(u.x, u.y, 12)
			if not np.is_empty():
				u.x = np["x"]
				u.y = np["y"]

	recalc_power("player", true)
	recalc_power("enemy", true)
	low_power_warned = false
	compute_vision_now()


func add_building(team: String, type: String, tx: int, ty: int, complete: bool, silent: bool) -> Building:
	var def: Dictionary = AethData.BUILDINGS[type]
	var b := Building.new()
	b.id = next_id
	next_id += 1
	b.team = team
	b.type = type
	b.tx = tx
	b.ty = ty
	b.w = def["w"]
	b.h = def["h"]
	b.hp = def["hp"]
	b.max_hp = def["hp"]
	b.complete = complete
	b.build_progress = 1.0 if complete else 0.0
	b.build_time = def["build_time"]
	b.turret_angle = -0.6 if team == "player" else 2.5
	b.dock_tx = tx
	b.dock_ty = ty
	map.set_occ(tx, ty, def["w"], def["h"], b.id)
	var dock := map.nearest_passable(tx + def["w"] / 2.0, ty + def["h"] + 0.35, 7)
	if not dock.is_empty():
		b.dock_tx = dock["tx"]
		b.dock_ty = dock["ty"]
	buildings.append(b)
	if complete:
		recalc_power(team, true)
		if not silent:
			on_building_complete(b)
	return b


func on_building_complete(b: Building) -> void:
	var def: Dictionary = AethData.BUILDINGS[b.type]
	recalc_power(b.team)
	stats["buildings_built"] += 1
	var iso := AethMap.tile_to_iso(b.tx + b.w / 2.0, b.ty + b.h / 2.0)
	spawn_ring(iso, 16.0, 70.0, AethData.team_color(b.team)["primary"], 0.5)
	for i in range(10):
		spawn_spark(Vector2(iso.x, iso.y - 10.0), 1.0)
	if b.team == local_team:
		if b.type == "radar":
			add_alert("Radar Uplink online — Orbital Strike available [F].", "good")
		elif b.type == "refinery":
			add_alert("Refinery online — Harvester deployed.", "good")
		else:
			add_alert("Construction complete: %s" % def["name"], "good")
	if b.type == "refinery":
		var h := spawn_unit(b.team, "harvester", b.dock_tx + 0.5, b.dock_ty + 0.5, randf() * 6.0)
		if b.team == "enemy":
			h.facing = 2.4
	compute_vision_now()


func spawn_unit(team: String, type: String, x: float, y: float, facing: float = 0.0) -> Unit:
	var def: Dictionary = AethData.UNITS[type]
	var u := Unit.new()
	u.id = next_id
	next_id += 1
	u.team = team
	u.type = type
	u.x = x
	u.y = y
	u.hp = def["hp"]
	u.max_hp = def["hp"]
	u.facing = facing
	u.turret_facing = facing
	u.scan_timer = randf() * 0.3
	units.append(u)
	return u


# ------------------------------------------------------------------ queries

func find_entity(id: int) -> Dictionary:
	for b in buildings:
		if b.id == id and not b.dead:
			return {"kind": "building", "id": id, "e": b}
	for u in units:
		if u.id == id and not u.dead:
			return {"kind": "unit", "id": id, "e": u}
	return {}


func is_entity_visible(e) -> bool:
	if e.team == local_team:
		return true
	if e.kind == "unit":
		return map.visible_at(e.x, e.y)
	for y in range(e.ty, e.ty + e.h):
		for x in range(e.tx, e.tx + e.w):
			if AethMap.in_bounds(x, y) and map.vis[AethMap.idx(x, y)] == 2:
				return true
	return false


func has_building(team: String, type: String, complete_only: bool = true) -> bool:
	for b in buildings:
		if b.team == team and b.type == type and not b.dead and (not complete_only or b.complete):
			return true
	return false


func get_building(team: String, type: String, complete_only: bool = true):
	for b in buildings:
		if b.team == team and b.type == type and not b.dead and (not complete_only or b.complete):
			return b
	return null


func get_incomplete_building(team: String):
	for b in buildings:
		if b.team == team and not b.complete and not b.dead:
			return b
	return null


func building_center(b: Building) -> Vector2:
	return Vector2(b.tx + b.w / 2.0, b.ty + b.h / 2.0)


func dock_center(b: Building) -> Vector2:
	return Vector2(b.dock_tx + 0.5, b.dock_ty + 0.5)


func recalc_power(team: String, quiet: bool = false) -> void:
	var produced := 0.0
	var used := 0.0
	for b in buildings:
		if b.team != team or not b.complete or b.dead:
			continue
		var p: float = AethData.BUILDINGS[b.type]["power"]
		if p > 0.0:
			produced += p
		else:
			used -= p
	var low := used > produced
	var prev_low: bool = power[team]["low"]
	power[team] = {"produced": produced, "used": used, "low": low}
	if team == local_team and mode == "play" and not quiet:
		if low and not prev_low and not low_power_warned:
			low_power_warned = true
			add_alert("Low power — production slowed. Build a Fusion Plant.", "warn")
		if not low:
			low_power_warned = false


func compute_vision_now() -> void:
	vision_timer = 0.22
	var sources: Array = []
	for b in buildings:
		if b.team != local_team or b.dead:
			continue
		var def: Dictionary = AethData.BUILDINGS[b.type]
		var c := building_center(b)
		sources.append({"x": c.x, "y": c.y, "r": def["sight"] if b.complete else minf(4.0, def["sight"])})
	for u in units:
		if u.team != local_team or u.dead:
			continue
		sources.append({"x": u.x, "y": u.y, "r": AethData.UNITS[u.type]["sight"]})
	map.compute_vision(sources)


func unit_lock_reason(type: String, team: String = "player") -> String:
	var def: Dictionary = AethData.UNITS[type]
	var producer := AethData.unit_producer(type)
	if not has_building(team, producer):
		return "Requires %s" % AethData.BUILDINGS[producer]["name"]
	if def["prereq"] != "" and not has_building(team, def["prereq"]):
		return "Requires %s" % AethData.BUILDINGS[def["prereq"]]["name"]
	if queues[team][def["category"]].size() >= AethData.MAX_QUEUE:
		return "Production queue full"
	if credits[team] < float(def["cost"]):
		return "Insufficient Aetherium"
	return ""


func building_lock_reason(type: String, team: String = "player") -> String:
	var def: Dictionary = AethData.BUILDINGS[type]
	if not def["buildable"]:
		return "Not available"
	var inc = get_incomplete_building(team)
	if inc != null:
		return "Construction bay busy (%s)" % AethData.BUILDINGS[inc.type]["name"]
	if def["prereq"] != "" and not has_building(team, def["prereq"]):
		return "Requires %s" % AethData.BUILDINGS[def["prereq"]]["name"]
	if credits[team] < float(def["cost"]):
		return "Insufficient Aetherium"
	return ""


func strike_info(team: String = "player") -> Dictionary:
	var unlocked := has_building(team, "radar")
	var cd: float = maxf(0.0, strike_cooldowns[team])
	if not unlocked:
		return {"unlocked": unlocked, "ok": false, "cooldown": cd, "reason": "Requires Radar Uplink"}
	if cd > 0.0:
		return {"unlocked": unlocked, "ok": false, "cooldown": cd, "reason": "Recharging %ds" % int(ceilf(cd))}
	if mode != "play":
		return {"unlocked": unlocked, "ok": false, "cooldown": cd, "reason": "Unavailable"}
	return {"unlocked": unlocked, "ok": true, "cooldown": cd, "reason": ""}


# ------------------------------------------------------------------ selection

func clear_selection() -> void:
	selected_ids = {}


func select_entity(id: int, additive: bool = false) -> void:
	if not additive:
		selected_ids = {}
	if additive and selected_ids.has(id):
		selected_ids.erase(id)
	else:
		selected_ids[id] = true


func selected_units() -> Array:
	var out: Array = []
	for u in units:
		if u.team == local_team and not u.dead and selected_ids.has(u.id):
			out.append(u)
	return out


func selected_buildings() -> Array:
	var out: Array = []
	for b in buildings:
		if not b.dead and selected_ids.has(b.id):
			out.append(b)
	return out


func prune_selection() -> void:
	for id in selected_ids.keys():
		if find_entity(id).is_empty():
			selected_ids.erase(id)


func pick_entity_at(tx: float, ty: float) -> Dictionary:
	var best = null
	var best_d := INF
	for u in units:
		if u.dead:
			continue
		if u.team != local_team and not is_entity_visible(u):
			continue
		var def: Dictionary = AethData.UNITS[u.type]
		var hit_r: float = def["radius"] + 0.34
		var d := Vector2(u.x - tx, u.y - ty).length()
		if d <= hit_r and d < best_d:
			best_d = d
			best = u
	if best != null:
		return {"kind": "unit", "id": best.id, "e": best}
	for b in buildings:
		if b.dead:
			continue
		if b.team != local_team and not is_entity_visible(b):
			continue
		if tx >= b.tx - 0.08 and tx <= b.tx + b.w + 0.08 and ty >= b.ty - 0.08 and ty <= b.ty + b.h + 0.08:
			return {"kind": "building", "id": b.id, "e": b}
	return {}


# ------------------------------------------------------------------ commands

func _formation(center_tx: float, center_ty: float, count: int) -> Array:
	var out: Array = []
	var offsets: Array = [Vector2(0, 0)]
	var r := 1
	while offsets.size() < count + 8:
		for dy in range(-r, r + 1):
			for dx in range(-r, r + 1):
				if maxi(absi(dx), absi(dy)) == r:
					offsets.append(Vector2(dx, dy))
		r += 1
	for i in range(count):
		var off: Vector2 = offsets[i] if i < offsets.size() else Vector2(i % 5 - 2, int(i / 5))
		var gx := center_tx + off.x
		var gy := center_ty + off.y
		var np := map.nearest_passable(gx, gy, 5)
		if np.is_empty():
			out.append(Vector2(center_tx, center_ty))
		else:
			out.append(Vector2(np["x"], np["y"]))
	return out


func set_order_move(u: Unit, tx: float, ty: float, type: String) -> bool:
	var np := map.nearest_passable(tx + 0.5, ty + 0.5, 7)
	if np.is_empty():
		return false
	if u.type == "harvester":
		u.h_state = "idle"
		u.h_tile = -1
		u.retry_timer = 0.0
	u.order = {"type": type, "gx": float(np["tx"]), "gy": float(np["ty"])}
	u.path = []
	u.repath_timer = 0.0
	return true


func command_move(tx: float, ty: float, attack_move: bool = false) -> void:
	var sel := selected_units()
	if sel.is_empty():
		return
	var dests := _formation(tx, ty, sel.size())
	for i in range(sel.size()):
		var u: Unit = sel[i]
		var d: Vector2 = dests[i]
		var gx := int(floorf(d.x))
		var gy := int(floorf(d.y))
		if u.type == "harvester":
			set_order_move(u, gx, gy, "move")
		else:
			set_order_move(u, gx, gy, "attackMove" if attack_move else "move")
	placing_type = ""
	attack_move_targeting = false
	strike_targeting = false


func command_attack(target_id: int) -> void:
	for u in selected_units():
		if u.type == "harvester":
			continue
		u.order = {"type": "attack", "targetId": target_id}
		u.path = []
		u.repath_timer = 0.0
	placing_type = ""
	attack_move_targeting = false
	strike_targeting = false


func command_stop() -> void:
	for u in selected_units():
		u.order = {"type": "idle"}
		u.path = []
		if u.type == "harvester":
			u.h_state = "idle"
			u.retry_timer = 0.0
	attack_move_targeting = false


func command_harvest() -> void:
	for u in selected_units():
		if u.type != "harvester":
			continue
		u.order = {"type": "idle"}
		u.h_state = "idle"
		u.h_tile = -1
		u.retry_timer = 0.0


## Context order for a right click on the map (tile coordinates).
func right_click_at(tx: float, ty: float) -> void:
	var sel := selected_units()
	if sel.is_empty():
		return
	placing_type = ""
	strike_targeting = false
	var tgt := pick_entity_at(tx, ty)
	if not tgt.is_empty() and tgt["e"].team != local_team:
		command_attack(tgt["id"])
		return
	var ctx := int(floorf(tx))
	var cty := int(floorf(ty))
	var node := map.crystal_at(ctx, cty)
	var moved_any := false
	var others: Array = []
	for u in sel:
		if u.type == "harvester" and not node.is_empty():
			send_harvester_to_field(u, ctx, cty)
			moved_any = true
		else:
			others.append(u)
	if others.is_empty():
		return
	# Move the remaining units in formation.
	var dests := _formation(tx, ty, others.size())
	for i in range(others.size()):
		var u: Unit = others[i]
		var d: Vector2 = dests[i]
		var gx := int(floorf(d.x))
		var gy := int(floorf(d.y))
		if u.type == "harvester":
			set_order_move(u, gx, gy, "move")
		else:
			set_order_move(u, gx, gy, "move")
	if moved_any:
		attack_move_targeting = false


func enqueue_unit(type: String) -> bool:
	if mode != "play":
		return false
	var def: Dictionary = AethData.UNITS[type]
	if unit_lock_reason(type) != "":
		add_alert(unit_lock_reason(type), "warn")
		return false
	credits["player"] -= float(def["cost"])
	queues["player"][def["category"]].append({
		"type": type, "remaining": float(def["build_time"]), "total": float(def["build_time"]),
		"cost": int(def["cost"]),
	})
	return true


func cancel_queue_item(category: String, index: int) -> void:
	var q: Array = queues["player"][category]
	if index < 0 or index >= q.size():
		return
	var item: Dictionary = q[index]
	credits["player"] += float(item["cost"])
	q.remove_at(index)


func begin_placement(type: String) -> bool:
	if mode != "play":
		return false
	var reason := building_lock_reason(type)
	if reason != "":
		add_alert(reason, "warn")
		return false
	attack_move_targeting = false
	strike_targeting = false
	placing_type = type if placing_type != type else ""
	return placing_type != ""


func can_place(type: String, tx: int, ty: int) -> bool:
	var def: Dictionary = AethData.BUILDINGS[type]
	var w: int = def["w"]
	var h: int = def["h"]
	if tx < 0 or ty < 0 or tx + w > AethMap.MAP_W or ty + h > AethMap.MAP_H:
		return false
	for y in range(ty, ty + h):
		for x in range(tx, tx + w):
			if map.terrain[AethMap.idx(x, y)] != AethMap.T_GROUND or map.occ[AethMap.idx(x, y)] != 0:
				return false
	return true


func placement_origin(type: String, tx: float, ty: float) -> Vector2i:
	var def: Dictionary = AethData.BUILDINGS[type]
	var w: int = def["w"]
	var h: int = def["h"]
	return Vector2i(int(floorf(tx - (w - 1) / 2.0)), int(floorf(ty - (h - 1) / 2.0)))


func try_place_at(tx: int, ty: int) -> bool:
	if mode != "play" or placing_type == "":
		return false
	var type := placing_type
	var def: Dictionary = AethData.BUILDINGS[type]
	if get_incomplete_building(local_team) != null:
		add_alert("Construction bay busy", "warn")
		return false
	if credits[local_team] < float(def["cost"]):
		add_alert("Insufficient Aetherium", "warn")
		return false
	if not can_place(type, tx, ty):
		add_alert("Invalid construction site", "warn")
		return false
	credits[local_team] -= float(def["cost"])
	placing_type = ""
	var b := add_building(local_team, type, tx, ty, false, true)
	var iso := AethMap.tile_to_iso(b.tx + b.w / 2.0, b.ty + b.h / 2.0)
	spawn_ring(iso, 14.0, 60.0, AethData.team_color(local_team)["primary"], 0.45)
	add_alert("Construction started: %s" % def["name"], "info")
	return true


func begin_strike() -> bool:
	if mode != "play":
		return false
	var info := strike_info()
	if not info["ok"]:
		add_alert(info["reason"], "warn")
		return false
	placing_type = ""
	attack_move_targeting = false
	strike_targeting = not strike_targeting
	return strike_targeting


func execute_strike(tx: float, ty: float) -> bool:
	if mode != "play" or not strike_targeting:
		return false
	strike_targeting = false
	var info := strike_info()
	if not info["ok"]:
		add_alert(info["reason"], "warn")
		return false
	var cx := clampf(tx, 1.5, AethMap.MAP_W - 1.5)
	var cy := clampf(ty, 1.5, AethMap.MAP_H - 1.5)
	strike_cooldowns[local_team] = AethData.STRIKE["cooldown"]
	strikes.append({
		"team": local_team, "elapsed": 0.0, "tx": cx, "ty": cy,
		"blasts_left": AethData.STRIKE["blasts"], "next_blast": 0.95, "last_blast": 0.95,
		"seed": randf() * 6.28, "dead": false,
	})
	stats["strikes_used"] += 1
	add_alert("Orbital strike inbound.", "info")
	return true


# ------------------------------------------------------------------ alerts & effects

func add_alert(text: String, tone: String = "info") -> void:
	alerts.append({"text": text, "tone": tone, "t": time})
	while alerts.size() > 5:
		alerts.pop_front()


func _update_alerts(_dt: float) -> void:
	# Keep the newest alerts; the HUD fades them by age.
	while alerts.size() > 5:
		alerts.pop_front()


func _fx_add(d: Dictionary) -> void:
	if fx.size() < 400:
		fx.append(d)


func spawn_ring(iso: Vector2, r0: float, r1: float, color: Color, life: float) -> void:
	_fx_add({"kind": "ring", "x": iso.x, "y": iso.y, "r0": r0, "r1": r1, "color": color, "life": life, "max_life": life})


func spawn_flash(iso: Vector2, size: float, color: Color) -> void:
	_fx_add({"kind": "flash", "x": iso.x, "y": iso.y, "size": size, "color": color, "life": 0.09, "max_life": 0.09})


func spawn_spark(iso: Vector2, size: float) -> void:
	_fx_add({"kind": "spark", "x": iso.x, "y": iso.y, "size": size, "life": 0.22, "max_life": 0.22})


func spawn_tracer(a: Vector2, b: Vector2, width: float, color: Color, life: float) -> void:
	_fx_add({"kind": "tracer", "x1": a.x, "y1": a.y, "x2": b.x, "y2": b.y, "width": width, "color": color, "life": life, "max_life": life})


func spawn_explosion(iso: Vector2, size: float) -> void:
	_fx_add({"kind": "explosion", "x": iso.x, "y": iso.y, "size": size, "life": 0.55, "max_life": 0.55})
	spawn_ring(iso, 6.0, 46.0 * size, Color("ffd27a"), 0.35)


func _update_fx(dt: float) -> void:
	if fx.is_empty():
		return
	var next: Array = []
	for f in fx:
		f["life"] -= dt
		if f["life"] > 0.0:
			next.append(f)
	fx = next


# ------------------------------------------------------------------ tick

func tick(dt_raw: float) -> void:
	var dt := clampf(dt_raw, 0.0, 0.05)
	if dt <= 0.0 or paused:
		return
	if mode == "won" or mode == "lost":
		_update_fx(dt)
		_update_alerts(dt)
		return
	time += dt
	if mode == "play":
		strike_cooldowns["player"] = maxf(0.0, strike_cooldowns["player"] - dt)
		if strike_targeting and not has_building(local_team, "radar"):
			strike_targeting = false
		_update_team_production(dt)
		_update_ai(dt)
	_update_buildings(dt)
	vision_timer -= dt
	if vision_timer <= 0.0:
		compute_vision_now()
	_update_units(dt)
	_separate_units()
	_update_projectiles(dt)
	_update_ballistics(dt)
	_update_strikes(dt)
	_update_fx(dt)
	_cleanup_dead()
	prune_selection()
	_update_alerts(dt)
	if mode == "play":
		_check_end()


# ------------------------------------------------------------------ production

func _get_exit_pos(b: Building) -> Vector2:
	var def: Dictionary = AethData.BUILDINGS[b.type]
	var tx: float = b.tx + float(def["w"]) / 2.0
	var ty: float = b.ty + float(def["h"]) + 0.45
	var np := map.nearest_passable(tx, ty, 9)
	if not np.is_empty():
		return Vector2(np["x"], np["y"])
	return Vector2(b.dock_tx + 0.5, b.dock_ty + 0.5)


func _update_team_production(dt: float) -> void:
	for cat in ["infantry", "vehicle"]:
		var q: Array = queues["player"][cat]
		if q.is_empty():
			continue
		var producer: Building = get_building("player", "barracks" if cat == "infantry" else "factory", true)
		if producer == null:
			continue
		var speed := 0.55 if power["player"]["low"] else 1.0
		var item: Dictionary = q[0]
		item["remaining"] -= dt * speed
		if item["remaining"] <= 0.0:
			q.pop_front()
			var def: Dictionary = AethData.UNITS[item["type"]]
			var exit := _get_exit_pos(producer)
			var u := spawn_unit("player", item["type"], exit.x, exit.y, -0.5)
			stats["units_built"] += 1
			if item["type"] != "harvester":
				var ang := fmod(u.id * 2.39996, 6.28)
				var dest := map.nearest_passable(exit.x + cos(ang) * 1.3, exit.y + 0.9 + absf(sin(ang)) * 0.8, 5)
				if not dest.is_empty():
					set_order_move(u, dest["tx"], dest["ty"], "move")
			add_alert("%s deployed" % def["name"], "good")


# ------------------------------------------------------------------ AI

func _update_ai(dt: float) -> void:
	var diff: Dictionary = AethData.DIFFICULTIES[difficulty]
	var enemy_has_any := false
	for b in buildings:
		if b.team == "enemy" and not b.dead:
			enemy_has_any = true
			break
	if not enemy_has_any:
		return
	credits["enemy"] += float(diff["trickle"]) * dt
	ai["prod_timer"] -= dt
	if ai["prod_timer"] <= 0.0:
		var delay := _ai_try_produce()
		ai["prod_timer"] = delay if delay > 0.0 else 1.7
	ai["wave_timer"] -= dt
	if ai["wave_timer"] <= 0.0:
		var extra := mini(2, int(time / 240.0))
		var sent := _ai_launch_wave(int(diff["wave_size"]) + extra)
		ai["wave_timer"] = (float(diff["wave_interval"]) * (0.92 + randf() * 0.16)) if sent else 6.0


func _ai_try_produce() -> float:
	var diff: Dictionary = AethData.DIFFICULTIES[difficulty]
	var barracks: Building = get_building("enemy", "barracks", true)
	var factory: Building = get_building("enemy", "factory", true)
	if barracks == null and factory == null:
		return 0.0
	var has_radar := has_building("enemy", "radar", true)
	var combat_count := 0
	var harvester_count := 0
	for u in units:
		if u.team == "enemy" and not u.dead:
			if u.type == "harvester":
				harvester_count += 1
			else:
				combat_count += 1
	if combat_count >= int(diff["ai_cap"]):
		return 0.0
	var chosen := ""
	if factory != null and harvester_count < 2 and credits["enemy"] >= float(AethData.UNITS["harvester"]["cost"]):
		chosen = "harvester"
	else:
		var choices: Array = []
		if factory != null:
			if credits["enemy"] >= float(AethData.UNITS["titan"]["cost"]):
				choices.append(["titan", 4.2])
			if credits["enemy"] >= float(AethData.UNITS["buggy"]["cost"]):
				choices.append(["buggy", 2.0])
			if has_radar and time > 150.0 and credits["enemy"] >= float(AethData.UNITS["juggernaut"]["cost"]):
				choices.append(["juggernaut", 1.2])
		if barracks != null:
			if credits["enemy"] >= float(AethData.UNITS["rocketeer"]["cost"]):
				choices.append(["rocketeer", 3.0])
			if credits["enemy"] >= float(AethData.UNITS["grenadier"]["cost"]):
				choices.append(["grenadier", 1.8])
			if credits["enemy"] >= float(AethData.UNITS["rifleman"]["cost"]):
				choices.append(["rifleman", 2.2])
		if choices.is_empty():
			return 0.0
		var total := 0.0
		for c in choices:
			total += float(c[1])
		var roll := randf() * total
		for c in choices:
			roll -= float(c[1])
			if roll <= 0.0:
				chosen = c[0]
				break
		if chosen == "":
			chosen = choices[choices.size() - 1][0]
	var def: Dictionary = AethData.UNITS[chosen]
	var producer: Building = barracks if def["category"] == "infantry" else factory
	if producer == null:
		return 0.0
	credits["enemy"] -= float(def["cost"])
	var exit := _get_exit_pos(producer)
	var u := spawn_unit("enemy", chosen, exit.x, exit.y, 2.5)
	if chosen != "harvester":
		var ang := fmod(u.id * 2.39996, 6.28)
		var dest := map.nearest_passable(34.5 + cos(ang) * 1.9, 16.2 + absf(sin(ang)) * 1.0, 6)
		if not dest.is_empty():
			set_order_move(u, dest["tx"], dest["ty"], "move")
	var cadence: float = maxf(float(diff["ai_prod_interval"]), float(def["build_time"]) * float(diff["ai_prod_speed"]))
	return cadence * (0.92 + randf() * 0.16)


func _ai_launch_wave(max_count: int) -> bool:
	var hub: Building = get_building("enemy", "hub")
	var origin := building_center(hub) if hub != null else Vector2(37.0, 14.0)
	var idle: Array = []
	for u in units:
		if u.team == "enemy" and u.type != "harvester" and not u.dead and u.order["type"] == "idle":
			if Vector2(u.x - origin.x, u.y - origin.y).length() < 18.0:
				idle.append(u)
	if idle.is_empty():
		return false
	var rally := Vector2(34.5, 16.5)
	idle.sort_custom(func(a, b): return Vector2(a.x - rally.x, a.y - rally.y).length() < Vector2(b.x - rally.x, b.y - rally.y).length())
	var count := mini(max_count, idle.size())
	if count < 1:
		return false
	var wave: Array = idle.slice(0, count)
	var targets: Array = []
	for b in buildings:
		if b.team == "player" and not b.dead:
			targets.append(b)
	if targets.is_empty():
		return false
	var priority := {"hub": 1.2, "refinery": 3.0, "factory": 3.0, "barracks": 2.4, "power": 2.0, "radar": 2.2, "turret": 0.8}
	var best: Building = targets[0]
	var best_score := INF
	for b in targets:
		var c := building_center(b)
		var score := Vector2(c.x - origin.x, c.y - origin.y).length() - float(priority.get(b.type, 1.0)) + randf() * 4.5
		if score < best_score:
			best_score = score
			best = b
	var tc := building_center(best)
	var dests := _formation(tc.x, tc.y, wave.size())
	for i in range(wave.size()):
		var u: Unit = wave[i]
		var d: Vector2 = dests[i]
		if not set_order_move(u, int(floorf(d.x)), int(floorf(d.y)), "attackMove"):
			var np := map.nearest_passable(tc.x, tc.y, 10)
			if not np.is_empty():
				set_order_move(u, np["tx"], np["ty"], "attackMove")
	ai["waves_launched"] += 1
	add_alert("Crimson strike force inbound!", "warn")
	return true


# ------------------------------------------------------------------ buildings

func _update_buildings(dt: float) -> void:
	for b in buildings:
		if b.dead:
			continue
		if b.hit_flash > 0.0:
			b.hit_flash = maxf(0.0, b.hit_flash - dt * 4.0)
		var def: Dictionary = AethData.BUILDINGS[b.type]
		if not b.complete:
			var speed := 0.55 if power[b.team]["low"] else 1.0
			b.build_progress += (dt * speed) / maxf(0.1, b.build_time)
			if b.build_progress >= 1.0:
				b.build_progress = 1.0
				b.complete = true
				on_building_complete(b)
			continue
		b.cooldown = maxf(0.0, b.cooldown - dt)
		if def["weapon"] != null:
			_update_turret(b, def, dt)


func _update_turret(b: Building, def: Dictionary, dt: float) -> void:
	var weapon: Dictionary = def["weapon"]
	var bc := building_center(b)
	var ref := {}
	if b.target_id != 0:
		ref = find_entity(b.target_id)
	if not ref.is_empty():
		var e = ref["e"]
		var valid: bool = not e.dead and (b.team == "enemy" or is_entity_visible(e))
		var dist := distance_to_target(bc.x, bc.y, e)
		if not valid or dist > float(weapon["range"]) + 0.15:
			ref = {}
			b.target_id = 0
	if ref.is_empty():
		b.scan_timer -= dt
		if b.scan_timer <= 0.0:
			b.scan_timer = 0.28
			ref = acquire_target_at(b.team, bc.x, bc.y, float(weapon["range"]), b.team == "player")
			if not ref.is_empty():
				b.target_id = ref["id"]
	if ref.is_empty():
		b.turret_angle += dt * 0.22
		return
	var e = ref["e"]
	var tp := target_center(e)
	var want := atan2(tp.y - bc.y, tp.x - bc.x)
	b.turret_angle = turn_toward(b.turret_angle, want, dt * 6.5)
	var dist := distance_to_target(bc.x, bc.y, e)
	if dist <= float(weapon["range"]) + 0.1 and b.cooldown <= 0.0:
		var diff := absf(fposmod(want - b.turret_angle + PI * 3.0, PI * 2.0) - PI)
		if diff < 0.28:
			b.cooldown = float(weapon["cooldown"]) * (1.3 if power[b.team]["low"] else 1.0)
			fire_weapon({
				"team": b.team, "x": bc.x, "y": bc.y, "source_id": b.id, "source_type": b.type,
				"damage": weapon["damage"], "damage_type": weapon["damage_type"], "splash": weapon["splash"],
				"proj_speed": weapon["proj_speed"], "flash_color": AethData.team_color(b.team)["primary"],
			}, e, 16.0)


# ------------------------------------------------------------------ targeting helpers

func target_center(e) -> Vector2:
	if e.kind == "unit":
		return Vector2(e.x, e.y)
	return Vector2(e.tx + e.w / 2.0, e.ty + e.h / 2.0)


func distance_to_target(x: float, y: float, e) -> float:
	if e.kind == "unit":
		return Vector2(x - e.x, y - e.y).length() - 0.08
	var dx := maxf(maxf(float(e.tx) - x, 0.0), x - float(e.tx + e.w))
	var dy := maxf(maxf(float(e.ty) - y, 0.0), y - float(e.ty + e.h))
	return sqrt(dx * dx + dy * dy)


func acquire_target_at(team: String, x: float, y: float, radius: float, require_vis: bool) -> Dictionary:
	var best := {}
	var best_d := INF
	for u in units:
		if u.dead or u.team == team:
			continue
		if require_vis and not is_entity_visible(u):
			continue
		var d := distance_to_target(x, y, u)
		if d <= radius and d < best_d:
			best_d = d
			best = {"kind": "unit", "id": u.id, "e": u}
	for b in buildings:
		if b.dead or b.team == team:
			continue
		if require_vis and not is_entity_visible(b):
			continue
		var d := distance_to_target(x, y, b)
		if d <= radius and d < best_d:
			best_d = d
			best = {"kind": "building", "id": b.id, "e": b}
	return best


func chase_goal(u: Unit, target) -> Vector2:
	if target.kind == "unit":
		var np := map.nearest_passable(target.x, target.y, 4)
		if not np.is_empty():
			return Vector2(np["x"], np["y"])
		return Vector2(target.x, target.y)
	# Nearest passable perimeter tile around the building.
	var best := Vector2(target.tx + target.w / 2.0, target.ty + target.h / 2.0)
	var best_d := INF
	for ty in range(target.ty - 1, target.ty + target.h + 1):
		for tx in range(target.tx - 1, target.tx + target.w + 1):
			if tx >= target.tx and tx < target.tx + target.w and ty >= target.ty and ty < target.ty + target.h:
				continue
			if map.blocked_at(tx, ty):
				continue
			var p := Vector2(tx + 0.5, ty + 0.5)
			var d := Vector2(p.x - u.x, p.y - u.y).length()
			if d < best_d:
				best_d = d
				best = p
	return best


# ------------------------------------------------------------------ units

func turn_toward(cur: float, target: float, max_step: float) -> float:
	var d := target - cur
	while d > PI:
		d -= PI * 2.0
	while d < -PI:
		d += PI * 2.0
	return cur + clampf(d, -max_step, max_step)


func _update_units(dt: float) -> void:
	for u in units:
		if u.dead:
			continue
		u.walking = false
		u.hit_flash = maxf(0.0, u.hit_flash - dt * 4.0)
		u.recoil = maxf(0.0, u.recoil - dt * 5.0)
		u.cooldown = maxf(0.0, u.cooldown - dt)
		var def: Dictionary = AethData.UNITS[u.type]
		if float(def["cargo"]) > 0.0:
			_update_harvester(u, def, dt)
			continue
		_update_combat_unit(u, def, dt)


func _update_combat_unit(u: Unit, def: Dictionary, dt: float) -> void:
	var order: Dictionary = u.order
	var target_ref := {}
	var valid_target := false
	if order["type"] == "attack":
		target_ref = find_entity(int(order["targetId"]))
		if not target_ref.is_empty():
			var te = target_ref["e"]
			valid_target = not te.dead and (u.team == "enemy" or is_entity_visible(te))
	match order["type"]:
		"idle":
			if not u.path.is_empty():
				u.path = []
			u.scan_timer -= dt
			if u.scan_timer <= 0.0:
				u.scan_timer = 0.28 + randf() * 0.12
				var found := acquire_target_at(u.team, u.x, u.y, float(def["range"]) + 1.7, u.team == "player")
				if not found.is_empty():
					u.order = {"type": "attack", "targetId": found["id"]}
		"move":
			if follow_move(u, def, dt):
				u.order = {"type": "idle"}
		"attackMove":
			u.scan_timer -= dt
			if u.scan_timer <= 0.0:
				u.scan_timer = 0.24 + randf() * 0.1
				var found := acquire_target_at(u.team, u.x, u.y, float(def["range"]) + 3.6, u.team == "player")
				if not found.is_empty():
					u.order = {"type": "attack", "targetId": found["id"], "resumeX": order["gx"], "resumeY": order["gy"]}
					u.repath_timer = 0.0
					return
			if follow_move(u, def, dt):
				u.order = {"type": "idle"}
		"attack":
			if not valid_target or target_ref.is_empty():
				if order.has("resumeX") and order.has("resumeY"):
					set_order_move(u, float(order["resumeX"]), float(order["resumeY"]), "attackMove")
				else:
					u.order = {"type": "idle"}
					u.path = []
				return
			var target = target_ref["e"]
			var tp := target_center(target)
			if def["turret"]:
				u.turret_facing = atan2(tp.y - u.y, tp.x - u.x)
			var dist := distance_to_target(u.x, u.y, target)
			if dist <= float(def["range"]) + 0.08:
				u.path = []
				var ang := atan2(tp.y - u.y, tp.x - u.x)
				u.facing = ang
				if not def["turret"]:
					u.turret_facing = ang
				if u.cooldown <= 0.0:
					fire_unit_weapon(u, def, target)
			else:
				u.repath_timer -= dt
				if u.repath_timer <= 0.0 or u.path.is_empty():
					u.repath_timer = 0.45 + randf() * 0.2
					var goal := chase_goal(u, target)
					var p := map.find_path(u.x, u.y, goal.x, goal.y)
					if p.size() > 0:
						u.path = p
					else:
						u.order = {"type": "idle"}
						u.path = []
						return
				follow_path(u, def, dt)
				if def["turret"]:
					u.turret_facing = atan2(tp.y - u.y, tp.x - u.x)


func follow_path(u: Unit, def: Dictionary, dt: float) -> bool:
	if u.path.is_empty():
		return true
	var nxt: Vector2 = u.path[0]
	if map.blocked_at(int(floorf(nxt.x)), int(floorf(nxt.y))):
		u.path = []
		return true
	var remaining: float = float(def["speed"]) * dt
	var moved := false
	while remaining > 0.0 and not u.path.is_empty():
		var wp: Vector2 = u.path[0]
		var dx := wp.x - u.x
		var dy := wp.y - u.y
		var d := sqrt(dx * dx + dy * dy)
		if d < 0.00001:
			u.path.pop_front()
			continue
		if d <= remaining:
			u.x = wp.x
			u.y = wp.y
			remaining -= d
			u.path.pop_front()
			moved = true
			if not u.path.is_empty():
				var nxt2: Vector2 = u.path[0]
				u.facing = atan2(nxt2.y - u.y, nxt2.x - u.x)
		else:
			var t := remaining / d
			u.x += dx * t
			u.y += dy * t
			remaining = 0.0
			moved = true
			u.facing = atan2(dy, dx)
	if moved:
		u.walking = true
		u.x = clampf(u.x, 0.3, AethMap.MAP_W - 0.3)
		u.y = clampf(u.y, 0.3, AethMap.MAP_H - 0.3)
	return u.path.is_empty()


func follow_move(u: Unit, def: Dictionary, dt: float) -> bool:
	var o: Dictionary = u.order
	if o["type"] != "move" and o["type"] != "attackMove":
		return true
	var gx := float(o["gx"]) + 0.5
	var gy := float(o["gy"]) + 0.5
	if u.path.is_empty():
		if Vector2(gx - u.x, gy - u.y).length() < 0.22:
			return true
		u.repath_timer -= dt
		if u.repath_timer <= 0.0:
			u.repath_timer = 0.45
			var p := map.find_path(u.x, u.y, gx, gy)
			if p.size() > 0:
				u.path = p
		return false
	follow_path(u, def, dt)
	if u.path.is_empty():
		return Vector2(gx - u.x, gy - u.y).length() < 0.3
	return false


func fire_unit_weapon(u: Unit, def: Dictionary, target) -> void:
	u.cooldown = float(def["cooldown"]) * (1.25 if power[u.team]["low"] else 1.0)
	u.recoil = 1.0
	var src := {
		"team": u.team, "x": u.x, "y": u.y, "source_id": u.id, "source_type": u.type,
		"damage": def["damage"], "damage_type": def["damage_type"], "splash": def["splash"],
		"proj_speed": def["proj_speed"],
		"flash_color": Color("ffd58a") if def["damage_type"] == "bullet" else Color("bfefff"),
	}
	var height := 14.0 if def["category"] == "infantry" else (24.0 if u.type == "juggernaut" else 16.0)
	fire_weapon(src, target, height)


func fire_weapon(src: Dictionary, target, z_height: float = 16.0) -> void:
	var tp := target_center(target)
	var dx: float = tp.x - float(src["x"])
	var dy: float = tp.y - float(src["y"])
	var l := sqrt(dx * dx + dy * dy)
	if l == 0.0:
		l = 1.0
	var off: float = minf(0.62, l * 0.35)
	var mx: float = float(src["x"]) + (dx / l) * off
	var my: float = float(src["y"]) + (dy / l) * off
	var muzzle := AethMap.tile_to_iso(mx, my)
	var flash_col: Color = src.get("flash_color", Color("ffd58a"))
	spawn_flash(Vector2(muzzle.x, muzzle.y - z_height), 0.8, flash_col)
	var dmg_type: String = src["damage_type"]
	var team: String = src["team"]

	if dmg_type == "bullet" or dmg_type == "pulse":
		apply_damage(target, float(src["damage"]), dmg_type, team, int(src["source_id"]))
		var t_iso := AethMap.tile_to_iso(tp.x, tp.y)
		var spread := 1.5 if dmg_type == "pulse" else 5.0
		var col: Color = AethData.team_color(team)["primary"] if dmg_type == "pulse" else (Color("ffe3a3") if team == "player" else Color("ffc59b"))
		spawn_tracer(
			Vector2(muzzle.x, muzzle.y - z_height),
			Vector2(t_iso.x + (randf() - 0.5) * spread * 2.0, t_iso.y - 8.0 + (randf() - 0.5) * spread),
			2.6 if dmg_type == "pulse" else 1.3, col, 0.16 if dmg_type == "pulse" else 0.09)
		spawn_spark(Vector2(t_iso.x, t_iso.y - 10.0), 1.1 if dmg_type == "pulse" else 0.6)
		if dmg_type == "pulse":
			spawn_ring(t_iso, 3.0, 16.0, AethData.team_color(team)["primary"], 0.18)
		return

	if dmg_type == "rocket" or dmg_type == "shell":
		var speed: float = float(src["proj_speed"]) if float(src["proj_speed"]) > 0.0 else (7.8 if dmg_type == "rocket" else 12.0)
		projectiles.append({
			"kind": dmg_type, "team": team, "x": mx, "y": my, "tx": tp.x, "ty": tp.y, "target_id": int(target.id),
			"speed": speed, "damage": float(src["damage"]), "damage_type": dmg_type, "splash": float(src["splash"]),
			"source_id": int(src["source_id"]), "life": 6.0, "trail_timer": 0.0,
		})
		spawn_spark(Vector2(muzzle.x, muzzle.y - z_height), 0.42)
		return

	# Lobbed grenade / artillery shell.
	var kind := "artillery" if dmg_type == "artillery" else "grenade"
	var duration := clampf(0.95 + l * 0.16, 1.25, 2.5) if kind == "artillery" else clampf(0.46 + l * 0.11, 0.55, 1.25)
	var arc_h := 46.0 + minf(86.0, l * 8.5) if kind == "artillery" else 24.0 + minf(34.0, l * 4.5)
	ballistics.append({
		"team": team, "kind": kind, "x0": mx, "y0": my, "x1": tp.x, "y1": tp.y, "t": 0.0,
		"duration": duration, "height": arc_h, "damage": float(src["damage"]), "damage_type": dmg_type,
		"splash": float(src["splash"]) if float(src["splash"]) > 0.0 else 1.2, "source_id": int(src["source_id"]),
	})


# ------------------------------------------------------------------ harvesters

func _find_nearest_refinery(u: Unit):
	var best = null
	var best_d := INF
	for b in buildings:
		if b.team != u.team or b.type != "refinery" or not b.complete or b.dead:
			continue
		var d := Vector2(b.dock_tx + 0.5 - u.x, b.dock_ty + 0.5 - u.y).length()
		if d < best_d:
			best_d = d
			best = b
	return best


func send_harvester_to_field(u: Unit, tx: int, ty: int) -> void:
	var p := map.find_path(u.x, u.y, tx + 0.5, ty + 0.5)
	if p.is_empty():
		add_alert("No route to crystal field.", "warn")
		return
	u.order = {"type": "idle"}
	u.path = p
	u.h_state = "movingField"
	u.h_tile = AethMap.idx(tx, ty)
	u.retry_timer = 0.0


func send_harvester_to_unload(u: Unit, _def: Dictionary) -> void:
	var b = _find_nearest_refinery(u)
	if b == null:
		u.h_state = "idle"
		u.retry_timer = 1.4
		return
	var dock := dock_center(b)
	var p := map.find_path(u.x, u.y, dock.x, dock.y)
	if p.is_empty():
		u.h_state = "idle"
		u.retry_timer = 1.4
		return
	u.refinery_id = b.id
	u.path = p
	u.h_state = "movingRefinery"
	u.order = {"type": "idle"}


func _update_harvester(u: Unit, def: Dictionary, dt: float) -> void:
	var cap: float = def["cargo"]
	if u.order["type"] == "move":
		if follow_move(u, def, dt):
			u.order = {"type": "idle"}
			u.h_state = "idle"
			u.h_tile = -1
			u.retry_timer = 0.0
		return
	if u.order["type"] != "idle":
		u.order = {"type": "idle"}
	match u.h_state:
		"idle":
			if u.retry_timer > 0.0:
				u.retry_timer -= dt
				return
			if u.cargo >= cap - 0.5:
				send_harvester_to_unload(u, def)
				return
			var node: Dictionary = {}
			if u.h_tile >= 0:
				var n = map.crystal.get(u.h_tile)
				if n != null:
					node = n
			if node.is_empty() or node["amount"] <= 0.5:
				node = map.nearest_crystal(u.x, u.y)
			if node.is_empty():
				u.h_tile = -1
				u.retry_timer = 0.8
				return
			send_harvester_to_field(u, int(node["tx"]), int(node["ty"]))
			if u.h_state == "idle":
				u.retry_timer = 1.2
		"movingField":
			if u.h_tile < 0:
				u.h_state = "idle"
				return
			var tx: int = u.h_tile % AethMap.MAP_W
			var ty: int = int(u.h_tile / AethMap.MAP_W)
			var node = map.crystal.get(u.h_tile)
			if node == null or node["amount"] <= 0.5:
				u.h_state = "idle"
				u.h_tile = -1
				u.path = []
				return
			var cx := tx + 0.5
			var cy := ty + 0.5
			if u.path.is_empty():
				if Vector2(cx - u.x, cy - u.y).length() <= 0.3:
					u.x = cx
					u.y = cy
					u.path = []
					u.h_state = "harvesting"
					u.cooldown = 0.0
					return
				u.repath_timer -= dt
				if u.repath_timer <= 0.0:
					u.repath_timer = 0.5
					var p := map.find_path(u.x, u.y, cx, cy)
					if p.size() > 0:
						u.path = p
					else:
						u.h_state = "idle"
						u.retry_timer = 1.2
				return
			follow_path(u, def, dt)
			if u.path.is_empty():
				if Vector2(cx - u.x, cy - u.y).length() <= 0.3:
					u.x = cx
					u.y = cy
					u.h_state = "harvesting"
					u.cooldown = 0.0
		"harvesting":
			if u.h_tile < 0:
				u.h_state = "idle"
				return
			var node = map.crystal.get(u.h_tile)
			if node == null or node["amount"] <= 0.02:
				u.h_state = "idle"
				u.h_tile = -1
				return
			if u.cargo >= cap - 0.01:
				send_harvester_to_unload(u, def)
				return
			var rate := 68.0
			var want: float = minf(minf(rate * dt, cap - u.cargo), node["amount"])
			node["amount"] -= want
			u.cargo += want
			if node["amount"] <= 0.02:
				u.h_state = "idle"
				u.h_tile = -1
				if u.cargo >= cap - 0.5:
					send_harvester_to_unload(u, def)
				return
			if u.cargo >= cap - 0.01:
				send_harvester_to_unload(u, def)
		"movingRefinery":
			var b = null
			for x in buildings:
				if x.id == u.refinery_id and x.team == u.team and x.type == "refinery" and x.complete and not x.dead:
					b = x
					break
			if b == null:
				b = _find_nearest_refinery(u)
				if b == null:
					u.h_state = "idle"
					u.path = []
					u.refinery_id = -1
					u.retry_timer = 1.5
					return
				u.refinery_id = b.id
				var dock0 := dock_center(b)
				var p0 := map.find_path(u.x, u.y, dock0.x, dock0.y)
				if p0.size() > 0:
					u.path = p0
				else:
					u.h_state = "idle"
					u.retry_timer = 1.5
					return
			var dock := dock_center(b)
			if u.path.is_empty():
				if Vector2(dock.x - u.x, dock.y - u.y).length() <= 0.3:
					u.x = dock.x
					u.y = dock.y
					u.path = []
					u.h_state = "unloading"
					u.unload_timer = 1.15
					return
				u.repath_timer -= dt
				if u.repath_timer <= 0.0:
					u.repath_timer = 0.5
					var p := map.find_path(u.x, u.y, dock.x, dock.y)
					if p.size() > 0:
						u.path = p
					else:
						u.h_state = "idle"
						u.retry_timer = 1.2
				return
			follow_path(u, def, dt)
			if u.path.is_empty():
				if Vector2(dock.x - u.x, dock.y - u.y).length() <= 0.35:
					u.h_state = "unloading"
					u.unload_timer = 1.15
		"unloading":
			var b = null
			for x in buildings:
				if x.id == u.refinery_id and x.team == u.team and x.type == "refinery" and x.complete and not x.dead:
					b = x
					break
			if b == null:
				u.h_state = "idle"
				u.retry_timer = 0.8
				return
			u.unload_timer -= dt
			if u.unload_timer <= 0.0:
				var amount := roundf(u.cargo)
				if amount > 0.0:
					var gain := amount
					if u.team == "enemy":
						gain = amount * float(AethData.DIFFICULTIES[difficulty]["ai_income"])
					credits[u.team] += gain
					if u.team == local_team:
						stats["credits"] += amount
				u.cargo = 0.0
				u.h_state = "idle"
				u.h_tile = -1
				u.retry_timer = 0.0
				var iso := AethMap.tile_to_iso(u.x, u.y)
				spawn_ring(iso, 5.0, 30.0, AethData.team_color(u.team)["primary"], 0.35)


func _separate_units() -> void:
	for i in range(units.size()):
		var a: Unit = units[i]
		if a.dead or a.h_state == "harvesting" or a.h_state == "unloading":
			continue
		for j in range(i + 1, units.size()):
			var b: Unit = units[j]
			if b.dead or b.h_state == "harvesting" or b.h_state == "unloading":
				continue
			var ra: float = AethData.UNITS[a.type]["radius"]
			var rb: float = AethData.UNITS[b.type]["radius"]
			var min_d: float = (ra + rb) * 0.78
			var dx := b.x - a.x
			var dy := b.y - a.y
			var d := sqrt(dx * dx + dy * dy)
			if d >= min_d:
				continue
			if d < 0.0001:
				dx = (randf() - 0.5) * 0.02
				dy = (randf() - 0.5) * 0.02
				d = sqrt(dx * dx + dy * dy)
			var push := (min_d - d) * 0.5
			var ux := dx / d
			var uy := dy / d
			var ax := clampf(a.x - ux * push, 0.3, AethMap.MAP_W - 0.3)
			var ay := clampf(a.y - uy * push, 0.3, AethMap.MAP_H - 0.3)
			var bx := clampf(b.x + ux * push, 0.3, AethMap.MAP_W - 0.3)
			var by := clampf(b.y + uy * push, 0.3, AethMap.MAP_H - 0.3)
			if not map.blocked_at_frac(ax, ay):
				a.x = ax
				a.y = ay
			if not map.blocked_at_frac(bx, by):
				b.x = bx
				b.y = by


# ------------------------------------------------------------------ damage

func apply_damage(target, raw: float, dmg_type: String, source_team: String, source_id: int = -1) -> void:
	if target.dead:
		return
	var target_team: String = target.team
	if target_team == source_team:
		return
	var is_unit: bool = target.kind == "unit"
	var armor := "unit"
	if is_unit:
		armor = AethData.UNITS[target.type]["category"]
	else:
		armor = "building"
	var mult: float = AethData.DAMAGE_MULT[dmg_type][armor]
	var dmg := raw * mult
	var hx: float = target.x if is_unit else target.tx + target.w / 2.0
	var hy: float = target.y if is_unit else target.ty + target.h / 2.0
	if target_team == local_team and source_team != local_team and dmg > 0.0 and time - under_attack_at > 7.0:
		under_attack_at = time
		add_alert("Forces under attack!" if is_unit else "Base under attack!", "warn")
	target.hp -= dmg
	target.hit_flash = 1.0
	if target.hp <= 0.0:
		target.hp = 0.0
		_kill_entity(target, source_team)
		return
	if source_team != target_team and source_id > 0:
		var src := find_entity(source_id)
		if not src.is_empty() and (target_team == "enemy" or is_entity_visible(src["e"])):
			if is_unit and target.type != "harvester" and target.order["type"] == "idle":
				target.order = {"type": "attack", "targetId": source_id}
				target.repath_timer = 0.0
			elif not is_unit:
				for u in units:
					if u.dead or u.team != target_team or u.type == "harvester" or u.order["type"] != "idle":
						continue
					if Vector2(u.x - hx, u.y - hy).length() < 11.0:
						u.order = {"type": "attack", "targetId": source_id}
						u.repath_timer = 0.0


func apply_aoe(team: String, x: float, y: float, radius: float, raw: float, dmg_type: String, source_id: int = -1) -> void:
	for u in units.duplicate():
		if u.dead or u.team == team:
			continue
		var d := Vector2(u.x - x, u.y - y).length()
		if d <= radius + float(AethData.UNITS[u.type]["radius"]):
			apply_damage(u, raw, dmg_type, team, source_id)
	for b in buildings.duplicate():
		if b.dead or b.team == team:
			continue
		var dx := maxf(maxf(float(b.tx) - x, 0.0), x - float(b.tx + b.w))
		var dy := maxf(maxf(float(b.ty) - y, 0.0), y - float(b.ty + b.h))
		if sqrt(dx * dx + dy * dy) <= radius:
			apply_damage(b, raw, dmg_type, team, source_id)


func _kill_entity(e, source_team: String) -> void:
	if e.dead:
		return
	e.dead = true
	selected_ids.erase(e.id)
	var iso_center: Vector2
	if e.kind == "unit":
		iso_center = AethMap.tile_to_iso(e.x, e.y)
		var def: Dictionary = AethData.UNITS[e.type]
		spawn_explosion(Vector2(iso_center.x, iso_center.y - 6.0), 1.15 if def["category"] == "vehicle" else 0.72)
		if e.team == local_team:
			stats["units_lost"] += 1
		else:
			stats["kills"] += 1
		return
	iso_center = AethMap.tile_to_iso(e.tx + e.w / 2.0, e.ty + e.h / 2.0)
	var def: Dictionary = AethData.BUILDINGS[e.type]
	map.clear_occ(e.tx, e.ty, e.w, e.h)
	if e.type == "radar" and e.team == local_team and strike_targeting:
		strike_targeting = false
	spawn_explosion(Vector2(iso_center.x, iso_center.y - 12.0), 1.7)
	for i in range(3):
		spawn_explosion(Vector2(iso_center.x + (randf() - 0.5) * 70.0, iso_center.y - 10.0 + (randf() - 0.5) * 30.0), 1.05)
	if e.team == local_team:
		stats["buildings_lost"] += 1
		add_alert("%s lost!" % def["name"], "bad")
	else:
		stats["kills"] += 1
		add_alert("%s destroyed" % def["name"], "good")
	if e.team == local_team:
		pass
	recalc_power(e.team)
	compute_vision_now()


func _cleanup_dead() -> void:
	var any_u := false
	for u in units:
		if u.dead:
			any_u = true
			break
	if any_u:
		units = units.filter(func(u): return not u.dead)
	var any_b := false
	for b in buildings:
		if b.dead:
			any_b = true
			break
	if any_b:
		buildings = buildings.filter(func(b): return not b.dead)


func _check_end() -> void:
	if mode != "play":
		return
	var own := false
	var foe := false
	for b in buildings:
		if b.dead:
			continue
		if b.team == local_team:
			own = true
		else:
			foe = true
	if not own:
		mode = "lost"
		placing_type = ""
		attack_move_targeting = false
		strike_targeting = false
	elif not foe:
		mode = "won"
		placing_type = ""
		attack_move_targeting = false
		strike_targeting = false


# ------------------------------------------------------------------ projectiles & strikes

func _update_projectiles(dt: float) -> void:
	if projectiles.is_empty():
		return
	var next: Array = []
	for p in projectiles:
		p["life"] -= dt
		var ref := find_entity(int(p["target_id"]))
		if not ref.is_empty() and not ref["e"].dead:
			var tp := target_center(ref["e"])
			p["tx"] = tp.x
			p["ty"] = tp.y
		var dx: float = float(p["tx"]) - float(p["x"])
		var dy: float = float(p["ty"]) - float(p["y"])
		var d := sqrt(dx * dx + dy * dy)
		if d == 0.0:
			d = 1.0
		var step: float = float(p["speed"]) * dt
		p["trail_timer"] -= dt
		if p["trail_timer"] <= 0.0:
			p["trail_timer"] = 0.035 if p["kind"] == "rocket" else 0.05
			var iso := AethMap.tile_to_iso(float(p["x"]), float(p["y"]))
			spawn_spark(Vector2(iso.x, iso.y - 15.0), 1.2)
		if d <= step + 0.06 or p["life"] <= 0.0:
			if not ref.is_empty() and not ref["e"].dead:
				if float(p["splash"]) > 0.0:
					apply_aoe(p["team"], float(p["tx"]), float(p["ty"]), float(p["splash"]), float(p["damage"]), p["damage_type"], int(p["source_id"]))
				else:
					apply_damage(ref["e"], float(p["damage"]), p["damage_type"], p["team"], int(p["source_id"]))
			var iso2 := AethMap.tile_to_iso(float(p["tx"]), float(p["ty"]))
			spawn_explosion(iso2, 0.85 if p["kind"] == "rocket" else 0.8)
		else:
			p["x"] = float(p["x"]) + (dx / d) * step
			p["y"] = float(p["y"]) + (dy / d) * step
			next.append(p)
	projectiles = next


func _update_ballistics(dt: float) -> void:
	if ballistics.is_empty():
		return
	var next: Array = []
	for b in ballistics:
		b["t"] += dt
		if float(b["t"]) >= float(b["duration"]):
			apply_aoe(b["team"], float(b["x1"]), float(b["y1"]), float(b["splash"]), float(b["damage"]), b["damage_type"], int(b["source_id"]))
			var iso := AethMap.tile_to_iso(float(b["x1"]), float(b["y1"]))
			spawn_explosion(iso, 1.5 if b["kind"] == "artillery" else 0.9)
		else:
			next.append(b)
	ballistics = next


func _update_strikes(dt: float) -> void:
	if strikes.is_empty():
		return
	var next: Array = []
	for s in strikes:
		s["elapsed"] += dt
		while int(s["blasts_left"]) > 0 and float(s["elapsed"]) >= float(s["next_blast"]):
			var fired: int = int(AethData.STRIKE["blasts"]) - int(s["blasts_left"])
			var total_blasts: int = AethData.STRIKE["blasts"]
			var rad := 0.0
			if int(s["blasts_left"]) != 1:
				rad = (0.35 + 0.65 * sqrt(float(fired) / float(maxi(1, total_blasts - 1)))) * float(AethData.STRIKE["spread"])
			var ang: float = float(s["seed"]) + fired * 2.39996
			var bx := clampf(float(s["tx"]) + cos(ang) * rad, 0.6, AethMap.MAP_W - 0.6)
			var by := clampf(float(s["ty"]) + sin(ang) * rad, 0.6, AethMap.MAP_H - 0.6)
			s["blasts_left"] = int(s["blasts_left"]) - 1
			s["last_blast"] = s["elapsed"]
			s["next_blast"] = float(s["elapsed"]) + 0.26 + randf() * 0.07
			apply_aoe(s["team"], bx, by, float(AethData.STRIKE["blast_radius"]), float(AethData.STRIKE["blast_damage"]), "artillery", -1)
			var iso := AethMap.tile_to_iso(bx, by)
			spawn_explosion(iso, 1.85)
			spawn_ring(iso, 12.0, 120.0, Color("ffd27a"), 0.5)
			spawn_flash(Vector2(iso.x, iso.y - 80.0), 26.0, Color("bfefff"))
			spawn_tracer(Vector2(iso.x + (randf() - 0.5) * 20.0, iso.y - 520.0), Vector2(iso.x, iso.y - 4.0), 7.0, Color("9deaff"), 0.2)
		if int(s["blasts_left"]) == 0 and float(s["elapsed"]) > float(s["last_blast"]) + 0.7:
			s["dead"] = true
		if not s["dead"]:
			next.append(s)
	strikes = next
