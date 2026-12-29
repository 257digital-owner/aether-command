class_name AethHud
extends CanvasLayer
## In-game HUD, start screen, end screen and minimap for Aether Command.

signal start_requested(difficulty: String)
signal again_requested
signal camera_requested(world_pos: Vector2)

const ACCENT := Color("5fe3ff")
const WARN := Color("ffc15a")
const GOOD := Color("6ff0a0")
const BAD := Color("ff6559")
const MUTED := Color("8fa8b8")
const TEXT := Color("dbeeff")
const PANEL_BG := Color(0.035, 0.07, 0.09, 0.92)
const PANEL_BORDER := Color(0.2, 0.36, 0.44, 0.9)

var sim: AethSim
var view: AethView

var _built := false
var _credits_label: Label
var _power_label: Label
var _objective_label: Label
var _time_label: Label
var _alerts_label: RichTextLabel
var _select_label: Label
var _select_detail: Label
var _queue_label: Label
var _mode_label: Label
var _pause_label: Label
var _bottom_panel: PanelContainer
var _top_panel: PanelContainer
var _unit_buttons := {}
var _building_buttons := {}
var _strike_button: Button
var _attack_move_button: Button
var _start_overlay: ColorRect
var _end_overlay: ColorRect
var _end_title: Label
var _end_detail: Label
var _minimap: MiniMap


class MiniMap extends Control:
	var hud: AethHud

	func _draw() -> void:
		if hud == null or hud.sim == null or hud.view == null:
			return
		_draw_map()

	func _draw_map() -> void:
		var w := size.x
		var h := size.y
		var sx := w / AethMap.WORLD_W
		var sy := h / AethMap.WORLD_H
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.02, 0.045, 0.06, 0.95))
		var m := hud.sim.map
		for ty in range(0, AethMap.MAP_H, 2):
			for tx in range(0, AethMap.MAP_W, 2):
				var i := AethMap.idx(tx, ty)
				var iso := AethMap.tile_to_iso(tx + 1.0, ty + 1.0)
				var col: Color = hud.view._tile_colors[i]
				var kind := m.terrain[i]
				if kind == AethMap.T_CRYSTAL:
					col = Color(0.35, 0.8, 0.88)
				elif kind == AethMap.T_WATER:
					col = Color(0.08, 0.3, 0.42)
				elif kind == AethMap.T_ROCK:
					col = Color(0.2, 0.24, 0.23)
				col = col.lightened(0.12)
				if m.vis[i] == 0:
					col = col.darkened(0.72)
				elif m.vis[i] == 1:
					col = col.darkened(0.35)
				draw_rect(Rect2(iso.x * sx - 2.2, iso.y * sy - 1.2, 4.4, 2.4), col)
		for b in hud.sim.buildings:
			if b.dead or (b.team != hud.sim.local_team and not hud.sim.is_entity_visible(b)):
				continue
			var bc := AethMap.tile_to_iso(b.tx + b.w / 2.0, b.ty + b.h / 2.0)
			var pal := AethData.team_color(b.team)
			draw_rect(Rect2(bc.x * sx - 3.5, bc.y * sy - 2.5, 7.0, 5.0), pal["primary"])
		for u in hud.sim.units:
			if u.dead or (u.team != hud.sim.local_team and not hud.sim.is_entity_visible(u)):
				continue
			var uc := AethMap.tile_to_iso(u.x, u.y)
			var pal2 := AethData.team_color(u.team)
			draw_rect(Rect2(uc.x * sx - 1.5, uc.y * sy - 1.5, 3.0, 3.0), pal2["glow"])
		# Camera view rectangle.
		var inv := get_viewport().get_canvas_transform().affine_inverse()
		var vp := get_viewport_rect().size
		var corners := [Vector2(0, 0), Vector2(vp.x, 0), Vector2(vp.x, vp.y), Vector2(0, vp.y)]
		var world_pts: Array = []
		for cnr in corners:
			world_pts.append(inv * cnr)
		# World-space camera rect projected into minimap space (axis aligned approximation).
		var min_x := INF
		var max_x := -INF
		var min_y := INF
		var max_y := -INF
		for p in world_pts:
			var tp := AethMap.iso_to_tile(p)
			min_x = minf(min_x, tp.x)
			max_x = maxf(max_x, tp.x)
			min_y = minf(min_y, tp.y)
			max_y = maxf(max_y, tp.y)
		var iso_tl := AethMap.tile_to_iso(min_x, min_y)
		var iso_br := AethMap.tile_to_iso(max_x, max_y)
		var rx := minf(iso_tl.x, iso_br.x) * sx
		var ry := minf(iso_tl.y, iso_br.y) * sy
		draw_rect(Rect2(rx, ry, absf(iso_br.x - iso_tl.x) * sx, absf(iso_br.y - iso_tl.y) * sy), Color(0.37, 0.89, 1.0, 0.85), false, 1.4)
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.37, 0.89, 1.0, 0.35), false, 1.0)

	func _gui_input(event: InputEvent) -> void:
		if hud == null or hud.sim == null:
			return
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			var w := size.x
			var h := size.y
			var p: Vector2 = event.position
			hud.camera_requested.emit(Vector2(p.x / w * AethMap.WORLD_W, p.y / h * AethMap.WORLD_H))
			accept_event()
		elif event is InputEventMouseMotion and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
			var w2 := size.x
			var h2 := size.y
			var p2: Vector2 = event.position
			hud.camera_requested.emit(Vector2(p2.x / w2 * AethMap.WORLD_W, p2.y / h2 * AethMap.WORLD_H))
			accept_event()


