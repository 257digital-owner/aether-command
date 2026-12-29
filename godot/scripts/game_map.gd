class_name AethMap
extends RefCounted
## Isometric map, terrain generation, pathfinding and visibility.
## Port of src/game/map.ts (same 54x54 layout and crystal fields).

const MAP_W := 54
const MAP_H := 54
const TILE_W := 72.0
const TILE_H := 36.0
const HW := 36.0
const HH := 18.0
const OX := 1944.0
const OY := 18.0
const WORLD_W := 3888.0
const WORLD_H := 1944.0

const T_GROUND := 0
const T_ROCK := 1
const T_WATER := 2
const T_CRYSTAL := 3

const FIELDS := [
	{"x": 12.0, "y": 34.0, "rx": 2.25, "ry": 1.85, "min": 420.0, "max": 560.0, "mirrored": true},
	{"x": 26.5, "y": 26.5, "rx": 3.15, "ry": 2.2, "min": 680.0, "max": 900.0, "mirrored": false},
]

const ROCKS := [
	{"x": 19.5, "y": 28.5, "r": 1.8},
	{"x": 25.0, "y": 44.5, "r": 1.7},
	{"x": 7.0, "y": 26.0, "r": 1.8},
	{"x": 33.0, "y": 36.5, "r": 1.6},
	{"x": 41.0, "y": 31.0, "r": 2.0},
	{"x": 47.0, "y": 44.0, "r": 1.7},
	{"x": 10.5, "y": 16.5, "r": 1.5},
]

var terrain := PackedByteArray()
var occ := PackedInt32Array()
var seen := PackedByteArray()
var vis := PackedByteArray()
var crystal := {}          # tile index -> {tx, ty, amount, max}
var crystal_list: Array = []


func _init() -> void:
	_generate()
	reset()


static func idx(tx: int, ty: int) -> int:
	return ty * MAP_W + tx


static func in_bounds(tx: int, ty: int) -> bool:
	return tx >= 0 and ty >= 0 and tx < MAP_W and ty < MAP_H


static func mirror_x(x: float) -> float:
	return float(MAP_W - 1) - x


static func mirror_y(y: float) -> float:
	return float(MAP_H - 1) - y


static func tile_to_iso(tx: float, ty: float) -> Vector2:
	return Vector2(OX + (tx - ty) * HW, OY + (tx + ty) * HH)


static func iso_to_tile(iso: Vector2) -> Vector2:
	var dx := iso.x - OX
	var dy := iso.y - OY
	return Vector2(dx / TILE_W + dy / TILE_H, dy / TILE_H - dx / TILE_W)


static func hash2(x: float, y: float) -> float:
	var xi := int(x)
	var yi := int(y)
	var h: int = (xi * 374761393 + yi * 668265263) & 0xFFFFFFFF
	h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
	h = h ^ (h >> 16)
	return float(h) / 4294967296.0


static func smooth_noise(x: float, y: float) -> float:
	var xi := floorf(x)
	var yi := floorf(y)
	var xf := x - xi
	var yf := y - yi
	var u := xf * xf * (3.0 - 2.0 * xf)
	var v := yf * yf * (3.0 - 2.0 * yf)
	var a := hash2(xi, yi)
	var b := hash2(xi + 1.0, yi)
	var c := hash2(xi, yi + 1.0)
	var d := hash2(xi + 1.0, yi + 1.0)
	return (a * (1.0 - u) + b * u) * (1.0 - v) + (c * (1.0 - u) + d * u) * v


static func fbm(x: float, y: float) -> float:
	return smooth_noise(x, y) * 0.55 + smooth_noise(x * 2.07 + 11.3, y * 2.07 + 4.7) * 0.3 + smooth_noise(x * 4.1 + 3.1, y * 4.1 + 8.9) * 0.15


static func mulberry32(seed_value: int) -> Array:
	# Returns [state] box so the caller can pull a deterministic random stream.
	return [seed_value & 0xFFFFFFFF]


