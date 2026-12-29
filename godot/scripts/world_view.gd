class_name AethView
extends Node2D
## Isometric renderer for Aether Command. Draws terrain, structures, units, effects and overlays.

const HW := 36.0
const HH := 18.0
const TILE_W := 72.0
const TILE_H := 36.0

var sim: AethSim
var map: AethMap
var hover_tile := Vector2(-1.0, -1.0)
var drag_active := false
var drag_rect := Rect2()
var anim := 0.0

var _tile_colors := PackedColorArray()
var _tile_r1 := PackedFloat32Array()
var _tile_r2 := PackedFloat32Array()
var _tile_r3 := PackedFloat32Array()
var _in_view: Array = []


func setup(p_sim: AethSim) -> void:
	sim = p_sim
	map = sim.map
	var n := AethMap.MAP_W * AethMap.MAP_H
	_tile_colors.resize(n)
	_tile_r1.resize(n)
	_tile_r2.resize(n)
	_tile_r3.resize(n)
	for ty in range(AethMap.MAP_H):
		for tx in range(AethMap.MAP_W):
			var i := AethMap.idx(tx, ty)
			var kind := map.terrain[i]
			var rng := AethMap.mulberry32(i * 7919 + 101)
			_tile_r1[i] = AethMap.next_rand(rng)
			_tile_r2[i] = AethMap.next_rand(rng)
			_tile_r3[i] = AethMap.next_rand(rng)
			_tile_colors[i] = _compute_tile_color(tx, ty, kind)


func _process(delta: float) -> void:
	anim += delta
	queue_redraw()


func _compute_tile_color(tx: int, ty: int, kind: int) -> Color:
	if kind == AethMap.T_WATER:
		var n := AethMap.fbm(tx * 0.5 + 90.0, ty * 0.5 + 40.0)
		return Color(0.031, 0.133, 0.184).lerp(Color(0.051, 0.212, 0.275), n)
	if kind == AethMap.T_CRYSTAL:
		var beds := [Color("142b2c"), Color("173133"), Color("193638"), Color("152e30")]
		var r := int(_tile_r1[AethMap.idx(tx, ty)] * 4.0)
		return beds[clampi(r, 0, 3)]
	var n := AethMap.fbm(tx * 0.17 + 3.3, ty * 0.17 + 7.1)
	var n2 := AethMap.fbm(tx * 0.42 + 31.2, ty * 0.42 + 12.8)
	var dry: float = maxf(0.0, AethMap.fbm(tx * 0.11 + 61.0, ty * 0.11 + 23.0) - 0.54) * 2.6
	var gcols := [Color8(27, 40, 34), Color8(31, 45, 38), Color8(34, 49, 40), Color8(37, 51, 41), Color8(30, 43, 36)]
	var dcols := [Color8(54, 52, 42), Color8(60, 55, 43), Color8(48, 46, 38)]
	var ci: int = mini(gcols.size() - 1, int(n * gcols.size() * 0.98))
	var ci2: int = mini(gcols.size() - 1, ci + 1)
	var col: Color = gcols[ci].lerp(gcols[ci2], n2)
	if kind == AethMap.T_GROUND:
		var r := int(_tile_r2[AethMap.idx(tx, ty)] * dcols.size())
		col = col.lerp(dcols[clampi(r, 0, dcols.size() - 1)], minf(0.55, dry))
	else:
		col = Color8(18, 27, 26).lerp(Color8(25, 34, 31), n2)
	var near_water := false
	for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		if AethMap.in_bounds(tx + d.x, ty + d.y) and map.terrain[AethMap.idx(tx + d.x, ty + d.y)] == AethMap.T_WATER:
			near_water = true
			break
	if near_water:
		col = col.lerp(Color8(20, 36, 38), 0.45)
	return col


# ------------------------------------------------------------------ primitives

func _diamond(c: Vector2, hw: float = HW, hh: float = HH) -> PackedVector2Array:
	return PackedVector2Array([Vector2(c.x, c.y - hh), Vector2(c.x + hw, c.y), Vector2(c.x, c.y + hh), Vector2(c.x - hw, c.y)])


func _ellipse_pts(c: Vector2, rx: float, ry: float, n: int = 28) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in range(n):
		var a := TAU * float(i) / float(n)
		pts.append(Vector2(c.x + cos(a) * rx, c.y + sin(a) * ry))
	return pts


func _pt(base_iso: Vector2, ox: float, oy: float, z: float = 0.0) -> Vector2:
	return base_iso + Vector2((ox - oy) * HW, (ox + oy) * HH - z)


func _draw_prism(base_iso: Vector2, bx: float, by: float, wt: float, ht: float, height: float, z0: float, pal: Dictionary, top_col = null) -> void:
	var n := _pt(base_iso, bx - wt / 2.0, by - ht / 2.0, z0 + height)
	var e := _pt(base_iso, bx + wt / 2.0, by - ht / 2.0, z0 + height)
	var s := _pt(base_iso, bx + wt / 2.0, by + ht / 2.0, z0 + height)
	var w := _pt(base_iso, bx - wt / 2.0, by + ht / 2.0, z0 + height)
	var bw := _pt(base_iso, bx - wt / 2.0, by + ht / 2.0, z0)
	var bs := _pt(base_iso, bx + wt / 2.0, by + ht / 2.0, z0)
	var be := _pt(base_iso, bx + wt / 2.0, by - ht / 2.0, z0)
	draw_colored_polygon(PackedVector2Array([w, s, bs, bw]), pal["hull_left"])
	draw_colored_polygon(PackedVector2Array([s, e, be, bs]), pal["hull_right"])
	var tc: Color = top_col if top_col != null else pal["hull_top"]
	draw_colored_polygon(PackedVector2Array([n, e, s, w]), tc)
	draw_polyline(PackedVector2Array([n, e, s, w, n]), Color(0.76, 0.89, 0.93, 0.22), 1.2)
	draw_line(s, bs, Color(0, 0, 0, 0.35), 1.2)


func _draw_tower(base_iso: Vector2, bx: float, by: float, r_tiles: float, height: float, pal: Dictionary, kind: String = "cooling") -> void:
	var c := _pt(base_iso, bx, by, 0.0)
	var rx := r_tiles * 50.9
	var ry := r_tiles * 25.45
	var top_y := c.y - height
	var pts := PackedVector2Array()
	pts.append(Vector2(c.x - rx, top_y))
	pts.append(Vector2(c.x - rx, c.y))
	for i in range(1, 12):
		var a := PI - PI * float(i) / 12.0
		pts.append(Vector2(c.x + cos(a) * rx, c.y + sin(a) * ry))
	pts.append(Vector2(c.x + rx, c.y))
	pts.append(Vector2(c.x + rx, top_y))
	draw_colored_polygon(pts, pal["hull_right"].lerp(pal["hull_left"], 0.35))
	draw_polyline(pts, Color(0.78, 0.91, 0.94, 0.2), 1.2)
	draw_line(Vector2(c.x - rx, c.y - height * 0.34), Vector2(c.x + rx, c.y - height * 0.34), Color(0.05, 0.08, 0.09, 0.35), 1.4)
	draw_line(Vector2(c.x - rx, c.y - height * 0.66), Vector2(c.x + rx, c.y - height * 0.66), Color(0.05, 0.08, 0.09, 0.35), 1.4)
	var top := _ellipse_pts(Vector2(c.x, top_y), rx, ry, 22)
	draw_colored_polygon(top, pal["hull_trim"] if kind == "cooling" else pal["hull_top"])
	draw_polyline(_closed(top), Color(0.78, 0.91, 0.94, 0.28), 1.2)
	if kind == "cooling":
		var pulse := 0.78 + 0.22 * sin(anim * 2.4 + bx * 3.0)
		draw_colored_polygon(_ellipse_pts(Vector2(c.x, top_y), rx * 0.68, ry * 0.68, 20), pal["dark"])
		draw_colored_polygon(_ellipse_pts(Vector2(c.x, top_y), rx * 0.52 * pulse, ry * 0.52 * pulse, 18), pal["primary"])
		draw_colored_polygon(_ellipse_pts(Vector2(c.x, top_y - 1.0), rx * 0.26 * pulse, ry * 0.26 * pulse, 14), pal["glow"])
	else:
		draw_colored_polygon(_ellipse_pts(Vector2(c.x, top_y), rx * 0.7, ry * 0.7, 18), Color(pal["primary"], 0.45))
		draw_circle(Vector2(c.x, top_y - 2.0), 2.2, pal["glow"])