func setup(p_sim: AethSim, p_view: AethView) -> void:
	sim = p_sim
	view = p_view
	if not _built:
		_build()


func _make_style(bg: Color, border: Color, radius: int = 6, margin: int = 8) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(radius)
	sb.content_margin_left = margin
	sb.content_margin_right = margin
	sb.content_margin_top = margin * 0.6
	sb.content_margin_bottom = margin * 0.6
	return sb


func _style_button(btn: Button, font_size: int = 12) -> void:
	btn.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.11, 0.14, 0.95), Color(0.2, 0.35, 0.42), 6, 8))
	btn.add_theme_stylebox_override("hover", _make_style(Color(0.09, 0.18, 0.22, 0.98), ACCENT, 6, 8))
	btn.add_theme_stylebox_override("pressed", _make_style(Color(0.04, 0.09, 0.12, 0.98), ACCENT, 6, 8))
	btn.add_theme_stylebox_override("focus", _make_style(Color(0.06, 0.11, 0.14, 0.95), Color(0.2, 0.35, 0.42), 6, 8))
	btn.add_theme_color_override("font_color", TEXT)
	btn.add_theme_color_override("font_hover_color", Color.WHITE)
	btn.add_theme_font_size_override("font_size", font_size)
	btn.focus_mode = Control.FOCUS_NONE


func _label(text: String, size: int = 14, color: Color = TEXT) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


