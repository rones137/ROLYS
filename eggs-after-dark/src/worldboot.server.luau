--[[
	WorldBoot — runs as its own Script under ServerScriptService.
	Zero ModuleScript requires. If the main Server stack fails to load,
	this still leaves a playable Egg City in Workspace.
]]

local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

local MAP_VERSION = 12

local function part(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = if props.CanCollide == nil then true else props.CanCollide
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

local function label(adornee, text, color, height, sizeY)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset(220, sizeY or 40)
	bb.StudsOffset = Vector3.new(0, height or 4, 0)
	bb.AlwaysOnTop = true
	bb.MaxDistance = 400
	bb.Parent = adornee
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.fromScale(1, 1)
	t.Font = Enum.Font.GothamBold
	t.TextScaled = true
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.4
	t.Text = text
	t.Parent = bb
	return bb
end

local function prompt(parent, name, action, object, dist)
	local pr = Instance.new("ProximityPrompt")
	pr.Name = name
	pr.ActionText = action
	pr.ObjectText = object
	pr.HoldDuration = 0
	pr.MaxActivationDistance = dist or 18
	pr.RequiresLineOfSight = false
	pr.Parent = parent
	return pr
end

local function light(parent, color, brightness, range)
	local l = Instance.new("PointLight")
	l.Color = color
	l.Brightness = brightness
	l.Range = range
	l.Shadows = false
	l.Parent = parent
	return l
end

local function buildBoxBuilding(parent, name, cf, size, wallColor, accent)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	part({
		Name = "Floor",
		Parent = model,
		Size = Vector3.new(size.X, 1, size.Z),
		CFrame = cf,
		Color = Color3.fromRGB(45, 42, 55),
		Material = Enum.Material.Slate,
	})
	local wallH = size.Y
	local y = cf * CFrame.new(0, wallH / 2 + 0.5, 0)
	part({
		Name = "WallBack",
		Parent = model,
		Size = Vector3.new(size.X, wallH, 1.2),
		CFrame = y * CFrame.new(0, 0, -size.Z / 2 + 0.6),
		Color = wallColor,
	})
	part({
		Name = "WallL",
		Parent = model,
		Size = Vector3.new(1.2, wallH, size.Z),
		CFrame = y * CFrame.new(-size.X / 2 + 0.6, 0, 0),
		Color = wallColor,
	})
	part({
		Name = "WallR",
		Parent = model,
		Size = Vector3.new(1.2, wallH, size.Z),
		CFrame = y * CFrame.new(size.X / 2 - 0.6, 0, 0),
		Color = wallColor,
	})
	-- open front
	part({
		Name = "Roof",
		Parent = model,
		Size = Vector3.new(size.X + 2, 1.2, size.Z + 2),
		CFrame = cf * CFrame.new(0, wallH + 1, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	part({
		Name = "SignBar",
		Parent = model,
		Size = Vector3.new(size.X * 0.7, 2, 0.6),
		CFrame = cf * CFrame.new(0, wallH - 1, size.Z / 2 + 0.5),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	return model
end

local function needsRebuild(world)
	if not world then
		return true
	end
	local ver = world:GetAttribute("MapVersion")
	if typeof(ver) == "number" and ver >= MAP_VERSION then
		return false
	end
	-- Preview-only folder from edit mode
	if world:FindFirstChild("PressPlaySign") or world:FindFirstChild("PreviewEgg") then
		return true
	end
	local parts = 0
	for _, d in world:GetDescendants() do
		if d:IsA("BasePart") then
			parts += 1
			if parts >= 40 then
				return false
			end
		end
	end
	return true
end

local function buildCity()
	local existing = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if existing and not needsRebuild(existing) then
		print("[EggsAfterDark] WorldBoot: city already present — skipping")
		return existing
	end

	local staging = Instance.new("Folder")
	staging.Name = "EggsAfterDarkWorld_BootStaging"
	staging:SetAttribute("MapName", "EggCity_Boot")
	staging:SetAttribute("MapVersion", MAP_VERSION)
	staging:SetAttribute("MapName", "EggCity_Boot_v12")
	staging.Parent = Workspace

	-- Ground
	local terrain = Instance.new("Folder")
	terrain.Name = "Terrain"
	terrain.Parent = staging
	part({
		Name = "CityPlate",
		Parent = terrain,
		Size = Vector3.new(520, 3, 520),
		CFrame = CFrame.new(0, -0.5, 0),
		Color = Color3.fromRGB(70, 160, 90),
		Material = Enum.Material.Grass,
	})
	-- Ring road
	local roads = Instance.new("Folder")
	roads.Name = "Roads"
	roads.Parent = staging
	for i = 0, 23 do
		local a = (i / 24) * math.pi * 2
		local r = 120
		part({
			Name = "RingRoad",
			Parent = roads,
			Size = Vector3.new(28, 0.6, 18),
			CFrame = CFrame.new(math.cos(a) * r, 0.9, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(55, 55, 65),
			Material = Enum.Material.Asphalt,
		})
	end
	-- Cross roads
	part({
		Name = "RoadNS",
		Parent = roads,
		Size = Vector3.new(18, 0.6, 240),
		CFrame = CFrame.new(0, 0.9, 0),
		Color = Color3.fromRGB(55, 55, 65),
		Material = Enum.Material.Asphalt,
	})
	part({
		Name = "RoadEW",
		Parent = roads,
		Size = Vector3.new(240, 0.6, 18),
		CFrame = CFrame.new(0, 0.9, 0),
		Color = Color3.fromRGB(55, 55, 65),
		Material = Enum.Material.Asphalt,
	})

	-- Plaza
	local plaza = Instance.new("Folder")
	plaza.Name = "CentralPlaza"
	plaza.Parent = staging
	part({
		Name = "PlazaFloor",
		Parent = plaza,
		Size = Vector3.new(100, 1.2, 100),
		CFrame = CFrame.new(0, 1.2, 0),
		Color = Color3.fromRGB(190, 185, 200),
		Material = Enum.Material.Concrete,
	})
	local landmark = part({
		Name = "LandmarkEgg",
		Parent = plaza,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(28, 36, 28),
		CFrame = CFrame.new(0, 22, 0),
		Color = Color3.fromRGB(255, 210, 110),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	label(landmark, "EGG CITY — THE NEON NEST", Color3.fromRGB(255, 230, 140), 22, 52)
	light(landmark, Color3.fromRGB(255, 210, 110), 2.5, 50)

	-- Fountain ring
	for i = 0, 7 do
		local a = (i / 8) * math.pi * 2
		part({
			Name = "PlazaPillar",
			Parent = plaza,
			Size = Vector3.new(3, 10, 3),
			CFrame = CFrame.new(math.cos(a) * 38, 6, math.sin(a) * 38),
			Color = Color3.fromRGB(80, 200, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Buildings
	local buildings = Instance.new("Folder")
	buildings.Name = "Buildings"
	buildings.Parent = staging
	buildBoxBuilding(buildings, "EggEmporium", CFrame.new(0, 1.5, -160), Vector3.new(70, 18, 56), Color3.fromRGB(40, 70, 110), Color3.fromRGB(80, 220, 255))
	buildBoxBuilding(buildings, "Museum", CFrame.new(-160, 1.5, 0), Vector3.new(66, 18, 54), Color3.fromRGB(70, 50, 90), Color3.fromRGB(200, 120, 255))
	buildBoxBuilding(buildings, "MutationLab", CFrame.new(160, 1.5, 0), Vector3.new(60, 16, 50), Color3.fromRGB(210, 220, 230), Color3.fromRGB(160, 100, 255))
	buildBoxBuilding(buildings, "NightMarket", CFrame.new(0, 1.5, 160), Vector3.new(72, 15, 58), Color3.fromRGB(55, 30, 70), Color3.fromRGB(200, 80, 160))
	buildBoxBuilding(buildings, "RebirthShrine", CFrame.new(100, 1.5, 200), Vector3.new(28, 20, 28), Color3.fromRGB(90, 60, 40), Color3.fromRGB(255, 180, 60))

	-- Interactive pads
	local interactive = Instance.new("Folder")
	interactive.Name = "InteractiveObjects"
	interactive.Parent = staging

	local shop = part({
		Name = "ShopPad",
		Parent = interactive,
		Size = Vector3.new(18, 1.2, 14),
		CFrame = CFrame.new(0, 2.2, -125),
		Color = Color3.fromRGB(80, 220, 255),
		Material = Enum.Material.Neon,
	})
	label(shop, "BUY EGGS — OPEN SHOP", Color3.fromRGB(80, 220, 255), 4, 40)
	prompt(shop, "OpenShopPrompt", "Open Shop", "Egg Emporium", 24)
	light(shop, Color3.fromRGB(80, 220, 255), 2, 28)

	local sell = part({
		Name = "SellPad",
		Parent = interactive,
		Size = Vector3.new(16, 1.2, 12),
		CFrame = CFrame.new(85, 2.2, 85),
		Color = Color3.fromRGB(100, 255, 120),
		Material = Enum.Material.Neon,
	})
	label(sell, "SELL EGGS HERE", Color3.fromRGB(100, 255, 120), 4, 40)
	prompt(sell, "SellPrompt", "Sell All Eggs", "Market Stall", 20)
	light(sell, Color3.fromRGB(100, 255, 120), 2, 24)

	local museum = part({
		Name = "MuseumPad",
		Parent = interactive,
		Size = Vector3.new(12, 1.2, 10),
		CFrame = CFrame.new(-125, 2.2, 0),
		Color = Color3.fromRGB(200, 120, 255),
		Material = Enum.Material.Neon,
	})
	label(museum, "MUSEUM", Color3.fromRGB(200, 120, 255), 3, 32)
	prompt(museum, "OpenMuseumPrompt", "Open Museum", "Collection", 18)

	local rebirth = part({
		Name = "RebirthPad",
		Parent = interactive,
		Size = Vector3.new(12, 1.2, 10),
		CFrame = CFrame.new(125, 2.2, 0),
		Color = Color3.fromRGB(255, 180, 60),
		Material = Enum.Material.Neon,
	})
	label(rebirth, "REBIRTH", Color3.fromRGB(255, 180, 60), 3, 32)
	prompt(rebirth, "OpenRebirthPrompt", "Rebirth", "Tower", 18)

	local lab = part({
		Name = "LabPad",
		Parent = interactive,
		Size = Vector3.new(12, 1.2, 10),
		CFrame = CFrame.new(100, 2.2, 180),
		Color = Color3.fromRGB(160, 100, 255),
		Material = Enum.Material.Neon,
	})
	label(lab, "MUTATION LAB", Color3.fromRGB(160, 100, 255), 3, 32)
	prompt(lab, "OpenLabPrompt", "Open Lab", "Mutation Lab", 18)

	local bm = part({
		Name = "BlackMarketPad",
		Parent = interactive,
		Size = Vector3.new(12, 1.2, 10),
		CFrame = CFrame.new(0, 2.2, 125),
		Color = Color3.fromRGB(40, 200, 100),
		Material = Enum.Material.Neon,
	})
	label(bm, "NIGHT MARKET", Color3.fromRGB(100, 255, 140), 3, 32)
	prompt(bm, "OpenBlackMarketPrompt", "Night Market", "Black Market", 18)
	bm:SetAttribute("NightOnly", true)

	-- Plots / nests
	local plots = Instance.new("Folder")
	plots.Name = "Plots"
	plots.Parent = staging
	local plotDefs = {
		{ 1, 0, -300 },
		{ 2, 212, -212 },
		{ 3, 300, 0 },
		{ 4, 212, 212 },
		{ 5, 0, 300 },
		{ 6, -212, 212 },
		{ 7, -300, 0 },
		{ 8, -212, -212 },
	}
	for _, def in plotDefs do
		local i, x, z = def[1], def[2], def[3]
		local plot = Instance.new("Folder")
		plot.Name = "Plot" .. i
		plot:SetAttribute("PlotIndex", i)
		plot.Parent = plots
		local owner = Instance.new("ObjectValue")
		owner.Name = "Owner"
		owner.Parent = plot
		Instance.new("Folder", plot).Name = "Eggs"
		Instance.new("Folder", plot).Name = "Creatures"

		local nest = part({
			Name = "NestPad",
			Parent = plot,
			Size = Vector3.new(24, 1, 24),
			CFrame = CFrame.new(x, 1.5, z),
			Color = Color3.fromRGB(100, 70, 45),
			Material = Enum.Material.WoodPlanks,
		})
		label(nest, "NEST " .. i, Color3.fromRGB(255, 220, 160), 3, 30)
		-- nest rim
		for ang = 0, 5 do
			local a = (ang / 6) * math.pi * 2
			part({
				Name = "NestRim",
				Parent = plot,
				Size = Vector3.new(4, 2, 2),
				CFrame = CFrame.new(x + math.cos(a) * 10, 2.5, z + math.sin(a) * 10),
				Color = Color3.fromRGB(80, 55, 35),
				Material = Enum.Material.Wood,
				CanCollide = false,
			})
		end
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlotSpawn"
		spawn.Anchored = true
		spawn.Duration = 0
		spawn.Neutral = true
		spawn.Size = Vector3.new(6, 1, 6)
		spawn.CFrame = CFrame.new(x, 3.2, z + 14)
		spawn.Transparency = 0.4
		spawn.Parent = plot

		local sign = part({
			Name = "OwnerSign",
			Parent = plot,
			Size = Vector3.new(8, 4, 0.4),
			CFrame = CFrame.new(x, 6, z - 14),
			Color = Color3.fromRGB(40, 40, 55),
			CanCollide = false,
		})
		label(sign, "Empty Nest", Color3.fromRGB(200, 180, 255), 2, 28)
	end

	-- Decorations / gate
	local deco = Instance.new("Folder")
	deco.Name = "Decorations"
	deco.Parent = staging
	for i = 1, 20 do
		local a = (i / 20) * math.pi * 2
		local r = 90 + (i % 3) * 8
		part({
			Name = "Lamp",
			Parent = deco,
			Size = Vector3.new(1.2, 12, 1.2),
			CFrame = CFrame.new(math.cos(a) * r, 7, math.sin(a) * r),
			Color = Color3.fromRGB(50, 55, 70),
		})
		local bulb = part({
			Name = "LampBulb",
			Parent = deco,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(2.5, 2.5, 2.5),
			CFrame = CFrame.new(math.cos(a) * r, 14, math.sin(a) * r),
			Color = Color3.fromRGB(255, 230, 140),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		light(bulb, Color3.fromRGB(255, 230, 140), 1.5, 30)
		bulb:SetAttribute("NightLight", true)
	end

	local gate = Instance.new("Folder")
	gate.Name = "SouthernGate"
	gate.Parent = staging
	for _, side in { -1, 1 } do
		part({
			Name = "GateTower",
			Parent = gate,
			Size = Vector3.new(10, 32, 10),
			CFrame = CFrame.new(side * 28, 19, 280),
			Color = Color3.fromRGB(50, 55, 80),
			Material = Enum.Material.Brick,
		})
	end
	local arch = part({
		Name = "GateArch",
		Parent = gate,
		Size = Vector3.new(52, 5, 6),
		CFrame = CFrame.new(0, 30, 280),
		Color = Color3.fromRGB(80, 220, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	label(arch, "WELCOME TO EGG CITY", Color3.fromRGB(255, 230, 140), 5, 44)
	part({
		Name = "GateRoad",
		Parent = gate,
		Size = Vector3.new(26, 0.6, 50),
		CFrame = CFrame.new(0, 0.9, 250),
		Color = Color3.fromRGB(55, 55, 65),
		Material = Enum.Material.Asphalt,
	})

	local citySpawn = Instance.new("SpawnLocation")
	citySpawn.Name = "CitySpawn"
	citySpawn.Anchored = true
	citySpawn.Duration = 0
	citySpawn.Neutral = true
	citySpawn.Enabled = true
	citySpawn.Size = Vector3.new(14, 1, 14)
	citySpawn.CFrame = CFrame.new(0, 2.5, 240)
	citySpawn.Color = Color3.fromRGB(80, 200, 255)
	citySpawn.Parent = gate
	label(citySpawn, "SPAWN", Color3.fromRGB(120, 220, 255), 3, 28)

	-- Lighting
	Lighting.Brightness = 2.4
	Lighting.ClockTime = 14
	Lighting.Ambient = Color3.fromRGB(90, 95, 110)
	Lighting.OutdoorAmbient = Color3.fromRGB(110, 115, 130)
	pcall(function()
		Lighting.Technology = Enum.Technology.Future
	end)

	-- Unhide / fix baseplate
	local baseplate = Workspace:FindFirstChild("Baseplate")
	if baseplate and baseplate:IsA("BasePart") then
		baseplate.Transparency = 0
		baseplate.CanCollide = true
		baseplate.Position = Vector3.new(0, -10, 0)
	end

	if existing then
		existing:Destroy()
	end
	staging.Name = "EggsAfterDarkWorld"

	local n = 0
	for _, d in staging:GetDescendants() do
		if d:IsA("BasePart") then
			n += 1
		end
	end
	print(string.format("[EggsAfterDark] WorldBoot ready — %d parts (v%d)", n, MAP_VERSION))
	return staging
end

local ok, err = pcall(buildCity)
if not ok then
	warn("[EggsAfterDark] WorldBoot FAILED:", err)
	-- Absolute last resort: one giant plate + egg so Play is never empty
	local f = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not f then
		f = Instance.new("Folder")
		f.Name = "EggsAfterDarkWorld"
		f.Parent = Workspace
	end
	part({
		Name = "EmergencyPlate",
		Parent = f,
		Size = Vector3.new(200, 2, 200),
		CFrame = CFrame.new(0, 1, 0),
		Color = Color3.fromRGB(70, 160, 90),
		Material = Enum.Material.Grass,
	})
	local egg = part({
		Name = "LandmarkEgg",
		Parent = f,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(20, 26, 20),
		CFrame = CFrame.new(0, 16, 0),
		Color = Color3.fromRGB(255, 210, 110),
		CanCollide = false,
	})
	label(egg, "EGG CITY (safe mode)", Color3.fromRGB(255, 230, 140), 16, 40)
end