func _closed(pts: PackedVector2Array) -> PackedVector2Array:
	var out := PackedVector2Array(pts)
	if pts.size() > 0:
		out.append(pts[0])
	return out


func _draw_bar(pos: Vector2, width: float, ratio: float, strong: bool = false) -> void:
	var h := 4.0 if not strong else 5.0
	draw_rect(Rect2(pos.x - width / 2.0, pos.y, width, h), Color(0.02, 0.04, 0.05, 0.82))
	var col := Color("5ef08a")
	if ratio <= 0.25:
		col = Color("ff5648")
	elif ratio <= 0.5:
		col = Color("ffc04a")
	draw_rect(Rect2(pos.x - width / 2.0 + 1.0, pos.y + 1.0, (width - 2.0) * clampf(ratio, 0.0, 1.0), h - 2.0), col)


func _team_pal(team: String) -> Dictionary:
	return AethData.COLORS.get(team, AethData.COLORS["player"])


# ------------------------------------------------------------------ draw

func _draw() -> void:
	if sim == null or map == null:
		return
	var inv := get_viewport().get_canvas_transform().affine_inverse()
	var vp := get_viewport_rect().size
	var w0: Vector2 = inv * Vector2(-120.0, -120.0)
	var w1: Vector2 = inv * Vector2(vp.x + 120.0, vp.y + 120.0)
	var t0 := AethMap.iso_to_tile(w0)
	var t1 := AethMap.iso_to_tile(w1)
	var min_tx := clampi(int(floorf(minf(t0.x, t0.y))) - 2, 0, AethMap.MAP_W - 1)
	var max_tx := clampi(int(ceilf(maxf(t1.x, t1.y))) + 2, 0, AethMap.MAP_W - 1)
	# More accurate bounds: check all four corners.
	var minx := 9999.0
	var maxx := -9999.0
	var miny := 9999.0
	var maxy := -9999.0
	for corner in [Vector2(-120, -120), Vector2(vp.x + 120, -120), Vector2(-120, vp.y + 120), Vector2(vp.x + 120, vp.y + 120)]:
		var wpt: Vector2 = inv * corner
		var tp := AethMap.iso_to_tile(wpt)
		minx = minf(minx, tp.x)
		maxx = maxf(maxx, tp.x)
		miny = minf(miny, tp.y)
		maxy = maxf(maxy, tp.y)
	# Transform bounds through the diamond mapping: tx spans all corners.
	min_tx = clampi(int(floorf(minf(minx, miny))) - 2, 0, AethMap.MAP_W - 1)
	max_tx = clampi(int(ceilf(maxf(maxx, maxy))) + 2, 0, AethMap.MAP_W - 1)
	var min_ty := clampi(int(floorf(miny)) - 2, 0, AethMap.MAP_H - 1)
	var max_ty := clampi(int(ceilf(maxy)) + 2, 0, AethMap.MAP_H - 1)

	# Terrain.
	for ty in range(min_ty, max_ty + 1):
		for tx in range(min_tx, max_tx + 1):
			var i := AethMap.idx(tx, ty)
			var kind := map.terrain[i]
			var c := AethMap.tile_to_iso(tx + 0.5, ty + 0.5)
			var col := _tile_colors[i]
			draw_colored_polygon(_diamond(c), col)
			if kind == AethMap.T_WATER:
				var ph := anim * 1.3 + tx * 0.7 + ty * 0.4
				var a := 0.5 + 0.5 * sin(ph)
				var glint := Color(0.59, 0.88, 0.94, 0.10 + 0.09 * a)
				var ox := (_tile_r1[i] - 0.5) * 28.0
				var oy := (_tile_r2[i] - 0.5) * 10.0
				draw_line(Vector2(c.x + ox - 8.0, c.y + oy), Vector2(c.x + ox + 8.0, c.y + oy), glint, 1.4)
			elif kind == AethMap.T_CRYSTAL:
				var node = map.crystal.get(i)
				if node != null and node["amount"] > 0.0:
					var ratio: float = clampf(node["amount"] / maxf(1.0, node["max"]), 0.0, 1.0)
					var dim := 0.55 + 0.45 * ratio
					var base := Color(0.16, 0.45, 0.50) * dim
					var bright := Color(0.55, 0.96, 1.0) * dim
					var sh := 1.0 + 0.06 * sin(anim * 2.2 + tx * 1.3 + ty * 0.7)
					var r1 := _tile_r1[i]
					var r2 := _tile_r2[i]
					var r3 := _tile_r3[i]
					var pts1 := PackedVector2Array([Vector2(c.x - 12.0 + r1 * 6.0, c.y + 4.0), Vector2(c.x - 8.0 + r2 * 5.0, c.y - 12.0 * sh), Vector2(c.x - 2.0 + r3 * 4.0, c.y + 3.0)])
					var pts2 := PackedVector2Array([Vector2(c.x + 1.0, c.y + 5.0), Vector2(c.x + 7.0 + r1 * 5.0, c.y - 16.0 * sh), Vector2(c.x + 13.0, c.y + 3.0)])
					var pts3 := PackedVector2Array([Vector2(c.x - 1.0, c.y + 2.0), Vector2(c.x + 3.0 + r2 * 3.0, c.y - 8.0), Vector2(c.x + 8.0, c.y + 4.0)])
					draw_colored_polygon(pts1, base)
					draw_colored_polygon(pts2, base.lightened(0.12))
					draw_colored_polygon(pts3, bright)
					draw_circle(Vector2(c.x + 7.0 + r1 * 5.0, c.y - 15.0 * sh), 1.3, Color(0.85, 0.99, 1.0, 0.85))

	# Fog of war.
	for ty in range(min_ty, max_ty + 1):
		for tx in range(min_tx, max_tx + 1):
			var i := AethMap.idx(tx, ty)
			var v := map.vis[i]
			if v == 2:
				continue
			var c := AethMap.tile_to_iso(tx + 0.5, ty + 0.5)
			var alpha := 0.82 if v == 0 else 0.44
			draw_colored_polygon(_diamond(c, HW + 0.5, HH + 0.5), Color(0.015, 0.03, 0.04, alpha))

	# Dirt road (player base -> center -> enemy base).
	var half := [Vector2(17.2, 42.6), Vector2(19.2, 37.8), Vector2(21.2, 33.2), Vector2(23.4, 29.6), Vector2(26.5, 26.5)]
	var road := PackedVector2Array()
	for p in half:
		road.append(AethMap.tile_to_iso(p.x, p.y))
	for idx2 in range(half.size() - 2, -1, -1):
		road.append(AethMap.tile_to_iso(AethMap.mirror_x(half[idx2].x), AethMap.mirror_y(half[idx2].y)))
	if road.size() > 1:
		draw_polyline(road, Color(0.42, 0.37, 0.26, 0.18), 30.0)

	# Collect depth-sorted items: rocks, buildings, units.
	var items: Array = []
	for ty in range(min_ty, max_ty + 1):
		for tx in range(min_tx, max_tx + 1):
			if map.terrain[AethMap.idx(tx, ty)] == AethMap.T_ROCK:
				items.append({"depth": tx + ty + 0.05, "kind": "rock", "tx": tx, "ty": ty})
	for b in sim.buildings:
		if b.dead:
			continue
		if b.team != sim.local_team and not sim.is_entity_visible(b):
			continue
		if b.tx + b.w < min_tx - 2 or b.tx > max_tx + 2 or b.ty + b.h < min_ty - 2 or b.ty > max_ty + 2:
			continue
		items.append({"depth": b.tx + b.w / 2.0 + b.ty + b.h / 2.0 - 0.01, "kind": "building", "e": b})
	for u in sim.units:
		if u.dead:
			continue
		if u.team != sim.local_team and not sim.is_entity_visible(u):
			continue
		if u.x < min_tx - 2 or u.x > max_tx + 2 or u.y < min_ty - 2 or u.y > max_ty + 2:
			continue
		items.append({"depth": u.x + u.y, "kind": "unit", "e": u})
	items.sort_custom(func(a, b): return a["depth"] < b["depth"])
	for it in items:
		match it["kind"]:
			"rock":
				_draw_rock(it["tx"], it["ty"])
			"building":
				_draw_building(it["e"])
			"unit":
				_draw_unit(it["e"])

	_draw_projectiles()
	_draw_strikes()
	_draw_fx()
	_draw_ghost()
	if drag_active:
		draw_rect(drag_rect, Color(0.37, 0.89, 1.0, 0.12), true)
		draw_rect(drag_rect, Color(0.37, 0.89, 1.0, 0.85), false, 1.5)