func _build() -> void:
	_built = true
	layer = 5
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	# ---------------- Top bar ----------------
	_top_panel = PanelContainer.new()
	_top_panel.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	_top_panel.offset_bottom = 42
	_top_panel.add_theme_stylebox_override("panel", _make_style(PANEL_BG, PANEL_BORDER, 0, 10))
	_top_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_top_panel)
	var top_row := HBoxContainer.new()
	top_row.add_theme_constant_override("separation", 26)
	top_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_panel.add_child(top_row)
	top_row.add_child(_label("AETHER COMMAND", 18, ACCENT))
	_credits_label = _label("AETHERIUM 3000", 15, WARN)
	top_row.add_child(_credits_label)
	_power_label = _label("POWER 60 / 0", 15, TEXT)
	top_row.add_child(_power_label)
	_objective_label = _label("", 14, MUTED)
	top_row.add_child(_objective_label)
	_time_label = _label("", 14, MUTED)
	top_row.add_child(_time_label)
	_pause_label = _label("PAUSED — press P to resume", 14, WARN)
	_pause_label.visible = false
	top_row.add_child(_pause_label)

	# ---------------- Alerts ----------------
	_alerts_label = RichTextLabel.new()
	_alerts_label.bbcode_enabled = true
	_alerts_label.scroll_active = false
	_alerts_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_alerts_label.anchor_left = 0.5
	_alerts_label.anchor_right = 0.5
	_alerts_label.offset_left = -330
	_alerts_label.offset_right = 330
	_alerts_label.offset_top = 50
	_alerts_label.offset_bottom = 150
	_alerts_label.add_theme_font_size_override("normal_font_size", 15)
	_alerts_label.add_theme_color_override("default_color", TEXT)
	_alerts_label.text = ""
	root.add_child(_alerts_label)

	# ---------------- Bottom panel ----------------
	_bottom_panel = PanelContainer.new()
	_bottom_panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	_bottom_panel.offset_top = -178
	_bottom_panel.offset_bottom = 0
	_bottom_panel.add_theme_stylebox_override("panel", _make_style(PANEL_BG, PANEL_BORDER, 0, 10))
	root.add_child(_bottom_panel)
	var bottom_row := HBoxContainer.new()
	bottom_row.add_theme_constant_override("separation", 16)
	_bottom_panel.add_child(bottom_row)

	# Selection panel.
	var sel_box := VBoxContainer.new()
	sel_box.custom_minimum_size = Vector2(230, 0)
	sel_box.add_theme_constant_override("separation", 4)
	bottom_row.add_child(sel_box)
	_select_label = _label("No selection", 15, TEXT)
	sel_box.add_child(_select_label)
	_select_detail = _label("", 12, MUTED)
	_select_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_select_detail.custom_minimum_size = Vector2(230, 0)
	sel_box.add_child(_select_detail)

	# Command card.
	var cmd_box := VBoxContainer.new()
	cmd_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cmd_box.add_theme_constant_override("separation", 5)
	bottom_row.add_child(cmd_box)

	_mode_label = _label("", 12, WARN)
	cmd_box.add_child(_mode_label)

	var build_row := HBoxContainer.new()
	build_row.add_theme_constant_override("separation", 5)
	cmd_box.add_child(build_row)
	build_row.add_child(_label("BASE", 11, MUTED))
	for type in AethData.BUILDING_ORDER:
		var def: Dictionary = AethData.BUILDINGS[type]
		var btn := Button.new()
		btn.text = "%s\n%d" % [def["name"], def["cost"]]
		btn.custom_minimum_size = Vector2(84, 42)
		btn.tooltip_text = "%s (%s)\n%s\nCost: %d" % [def["name"], def["role"], def["blurb"], def["cost"]]
		_style_button(btn)
		btn.pressed.connect(_on_building_button.bind(type))
		build_row.add_child(btn)
		_building_buttons[type] = btn

	var army_row := HBoxContainer.new()
	army_row.add_theme_constant_override("separation", 5)
	cmd_box.add_child(army_row)
	army_row.add_child(_label("ARMY", 11, MUTED))
	for type in AethData.UNIT_ORDER:
		var def2: Dictionary = AethData.UNITS[type]
		var btn2 := Button.new()
		btn2.text = "%s\n%d" % [def2["name"], def2["cost"]]
		btn2.custom_minimum_size = Vector2(84, 42)
		btn2.tooltip_text = "%s (%s)\n%s\nCost: %d" % [def2["name"], def2["role"], def2["blurb"], def2["cost"]]
		_style_button(btn2)
		btn2.pressed.connect(_on_unit_button.bind(type))
		army_row.add_child(btn2)
		_unit_buttons[type] = btn2

	var action_row := HBoxContainer.new()
	action_row.add_theme_constant_override("separation", 5)
	cmd_box.add_child(action_row)
	_attack_move_button = Button.new()
	_attack_move_button.text = "Attack-Move (A)"
	_attack_move_button.tooltip_text = "Then click a spot: units move there and engage anything they meet."
	_style_button(_attack_move_button)
	_attack_move_button.pressed.connect(_on_attack_move)
	action_row.add_child(_attack_move_button)
	var stop_btn := Button.new()
	stop_btn.text = "Stop (S)"
	_style_button(stop_btn)
	stop_btn.pressed.connect(func(): sim.command_stop())
	action_row.add_child(stop_btn)
	var harvest_btn := Button.new()
	harvest_btn.text = "Harvest (H)"
	harvest_btn.tooltip_text = "Selected harvesters resume automatic mining."
	_style_button(harvest_btn)
	harvest_btn.pressed.connect(func(): sim.command_harvest())
	action_row.add_child(harvest_btn)
	_strike_button = Button.new()
	_strike_button.text = "Orbital Strike (F)"
	_strike_button.tooltip_text = "Requires a Radar Uplink. Then click a target area."
	_style_button(_strike_button)
	_strike_button.pressed.connect(_on_strike)
	action_row.add_child(_strike_button)

	_queue_label = _label("", 12, MUTED)
	cmd_box.add_child(_queue_label)

	# Minimap.
	var mini_box := VBoxContainer.new()
	mini_box.add_theme_constant_override("separation", 3)
	bottom_row.add_child(mini_box)
	_minimap = MiniMap.new()
	_minimap.hud = self
	_minimap.custom_minimum_size = Vector2(216, 108)
	_minimap.mouse_filter = Control.MOUSE_FILTER_STOP
	_minimap.tooltip_text = "Click or drag to move the camera"
	mini_box.add_child(_minimap)
	mini_box.add_child(_label("Click map to move camera", 10, MUTED))

	# ---------------- Start overlay ----------------
	_start_overlay = ColorRect.new()
	_start_overlay.color = Color(0.015, 0.035, 0.045, 0.96)
	_start_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(_start_overlay)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_start_overlay.add_child(center)
	var start_box := VBoxContainer.new()
	start_box.add_theme_constant_override("separation", 12)
	start_box.custom_minimum_size = Vector2(880, 0)
	center.add_child(start_box)
	var title := _label("AETHER COMMAND", 56, ACCENT)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	start_box.add_child(title)
	var sub := _label("GODOT 4 SKIRMISH PORT  •  VANGUARD INITIATIVE vs CRIMSON DOMINION", 15, MUTED)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	start_box.add_child(sub)
	var blurb := _label("Harvest Aetherium, build your base, and destroy the Crimson Dominion.", 16, TEXT)
	blurb.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	start_box.add_child(blurb)
	var gap := Control.new()
	gap.custom_minimum_size = Vector2(0, 8)
	start_box.add_child(gap)

	var diff_row := HBoxContainer.new()
	diff_row.alignment = BoxContainer.ALIGNMENT_CENTER
	diff_row.add_theme_constant_override("separation", 18)
	start_box.add_child(diff_row)
	for diff_id in ["cadet", "veteran", "commander"]:
		var d: Dictionary = AethData.DIFFICULTIES[diff_id]
		var col := VBoxContainer.new()
		col.add_theme_constant_override("separation", 6)
		col.custom_minimum_size = Vector2(264, 0)
		diff_row.add_child(col)
		var b := Button.new()
		b.text = "%s — %s" % [d["name"], d["tagline"]]
		b.custom_minimum_size = Vector2(264, 50)
		_style_button(b, 15)
		b.pressed.connect(_on_start_button.bind(diff_id))
		col.add_child(b)
		var det := _label(d["detail"], 11, MUTED)
		det.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		det.custom_minimum_size = Vector2(264, 0)
		det.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		col.add_child(det)

	var gap2 := Control.new()
	gap2.custom_minimum_size = Vector2(0, 8)
	start_box.add_child(gap2)
	var help := _label(
		"Left click: select  •  Drag: box select  •  Right click: move / attack / harvest\n" +
		"A: attack-move   S: stop   H: harvest   F: orbital strike   Esc: cancel\n" +
		"Arrow keys / middle-drag / minimap: pan camera   Mouse wheel: zoom   Space: jump to base   P: pause",
		13, TEXT)
	help.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	start_box.add_child(help)

	# ---------------- End overlay ----------------
	_end_overlay = ColorRect.new()
	_end_overlay.color = Color(0.015, 0.035, 0.045, 0.86)
	_end_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_end_overlay.visible = false
	root.add_child(_end_overlay)
	var center2 := CenterContainer.new()
	center2.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_end_overlay.add_child(center2)
	var end_box := VBoxContainer.new()
	end_box.add_theme_constant_override("separation", 14)
	end_box.custom_minimum_size = Vector2(520, 0)
	center2.add_child(end_box)
	_end_title = _label("VICTORY", 52, GOOD)
	_end_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	end_box.add_child(_end_title)
	_end_detail = _label("", 16, TEXT)
	_end_detail.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	end_box.add_child(_end_detail)
	var again := Button.new()
	again.text = "PLAY AGAIN"
	again.custom_minimum_size = Vector2(220, 50)
	again.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_style_button(again, 16)
	again.pressed.connect(func(): again_requested.emit())
	end_box.add_child(again)

	_bottom_panel.visible = false
	_top_panel.visible = false
	_alerts_label.visible = false


