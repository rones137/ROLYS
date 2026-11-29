-- Emerald Gardens, Harbor, Crystal Caverns, Event Arena.

local MapUtil = require(script.Parent.MapUtil)

local MapDistricts = {}

local WOOD = Color3.fromRGB(110, 75, 45)
local GRASS = Color3.fromRGB(55, 140, 75)
local SAND = Color3.fromRGB(230, 210, 150)
local ROCK = Color3.fromRGB(90, 90, 100)
local CYAN = Color3.fromRGB(80, 220, 255)
local PURPLE = Color3.fromRGB(160, 90, 255)
local GOLD = Color3.fromRGB(255, 200, 70)
local ORANGE = Color3.fromRGB(255, 140, 50)

function MapDistricts.BuildEmeraldGardens(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "EmeraldGardens"
	folder.Parent = world

	local cx, cz = -450, -350

	MapUtil.Part({
		Name = "GardenFloor",
		Parent = folder,
		Size = Vector3.new(180, 1.5, 180),
		CFrame = CFrame.new(cx, 0.5, cz),
		Color = GRASS,
		Material = Enum.Material.Grass,
		CanCollide = true,
	})

	-- Curved path
	for i = 1, 20 do
		local t = (i - 1) / 19
		local a = t * math.pi * 1.2 - 0.4
		local r = 20 + t * 50
		MapUtil.Part({
			Name = "Path",
			Parent = folder,
			Size = Vector3.new(8, 0.4, 10),
			CFrame = CFrame.new(cx + math.cos(a) * r, 1.1, cz + math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end

	-- Trees of varying size (walkable gaps)
	for i = 1, 40 do
		local a = (i / 40) * math.pi * 2
		local r = 30 + (i % 7) * 12
		if i % 5 ~= 0 then
			MapUtil.Tree(folder, CFrame.new(cx + math.cos(a) * r, 1, cz + math.sin(a) * r), 8 + (i % 6) * 2)
		end
	end

	-- Hide bushes + rocks + elevation mounds
	for i = 1, 16 do
		local a = (i / 16) * math.pi * 2 + 0.2
		local bush = MapUtil.Part({
			Name = "HideBush",
			Parent = folder,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(7, 5, 7),
			CFrame = CFrame.new(cx + math.cos(a) * 55, 2.8, cz + math.sin(a) * 55),
			Color = Color3.fromRGB(40, 120, 60),
			Material = Enum.Material.Grass,
			CanCollide = false,
			Transparency = 0.15,
		})
		bush:SetAttribute("HideSpot", true)
		MapUtil.Part({
			Name = "Rock",
			Parent = folder,
			Size = Vector3.new(4 + i % 3, 3, 4),
			CFrame = CFrame.new(cx + math.cos(a + 0.5) * 70, 2, cz + math.sin(a + 0.5) * 70),
			Color = ROCK,
			Material = Enum.Material.Rock,
			CanCollide = true,
		})
		if i % 3 == 0 then
			MapUtil.Part({
				Name = "HillMound",
				Parent = folder,
				Size = Vector3.new(18, 4, 18),
				CFrame = CFrame.new(cx + math.cos(a) * 75, 1.5, cz + math.sin(a) * 75),
				Color = Color3.fromRGB(60, 140, 75),
				Material = Enum.Material.Grass,
				CanCollide = true,
			})
		end
	end

	-- Pond + bridge
	MapUtil.Part({
		Name = "Pond",
		Parent = folder,
		Size = Vector3.new(28, 1, 20),
		CFrame = CFrame.new(cx + 20, 0.8, cz + 10),
		Color = Color3.fromRGB(40, 130, 180),
		Material = Enum.Material.Glass,
		Transparency = 0.35,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "Bridge",
		Parent = folder,
		Size = Vector3.new(6, 0.6, 24),
		CFrame = CFrame.new(cx + 20, 1.5, cz + 10),
		Color = WOOD,
		Material = Enum.Material.Wood,
		CanCollide = true,
	})

	-- Picnic area (table + benches + flower ring)
	MapUtil.Part({
		Name = "PicnicTable",
		Parent = folder,
		Size = Vector3.new(8, 2, 4),
		CFrame = CFrame.new(cx - 40, 2, cz + 30),
		Color = WOOD,
		CanCollide = true,
	})
	for _, ox in { -5, 5 } do
		MapUtil.Part({
			Name = "PicnicBench",
			Parent = folder,
			Size = Vector3.new(7, 1.2, 2),
			CFrame = CFrame.new(cx - 40 + ox, 1.5, cz + 30),
			Color = WOOD,
			CanCollide = true,
		})
	end
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2
		MapUtil.Part({
			Name = "FlowerBed",
			Parent = folder,
			Size = Vector3.new(4, 0.7, 4),
			CFrame = CFrame.new(cx - 40 + math.cos(a) * 14, 1.2, cz + 30 + math.sin(a) * 14),
			Color = Color3.fromRGB(50, 130, 70),
			Material = Enum.Material.Grass,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "Flowers",
			Parent = folder,
			Size = Vector3.new(3, 0.5, 3),
			CFrame = CFrame.new(cx - 40 + math.cos(a) * 14, 1.7, cz + 30 + math.sin(a) * 14),
			Color = if i % 2 == 0 then Color3.fromRGB(255, 140, 180) else Color3.fromRGB(255, 200, 80),
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.4,
		})
	end

	-- Giant tree + secret room (trunk visual; hollow core so doorway works)
	local giant = MapUtil.Part({
		Name = "GiantTrunk",
		Parent = folder,
		Size = Vector3.new(16, 40, 16),
		CFrame = CFrame.new(cx - 50, 21, cz - 40),
		Color = Color3.fromRGB(90, 55, 30),
		Material = Enum.Material.Wood,
		CanCollide = false,
		Transparency = 0.05,
	})
	-- Outer bark ring (collidable walls with south doorway gap)
	for i = 1, 7 do
		local a = (i / 8) * math.pi * 2 -- skip south sector for door
		MapUtil.Part({
			Name = "TrunkBark",
			Parent = folder,
			Size = Vector3.new(4, 12, 3),
			CFrame = CFrame.new(cx - 50 + math.cos(a) * 7, 6, cz - 40 + math.sin(a) * 7) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(80, 50, 25),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end
	MapUtil.Part({
		Name = "TrunkFloor",
		Parent = folder,
		Size = Vector3.new(12, 1, 12),
		CFrame = CFrame.new(cx - 50, 0.8, cz - 40),
		Color = Color3.fromRGB(70, 45, 25),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "GiantCanopy",
		Parent = folder,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(40, 40, 40),
		CFrame = CFrame.new(cx - 50, 48, cz - 40),
		Color = Color3.fromRGB(40, 130, 70),
		Material = Enum.Material.Grass,
		CanCollide = false,
	})
	-- Hollow secret with real doorway into the trunk
	MapUtil.Part({
		Name = "TrunkDoorway",
		Parent = folder,
		Size = Vector3.new(5, 7, 4),
		CFrame = CFrame.new(cx - 50, 4.5, cz - 32),
		Color = Color3.fromRGB(40, 25, 15),
		CanCollide = false,
		Transparency = 0.4,
	})
	MapUtil.Part({
		Name = "SecretRoom",
		Parent = folder,
		Size = Vector3.new(10, 8, 10),
		CFrame = CFrame.new(cx - 50, 5, cz - 40),
		Color = Color3.fromRGB(60, 40, 25),
		CanCollide = false,
		Transparency = 0.35,
	})
	local secretEgg = MapUtil.EggShape(folder, CFrame.new(cx - 50, 4, cz - 40), 1.5, GOLD, Color3.fromRGB(255, 240, 180))
	secretEgg.Name = "HiddenEgg_GiantTree"
	MapUtil.Label(giant, "ANCIENT NEST TREE — hollow?", Color3.fromRGB(180, 255, 180), 22, 36)
	MapUtil.ClueTrail(folder, {
		Vector3.new(cx - 40, 1.3, cz - 30),
		Vector3.new(cx - 48, 1.3, cz - 34),
		Vector3.new(cx - 50, 1.3, cz - 38),
	}, GOLD, "inside")

	-- Small cave (hollow — walkable floors/walls)
	MapUtil.Part({
		Name = "CaveMouthShell",
		Parent = folder,
		Size = Vector3.new(12, 8, 10),
		CFrame = CFrame.new(cx + 60, 4, cz - 50),
		Color = ROCK,
		Material = Enum.Material.Rock,
		CanCollide = false,
		Transparency = 0.2,
	})
	MapUtil.Part({
		Name = "CaveMouthFloor",
		Parent = folder,
		Size = Vector3.new(10, 1, 10),
		CFrame = CFrame.new(cx + 60, 0.5, cz - 50),
		Color = ROCK,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "CaveInteriorShell",
		Parent = folder,
		Size = Vector3.new(16, 8, 20),
		CFrame = CFrame.new(cx + 60, 4, cz - 65),
		Color = Color3.fromRGB(50, 50, 55),
		CanCollide = false,
		Transparency = 0.2,
	})
	MapUtil.Part({
		Name = "CaveInteriorFloor",
		Parent = folder,
		Size = Vector3.new(14, 1, 18),
		CFrame = CFrame.new(cx + 60, 0.5, cz - 65),
		Color = Color3.fromRGB(45, 45, 50),
		CanCollide = true,
	})
	MapUtil.EggShape(folder, CFrame.new(cx + 60, 3, cz - 70), 1.2, PURPLE).Name = "HiddenEgg_Cave"

	-- Fireflies anchor
	local ff = MapUtil.Part({
		Name = "FireflyAnchor",
		Parent = folder,
		Size = Vector3.new(1, 1, 1),
		CFrame = CFrame.new(cx, 6, cz),
		Transparency = 1,
		CanCollide = false,
	})
	local att = Instance.new("Attachment")
	att.Parent = ff
	local pe = Instance.new("ParticleEmitter")
	pe.Name = "Fireflies"
	pe.Enabled = false
	pe.Rate = 12
	pe.Lifetime = NumberRange.new(2, 4)
	pe.Speed = NumberRange.new(0.4, 1.2)
	pe.Size = NumberSequence.new(0.15, 0)
	pe.Color = ColorSequence.new(GOLD)
	pe.LightEmission = 1
	pe.Parent = att

	MapUtil.SignPost(folder, CFrame.new(cx + 80, 1, cz + 80), "EMERALD GARDENS", Color3.fromRGB(80, 220, 120))
	return folder
end

function MapDistricts.BuildHarbor(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "Harbor"
	folder.Parent = world

	local cx, cz = 450, 350

	MapUtil.Part({
		Name = "Beach",
		Parent = folder,
		Size = Vector3.new(160, 1.2, 80),
		CFrame = CFrame.new(cx, 0.4, cz),
		Color = SAND,
		Material = Enum.Material.Sand,
		CanCollide = true,
	})

	-- Docks
	for i = 1, 3 do
		MapUtil.Part({
			Name = "Dock",
			Parent = folder,
			Size = Vector3.new(12, 1.2, 50),
			CFrame = CFrame.new(cx - 40 + i * 30, 1.2, cz + 50),
			Color = WOOD,
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		-- Boat
		MapUtil.Part({
			Name = "Boat",
			Parent = folder,
			Size = Vector3.new(8, 3, 16),
			CFrame = CFrame.new(cx - 40 + i * 30, 1.5, cz + 80),
			Color = Color3.fromRGB(140, 80, 50),
			CanCollide = false,
		})
	end

	-- Lighthouse
	local lh = MapUtil.Part({
		Name = "Lighthouse",
		Parent = folder,
		Size = Vector3.new(12, 50, 12),
		CFrame = CFrame.new(cx + 50, 26, cz + 20),
		Color = Color3.fromRGB(230, 230, 240),
		Material = Enum.Material.Concrete,
		CanCollide = true,
	})
	local lamp = MapUtil.Part({
		Name = "LighthouseLamp",
		Parent = folder,
		Size = Vector3.new(10, 6, 10),
		CFrame = CFrame.new(cx + 50, 54, cz + 20),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	lamp:SetAttribute("NightLight", true)
	MapUtil.Light(lamp, GOLD, 4, 60)
	MapUtil.Label(lh, "LIGHTHOUSE", GOLD, 28, 40)

	-- Hidden vault under lighthouse (hollow + ladder down)
	MapUtil.Part({
		Name = "LighthouseVaultShell",
		Parent = folder,
		Size = Vector3.new(8, 6, 8),
		CFrame = CFrame.new(cx + 50, -2, cz + 20),
		Color = Color3.fromRGB(40, 40, 50),
		CanCollide = false,
		Transparency = 0.2,
	})
	MapUtil.Part({
		Name = "LighthouseVault",
		Parent = folder,
		Size = Vector3.new(7, 1, 7),
		CFrame = CFrame.new(cx + 50, -4.5, cz + 20),
		Color = Color3.fromRGB(35, 35, 45),
		CanCollide = true,
	})
	for step = 1, 6 do
		MapUtil.Part({
			Name = "VaultLadder",
			Parent = folder,
			Size = Vector3.new(2.5, 0.4, 1.2),
			CFrame = CFrame.new(cx + 50, 1 - step * 1.2, cz + 26 - step * 0.5),
			Color = Color3.fromRGB(90, 90, 100),
			CanCollide = true,
		})
	end
	MapUtil.EggShape(folder, CFrame.new(cx + 50, -3, cz + 20), 1.4, CYAN).Name = "HiddenEgg_Lighthouse"

	-- Crates / barrels / fishing platform
	for i = 1, 8 do
		MapUtil.Part({
			Name = "Crate",
			Parent = folder,
			Size = Vector3.new(3, 3, 3),
			CFrame = CFrame.new(cx - 20 + i * 5, 2.2, cz + 10),
			Color = WOOD,
			CanCollide = true,
		})
	end
	for i = 1, 5 do
		MapUtil.Part({
			Name = "Barrel",
			Parent = folder,
			Size = Vector3.new(2.5, 3.5, 2.5),
			CFrame = CFrame.new(cx + 10 + i * 4, 2.5, cz + 25),
			Color = Color3.fromRGB(100, 60, 40),
			CanCollide = true,
		})
	end
	-- Rope lines along docks
	for i = 1, 3 do
		MapUtil.Part({
			Name = "Rope",
			Parent = folder,
			Size = Vector3.new(0.4, 0.4, 40),
			CFrame = CFrame.new(cx - 40 + i * 30, 3.5, cz + 55),
			Color = Color3.fromRGB(160, 130, 80),
			Material = Enum.Material.Fabric,
			CanCollide = false,
		})
	end
	-- Coastal shack
	MapUtil.Part({
		Name = "HarborShack",
		Parent = folder,
		Size = Vector3.new(18, 10, 14),
		CFrame = CFrame.new(cx - 10, 6, cz + 5),
		Color = Color3.fromRGB(160, 120, 80),
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "HarborShackRoof",
		Parent = folder,
		Size = Vector3.new(20, 1.5, 16),
		CFrame = CFrame.new(cx - 10, 12, cz + 5),
		Color = Color3.fromRGB(100, 60, 50),
		CanCollide = true,
	})
	MapUtil.Label(folder:FindFirstChild("HarborShack") :: BasePart, "DOCK OFFICE", WOOD, 6, 28)

	MapUtil.Part({
		Name = "FishingPlatform",
		Parent = folder,
		Size = Vector3.new(20, 1, 20),
		CFrame = CFrame.new(cx - 50, 1.5, cz + 70),
		Color = WOOD,
		CanCollide = true,
	})

	-- Coastal hut
	MapUtil.Part({
		Name = "HarborHut",
		Parent = folder,
		Size = Vector3.new(18, 10, 14),
		CFrame = CFrame.new(cx - 40, 6, cz),
		Color = Color3.fromRGB(160, 120, 80),
		CanCollide = true,
	})

	-- Path toward city
	MapUtil.Part({
		Name = "HarborRoad",
		Parent = folder,
		Size = Vector3.new(14, 0.5, 120),
		CFrame = CFrame.new(cx - 80, 0.9, cz - 40) * CFrame.Angles(0, math.rad(40), 0),
		Color = Color3.fromRGB(70, 70, 80),
		Material = Enum.Material.Asphalt,
		CanCollide = true,
	})

	MapUtil.SignPost(folder, CFrame.new(cx - 70, 1, cz - 40), "HARBOR DISTRICT", CYAN)
	return folder
end

function MapDistricts.BuildCrystalCaverns(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "CrystalCaverns"
	folder.Parent = world

	local cx, cz = 450, -350

	-- Entrance pavilion (hollow — players walk through glow into caves)
	MapUtil.Part({
		Name = "CaveEntranceArch",
		Parent = folder,
		Size = Vector3.new(22, 2, 4),
		CFrame = CFrame.new(cx, 14, cz + 6),
		Color = ROCK,
		Material = Enum.Material.Rock,
		CanCollide = true,
	})
	for _, side in { -1, 1 } do
		MapUtil.Part({
			Name = "EntrancePillar",
			Parent = folder,
			Size = Vector3.new(4, 14, 4),
			CFrame = CFrame.new(cx + side * 10, 7, cz + 6),
			Color = ROCK,
			Material = Enum.Material.Rock,
			CanCollide = true,
		})
	end
	local entranceGlow = MapUtil.Part({
		Name = "EntranceGlow",
		Parent = folder,
		Size = Vector3.new(14, 12, 2),
		CFrame = CFrame.new(cx, 7, cz + 6),
		Color = PURPLE,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.45,
	})
	MapUtil.Label(entranceGlow, "CRYSTAL CAVERNS", PURPLE, 8, 40)
	MapUtil.Part({
		Name = "EntranceFloor",
		Parent = folder,
		Size = Vector3.new(20, 1, 18),
		CFrame = CFrame.new(cx, 0.5, cz),
		Color = Color3.fromRGB(55, 50, 70),
		CanCollide = true,
	})

	-- Hollow chambers (shell visual only — floors/walls collide)
	local chambers = {
		{ 0, -20 },
		{ 15, -45 },
		{ -10, -70 },
		{ 20, -95 },
	}
	for i, ch in chambers do
		MapUtil.Part({
			Name = "ChamberShell" .. i,
			Parent = folder,
			Size = Vector3.new(28, 12, 24),
			CFrame = CFrame.new(cx + ch[1], 0, cz + ch[2]),
			Color = Color3.fromRGB(45, 40, 70),
			Material = Enum.Material.Slate,
			CanCollide = false,
			Transparency = 0.25,
		})
		MapUtil.Part({
			Name = "ChamberFloor" .. i,
			Parent = folder,
			Size = Vector3.new(24, 1, 20),
			CFrame = CFrame.new(cx + ch[1], -5, cz + ch[2]),
			Color = Color3.fromRGB(60, 55, 80),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "ChamberCeiling" .. i,
			Parent = folder,
			Size = Vector3.new(24, 1, 20),
			CFrame = CFrame.new(cx + ch[1], 5.5, cz + ch[2]),
			Color = Color3.fromRGB(40, 35, 60),
			CanCollide = true,
		})
		-- Side walls with passage gaps toward next chamber
		MapUtil.Part({
			Name = "ChamberWallL" .. i,
			Parent = folder,
			Size = Vector3.new(1, 10, 20),
			CFrame = CFrame.new(cx + ch[1] - 12, 0, cz + ch[2]),
			Color = Color3.fromRGB(50, 45, 75),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "ChamberWallR" .. i,
			Parent = folder,
			Size = Vector3.new(1, 10, 20),
			CFrame = CFrame.new(cx + ch[1] + 12, 0, cz + ch[2]),
			Color = Color3.fromRGB(50, 45, 75),
			CanCollide = true,
		})
		for c = 1, 4 do
			local crystal = MapUtil.Part({
				Name = "Crystal",
				Parent = folder,
				Size = Vector3.new(2, 6 + c, 2),
				CFrame = CFrame.new(cx + ch[1] + (c - 2.5) * 5, -1, cz + ch[2] + 6)
					* CFrame.Angles(0, 0, math.rad(15)),
				Color = if c % 2 == 0 then PURPLE else CYAN,
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
			MapUtil.Light(crystal, crystal.Color, 1.2, 14)
		end
		-- Connecting ramp to next chamber
		if i < #chambers then
			local nxt = chambers[i + 1]
			MapUtil.SpurRoad(
				folder,
				Vector3.new(cx + ch[1], -4.5, cz + ch[2] - 8),
				Vector3.new(cx + nxt[1], -4.5, cz + nxt[2] + 8),
				8,
				Color3.fromRGB(55, 50, 75)
			)
		end
	end

	-- Underground lake
	MapUtil.Part({
		Name = "CrystalLake",
		Parent = folder,
		Size = Vector3.new(30, 1, 24),
		CFrame = CFrame.new(cx + 20, -4.5, cz - 95),
		Color = CYAN,
		Material = Enum.Material.Glass,
		Transparency = 0.35,
		CanCollide = false,
	})
	MapUtil.Light(folder:FindFirstChild("CrystalLake") :: BasePart, CYAN, 2, 30)

	-- Dead end
	MapUtil.Part({
		Name = "DeadEnd",
		Parent = folder,
		Size = Vector3.new(12, 10, 12),
		CFrame = CFrame.new(cx - 30, 0, cz - 50),
		Color = Color3.fromRGB(35, 30, 45),
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "Treasure",
		Parent = folder,
		Size = Vector3.new(3, 2, 3),
		CFrame = CFrame.new(cx + 20, -3, cz - 100),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.EggShape(folder, CFrame.new(cx + 20, -2, cz - 100), 1.3, PURPLE).Name = "HiddenEgg_Cavern"

	MapUtil.SignPost(folder, CFrame.new(cx - 30, 1, cz + 30), "CRYSTAL CAVERNS", PURPLE)
	return folder
end

function MapDistricts.BuildEventArena(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "EventArena"
	folder.Parent = world

	local cx, cz = -450, 350

	-- Arena floor
	local segs = 24
	for i = 1, segs do
		local a0 = ((i - 1) / segs) * math.pi * 2
		local a1 = (i / segs) * math.pi * 2
		local mid = (a0 + a1) / 2
		local r = 30
		local chord = 2 * r * math.sin((a1 - a0) / 2) + 2
		MapUtil.Part({
			Name = "ArenaFloor",
			Parent = folder,
			Size = Vector3.new(chord, 1.2, 60),
			CFrame = CFrame.new(cx + math.cos(mid) * r, 0.6, cz + math.sin(mid) * r) * CFrame.Angles(0, -mid, 0),
			Color = Color3.fromRGB(50, 40, 55),
			Material = Enum.Material.Basalt,
			CanCollide = true,
		})
	end
	MapUtil.Part({
		Name = "CenterPlatform",
		Parent = folder,
		Size = Vector3.new(24, 1.5, 24),
		CFrame = CFrame.new(cx, 1.2, cz),
		Color = Color3.fromRGB(70, 50, 40),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})

	-- Seating rings
	for ring = 1, 3 do
		local rad = 55 + ring * 8
		for i = 1, 20 do
			local a = (i / 20) * math.pi * 2
			MapUtil.Part({
				Name = "Seat",
				Parent = folder,
				Size = Vector3.new(8, 2 + ring, 4),
				CFrame = CFrame.new(cx + math.cos(a) * rad, 1 + ring, cz + math.sin(a) * rad)
					* CFrame.Angles(0, -a, 0),
				Color = Color3.fromRGB(60, 40, 80),
				CanCollide = true,
			})
		end
	end

	-- Elevated spectator balconies (watch without being in the arena)
	for i = 1, 4 do
		local a = (i - 1) * math.pi / 2 + math.pi / 4
		local bx = cx + math.cos(a) * 78
		local bz = cz + math.sin(a) * 78
		local balcony = MapUtil.Part({
			Name = "Balcony",
			Parent = folder,
			Size = Vector3.new(18, 1.2, 10),
			CFrame = CFrame.new(bx, 10, bz) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(70, 55, 90),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "BalconyRail",
			Parent = folder,
			Size = Vector3.new(18, 2, 0.4),
			CFrame = CFrame.new(bx, 11.5, bz) * CFrame.Angles(0, -a, 0) * CFrame.new(0, 0, -4.5),
			Color = ORANGE,
			Material = Enum.Material.Neon,
			CanCollide = true,
			Transparency = 0.3,
		})
		if i == 1 then
			MapUtil.Label(balcony, "SPECTATORS", ORANGE, 3, 28)
		end
		for step = 1, 8 do
			MapUtil.Part({
				Name = "BalconyStair",
				Parent = folder,
				Size = Vector3.new(5, 0.5, 2.5),
				CFrame = CFrame.new(bx - math.cos(a) * (12 + step * 2), 1 + step * 1.1, bz - math.sin(a) * (12 + step * 2)),
				Color = Color3.fromRGB(80, 70, 95),
				CanCollide = true,
			})
		end
	end

	-- Gates
	for i = 1, 4 do
		local a = (i - 1) * math.pi / 2
		MapUtil.Part({
			Name = "Gate",
			Parent = folder,
			Size = Vector3.new(14, 10, 2),
			CFrame = CFrame.new(cx + math.cos(a) * 58, 5, cz + math.sin(a) * 58) * CFrame.Angles(0, -a, 0),
			Color = ORANGE,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.3,
		})
	end

	-- Scoreboard
	local board = MapUtil.Part({
		Name = "Scoreboard",
		Parent = folder,
		Size = Vector3.new(24, 10, 1.5),
		CFrame = CFrame.new(cx, 18, cz - 70),
		Color = Color3.fromRGB(30, 25, 45),
		CanCollide = true,
	})
	MapUtil.Label(board, "EVENT ARENA", ORANGE, 6, 48)

	-- Flags
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2
		MapUtil.Part({
			Name = "FlagPole",
			Parent = folder,
			Size = Vector3.new(0.5, 14, 0.5),
			CFrame = CFrame.new(cx + math.cos(a) * 50, 8, cz + math.sin(a) * 50),
			Color = Color3.fromRGB(80, 80, 90),
			CanCollide = false,
		})
		MapUtil.Part({
			Name = "Flag",
			Parent = folder,
			Size = Vector3.new(5, 3, 0.3),
			CFrame = CFrame.new(cx + math.cos(a) * 50 + 2.5, 13, cz + math.sin(a) * 50),
			Color = if i % 2 == 0 then ORANGE else PURPLE,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	MapUtil.SignPost(folder, CFrame.new(cx + 70, 1, cz), "EVENT ARENA", ORANGE)
	return folder
end

function MapDistricts.BuildAll(world: Folder)
	MapDistricts.BuildEmeraldGardens(world)
	MapDistricts.BuildHarbor(world)
	MapDistricts.BuildCrystalCaverns(world)
	MapDistricts.BuildEventArena(world)
end

return MapDistricts
