--[[
	Egg City — The Neon Nest
	Server-side map generator. Safe to re-run: destroys only EggsAfterDarkWorld.
	Hierarchy matches gameplay expectations (Plots, NestPad, ShopPad, etc.).
]]

local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local MapIsland = require(script.Parent.MapIsland)
local MapPlaza = require(script.Parent.MapPlaza)
local MapBuildings = require(script.Parent.MapBuildings)
local MapPlots = require(script.Parent.MapPlots)
local MapDistricts = require(script.Parent.MapDistricts)
local MapExtras = require(script.Parent.MapExtras)
local MapLife = require(script.Parent.MapLife)
local MapBlackMarket = require(script.Parent.MapBlackMarket)

local WorldBuilder = {}

local function setupLighting()
	Lighting.Technology = Enum.Technology.Future
	Lighting.Brightness = 2.4
	Lighting.ClockTime = 14
	Lighting.Ambient = Color3.fromRGB(90, 95, 110)
	Lighting.OutdoorAmbient = Color3.fromRGB(110, 115, 130)
	Lighting.GlobalShadows = true
	Lighting.EnvironmentDiffuseScale = 0.45
	Lighting.EnvironmentSpecularScale = 0.55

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
	bloom.Intensity = 0.9
	bloom.Size = 22
	bloom.Threshold = 0.9

	local rays = ensure("SunRaysEffect", "EggsSunRays") :: SunRaysEffect
	rays.Intensity = 0.1
	rays.Spread = 0.55

	local cc = ensure("ColorCorrectionEffect", "EggsAfterDarkCC") :: ColorCorrectionEffect
	cc.Saturation = 0.12
	cc.Contrast = 0.06
	cc.TintColor = Color3.fromRGB(255, 255, 255)

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if not atmosphere then
		atmosphere = Instance.new("Atmosphere")
		atmosphere.Parent = Lighting
	end
	atmosphere.Density = 0.22
	atmosphere.Color = Color3.fromRGB(180, 200, 230)
	atmosphere.Haze = 0.35

	local sky = Lighting:FindFirstChildOfClass("Sky")
	if not sky then
		sky = Instance.new("Sky")
		sky.Parent = Lighting
	end
	sky.CelestialBodiesShown = true
	sky.StarCount = 3000
end

