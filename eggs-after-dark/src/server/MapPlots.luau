-- Eight player plots at exact Egg City coordinates.

local MapUtil = require(script.Parent.MapUtil)

local MapPlots = {}

local PLOT_DEFS = {
	{ Id = 1, X = 0, Z = -235 },
	{ Id = 2, X = 166, Z = -166 },
	{ Id = 3, X = 235, Z = 0 },
	{ Id = 4, X = 166, Z = 166 },
	{ Id = 5, X = 0, Z = 235 },
	{ Id = 6, X = -166, Z = 166 },
	{ Id = 7, X = -235, Z = 0 },
	{ Id = 8, X = -166, Z = -166 },
}

local WOOD = Color3.fromRGB(120, 85, 50)
local GRASS = Color3.fromRGB(75, 150, 85)
local CREAM = Color3.fromRGB(245, 230, 200)
local CYAN = Color3.fromRGB(80, 220, 255)
local GOLD = Color3.fromRGB(255, 200, 70)

local function facingCenter(x: number, z: number): CFrame
	local pos = Vector3.new(x, 0, z)
	local look = Vector3.new(0, 0, 0)
	return CFrame.lookAt(pos, look)
end

local function buildHouse(plot: Folder, origin: CFrame)
	local house = Instance.new("Model")
	house.Name = "StarterHouse"
	house.Parent = plot
	-- Place house toward back of plot (away from city)
	local cf = origin * CFrame.new(0, 1, -32)

	MapUtil.Part({
		Name = "Floor",
		Parent = house,
		Size = Vector3.new(25, 1, 25),
		CFrame = cf,
		Color = Color3.fromRGB(90, 70, 50),
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	local wallH = 10
	local y = cf * CFrame.new(0, wallH / 2 + 0.5, 0)
	MapUtil.Part({
		Name = "WallBack",
		Parent = house,
		Size = Vector3.new(25, wallH, 1),
		CFrame = y * CFrame.new(0, 0, -12),
		Color = CREAM,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallL",
		Parent = house,
		Size = Vector3.new(1, wallH, 25),
		CFrame = y * CFrame.new(-12, 0, 0),
		Color = CREAM,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallR",
		Parent = house,
		Size = Vector3.new(1, wallH, 25),
		CFrame = y * CFrame.new(12, 0, 0),
		Color = CREAM,
		CanCollide = true,
	})
	-- Front with door
	MapUtil.Part({
		Name = "WallFrontL",
		Parent = house,
		Size = Vector3.new(9, wallH, 1),
		CFrame = y * CFrame.new(-8, 0, 12),
		Color = CREAM,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "WallFrontR",
		Parent = house,
		Size = Vector3.new(9, wallH, 1),
		CFrame = y * CFrame.new(8, 0, 12),
		Color = CREAM,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "DoorLintel",
		Parent = house,
		Size = Vector3.new(7, 3, 1),
		CFrame = y * CFrame.new(0, 3.5, 12),
		Color = WOOD,
		CanCollide = true,
	})
	-- Windows
	for _, x in { -8, 8 } do
		local win = MapUtil.Part({
			Name = "Window",
			Parent = house,
			Size = Vector3.new(3.5, 3.5, 0.4),
			CFrame = y * CFrame.new(x, 1, -11.7),
			Color = Color3.fromRGB(160, 220, 255),
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = false,
		})
		win:SetAttribute("NightLight", true)
		MapUtil.Light(win, Color3.fromRGB(255, 220, 140), 1, 14)
	end
	-- Roof
	MapUtil.Wedge({
		Name = "RoofL",
		Parent = house,
		Size = Vector3.new(25, 6, 14),
		CFrame = cf * CFrame.new(0, wallH + 3, -5) * CFrame.Angles(0, math.rad(90), 0),
		Color = Color3.fromRGB(180, 70, 70),
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	MapUtil.Wedge({
		Name = "RoofR",
		Parent = house,
		Size = Vector3.new(25, 6, 14),
		CFrame = cf * CFrame.new(0, wallH + 3, 5) * CFrame.Angles(0, math.rad(-90), 0),
		Color = Color3.fromRGB(180, 70, 70),
		Material = Enum.Material.Slate,
		CanCollide = true,
	})
	-- Chimney + smoke
	local chimney = MapUtil.Part({
		Name = "Chimney",
		Parent = house,
		Size = Vector3.new(3, 8, 3),
		CFrame = cf * CFrame.new(8, wallH + 6, -4),
		Color = Color3.fromRGB(90, 90, 100),
		CanCollide = true,
	})
	local att = Instance.new("Attachment")
	att.Parent = chimney
	local smoke = Instance.new("ParticleEmitter")
	smoke.Rate = 4
	smoke.Lifetime = NumberRange.new(2, 3)
	smoke.Speed = NumberRange.new(1, 2)
	smoke.Size = NumberSequence.new(0.5, 2)
	smoke.Color = ColorSequence.new(Color3.fromRGB(180, 180, 190))
	smoke.Transparency = NumberSequence.new(0.4, 1)
	smoke.Parent = att

	-- Interior furniture
	MapUtil.Part({
		Name = "Bed",
		Parent = house,
		Size = Vector3.new(6, 1.5, 4),
		CFrame = cf * CFrame.new(-6, 1.5, -6),
		Color = Color3.fromRGB(100, 140, 200),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "Table",
		Parent = house,
		Size = Vector3.new(5, 2, 3),
		CFrame = cf * CFrame.new(5, 2, 4),
		Color = WOOD,
		CanCollide = true,
	})
	MapUtil.EggShape(house, cf * CFrame.new(0, 3, 0), 0.9, Color3.fromRGB(255, 230, 180), GOLD)
	local lamp = MapUtil.Part({
		Name = "HouseLamp",
		Parent = house,
		Size = Vector3.new(1.5, 1.5, 1.5),
		CFrame = cf * CFrame.new(0, 8, 0),
		Color = Color3.fromRGB(255, 230, 150),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	lamp:SetAttribute("NightLight", true)
	MapUtil.Light(lamp, Color3.fromRGB(255, 220, 140), 1.5, 20)
end

local function buildPedestalMarkers(plot: Folder, nestPad: BasePart)
	-- Visual markers only; EggService places real pedestals with eggs
	local origin = nestPad.CFrame
	local cols = 4
	local maxSlots = 12
	for i = 0, maxSlots - 1 do
		local row = math.floor(i / cols)
		local col = i % cols
		local offset = Vector3.new((col - 1.5) * 5, 0.15, (row - 1) * 5)
		local ring = MapUtil.Part({
			Name = "SlotRing" .. (i + 1),
			Parent = plot,
			Size = Vector3.new(3.2, 0.25, 3.2),
			CFrame = origin * CFrame.new(offset),
			Color = CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.45,
		})
		MapUtil.Label(ring, tostring(i + 1), Color3.fromRGB(200, 230, 255), 0.5, 20)
	end
end

function MapPlots.Build(world: Folder, roads: Folder?)
	local plotsFolder = Instance.new("Folder")
	plotsFolder.Name = "Plots"
	plotsFolder.Parent = world

	for _, def in PLOT_DEFS do
		local origin = facingCenter(def.X, def.Z)
		-- lookAt makes -Z face the target in Roblox... CFrame.lookAt(pos, look) means LookVector points toward look.
		-- Entrance should be on the plaza-facing side (forward / +LookVector toward center? LookVector points TO center).
		-- NestPad in front half toward plaza; house in back.

		local plot = Instance.new("Folder")
		plot.Name = "Plot" .. def.Id
		plot.Parent = plotsFolder

		-- Ground
		MapUtil.Part({
			Name = "PlotGround",
			Parent = plot,
			Size = Vector3.new(100, 1.2, 110),
			CFrame = origin * CFrame.new(0, 0.4, 0),
			Color = GRASS,
			Material = Enum.Material.Grass,
			CanCollide = true,
		})

		-- Fence (gap on plaza side)
		local halfW, halfD = 50, 55
		-- Back, left, right solid; front with gate gap
		MapUtil.Part({
			Name = "FenceBack",
			Parent = plot,
			Size = Vector3.new(100, 4, 0.8),
			CFrame = origin * CFrame.new(0, 2.5, -halfD),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "FenceL",
			Parent = plot,
			Size = Vector3.new(0.8, 4, 110),
			CFrame = origin * CFrame.new(-halfW, 2.5, 0),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "FenceR",
			Parent = plot,
			Size = Vector3.new(0.8, 4, 110),
			CFrame = origin * CFrame.new(halfW, 2.5, 0),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		-- Front fence with gate opening (toward plaza = +LookVector = local +Z? 
		-- In lookAt, LookVector is -Z of the CFrame in local... Actually LookVector is the -Z axis direction.
		-- Local +Z is opposite LookVector (away from center). Local -Z is toward center? 
		-- CFrame.lookAt: the -Z axis points at the lookAt target. So local -Z = toward plaza.
		-- Entrance/gate should be at local -Z (front toward city).
		MapUtil.Part({
			Name = "FenceFrontL",
			Parent = plot,
			Size = Vector3.new(38, 4, 0.8),
			CFrame = origin * CFrame.new(-31, 2.5, halfD), -- wait halfD is +Z = away from city
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		-- Fix: plaza is at local -Z, so gate at -halfD
		plot:FindFirstChild("FenceFrontL"):Destroy()
		MapUtil.Part({
			Name = "FenceFrontL",
			Parent = plot,
			Size = Vector3.new(38, 4, 0.8),
			CFrame = origin * CFrame.new(-31, 2.5, -halfD),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "FenceFrontR",
			Parent = plot,
			Size = Vector3.new(38, 4, 0.8),
			CFrame = origin * CFrame.new(31, 2.5, -halfD),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		-- Move FenceBack to +Z (away from city)
		local oldBack = plot:FindFirstChild("FenceBack")
		if oldBack then
			oldBack:Destroy()
		end
		MapUtil.Part({
			Name = "FenceBack",
			Parent = plot,
			Size = Vector3.new(100, 4, 0.8),
			CFrame = origin * CFrame.new(0, 2.5, halfD),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})

		-- Gate arch toward plaza
		MapUtil.Part({
			Name = "GatePostL",
			Parent = plot,
			Size = Vector3.new(1.5, 8, 1.5),
			CFrame = origin * CFrame.new(-8, 4.5, -halfD),
			Color = WOOD,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "GatePostR",
			Parent = plot,
			Size = Vector3.new(1.5, 8, 1.5),
			CFrame = origin * CFrame.new(8, 4.5, -halfD),
			Color = WOOD,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "GateArch",
			Parent = plot,
			Size = Vector3.new(18, 1.5, 1.5),
			CFrame = origin * CFrame.new(0, 9, -halfD),
			Color = GOLD,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})

		-- Path from gate to nest
		MapUtil.Part({
			Name = "PlotPath",
			Parent = plot,
			Size = Vector3.new(10, 0.4, 40),
			CFrame = origin * CFrame.new(0, 1.0, -30),
			Color = Color3.fromRGB(160, 140, 110),
			Material = Enum.Material.Cobblestone,
			CanCollide = true,
		})

		-- Path from ring road to gate
		if roads then
			local gateWorld = (origin * CFrame.new(0, 1, -halfD - 8)).Position
			local midPoint = Vector3.new(def.X, 1, def.Z) * 0.55
			midPoint = Vector3.new(midPoint.X, 1, midPoint.Z)
			local look = CFrame.lookAt(midPoint, gateWorld)
			MapUtil.Part({
				Name = "ApproachPath",
				Parent = roads,
				Size = Vector3.new(10, 0.5, 55),
				CFrame = look,
				Color = Color3.fromRGB(70, 70, 80),
				Material = Enum.Material.Asphalt,
				CanCollide = true,
			})
		end

		-- NestPad — egg placement origin (EggService uses this)
		local nestPad = MapUtil.Part({
			Name = "NestPad",
			Parent = plot,
			Size = Vector3.new(36, 1.2, 28),
			CFrame = origin * CFrame.new(0, 1.2, -8),
			Color = Color3.fromRGB(50, 45, 70),
			Material = Enum.Material.Slate,
			CanCollide = true,
		})
		nestPad:SetAttribute("PlotIndex", def.Id)

		MapUtil.Part({
			Name = "StrawNest",
			Parent = plot,
			Size = Vector3.new(14, 1, 14),
			CFrame = origin * CFrame.new(0, 2.0, -8),
			Color = Color3.fromRGB(150, 110, 55),
			Material = Enum.Material.Grass,
			CanCollide = false,
		})

		buildPedestalMarkers(plot, nestPad)

		-- Incubator
		local inc = MapUtil.Part({
			Name = "Incubator",
			Parent = plot,
			Size = Vector3.new(6, 7, 6),
			CFrame = origin * CFrame.new(-28, 4.5, -8),
			Color = Color3.fromRGB(40, 60, 80),
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = true,
		})
		MapUtil.Light(inc, CYAN, 1.2, 12)
		MapUtil.Label(inc, "INCUBATOR", CYAN, 5, 28)

		-- Cash collection
		local cash = MapUtil.Part({
			Name = "CashCollector",
			Parent = plot,
			Size = Vector3.new(6, 5, 6),
			CFrame = origin * CFrame.new(28, 3.5, -8),
			Color = Color3.fromRGB(40, 120, 70),
			Material = Enum.Material.Metal,
			CanCollide = true,
		})
		MapUtil.Label(cash, "CASH", Color3.fromRGB(120, 255, 160), 4, 28)

		-- Upgrade station
		local up = MapUtil.Part({
			Name = "UpgradeStation",
			Parent = plot,
			Size = Vector3.new(8, 4, 5),
			CFrame = origin * CFrame.new(28, 3, 10),
			Color = Color3.fromRGB(80, 50, 120),
			CanCollide = true,
		})
		up:SetAttribute("Interact", "Upgrades")
		MapUtil.Label(up, "UPGRADES", Color3.fromRGB(200, 160, 255), 3, 28)
		MapUtil.Prompt(up, "UpgradePrompt", "Upgrade Nest", "Station", 12)

		-- Storage shed
		MapUtil.Part({
			Name = "Storage",
			Parent = plot,
			Size = Vector3.new(10, 7, 8),
			CFrame = origin * CFrame.new(-28, 4.5, 15),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "StorageRoof",
			Parent = plot,
			Size = Vector3.new(12, 1, 10),
			CFrame = origin * CFrame.new(-28, 8.5, 15),
			Color = Color3.fromRGB(100, 60, 50),
			CanCollide = true,
		})

		-- Owner sign
		local signPart = MapUtil.Part({
			Name = "OwnerSign",
			Parent = plot,
			Size = Vector3.new(10, 2.5, 0.5),
			CFrame = origin * CFrame.new(0, 7, -halfD + 2),
			Color = Color3.fromRGB(40, 30, 70),
			CanCollide = false,
		})
		MapUtil.Label(signPart, "Empty Nest", Color3.fromRGB(200, 180, 255), 2, 36)

		-- Plants + lights
		for i = 1, 6 do
			local a = (i / 6) * math.pi * 2
			MapUtil.Tree(plot, origin * CFrame.new(math.cos(a) * 38, 1, math.sin(a) * 40), 8 + i % 3)
		end
		MapUtil.StreetLamp(plot, origin * CFrame.new(-20, 1, -40), false)
		MapUtil.StreetLamp(plot, origin * CFrame.new(20, 1, -40), false)

		buildHouse(plot, origin)

		-- Security mount
		MapUtil.Part({
			Name = "SecurityMount",
			Parent = plot,
			Size = Vector3.new(2, 0.5, 2),
			CFrame = origin * CFrame.new(15, 2, -20),
			Color = Color3.fromRGB(60, 60, 80),
			CanCollide = false,
			Transparency = 0.5,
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
		spawn.CFrame = origin * CFrame.new(0, 2.5, -42)
		spawn.Color = Color3.fromRGB(70, 70, 100)
		spawn.Transparency = 0.35
		spawn.Parent = plot

		-- Progression hooks (visual tiers applied later by systems)
		plot:SetAttribute("PlotTier", 1)
		plot:SetAttribute("PlotIndex", def.Id)
	end

	return plotsFolder
end

return MapPlots