static func next_rand(state: Array) -> float:
	var a: int = state[0]
	a = (a + 0x6D2B79F5) & 0xFFFFFFFF
	state[0] = a
	var t: int = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
	t = (t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF
	t = t ^ (t >> 14)
	return float(t & 0xFFFFFFFF) / 4294967296.0


func _generate() -> void:
	var n := MAP_W * MAP_H
	terrain.resize(n)
	terrain.fill(T_GROUND)
	occ.resize(n)
	occ.fill(0)
	seen.resize(n)
	seen.fill(0)
	vis.resize(n)
	vis.fill(0)

	var crystal_idx := {}
	var crystal_map := {}
	for f in FIELDS:
		var centers: Array = [f]
		if f["mirrored"]:
			centers.append({"x": mirror_x(f["x"]), "y": mirror_y(f["y"]), "rx": f["rx"], "ry": f["ry"], "min": f["min"], "max": f["max"]})
		for c in centers:
			for ty in range(int(floorf(c["y"] - c["ry"] - 1.0)), int(ceilf(c["y"] + c["ry"] + 1.0)) + 1):
				for tx in range(int(floorf(c["x"] - c["rx"] - 1.0)), int(ceilf(c["x"] + c["rx"] + 1.0)) + 1):
					if not in_bounds(tx, ty):
						continue
					var dx: float = (tx + 0.5 - float(c["x"])) / float(c["rx"])
					var dy: float = (ty + 0.5 - float(c["y"])) / float(c["ry"])
					var edge: float = dx * dx + dy * dy
					var jitter := (fbm(tx * 0.73 + 20.0, ty * 0.73 + 7.0) - 0.5) * 0.42
					if edge > 1.0 + jitter:
						continue
					var i := idx(tx, ty)
					if crystal_idx.has(i):
						continue
					crystal_idx[i] = true
					var rnd := hash2(tx * 17 + 3, ty * 29 + 5)
					var mx := float(roundf(c["min"] + (c["max"] - c["min"]) * rnd))
					crystal_map[i] = {"tx": tx, "ty": ty, "amount": mx, "max": mx}

	var water_idx := {}
	var lakes := [
		{"x": 27.0, "y": 35.6, "rx": 2.8, "ry": 2.0},
		{"x": mirror_x(27.0), "y": mirror_y(35.6), "rx": 2.8, "ry": 2.0},
	]
	for l in lakes:
		for ty in range(int(floorf(l["y"] - l["ry"] - 2.0)), int(ceilf(l["y"] + l["ry"] + 2.0)) + 1):
			for tx in range(int(floorf(l["x"] - l["rx"] - 2.0)), int(ceilf(l["x"] + l["rx"] + 2.0)) + 1):
				if not in_bounds(tx, ty):
					continue
				var i := idx(tx, ty)
				if crystal_idx.has(i):
					continue
				var dx: float = (tx + 0.5 - float(l["x"])) / float(l["rx"])
				var dy: float = (ty + 0.5 - float(l["y"])) / float(l["ry"])
				var edge: float = dx * dx + dy * dy
				var jitter := (fbm(tx * 0.9 + 50.0, ty * 0.9 + 31.0) - 0.5) * 0.34
				if edge < 1.0 + jitter:
					water_idx[i] = true

	var rock_idx := {}
	for r in ROCKS:
		var centers := [{"x": r["x"], "y": r["y"]}, {"x": mirror_x(r["x"]), "y": mirror_y(r["y"])}]
		for c in centers:
			for ty in range(int(floorf(c["y"] - r["r"] - 2.0)), int(ceilf(c["y"] + r["r"] + 2.0)) + 1):
				for tx in range(int(floorf(c["x"] - r["r"] - 2.0)), int(ceilf(c["x"] + r["r"] + 2.0)) + 1):
					if not in_bounds(tx, ty):
						continue
					var i := idx(tx, ty)
					if crystal_idx.has(i) or water_idx.has(i):
						continue
					var d_p := Vector2(tx + 0.5 - 16.5, ty + 0.5 - 40.5).length()
					var d_e := Vector2(tx + 0.5 - 36.5, ty + 0.5 - 12.5).length()
					if d_p < 4.2 or d_e < 5.6:
						continue
					var dx: float = (tx + 0.5 - float(c["x"])) / float(r["r"])
					var dy: float = (ty + 0.5 - float(c["y"])) / float(r["r"])
					var edge: float = dx * dx + dy * dy
					var jitter := (fbm(tx * 1.1 + 70.0, ty * 1.1 + 13.0) - 0.5) * 0.5
					if edge < 1.0 + jitter:
						rock_idx[i] = true

	for ty in range(MAP_H):
		for tx in range(MAP_W):
			var i := idx(tx, ty)
			if crystal_idx.has(i):
				terrain[i] = T_CRYSTAL
			elif water_idx.has(i):
				terrain[i] = T_WATER
			elif rock_idx.has(i):
				terrain[i] = T_ROCK
			else:
				terrain[i] = T_GROUND

	crystal_list = crystal_map.values()
	crystal_list.sort_custom(func(a, b): return a["tx"] + a["ty"] < b["tx"] + b["ty"])
	for node in crystal_list:
		crystal[idx(node["tx"], node["ty"])] = node


func reset() -> void:
	occ.fill(0)
	seen.fill(0)
	vis.fill(0)
	for node in crystal_list:
		node["amount"] = node["max"]
		crystal[idx(node["tx"], node["ty"])] = node


func kind_at(tx: int, ty: int) -> int:
	if not in_bounds(tx, ty):
		return T_ROCK
	return terrain[idx(tx, ty)]


func blocked_at(tx: int, ty: int) -> bool:
	if not in_bounds(tx, ty):
		return true
	var i := idx(tx, ty)
	var t := terrain[i]
	if t == T_ROCK or t == T_WATER:
		return true
	return occ[i] != 0


func blocked_at_frac(x: float, y: float) -> bool:
	return blocked_at(int(floorf(x)), int(floorf(y)))


func set_occ(tx: int, ty: int, w: int, h: int, id: int) -> void:
	for y in range(ty, ty + h):
		for x in range(tx, tx + w):
			if in_bounds(x, y):
				occ[idx(x, y)] = id + 1


func clear_occ(tx: int, ty: int, w: int, h: int) -> void:
	for y in range(ty, ty + h):
		for x in range(tx, tx + w):
			if in_bounds(x, y):
				occ[idx(x, y)] = 0


func crystal_at(tx: int, ty: int) -> Dictionary:
	if not in_bounds(tx, ty):
		return {}
	var node = crystal.get(idx(tx, ty))
	if node != null and node["amount"] > 0.0:
		return node
	return {}


func nearest_crystal(x: float, y: float) -> Dictionary:
	var best := {}
	var best_d := INF
	for node in crystal_list:
		if node["amount"] <= 0.5:
			continue
		var d: float = pow(node["tx"] + 0.5 - x, 2.0) + pow(node["ty"] + 0.5 - y, 2.0)
		if d < best_d:
			best_d = d
			best = node
	return best


func nearest_passable(x: float, y: float, max_r: int = 10) -> Dictionary:
	var cx := int(floorf(x))
	var cy := int(floorf(y))
	for r in range(0, max_r + 1):
		var best := {}
		var best_d := INF
		for dy in range(-r, r + 1):
			for dx in range(-r, r + 1):
				if max(absi(dx), absi(dy)) != r:
					continue
				var tx := cx + dx
				var ty := cy + dy
				if blocked_at(tx, ty):
					continue
				var px := tx + 0.5
				var py := ty + 0.5
				var d := (px - x) * (px - x) + (py - y) * (py - y)
				if d < best_d:
					best_d = d
					best = {"x": px, "y": py, "tx": tx, "ty": ty}
		if not best.is_empty():
			return best
	return {}


func compute_vision(sources: Array) -> void:
	vis.fill(0)
	for s in sources:
		var r: float = s["r"]
		var r2 := r * r
		var min_x := maxi(0, int(floorf(s["x"] - r)))
		var max_x := mini(MAP_W - 1, int(ceilf(s["x"] + r)))
		var min_y := maxi(0, int(floorf(s["y"] - r)))
		var max_y := mini(MAP_H - 1, int(ceilf(s["y"] + r)))
		for ty in range(min_y, max_y + 1):
			for tx in range(min_x, max_x + 1):
				var dx: float = tx + 0.5 - float(s["x"])
				var dy: float = ty + 0.5 - float(s["y"])
				if dx * dx + dy * dy <= r2:
					var i := idx(tx, ty)
					vis[i] = 2
					seen[i] = 1


func visible_at(x: float, y: float) -> bool:
	var tx := int(floorf(x))
	var ty := int(floorf(y))
	if not in_bounds(tx, ty):
		return false
	return vis[idx(tx, ty)] == 2


func _heap_push(heap: Array, f: float, i: int) -> void:
	heap.append([f, i])
	var c := heap.size() - 1
	while c > 0:
		var p := (c - 1) >> 1
		if heap[p][0] <= heap[c][0]:
			break
		var tmp = heap[p]
		heap[p] = heap[c]
		heap[c] = tmp
		c = p


func _heap_pop(heap: Array) -> int:
	var top: int = heap[0][1]
	var last = heap.pop_back()
	if heap.size() > 0:
		heap[0] = last
		var p := 0
		while true:
			var l := p * 2 + 1
			var r := l + 1
			var m := p
			if l < heap.size() and heap[l][0] < heap[m][0]:
				m = l
			if r < heap.size() and heap[r][0] < heap[m][0]:
				m = r
			if m == p:
				break
			var tmp = heap[p]
			heap[p] = heap[m]
			heap[m] = tmp
			p = m
	return top


func _clear_line(a: Vector2, b: Vector2) -> bool:
	var dist := (b - a).length()
	var steps := maxi(1, int(ceilf(dist * 4.0)))
	for s in range(1, steps):
		var t := float(s) / float(steps)
		var x := a.x + (b.x - a.x) * t
		var y := a.y + (b.y - a.y) * t
		if blocked_at(int(floorf(x)), int(floorf(y))):
			return false
	return true


## A* pathfinding on the tile grid. Returns waypoints in fractional tile coords ([] if none).
func find_path(sx: float, sy: float, gx: float, gy: float) -> Array:
	var stx := clampi(int(floorf(sx)), 0, MAP_W - 1)
	var sty := clampi(int(floorf(sy)), 0, MAP_H - 1)
	var gtx := int(floorf(gx))
	var gty := int(floorf(gy))
	if not in_bounds(gtx, gty) or blocked_at(gtx, gty):
		var np := nearest_passable(gx, gy, 7)
		if np.is_empty():
			return []
		gtx = np["tx"]
		gty = np["ty"]
	if stx == gtx and sty == gty:
		return [Vector2(gtx + 0.5, gty + 0.5)]

	var n := MAP_W * MAP_H
	var g_score := PackedFloat32Array()
	g_score.resize(n)
	g_score.fill(INF)
	var came := PackedInt32Array()
	came.resize(n)
	came.fill(-1)
	var closed := PackedByteArray()
	closed.resize(n)
	closed.fill(0)
	var start := idx(stx, sty)
	var goal := idx(gtx, gty)
	var heap: Array = []
	g_score[start] = 0.0
	_heap_push(heap, _heur(start, gtx, gty), start)
	var found := false
	while heap.size() > 0:
		var cur := _heap_pop(heap)
		if closed[cur] != 0:
			continue
		closed[cur] = 1
		if cur == goal:
			found = true
			break
		var cx := cur % MAP_W
		var cy := int(cur / MAP_W)
		for dy in range(-1, 2):
			for dx in range(-1, 2):
				if dx == 0 and dy == 0:
					continue
				var nx := cx + dx
				var ny := cy + dy
				if not in_bounds(nx, ny):
					continue
				var ni := idx(nx, ny)
				if closed[ni] != 0:
					continue
				if ni != goal and blocked_at(nx, ny):
					continue
				if dx != 0 and dy != 0:
					if blocked_at(cx + dx, cy) or blocked_at(cx, cy + dy):
						continue
				var step := 1.41421356 if (dx != 0 and dy != 0) else 1.0
				var tent := g_score[cur] + step
				if tent < g_score[ni]:
					g_score[ni] = tent
					came[ni] = cur
					_heap_push(heap, tent + _heur(ni, gtx, gty) * 1.001, ni)
	if not found:
		return []

	var cells: Array[int] = []
	var c := goal
	while c != -1:
		cells.append(c)
		c = came[c]
	cells.reverse()
	var raw: Array[Vector2] = []
	for i in cells:
		raw.append(Vector2((i % MAP_W) + 0.5, int(i / MAP_W) + 0.5))

	# String-pull smoothing.
	var out: Array[Vector2] = []
	var anchor := 0
	while anchor < raw.size() - 1:
		var nxt := anchor + 1
		for j in range(raw.size() - 1, anchor + 1, -1):
			if _clear_line(raw[anchor], raw[j]):
				nxt = j
				break
		out.append(raw[nxt])
		anchor = nxt
	return out


func _heur(i: int, gtx: int, gty: int) -> float:
	var x := i % MAP_W
	var y := int(i / MAP_W)
	var dx := absi(x - gtx)
	var dy := absi(y - gty)
	return maxi(dx, dy) + 0.41421356 * mini(dx, dy)