local function ensureCorePlayable(world: Folder, MapUtil)
	-- Always-on playable core so the place can NEVER look empty after Play
	if not world:FindFirstChild("Terrain") then
		local terrain = Instance.new("Folder")
		terrain.Name = "Terrain"
		terrain.Parent = world
		MapUtil.Part({
			Name = "CityPlate",
			Parent = terrain,
			Size = Vector3.new(520, 3, 520),
			CFrame = CFrame.new(0, -0.5, 0),
			Color = Color3.fromRGB(70, 160, 90),
			Material = Enum.Material.Grass,
			CanCollide = true,
		})
	end

	local interactive = world:FindFirstChild("InteractiveObjects")
	if not interactive then
		interactive = Instance.new("Folder")
		interactive.Name = "InteractiveObjects"
		interactive.Parent = world
	end

	if not world:FindFirstChild("Decorations") then
		local d = Instance.new("Folder")
		d.Name = "Decorations"
		d.Parent = world
	end

	-- Giant landmark egg so camera always sees something
	if not world:FindFirstChild("LandmarkEgg", true) then
		local egg = MapUtil.Part({
			Name = "LandmarkEgg",
			Parent = world:FindFirstChild("Decorations") or world,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(28, 36, 28),
			CFrame = CFrame.new(0, 22, 0),
			Color = Color3.fromRGB(255, 220, 140),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
		})
		MapUtil.Label(egg, "EGG CITY — THE NEON NEST", GameInfo.Theme.Gold, 20, 48)
		MapUtil.Light(egg, GameInfo.Theme.Gold, 2, 40)
	end

	if not interactive:FindFirstChild("ShopPad") then
		local shop = MapUtil.Part({
			Name = "ShopPad",
			Parent = interactive,
			Size = Vector3.new(16, 1.2, 12),
			CFrame = CFrame.new(0, 1.8, -40),
			Color = GameInfo.Theme.Cyan,
			Material = Enum.Material.Neon,
			CanCollide = true,
		})
		MapUtil.Label(shop, "BUY EGGS — OPEN SHOP", GameInfo.Theme.Cyan, 3, 36)
		MapUtil.Prompt(shop, "OpenShopPrompt", "Open Shop", "Egg Emporium", 22)
	end

	if not interactive:FindFirstChild("SellPad") then
		local sell = MapUtil.Part({
			Name = "SellPad",
			Parent = interactive,
			Size = Vector3.new(14, 1.2, 10),
			CFrame = CFrame.new(40, 1.8, 40),
			Color = GameInfo.Theme.Toxic,
			Material = Enum.Material.Neon,
			CanCollide = true,
		})
		MapUtil.Label(sell, "SELL EGGS", GameInfo.Theme.Toxic, 3, 36)
		MapUtil.Prompt(sell, "SellPrompt", "Sell All Eggs", "Market Stall", 14)
	end

	local plots = world:FindFirstChild("Plots")
	if not plots then
		plots = Instance.new("Folder")
		plots.Name = "Plots"
		plots.Parent = world
	end
	if #plots:GetChildren() == 0 then
		for i = 1, 8 do
			local ang = (i / 8) * math.pi * 2
			local r = 90
			local plot = Instance.new("Folder")
			plot.Name = "Plot" .. i
			plot:SetAttribute("PlotIndex", i)
			plot.Parent = plots
			local owner = Instance.new("ObjectValue")
			owner.Name = "Owner"
			owner.Parent = plot
			Instance.new("Folder", plot).Name = "Eggs"
			Instance.new("Folder", plot).Name = "Creatures"
			local nest = MapUtil.Part({
				Name = "NestPad",
				Parent = plot,
				Size = Vector3.new(22, 1, 22),
				CFrame = CFrame.new(math.cos(ang) * r, 1, math.sin(ang) * r),
				Color = Color3.fromRGB(80, 60, 50),
				Material = Enum.Material.WoodPlanks,
				CanCollide = true,
			})
			MapUtil.Label(nest, "NEST " .. i, Color3.fromRGB(255, 220, 160), 3, 28)
			local spawn = Instance.new("SpawnLocation")
			spawn.Name = "PlotSpawn"
			spawn.Anchored = true
			spawn.Duration = 0
			spawn.Neutral = true
			spawn.Size = Vector3.new(6, 1, 6)
			spawn.CFrame = nest.CFrame * CFrame.new(0, 2, 12)
			spawn.Transparency = 0.5
			spawn.Parent = plot
		end
	end

	if not world:FindFirstChild("CitySpawn", true) then
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "CitySpawn"
		spawn.Anchored = true
		spawn.Duration = 0
		spawn.Neutral = true
		spawn.Enabled = true
		spawn.Size = Vector3.new(12, 1, 12)
		spawn.CFrame = CFrame.new(0, 2.5, 30)
		spawn.Color = Color3.fromRGB(80, 200, 255)
		spawn.Parent = world
	end

	-- Unhide / fix baseplate so we don't fall forever if plates failed
	local baseplate = Workspace:FindFirstChild("Baseplate")
	if baseplate and baseplate:IsA("BasePart") then
		if not world:FindFirstChild("CityPlate", true) then
			baseplate.Transparency = 0
			baseplate.CanCollide = true
			baseplate.Position = Vector3.new(0, -10, 0)
		end
	end
end

