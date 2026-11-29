--[[
	Night Market world — intentional architecture, not random blocks.
	Safe to re-run: destroys only EggsAfterDarkWorld.
]]

local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local WorldBuilder = {}

local function P(props): BasePart
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = props.CanCollide ~= false
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.fromRGB(50, 50, 70)
	p.Size = props.Size or Vector3.new(4, 1, 4)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Part"
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CastShadow = props.CastShadow ~= false
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	if props.Shape then
		p.Shape = props.Shape
	end
	p.Parent = props.Parent
	return p
end

local function billboard(adornee: Instance, text: string, color: Color3, y: number?, sizeY: number?)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset(220, sizeY or 42)
	bb.StudsOffset = Vector3.new(0, y or 4, 0)
	bb.AlwaysOnTop = true
	bb.Adornee = if adornee:IsA("BasePart") then adornee else nil
	bb.Parent = adornee
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBlack
	label.TextScaled = true
	label.TextColor3 = color
	label.TextStrokeTransparency = 0.4
	label.Text = text
	label.Parent = bb
	return bb
end

local function pointLight(parent: Instance, color: Color3, brightness: number, range: number)
	local l = Instance.new("PointLight")
	l.Color = color
	l.Brightness = brightness
	l.Range = range
	l.Parent = parent
	return l
end

