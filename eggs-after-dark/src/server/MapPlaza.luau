--[[
	Central plaza — spacious circular hub with giant egg landmark.
	Attractions do NOT live here; only plaza amenities.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local MapPlaza = {}

local STONE = Color3.fromRGB(195, 188, 205)
local STONE2 = Color3.fromRGB(170, 165, 185)
local GOLD = GameInfo.Theme.Gold
local CYAN = GameInfo.Theme.Cyan
local TURQ = Color3.fromRGB(90, 210, 230)

function MapPlaza.Build(world: Folder)
	local plaza = Instance.new("Folder")
	plaza.Name = "CentralPlaza"
	plaza.Parent = world

	local R = MasterLayout.Plaza.Radius

	-- Concentric patterned floors
	MapUtil.Part({
		Name = "PlazaCore",
		Parent = plaza,
		Size = Vector3.new(48, 1.4, 48),
		CFrame = CFrame.new(0, 0.7, 0),
		Color = STONE,
		Material = Enum.Material.Concrete,
		CanCollide = true,
	})
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.0, 0), 36, 10, 1.2, STONE2, Enum.Material.Concrete, 24)
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.05, 0), 52, 10, 1.2, STONE, Enum.Material.Concrete, 28)
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.1, 0), 68, 10, 1.2, STONE2, Enum.Material.Concrete, 32)
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.15, 0), R, 12, 1.3, STONE, Enum.Material.Concrete, 36)

	-- Neon accent rings (readable at night, not blinding)
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.35, 0), 40, 0.9, 0.2, CYAN, Enum.Material.Neon, 28)
	MapUtil.RingFloor(plaza, Vector3.new(0, 1.35, 0), 62, 0.9, 0.2, Color3.fromRGB(200, 120, 255), Enum.Material.Neon, 32)

	-- Pedestal + giant egg
	MapUtil.Part({
		Name = "PedestalBase",
		Parent = plaza,
		Size = Vector3.new(28, 2, 28),
		CFrame = CFrame.new(0, 1.5, 0),
		Color = Color3.fromRGB(60, 58, 80),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "PedestalMid",
		Parent = plaza,
		Size = Vector3.new(20, 2, 20),
		CFrame = CFrame.new(0, 3.2, 0),
		Color = Color3.fromRGB(80, 75, 100),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
	MapUtil.Part({
		Name = "PedestalTop",
		Parent = plaza,
		Size = Vector3.new(14, 1.5, 14),
		CFrame = CFrame.new(0, 4.6, 0),
		Color = GOLD,
		Material = Enum.Material.Neon,
		Transparency = 0.35,
		CanCollide = true,
	})

	local egg = Architect.EggMesh(plaza, CFrame.new(0, 8, 0), 4.2, Color3.fromRGB(255, 220, 120), GOLD)
	egg.Name = "LandmarkEgg"
	local body = egg.PrimaryPart
	if body then
		MapUtil.Light(body, GOLD, 3.2, 70)
		MapUtil.Label(body, "EGG CITY — THE NEON NEST", GOLD, 14, 52)
		body:SetAttribute("NightLight", true)
		-- Slow idle spin
		task.defer(function()
			while egg.Parent do
				egg:PivotTo(egg:GetPivot() * CFrame.Angles(0, math.rad(0.35), 0))
				task.wait(0.03)
			end
		end)
	end

	-- Four corner mini-fountains (not overlapping center walk ring)
	for i = 0, 3 do
		local a = (i / 4) * math.pi * 2 + math.rad(45)
		local x, z = math.cos(a) * 48, math.sin(a) * 48
		local basin = MapUtil.Part({
			Name = "MiniFountain",
			Parent = plaza,
			Size = Vector3.new(10, 1.2, 10),
			CFrame = CFrame.new(x, 1.6, z),
			Color = Color3.fromRGB(70, 90, 130),
			Material = Enum.Material.Concrete,
			CanCollide = true,
		})
		local water = MapUtil.Part({
			Name = "FountainWater",
			Parent = plaza,
			Size = Vector3.new(8, 0.6, 8),
			CFrame = CFrame.new(x, 2.2, z),
			Color = TURQ,
			Material = Enum.Material.Glass,
			Transparency = 0.35,
			CanCollide = false,
		})
		MapUtil.Light(water, TURQ, 1.4, 22)
		local spout = MapUtil.Part({
			Name = "Spout",
			Parent = plaza,
			Size = Vector3.new(1.2, 5, 1.2),
			CFrame = CFrame.new(x, 4.5, z),
			Color = TURQ,
			Material = Enum.Material.Neon,
			Transparency = 0.4,
			CanCollide = false,
		})
		task.defer(function()
			while spout.Parent do
				TweenService:Create(spout, TweenInfo.new(1.2, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
					Size = Vector3.new(1.2, 6.5, 1.2),
					Transparency = 0.55,
				}):Play()
				task.wait(10)
			end
		end)
		MapUtil.Label(basin, "", CYAN, 1, 10)
	end

	-- Clear walk ring between pedestal (r~16) and fountains (r~48)
	-- Benches on outer ring only
	for i = 0, 11 do
		local a = (i / 12) * math.pi * 2
		local benchCF = CFrame.new(math.cos(a) * 74, 1.8, math.sin(a) * 74) * CFrame.Angles(0, -a + math.pi, 0)
		MapUtil.Part({
			Name = "EggBench",
			Parent = plaza,
			Size = Vector3.new(7, 1.2, 2.4),
			CFrame = benchCF,
			Color = Color3.fromRGB(90, 70, 50),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "BenchBack",
			Parent = plaza,
			Size = Vector3.new(7, 2.2, 0.5),
			CFrame = benchCF * CFrame.new(0, 1, -1.1),
			Color = Color3.fromRGB(80, 60, 45),
			CanCollide = true,
		})
	end

	-- Flower beds + lanterns on outer plaza
	for i = 0, 15 do
		local a = (i / 16) * math.pi * 2
		local r = 82
		MapUtil.Part({
			Name = "FlowerBed",
			Parent = plaza,
			Size = Vector3.new(5, 0.8, 5),
			CFrame = CFrame.new(math.cos(a) * r, 1.5, math.sin(a) * r),
			Color = Color3.fromRGB(55, 90, 55),
			Material = Enum.Material.Grass,
			CanCollide = true,
		})
		MapUtil.Part({
			Name = "Flowers",
			Parent = plaza,
			Size = Vector3.new(4, 0.5, 4),
			CFrame = CFrame.new(math.cos(a) * r, 2.1, math.sin(a) * r),
			Color = Color3.fromHSV((i % 8) / 8, 0.55, 0.95),
			Material = Enum.Material.Neon,
			Transparency = 0.35,
			CanCollide = false,
		})
		if i % 2 == 0 then
			Architect.Lantern(plaza, CFrame.new(math.cos(a) * 88, 0, math.sin(a) * 88), Color3.fromRGB(255, 225, 150))
		end
	end

	-- Four cardinal arches (path portals out of plaza)
	local gates = {
		{ Dir = Vector3.new(0, 0, -1), Label = "SHOP →", Color = CYAN },
		{ Dir = Vector3.new(1, 0, 0), Label = "LAB →", Color = GameInfo.Theme.Purple },
		{ Dir = Vector3.new(-1, 0, 0), Label = "MUSEUM →", Color = GOLD },
		{ Dir = Vector3.new(0, 0, 1), Label = "MARKET →", Color = GameInfo.Theme.Magenta },
	}
	for _, g in gates do
		local ang = math.atan2(g.Dir.X, g.Dir.Z)
		local cf = CFrame.new(g.Dir * 92) * CFrame.Angles(0, ang, 0)
		Architect.SignArch(plaza, cf, g.Label, g.Color)
	end

	-- Leaderboard + event boards on plaza rim (not center)
	local lb = MapUtil.Part({
		Name = "LeaderboardBoard",
		Parent = plaza,
		Size = Vector3.new(18, 10, 1),
		CFrame = CFrame.new(70, 8, -70),
		Color = Color3.fromRGB(30, 35, 55),
		CanCollide = true,
	})
	MapUtil.Label(lb, "CITY LEADERS", GOLD, 6, 36)

	local eventBoard = MapUtil.Part({
		Name = "EventCountdown",
		Parent = plaza,
		Size = Vector3.new(18, 8, 1),
		CFrame = CFrame.new(-70, 7, 70),
		Color = Color3.fromRGB(35, 25, 50),
		CanCollide = true,
	})
	MapUtil.Label(eventBoard, "NIGHT EVENTS", GameInfo.Theme.Magenta, 5, 34)

	-- Clock tower NW corner of plaza ring (landmark, not overlapping paths)
	MapUtil.Part({
		Name = "ClockTower",
		Parent = plaza,
		Size = Vector3.new(10, 40, 10),
		CFrame = CFrame.new(-78, 21, -78),
		Color = Color3.fromRGB(70, 65, 95),
		Material = Enum.Material.Brick,
		CanCollide = true,
	})
	local face = MapUtil.Part({
		Name = "ClockFace",
		Parent = plaza,
		Size = Vector3.new(7, 7, 0.6),
		CFrame = CFrame.new(-78, 32, -72),
		Color = Color3.fromRGB(255, 245, 210),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Label(face, "◷", GOLD, 0.2, 40)
	MapUtil.Light(face, GOLD, 1.5, 30)

	return plaza
end

function MapPlaza.SetNightMode(plaza: Folder, isNight: boolean)
	if not plaza then
		return
	end
	for _, d in plaza:GetDescendants() do
		if d:IsA("PointLight") then
			d.Brightness = if isNight then math.max(d.Brightness, 2.2) else math.min(d.Brightness, 1.4)
			d.Enabled = true
		end
		if d:IsA("BasePart") and d.Material == Enum.Material.Neon and d:GetAttribute("NightLight") then
			d.Transparency = if isNight then 0.15 else 0.4
		end
	end
end

return MapPlaza
