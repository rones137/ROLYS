--[[
	Reusable architecture helpers — layered buildings, not plain cubes.
]]

local MapUtil = require(script.Parent.MapUtil)

local Architect = {}

local function part(props)
	return MapUtil.Part(props)
end

function Architect.EggMesh(parent: Instance, cf: CFrame, scale: number, color: Color3, accent: Color3?): Model
	-- Proper egg: wider lower half + narrower tip (not a single ball)
	local model = Instance.new("Model")
	model.Name = "EggProp"
	model.Parent = parent
	local body = part({
		Name = "Body",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.4, 2.6, 2.4) * scale,
		CFrame = cf * CFrame.new(0, 0.15 * scale, 0),
		Color = color,
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
		CastShadow = true,
	})
	local mid = part({
		Name = "Mid",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.05, 2.1, 2.05) * scale,
		CFrame = cf * CFrame.new(0, 0.85 * scale, 0),
		Color = color:Lerp(Color3.new(1, 1, 1), 0.06),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	local tip = part({
		Name = "Tip",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.45, 1.55, 1.45) * scale,
		CFrame = cf * CFrame.new(0, 1.65 * scale, 0),
		Color = accent or color:Lerp(Color3.new(1, 1, 1), 0.18),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	model.PrimaryPart = body
	return model
end

function Architect.Building(props: {
	Parent: Instance,
	Name: string,
	CFrame: CFrame,
	Size: Vector3,
	Wall: Color3,
	Accent: Color3,
	Roof: Color3?,
	Sign: string?,
	OpenFront: boolean?,
}): Model
	local model = Instance.new("Model")
	model.Name = props.Name
	model.Parent = props.Parent
	local cf = props.CFrame
	local size = props.Size
	local wall = props.Wall
	local accent = props.Accent
	local roofColor = props.Roof or accent
	local openFront = props.OpenFront ~= false

	-- Raised plinth
	part({
		Name = "Plinth",
		Parent = model,
		Size = Vector3.new(size.X + 6, 1.4, size.Z + 6),
		CFrame = cf * CFrame.new(0, 0.2, 0),
		Color = Color3.fromRGB(55, 55, 70),
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	part({
		Name = "Floor",
		Parent = model,
		Size = Vector3.new(size.X, 1, size.Z),
		CFrame = cf * CFrame.new(0, 1.1, 0),
		Color = Color3.fromRGB(40, 38, 55),
		Material = Enum.Material.WoodPlanks,
		CanCollide = true,
	})

	local wallH = size.Y
	local mid = cf * CFrame.new(0, 1.1 + wallH / 2, 0)

	part({
		Name = "WallBack",
		Parent = model,
		Size = Vector3.new(size.X, wallH, 1.4),
		CFrame = mid * CFrame.new(0, 0, -size.Z / 2 + 0.7),
		Color = wall,
		CanCollide = true,
	})
	part({
		Name = "WallL",
		Parent = model,
		Size = Vector3.new(1.4, wallH, size.Z),
		CFrame = mid * CFrame.new(-size.X / 2 + 0.7, 0, 0),
		Color = wall,
		CanCollide = true,
	})
	part({
		Name = "WallR",
		Parent = model,
		Size = Vector3.new(1.4, wallH, size.Z),
		CFrame = mid * CFrame.new(size.X / 2 - 0.7, 0, 0),
		Color = wall,
		CanCollide = true,
	})

	local doorW = math.clamp(size.X * 0.28, 10, 18)
	if openFront then
		local sideW = (size.X - doorW) / 2
		part({
			Name = "WallFrontL",
			Parent = model,
			Size = Vector3.new(sideW, wallH, 1.4),
			CFrame = mid * CFrame.new(-size.X / 2 + sideW / 2, 0, size.Z / 2 - 0.7),
			Color = wall,
			CanCollide = true,
		})
		part({
			Name = "WallFrontR",
			Parent = model,
			Size = Vector3.new(sideW, wallH, 1.4),
			CFrame = mid * CFrame.new(size.X / 2 - sideW / 2, 0, size.Z / 2 - 0.7),
			Color = wall,
			CanCollide = true,
		})
		part({
			Name = "DoorLintel",
			Parent = model,
			Size = Vector3.new(doorW, 3, 1.4),
			CFrame = mid * CFrame.new(0, wallH / 2 - 1.5, size.Z / 2 - 0.7),
			Color = accent,
			Material = Enum.Material.Neon,
			CanCollide = true,
		})
		-- Door posts
		for _, side in { -1, 1 } do
			part({
				Name = "DoorPost",
				Parent = model,
				Size = Vector3.new(1.6, wallH * 0.75, 1.6),
				CFrame = mid * CFrame.new(side * (doorW / 2 + 0.4), -wallH * 0.05, size.Z / 2 - 0.2),
				Color = accent,
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	else
		part({
			Name = "WallFront",
			Parent = model,
			Size = Vector3.new(size.X, wallH, 1.4),
			CFrame = mid * CFrame.new(0, 0, size.Z / 2 - 0.7),
			Color = wall,
			CanCollide = true,
		})
	end

	-- Warm glowing windows (readable night interiors)
	local warmWin = Color3.fromRGB(255, 190, 120)
	for i = -2, 2 do
		if math.abs(i) >= 1 then
			local win = part({
				Name = "WindowBack",
				Parent = model,
				Size = Vector3.new(4, 4, 0.4),
				CFrame = mid * CFrame.new(i * 8, 1, -size.Z / 2 + 0.3),
				Color = warmWin,
				Material = Enum.Material.Neon,
				Transparency = 0.35,
				CanCollide = false,
			})
			MapUtil.Light(win, warmWin, 1.4, 18)
			win:SetAttribute("NightLight", true)
		end
	end
	for _, side in { -1, 1 } do
		for i = -1, 1 do
			local win = part({
				Name = "WindowSide",
				Parent = model,
				Size = Vector3.new(0.4, 4, 4),
				CFrame = mid * CFrame.new(side * (size.X / 2 - 0.3), 1, i * 10),
				Color = warmWin,
				Material = Enum.Material.Neon,
				Transparency = 0.4,
				CanCollide = false,
			})
			MapUtil.Light(win, warmWin, 1.2, 16)
			win:SetAttribute("NightLight", true)
		end
	end

	-- Trim band
	part({
		Name = "TrimBand",
		Parent = model,
		Size = Vector3.new(size.X + 1.5, 1.2, size.Z + 1.5),
		CFrame = cf * CFrame.new(0, 1.1 + wallH * 0.55, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		Transparency = 0.25,
		CanCollide = false,
	})

	-- Layered roof
	part({
		Name = "RoofBase",
		Parent = model,
		Size = Vector3.new(size.X + 6, 1.5, size.Z + 6),
		CFrame = cf * CFrame.new(0, 1.1 + wallH + 0.8, 0),
		Color = roofColor,
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	part({
		Name = "RoofPeak",
		Parent = model,
		Size = Vector3.new(size.X * 0.55, 2.2, size.Z * 0.55),
		CFrame = cf * CFrame.new(0, 1.1 + wallH + 2.6, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})

	-- Corner towers
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			part({
				Name = "CornerTower",
				Parent = model,
				Size = Vector3.new(4, wallH + 4, 4),
				CFrame = cf * CFrame.new(sx * (size.X / 2 - 1), 1.1 + (wallH + 4) / 2, sz * (size.Z / 2 - 1)),
				Color = wall:Lerp(Color3.new(0, 0, 0), 0.15),
				CanCollide = true,
			})
			part({
				Name = "CornerCap",
				Parent = model,
				Size = Vector3.new(5, 1.5, 5),
				CFrame = cf * CFrame.new(sx * (size.X / 2 - 1), 1.1 + wallH + 5, sz * (size.Z / 2 - 1)),
				Color = accent,
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	end

	-- Awning over entrance
	part({
		Name = "Awning",
		Parent = model,
		Size = Vector3.new(doorW + 8, 1, 10),
		CFrame = cf * CFrame.new(0, 1.1 + wallH * 0.55, size.Z / 2 + 4),
		Color = accent,
		Material = Enum.Material.Fabric,
		CanCollide = false,
	})

	if props.Sign then
		local signBar = part({
			Name = "SignBar",
			Parent = model,
			Size = Vector3.new(math.min(size.X * 0.75, 48), 5, 1),
			CFrame = cf * CFrame.new(0, 1.1 + wallH + 5.5, size.Z / 2 + 1),
			Color = Color3.fromRGB(25, 28, 45),
			CanCollide = false,
		})
		MapUtil.Label(signBar, props.Sign, accent, 0.5, 48)
		MapUtil.Light(signBar, accent, 2.2, 40)
	end

	-- Courtyard lamps
	for _, side in { -1, 1 } do
		local lamp = part({
			Name = "EntranceLamp",
			Parent = model,
			Size = Vector3.new(1.4, 10, 1.4),
			CFrame = cf * CFrame.new(side * (doorW / 2 + 6), 6, size.Z / 2 + 8),
			Color = Color3.fromRGB(50, 55, 70),
			CanCollide = true,
		})
		local bulb = part({
			Name = "LampBulb",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(2.4, 2.4, 2.4),
			CFrame = lamp.CFrame * CFrame.new(0, 6, 0),
			Color = Color3.fromRGB(255, 230, 160),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		MapUtil.Light(bulb, Color3.fromRGB(255, 230, 160), 2, 36)
		bulb:SetAttribute("NightLight", true)
	end

	return model
end

function Architect.Path(parent: Instance, name: string, cf: CFrame, size: Vector3, main: boolean?)
	local color = if main then Color3.fromRGB(70, 72, 88) else Color3.fromRGB(95, 90, 80)
	local mat = if main then Enum.Material.Asphalt else Enum.Material.Cobblestone
	local road = part({
		Name = name,
		Parent = parent,
		Size = size,
		CFrame = cf,
		Color = color,
		Material = mat,
		CanCollide = true,
	})
	-- Glowing edge stripes
	local edgeW = 0.6
	if size.X >= size.Z then
		for _, side in { -1, 1 } do
			part({
				Name = "Edge",
				Parent = parent,
				Size = Vector3.new(size.X, 0.35, edgeW),
				CFrame = cf * CFrame.new(0, 0.4, side * (size.Z / 2 - 0.4)),
				Color = Color3.fromRGB(255, 170, 70),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	else
		for _, side in { -1, 1 } do
			part({
				Name = "Edge",
				Parent = parent,
				Size = Vector3.new(edgeW, 0.35, size.Z),
				CFrame = cf * CFrame.new(side * (size.X / 2 - 0.4), 0.4, 0),
				Color = Color3.fromRGB(255, 170, 70),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	end
	return road
end

function Architect.RingRoad(parent: Instance, radius: number, width: number, segments: number?)
	local n = segments or 28
	for i = 0, n - 1 do
		local a = (i / n) * math.pi * 2
		local cf = CFrame.new(math.cos(a) * radius, 0.95, math.sin(a) * radius) * CFrame.Angles(0, -a, 0)
		Architect.Path(parent, "RingSeg", cf, Vector3.new(width + 4, 0.7, (2 * math.pi * radius) / n + 2), true)
	end
end

function Architect.Lantern(parent: Instance, cf: CFrame, color: Color3?)
	-- Warm path lights (research: rgb ~255,190,120 keeps night readable)
	local c = color or Color3.fromRGB(255, 190, 120)
	local pole = part({
		Name = "LanternPole",
		Parent = parent,
		Size = Vector3.new(1.1, 11, 1.1),
		CFrame = cf * CFrame.new(0, 5.5, 0),
		Color = Color3.fromRGB(35, 38, 52),
		CanCollide = true,
	})
	part({
		Name = "LanternArm",
		Parent = parent,
		Size = Vector3.new(3.5, 0.45, 0.45),
		CFrame = cf * CFrame.new(1.4, 11.2, 0),
		Color = Color3.fromRGB(45, 48, 60),
		CanCollide = false,
	})
	local bulb = part({
		Name = "LanternBulb",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.4, 2.4, 2.4),
		CFrame = cf * CFrame.new(2.8, 10.8, 0),
		Color = c,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Light(bulb, c, 2.6, 36)
	bulb:SetAttribute("NightLight", true)
	return pole
end

function Architect.SignArch(parent: Instance, cf: CFrame, text: string, color: Color3)
	for _, side in { -1, 1 } do
		part({
			Name = "ArchPost",
			Parent = parent,
			Size = Vector3.new(2.5, 16, 2.5),
			CFrame = cf * CFrame.new(side * 14, 8, 0),
			Color = Color3.fromRGB(50, 55, 75),
			CanCollide = true,
		})
	end
	local beam = part({
		Name = "ArchBeam",
		Parent = parent,
		Size = Vector3.new(30, 3, 2),
		CFrame = cf * CFrame.new(0, 15, 0),
		Color = color,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(beam, text, color, 2, 40)
	MapUtil.Light(beam, color, 1.8, 36)
	return beam
end

return Architect