func _draw_rock(tx: int, ty: int) -> void:
	var c := AethMap.tile_to_iso(tx + 0.5, ty + 0.5)
	var i := AethMap.idx(tx, ty)
	var h := 13.0 + _tile_r1[i] * 17.0
	var r2 := _tile_r2[i]
	var r3 := _tile_r3[i]
	draw_colored_polygon(_ellipse_pts(Vector2(c.x + 8.0, c.y + 4.0), 30.0, 13.0, 20), Color(0, 0, 0, 0.3))
	var pts := PackedVector2Array([
		Vector2(c.x - 28.0, c.y - 2.0 + r2 * 4.0),
		Vector2(c.x - 19.0, c.y - 12.0 - h * 0.55),
		Vector2(c.x - 3.0 + r3 * 5.0, c.y - 18.0 - h),
		Vector2(c.x + 15.0, c.y - 12.0 - h * 0.62),
		Vector2(c.x + 27.0, c.y - 3.0 + r2 * 3.0),
		Vector2(c.x + 12.0, c.y + 10.0),
		Vector2(c.x - 8.0, c.y + 10.0),
	])
	draw_colored_polygon(pts, Color(0.17, 0.21, 0.20))
	var lit := PackedVector2Array([pts[0], pts[1], pts[2], pts[3], Vector2(c.x + 2.0, c.y - 2.0 - h * 0.4), Vector2(c.x - 10.0, c.y + 1.0)])
	draw_colored_polygon(lit, Color(0.27, 0.32, 0.29))
	var dark := PackedVector2Array([pts[3], pts[4], pts[5], Vector2(c.x + 2.0, c.y + 4.0), Vector2(c.x + 2.0, c.y - 2.0 - h * 0.4)])
	draw_colored_polygon(dark, Color(0.11, 0.15, 0.15))
	draw_polyline(_closed(pts), Color(0.55, 0.64, 0.60, 0.35), 1.2)


# ------------------------------------------------------------------ buildings

