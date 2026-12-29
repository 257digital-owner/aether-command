class_name AethMain
extends Node2D
## Entry point: owns the map, simulation, renderer, camera and HUD; handles input.

const ZOOM_MIN := 0.55
const ZOOM_MAX := 1.6
const PAN_SPEED := 950.0
const DRAG_THRESHOLD := 6.0

var map: AethMap
var sim: AethSim
var view: AethView
var camera: Camera2D
var hud: AethHud

var zoom := 1.0
var _selecting := false
var _sel_start := Vector2.ZERO
var _sel_cur := Vector2.ZERO
var _panning := false
var _pan_last := Vector2.ZERO
var _last_mode := "menu"


func _ready() -> void:
	map = AethMap.new()
	sim = AethSim.new(map)
	view = AethView.new()
	add_child(view)
	view.setup(sim)
	camera = Camera2D.new()
	add_child(camera)
	camera.make_current()
	camera.position = AethMap.tile_to_iso(16.5, 41.0) + Vector2(0.0, -20.0)
	camera.zoom = Vector2(zoom, zoom)
	hud = AethHud.new()
	add_child(hud)
	hud.setup(sim, view)
	hud.start_requested.connect(_on_start_requested)
	hud.again_requested.connect(_on_again_requested)
	hud.camera_requested.connect(_on_camera_requested)
	hud.show_start()
	_clamp_camera()


func _on_start_requested(diff: String) -> void:
	sim.start_skirmish(diff)
	hud.hide_overlays()
	_last_mode = "play"
	_center_on_base()


func _on_again_requested() -> void:
	sim.mode = "menu"
	_last_mode = "menu"
	hud.show_start()


func _on_camera_requested(world_pos: Vector2) -> void:
	camera.position = world_pos
	_clamp_camera()


func _center_on_base() -> void:
	var hub = sim.get_building(sim.local_team, "hub")
	if hub != null:
		camera.position = AethMap.tile_to_iso(hub.tx + hub.w / 2.0, hub.ty + hub.h / 2.0) + Vector2(0.0, -30.0)
	else:
		camera.position = AethMap.tile_to_iso(16.5, 41.0)
	_clamp_camera()


func _process(delta: float) -> void:
	if sim.mode == "play" or sim.mode == "won" or sim.mode == "lost":
		sim.tick(delta)
	if sim.mode != _last_mode:
		if (sim.mode == "won" or sim.mode == "lost") and _last_mode == "play":
			hud.show_end(sim.mode == "won")
		_last_mode = sim.mode

	# Camera pan with the arrow keys.
	if sim.mode != "menu":
		var dir := Vector2.ZERO
		if Input.is_key_pressed(KEY_LEFT):
			dir.x -= 1.0
		if Input.is_key_pressed(KEY_RIGHT):
			dir.x += 1.0
		if Input.is_key_pressed(KEY_UP):
			dir.y -= 1.0
		if Input.is_key_pressed(KEY_DOWN):
			dir.y += 1.0
		if dir != Vector2.ZERO:
			camera.position += dir.normalized() * (PAN_SPEED / zoom) * delta
			_clamp_camera()

	# Hover tile and selection rectangle.
	var mouse_screen := get_viewport().get_mouse_position()
	var mouse_world := _screen_to_world(mouse_screen)
	var tile := AethMap.iso_to_tile(mouse_world)
	view.hover_tile = Vector2(clampf(tile.x, 0.0, float(AethMap.MAP_W) - 0.01), clampf(tile.y, 0.0, float(AethMap.MAP_H) - 0.01))
	if _selecting:
		_sel_cur = mouse_screen
		var a := _screen_to_world(_sel_start)
		var b := _screen_to_world(_sel_cur)
		var top_left := Vector2(minf(a.x, b.x), minf(a.y, b.y))
		var sz := Vector2(absf(b.x - a.x), absf(b.y - a.y))
		view.drag_active = true
		view.drag_rect = Rect2(top_left, sz)
	else:
		view.drag_active = false


func _screen_to_world(screen_pos: Vector2) -> Vector2:
	var vp := get_viewport_rect().size
	return camera.position + (screen_pos - vp * 0.5) / zoom


func _clamp_camera() -> void:
	var vp := get_viewport_rect().size
	var half := vp / (2.0 * zoom)
	if half.x * 2.0 >= AethMap.WORLD_W:
		camera.position.x = AethMap.WORLD_W * 0.5
	else:
		camera.position.x = clampf(camera.position.x, half.x, AethMap.WORLD_W - half.x)
	if half.y * 2.0 >= AethMap.WORLD_H:
		camera.position.y = AethMap.WORLD_H * 0.5
	else:
		camera.position.y = clampf(camera.position.y, half.y, AethMap.WORLD_H - half.y)