func _on_start_button(diff: String) -> void:
	start_requested.emit(diff)


func _on_unit_button(type: String) -> void:
	if sim != null:
		sim.enqueue_unit(type)


func _on_building_button(type: String) -> void:
	if sim != null:
		sim.begin_placement(type)


func _on_attack_move() -> void:
	if sim == null:
		return
	sim.placing_type = ""
	sim.strike_targeting = false
	sim.attack_move_targeting = not sim.attack_move_targeting


func _on_strike() -> void:
	if sim != null:
		sim.begin_strike()


func show_start() -> void:
	_start_overlay.visible = true
	_end_overlay.visible = false
	_bottom_panel.visible = false
	_top_panel.visible = false
	_alerts_label.visible = false
	_mode_label.text = ""


func hide_overlays() -> void:
	_start_overlay.visible = false
	_end_overlay.visible = false
	_bottom_panel.visible = true
	_top_panel.visible = true
	_alerts_label.visible = true


func show_end(won: bool) -> void:
	_end_overlay.visible = true
	_end_title.text = "VICTORY" if won else "DEFEAT"
	_end_title.add_theme_color_override("font_color", GOOD if won else BAD)
	var t := int(sim.time)
	var minutes := int(t / 60)
	var seconds := t % 60
	_end_detail.text = "%s\n\nTime: %d:%02d   •   Aetherium harvested: %d\nUnits built: %d   •   Units lost: %d   •   Enemies destroyed: %d\nBuildings raised: %d   •   Buildings lost: %d" % [
		"The Crimson Dominion has fallen." if won else "Your command hub has been overrun.",
		minutes, seconds, int(sim.stats["credits"]),
		int(sim.stats["units_built"]), int(sim.stats["units_lost"]), int(sim.stats["kills"]),
		int(sim.stats["buildings_built"]), int(sim.stats["buildings_lost"]),
	]