func _draw_building(b: AethSim.Building) -> void:
	var pal := _team_pal(b.team)
	var def: Dictionary = AethData.BUILDINGS[b.type]
	var base := AethMap.tile_to_iso(b.tx + b.w / 2.0, b.ty + b.h / 2.0)
	var top_c := AethMap.tile_to_iso(b.tx, b.ty)
	var right_c := AethMap.tile_to_iso(b.tx + b.w, b.ty)
	var bottom_c := AethMap.tile_to_iso(b.tx + b.w, b.ty + b.h)
	var left_c := AethMap.tile_to_iso(b.tx, b.ty + b.h)
	var footprint := PackedVector2Array([top_c, right_c, bottom_c, left_c])
	var selected: bool = sim.selected_ids.has(b.id)
	var pal_pad: Color = pal["pad"]
	draw_colored_polygon(footprint, Color(0.02, 0.04, 0.05, 0.55))
	draw_colored_polygon(PackedVector2Array([top_c.lerp(base, 0.12), right_c.lerp(base, 0.12), bottom_c.lerp(base, 0.12), left_c.lerp(base, 0.12)]), Color(pal_pad, 0.9))
	draw_polyline(_closed(footprint), Color(pal["primary"], 0.42 if b.complete else 0.75), 1.4 if not selected else 2.4)
	for corner in [top_c, right_c, bottom_c, left_c]:
		draw_circle(corner, 2.0, Color(pal["primary"], 0.8))

	if not b.complete:
		# Construction scaffold.
		_draw_prism(base, 0.0, 0.05, maxf(0.9, b.w * 0.46), maxf(0.9, b.h * 0.46), 10.0 * b.build_progress + 3.0, 0.0, pal)
		draw_polyline(_closed(_diamond(base, HW * 0.7, HH * 0.7)), Color(pal["warm"], 0.7), 1.6)
		_draw_bar(Vector2(base.x, base.y - 44.0), 56.0, b.build_progress, true)
		_draw_hit_flash(base, b.hit_flash, 22.0)
		return

	match b.type:
		"hub":
			_draw_prism(base, -0.45, -0.5, 1.45, 1.05, 19.0, 0.0, pal)
			_draw_prism(base, 0.05, 0.22, 2.1, 1.55, 28.0, 0.0, pal)
			_draw_prism(base, 0.02, 0.14, 1.42, 1.0, 10.0, 28.0, pal, pal["hull_trim"])
			_draw_prism(base, -0.16, -0.06, 0.8, 0.72, 24.0, 38.0, pal)
			_draw_prism(base, -0.16, -0.06, 0.98, 0.9, 4.0, 62.0, pal, pal["hull_trim"])
			var top := _pt(base, -0.16, -0.06, 66.0)
			draw_line(top, Vector2(top.x - 2.0, top.y - 8.0), pal["hull_trim"], 2.4)
			var dish_c := Vector2(top.x - 2.0, top.y - 13.0)
			draw_set_transform(dish_c, -0.3 + sin(anim * 0.55) * 0.16, Vector2.ONE)
			draw_colored_polygon(_ellipse_pts(Vector2.ZERO, 12.0, 5.6, 18), pal["hull_trim"])
			draw_polyline(_closed(_ellipse_pts(Vector2.ZERO, 12.0, 5.6, 18)), pal["primary"], 1.4)
			draw_colored_polygon(_ellipse_pts(Vector2.ZERO, 8.0, 3.4, 16), pal["dark"])
			draw_line(Vector2.ZERO, Vector2(7.0, -5.0), pal["glow"], 1.4)
			draw_circle(Vector2(7.0, -5.0), 1.8, pal["glow"])
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			var ant := _pt(base, 0.35, -0.2, 66.0)
			draw_line(ant + Vector2(0, 12), ant + Vector2(0, -12), pal["hull_trim"], 1.6)
			draw_circle(ant + Vector2(0, -13), 2.2, Color(pal["primary"], 0.6 + 0.4 * sin(anim * 3.0)))
			# Window band on the main block.
			draw_line(_pt(base, 0.05 + 0.9, 0.22 + 0.78, 20.0), _pt(base, 0.05 - 0.9, 0.22 + 0.78, 20.0), Color(pal["glow"], 0.75), 2.0)
		"power":
			_draw_tower(base, -0.4, -0.36, 0.34, 31.0, pal, "cooling")
			_draw_tower(base, 0.38, -0.4, 0.28, 25.0, pal, "cooling")
			_draw_prism(base, 0.0, 0.42, 1.32, 0.8, 13.0, 0.0, pal)
			draw_line(_pt(base, -0.5, 0.42 + 0.41, 8.0), _pt(base, 0.0, 0.42 + 0.41, 8.0), Color(pal["glow"], 0.85), 2.4)
			draw_line(_pt(base, 0.08, 0.42 + 0.41, 8.0), _pt(base, 0.58, 0.42 + 0.41, 8.0), Color(pal["glow"], 0.85), 2.4)
			draw_line(_pt(base, -0.3, 0.42 - 0.41, 8.0), _pt(base, 0.0, 0.42 - 0.41, 8.0), Color(pal["primary"], 0.8), 2.4)
		"refinery":
			_draw_tower(base, -0.72, -0.32, 0.32, 27.0, pal, "tank")
			_draw_tower(base, -0.18, -0.44, 0.24, 22.0, pal, "tank")
			_draw_prism(base, 0.36, -0.14, 1.66, 1.0, 17.0, 0.0, pal)
			draw_line(_pt(base, -0.1, -0.14 + 0.51, 12.5), _pt(base, 1.0, -0.14 + 0.51, 12.5), Color(pal["primary"], 0.85), 2.6)
			draw_line(_pt(base, -0.1, -0.14 + 0.51, 5.0), _pt(base, 0.15, -0.14 + 0.51, 5.0), pal["warm"], 2.6)
			draw_line(_pt(base, 0.5, -0.14 + 0.51, 5.0), _pt(base, 0.75, -0.14 + 0.51, 5.0), pal["warm"], 2.6)
			_draw_prism(base, -0.38, 0.36, 0.9, 0.66, 9.0, 0.0, pal)
			var hp := _pt(base, -0.38, 0.36, 12.0)
			draw_colored_polygon(PackedVector2Array([Vector2(hp.x - 9.0, hp.y + 2.0), Vector2(hp.x - 3.0, hp.y - 7.0), Vector2(hp.x + 2.0, hp.y + 1.0), Vector2(hp.x + 7.0, hp.y - 5.0), Vector2(hp.x + 10.0, hp.y + 3.0)]), pal["primary"])
			draw_circle(Vector2(hp.x, hp.y - 2.0), 2.2, pal["glow"])
			_draw_prism(base, 0.52, 0.46, 1.15, 0.52, 8.0, 0.0, pal)
			draw_line(_pt(base, 0.08, 0.46 + 0.27, 3.4), _pt(base, 0.96, 0.46 + 0.27, 3.4), Color(0.04, 0.08, 0.1, 0.9), 3.6)
			draw_line(_pt(base, 0.1, 0.46 + 0.27, 7.4), _pt(base, 0.94, 0.46 + 0.27, 7.4), pal["warm"], 1.6)
		"barracks":
			_draw_prism(base, -0.55, 0.35, 0.34, 0.36, 5.0, 0.0, pal, pal["hull_trim"])
			_draw_prism(base, 0.05, -0.06, 1.35, 1.12, 15.0, 0.0, pal)
			_draw_prism(base, 0.05, -0.06, 0.98, 0.8, 6.0, 15.0, pal, pal["hull_trim"])
			_draw_prism(base, 0.1, 0.58, 0.7, 0.42, 12.0, 0.0, pal)
			draw_line(_pt(base, 0.1 - 0.24, 0.58 + 0.215, 9.6), _pt(base, 0.1 - 0.24, 0.58 + 0.215, 2.0), Color(0.03, 0.06, 0.07, 0.9), 4.0)
			draw_line(_pt(base, 0.1 - 0.24, 0.58 + 0.215, 2.0), _pt(base, 0.1 + 0.1, 0.58 + 0.215, 2.0), Color(0.03, 0.06, 0.07, 0.9), 4.0)
			var mast_base := _pt(base, -0.46, -0.46, 15.0)
			draw_line(mast_base, Vector2(mast_base.x, mast_base.y - 24.0), pal["hull_trim"], 2.0)
			var wave := sin(anim * 3.2) * 2.2
			draw_colored_polygon(PackedVector2Array([Vector2(mast_base.x, mast_base.y - 23.0), Vector2(mast_base.x + 17.0, mast_base.y - 18.0 + wave), Vector2(mast_base.x, mast_base.y - 12.0)]), pal["primary"])
			draw_circle(Vector2(mast_base.x, mast_base.y - 25.0), 2.0, Color(pal["warm"], 0.6 + 0.4 * sin(anim * 3.0)))
		"factory":
			_draw_prism(base, -0.86, -0.16, 0.46, 0.5, 34.0, 0.0, pal)
			_draw_prism(base, -0.86, -0.16, 0.58, 0.62, 3.0, 34.0, pal, pal["hull_trim"])
			_draw_prism(base, 0.2, -0.12, 2.12, 1.08, 22.0, 0.0, pal)
			for i in range(3):
				var w0 := _pt(base, -0.35 + i * 0.5, -0.12, 22.4)
				draw_colored_polygon(PackedVector2Array([w0 + Vector2(-8.0, 0.0), w0 + Vector2(0.0, -4.0), w0 + Vector2(8.0, 0.0), w0 + Vector2(0.0, 4.0)]), Color(pal["primary"], 0.8))
			_draw_prism(base, 0.2, 0.48, 1.7, 0.55, 12.0, 0.0, pal)
			var d0 := _pt(base, -0.5, 0.48 + 0.28, 1.2)
			var d1 := _pt(base, 0.9, 0.48 + 0.28, 1.2)
			draw_line(d0, d1, Color(0.03, 0.06, 0.07, 0.92), 5.5)
			for i in range(5):
				var t := 0.14 + i * 0.17
				var a := _pt(base, -0.5 + 1.4 * t, 0.48 + 0.28, 11.0)
				var bpt := _pt(base, -0.5 + 1.4 * t + 0.08, 0.48 + 0.28, 11.0)
				draw_line(a, bpt, pal["warm"] if i % 2 == 0 else Color(0.04, 0.07, 0.09), 2.2)
			var top := _pt(base, -0.86, -0.16, 38.0)
			var ph := fmod(anim * 0.33, 1.0)
			draw_circle(Vector2(top.x + sin(ph * 5.0) * 8.0, top.y - 8.0 - ph * 20.0), 5.0 + ph * 6.0, Color(0.91, 0.96, 0.97, (1.0 - ph) * 0.14))
		"radar":
			_draw_prism(base, 0.03, 0.2, 1.26, 0.96, 11.0, 0.0, pal)
			draw_line(_pt(base, -0.4, 0.2 + 0.48, 7.2), _pt(base, 0.46, 0.2 + 0.48, 7.2), Color(pal["primary"], 0.8), 2.2)
			_draw_prism(base, 0.0, 0.05, 0.6, 0.54, 23.0, 11.0, pal)
			_draw_prism(base, 0.0, 0.05, 0.84, 0.74, 3.0, 34.0, pal, pal["hull_trim"])
			var mast := _pt(base, 0.0, 0.05, 37.0)
			var dish_c := Vector2(mast.x, mast.y - 18.0)
			draw_line(mast, Vector2(mast.x, dish_c.y + 4.0), pal["hull_trim"], 2.6)
			# Radar pulse rings.
			for k in range(2):
				var ph := fmod(anim * 0.42 + k * 0.5, 1.0)
				var rr := 20.0 + ph * 20.0
				var ring: Array = []
				for s in range(13):
					var a := -0.9 + 1.8 * float(s) / 12.0
					ring.append(Vector2(dish_c.x - 2.0 + cos(a) * rr, dish_c.y + sin(a) * rr * 0.5))
				draw_polyline(PackedVector2Array(ring), Color(pal["primary"], (1.0 - ph) * 0.4), 1.6)
			draw_set_transform(dish_c, -0.4 + sin(anim * 0.5) * 0.15, Vector2.ONE)
			draw_colored_polygon(_ellipse_pts(Vector2.ZERO, 25.0, 11.0, 24), pal["hull_trim"].lerp(pal["hull_right"], 0.45))
			draw_polyline(_closed(_ellipse_pts(Vector2.ZERO, 25.0, 11.0, 24)), pal["primary"], 1.8)
			draw_colored_polygon(_ellipse_pts(Vector2.ZERO, 18.5, 7.6, 20), pal["dark"])
			draw_colored_polygon(_ellipse_pts(Vector2(-3.0, -1.5), 9.0, 3.4, 16), Color(pal["primary"], 0.4))
			draw_line(Vector2.ZERO, Vector2(13.0, -12.0), pal["hull_trim"], 2.2)
			draw_line(Vector2(13.0, -12.0), Vector2(2.0, 1.0), pal["hull_trim"], 1.4)
			draw_circle(Vector2(13.0, -12.0), 3.0, pal["glow"])
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		"turret":
			_draw_prism(base, 0.0, 0.02, 0.8, 0.8, 8.0, 0.0, pal)
			var head_c := _pt(base, 0.0, 0.0, 13.0)
			var c := cos(b.turret_angle)
			var s := sin(b.turret_angle)
			var s_ang := atan2((c + s) * HH, (c - s) * HW)
			draw_set_transform(head_c, s_ang, Vector2(1.0, 0.62))
			draw_rect(Rect2(8.0, -3.4, 24.0, 3.0), pal["hull_trim"])
			draw_rect(Rect2(8.0, 0.4, 24.0, 3.0), pal["hull_trim"])
			draw_rect(Rect2(30.0, -4.2, 4.0, 4.6), pal["hull_dark"])
			draw_rect(Rect2(30.0, 0.0, 4.0, 4.6), pal["hull_dark"])
			draw_colored_polygon(PackedVector2Array([Vector2(-12, -9), Vector2(6, -10), Vector2(13, -5), Vector2(13, 5), Vector2(6, 10), Vector2(-12, 9), Vector2(-15, 0)]), pal["hull_top"].lerp(pal["hull_right"], 0.4))
			draw_rect(Rect2(-8.0, -2.4, 11.0, 4.8), pal["primary"])
			draw_circle(Vector2(-5.0, 0.0), 3.4, pal["hull_dark"])
			draw_rect(Rect2(4.0, -1.2, 4.0, 2.4), pal["glow"])
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			draw_circle(head_c + Vector2(0.0, -8.0), 1.6, Color(pal["primary"], 0.6 + 0.4 * sin(anim * 3.0)))

	# Health bar and selection.
	if selected:
		draw_polyline(_closed(footprint), Color(pal["glow"], 0.95), 2.6)
	if b.hp < b.max_hp or selected:
		var bar_y := _pt(base, 0.0, 0.0, float(def["bar_height"])).y
		_draw_bar(Vector2(base.x, bar_y), 46.0 if b.w <= 2 else 58.0, b.hp / b.max_hp, true)
	_draw_hit_flash(base, b.hit_flash, 26.0 if b.w < 3 else 36.0)