function WorldBuilder.Build()
	local MapUtil = require(script.Parent.MapUtil)

	-- Build into a staging folder; only swap in when we have a playable core.
	-- This prevents the classic "destroy world → error → empty place" failure.
	local staging = Instance.new("Folder")
	staging.Name = "EggsAfterDarkWorld_Staging"
	staging.Parent = Workspace
	staging:SetAttribute("MapName", "EggCity_TheNeonNest")
	staging:SetAttribute("MapVersion", 11)

	local roads = nil
	local function phase(label: string, fn: () -> ())
		print("[EggsAfterDark]", label)
		local ok, err = pcall(fn)
		if not ok then
			warn("[EggsAfterDark] Phase failed:", label, err)
		end
		return ok
	end

	phase("Phase 1: Island & roads", function()
		local _, r = MapIsland.Build(staging)
		roads = r
	end)
	phase("Phase 1b: Central Plaza", function()
		MapPlaza.Build(staging)
	end)
	phase("Phase 2: Player plots", function()
		MapPlots.Build(staging, roads)
	end)
	phase("Phase 3: Major buildings", function()
		MapBuildings.Build(staging)
	end)
	phase("Phase 4: Districts", function()
		MapDistricts.BuildAll(staging)
	end)
	phase("Phase 5: Sky Nest, sewers, secrets", function()
		MapExtras.BuildAll(staging)
	end)
	phase("Phase 5b: Neon District + Black Market + city life", function()
		MapLife.Build(staging)
		local interactiveFolder = staging:FindFirstChild("InteractiveObjects")
		MapBlackMarket.Build(staging, interactiveFolder)
	end)
	phase("Phase 5c: Southern Gate", function()
		local gateFolder = Instance.new("Folder")
		gateFolder.Name = "SouthernGate"
		gateFolder.Parent = staging
		for _, side in { -1, 1 } do
			MapUtil.Part({
				Name = "GateTower",
				Parent = gateFolder,
				Size = Vector3.new(8, 28, 8),
				CFrame = CFrame.new(side * 22, 15, 175),
				Color = Color3.fromRGB(50, 55, 80),
				Material = Enum.Material.Brick,
				CanCollide = true,
			})
		end
		MapUtil.Part({
			Name = "GateArch",
			Parent = gateFolder,
			Size = Vector3.new(48, 4, 6),
			CFrame = CFrame.new(0, 26, 175),
			Color = Color3.fromRGB(80, 220, 255),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		local arch = gateFolder:FindFirstChild("GateArch")
		if arch and arch:IsA("BasePart") then
			MapUtil.Label(arch, "SOUTHERN GATE — WELCOME TO EGG CITY", Color3.fromRGB(255, 230, 140), 4, 44)
		end
		MapUtil.Part({
			Name = "GateRoad",
			Parent = gateFolder,
			Size = Vector3.new(24, 0.6, 40),
			CFrame = CFrame.new(0, 0.9, 155),
			Color = Color3.fromRGB(55, 55, 65),
			Material = Enum.Material.Asphalt,
			CanCollide = true,
		})
		local citySpawn = Instance.new("SpawnLocation")
		citySpawn.Name = "CitySpawn"
		citySpawn.Anchored = true
		citySpawn.Duration = 0
		citySpawn.Neutral = true
		citySpawn.Enabled = true
		citySpawn.Size = Vector3.new(10, 1, 10)
		citySpawn.CFrame = CFrame.new(0, 2.5, 145)
		citySpawn.Color = Color3.fromRGB(80, 200, 255)
		citySpawn.Transparency = 0.4
		citySpawn.Parent = gateFolder
		MapUtil.Label(citySpawn, "ARRIVAL", Color3.fromRGB(120, 220, 255), 2, 28)
	end)

	phase("Phase 5d: Bulletin", function()
		local plaza = staging:FindFirstChild("CentralPlaza")
		if plaza then
			local announce = MapUtil.Part({
				Name = "AnnouncementBoard",
				Parent = plaza,
				Size = Vector3.new(22, 9, 1),
				CFrame = CFrame.new(50, 8, 50),
				Color = Color3.fromRGB(25, 30, 50),
				CanCollide = true,
			})
			MapUtil.Label(announce, "CITY BULLETIN — Explore. Collect. Survive the night.", Color3.fromRGB(120, 220, 255), 5, 40)
		end
	end)

	-- Guarantee shop / sell / nests / ground even if phases failed
	ensureCorePlayable(staging, MapUtil)

	phase("Phase 6: Lighting", function()
		setupLighting()
	end)

	phase("Phase 6b: Golden egg spot", function()
		local interactive = staging:FindFirstChild("InteractiveObjects")
		if interactive and not interactive:FindFirstChild("GoldenEggSpot") then
			local goldenSpot = Instance.new("Part")
			goldenSpot.Name = "GoldenEggSpot"
			goldenSpot.Anchored = true
			goldenSpot.CanCollide = false
			goldenSpot.Size = Vector3.new(6, 0.5, 6)
			goldenSpot.CFrame = CFrame.new(0, 2.2, 0)
			goldenSpot.Color = GameInfo.Theme.Gold
			goldenSpot.Material = Enum.Material.Neon
			goldenSpot.Transparency = 0.5
			goldenSpot.Parent = interactive
			goldenSpot:SetAttribute("Interact", "GoldenEggSpot")
		end
	end)

	-- Atomic swap: only now remove the old world
	local existing = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if existing then
		existing:Destroy()
	end
	staging.Name = "EggsAfterDarkWorld"

	local partCount = 0
	for _, d in staging:GetDescendants() do
		if d:IsA("BasePart") then
			partCount += 1
		end
	end
	print(string.format("[EggsAfterDark] Egg City ready — %d parts in world", partCount))
	return staging
end

function WorldBuilder.ApplyPhaseLighting(phase: string)
	local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local isNight = phase == GameInfo.Phases.Night

	if world then
		for _, desc in world:GetDescendants() do
			if desc:IsA("BasePart") and desc:GetAttribute("NightLight") then
				local light = desc:FindFirstChildOfClass("PointLight")
				if light then
					light.Enabled = true
					light.Brightness = if isNight then 2.4 else 1.0
				end
				if desc.Material == Enum.Material.Neon then
					desc.Transparency = if isNight then math.min(desc.Transparency, 0.15) else math.max(desc.Transparency, 0.35)
				end
			end
			-- NightOnly interact prompts
			if desc:IsA("ProximityPrompt") then
				local parent = desc.Parent
				if parent and parent:GetAttribute("NightOnly") then
					desc.Enabled = isNight
				end
			end
			if desc:IsA("BasePart") and desc:GetAttribute("NightOnly") then
				local prompt = desc:FindFirstChildOfClass("ProximityPrompt")
				if prompt then
					prompt.Enabled = isNight
				end
			end
		end

		local plaza = world:FindFirstChild("CentralPlaza")
		if plaza then
			MapPlaza.SetNightMode(plaza, isNight)
		end

		for _, bm in world:GetDescendants() do
			if bm.Name == "BlackMarketPad" and bm:IsA("BasePart") then
				bm.Transparency = if isNight then 0 else 0.5
				local prompt = bm:FindFirstChildOfClass("ProximityPrompt")
				if prompt then
					prompt.Enabled = isNight
				end
			end
		end

		for _, desc in world:GetDescendants() do
			if desc:IsA("ParticleEmitter") and desc.Name == "Fireflies" then
				desc.Enabled = isNight
			end
		end

		MapLife.ApplyNight(world, isNight)
	end

	if isNight then
		-- Readable night: still moody, fewer pitch-black blind spots
		Lighting.ClockTime = 0.4
		Lighting.Brightness = 0.85
		Lighting.Ambient = Color3.fromRGB(55, 50, 75)
		Lighting.OutdoorAmbient = Color3.fromRGB(70, 65, 95)
		if atmosphere then
			atmosphere.Density = 0.28
			atmosphere.Color = Color3.fromRGB(70, 55, 95)
			atmosphere.Haze = 0.9
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.08
			cc.Contrast = 0.1
			cc.TintColor = Color3.fromRGB(210, 200, 230)
		end
	else
		Lighting.ClockTime = 14.5
		Lighting.Brightness = 2.35
		Lighting.Ambient = Color3.fromRGB(100, 102, 110)
		Lighting.OutdoorAmbient = Color3.fromRGB(120, 122, 128)
		if atmosphere then
			atmosphere.Density = 0.18
			atmosphere.Color = Color3.fromRGB(185, 200, 220)
			atmosphere.Haze = 0.22
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.06
			cc.Contrast = 0.04
			cc.TintColor = Color3.fromRGB(255, 252, 248)
		end
		-- Clear event beam daytime
		WorldBuilder.ApplyEventBeam(nil)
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

function WorldBuilder.ApplyEventBeam(color: Color3?)
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		return
	end
	MapLife.ApplyEventBeam(world, color)
end

return WorldBuilder