func _zoom_at(screen_pos: Vector2, factor: float) -> void:
	var vp := get_viewport_rect().size
	var new_zoom := clampf(zoom * factor, ZOOM_MIN, ZOOM_MAX)
	if new_zoom == zoom:
		return
	var world_before := camera.position + (screen_pos - vp * 0.5) / zoom
	zoom = new_zoom
	camera.zoom = Vector2(zoom, zoom)
	camera.position = world_before - (screen_pos - vp * 0.5) / zoom
	_clamp_camera()


func _cancel_modes() -> void:
	sim.placing_type = ""
	sim.strike_targeting = false
	sim.attack_move_targeting = false


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_WHEEL_UP and mb.pressed:
			if sim.mode != "menu":
				_zoom_at(mb.position, 1.1)
			return
		if mb.button_index == MOUSE_BUTTON_WHEEL_DOWN and mb.pressed:
			if sim.mode != "menu":
				_zoom_at(mb.position, 1.0 / 1.1)
			return
		if mb.button_index == MOUSE_BUTTON_MIDDLE:
			_panning = mb.pressed
			_pan_last = mb.position
			return
		if sim.mode != "play":
			return
		var world := _screen_to_world(mb.position)
		var tile := AethMap.iso_to_tile(world)
		if mb.button_index == MOUSE_BUTTON_LEFT and mb.pressed:
			if sim.placing_type != "":
				var origin := sim.placement_origin(sim.placing_type, tile.x, tile.y)
				sim.try_place_at(origin.x, origin.y)
				return
			if sim.strike_targeting:
				sim.execute_strike(tile.x, tile.y)
				return
			if sim.attack_move_targeting:
				sim.command_move(tile.x, tile.y, true)
				sim.attack_move_targeting = false
				return
			_selecting = true
			_sel_start = mb.position
			_sel_cur = mb.position
		elif mb.button_index == MOUSE_BUTTON_LEFT and not mb.pressed:
			if _selecting:
				_selecting = false
				view.drag_active = false
				_finish_selection(mb)
		elif mb.button_index == MOUSE_BUTTON_RIGHT and mb.pressed:
			if sim.placing_type != "" or sim.strike_targeting or sim.attack_move_targeting:
				_cancel_modes()
			else:
				sim.right_click_at(tile.x, tile.y)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _panning:
			camera.position -= (mm.position - _pan_last) / zoom
			_pan_last = mm.position
			_clamp_camera()
	elif event is InputEventKey:
		var key := event as InputEventKey
		if not key.pressed or key.echo:
			return
		if sim.mode != "play":
			return
		match key.keycode:
			KEY_A:
				sim.placing_type = ""
				sim.strike_targeting = false
				sim.attack_move_targeting = not sim.attack_move_targeting
			KEY_S:
				sim.command_stop()
			KEY_H:
				sim.command_harvest()
			KEY_F:
				sim.begin_strike()
			KEY_P:
				sim.paused = not sim.paused
			KEY_SPACE:
				_center_on_base()
			KEY_ESCAPE:
				if sim.placing_type != "" or sim.strike_targeting or sim.attack_move_targeting:
					_cancel_modes()
				else:
					sim.clear_selection()


func _finish_selection(mb: InputEventMouseButton) -> void:
	var shift: bool = mb.shift_pressed
	var screen_dist := (_sel_cur - _sel_start).length()
	if screen_dist < DRAG_THRESHOLD:
		var world := _screen_to_world(mb.position)
		var tile := AethMap.iso_to_tile(world)
		var pick := sim.pick_entity_at(tile.x, tile.y)
		if pick.is_empty():
			if not shift:
				sim.clear_selection()
		else:
			sim.select_entity(int(pick["id"]), shift)
		return
	var a := _screen_to_world(_sel_start)
	var b := _screen_to_world(mb.position)
	var rect := Rect2(Vector2(minf(a.x, b.x), minf(a.y, b.y)), Vector2(absf(b.x - a.x), absf(b.y - a.y)))
	var found: Array = []
	for u in sim.units:
		if u.dead or u.team != sim.local_team:
			continue
		var iso := AethMap.tile_to_iso(u.x, u.y)
		if rect.has_point(Vector2(iso.x, iso.y - 10.0)) or rect.has_point(iso):
			found.append(u)
	if not shift:
		sim.clear_selection()
	for u in found:
		sim.select_entity(u.id, true)
	if found.is_empty() and not shift:
		# A drag that only covered a structure selects that structure.
		var mid := rect.get_center()
		var pick2 := sim.pick_entity_at(AethMap.iso_to_tile(mid).x, AethMap.iso_to_tile(mid).y)
		if not pick2.is_empty():
			sim.select_entity(int(pick2["id"]), false)