func _process(_delta: float) -> void:
	if sim == null or not _built:
		return
	_bottom_panel.visible = sim.mode == "play" or sim.mode == "won" or sim.mode == "lost"
	_top_panel.visible = sim.mode != "menu"
	_alerts_label.visible = sim.mode != "menu"
	if sim.mode == "menu":
		return
	_credits_label.text = "AETHERIUM %d" % int(sim.credits["player"])
	var pw: Dictionary = sim.power["player"]
	_power_label.text = "POWER %d / %d%s" % [int(pw["produced"]), int(pw["used"]), "  LOW" if pw["low"] else ""]
	_power_label.add_theme_color_override("font_color", BAD if pw["low"] else TEXT)
	var enemy_count := 0
	for b in sim.buildings:
		if b.team == "enemy" and not b.dead:
			enemy_count += 1
	_objective_label.text = "ENEMY STRUCTURES %d" % enemy_count
	var t := int(sim.time)
	_time_label.text = "%d:%02d" % [int(t / 60), t % 60]
	_pause_label.visible = sim.paused and sim.mode == "play"
	_update_selection()
	_update_buttons()
	_update_alerts()
	_mode_label.text = _mode_text()
	_minimap.queue_redraw()


func _mode_text() -> String:
	if sim.mode != "play":
		return ""
	if sim.placing_type != "":
		var def: Dictionary = AethData.BUILDINGS[sim.placing_type]
		return "PLACING %s — left click to build, right click or Esc to cancel" % String(def["name"]).to_upper()
	if sim.strike_targeting:
		return "ORBITAL STRIKE — left click to target, right click or Esc to cancel"
	if sim.attack_move_targeting:
		return "ATTACK-MOVE — left click a destination, right click or Esc to cancel"
	return ""


func _update_selection() -> void:
	var units := sim.selected_units()
	var blds := sim.selected_buildings()
	if units.size() > 0:
		var counts := {}
		var hp := 0.0
		var max_hp := 0.0
		for u in units:
			var nm: String = AethData.UNITS[u.type]["name"]
			counts[nm] = int(counts.get(nm, 0)) + 1
			hp += u.hp
			max_hp += u.max_hp
		var parts: Array = []
		for k in counts.keys():
			parts.append("%s ×%d" % [k, counts[k]])
		_select_label.text = "%d unit%s selected" % [units.size(), "" if units.size() == 1 else "s"]
		_select_detail.text = ", ".join(parts) + "\nTotal integrity: %d / %d" % [int(hp), int(max_hp)]
		if units.size() == 1:
			var u: AethSim.Unit = units[0]
			var def: Dictionary = AethData.UNITS[u.type]
			_select_label.text = String(def["name"])
			var extra := ""
			if float(def["cargo"]) > 0.0:
				extra = "\nCargo: %d / %d" % [int(u.cargo), int(def["cargo"])]
			_select_detail.text = "%s — %s\n%s\nIntegrity: %d / %d%s" % [def["name"], def["role"], def["blurb"], int(u.hp), int(u.max_hp), extra]
	elif blds.size() > 0:
		var b: AethSim.Building = blds[blds.size() - 1]
		var def2: Dictionary = AethData.BUILDINGS[b.type]
		_select_label.text = String(def2["name"]) + ("" if b.complete else " (building)")
		var extra2 := ""
		if not b.complete:
			extra2 = "\nProgress: %d%%" % int(b.build_progress * 100.0)
		_select_detail.text = "%s — %s\n%s\nIntegrity: %d / %d%s" % [def2["name"], def2["role"], def2["blurb"], int(b.hp), int(b.max_hp), extra2]
	else:
		_select_label.text = "No selection"
		_select_detail.text = "Left click a unit or structure, or drag a box around units."