local function buildingShell(parent: Folder, name: string, cf: CFrame, size: Vector3, wallColor: Color3, accent: Color3)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent

	local floor = P({
		Name = "Floor",
		Parent = model,
		Size = Vector3.new(size.X, 1, size.Z),
		CFrame = cf,
		Color = Color3.fromRGB(30, 28, 45),
		Material = Enum.Material.Slate,
	})
	local roof = P({
		Name = "Roof",
		Parent = model,
		Size = Vector3.new(size.X + 2, 1.2, size.Z + 2),
		CFrame = cf * CFrame.new(0, size.Y, 0),
		Color = accent,
		Material = Enum.Material.Metal,
	})
	-- Walls (leave +Z open as entrance)
	local wallH = size.Y - 1
	local wallY = cf * CFrame.new(0, wallH / 2 + 0.5, 0)
	P({
		Name = "WallBack",
		Parent = model,
		Size = Vector3.new(size.X, wallH, 1),
		CFrame = wallY * CFrame.new(0, 0, -size.Z / 2 + 0.5),
		Color = wallColor,
	})
	P({
		Name = "WallL",
		Parent = model,
		Size = Vector3.new(1, wallH, size.Z),
		CFrame = wallY * CFrame.new(-size.X / 2 + 0.5, 0, 0),
		Color = wallColor,
	})
	P({
		Name = "WallR",
		Parent = model,
		Size = Vector3.new(1, wallH, size.Z),
		CFrame = wallY * CFrame.new(size.X / 2 - 0.5, 0, 0),
		Color = wallColor,
	})
	-- Front partial walls with doorway
	local doorW = 8
	local sideW = (size.X - doorW) / 2
	P({
		Name = "WallFrontL",
		Parent = model,
		Size = Vector3.new(sideW, wallH, 1),
		CFrame = wallY * CFrame.new(-size.X / 2 + sideW / 2, 0, size.Z / 2 - 0.5),
		Color = wallColor,
	})
	P({
		Name = "WallFrontR",
		Parent = model,
		Size = Vector3.new(sideW, wallH, 1),
		CFrame = wallY * CFrame.new(size.X / 2 - sideW / 2, 0, size.Z / 2 - 0.5),
		Color = wallColor,
	})
	-- Window panes
	for _, x in { -size.X / 3, size.X / 3 } do
		local win = P({
			Name = "Window",
			Parent = model,
			Size = Vector3.new(4, 3, 0.4),
			CFrame = wallY * CFrame.new(x, 1, -size.Z / 2 + 0.3),
			Color = Color3.fromRGB(120, 220, 255),
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = false,
		})
		pointLight(win, accent, 1.2, 14)
	end
	local sign = P({
		Name = "NeonSign",
		Parent = model,
		Size = Vector3.new(math.min(16, size.X - 2), 2.2, 0.8),
		CFrame = cf * CFrame.new(0, size.Y + 1.6, size.Z / 2 + 0.5),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	pointLight(sign, accent, 3, 28)
	-- Awning + pillars so it reads as a real storefront
	P({
		Name = "Awning",
		Parent = model,
		Size = Vector3.new(size.X - 2, 0.6, 6),
		CFrame = cf * CFrame.new(0, size.Y * 0.55, size.Z / 2 + 2),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.15,
	})
	for _, side in { -1, 1 } do
		P({
			Name = "Pillar",
			Parent = model,
			Size = Vector3.new(1.4, size.Y, 1.4),
			CFrame = cf * CFrame.new(side * (size.X / 2 - 1.2), size.Y / 2, size.Z / 2 - 1),
			Color = Color3.fromRGB(25, 22, 40),
			Material = Enum.Material.Metal,
		})
	end
	-- Interior floor glow
	P({
		Name = "InteriorGlow",
		Parent = model,
		Size = Vector3.new(size.X - 4, 0.2, size.Z - 4),
		CFrame = cf * CFrame.new(0, 0.7, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.55,
	})
	return model, floor, sign
end

local function npc(parent: Instance, name: string, cf: CFrame, color: Color3, title: string)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	local torso = P({
		Name = "Torso",
		Parent = model,
		Size = Vector3.new(2, 2, 1),
		CFrame = cf * CFrame.new(0, 2, 0),
		Color = color,
		CanCollide = false,
	})
	local head = P({
		Name = "Head",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.4, 1.4, 1.4),
		CFrame = cf * CFrame.new(0, 3.5, 0),
		Color = Color3.fromRGB(255, 220, 180),
		CanCollide = false,
	})
	billboard(head, title, Color3.fromRGB(255, 230, 140), 2, 36)
	model.PrimaryPart = torso
	return model
end

local function plant(parent: Instance, cf: CFrame)
	local pot = P({
		Name = "Pot",
		Parent = parent,
		Size = Vector3.new(1.4, 1, 1.4),
		CFrame = cf,
		Color = Color3.fromRGB(60, 40, 30),
	})
	P({
		Name = "Stem",
		Parent = parent,
		Size = Vector3.new(0.35, 3, 0.35),
		CFrame = cf * CFrame.new(0, 2, 0),
		Color = Color3.fromRGB(40, 120, 70),
		CanCollide = false,
	})
	local bloom = P({
		Name = "Bloom",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2, 2, 2),
		CFrame = cf * CFrame.new(0, 3.8, 0),
		Color = Color3.fromRGB(180, 80, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	pointLight(bloom, Color3.fromRGB(180, 80, 255), 0.8, 10)
	return pot
end

local function streetlight(parent: Instance, cf: CFrame)
	P({
		Name = "Pole",
		Parent = parent,
		Size = Vector3.new(0.5, 10, 0.5),
		CFrame = cf * CFrame.new(0, 5, 0),
		Color = Color3.fromRGB(40, 40, 55),
		Material = Enum.Material.Metal,
	})
	local lamp = P({
		Name = "Lamp",
		Parent = parent,
		Size = Vector3.new(2, 0.8, 2),
		CFrame = cf * CFrame.new(0, 10.2, 0),
		Color = Color3.fromRGB(255, 220, 140),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	pointLight(lamp, Color3.fromRGB(255, 220, 160), 2, 28)
end

local function crate(parent: Instance, cf: CFrame)
	P({
		Name = "Crate",
		Parent = parent,
		Size = Vector3.new(3, 2.2, 3),
		CFrame = cf,
		Color = Color3.fromRGB(90, 60, 35),
		Material = Enum.Material.Wood,
	})
end

local function bench(parent: Instance, cf: CFrame)
	P({
		Name = "BenchSeat",
		Parent = parent,
		Size = Vector3.new(6, 0.6, 2),
		CFrame = cf,
		Color = Color3.fromRGB(50, 45, 70),
	})
	P({
		Name = "BenchBack",
		Parent = parent,
		Size = Vector3.new(6, 2, 0.4),
		CFrame = cf * CFrame.new(0, 1, -0.8),
		Color = Color3.fromRGB(40, 35, 60),
	})
end

function WorldBuilder.Build()
	local existing = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if existing then
		existing:Destroy()
	end

	local world = Instance.new("Folder")
	world.Name = "EggsAfterDarkWorld"
	world.Parent = Workspace

	local environment = Instance.new("Folder")
	environment.Name = "Environment"
	environment.Parent = world
	local buildings = Instance.new("Folder")
	buildings.Name = "Buildings"
	buildings.Parent = world
	local plaza = Instance.new("Folder")
	plaza.Name = "Plaza"
	plaza.Parent = world
	local eventAreas = Instance.new("Folder")
	eventAreas.Name = "EventAreas"
	eventAreas.Parent = world
	local plotsFolder = Instance.new("Folder")
	plotsFolder.Name = "Plots"
	plotsFolder.Parent = world
	local decorations = Instance.new("Folder")
	decorations.Name = "Decorations"
	decorations.Parent = world
	local interactive = Instance.new("Folder")
	interactive.Name = "InteractiveObjects"
	interactive.Parent = world

	-- Ground rings
	P({
		Name = "CityFloor",
		Parent = environment,
		Size = Vector3.new(280, 1, 280),
		CFrame = CFrame.new(0, 0.5, 0),
		Color = Color3.fromRGB(22, 20, 35),
		Material = Enum.Material.Asphalt,
	})
	P({
		Name = "RoadRing",
		Parent = environment,
		Size = Vector3.new(160, 0.2, 160),
		CFrame = CFrame.new(0, 1.05, 0),
		Color = Color3.fromRGB(35, 35, 50),
		Material = Enum.Material.Concrete,
		CanCollide = false,
	})

	-- Neon pathways (cross) + shop guide arrows
	for _, rot in { 0, 90 } do
		P({
			Name = "NeonPath",
			Parent = decorations,
			Size = Vector3.new(8, 0.25, 120),
			CFrame = CFrame.new(0, 1.15, 0) * CFrame.Angles(0, math.rad(rot), 0),
			Color = GameInfo.Theme.Cyan,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
	end
	for i = 1, 5 do
		local arrow = P({
			Name = "ShopArrow",
			Parent = decorations,
			Size = Vector3.new(3, 0.4, 5),
			CFrame = CFrame.new(0, 1.4, -8 - i * 7),
			Color = GameInfo.Theme.Gold,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		billboard(arrow, "SHOP →", GameInfo.Theme.Gold, 2, 28)
	end
	-- Landmark towers so buildings read from a distance
	for _, spot in {
		{ CFrame.new(0, 18, -55), GameInfo.Theme.Cyan, "SHOP" },
		{ CFrame.new(-55, 18, 0), GameInfo.Theme.Magenta, "NIGHT" },
		{ CFrame.new(55, 18, 0), GameInfo.Theme.Gold, "MUSEUM" },
		{ CFrame.new(0, 18, 70), GameInfo.Theme.Purple, "REBIRTH" },
	} do
		local tower = P({
			Name = "LandmarkTower",
			Parent = decorations,
			Size = Vector3.new(3, 28, 3),
			CFrame = spot[1],
			Color = spot[2],
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		pointLight(tower, spot[2], 4, 45)
		billboard(tower, spot[3], spot[2], 16, 40)
	end

	-- Central plaza
	local plazaPad = P({
		Name = "PlazaPlatform",
		Parent = plaza,
		Size = Vector3.new(48, 1.5, 48),
		CFrame = CFrame.new(0, 1.4, 0),
		Color = Color3.fromRGB(45, 30, 80),
		Material = Enum.Material.Marble,
	})
	plazaPad:SetAttribute("SafeZone", true)
	P({
		Name = "PlazaRing",
		Parent = plaza,
		Size = Vector3.new(56, 0.4, 56),
		CFrame = CFrame.new(0, 1.2, 0),
		Color = GameInfo.Theme.Magenta,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.3,
	})

	-- Egg statue
	local statueBase = P({
		Name = "StatueBase",
		Parent = plaza,
		Size = Vector3.new(8, 2, 8),
		CFrame = CFrame.new(0, 2.8, 0),
		Color = Color3.fromRGB(30, 25, 50),
	})
	local statueEgg = P({
		Name = "EggStatue",
		Parent = plaza,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(8, 11, 8),
		CFrame = CFrame.new(0, 9, 0),
		Color = GameInfo.Theme.Gold,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	pointLight(statueEgg, GameInfo.Theme.Gold, 3, 40)
	billboard(statueEgg, "EGGS AFTER DARK", GameInfo.Theme.Gold, 8, 56)

	-- Animated neon arches
	for i = 1, 4 do
		local ang = (i - 1) * math.pi / 2
		local x, z = math.cos(ang) * 28, math.sin(ang) * 28
		local arch = P({
			Name = "Arch" .. i,
			Parent = plaza,
			Size = Vector3.new(14, 1.2, 1.2),
			CFrame = CFrame.new(x, 8, z) * CFrame.Angles(0, -ang, 0),
			Color = if i % 2 == 0 then GameInfo.Theme.Cyan else GameInfo.Theme.Magenta,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		pointLight(arch, arch.Color, 1.5, 20)
		P({
			Name = "ArchPostL",
			Parent = plaza,
			Size = Vector3.new(1, 8, 1),
			CFrame = CFrame.new(x, 4, z) * CFrame.Angles(0, -ang, 0) * CFrame.new(-6, 0, 0),
			Color = Color3.fromRGB(40, 35, 60),
		})
		P({
			Name = "ArchPostR",
			Parent = plaza,
			Size = Vector3.new(1, 8, 1),
			CFrame = CFrame.new(x, 4, z) * CFrame.Angles(0, -ang, 0) * CFrame.new(6, 0, 0),
			Color = Color3.fromRGB(40, 35, 60),
		})
	end

	for i = 1, 8 do
		local ang = (i / 8) * math.pi * 2
		streetlight(decorations, CFrame.new(math.cos(ang) * 40, 1, math.sin(ang) * 40))
		plant(decorations, CFrame.new(math.cos(ang + 0.2) * 22, 1.5, math.sin(ang + 0.2) * 22))
		if i % 2 == 0 then
			bench(decorations, CFrame.new(math.cos(ang) * 18, 1.8, math.sin(ang) * 18) * CFrame.Angles(0, -ang, 0))
		else
			crate(decorations, CFrame.new(math.cos(ang) * 16, 2.2, math.sin(ang) * 16))
		end
	end

	-- Energy vents / fountains
	for i = 1, 4 do
		local ang = (i - 1) * math.pi / 2 + math.pi / 4
		local vent = P({
			Name = "EnergyVent",
			Parent = plaza,
			Size = Vector3.new(3, 0.5, 3),
			CFrame = CFrame.new(math.cos(ang) * 14, 2.1, math.sin(ang) * 14),
			Color = GameInfo.Theme.Toxic,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		local att = Instance.new("Attachment")
		att.Parent = vent
		local pe = Instance.new("ParticleEmitter")
		pe.Rate = 8
		pe.Lifetime = NumberRange.new(0.8, 1.4)
		pe.Speed = NumberRange.new(2, 4)
		pe.Size = NumberSequence.new(0.3, 0)
		pe.Color = ColorSequence.new(GameInfo.Theme.Toxic)
		pe.LightEmission = 0.7
		pe.Parent = att
	end

	-- Skyline silhouettes
	for i = 1, 12 do
		local ang = (i / 12) * math.pi * 2
		local h = 18 + (i % 5) * 8
		P({
			Name = "Skyline" .. i,
			Parent = environment,
			Size = Vector3.new(10, h, 10),
			CFrame = CFrame.new(math.cos(ang) * 130, h / 2 + 1, math.sin(ang) * 130),
			Color = Color3.fromRGB(18, 16, 30),
			Material = Enum.Material.Concrete,
			CanCollide = false,
		})
	end

	-- Egg Shop
	local shopModel, shopFloor, shopSign = buildingShell(
		buildings,
		"EggShop",
		CFrame.new(0, 1.5, -55),
		Vector3.new(28, 12, 20),
		Color3.fromRGB(35, 50, 90),
		GameInfo.Theme.Cyan
	)
	billboard(shopSign, "EGG SHOP", GameInfo.Theme.Cyan, 2)
	npc(shopModel, "Shopkeeper", CFrame.new(0, 1.5, -58), Color3.fromRGB(60, 140, 200), "Shelly — Shopkeeper")
	shopFloor:SetAttribute("SafeZone", true)
	local shopPad = P({
		Name = "ShopPad",
		Parent = interactive,
		Size = Vector3.new(16, 1, 10),
		CFrame = CFrame.new(0, 2.2, -48),
		Color = Color3.fromRGB(40, 90, 140),
		Material = Enum.Material.Neon,
	})
	shopPad:SetAttribute("Interact", "Shop")
	billboard(shopPad, "BUY EGGS HERE", GameInfo.Theme.Cyan, 3)
	local shopPrompt = Instance.new("ProximityPrompt")
	shopPrompt.Name = "OpenShopPrompt"
	shopPrompt.ActionText = "Open Shop"
	shopPrompt.ObjectText = "Egg Shop"
	shopPrompt.HoldDuration = 0
	shopPrompt.MaxActivationDistance = 18
	shopPrompt.RequiresLineOfSight = false
	shopPrompt.Parent = shopPad

	-- Display eggs in shop windows
	for i = 1, 5 do
		local display = P({
			Name = "DisplayEgg",
			Parent = shopModel,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(1.6, 2, 1.6),
			CFrame = CFrame.new(-8 + i * 3, 4, -63),
			Color = GameInfo.Rarities[math.min(i, #GameInfo.Rarities)].Color,
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
		})
		pointLight(display, display.Color, 1, 8)
	end

	-- Black Market (night building)
	local bmModel, _, bmSign = buildingShell(
		buildings,
		"BlackMarket",
		CFrame.new(-55, 1.5, 0) * CFrame.Angles(0, math.rad(90), 0),
		Vector3.new(24, 11, 18),
		Color3.fromRGB(50, 20, 40),
		GameInfo.Theme.Magenta
	)
	billboard(bmSign, "BLACK MARKET", GameInfo.Theme.Magenta, 2)
	npc(bmModel, "ShadowVendor", CFrame.new(-58, 1.5, 0), Color3.fromRGB(80, 30, 60), "Vex — Night Dealer")
	local bmPad = P({
		Name = "BlackMarketPad",
		Parent = interactive,
		Size = Vector3.new(12, 1, 10),
		CFrame = CFrame.new(-48, 2.2, 0),
		Color = Color3.fromRGB(90, 20, 50),
		Material = Enum.Material.Neon,
	})
	bmPad:SetAttribute("Interact", "BlackMarket")
	bmPad:SetAttribute("NightOnly", true)
	billboard(bmPad, "NIGHT ONLY DEALS", GameInfo.Theme.Magenta, 3)
	local bmPrompt = Instance.new("ProximityPrompt")
	bmPrompt.Name = "OpenBlackMarketPrompt"
	bmPrompt.ActionText = "Browse"
	bmPrompt.ObjectText = "Black Market"
	bmPrompt.HoldDuration = 0
	bmPrompt.MaxActivationDistance = 16
	bmPrompt.RequiresLineOfSight = false
	bmPrompt.Parent = bmPad

	-- Collection Museum
	local museum, _, mSign = buildingShell(
		buildings,
		"Museum",
		CFrame.new(55, 1.5, 0) * CFrame.Angles(0, math.rad(-90), 0),
		Vector3.new(26, 12, 20),
		Color3.fromRGB(40, 35, 70),
		GameInfo.Theme.Gold
	)
	billboard(mSign, "COLLECTION MUSEUM", GameInfo.Theme.Gold, 2)
	local museumPad = P({
		Name = "MuseumPad",
		Parent = interactive,
		Size = Vector3.new(12, 1, 10),
		CFrame = CFrame.new(48, 2.2, 0),
		Color = Color3.fromRGB(120, 90, 40),
		Material = Enum.Material.Neon,
	})
	museumPad:SetAttribute("Interact", "Collection")
	local museumPrompt = Instance.new("ProximityPrompt")
	museumPrompt.Name = "OpenMuseumPrompt"
	museumPrompt.ActionText = "View Collection"
	museumPrompt.ObjectText = "Museum"
	museumPrompt.HoldDuration = 0
	museumPrompt.MaxActivationDistance = 16
	museumPrompt.RequiresLineOfSight = false
	museumPrompt.Parent = museumPad
	for i = 1, 6 do
		P({
			Name = "Pedestal",
			Parent = museum,
			Size = Vector3.new(2, 1, 2),
			CFrame = CFrame.new(60, 2.5, -8 + i * 2.5),
			Color = Color3.fromRGB(60, 50, 90),
			Material = Enum.Material.Marble,
		})
	end

	-- Rebirth Shrine
	local shrine = Instance.new("Model")
	shrine.Name = "RebirthShrine"
	shrine.Parent = buildings
	local shrineBase = P({
		Name = "ShrineBase",
		Parent = shrine,
		Size = Vector3.new(22, 2, 22),
		CFrame = CFrame.new(0, 2, 70),
		Color = Color3.fromRGB(25, 15, 45),
		Material = Enum.Material.Obsidian,
	})
	local portal = P({
		Name = "RebirthPortal",
		Parent = shrine,
		Size = Vector3.new(10, 14, 1.5),
		CFrame = CFrame.new(0, 10, 70),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.ForceField,
		CanCollide = false,
	})
	pointLight(portal, GameInfo.Theme.Magenta, 3, 30)
	billboard(portal, "REBIRTH SHRINE — GO UNDERGROUND", GameInfo.Theme.Magenta, 9, 48)
	local rebirthPad = P({
		Name = "RebirthPad",
		Parent = interactive,
		Size = Vector3.new(12, 1, 12),
		CFrame = CFrame.new(0, 3.2, 62),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.Neon,
	})
	rebirthPad:SetAttribute("Interact", "Rebirth")
	local rebirthPrompt = Instance.new("ProximityPrompt")
	rebirthPrompt.Name = "OpenRebirthPrompt"
	rebirthPrompt.ActionText = "Rebirth"
	rebirthPrompt.ObjectText = "Go Underground"
	rebirthPrompt.HoldDuration = 0
	rebirthPrompt.MaxActivationDistance = 16
	rebirthPrompt.RequiresLineOfSight = false
	rebirthPrompt.Parent = rebirthPad
	local att = Instance.new("Attachment")
	att.Parent = portal
	local portalFx = Instance.new("ParticleEmitter")
	portalFx.Rate = 20
	portalFx.Lifetime = NumberRange.new(1, 2)
	portalFx.Speed = NumberRange.new(1, 3)
	portalFx.Size = NumberSequence.new(0.4, 0)
	portalFx.Color = ColorSequence.new(GameInfo.Theme.Magenta)
	portalFx.Parent = att

	-- Event Arena
	local arena = Instance.new("Model")
	arena.Name = "EventArena"
	arena.Parent = eventAreas
	P({
		Name = "ArenaFloor",
		Parent = arena,
		Size = Vector3.new(40, 1, 40),
		CFrame = CFrame.new(0, 1.2, -95),
		Color = Color3.fromRGB(40, 25, 30),
		Material = Enum.Material.Basalt,
	})
	P({
		Name = "ArenaRing",
		Parent = arena,
		Size = Vector3.new(44, 0.5, 44),
		CFrame = CFrame.new(0, 1.5, -95),
		Color = GameInfo.Theme.Orange,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.35,
	})
	billboard(
		P({
			Name = "ArenaSign",
			Parent = arena,
			Size = Vector3.new(20, 2, 1),
			CFrame = CFrame.new(0, 12, -95),
			Color = GameInfo.Theme.Orange,
			Material = Enum.Material.Neon,
			CanCollide = false,
		}),
		"EVENT ARENA",
		GameInfo.Theme.Orange,
		2
	)
	local goldenSpot = P({
		Name = "GoldenEggSpot",
		Parent = interactive,
		Size = Vector3.new(6, 0.5, 6),
		CFrame = CFrame.new(0, 2.2, 0),
		Color = GameInfo.Theme.Gold,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.5,
	})
	goldenSpot:SetAttribute("Interact", "GoldenEggSpot")

	-- Sell market stall near plaza
	local sellPad = P({
		Name = "SellPad",
		Parent = interactive,
		Size = Vector3.new(14, 1.2, 10),
		CFrame = CFrame.new(28, 2.2, 28),
		Color = GameInfo.Theme.Toxic,
		Material = Enum.Material.Neon,
	})
	billboard(sellPad, "SELL EGGS", GameInfo.Theme.Toxic, 3)
	local sellPrompt = Instance.new("ProximityPrompt")
	sellPrompt.Name = "SellPrompt"
	sellPrompt.ActionText = "Sell All Eggs"
	sellPrompt.ObjectText = "Market Stall"
	sellPrompt.HoldDuration = 0.4
	sellPrompt.MaxActivationDistance = 14
	sellPrompt.RequiresLineOfSight = false
	sellPrompt.Parent = sellPad

	-- Player nests
	for i = 1, GameInfo.PlotCount do
		local angle = ((i - 1) / GameInfo.PlotCount) * math.pi * 2 + math.pi / GameInfo.PlotCount
		local x = math.cos(angle) * GameInfo.PlotRadius
		local z = math.sin(angle) * GameInfo.PlotRadius
		local facing = CFrame.lookAt(Vector3.new(x, 0, z), Vector3.new(0, 0, 0))

		local plot = Instance.new("Folder")
		plot.Name = "Plot" .. i
		plot.Parent = plotsFolder

		local pad = P({
			Name = "NestPad",
			Parent = plot,
			Size = Vector3.new(28, 1.2, 28),
			CFrame = CFrame.new(x, 1.4, z),
			Color = Color3.fromRGB(35, 32, 55),
			Material = Enum.Material.Slate,
		})
		pad:SetAttribute("PlotIndex", i)

		-- Fence perimeter
		for f = 0, 3 do
			local fx = (f == 1 and 14) or (f == 3 and -14) or 0
			local fz = (f == 0 and 14) or (f == 2 and -14) or 0
			local fs = if f % 2 == 0 then Vector3.new(28, 2.5, 0.6) else Vector3.new(0.6, 2.5, 28)
			P({
				Name = "Fence" .. f,
				Parent = plot,
				Size = fs,
				CFrame = CFrame.new(x + fx, 3, z + fz),
				Color = Color3.fromRGB(55, 45, 80),
				Material = Enum.Material.Wood,
			})
		end
		-- Gate opening toward plaza
		local inward = Vector3.new(-x, 0, -z).Unit
		P({
			Name = "GateArch",
			Parent = plot,
			Size = Vector3.new(10, 1, 1),
			CFrame = CFrame.new(Vector3.new(x, 7, z) + inward * 14),
			Color = GameInfo.Theme.Orange,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})

		local marker = P({
			Name = "NestMarker",
			Parent = plot,
			Size = Vector3.new(4, 0.8, 4),
			CFrame = CFrame.new(x, 2.2, z) + inward * -6,
			Color = GameInfo.Theme.Orange,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		marker:SetAttribute("PlotIndex", i)

		local signPart = P({
			Name = "OwnerSign",
			Parent = plot,
			Size = Vector3.new(8, 2, 0.5),
			CFrame = CFrame.new(Vector3.new(x, 8, z) + inward * 12),
			Color = Color3.fromRGB(40, 30, 70),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
		})
		billboard(signPart, "Empty Nest", Color3.fromRGB(200, 180, 255), 2)

		local nestBowl = P({
			Name = "StrawNest",
			Parent = plot,
			Size = Vector3.new(10, 1, 10),
			CFrame = CFrame.new(x, 2.1, z),
			Color = Color3.fromRGB(140, 100, 50),
			Material = Enum.Material.Grass,
			CanCollide = false,
		})

		Instance.new("Folder", plot).Name = "Eggs"
		Instance.new("Folder", plot).Name = "Creatures"
		Instance.new("Folder", plot).Name = "Decor"
		local ownerValue = Instance.new("ObjectValue")
		ownerValue.Name = "Owner"
		ownerValue.Parent = plot

		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlotSpawn"
		spawn.Anchored = true
		spawn.Duration = 0
		spawn.Neutral = false
		spawn.Enabled = true
		spawn.Size = Vector3.new(6, 1, 6)
		spawn.CFrame = CFrame.new(Vector3.new(x, 2.8, z) + inward * 8)
		spawn.Color = Color3.fromRGB(70, 70, 100)
		spawn.Transparency = 0.4
		spawn.Parent = plot

		-- Security mount points
		P({
			Name = "SecurityMount",
			Parent = plot,
			Size = Vector3.new(2, 0.5, 2),
			CFrame = CFrame.new(Vector3.new(x, 2.2, z) + Vector3.new(-inward.Z, 0, inward.X) * 10),
			Color = Color3.fromRGB(60, 60, 80),
			CanCollide = false,
			Transparency = 0.5,
		})

		streetlight(plot, CFrame.new(x + 10, 1, z + 10))
	end

	-- Lighting polish
	Lighting.Technology = Enum.Technology.Future
	Lighting.Brightness = 2.2
	Lighting.ClockTime = 14
	Lighting.Ambient = Color3.fromRGB(70, 70, 95)
	Lighting.OutdoorAmbient = Color3.fromRGB(90, 90, 110)
	Lighting.GlobalShadows = true
	Lighting.EnvironmentDiffuseScale = 0.4
	Lighting.EnvironmentSpecularScale = 0.5

	local function ensure(className: string, name: string)
		local obj = Lighting:FindFirstChild(name)
		if obj then
			return obj
		end
		obj = Instance.new(className)
		obj.Name = name
		obj.Parent = Lighting
		return obj
	end

	local bloom = ensure("BloomEffect", "EggsBloom") :: BloomEffect
	bloom.Intensity = 1
	bloom.Size = 24
	bloom.Threshold = 0.85

	local rays = ensure("SunRaysEffect", "EggsSunRays") :: SunRaysEffect
	rays.Intensity = 0.08
	rays.Spread = 0.6

	local cc = ensure("ColorCorrectionEffect", "EggsAfterDarkCC") :: ColorCorrectionEffect
	cc.Saturation = 0.15
	cc.Contrast = 0.08
	cc.TintColor = Color3.fromRGB(255, 255, 255)

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if not atmosphere then
		atmosphere = Instance.new("Atmosphere")
		atmosphere.Parent = Lighting
	end
	atmosphere.Density = 0.28
	atmosphere.Color = Color3.fromRGB(180, 180, 220)
	atmosphere.Haze = 0.5

	local sky = Lighting:FindFirstChildOfClass("Sky")
	if not sky then
		sky = Instance.new("Sky")
		sky.Parent = Lighting
	end
	-- Procedural-ish sky colors without invented asset IDs
	sky.SkyboxBk = ""
	sky.CelestialBodiesShown = true
	sky.StarCount = 3000

	-- Ambient fireflies folder for night toggle
	local fxFolder = Instance.new("Folder")
	fxFolder.Name = "AmbientFX"
	fxFolder.Parent = decorations
	local fireflyAnchor = P({
		Name = "FireflyAnchor",
		Parent = fxFolder,
		Size = Vector3.new(1, 1, 1),
		CFrame = CFrame.new(0, 8, 0),
		Transparency = 1,
		CanCollide = false,
	})
	local fatt = Instance.new("Attachment")
	fatt.Parent = fireflyAnchor
	local fireflies = Instance.new("ParticleEmitter")
	fireflies.Name = "Fireflies"
	fireflies.Enabled = false
	fireflies.Rate = 15
	fireflies.Lifetime = NumberRange.new(2, 4)
	fireflies.Speed = NumberRange.new(0.5, 1.5)
	fireflies.Size = NumberSequence.new(0.2, 0)
	fireflies.Color = ColorSequence.new(GameInfo.Theme.Gold)
	fireflies.LightEmission = 1
	fireflies.Parent = fatt

	return world
end

function WorldBuilder.ApplyPhaseLighting(phase: string)
	local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local fireflies = world and world:FindFirstChild("Fireflies", true)

	if phase == GameInfo.Phases.Night then
		Lighting.ClockTime = 0.2
		Lighting.Brightness = 0.55
		Lighting.Ambient = Color3.fromRGB(25, 15, 45)
		Lighting.OutdoorAmbient = Color3.fromRGB(35, 20, 60)
		if atmosphere then
			atmosphere.Density = 0.42
			atmosphere.Color = Color3.fromRGB(40, 20, 80)
			atmosphere.Haze = 1.8
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.3
			cc.Contrast = 0.18
			cc.TintColor = Color3.fromRGB(180, 140, 255)
		end
		if fireflies and fireflies:IsA("ParticleEmitter") then
			fireflies.Enabled = true
		end
	else
		Lighting.ClockTime = 14
		Lighting.Brightness = 2.2
		Lighting.Ambient = Color3.fromRGB(80, 80, 100)
		Lighting.OutdoorAmbient = Color3.fromRGB(100, 100, 120)
		if atmosphere then
			atmosphere.Density = 0.25
			atmosphere.Color = Color3.fromRGB(190, 190, 220)
			atmosphere.Haze = 0.4
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.12
			cc.Contrast = 0.06
			cc.TintColor = Color3.fromRGB(255, 255, 255)
		end
		if fireflies and fireflies:IsA("ParticleEmitter") then
			fireflies.Enabled = false
		end
	end
end

function WorldBuilder.ApplyEventTint(color: Color3?, fogDensity: number?)
	local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if cc and cc:IsA("ColorCorrectionEffect") and color then
		TweenService:Create(cc, TweenInfo.new(0.6), { TintColor = color }):Play()
	end
	if atmosphere and fogDensity then
		atmosphere.Density = fogDensity
	end
end

return WorldBuilder