func _draw_hit_flash(c: Vector2, hit_flash: float, radius: float) -> void:
	if hit_flash > 0.55:
		draw_circle(Vector2(c.x, c.y - 10.0), radius, Color(1.0, 0.95, 0.85, (hit_flash - 0.55) * 0.5))


# ------------------------------------------------------------------ units

func _draw_unit(u: AethSim.Unit) -> void:
	var pal := _team_pal(u.team)
	var def: Dictionary = AethData.UNITS[u.type]
	var iso := AethMap.tile_to_iso(u.x, u.y)
	var selected: bool = sim.selected_ids.has(u.id)
	if selected:
		draw_colored_polygon(_ellipse_pts(Vector2(iso.x, iso.y + 2.0), 17.0, 8.0, 22), Color(pal["primary"], 0.18))
		draw_polyline(_closed(_ellipse_pts(Vector2(iso.x, iso.y + 2.0), 17.0, 8.0, 22)), Color(pal["glow"], 0.95), 2.0)
	if def["category"] == "infantry":
		_draw_infantry(u, def, pal, iso)
	else:
		_draw_vehicle(u, def, pal, iso)
	if u.hp < u.max_hp or selected:
		var top := 34.0 if def["category"] == "infantry" else 30.0
		if u.type == "harvester":
			top = 34.0
		_draw_bar(Vector2(iso.x, iso.y - top), 28.0, u.hp / u.max_hp)


