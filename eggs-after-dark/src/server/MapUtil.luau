-- Shared construction helpers for Egg City. Decorative parts default CanCollide=false.

local MapUtil = {}

export type PartProps = {
	Name: string?,
	Parent: Instance,
	Size: Vector3?,
	CFrame: CFrame?,
	Color: Color3?,
	Material: Enum.Material?,
	CanCollide: boolean?,
	Transparency: number?,
	Shape: Enum.PartType?,
	CastShadow: boolean?,
}

function MapUtil.Part(props: PartProps): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = if props.CanCollide == nil then false else props.CanCollide
	p.CanQuery = true
	p.CanTouch = false
	p.CastShadow = props.CastShadow ~= false
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.fromRGB(200, 200, 210)
	p.Size = props.Size or Vector3.new(4, 1, 4)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Part"
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if props.Shape then
		p.Shape = props.Shape
	end
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	p.Parent = props.Parent
	return p
end

function MapUtil.Wedge(props: PartProps): WedgePart
	local p = Instance.new("WedgePart")
	p.Anchored = true
	p.CanCollide = if props.CanCollide == nil then false else props.CanCollide
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.fromRGB(200, 200, 210)
	p.Size = props.Size or Vector3.new(4, 2, 4)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Wedge"
	p.Parent = props.Parent
	return p
end

function MapUtil.Light(parent: Instance, color: Color3, brightness: number, range: number)
	local l = Instance.new("PointLight")
	l.Color = color
	l.Brightness = brightness
	l.Range = range
	l.Shadows = false
	l.Parent = parent
	return l
end

function MapUtil.Label(adornee: Instance, text: string, color: Color3, height: number?, sizeY: number?)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset(180, sizeY or 36)
	bb.StudsOffset = Vector3.new(0, height or 3, 0)
	bb.AlwaysOnTop = false
	bb.MaxDistance = 220
	bb.Parent = adornee
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.fromScale(1, 1)
	t.Font = Enum.Font.GothamBold
	t.TextScaled = true
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.5
	t.Text = text
	t.Parent = bb
	return bb
end

function MapUtil.Prompt(parent: Instance, name: string, action: string, object: string, dist: number?)
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = name
	prompt.ActionText = action
	prompt.ObjectText = object
	prompt.HoldDuration = 0
	prompt.MaxActivationDistance = dist or 16
	prompt.RequiresLineOfSight = false
	prompt.Parent = parent
	return prompt
end