func _update_buttons() -> void:
	for type in _unit_buttons.keys():
		var btn: Button = _unit_buttons[type]
		var reason := sim.unit_lock_reason(type)
		var def: Dictionary = AethData.UNITS[type]
		btn.modulate = Color(1, 1, 1, 0.42 if reason != "" else 1.0)
		var cat: String = def["category"]
		var q: Array = sim.queues["player"][cat]
		var in_q := 0
		for item in q:
			if item["type"] == type:
				in_q += 1
		btn.text = "%s\n%d%s" % [def["name"], def["cost"], ("  ×%d" % in_q) if in_q > 0 else ""]
		btn.tooltip_text = "%s (%s)\n%s\nCost: %d%s" % [def["name"], def["role"], def["blurb"], def["cost"], ("\nLocked: " + reason) if reason != "" else ""]
	for type in _building_buttons.keys():
		var btn2: Button = _building_buttons[type]
		var reason2 := sim.building_lock_reason(type)
		btn2.modulate = Color(1, 1, 1, 0.42 if reason2 != "" else 1.0)
		var def2: Dictionary = AethData.BUILDINGS[type]
		btn2.tooltip_text = "%s (%s)\n%s\nCost: %d%s" % [def2["name"], def2["role"], def2["blurb"], def2["cost"], ("\nLocked: " + reason2) if reason2 != "" else ""]
	if _strike_button != null:
		var info := sim.strike_info()
		_strike_button.modulate = Color(1, 1, 1, 1.0 if info["ok"] else 0.42)
		if info["unlocked"] and float(info["cooldown"]) > 0.0:
			_strike_button.text = "Orbital Strike %ds" % int(ceilf(float(info["cooldown"])))
		else:
			_strike_button.text = "Orbital Strike (F)"
		_strike_button.tooltip_text = "Orbital Strike: 7 blasts, 145 damage each.\n%s" % ("Ready — press F, then click a target area." if info["ok"] else String(info["reason"]))
	if _attack_move_button != null:
		_attack_move_button.modulate = Color(1.0, 0.95, 0.75, 1.0) if sim.attack_move_targeting else Color(1, 1, 1, 1.0)
	# Queue text.
	var parts: Array = []
	for cat in ["infantry", "vehicle"]:
		var q: Array = sim.queues["player"][cat]
		if q.is_empty():
			continue
		var names: Array = []
		for item in q:
			var nm: String = AethData.UNITS[item["type"]]["name"]
			if item == q[0]:
				names.append("%s %ds" % [nm, int(ceilf(float(item["remaining"])))])
			else:
				names.append(nm)
		parts.append("%s: %s" % ["INFANTRY" if cat == "infantry" else "VEHICLES", ", ".join(names)])
	_queue_label.text = "QUEUE   " + ("   |   ".join(parts) if parts.size() > 0 else "empty — click ARMY buttons to train units")


func _update_alerts() -> void:
	if sim.mode == "menu":
		_alerts_label.text = ""
		return
	var lines: Array = []
	var tones := {"info": "#a9d8ea", "good": "#6ff0a0", "warn": "#ffc15a", "bad": "#ff6559"}
	var start_i: int = maxi(0, sim.alerts.size() - 4)
	for i in range(start_i, sim.alerts.size()):
		var a: Dictionary = sim.alerts[i]
		var age: float = sim.time - float(a["t"])
		if sim.mode == "play" and age > 9.0 and i < sim.alerts.size() - 1:
			continue
		var col: String = tones.get(a["tone"], "#a9d8ea")
		lines.append("[color=%s][center]%s[/center][/color]" % [col, a["text"]])
	_alerts_label.text = "\n".join(lines)