func _draw_infantry(u: AethSim.Unit, def: Dictionary, pal: Dictionary, iso: Vector2) -> void:
	draw_colored_polygon(_ellipse_pts(Vector2(iso.x + 2.0, iso.y + 2.0), 11.0, 4.6, 18), Color(0, 0, 0, 0.42))
	var phase := anim * (11.0 if u.walking else 2.2) + u.id * 1.7
	var bob := (absf(sin(phase)) * -1.8) if u.walking else (sin(phase) * 0.45)
	var swing := (sin(phase) * 3.0) if u.walking else 0.0
	var origin := Vector2(iso.x, iso.y + bob)
	# Legs and boots.
	for side in [-1, 1]:
		var lx := -4.2 if side == -1 else 0.8
		var off := swing if side == -1 else -swing
		draw_rect(Rect2(origin.x + lx + off * 0.55, origin.y - 10.0, 3.4, 8.2), Color("152329"))
		draw_rect(Rect2(origin.x + lx + off * 0.55 - 0.4, origin.y - 2.8, 4.6, 3.0), Color("0c1519"))
	# Backpack.
	var heavy: bool = u.type != "rifleman"
	draw_rect(Rect2(origin.x - 8.6, origin.y - 21.0, 5.4 if heavy else 4.2, 11.0 if heavy else 8.5), pal["dark"])
	if u.type == "rocketeer":
		draw_rect(Rect2(origin.x - 7.8, origin.y - 22.4, 1.6, 3.2), pal["warm"])
		draw_rect(Rect2(origin.x - 5.4, origin.y - 22.4, 1.6, 3.2), pal["warm"])
	elif u.type == "grenadier":
		draw_circle(Vector2(origin.x - 6.6, origin.y - 16.5), 2.2, pal["warm"])
	else:
		draw_rect(Rect2(origin.x - 7.4, origin.y - 19.5, 1.4, 5.0), pal["primary"])
	# Torso.
	draw_colored_polygon(PackedVector2Array([
		origin + Vector2(-6.2, -20.6), origin + Vector2(3.8, -20.8), origin + Vector2(7.0, -14.2),
		origin + Vector2(5.2, -8.8), origin + Vector2(-5.2, -8.6), origin + Vector2(-7.2, -13.8),
	]), pal["primary"].lerp(pal["secondary"], 0.55))
	draw_rect(Rect2(origin.x - 2.4, origin.y - 18.6, 7.4, 7.4), pal["hull_right"] if heavy else pal["hull_top"])
	draw_rect(Rect2(origin.x - 5.0, origin.y - 10.4, 9.6, 1.8), pal["hull_left"])
	draw_rect(Rect2(origin.x + 0.4, origin.y - 17.2, 2.2, 4.2), pal["primary"])
	# Shoulder pads.
	draw_circle(origin + Vector2(-5.2, -17.2), 3.1, pal["hull_trim"] if heavy else pal["secondary"])
	draw_circle(origin + Vector2(4.4, -17.4), 3.3, pal["hull_trim"] if heavy else pal["secondary"])
	draw_circle(origin + Vector2(-5.6, -17.8), 1.2, pal["primary"])
	# Head and helmet.
	draw_rect(Rect2(origin.x - 0.8, origin.y - 22.4, 4.4, 3.2), Color("1a272d"))
	draw_circle(origin + Vector2(1.3, -24.6), 4.5, pal["hull_trim"])
	draw_arc(origin + Vector2(1.3, -24.6), 4.5, PI * 1.05, PI * 1.9, 12, Color(0.82, 0.93, 0.96, 0.35), 1.2)
	draw_rect(Rect2(origin.x + 2.2, origin.y - 26.2, 3.6, 2.4), pal["primary"])
	draw_rect(Rect2(origin.x + 4.4, origin.y - 25.8, 1.2, 1.5), pal["glow"])
	draw_rect(Rect2(origin.x - 2.4, origin.y - 28.2, 5.0, 1.3), pal["primary"] if u.team == "player" else pal["warm"])
	# Weapon, oriented by facing.
	var dir := Vector2(cos(u.facing) - sin(u.facing), (cos(u.facing) + sin(u.facing)) * 0.5)
	if dir.length() < 0.01:
		dir = Vector2(1, 0)
	dir = dir.normalized()
	var shoulder := origin + Vector2(3.0, -15.0)
	var recoil: float = u.recoil * 2.2
	if u.type == "rocketeer":
		var a := shoulder + Vector2(-3.0, -2.0)
		draw_line(a, a + dir * 26.0, Color("26363e"), 6.0)
		draw_line(a + dir * 2.0 + Vector2(0, -1.6), a + dir * 24.0 + Vector2(0, -1.6), Color("4e6670"), 2.2)
		draw_circle(a + dir * 27.0, 2.6, pal["warm"])
		draw_rect(Rect2(a.x + dir.x * 9.0 - 2.0, a.y + dir.y * 9.0 - 3.0, 4.0, 5.0), pal["primary"])
	else:
		var length := 17.0 if u.type == "rifleman" else 12.0
		var start := shoulder - dir * recoil
		draw_line(start, start + dir * length, Color("162228"), 3.2)
		draw_line(start + dir * 3.0 + Vector2(0, -1.2), start + dir * length + Vector2(0, -1.2), Color("7d949e"), 1.2)
		if u.type == "grenadier":
			draw_circle(start + dir * 5.0 + Vector2(0, 3.0), 3.2, pal["hull_trim"])
			draw_circle(start + dir * 5.0 + Vector2(0, 3.0), 1.7, pal["warm"])
		else:
			draw_rect(Rect2(start.x + dir.x * 8.0, start.y + dir.y * 8.0, 2.0, 3.2), pal["warm"])
	if u.hit_flash > 0.55:
		draw_circle(origin + Vector2(0.0, -16.0), 12.0, Color(1, 1, 1, 0.2))


