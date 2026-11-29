-- Central Plaza — multi-level landmark with floating egg fountain.

local TweenService = game:GetService("TweenService")
local MapUtil = require(script.Parent.MapUtil)

local MapPlaza = {}

local CREAM = Color3.fromRGB(245, 235, 215)
local CYAN = Color3.fromRGB(80, 220, 255)
local TURQ = Color3.fromRGB(40, 180, 190)
local DEEP = Color3.fromRGB(30, 60, 120)
local PURPLE = Color3.fromRGB(140, 80, 220)
local PINK = Color3.fromRGB(255, 120, 200)
local GOLD = Color3.fromRGB(255, 200, 70)

function MapPlaza.Build(world: Folder)
	local plaza = Instance.new("Folder")
	plaza.Name = "CentralPlaza"
	plaza.Parent = world

	-- Segmented circular floor ~150 diameter
	local segs = 32
	for i = 1, segs do
		local a0 = ((i - 1) / segs) * math.pi * 2
		local a1 = (i / segs) * math.pi * 2
		local mid = (a0 + a1) / 2
		local r = 37
		local chord = 2 * r * math.sin((a1 - a0) / 2) + 2
		MapUtil.Part({
			Name = "FloorSeg",
			Parent = plaza,
			Size = Vector3.new(chord, 1.1, 75),
			CFrame = CFrame.new(math.cos(mid) * r, 0.55, math.sin(mid) * r) * CFrame.Angles(0, -mid, 0),
			Color = if i % 2 == 0 then CREAM else Color3.fromRGB(235, 225, 205),
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
	end

	-- Center solid pad
	local centerPad = MapUtil.Part({
		Name = "PlazaCenter",
		Parent = plaza,
		Size = Vector3.new(48, 1.2, 48),
		CFrame = CFrame.new(0, 0.6, 0),
		Color = CREAM,
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
	centerPad:SetAttribute("SafeZone", true)

	-- Raised outer ring
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.4, 0), 72, 8, 1.4, Color3.fromRGB(220, 210, 195), Enum.Material.Concrete, 28)

	-- Lower fountain basin
	MapUtil.Part({
		Name = "FountainBasin",
		Parent = plaza,
		Size = Vector3.new(24, 1.5, 24),
		CFrame = CFrame.new(0, 0.4, 0),
		Color = DEEP,
		Material = Enum.Material.Glass,
		Transparency = 0.25,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "FountainWater",
		Parent = plaza,
		Size = Vector3.new(20, 0.6, 20),
		CFrame = CFrame.new(0, 1.1, 0),
		Color = CYAN,
		Material = Enum.Material.Glass,
		Transparency = 0.4,
		CanCollide = false,
	})
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.6, 0), 13, 2.2, 2.2, TURQ, Enum.Material.Concrete, 16)

	-- Giant floating egg (egg-shaped, not sphere)
	local eggModel = Instance.new("Model")
	eggModel.Name = "FloatingEgg"
	eggModel.Parent = plaza
	local eggBody = MapUtil.Part({
		Name = "EggBody",
		Parent = eggModel,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(10, 13, 10),
		CFrame = CFrame.new(0, 14, 0),
		Color = Color3.fromRGB(255, 250, 240),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "EggTip",
		Parent = eggModel,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(7, 7, 7),
		CFrame = CFrame.new(0, 19.5, 0),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Part({
		Name = "EggBand",
		Parent = eggModel,
		Size = Vector3.new(10.5, 1.2, 10.5),
		CFrame = CFrame.new(0, 14, 0),
		Color = GOLD,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.2,
	})
	eggBody:SetAttribute("NightLight", true)
	MapUtil.Light(eggBody, GOLD, 2.5, 40)
	MapUtil.Label(eggBody, "EGGS AFTER DARK", GOLD, 10, 48)

	-- Slow rotate
	task.spawn(function()
		while eggBody.Parent do
			eggBody.CFrame = eggBody.CFrame * CFrame.Angles(0, math.rad(0.4), 0)
			local tip = eggModel:FindFirstChild("EggTip")
			local band = eggModel:FindFirstChild("EggBand")
			if tip and tip:IsA("BasePart") then
				tip.CFrame = CFrame.new(0, 19.5, 0) * CFrame.Angles(0, eggBody.Orientation.Y * math.pi / 180, 0)
			end
			if band and band:IsA("BasePart") then
				band.CFrame = CFrame.new(0, 14, 0) * CFrame.Angles(0, eggBody.Orientation.Y * math.pi / 180, 0)
			end
			task.wait(0.03)
		end
	end)

	-- Fountain particles
	local att = Instance.new("Attachment")
	att.Parent = eggBody
	local spray = Instance.new("ParticleEmitter")
	spray.Rate = 10 -- mobile-friendly
	spray.Lifetime = NumberRange.new(1, 1.8)
	spray.Speed = NumberRange.new(4, 8)
	spray.SpreadAngle = Vector2.new(40, 40)
	spray.Size = NumberSequence.new(0.35, 0)
	spray.Color = ColorSequence.new(CYAN)
	spray.LightEmission = 0.6
	spray.Parent = att

	-- Decorative stairs at 4 entrances
	for i = 1, 4 do
		local ang = (i - 1) * math.pi / 2
		local dir = Vector3.new(math.cos(ang), 0, math.sin(ang))
		for step = 1, 4 do
			MapUtil.Part({
				Name = "Stair",
				Parent = plaza,
				Size = Vector3.new(18, 0.5, 3),
				CFrame = CFrame.new(dir * (68 + step * 2.5) + Vector3.new(0, step * 0.35, 0))
					* CFrame.Angles(0, -ang, 0),
				Color = CREAM,
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
		end
		-- Entrance arch
		for _, side in { -1, 1 } do
			MapUtil.Part({
				Name = "ArchPost",
				Parent = plaza,
				Size = Vector3.new(1.5, 12, 1.5),
				CFrame = CFrame.new(dir * 76 + Vector3.new(-dir.Z, 0, dir.X) * side * 10 + Vector3.new(0, 6, 0)),
				Color = DEEP,
				Material = Enum.Material.Marble,
				CanCollide = true,
			})
		end
		MapUtil.Part({
			Name = "ArchBeam",
			Parent = plaza,
			Size = Vector3.new(22, 1.2, 1.5),
			CFrame = CFrame.new(dir * 76 + Vector3.new(0, 12, 0)) * CFrame.Angles(0, -ang, 0),
			Color = CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Flower beds, benches, lamps, neon rings
	for i = 1, 12 do
		local a = (i / 12) * math.pi * 2
		local r = 28
		MapUtil.Part({
			Name = "FlowerBed",
			Parent = plaza,
			Size = Vector3.new(5, 0.8, 5),
			CFrame = CFrame.new(math.cos(a) * r, 1.3, math.sin(a) * r),
			Color = Color3.fromRGB(60, 140, 70),
			Material = Enum.Material.Grass,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "Flowers",
			Parent = plaza,
			Size = Vector3.new(4, 0.6, 4),
			CFrame = CFrame.new(math.cos(a) * r, 1.9, math.sin(a) * r),
			Color = if i % 3 == 0 then PINK elseif i % 3 == 1 then PURPLE else GOLD,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.35,
		})
		if i % 2 == 0 then
			MapUtil.Tree(plaza, CFrame.new(math.cos(a) * 48, 1, math.sin(a) * 48), 11)
			MapUtil.StreetLamp(plaza, CFrame.new(math.cos(a + 0.15) * 55, 1, math.sin(a + 0.15) * 55), true)
		end
		-- Egg benches
		local benchCF = CFrame.new(math.cos(a) * 38, 1.6, math.sin(a) * 38) * CFrame.Angles(0, -a, 0)
		MapUtil.Part({
			Name = "EggBench",
			Parent = plaza,
			Size = Vector3.new(6, 1.2, 2.4),
			CFrame = benchCF,
			Color = Color3.fromRGB(250, 240, 220),
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "BenchBack",
			Parent = plaza,
			Size = Vector3.new(6, 2, 0.5),
			CFrame = benchCF * CFrame.new(0, 0.8, -1),
			Color = CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.4,
		})
	end

	-- Neon floor rings
	for _, rad in { 20, 40, 60 } do
		MapUtil.RingFloor(plaza, Vector3.new(0, 1.25, 0), rad, 0.8, 0.15, if rad == 40 then PINK else CYAN, Enum.Material.Neon, 24)
	end

	-- Giant egg statue
	local statue = MapUtil.EggShape(plaza, CFrame.new(42, 6, -42), 3.2, Color3.fromRGB(255, 245, 230), GOLD)
	statue.Name = "GiantEggStatue"
	MapUtil.Label(statue.PrimaryPart :: BasePart, "THE FIRST EGG", GOLD, 8, 36)

	-- Decorative pillars
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2 + math.pi / 8
		MapUtil.Part({
			Name = "Pillar",
			Parent = plaza,
			Size = Vector3.new(2.5, 16, 2.5),
			CFrame = CFrame.new(math.cos(a) * 62, 8.5, math.sin(a) * 62),
			Color = CREAM,
			Material = Enum.Material.Marble,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "PillarCap",
			Parent = plaza,
			Size = Vector3.new(3.5, 1.2, 3.5),
			CFrame = CFrame.new(math.cos(a) * 62, 17, math.sin(a) * 62),
			Color = GOLD,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	-- Clock / announcement tower
	local tower = MapUtil.Part({
		Name = "ClockTower",
		Parent = plaza,
		Size = Vector3.new(8, 36, 8),
		CFrame = CFrame.new(-50, 18, -50),
		Color = Color3.fromRGB(50, 55, 80),
		Material = Enum.Material.Brick,
		CanCollide = true,
	})
	local clockFace = MapUtil.Part({
		Name = "ClockFace",
		Parent = plaza,
		Size = Vector3.new(6, 6, 0.6),
		CFrame = CFrame.new(-50, 28, -45.5),
		Color = CREAM,
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	MapUtil.Label(clockFace, "NEST TIME", CYAN, 0.5, 40)
	MapUtil.Light(clockFace, CYAN, 2, 30)

	-- Leaderboard display board
	local board = MapUtil.Part({
		Name = "LeaderboardBoard",
		Parent = plaza,
		Size = Vector3.new(18, 10, 1),
		CFrame = CFrame.new(50, 8, -50),
		Color = Color3.fromRGB(25, 30, 50),
		CanCollide = true,
	})
	MapUtil.Label(board, "TOP NESTERS", GOLD, 6, 44)
	board:SetAttribute("Interact", "Leaderboard")

	-- Event countdown board
	local countdown = MapUtil.Part({
		Name = "EventCountdown",
		Parent = plaza,
		Size = Vector3.new(20, 8, 1),
		CFrame = CFrame.new(-50, 7, 50),
		Color = Color3.fromRGB(30, 20, 45),
		Material = Enum.Material.Metal,
		CanCollide = true,
	})
	MapUtil.Label(countdown, "NEXT NIGHT → WATCH THE SKY", PINK, 5, 40)
	countdown:SetAttribute("NightLight", true)

	-- Waterfall edges
	for i = 1, 4 do
		local a = (i - 1) * math.pi / 2 + math.pi / 4
		local fall = MapUtil.Part({
			Name = "PlazaFall",
			Parent = plaza,
			Size = Vector3.new(4, 8, 1),
			CFrame = CFrame.new(math.cos(a) * 70, 4, math.sin(a) * 70) * CFrame.Angles(0, -a, 0),
			Color = CYAN,
			Material = Enum.Material.Glass,
			Transparency = 0.45,
			CanCollide = false,
		})
		local fatt = Instance.new("Attachment")
		fatt.Parent = fall
		local pe = Instance.new("ParticleEmitter")
		pe.Rate = 10
		pe.Lifetime = NumberRange.new(0.6, 1.2)
		pe.Speed = NumberRange.new(2, 5)
		pe.Size = NumberSequence.new(0.25, 0)
		pe.Color = ColorSequence.new(CYAN)
		pe.Parent = fatt
	end

	return plaza
end

function MapPlaza.SetNightMode(plaza: Folder, isNight: boolean)
	local egg = plaza:FindFirstChild("FloatingEgg")
	local body = egg and egg:FindFirstChild("EggBody")
	if body and body:IsA("BasePart") then
		body.Color = if isNight then Color3.fromRGB(200, 160, 255) else Color3.fromRGB(255, 250, 240)
		local light = body:FindFirstChildOfClass("PointLight")
		if light then
			light.Brightness = if isNight then 4 else 2.5
			light.Color = if isNight then Color3.fromRGB(200, 120, 255) else GOLD
		end
		-- Night cracks on the shell
		for _, c in plaza:GetChildren() do
			if c.Name == "NightCrack" then
				c:Destroy()
			end
		end
		if isNight then
			for i = 1, 5 do
				local crack = Instance.new("Part")
				crack.Name = "NightCrack"
				crack.Anchored = true
				crack.CanCollide = false
				crack.Size = Vector3.new(0.25, 3 + i * 0.4, 0.25)
				crack.Material = Enum.Material.Neon
				crack.Color = Color3.fromRGB(255, 100, 200)
				crack.CFrame = body.CFrame * CFrame.new((i - 3) * 1.4, 0, 4.5) * CFrame.Angles(0, 0, math.rad(15 * i))
				crack.Parent = plaza
			end
		end
	end
end

return MapPlaza
