--[[
	Four cardinal buildings + economy pads — MasterLayout coordinates.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))

local MapBuildings = {}

local function facingIn(x: number, z: number): CFrame
	-- Face toward plaza center
	local pos = Vector3.new(x, 1, z)
	return CFrame.lookAt(pos, Vector3.new(0, 1, 0))
end

local function npc(parent, name, cf, color, title)
	local torso = MapUtil.Part({
		Name = "Torso",
		Parent = parent,
		Size = Vector3.new(2, 2.4, 1.2),
		CFrame = cf * CFrame.new(0, 2.2, 0),
		Color = color,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Head",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.6, 1.6, 1.6),
		CFrame = cf * CFrame.new(0, 3.8, 0),
		Color = Color3.fromRGB(255, 220, 190),
		CanCollide = false,
	})
	MapUtil.Label(torso, title, Color3.fromRGB(255, 255, 255), 3.5, 32)
	torso.Name = name
end

function MapBuildings.Build(world: Folder)
	local buildings = Instance.new("Folder")
	buildings.Name = "Buildings"
	buildings.Parent = world

	local interactive = world:FindFirstChild("InteractiveObjects")
	if not interactive then
		interactive = Instance.new("Folder")
		interactive.Name = "InteractiveObjects"
		interactive.Parent = world
	end

	local B = MasterLayout.Buildings
	local E = MasterLayout.Economy
	local A = MasterLayout.Arrival

	----------------------------------------------------------------------
	-- NORTH: Egg Emporium
	----------------------------------------------------------------------
	local empCF = facingIn(B.Emporium.X, B.Emporium.Z)
	local emporium = Architect.Building({
		Parent = buildings,
		Name = "EggEmporium",
		CFrame = empCF,
		Size = B.Emporium.Size,
		Wall = Color3.fromRGB(55, 90, 140),
		Accent = GameInfo.Theme.Cyan,
		Roof = Color3.fromRGB(40, 70, 120),
		Sign = "EGG EMPORIUM",
	})
	Architect.EggMesh(emporium, empCF * CFrame.new(0, 22, 0), 2.2, Color3.fromRGB(255, 245, 220), GameInfo.Theme.Gold)
	npc(emporium, "Shopkeeper", empCF * CFrame.new(0, 1, -8), Color3.fromRGB(70, 160, 210), "Shelly — Shopkeeper")

	-- Interior display eggs
	for i, rarity in GameInfo.ShopRarities() do
		if i <= 6 then
			local x = -18 + (i - 1) * 7
			EggModelFactory.CreateDisplay(rarity.Id, emporium, empCF * CFrame.new(x, 4, -12), 0.9)
		end
	end

	local shopPad = MapUtil.Part({
		Name = "ShopPad",
		Parent = interactive,
		Size = Vector3.new(18, 1.2, 14),
		CFrame = MasterLayout.CF(B.ShopPad, 1.8),
		Color = GameInfo.Theme.Cyan,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	shopPad:SetAttribute("Interact", "Shop")
	shopPad:SetAttribute("SafeZone", true)
	MapUtil.Label(shopPad, "BUY EGGS — OPEN SHOP", GameInfo.Theme.Cyan, 4, 40)
	MapUtil.Prompt(shopPad, "OpenShopPrompt", "Open Shop", "Egg Emporium", 22)
	MapUtil.Light(shopPad, GameInfo.Theme.Cyan, 2, 28)

	----------------------------------------------------------------------
	-- EAST: Mutation Lab
	----------------------------------------------------------------------
	local labCF = facingIn(B.MutationLab.X, B.MutationLab.Z)
	local lab = Architect.Building({
		Parent = buildings,
		Name = "MutationLab",
		CFrame = labCF,
		Size = B.MutationLab.Size,
		Wall = Color3.fromRGB(210, 220, 230),
		Accent = GameInfo.Theme.Purple,
		Roof = Color3.fromRGB(160, 200, 180),
		Sign = "MUTATION LAB",
	})
	-- Roof tanks
	for i = -1, 1 do
		MapUtil.Part({
			Name = "ChemTank",
			Parent = lab,
			Size = Vector3.new(6, 10, 6),
			CFrame = labCF * CFrame.new(i * 12, 22, -8),
			Color = Color3.fromRGB(100, 255, 160),
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = false,
		})
	end
	npc(lab, "Scientist", labCF * CFrame.new(-10, 1, -4), Color3.fromRGB(180, 220, 255), "Dr. Yolk — Mutations")

	local labPad = MapUtil.Part({
		Name = "MutationPad",
		Parent = interactive,
		Size = Vector3.new(14, 1.2, 12),
		CFrame = MasterLayout.CF(B.LabPad, 1.8),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	labPad:SetAttribute("Interact", "Upgrades")
	MapUtil.Label(labPad, "MUTATION LAB", GameInfo.Theme.Purple, 3, 36)
	MapUtil.Prompt(labPad, "OpenLabPrompt", "Enter Lab", "Mutation Lab", 18)

	----------------------------------------------------------------------
	-- WEST: Museum
	----------------------------------------------------------------------
	local musCF = facingIn(B.Museum.X, B.Museum.Z)
	local museum = Architect.Building({
		Parent = buildings,
		Name = "CollectionMuseum",
		CFrame = musCF,
		Size = B.Museum.Size,
		Wall = Color3.fromRGB(235, 225, 205),
		Accent = GameInfo.Theme.Gold,
		Roof = Color3.fromRGB(190, 170, 130),
		Sign = "COLLECTION MUSEUM",
	})
	-- Dome
	MapUtil.Part({
		Name = "MuseumDome",
		Parent = museum,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(28, 18, 28),
		CFrame = musCF * CFrame.new(0, 26, 0),
		Color = Color3.fromRGB(255, 245, 220),
		Material = Enum.Material.Glass,
		Transparency = 0.4,
		CanCollide = false,
	})
	local displayFolder = Instance.new("Folder")
	displayFolder.Name = "RankDisplays"
	displayFolder.Parent = museum
	for i, rarity in GameInfo.Rarities do
		if i <= 15 then
			local col = ((i - 1) % 5) - 2
			local row = math.floor((i - 1) / 5) - 1
			local cf = musCF * CFrame.new(col * 8, 3.5, row * 10 - 6)
			pcall(function()
				EggModelFactory.CreateDisplay(rarity.Id, displayFolder, cf, 0.85)
			end)
		end
	end

	local museumPad = MapUtil.Part({
		Name = "MuseumPad",
		Parent = interactive,
		Size = Vector3.new(14, 1.2, 12),
		CFrame = MasterLayout.CF(B.MuseumPad, 1.8),
		Color = GameInfo.Theme.Gold,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	museumPad:SetAttribute("Interact", "Collection")
	MapUtil.Label(museumPad, "VIEW COLLECTION", GameInfo.Theme.Gold, 3, 36)
	MapUtil.Prompt(museumPad, "OpenMuseumPrompt", "View Collection", "Museum", 18)

	----------------------------------------------------------------------
	-- SOUTH: Night Market
	----------------------------------------------------------------------
	local nmCF = facingIn(B.NightMarket.X, B.NightMarket.Z)
	local nightMarket = Architect.Building({
		Parent = buildings,
		Name = "NightMarket",
		CFrame = nmCF,
		Size = B.NightMarket.Size,
		Wall = Color3.fromRGB(55, 30, 70),
		Accent = GameInfo.Theme.Magenta,
		Roof = Color3.fromRGB(35, 15, 50),
		Sign = "NIGHT MARKET",
	})
	local stallLabels = { "MYSTERY", "TOOLS", "BUFFS", "DEALS" }
	for i, label in stallLabels do
		local stall = MapUtil.Part({
			Name = "Stall",
			Parent = nightMarket,
			Size = Vector3.new(10, 5, 6),
			CFrame = nmCF * CFrame.new(-18 + (i - 1) * 12, 4, -6),
			Color = Color3.fromRGB(80, 40, 60),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "StallAwning",
			Parent = nightMarket,
			Size = Vector3.new(11, 0.6, 8),
			CFrame = nmCF * CFrame.new(-18 + (i - 1) * 12, 7, -6),
			Color = Color3.fromRGB(220, 80, 120),
			Material = Enum.Material.Fabric,
			CanCollide = false,
		})
		MapUtil.Label(stall, label, GameInfo.Theme.Magenta, 4, 28)
	end
	npc(nightMarket, "ShadowVendor", nmCF * CFrame.new(0, 1, -10), Color3.fromRGB(90, 30, 70), "Vex — Night Dealer")

	local bmPad = MapUtil.Part({
		Name = "BlackMarketPad",
		Parent = interactive,
		Size = Vector3.new(16, 1.2, 12),
		CFrame = MasterLayout.CF(B.MarketPad, 1.8),
		Color = GameInfo.Theme.Magenta,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	bmPad:SetAttribute("Interact", "BlackMarket")
	bmPad:SetAttribute("NightOnly", true)
	MapUtil.Label(bmPad, "NIGHT MARKET — NIGHT ONLY", GameInfo.Theme.Magenta, 4, 40)
	MapUtil.Prompt(bmPad, "OpenBlackMarketPrompt", "Browse", "Night Market", 18)

	----------------------------------------------------------------------
	-- Sell pad
	----------------------------------------------------------------------
	local sellPad = MapUtil.Part({
		Name = "SellPad",
		Parent = interactive,
		Size = Vector3.new(16, 1.4, 12),
		CFrame = MasterLayout.CF(E.SellPad, 1.8),
		Color = GameInfo.Theme.Toxic,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(sellPad, "SELL EGGS  $", GameInfo.Theme.Toxic, 4, 40)
	MapUtil.Prompt(sellPad, "SellPrompt", "Sell All Eggs", "Market Stall", 16)
	MapUtil.Light(sellPad, GameInfo.Theme.Toxic, 2.2, 30)

	----------------------------------------------------------------------
	-- Rebirth shrine
	----------------------------------------------------------------------
	local shrine = Instance.new("Folder")
	shrine.Name = "RebirthShrine"
	shrine.Parent = buildings
	MapUtil.Part({
		Name = "ShrineBase",
		Parent = shrine,
		Size = Vector3.new(28, 2, 28),
		CFrame = MasterLayout.CF(E.RebirthShrine, 1.5),
		Color = Color3.fromRGB(50, 30, 70),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
	local portal = MapUtil.Part({
		Name = "RebirthPortal",
		Parent = shrine,
		Size = Vector3.new(14, 18, 2),
		CFrame = MasterLayout.CF(E.RebirthShrine, 12),
		Color = GameInfo.Theme.Magenta,
		Material = Enum.Material.ForceField,
		Transparency = 0.35,
		CanCollide = false,
	})
	MapUtil.Label(portal, "REBIRTH SHRINE", GameInfo.Theme.Magenta, 10, 44)
	MapUtil.Light(portal, GameInfo.Theme.Magenta, 2.5, 40)
	local rebirthPad = MapUtil.Part({
		Name = "RebirthPad",
		Parent = interactive,
		Size = Vector3.new(14, 1.2, 12),
		CFrame = MasterLayout.CF(E.RebirthPad, 2.2),
		Color = GameInfo.Theme.Orange,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	rebirthPad:SetAttribute("Interact", "Rebirth")
	MapUtil.Label(rebirthPad, "REBIRTH", GameInfo.Theme.Orange, 3, 34)
	MapUtil.Prompt(rebirthPad, "OpenRebirthPrompt", "Rebirth", "Shrine", 16)

	----------------------------------------------------------------------
	-- South Gate + Spawn
	----------------------------------------------------------------------
	local gate = Instance.new("Folder")
	gate.Name = "SouthernGate"
	gate.Parent = world
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "GateTower",
			Parent = gate,
			Size = Vector3.new(12, 36, 12),
			CFrame = CFrame.new(side * 28, 19, A.SouthGate.Z),
			Color = Color3.fromRGB(55, 60, 90),
			Material = Enum.Material.Brick,
			CanCollide = true,
		})
	end
	local arch = MapUtil.Part({
		Name = "GateArch",
		Parent = gate,
		Size = Vector3.new(58, 6, 8),
		CFrame = CFrame.new(0, 30, A.SouthGate.Z),
		Color = GameInfo.Theme.Cyan,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(arch, "WELCOME TO EGG CITY", GameInfo.Theme.Gold, 5, 48)
	MapUtil.Light(arch, GameInfo.Theme.Cyan, 2.5, 50)

	local citySpawn = Instance.new("SpawnLocation")
	citySpawn.Name = "CitySpawn"
	citySpawn.Anchored = true
	citySpawn.Duration = 0
	citySpawn.Neutral = true
	citySpawn.Enabled = true
	citySpawn.Size = Vector3.new(16, 1, 16)
	citySpawn.CFrame = MasterLayout.CF(A.Spawn, 2.5)
	citySpawn.Color = Color3.fromRGB(80, 200, 255)
	citySpawn.Parent = gate
	MapUtil.Label(citySpawn, "SPAWN", GameInfo.Theme.Cyan, 3, 32)

	-- Direction signs near buildings
	local signs = Instance.new("Folder")
	signs.Name = "DirectionSigns"
	signs.Parent = world
	MapUtil.SignPost(signs, CFrame.new(18, 1, -110), "EGG SHOP →", GameInfo.Theme.Cyan)
	MapUtil.SignPost(signs, CFrame.new(110, 1, 18) * CFrame.Angles(0, math.rad(-90), 0), "MUTATION LAB →", GameInfo.Theme.Purple)
	MapUtil.SignPost(signs, CFrame.new(-110, 1, -18) * CFrame.Angles(0, math.rad(90), 0), "MUSEUM →", GameInfo.Theme.Gold)
	MapUtil.SignPost(signs, CFrame.new(-18, 1, 110) * CFrame.Angles(0, math.pi, 0), "NIGHT MARKET →", GameInfo.Theme.Magenta)
	MapUtil.SignPost(signs, CFrame.new(70, 1, 70), "SELL $ →", GameInfo.Theme.Toxic)

	return buildings
end

return MapBuildings