func _draw_vehicle(u: AethSim.Unit, def: Dictionary, pal: Dictionary, iso: Vector2) -> void:
	var shadow_r := 19.0 if u.type == "buggy" else (26.0 if u.type == "harvester" else 25.0)
	draw_colored_polygon(_ellipse_pts(Vector2(iso.x + 4.5, iso.y + 3.5), shadow_r * 1.15, shadow_r * 0.46, 20), Color(0, 0, 0, 0.42))
	var c := cos(u.facing)
	var s := sin(u.facing)
	var s_ang := atan2((c + s) * HH, (c - s) * HW)
	draw_set_transform(iso, s_ang, Vector2(1.0, 0.62))
	match u.type:
		"buggy":
			_draw_wheels([-12.0, 11.0], 10.5, 8.0, 4.6)
			_draw_poly([Vector2(-17, -6), Vector2(-9, -8.6), Vector2(8, -8.2), Vector2(19, -3.4), Vector2(20, 3.2), Vector2(8, 8.4), Vector2(-9, 8.8), Vector2(-17, 6.6)], pal["primary"].lerp(pal["secondary"], 0.5))
			draw_rect(Rect2(-12.0, -1.8, 16.0, 3.6), pal["primary"])
			draw_rect(Rect2(-12.0, -1.8, 16.0, 1.2), Color(1, 1, 1, 0.22))
			_draw_poly([Vector2(3, -6.2), Vector2(11, -5.2), Vector2(14, -2.4), Vector2(14, 2.4), Vector2(11, 5.2), Vector2(3, 6)], Color("0a1a22"))
			draw_circle(Vector2(19.4, -3.2), 1.2, pal["warm"])
			draw_circle(Vector2(19.4, 3.2), 1.2, pal["warm"])
			draw_rect(Rect2(-19.0, -9.0, 3.2, 18.0), Color("111c21"))
		"titan":
			_draw_tracks(21.0, 10.2, 16.6, pal)
			_draw_poly([Vector2(-21, -9.4), Vector2(-11, -12.2), Vector2(13, -11.2), Vector2(23, -6.4), Vector2(24, 0), Vector2(23, 6.4), Vector2(13, 11.2), Vector2(-11, 12.2), Vector2(-21, 9.4), Vector2(-23, 0)], pal["hull_top"].lerp(pal["hull_right"], 0.5))
			draw_rect(Rect2(-13.0, -12.4, 22.0, 2.3), pal["primary"])
			draw_rect(Rect2(-13.0, 10.1, 22.0, 2.3), pal["primary"])
			draw_rect(Rect2(-20.0, -6.4, 9.0, 12.8), Color(0.03, 0.055, 0.07, 0.65))
			for i in range(4):
				draw_rect(Rect2(-18.5, -4.8 + i * 2.7, 6.0, 1.2), Color(pal["hull_trim"], 0.7))
			draw_circle(Vector2(21.0, -4.6), 1.4, pal["warm"])
			draw_circle(Vector2(21.0, 4.6), 1.4, pal["warm"])
		"juggernaut":
			_draw_tracks(24.0, 11.0, 18.4, pal)
			draw_rect(Rect2(-29.0, -17.5, 8.0, 5.4), pal["hull_dark"])
			draw_rect(Rect2(-29.0, 12.1, 8.0, 5.4), pal["hull_dark"])
			_draw_poly([Vector2(-24, -10.2), Vector2(-12, -13.2), Vector2(14, -12), Vector2(25, -6.8), Vector2(26, 6.8), Vector2(14, 12), Vector2(-12, 13.2), Vector2(-24, 10.2)], pal["hull_top"].lerp(pal["hull_right"], 0.5))
			draw_rect(Rect2(-15.0, -13.4, 26.0, 2.3), pal["primary"])
			draw_rect(Rect2(-15.0, 11.1, 26.0, 2.3), pal["primary"])
			for i in range(4):
				draw_rect(Rect2(-21.0 + i * 2.6, -9.4, 2.1, 18.8), pal["warm"] if i % 2 == 0 else Color("11191d"))
			draw_rect(Rect2(-14.0, -7.0, 10.0, 14.0), Color(0.03, 0.055, 0.07, 0.6))
		"harvester":
			_draw_tracks(23.0, 11.2, 18.8, pal)
			_draw_poly([Vector2(-23, -10), Vector2(-8, -13), Vector2(14, -12.4), Vector2(25, -7.5), Vector2(27, 0), Vector2(25, 7.5), Vector2(14, 12.4), Vector2(-8, 13), Vector2(-23, 10)], pal["hull_top"].lerp(pal["hull_right"], 0.5))
			draw_rect(Rect2(6.0, -9.4, 15.0, 18.8), Color("0e1c23"))
			_draw_poly([Vector2(9, -7.2), Vector2(19, -6), Vector2(21, 0), Vector2(19, 6), Vector2(9, 7.2)], Color("0a1b24"))
			draw_rect(Rect2(8.4, -1.6, 12.0, 3.2), pal["primary"])
			draw_circle(Vector2(23.2, -5.0), 1.5, pal["warm"])
			draw_circle(Vector2(23.2, 5.0), 1.5, pal["warm"])
			draw_rect(Rect2(-22.0, -10.8, 27.0, 21.6), pal["hull_dark"])
			var cap: float = def["cargo"]
			var ratio: float = clampf(u.cargo / cap, 0.0, 1.0)
			if ratio > 0.02:
				var pulse := 0.85 + 0.15 * sin(anim * 4.0)
				draw_rect(Rect2(-20.2, -8.4, 22.5 * ratio, 16.8), Color(pal["primary"], pulse))
				draw_rect(Rect2(-20.2, -8.4, 22.5 * ratio, 5.0), Color(pal["glow"], 0.35 * pulse))
			else:
				draw_rect(Rect2(-19.0, -7.4, 19.0, 14.8), Color(0, 0, 0, 0.35))
			for i in range(4):
				draw_rect(Rect2(-16.0 + i * 7.0, -7.4, 1.6, 14.8), Color(pal["hull_trim"], 0.35))
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	# Turret layer.
	if u.type == "titan" or u.type == "juggernaut":
		var tc := cos(u.turret_facing)
		var ts := sin(u.turret_facing)
		var t_ang := atan2((tc + ts) * HH, (tc - ts) * HW)
		var rec: float = u.recoil * (5.0 if u.type == "titan" else 7.0)
		draw_set_transform(iso + Vector2(0.0, -11.0 if u.type == "juggernaut" else -9.0), t_ang, Vector2(1.0, 0.62))
		if u.type == "titan":
			draw_rect(Rect2(8.0 - rec, -2.5, 29.0, 5.0), pal["hull_trim"])
			draw_rect(Rect2(34.0 - rec, -3.6, 5.0, 7.2), pal["hull_dark"])
			_draw_poly([Vector2(-12, -9), Vector2(4, -10), Vector2(12, -6), Vector2(14, 0), Vector2(12, 6), Vector2(4, 10), Vector2(-12, 9), Vector2(-15, 0)], pal["hull_trim"].lerp(pal["hull_top"], 0.5))
			draw_rect(Rect2(-8.0, -2.1, 12.0, 4.2), pal["primary"])
			draw_circle(Vector2(-6.0, 0.0), 3.4, pal["hull_dark"])
			draw_circle(Vector2(-6.0, 0.0), 1.6, pal["glow"])
		else:
			draw_rect(Rect2(6.0 - rec, -3.0, 46.0, 6.0), pal["hull_trim"])
			draw_rect(Rect2(14.0 - rec, -3.9, 26.0, 7.8), pal["hull_right"])
			draw_rect(Rect2(48.0 - rec, -4.8, 6.5, 9.6), pal["hull_dark"])
			_draw_poly([Vector2(-15, -10), Vector2(4, -11.4), Vector2(13, -7), Vector2(15, 0), Vector2(13, 7), Vector2(4, 11.4), Vector2(-15, 10), Vector2(-18, 0)], pal["hull_trim"].lerp(pal["hull_top"], 0.5))
			draw_rect(Rect2(-10.0, -2.6, 15.0, 5.2), pal["primary"])
			draw_circle(Vector2(-7.0, 0.0), 4.0, pal["hull_dark"])
			draw_circle(Vector2(-7.0, 0.0), 2.0, pal["warm"])
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	if u.hit_flash > 0.55:
		draw_circle(Vector2(iso.x, iso.y - 8.0), shadow_r * 0.85, Color(1, 0.86, 0.7, 0.2))


func _draw_wheels(xs: Array, y: float, w: float, h: float) -> void:
	for x in xs:
		for s in [-1.0, 1.0]:
			draw_rect(Rect2(x - w / 2.0, s * y - h / 2.0, w, h), Color("0c1418"))


