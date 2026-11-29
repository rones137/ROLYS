--[[
	Final visual-quality pass — research-backed simulator hub density.
	Goal: readable neon night, dense landscaping, warm lamps, clear landmarks.
	Runs AFTER HeroLandmarks. Additive only.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local MapUtil = require(script.Parent.MapUtil)
local Architect = require(script.Parent.Architect)
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local VisualQuality = {}

local WARM = Color3.fromRGB(255, 190, 120)
local GOLD = GameInfo.Theme.Gold
local PURPLE = Color3.fromRGB(160, 100, 255)
local CYAN = GameInfo.Theme.Cyan

----------------------------------------------------------------
-- Pine tree (concept evergreen silhouette — not blob canopy)
----------------------------------------------------------------
local function pine(parent: Instance, cf: CFrame, scale: number?)
	local s = scale or 1
	MapUtil.Part({
		Name = "PineTrunk",
		Parent = parent,
		Size = Vector3.new(1.4 * s, 8 * s, 1.4 * s),
		CFrame = cf * CFrame.new(0, 4 * s, 0),
		Color = Color3.fromRGB(75, 50, 30),
		Material = Enum.Material.Wood,
		CanCollide = true,
	})
	for i = 1, 4 do
		local y = (3 + i * 2.8) * s
		local w = (12 - i * 2.2) * s
		MapUtil.Part({
			Name = "PineLayer",
			Parent = parent,
			Size = Vector3.new(w, 3.2 * s, w),
			CFrame = cf * CFrame.new(0, y, 0),
			Color = Color3.fromRGB(35, 110 + i * 8, 55),
			Material = Enum.Material.Grass,
			CanCollide = false,
		})
	end
end

local function flowerBed(parent: Instance, cf: CFrame, color: Color3)
	MapUtil.Part({
		Name = "BedSoil",
		Parent = parent,
		Size = Vector3.new(8, 0.6, 4),
		CFrame = cf,
		Color = Color3.fromRGB(60, 45, 30),
		Material = Enum.Material.Ground,
		CanCollide = true,
	})
	for i = -2, 2 do
		MapUtil.Part({
			Name = "Bloom",
			Parent = parent,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(1.2, 1.2, 1.2),
			CFrame = cf * CFrame.new(i * 1.5, 0.8, (i % 2) * 0.6),
			Color = color,
			Material = Enum.Material.Neon,
			Transparency = 0.25,
			CanCollide = false,
		})
	end
end

local function hedge(parent: Instance, cf: CFrame, length: number)
	MapUtil.Part({
		Name = "Hedge",
		Parent = parent,
		Size = Vector3.new(length, 3.5, 2.2),
		CFrame = cf * CFrame.new(0, 2, 0),
		Color = Color3.fromRGB(40, 120, 60),
		Material = Enum.Material.Grass,
		CanCollide = true,
	})
end

local function warmLamp(parent: Instance, cf: CFrame)
	local pole = MapUtil.Part({
		Name = "WarmLampPole",
		Parent = parent,
		Size = Vector3.new(1, 11, 1),
		CFrame = cf * CFrame.new(0, 5.5, 0),
		Color = Color3.fromRGB(35, 38, 50),
		CanCollide = true,
	})
	local arm = MapUtil.Part({
		Name = "LampArm",
		Parent = parent,
		Size = Vector3.new(4, 0.5, 0.5),
		CFrame = cf * CFrame.new(1.5, 11, 0),
		Color = Color3.fromRGB(45, 48, 60),
		CanCollide = false,
	})
	local bulb = MapUtil.Part({
		Name = "WarmBulb",
		Parent = parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.2, 2.2, 2.2),
		CFrame = cf * CFrame.new(3, 10.5, 0),
		Color = WARM,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	MapUtil.Light(bulb, WARM, 2.2, 28)
	bulb:SetAttribute("NightLight", true)
	return pole
end

----------------------------------------------------------------
-- Lighting: readable neon night (research: Soft/Realistic, warm lamps,
-- blue OutdoorAmbient ~ readable, restrained bloom)
----------------------------------------------------------------
function VisualQuality.ApplyLighting()
	local L = MasterLayout.Lighting
	pcall(function()
		-- Unified Lighting / legacy Future
		(Lighting :: any).Technology = Enum.Technology.Future
	end)
	Lighting.ClockTime = 20.25
	Lighting.Brightness = 2.55
	Lighting.Ambient = Color3.fromRGB(88, 92, 128)
	Lighting.OutdoorAmbient = Color3.fromRGB(118, 122, 158)
	Lighting.ColorShift_Top = Color3.fromRGB(160, 140, 220)
	Lighting.ColorShift_Bottom = Color3.fromRGB(40, 50, 90)
	Lighting.EnvironmentDiffuseScale = 0.65
	Lighting.EnvironmentSpecularScale = 0.35
	Lighting.GlobalShadows = true
	Lighting.FogColor = Color3.fromRGB(55, 60, 95)
	Lighting.FogStart = 280
	Lighting.FogEnd = 1100

	local function ensure(className: string, name: string)
		local obj = Lighting:FindFirstChild(name)
		if not obj then
			obj = Instance.new(className)
			obj.Name = name
			obj.Parent = Lighting
		end
		return obj
	end

	local bloom = ensure("BloomEffect", "EggsBloom") :: BloomEffect
	bloom.Intensity = 0.32
	bloom.Size = 14
	bloom.Threshold = 1.25

	local cc = ensure("ColorCorrectionEffect", "EggsAfterDarkCC") :: ColorCorrectionEffect
	cc.Saturation = 0.12
	cc.Contrast = 0.04
	cc.Brightness = 0.02
	cc.TintColor = Color3.fromRGB(235, 230, 255)

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if not atmosphere then
		atmosphere = Instance.new("Atmosphere")
		atmosphere.Parent = Lighting
	end
	atmosphere.Density = 0.14
	atmosphere.Offset = 0.25
	atmosphere.Color = Color3.fromRGB(110, 120, 170)
	atmosphere.Decay = Color3.fromRGB(60, 50, 100)
	atmosphere.Glare = 0.12
	atmosphere.Haze = 0.55

	local sky = Lighting:FindFirstChildOfClass("Sky")
	if not sky then
		sky = Instance.new("Sky")
		sky.Parent = Lighting
	end
	sky.CelestialBodiesShown = true
	sky.MoonAngularSize = 12
	sky.StarCount = 3500
	-- Keep engine default night skybox; oversized moon + stars sell the concept look
end

----------------------------------------------------------------
-- Plaza densification
----------------------------------------------------------------
function VisualQuality.Plaza(world: Folder)
	local plaza = world:FindFirstChild("CentralPlaza")
	if not plaza then
		return
	end

	-- Bigger landmark egg presence
	local old = plaza:FindFirstChild("LandmarkEgg")
	if old then
		old:Destroy()
	end
	local egg = Architect.EggMesh(plaza, CFrame.new(0, 14, 0), 6.5, Color3.fromRGB(255, 225, 120), GOLD)
	egg.Name = "LandmarkEgg"
	if egg.PrimaryPart then
		MapUtil.Light(egg.PrimaryPart, GOLD, 4.5, 90)
		MapUtil.Label(egg.PrimaryPart, "EGG CITY", GOLD, 18, 56)
		egg.PrimaryPart:SetAttribute("NightLight", true)
		-- Soft gold aura ring
		MapUtil.Part({
			Name = "EggAura",
			Parent = plaza,
			Size = Vector3.new(36, 1, 36),
			CFrame = CFrame.new(0, 5.5, 0),
			Color = GOLD,
			Material = Enum.Material.Neon,
			Transparency = 0.55,
			CanCollide = false,
		})
	end

	-- Flower beds + hedges around walk ring
	for i = 0, 11 do
		local a = (i / 12) * math.pi * 2
		flowerBed(plaza, CFrame.new(math.cos(a) * 55, 1.5, math.sin(a) * 55) * CFrame.Angles(0, -a, 0), if i % 2 == 0 then PURPLE else CYAN)
		pine(plaza, CFrame.new(math.cos(a) * 78, 0, math.sin(a) * 78), 0.85 + (i % 3) * 0.15)
		warmLamp(plaza, CFrame.new(math.cos(a) * 70, 0, math.sin(a) * 70) * CFrame.Angles(0, -a + math.rad(90), 0))
	end
	for i = 0, 7 do
		local a = (i / 8) * math.pi * 2 + math.rad(22)
		hedge(plaza, CFrame.new(math.cos(a) * 42, 0, math.sin(a) * 42) * CFrame.Angles(0, -a, 0), 10)
		Architect.Lantern(plaza, CFrame.new(math.cos(a) * 88, 0, math.sin(a) * 88), WARM)
	end

	-- Benches facing center
	for i = 0, 5 do
		local a = (i / 6) * math.pi * 2
		MapUtil.Part({
			Name = "Bench",
			Parent = plaza,
			Size = Vector3.new(6, 1.2, 2),
			CFrame = CFrame.new(math.cos(a) * 32, 1.8, math.sin(a) * 32) * CFrame.Angles(0, -a + math.pi / 2, 0),
			Color = Color3.fromRGB(100, 70, 40),
			Material = Enum.Material.Wood,
			CanCollide = true,
		})
	end
end

----------------------------------------------------------------
-- Dense path lamps + sidewalks on cardinal roads
----------------------------------------------------------------
function VisualQuality.Roads(world: Folder)
	local roads = world:FindFirstChild("Roads")
	if not roads then
		return
	end
	local folder = Instance.new("Folder")
	folder.Name = "QualityRoadscape"
	folder.Parent = roads

	-- Cardinal avenues: lamps every ~28 studs, pines offset
	local spines = {
		{ 0, -1, 40, -250 }, -- north -Z
		{ 0, 1, 40, 280 }, -- south +Z
		{ 1, 0, 40, 250 }, -- east +X
		{ -1, 0, 40, -250 }, -- west -X
	}
	for _, s in spines do
		local dx, dz, start, finish = s[1], s[2], s[3], s[4]
		local step = if finish > start then 28 else -28
		for d = start, finish, step do
			local x = if dx ~= 0 then d else 0
			local z = if dz ~= 0 then d else 0
			if dx ~= 0 then
				warmLamp(folder, CFrame.new(x, 0, 14))
				warmLamp(folder, CFrame.new(x, 0, -14) * CFrame.Angles(0, math.pi, 0))
				if d % 56 == 0 then
					pine(folder, CFrame.new(x, 0, 22), 1)
					pine(folder, CFrame.new(x, 0, -22), 0.9)
				end
			else
				warmLamp(folder, CFrame.new(14, 0, z) * CFrame.Angles(0, math.rad(90), 0))
				warmLamp(folder, CFrame.new(-14, 0, z) * CFrame.Angles(0, -math.rad(90), 0))
				if d % 56 == 0 then
					pine(folder, CFrame.new(22, 0, z), 1)
					pine(folder, CFrame.new(-22, 0, z), 0.9)
				end
			end
		end
		-- Sidewalk strips
		if dx ~= 0 then
			MapUtil.Part({
				Name = "Sidewalk",
				Parent = folder,
				Size = Vector3.new(math.abs(finish - start) + 20, 0.5, 6),
				CFrame = CFrame.new((start + finish) / 2, 1.15, 16),
				Color = Color3.fromRGB(170, 168, 180),
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "Sidewalk",
				Parent = folder,
				Size = Vector3.new(math.abs(finish - start) + 20, 0.5, 6),
				CFrame = CFrame.new((start + finish) / 2, 1.15, -16),
				Color = Color3.fromRGB(170, 168, 180),
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
		else
			MapUtil.Part({
				Name = "Sidewalk",
				Parent = folder,
				Size = Vector3.new(6, 0.5, math.abs(finish - start) + 20),
				CFrame = CFrame.new(16, 1.15, (start + finish) / 2),
				Color = Color3.fromRGB(170, 168, 180),
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
			MapUtil.Part({
				Name = "Sidewalk",
				Parent = folder,
				Size = Vector3.new(6, 0.5, math.abs(finish - start) + 20),
				CFrame = CFrame.new(-16, 1.15, (start + finish) / 2),
				Color = Color3.fromRGB(170, 168, 180),
				Material = Enum.Material.Concrete,
				CanCollide = true,
			})
		end
	end
end

----------------------------------------------------------------
-- District density bumps
----------------------------------------------------------------
function VisualQuality.Districts(world: Folder)
	-- Emerald Gardens: more pines + mushrooms glow already exists
	local gardens = world:FindFirstChild("EmeraldGardens")
	if gardens then
		local cx, cz = MasterLayout.Districts.EmeraldGardens.X, MasterLayout.Districts.EmeraldGardens.Z
		for i = 1, 24 do
			local a = (i / 24) * math.pi * 2
			local r = 40 + (i % 5) * 14
			pine(gardens, CFrame.new(cx + math.cos(a) * r, 0, cz + math.sin(a) * r), 1.1 + (i % 4) * 0.2)
		end
		-- Green portal glow floor
		MapUtil.Part({
			Name = "GardenGlowRing",
			Parent = gardens,
			Size = Vector3.new(40, 0.4, 40),
			CFrame = CFrame.new(cx, 1.4, cz),
			Color = Color3.fromRGB(80, 255, 140),
			Material = Enum.Material.Neon,
			Transparency = 0.55,
			CanCollide = false,
		})
	end

	local harbor = world:FindFirstChild("Harbor")
	if harbor then
		local cx, cz = MasterLayout.Districts.Harbor.X, MasterLayout.Districts.Harbor.Z
		for i = 1, 10 do
			warmLamp(harbor, CFrame.new(cx - 30 + i * 8, 0, cz + 40))
		end
		-- Extra dock neon edge
		MapUtil.Part({
			Name = "DockGlow",
			Parent = harbor,
			Size = Vector3.new(80, 0.4, 1),
			CFrame = CFrame.new(cx, 2.5, cz + 55),
			Color = CYAN,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end

	local caverns = world:FindFirstChild("CrystalCaverns")
	if caverns then
		local cx, cz = MasterLayout.Districts.CrystalCaverns.X, MasterLayout.Districts.CrystalCaverns.Z
		for i = 1, 10 do
			local a = (i / 10) * math.pi * 2
			local crystal = MapUtil.Part({
				Name = "HeroCrystal",
				Parent = caverns,
				Size = Vector3.new(4 + (i % 3), 16 + (i % 5) * 3, 4 + (i % 3)),
				CFrame = CFrame.new(cx + math.cos(a) * 35, 10, cz + math.sin(a) * 35) * CFrame.Angles(0, a, math.rad(15)),
				Color = if i % 2 == 0 then Color3.fromRGB(200, 100, 255) else Color3.fromRGB(100, 180, 255),
				Material = Enum.Material.Neon,
				Transparency = 0.2,
				CanCollide = false,
			})
			MapUtil.Light(crystal, crystal.Color, 2.5, 32)
		end
	end

	local arena = world:FindFirstChild("EventArena")
	if arena then
		local cx, cz = MasterLayout.Districts.EventArena.X, MasterLayout.Districts.EventArena.Z
		for i = 1, 12 do
			local a = (i / 12) * math.pi * 2
			MapUtil.Part({
				Name = "ArenaNeonRing",
				Parent = arena,
				Size = Vector3.new(8, 1.5, 3),
				CFrame = CFrame.new(cx + math.cos(a) * 58, 8, cz + math.sin(a) * 58) * CFrame.Angles(0, -a, 0),
				Color = Color3.fromRGB(255, 70, 100),
				Material = Enum.Material.Neon,
				CanCollide = false,
			})
		end
	end
end

----------------------------------------------------------------
-- Building window warm interiors (fix earlier broken light attach)
----------------------------------------------------------------
function VisualQuality.BuildingGlow(world: Folder)
	local buildings = world:FindFirstChild("Buildings")
	if not buildings then
		return
	end
	for _, model in buildings:GetChildren() do
		if model:IsA("Model") then
			for _, d in model:GetDescendants() do
				if d:IsA("BasePart") and (d.Name == "WindowBack" or d.Name == "WindowSide" or d.Name == "WarmWindow") then
					d.Material = Enum.Material.Neon
					d.Color = WARM
					d.Transparency = 0.35
					if not d:FindFirstChildOfClass("PointLight") then
						MapUtil.Light(d, WARM, 1.6, 20)
					end
					d:SetAttribute("NightLight", true)
				end
			end
		end
	end
end

function VisualQuality.Apply(world: Folder)
	print("[EggsAfterDark] VisualQuality pass…")
	pcall(VisualQuality.ApplyLighting)
	pcall(VisualQuality.Plaza, world)
	pcall(VisualQuality.Roads, world)
	pcall(VisualQuality.Districts, world)
	pcall(VisualQuality.BuildingGlow, world)
	print("[EggsAfterDark] VisualQuality done")
end

return VisualQuality