function MapUtil.EggShape(parent: Instance, cf: CFrame, scale: number, color: Color3, accent: Color3?): Model
	local model = Instance.new("Model")
	model.Name = "EggShape"
	model.Parent = parent
	local body = MapUtil.Part({
		Name = "Body",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.2, 2.8, 2.2) * scale,
		CFrame = cf,
		Color = color,
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	local tip = MapUtil.Part({
		Name = "Tip",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.5, 1.5, 1.5) * scale,
		CFrame = cf * CFrame.new(0, 0.9 * scale, 0),
		Color = accent or color:Lerp(Color3.new(1, 1, 1), 0.2),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	model.PrimaryPart = body
	return model
end

function MapUtil.Tree(parent: Instance, cf: CFrame, height: number?)
	-- Evergreen pine silhouette (matches concept boards better than a ball canopy)
	local h = height or 12
	local s = h / 12
	local trunk = MapUtil.Part({
		Name = "Trunk",
		Parent = parent,
		Size = Vector3.new(1.3 * s, 7 * s, 1.3 * s),
		CFrame = cf * CFrame.new(0, 3.5 * s, 0),
		Color = Color3.fromRGB(80, 55, 32),
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	for i = 1, 4 do
		local y = (2.5 + i * 2.6) * s
		local w = (11 - i * 2) * s
		MapUtil.Part({
			Name = "PineLayer",
			Parent = parent,
			Size = Vector3.new(w, 3 * s, w),
			CFrame = cf * CFrame.new(0, y, 0),
			Color = Color3.fromRGB(35, 105 + i * 10, 50),
			Material = Enum.Material.Grass,
			CanCollide = false,
		})
	end
	return trunk
end

function MapUtil.StreetLamp(parent: Instance, cf: CFrame, neon: boolean?)
	MapUtil.Part({
		Name = "Pole",
		Parent = parent,
		Size = Vector3.new(0.45, 12, 0.45),
		CFrame = cf * CFrame.new(0, 6, 0),
		Color = Color3.fromRGB(45, 45, 55),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	local lamp = MapUtil.Part({
		Name = "Lamp",
		Parent = parent,
		Size = Vector3.new(2.2, 0.9, 2.2),
		CFrame = cf * CFrame.new(0, 12.2, 0),
		Color = if neon then Color3.fromRGB(120, 220, 255) else Color3.fromRGB(255, 230, 160),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	lamp:SetAttribute("NightLight", true)
	MapUtil.Light(lamp, lamp.Color, if neon then 1.6 else 1.2, 26)
	return lamp
end

function MapUtil.SignPost(parent: Instance, cf: CFrame, text: string, color: Color3)
	MapUtil.Part({
		Name = "Post",
		Parent = parent,
		Size = Vector3.new(0.4, 8, 0.4),
		CFrame = cf * CFrame.new(0, 4, 0),
		Color = Color3.fromRGB(70, 55, 40),
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	local board = MapUtil.Part({
		Name = "Board",
		Parent = parent,
		Size = Vector3.new(8, 2.5, 0.4),
		CFrame = cf * CFrame.new(0, 8.2, 0),
		Color = Color3.fromRGB(35, 40, 60),
		CanCollide = false,
	})
	local trim = MapUtil.Part({
		Name = "Trim",
		Parent = parent,
		Size = Vector3.new(8.4, 2.9, 0.2),
		CFrame = cf * CFrame.new(0, 8.2, -0.15),
		Color = color,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.35,
	})
	MapUtil.Label(board, text, color, 0.2, 40)
	return board
end

function MapUtil.RingFloor(parent: Instance, center: Vector3, radius: number, thickness: number, height: number, color: Color3, material: Enum.Material?, segments: number?)
	local segs = segments or 24
	for i = 1, segs do
		local a0 = ((i - 1) / segs) * math.pi * 2
		local a1 = (i / segs) * math.pi * 2
		local mid = (a0 + a1) / 2
		local chord = 2 * radius * math.sin((a1 - a0) / 2)
		MapUtil.Part({
			Name = "RingSeg",
			Parent = parent,
			Size = Vector3.new(chord + 0.5, height, thickness),
			CFrame = CFrame.new(center + Vector3.new(math.cos(mid) * radius, 0, math.sin(mid) * radius))
				* CFrame.Angles(0, -mid, 0),
			Color = color,
			Material = material or Enum.Material.Concrete,
			CanCollide = true,
		})
	end
end

-- Straight paved spur between two world points (for district connectors).
function MapUtil.SpurRoad(parent: Instance, from: Vector3, to: Vector3, width: number?, color: Color3?)
	local a = Vector3.new(from.X, 0.9, from.Z)
	local b = Vector3.new(to.X, 0.9, to.Z)
	local mid = (a + b) * 0.5
	local dist = (b - a).Magnitude
	local cf = CFrame.lookAt(mid, b)
	return MapUtil.Part({
		Name = "SpurRoad",
		Parent = parent,
		Size = Vector3.new(width or 12, 0.5, math.max(8, dist)),
		CFrame = cf,
		Color = color or Color3.fromRGB(65, 65, 75),
		Material = Enum.Material.Asphalt,
		CanCollide = true,
	})
end

-- Subtle discoverable clue markers leading toward a secret.
function MapUtil.ClueTrail(parent: Instance, points: { Vector3 }, color: Color3?, label: string?)
	local folder = Instance.new("Folder")
	folder.Name = "ClueTrail"
	folder.Parent = parent
	local c = color or Color3.fromRGB(255, 200, 80)
	for i, pos in points do
		local crumb = MapUtil.Part({
			Name = "Clue" .. i,
			Parent = folder,
			Size = Vector3.new(1.4, 0.25, 1.4),
			CFrame = CFrame.new(pos.X, pos.Y, pos.Z),
			Color = c,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.35,
		})
		if i == #points and label then
			MapUtil.Label(crumb, label, c, 2, 22)
		end
	end
	return folder
end

return MapUtil
