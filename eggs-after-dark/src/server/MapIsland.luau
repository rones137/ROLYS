-- Island silhouette, ocean, cliffs, beaches, ring roads.

local MapUtil = require(script.Parent.MapUtil)

local MapIsland = {}

local CREAM = Color3.fromRGB(245, 235, 210)
local GRASS = Color3.fromRGB(70, 160, 90)
local SAND = Color3.fromRGB(230, 210, 150)
local ROCK = Color3.fromRGB(95, 95, 105)
local ROAD = Color3.fromRGB(55, 55, 65)
local SIDEWALK = Color3.fromRGB(180, 180, 190)
local NEON = Color3.fromRGB(60, 220, 255)
local WATER = Color3.fromRGB(40, 120, 180)

function MapIsland.Build(world: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "Terrain"
	folder.Parent = world

	local roads = Instance.new("Folder")
	roads.Name = "Roads"
	roads.Parent = world

	-- Hide default baseplate if present
	local baseplate = workspace:FindFirstChild("Baseplate")
	if baseplate and baseplate:IsA("BasePart") then
		baseplate.Transparency = 1
		baseplate.CanCollide = false
		baseplate.Position = Vector3.new(0, -200, 0)
	end

	-- Light terrain accents (avoid thousands of FillBlock calls — parts carry gameplay)
	pcall(function()
		local terrain = workspace.Terrain
		terrain:Clear()
		terrain:FillBlock(CFrame.new(0, -20, 0), Vector3.new(1400, 24, 1400), Enum.Material.Water)
		-- Coarse island mound (few large fills)
		terrain:FillBall(Vector3.new(0, -8, 0), 220, Enum.Material.Grass)
		terrain:FillBall(Vector3.new(0, -20, 0), 260, Enum.Material.Ground)
		for i = 1, 16 do
			local a = (i / 16) * math.pi * 2
			local r = 380 + (i % 4) * 15
			terrain:FillBall(Vector3.new(math.cos(a) * r, 0, math.sin(a) * r), 28, Enum.Material.Rock)
		end
		for i = 1, 8 do
			local a = (i / 8) * math.pi * 2 + 0.35
			terrain:FillBall(Vector3.new(math.cos(a) * 400, -4, math.sin(a) * 400), 24, Enum.Material.Sand)
		end
	end)

	-- Playable city foundation (guaranteed walkable)
	MapUtil.Part({
		Name = "CityPlate",
		Parent = folder,
		Size = Vector3.new(520, 3, 520),
		CFrame = CFrame.new(0, -0.5, 0),
		Color = GRASS,
		Material = Enum.Material.Grass,
		CanCollide = true,
	})

	-- Outer land ring beyond city for districts
	MapUtil.Part({
		Name = "OuterLand",
		Parent = folder,
		Size = Vector3.new(900, 2.5, 900),
		CFrame = CFrame.new(0, -1.2, 0),
		Color = Color3.fromRGB(65, 145, 80),
		Material = Enum.Material.Grass,
		CanCollide = true,
	})

	-- Ocean surround (visual + collision barrier underwater)
	MapUtil.Part({
		Name = "OceanPlane",
		Parent = folder,
		Size = Vector3.new(1600, 2, 1600),
		CFrame = CFrame.new(0, -8, 0),
		Color = WATER,
		Material = Enum.Material.Glass,
		Transparency = 0.35,
		CanCollide = false,
	})

	-- Cliff rim segments (irregular)
	for i = 1, 36 do
		local a = (i / 36) * math.pi * 2
		local wobble = 8 * math.sin(i * 1.7)
		local r = 448 + wobble
		local h = 10 + (i % 5) * 3
		MapUtil.Part({
			Name = "Cliff",
			Parent = folder,
			Size = Vector3.new(28, h, 14),
			CFrame = CFrame.new(math.cos(a) * r, h / 2 - 4, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = ROCK,
			Material = Enum.Material.Slate,
			CanCollide = true,
		})
		if i % 4 == 0 then
			MapUtil.Part({
				Name = "Beach",
				Parent = folder,
				Size = Vector3.new(22, 1.5, 16),
				CFrame = CFrame.new(math.cos(a) * (r - 18), 0.2, math.sin(a) * (r - 18)) * CFrame.Angles(0, -a, 0),
				Color = SAND,
				Material = Enum.Material.Sand,
				CanCollide = true,
			})
		end
	end

	-- Offshore rocks + distant deco islands
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2 + 0.3
		local r = 520 + (i % 3) * 40
		MapUtil.Part({
			Name = "OffshoreRock",
			Parent = folder,
			Size = Vector3.new(10 + i % 4 * 3, 8, 10),
			CFrame = CFrame.new(math.cos(a) * r, 0, math.sin(a) * r),
			Color = ROCK,
			Material = Enum.Material.Rock,
			CanCollide = false,
		})
	end
	for i = 1, 4 do
		local a = (i / 4) * math.pi * 2 + 0.5
		local r = 620
		MapUtil.Part({
			Name = "DistantIsland",
			Parent = folder,
			Size = Vector3.new(40, 12, 28),
			CFrame = CFrame.new(math.cos(a) * r, 2, math.sin(a) * r),
			Color = GRASS,
			Material = Enum.Material.Grass,
			CanCollide = false,
		})
	end

	-- Main ring road ~ radius 175 (between plaza buildings and plots)
	local ringR = 175
	local segs = 48
	for i = 1, segs do
		local a0 = ((i - 1) / segs) * math.pi * 2
		local a1 = (i / segs) * math.pi * 2
		local mid = (a0 + a1) / 2
		local chord = 2 * ringR * math.sin((a1 - a0) / 2) + 1
		MapUtil.Part({
			Name = "RingRoad",
			Parent = roads,
			Size = Vector3.new(chord, 0.6, 24),
			CFrame = CFrame.new(math.cos(mid) * ringR, 0.9, math.sin(mid) * ringR) * CFrame.Angles(0, -mid, 0),
			Color = ROAD,
			Material = Enum.Material.Asphalt,
			CanCollide = true,
		})
		-- Sidewalks
		MapUtil.Part({
			Name = "SidewalkIn",
			Parent = roads,
			Size = Vector3.new(chord, 0.5, 4),
			CFrame = CFrame.new(math.cos(mid) * (ringR - 14), 1.0, math.sin(mid) * (ringR - 14)) * CFrame.Angles(0, -mid, 0),
			Color = SIDEWALK,
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "SidewalkOut",
			Parent = roads,
			Size = Vector3.new(chord, 0.5, 4),
			CFrame = CFrame.new(math.cos(mid) * (ringR + 14), 1.0, math.sin(mid) * (ringR + 14)) * CFrame.Angles(0, -mid, 0),
			Color = SIDEWALK,
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
		-- Neon center strip
		MapUtil.Part({
			Name = "NeonStrip",
			Parent = roads,
			Size = Vector3.new(chord * 0.9, 0.15, 0.6),
			CFrame = CFrame.new(math.cos(mid) * ringR, 1.25, math.sin(mid) * ringR) * CFrame.Angles(0, -mid, 0),
			Color = NEON,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.25,
		})
		if i % 3 == 0 then
			MapUtil.StreetLamp(roads, CFrame.new(math.cos(mid) * (ringR + 16), 1, math.sin(mid) * (ringR + 16)), true)
		end
	end

	-- Outer connector road ~ radius 340, 24 studs wide (prompt)
	local outerR = 340
	for i = 1, 48 do
		local a0 = ((i - 1) / 48) * math.pi * 2
		local a1 = (i / 48) * math.pi * 2
		local mid = (a0 + a1) / 2
		local chord = 2 * outerR * math.sin((a1 - a0) / 2) + 1
		MapUtil.Part({
			Name = "OuterRoad",
			Parent = roads,
			Size = Vector3.new(chord, 0.55, 24),
			CFrame = CFrame.new(math.cos(mid) * outerR, 0.85, math.sin(mid) * outerR) * CFrame.Angles(0, -mid, 0),
			Color = Color3.fromRGB(70, 70, 78),
			Material = Enum.Material.Asphalt,
			CanCollide = true,
		})
		local outerNeon = MapUtil.Part({
			Name = "OuterNeon",
			Parent = roads,
			Size = Vector3.new(chord * 0.85, 0.12, 0.5),
			CFrame = CFrame.new(math.cos(mid) * outerR, 1.15, math.sin(mid) * outerR) * CFrame.Angles(0, -mid, 0),
			Color = Color3.fromRGB(180, 80, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.35,
		})
		outerNeon:SetAttribute("NightLight", true)
		if i % 4 == 0 then
			MapUtil.StreetLamp(roads, CFrame.new(math.cos(mid) * (outerR + 14), 1, math.sin(mid) * (outerR + 14)), true)
		end
	end

	-- Cardinal avenues from plaza to ring
	for _, dir in {
		{ 0, -1 },
		{ 0, 1 },
		{ 1, 0 },
		{ -1, 0 },
	} do
		MapUtil.Part({
			Name = "Avenue",
			Parent = roads,
			Size = Vector3.new(18, 0.55, 140),
			CFrame = CFrame.new(dir[1] * 70, 0.85, dir[2] * 70)
				* CFrame.Angles(0, math.atan2(dir[1], dir[2]), 0),
			Color = ROAD,
			Material = Enum.Material.Asphalt,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "AvenueNeon",
			Parent = roads,
			Size = Vector3.new(1.2, 0.12, 140),
			CFrame = CFrame.new(dir[1] * 70, 1.2, dir[2] * 70)
				* CFrame.Angles(0, math.atan2(dir[1], dir[2]), 0),
			Color = Color3.fromRGB(255, 120, 220),
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.3,
		})
	end

	-- Crossings / plaza approach pads
	for _, pos in {
		Vector3.new(0, 1, -78),
		Vector3.new(0, 1, 78),
		Vector3.new(78, 1, 0),
		Vector3.new(-78, 1, 0),
	} do
		MapUtil.Part({
			Name = "Crossing",
			Parent = roads,
			Size = Vector3.new(20, 0.2, 8),
			CFrame = CFrame.new(pos),
			Color = CREAM,
			Material = Enum.Material.Concrete,
			CanCollide = false,
		})
	end

	-- District spur roads (outer ring → destinations) so paths never dead-end
	MapUtil.SpurRoad(roads, Vector3.new(-240, 1, -180), Vector3.new(-300, 1, -220), 12) -- Forest
	MapUtil.SpurRoad(roads, Vector3.new(240, 1, 180), Vector3.new(300, 1, 230), 12) -- Harbor
	MapUtil.SpurRoad(roads, Vector3.new(220, 1, -200), Vector3.new(270, 1, -250), 12) -- Caverns
	MapUtil.SpurRoad(roads, Vector3.new(-180, 1, 180), Vector3.new(-225, 1, 220), 14) -- Arena
	MapUtil.SpurRoad(roads, Vector3.new(0, 1, -280), Vector3.new(0, 1, -310), 10) -- Sky approach
	MapUtil.SpurRoad(roads, Vector3.new(0, 1, 175), Vector3.new(0, 1, 145), 16, Color3.fromRGB(55, 55, 65)) -- Southern gate

	-- Road markings + benches along inner ring
	for i = 1, 24 do
		local a = (i / 24) * math.pi * 2
		local r = 175
		MapUtil.Part({
			Name = "RoadDash",
			Parent = roads,
			Size = Vector3.new(1.2, 0.12, 4),
			CFrame = CFrame.new(math.cos(a) * r, 1.2, math.sin(a) * r) * CFrame.Angles(0, -a, 0),
			Color = Color3.fromRGB(220, 220, 230),
			CanCollide = false,
		})
		if i % 3 == 0 then
			local benchCF = CFrame.new(math.cos(a) * (r - 18), 1.8, math.sin(a) * (r - 18)) * CFrame.Angles(0, -a, 0)
			MapUtil.Part({
				Name = "RoadBench",
				Parent = roads,
				Size = Vector3.new(5, 1.2, 2),
				CFrame = benchCF,
				Color = Color3.fromRGB(120, 90, 55),
				Material = Enum.Material.Wood,
				CanCollide = true,
			})
			MapUtil.Tree(roads, CFrame.new(math.cos(a) * (r - 22), 1, math.sin(a) * (r - 22)), 9)
		end
	end

	return folder, roads
end

return MapIsland