func _draw_tracks(half_len: float, y_in: float, y_out: float, pal: Dictionary) -> void:
	for s in [-1.0, 1.0]:
		var top: float = s * y_in - 2.0 if s < 0 else s * y_in
		var bottom: float = s * y_out + 2.0 if s > 0 else s * y_out
		draw_rect(Rect2(-half_len, s * y_in, half_len * 2.0, s * y_out - s * y_in), Color("0d1519"))
		for x in range(int(-half_len + 3.0), int(half_len - 1.0), 4):
			draw_rect(Rect2(x, s * y_in + 1.2, 2.0, absf(s * y_out - s * y_in) - 2.4), Color(pal["hull_trim"], 0.4))
		draw_rect(Rect2(-half_len + 0.5, minf(top, bottom) + 0.5, half_len * 2.0 - 1.0, absf(bottom - top) - 1.0), Color(0.55, 0.67, 0.7, 0.16), false, 1.0)


func _draw_poly(points: Array, color: Color) -> void:
	draw_colored_polygon(PackedVector2Array(points), color)


# ------------------------------------------------------------------ projectiles, strikes, fx

func _draw_projectiles() -> void:
	for p in sim.projectiles:
		var iso := AethMap.tile_to_iso(float(p["x"]), float(p["y"]))
		var pal := _team_pal(p["team"])
		if p["kind"] == "rocket":
			draw_circle(Vector2(iso.x, iso.y - 15.0), 3.4, Color(pal["warm"], 0.9))
			draw_circle(Vector2(iso.x, iso.y - 15.0), 1.8, Color(1, 1, 1, 0.9))
		else:
			draw_circle(Vector2(iso.x, iso.y - 15.0), 2.4, Color("ffe2a0"))
	for b in sim.ballistics:
		var t: float = clampf(float(b["t"]) / maxf(0.01, float(b["duration"])), 0.0, 1.0)
		var x := lerpf(float(b["x0"]), float(b["x1"]), t)
		var y := lerpf(float(b["y0"]), float(b["y1"]), t)
		var iso2 := AethMap.tile_to_iso(x, y)
		var arc := sin(t * PI) * float(b["height"])
		draw_colored_polygon(_ellipse_pts(Vector2(iso2.x, iso2.y), 5.0, 2.4, 12), Color(0, 0, 0, 0.3))
		draw_circle(Vector2(iso2.x, iso2.y - 10.0 - arc), 3.0, Color("ffd27a"))
		draw_circle(Vector2(iso2.x, iso2.y - 10.0 - arc), 1.5, Color(1, 1, 1, 0.8))


func _draw_strikes() -> void:
	for s in sim.strikes:
		var c := AethMap.tile_to_iso(float(s["tx"]), float(s["ty"]))
		var r: float = float(AethData.STRIKE["radius"])
		var ring := _ellipse_pts(c, r * 50.9, r * 25.45, 36)
		draw_polyline(_closed(ring), Color(1.0, 0.56, 0.25, 0.85), 2.0)
		draw_colored_polygon(ring, Color(1.0, 0.45, 0.2, 0.08 + 0.05 * sin(anim * 10.0)))


func _draw_fx() -> void:
	for f in sim.fx:
		var t: float = 1.0 - clampf(float(f["life"]) / maxf(0.001, float(f["max_life"])), 0.0, 1.0)
		match f["kind"]:
			"ring":
				var r := lerpf(float(f["r0"]), float(f["r1"]), sqrt(t))
				var c := Color(f["color"], 1.0 - t)
				draw_polyline(_closed(_ellipse_pts(Vector2(float(f["x"]), float(f["y"])), r, r * 0.5, 26)), c, 2.2)
			"flash":
				var c2 := Color(f["color"], 1.0 - t)
				draw_circle(Vector2(float(f["x"]), float(f["y"])), float(f["size"]) * (1.0 + t * 0.4), c2)
			"spark":
				draw_circle(Vector2(float(f["x"]), float(f["y"])), 2.2 * float(f["size"]) * (1.0 - t), Color(1.0, 0.9, 0.65, 1.0 - t))
			"tracer":
				var c3 := Color(f["color"], 1.0 - t)
				draw_line(Vector2(float(f["x1"]), float(f["y1"])), Vector2(float(f["x2"]), float(f["y2"])), c3, float(f["width"]))
			"explosion":
				var c0 := Vector2(float(f["x"]), float(f["y"]))
				var sz: float = float(f["size"])
				draw_circle(c0, (18.0 + 30.0 * t) * sz, Color(1.0, 0.55, 0.2, (1.0 - t) * 0.45))
				draw_circle(c0, (10.0 + 16.0 * t) * sz, Color(1.0, 0.8, 0.45, (1.0 - t) * 0.7))
				draw_circle(c0, (5.0 + 8.0 * t) * sz, Color(1.0, 0.97, 0.85, 1.0 - t))
				for k in range(5):
					var ang := k * 1.2566 + float(f["life"]) * 2.0
					var d := (14.0 + 34.0 * t) * sz
					draw_line(c0, c0 + Vector2(cos(ang) * d, sin(ang) * d * 0.55), Color(1.0, 0.8, 0.5, (1.0 - t) * 0.7), 2.0)


func _draw_ghost() -> void:
	if sim.mode != "play":
		return
	if sim.placing_type != "":
		var def: Dictionary = AethData.BUILDINGS[sim.placing_type]
		var origin := sim.placement_origin(sim.placing_type, hover_tile.x, hover_tile.y)
		var valid := sim.can_place(sim.placing_type, origin.x, origin.y)
		var w: int = def["w"]
		var h: int = def["h"]
		var tc := AethMap.tile_to_iso(origin.x, origin.y)
		var rc := AethMap.tile_to_iso(origin.x + w, origin.y)
		var bc := AethMap.tile_to_iso(origin.x + w, origin.y + h)
		var lc := AethMap.tile_to_iso(origin.x, origin.y + h)
		var col := Color(0.45, 1.0, 0.65, 0.32) if valid else Color(1.0, 0.36, 0.32, 0.34)
		var line_col := Color(0.45, 1.0, 0.65, 0.95) if valid else Color(1.0, 0.36, 0.32, 0.95)
		var fp := PackedVector2Array([tc, rc, bc, lc])
		draw_colored_polygon(fp, col)
		draw_polyline(_closed(fp), line_col, 2.0)
		if def["weapon"] != null:
			var c := AethMap.tile_to_iso(origin.x + w / 2.0, origin.y + h / 2.0)
			var rr: float = def["weapon"]["range"]
			draw_polyline(_closed(_ellipse_pts(c, rr * 50.9, rr * 25.45, 36)), Color(0.37, 0.89, 1.0, 0.35), 1.5)
	elif sim.strike_targeting:
		var c2 := AethMap.tile_to_iso(hover_tile.x, hover_tile.y)
		var rr2: float = float(AethData.STRIKE["radius"])
		var ring := _ellipse_pts(c2, rr2 * 50.9, rr2 * 25.45, 36)
		draw_polyline(_closed(ring), Color(1.0, 0.55, 0.25, 0.95), 2.2)
		draw_line(c2 + Vector2(-18, 0), c2 + Vector2(18, 0), Color(1.0, 0.55, 0.25, 0.8), 1.5)
		draw_line(c2 + Vector2(0, -9), c2 + Vector2(0, 9), Color(1.0, 0.55, 0.25, 0.8), 1.5)
	elif sim.attack_move_targeting:
		var c3 := AethMap.tile_to_iso(hover_tile.x, hover_tile.y)
		draw_polyline(_closed(_ellipse_pts(c3, 22.0, 11.0, 20)), Color(1.0, 0.7, 0.35, 0.9), 2.0)
