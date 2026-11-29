-- Four major plaza buildings with real interiors + interact pads.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MapUtil = require(script.Parent.MapUtil)

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local MapBuildings = {}

local function shell(
	parent: Instance,
	name: string,
	cf: CFrame,
	size: Vector3,
	wallColor: Color3,
	accent: Color3,
	roofColor: Color3?
)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent

	MapUtil.Part({
		Name = "Floor",
		Parent = model,
		Size = Vector3.new(size.X, 1, size.Z),
		CFrame = cf,
		Color = Color3.fromRGB(40, 38, 55),
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	local wallH = size.Y
	local y = cf * CFrame.new(0, wallH / 2 + 0.5, 0)

	-- Back + sides
	MapUtil.Part({
		Name = "WallBack",
		Parent = model,
		Size = Vector3.new(size.X, wallH, 1.2),
		CFrame = y * CFrame.new(0, 0, -size.Z / 2 + 0.6),
		Color = wallColor,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallL",
		Parent = model,
		Size = Vector3.new(1.2, wallH, size.Z),
		CFrame = y * CFrame.new(-size.X / 2 + 0.6, 0, 0),
		Color = wallColor,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallR",
		Parent = model,
		Size = Vector3.new(1.2, wallH, size.Z),
		CFrame = y * CFrame.new(size.X / 2 - 0.6, 0, 0),
		Color = wallColor,
		CanCollide = true,
	})

	-- Front with doorway
	local doorW = 12
	local sideW = (size.X - doorW) / 2
	MapUtil.Part({
		Name = "WallFrontL",
		Parent = model,
		Size = Vector3.new(sideW, wallH, 1.2),
		CFrame = y * CFrame.new(-size.X / 2 + sideW / 2, 0, size.Z / 2 - 0.6),
		Color = wallColor,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallFrontR",
		Parent = model,
		Size = Vector3.new(sideW, wallH, 1.2),
		CFrame = y * CFrame.new(size.X / 2 - sideW / 2, 0, size.Z / 2 - 0.6),
		Color = wallColor,
		CanCollide = true,
	})
	-- Door lintel
	MapUtil.Part({
		Name = "DoorLintel",
		Parent = model,
		Size = Vector3.new(doorW, 3, 1.2),
		CFrame = y * CFrame.new(0, wallH / 2 - 1.5, size.Z / 2 - 0.6),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})

	-- Windows
	for _, x in { -size.X * 0.28, size.X * 0.28 } do
		local win = MapUtil.Part({
			Name = "Window",
			Parent = model,
			Size = Vector3.new(6, 5, 0.4),
			CFrame = y * CFrame.new(x, 1, -size.Z / 2 + 0.4),
			Color = Color3.fromRGB(140, 230, 255),
			Material = Enum.Material.Glass,
			Transparency = 0.4,
			CanCollide = false,
		})
		win:SetAttribute("NightLight", true)
		MapUtil.Light(win, accent, 1.2, 16)
	end

	-- Layered roof (not a flat slab)
	MapUtil.Part({
		Name = "RoofBase",
		Parent = model,
		Size = Vector3.new(size.X + 3, 1.4, size.Z + 3),
		CFrame = cf * CFrame.new(0, size.Y + 1.2, 0),
		Color = roofColor or accent,
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "RoofPeak",
		Parent = model,
		Size = Vector3.new(size.X * 0.6, 2.5, size.Z * 0.55),
		CFrame = cf * CFrame.new(0, size.Y + 3.2, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.15,
	})

	-- Pillars at entrance
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "Pillar",
			Parent = model,
			Size = Vector3.new(2, size.Y + 1, 2),
			CFrame = cf * CFrame.new(side * (doorW / 2 + 1), size.Y / 2 + 0.5, size.Z / 2 - 1),
			Color = Color3.fromRGB(30, 28, 45),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
	end

	-- Awning
	MapUtil.Part({
		Name = "Awning",
		Parent = model,
		Size = Vector3.new(doorW + 6, 0.5, 8),
		CFrame = cf * CFrame.new(0, size.Y * 0.55, size.Z / 2 + 3),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.2,
	})

	-- Corner towers + mid-wall trim (breaks the plain rectangle silhouette)
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			MapUtil.Part({
				Name = "CornerTower",
				Parent = model,
				Size = Vector3.new(3.5, size.Y + 4, 3.5),
				CFrame = cf * CFrame.new(sx * (size.X / 2 - 1), size.Y / 2 + 2, sz * (size.Z / 2 - 1)),
				Color = wallColor:Lerp(Color3.new(0, 0, 0), 0.15),
				Material = Enum.Material.Brick,
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "CornerCap",
				Parent = model,
				Size = Vector3.new(4.2, 1.2, 4.2),
				CFrame = cf * CFrame.new(sx * (size.X / 2 - 1), size.Y + 4.5, sz * (size.Z / 2 - 1)),
				Color = accent,
				Material = Enum.Material.Neon,
				CanCollide = false,
				Transparency = 0.2,
			})
		end
	end
	MapUtil.Part({
		Name = "TrimBand",
		Parent = model,
		Size = Vector3.new(size.X + 1, 0.6, size.Z + 1),
		CFrame = cf * CFrame.new(0, size.Y * 0.55, 0),
		Color = accent,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.45,
	})
	-- Side glass panels for silhouette interest
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "SideGlass",
			Parent = model,
			Size = Vector3.new(0.4, size.Y * 0.45, size.Z * 0.35),
			CFrame = cf * CFrame.new(side * (size.X / 2 - 0.2), size.Y * 0.4, 0),
			Color = Color3.fromRGB(150, 220, 255),
			Material = Enum.Material.Glass,
			Transparency = 0.45,
			CanCollide = false,
		})
	end

	return model
end

local function counter(parent: Instance, cf: CFrame, color: Color3)
	MapUtil.Part({
		Name = "Counter",
		Parent = parent,
		Size = Vector3.new(14, 3, 2.5),
		CFrame = cf,
		Color = color,
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "CounterTop",
		Parent = parent,
		Size = Vector3.new(14.5, 0.4, 3),
		CFrame = cf * CFrame.new(0, 1.7, 0),
		Color = Color3.fromRGB(220, 210, 190),
		CanCollide = true,
	})
end

local function displayCase(parent: Instance, cf: CFrame, color: Color3, label: string?): BasePart
	local base = MapUtil.Part({
		Name = "CaseBase",
		Parent = parent,
		Size = Vector3.new(4, 1, 4),
		CFrame = cf,
		Color = Color3.fromRGB(40, 40, 55),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "Glass",
		Parent = parent,
		Size = Vector3.new(3.6, 3.5, 3.6),
		CFrame = cf * CFrame.new(0, 2.2, 0),
		Color = Color3.fromRGB(180, 230, 255),
		Material = Enum.Material.Glass,
		Transparency = 0.55,
		CanCollide = false,
	})
	MapUtil.EggShape(parent, cf * CFrame.new(0, 2.4, 0), 1.1, color, color:Lerp(Color3.new(1, 1, 1), 0.3))
	if label then
		MapUtil.Label(base, label, color, 4, 28)
	end
	return base
end

local function npc(parent: Instance, name: string, cf: CFrame, color: Color3, title: string)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	local torso = MapUtil.Part({
		Name = "Torso",
		Parent = model,
		Size = Vector3.new(2, 2.2, 1.2),
		CFrame = cf * CFrame.new(0, 2.2, 0),
		Color = color,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Head",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.5, 1.5, 1.5),
		CFrame = cf * CFrame.new(0, 3.8, 0),
		Color = Color3.fromRGB(255, 220, 190),
		CanCollide = false,
	})
	MapUtil.Label(torso, title, Color3.fromRGB(255, 255, 255), 3.5, 32)
	return model
end

function MapBuildings.Build(world: Folder)
	local buildings = Instance.new("Folder")
	buildings.Name = "Buildings"
	buildings.Parent = world

	local interactive = Instance.new("Folder")
	interactive.Name = "InteractiveObjects"
	interactive.Parent = world

	----------------------------------------------------------------
	-- NORTH: Egg Emporium (0, 0, -115)
	----------------------------------------------------------------
	local empCF = CFrame.new(0, 1, -115)
	local emporium = shell(buildings, "EggEmporium", empCF, Vector3.new(65, 16, 55), Color3.fromRGB(55, 90, 140), GameInfo.Theme.Cyan, Color3.fromRGB(40, 70, 120))
	-- Curved roof accents
	for i = -2, 2 do
		MapUtil.Part({
			Name = "RoofCurve",
			Parent = emporium,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(18, 10, 18),
			CFrame = empCF * CFrame.new(i * 12, 18, -5),
			Color = GameInfo.Theme.Cyan,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.55,
		})
	end
	MapUtil.EggShape(emporium, empCF * CFrame.new(0, 22, 0), 2.5, Color3.fromRGB(255, 245, 220), GameInfo.Theme.Gold)
	MapUtil.Label(emporium:FindFirstChild("RoofPeak") :: BasePart, "EGG EMPORIUM", GameInfo.Theme.Cyan, 4, 48)

	-- Large glass storefront (egg-shop look)
	MapUtil.Part({
		Name = "GlassFront",
		Parent = emporium,
		Size = Vector3.new(40, 10, 0.4),
		CFrame = empCF * CFrame.new(0, 7, 26.5),
		Color = Color3.fromRGB(160, 230, 255),
		Material = Enum.Material.Glass,
		Transparency = 0.45,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "GoldenEggSign",
		Parent = emporium,
		Size = Vector3.new(14, 8, 1),
		CFrame = empCF * CFrame.new(0, 18, 28),
		Color = GameInfo.Theme.Gold,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.EggShape(emporium, empCF * CFrame.new(0, 18, 28), 1.8, Color3.fromRGB(255, 245, 200), GameInfo.Theme.Gold)

	counter(emporium, empCF * CFrame.new(0, 2, -8), Color3.fromRGB(80, 60, 40))
	npc(emporium, "Shopkeeper", empCF * CFrame.new(0, 1, -12), Color3.fromRGB(70, 160, 210), "Shelly — Shopkeeper")

	-- Display shelves: shop-direct ranks (Common → Arcane)
	local shopRanks = GameInfo.ShopRarities()
	for i, rarity in shopRanks do
		local x = -24 + (i - 1) * 8
		displayCase(emporium, empCF * CFrame.new(x, 1.5, -18), rarity.Color, rarity.DisplayName)
	end

	-- Conveyor
	for i = 1, 6 do
		MapUtil.Part({
			Name = "Conveyor",
			Parent = emporium,
			Size = Vector3.new(4, 0.6, 3),
			CFrame = empCF * CFrame.new(-18 + i * 5, 2, 8),
			Color = Color3.fromRGB(60, 60, 70),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		MapUtil.EggShape(emporium, empCF * CFrame.new(-18 + i * 5, 3.5, 8), 0.7, GameInfo.Rarities[((i - 1) % #GameInfo.Rarities) + 1].Color)
	end

	-- Incubators
	for i = 1, 3 do
		local inc = MapUtil.Part({
			Name = "Incubator",
			Parent = emporium,
			Size = Vector3.new(5, 7, 5),
			CFrame = empCF * CFrame.new(-20 + i * 10, 4.5, 16),
			Color = Color3.fromRGB(30, 50, 70),
			Material = Enum.Material.Glass,
			Transparency = 0.3,
			CanCollide = true,
		})
		MapUtil.Light(inc, GameInfo.Theme.Cyan, 1.5, 12)
		MapUtil.EggShape(emporium, empCF * CFrame.new(-20 + i * 10, 4, 16), 1.2, Color3.fromRGB(255, 230, 180))
	end

	-- Rotating showcase
	local showcase = MapUtil.EggShape(emporium, empCF * CFrame.new(20, 5, 0), 2, GameInfo.Theme.Gold, Color3.fromRGB(255, 255, 220))
	showcase.Name = "ShowcaseEgg"
	task.spawn(function()
		local body = showcase.PrimaryPart
		while body and body.Parent do
			body.CFrame = body.CFrame * CFrame.Angles(0, math.rad(1.2), 0)
			task.wait(0.03)
		end
	end)

	-- Three physical purchase stations
	for i = 1, 3 do
		local station = MapUtil.Part({
			Name = "PurchaseStation" .. i,
			Parent = emporium,
			Size = Vector3.new(6, 4, 4),
			CFrame = empCF * CFrame.new(-12 + (i - 1) * 12, 3, 18),
			Color = Color3.fromRGB(40, 80, 110),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		station:SetAttribute("Interact", "Shop")
		MapUtil.Label(station, "BUY STATION " .. i, GameInfo.Theme.Cyan, 3, 28)
		MapUtil.Prompt(station, "OpenShopPrompt", "Buy Eggs", "Station " .. i, 14)
		MapUtil.Part({
			Name = "StationLight",
			Parent = emporium,
			Size = Vector3.new(5, 0.4, 3),
			CFrame = empCF * CFrame.new(-12 + (i - 1) * 12, 5.5, 18),
			Color = GameInfo.Theme.Cyan,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Hatch preview room
	MapUtil.Part({
		Name = "HatchPreviewFloor",
		Parent = emporium,
		Size = Vector3.new(18, 1, 14),
		CFrame = empCF * CFrame.new(22, 1, -16),
		Color = Color3.fromRGB(45, 40, 70),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "HatchPreviewGlass",
		Parent = emporium,
		Size = Vector3.new(16, 8, 0.4),
		CFrame = empCF * CFrame.new(22, 5, -9),
		Color = Color3.fromRGB(160, 220, 255),
		Material = Enum.Material.Glass,
		Transparency = 0.45,
		CanCollide = false,
	})
	MapUtil.Label(emporium:FindFirstChild("HatchPreviewFloor") :: BasePart, "HATCH PREVIEW", GameInfo.Theme.Gold, 6, 32)
	local previewEgg = MapUtil.EggShape(emporium, empCF * CFrame.new(22, 4, -16), 1.6, Color3.fromRGB(255, 200, 120))
	previewEgg.Name = "HatchPreviewEgg"
	task.spawn(function()
		local body = previewEgg.PrimaryPart
		while body and body.Parent do
			body.CFrame = body.CFrame * CFrame.Angles(0, math.rad(2), 0)
			local tip = previewEgg:FindFirstChild("Tip")
			if tip and tip:IsA("BasePart") then
				tip.CFrame = body.CFrame * CFrame.new(0, 0.9 * 1.6, 0)
			end
			task.wait(0.04)
		end
	end)
	-- Hatch preview room walls so it reads as a real room
	MapUtil.Part({
		Name = "HatchPreviewWallL",
		Parent = emporium,
		Size = Vector3.new(0.6, 9, 14),
		CFrame = empCF * CFrame.new(13, 5.5, -16),
		Color = Color3.fromRGB(50, 60, 90),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "HatchPreviewWallR",
		Parent = emporium,
		Size = Vector3.new(0.6, 9, 14),
		CFrame = empCF * CFrame.new(31, 5.5, -16),
		Color = Color3.fromRGB(50, 60, 90),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "HatchPreviewCeiling",
		Parent = emporium,
		Size = Vector3.new(18, 0.5, 14),
		CFrame = empCF * CFrame.new(22, 10, -16),
		Color = Color3.fromRGB(40, 50, 80),
		CanCollide = true,
	})

	-- Rare eggs locked case
	local locked = MapUtil.Part({
		Name = "LockedRareCase",
		Parent = emporium,
		Size = Vector3.new(10, 8, 6),
		CFrame = empCF * CFrame.new(-22, 5, -8),
		Color = Color3.fromRGB(80, 40, 100),
		Material = Enum.Material.Glass,
		Transparency = 0.4,
		CanCollide = true,
	})
	MapUtil.Label(locked, "LOCKED — REBIRTH TO UNLOCK", GameInfo.Theme.Magenta, 5, 32)
	MapUtil.EggShape(emporium, empCF * CFrame.new(-22, 5, -8), 1.4, GameInfo.Theme.Magenta)

	-- Delivery arm (animated on purchase) — store home as Vector3 attrs (CFrame attrs unsupported)
	local arm = MapUtil.Part({
		Name = "DeliveryArm",
		Parent = emporium,
		Size = Vector3.new(1.5, 1.5, 10),
		CFrame = empCF * CFrame.new(-10, 6, 8),
		Color = Color3.fromRGB(90, 90, 100),
		Material = Enum.Material.Metal,
		CanCollide = false,
	})
	arm:SetAttribute("HomePos", arm.Position)
	arm:SetAttribute("HomeLook", arm.CFrame.LookVector)

	-- Continuous conveyor belt motion (cosmetic eggs slide)
	task.spawn(function()
		local t = 0
		while emporium.Parent do
			t += 0.05
			for _, child in emporium:GetChildren() do
				if child.Name == "EggShape" or (child:IsA("Model") and child.Name == "EggShape") then
					-- skip; animated purchase eggs are temporary
				end
			end
			-- pulse conveyor segments
			for _, child in emporium:GetChildren() do
				if child.Name == "Conveyor" and child:IsA("BasePart") then
					child.Color = Color3.fromRGB(60, 60, 70):Lerp(Color3.fromRGB(80, 100, 120), (math.sin(t * 3 + child.Position.X) + 1) / 2)
				end
			end
			task.wait(0.08)
		end
	end)

	-- Flash lights for purchase
	for i = 1, 4 do
		local flash = MapUtil.Part({
			Name = "PurchaseFlash" .. i,
			Parent = emporium,
			Size = Vector3.new(2, 2, 2),
			CFrame = empCF * CFrame.new(-15 + i * 6, 10, 5),
			Color = GameInfo.Theme.Gold,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.85,
		})
		flash:SetAttribute("PurchaseFlash", true)
	end

	-- Back room
	MapUtil.Part({
		Name = "BackRoomFloor",
		Parent = emporium,
		Size = Vector3.new(20, 1, 14),
		CFrame = empCF * CFrame.new(0, 0.5, -22),
		Color = Color3.fromRGB(35, 40, 55),
		CanCollide = true,
	})
	-- Glass floor glow (underground lab tease)
	MapUtil.Part({
		Name = "GlassFloor",
		Parent = emporium,
		Size = Vector3.new(30, 0.3, 20),
		CFrame = empCF * CFrame.new(0, 1.2, 5),
		Color = GameInfo.Theme.Cyan,
		Material = Enum.Material.Neon,
		Transparency = 0.65,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "UnderLabGlow",
		Parent = emporium,
		Size = Vector3.new(24, 6, 16),
		CFrame = empCF * CFrame.new(0, -4, 5),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.Neon,
		Transparency = 0.7,
		CanCollide = false,
	})

	local shopPad = MapUtil.Part({
		Name = "ShopPad",
		Parent = interactive,
		Size = Vector3.new(20, 1, 12),
		CFrame = CFrame.new(0, 1.8, -85),
		Color = Color3.fromRGB(40, 120, 160),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	shopPad:SetAttribute("Interact", "Shop")
	shopPad:SetAttribute("SafeZone", true)
	MapUtil.Label(shopPad, "BUY EGGS — OPEN SHOP", GameInfo.Theme.Cyan, 4, 40)
	MapUtil.Prompt(shopPad, "OpenShopPrompt", "Open Shop", "Egg Emporium", 22)

	----------------------------------------------------------------
	-- EAST: Mutation Lab (115, 0, 0)
	----------------------------------------------------------------
	local labCF = CFrame.new(115, 1, 0) * CFrame.Angles(0, math.rad(-90), 0)
	local lab = shell(buildings, "MutationLab", labCF, Vector3.new(60, 15, 50), Color3.fromRGB(230, 235, 245), GameInfo.Theme.Purple, Color3.fromRGB(180, 200, 220))
	MapUtil.Label(lab:FindFirstChild("RoofPeak") :: BasePart, "MUTATION LAB", GameInfo.Theme.Purple, 4, 48)

	-- Big machine visible outside
	local machine = MapUtil.Part({
		Name = "MutationMachine",
		Parent = lab,
		Size = Vector3.new(14, 12, 10),
		CFrame = labCF * CFrame.new(0, 7, -8),
		Color = Color3.fromRGB(40, 30, 70),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "MachineDome",
		Parent = lab,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(12, 12, 12),
		CFrame = labCF * CFrame.new(0, 14, -8),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.ForceField,
		CanCollide = false,
	})
	MapUtil.Light(machine, GameInfo.Theme.Purple, 2.5, 28)
	MapUtil.EggShape(lab, labCF * CFrame.new(0, 8, -8), 1.8, Color3.fromRGB(200, 120, 255))

	-- Tubes / pipes
	for i = 1, 5 do
		MapUtil.Part({
			Name = "Tube",
			Parent = lab,
			Size = Vector3.new(1.2, 10, 1.2),
			CFrame = labCF * CFrame.new(-18 + i * 7, 6, 12),
			Color = if i % 2 == 0 then GameInfo.Theme.Cyan else GameInfo.Theme.Purple,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
	end
	for i = 1, 4 do
		MapUtil.Part({
			Name = "Pipe",
			Parent = lab,
			Size = Vector3.new(18, 1, 1),
			CFrame = labCF * CFrame.new(-5, 10 + i * 0.8, -16 + i * 2),
			Color = Color3.fromRGB(100, 110, 130),
			Material = Enum.Material.Metal,
			CanCollide = false,
		})
	end

	MapUtil.Part({
		Name = "ResearchDesk",
		Parent = lab,
		Size = Vector3.new(10, 2.5, 4),
		CFrame = labCF * CFrame.new(-16, 2.2, 0),
		Color = Color3.fromRGB(220, 220, 230),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "ExamTable",
		Parent = lab,
		Size = Vector3.new(8, 2, 4),
		CFrame = labCF * CFrame.new(16, 2, 0),
		Color = Color3.fromRGB(200, 210, 220),
		CanCollide = true,
	})
	npc(lab, "Scientist", labCF * CFrame.new(-16, 1, -4), Color3.fromRGB(180, 220, 255), "Dr. Yolk — Mutations")

	local labPad = MapUtil.Part({
		Name = "MutationPad",
		Parent = interactive,
		Size = Vector3.new(14, 1, 10),
		CFrame = CFrame.new(85, 1.8, 0),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	labPad:SetAttribute("Interact", "Upgrades")
	MapUtil.Label(labPad, "MUTATION LAB", GameInfo.Theme.Purple, 3, 36)
	MapUtil.Prompt(labPad, "OpenLabPrompt", "Enter Lab", "Mutation Lab", 18)

	----------------------------------------------------------------
	-- WEST: Collection Museum (-115, 0, 0)
	----------------------------------------------------------------
	local musCF = CFrame.new(-115, 1, 0) * CFrame.Angles(0, math.rad(90), 0)
	local museum = shell(buildings, "CollectionMuseum", musCF, Vector3.new(65, 16, 55), Color3.fromRGB(245, 235, 215), GameInfo.Theme.Gold, Color3.fromRGB(200, 180, 140))
	MapUtil.Label(museum:FindFirstChild("RoofPeak") :: BasePart, "COLLECTION MUSEUM", GameInfo.Theme.Gold, 4, 48)

	-- Grand pillars interior
	for i = 1, 6 do
		MapUtil.Part({
			Name = "MuseumPillar",
			Parent = museum,
			Size = Vector3.new(2.2, 14, 2.2),
			CFrame = musCF * CFrame.new(-18 + (i - 1) * 7, 8, -10),
			Color = Color3.fromRGB(240, 230, 210),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
	end

	-- Marble aisle
	MapUtil.Part({
		Name = "Aisle",
		Parent = museum,
		Size = Vector3.new(8, 0.3, 40),
		CFrame = musCF * CFrame.new(0, 1.2, 0),
		Color = Color3.fromRGB(220, 210, 200),
		Material = Enum.Material.Marble,
		CanCollide = false,
	})

	-- All 15 rank displays on pedestals (2 rows) — never fail the whole building pass
	local displayFolder = Instance.new("Folder")
	displayFolder.Name = "RankDisplays"
	displayFolder.Parent = museum
	local EggModelFactory = nil
	pcall(function()
		EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))
	end)
	for i, rarity in GameInfo.Rarities do
		local col = ((i - 1) % 8)
		local row = math.floor((i - 1) / 8)
		local x = -24 + col * 7
		local z = 6 - row * 14
		local ped = MapUtil.Part({
			Name = rarity.Id .. "Pedestal",
			Parent = museum,
			Size = Vector3.new(3.2, 1.4, 3.2),
			CFrame = musCF * CFrame.new(x, 1.8, z),
			Color = Color3.fromRGB(70, 62, 52),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
		MapUtil.Label(ped, rarity.Id, rarity.Color, 3.2, 24)
		local placed = false
		if EggModelFactory then
			placed = pcall(function()
				EggModelFactory.CreateDisplay(rarity.Id, displayFolder, musCF * CFrame.new(x, 3.8, z), 0.85)
			end)
		end
		if not placed then
			MapUtil.EggShape(museum, musCF * CFrame.new(x, 3.8, z), 1.1, rarity.Color)
		end
		local plaque = MapUtil.Part({
			Name = rarity.Id .. "Look",
			Parent = museum,
			Size = Vector3.new(3, 0.2, 1.2),
			CFrame = musCF * CFrame.new(x, 2.6, z + 1.8),
			Color = Color3.fromRGB(50, 45, 40),
			CanCollide = false,
		})
		MapUtil.Label(
			plaque,
			(rarity.Look or rarity.DisplayName) .. " | " .. (rarity.Source or ""),
			Color3.fromRGB(220, 210, 190),
			2.5,
			18
		)
	end

	-- Progress wall (live-updated by CollectionService)
	local progressWall = MapUtil.Part({
		Name = "ProgressWall",
		Parent = museum,
		Size = Vector3.new(30, 8, 0.6),
		CFrame = musCF * CFrame.new(0, 6, -22),
		Color = Color3.fromRGB(40, 35, 50),
		CanCollide = true,
	})
	MapUtil.Label(progressWall, "COLLECTION — 15 ranks · 60 creatures", GameInfo.Theme.Gold, 5, 36)
	for i, rarity in GameInfo.Rarities do
		if i <= 8 then
			MapUtil.Part({
				Name = "ProgressBar_" .. rarity.Id,
				Parent = museum,
				Size = Vector3.new(3.2, 1.0, 0.5),
				CFrame = musCF * CFrame.new(-14 + (i - 1) * 4, 3.2, -21.5),
				Color = rarity.Color,
				Material = Enum.Material.Neon,
				CanCollide = false,
				Transparency = 0.55,
			})
		end
	end

	local museumPad = MapUtil.Part({
		Name = "MuseumPad",
		Parent = interactive,
		Size = Vector3.new(14, 1, 10),
		CFrame = CFrame.new(-85, 1.8, 0),
		Color = GameInfo.Theme.Gold,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	museumPad:SetAttribute("Interact", "Collection")
	MapUtil.Label(museumPad, "VIEW COLLECTION", GameInfo.Theme.Gold, 3, 36)
	MapUtil.Prompt(museumPad, "OpenMuseumPrompt", "View Collection", "Museum", 18)

	----------------------------------------------------------------
	-- SOUTH: Night Market (0, 0, 115)
	----------------------------------------------------------------
	local nmCF = CFrame.new(0, 1, 115) * CFrame.Angles(0, math.pi, 0)
	local nightMarket = shell(buildings, "NightMarket", nmCF, Vector3.new(70, 14, 60), Color3.fromRGB(45, 20, 55), GameInfo.Theme.Magenta, Color3.fromRGB(30, 10, 40))
	MapUtil.Label(nightMarket:FindFirstChild("RoofPeak") :: BasePart, "NIGHT MARKET", GameInfo.Theme.Magenta, 4, 48)

	-- Neon symbols
	for i = 1, 5 do
		MapUtil.Part({
			Name = "Symbol",
			Parent = nightMarket,
			Size = Vector3.new(3, 3, 0.4),
			CFrame = nmCF * CFrame.new(-20 + i * 8, 10, 30),
			Color = if i % 2 == 0 then GameInfo.Theme.Magenta else Color3.fromRGB(255, 80, 80),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Vendor stalls with physical merchandise
	local stallLabels = { "MYSTERY", "TOOLS", "BUFFS", "DEALS" }
	for i = 1, 4 do
		local stall = MapUtil.Part({
			Name = "Stall",
			Parent = nightMarket,
			Size = Vector3.new(10, 4, 6),
			CFrame = nmCF * CFrame.new(-24 + (i - 1) * 14, 3, -8),
			Color = Color3.fromRGB(60, 25, 50),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "StallAwning",
			Parent = nightMarket,
			Size = Vector3.new(11, 0.4, 7),
			CFrame = nmCF * CFrame.new(-24 + (i - 1) * 14, 5.5, -8),
			Color = GameInfo.Theme.Magenta,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.3,
		})
		MapUtil.Label(stall, stallLabels[i], GameInfo.Theme.Magenta, 4, 28)
		-- Display goods on counter
		if i == 1 then
			MapUtil.EggShape(nightMarket, nmCF * CFrame.new(-24 + (i - 1) * 14, 5.5, -8), 0.9, Color3.fromRGB(200, 100, 255))
		elseif i == 2 then
			MapUtil.Part({
				Name = "ToolDisplay",
				Parent = nightMarket,
				Size = Vector3.new(4, 0.6, 1.2),
				CFrame = nmCF * CFrame.new(-24 + (i - 1) * 14, 5.3, -8),
				Color = Color3.fromRGB(120, 120, 140),
				Material = Enum.Material.Metal,
				CanCollide = false,
			})
		elseif i == 3 then
			MapUtil.Part({
				Name = "BuffVial",
				Parent = nightMarket,
				Size = Vector3.new(1.2, 2.5, 1.2),
				CFrame = nmCF * CFrame.new(-24 + (i - 1) * 14, 6, -8),
				Color = Color3.fromRGB(80, 255, 160),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		else
			MapUtil.Part({
				Name = "DealCrate",
				Parent = nightMarket,
				Size = Vector3.new(3, 2, 3),
				CFrame = nmCF * CFrame.new(-24 + (i - 1) * 14, 5.5, -8),
				Color = Color3.fromRGB(255, 180, 60),
				CanCollide = false,
			})
		end
	end

	-- Metal shutter doors (suspicious entrance look)
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "MetalDoor",
			Parent = nightMarket,
			Size = Vector3.new(5, 10, 0.8),
			CFrame = nmCF * CFrame.new(side * 8, 6, 29),
			Color = Color3.fromRGB(40, 40, 50),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
	end
	MapUtil.Part({
		Name = "MetalDoorFrame",
		Parent = nightMarket,
		Size = Vector3.new(14, 2, 1),
		CFrame = nmCF * CFrame.new(0, 12, 29),
		Color = GameInfo.Theme.Magenta,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})

	npc(nightMarket, "ShadowVendor", nmCF * CFrame.new(0, 1, -16), Color3.fromRGB(90, 30, 70), "Vex — Night Dealer")

	-- Hidden entrance hatch to sewers
	local hatch = MapUtil.Part({
		Name = "SewerHatch_NightMarket",
		Parent = nightMarket,
		Size = Vector3.new(6, 0.5, 6),
		CFrame = nmCF * CFrame.new(24, 1.3, 16),
		Color = Color3.fromRGB(30, 30, 35),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	hatch:SetAttribute("SewerEntrance", true)
	MapUtil.Label(hatch, "SEWER ACCESS", Color3.fromRGB(150, 150, 160), 2, 24)

	-- Underground tease room
	MapUtil.Part({
		Name = "UnderRoom",
		Parent = nightMarket,
		Size = Vector3.new(20, 8, 16),
		CFrame = nmCF * CFrame.new(0, -5, 10),
		Color = Color3.fromRGB(25, 15, 35),
		CanCollide = true,
	})

	local bmPad = MapUtil.Part({
		Name = "BlackMarketPad",
		Parent = interactive,
		Size = Vector3.new(16, 1, 12),
		CFrame = CFrame.new(0, 1.8, 85),
		Color = Color3.fromRGB(100, 20, 60),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	bmPad:SetAttribute("Interact", "BlackMarket")
	bmPad:SetAttribute("NightOnly", true)
	MapUtil.Label(bmPad, "BLACK MARKET — NIGHT ONLY", GameInfo.Theme.Magenta, 4, 40)
	MapUtil.Prompt(bmPad, "OpenBlackMarketPrompt", "Browse", "Night Market", 18)

	-- Rebirth shrine near night market south edge
	local shrine = Instance.new("Model")
	shrine.Name = "RebirthShrine"
	shrine.Parent = buildings
	MapUtil.Part({
		Name = "ShrineBase",
		Parent = shrine,
		Size = Vector3.new(22, 2, 22),
		CFrame = CFrame.new(0, 1.5, 160),
		Color = Color3.fromRGB(25, 15, 45),
		Material = Enum.Material.Obsidian,
		CanCollide = true,
	})
	local portal = MapUtil.Part({
		Name = "RebirthPortal",
		Parent = shrine,
		Size = Vector3.new(10, 14, 1.5),
		CFrame = CFrame.new(0, 10, 160),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.ForceField,
		CanCollide = false,
	})
	MapUtil.Light(portal, GameInfo.Theme.Magenta, 3, 30)
	MapUtil.Label(portal, "REBIRTH SHRINE", GameInfo.Theme.Magenta, 9, 44)
	local rebirthPad = MapUtil.Part({
		Name = "RebirthPad",
		Parent = interactive,
		Size = Vector3.new(12, 1, 12),
		CFrame = CFrame.new(0, 2.8, 152),
		Color = GameInfo.Theme.Purple,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	rebirthPad:SetAttribute("Interact", "Rebirth")
	MapUtil.Prompt(rebirthPad, "OpenRebirthPrompt", "Rebirth", "Go Underground", 16)

	-- Sell pad near plaza SE
	local sellPad = MapUtil.Part({
		Name = "SellPad",
		Parent = interactive,
		Size = Vector3.new(14, 1.2, 10),
		CFrame = CFrame.new(40, 1.8, 40),
		Color = GameInfo.Theme.Toxic,
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(sellPad, "SELL EGGS", GameInfo.Theme.Toxic, 3, 36)
	MapUtil.Prompt(sellPad, "SellPrompt", "Sell All Eggs", "Market Stall", 14)

	-- Direction signs near plaza
	local signs = Instance.new("Folder")
	signs.Name = "DirectionSigns"
	signs.Parent = world
	MapUtil.SignPost(signs, CFrame.new(20, 1, -70), "EGG SHOP →", GameInfo.Theme.Cyan)
	MapUtil.SignPost(signs, CFrame.new(70, 1, 20) * CFrame.Angles(0, math.rad(-90), 0), "MUTATION LAB →", GameInfo.Theme.Purple)
	MapUtil.SignPost(signs, CFrame.new(-70, 1, -20) * CFrame.Angles(0, math.rad(90), 0), "MUSEUM →", GameInfo.Theme.Gold)
	MapUtil.SignPost(signs, CFrame.new(-20, 1, 70) * CFrame.Angles(0, math.pi, 0), "NIGHT MARKET →", GameInfo.Theme.Magenta)

	return buildings, interactive
end

return MapBuildings
