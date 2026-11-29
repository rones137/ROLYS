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
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local MapIsland = require(script.Parent.MapIsland)
local MapPlaza = require(script.Parent.MapPlaza)
local MapRoads = require(script.Parent.MapRoads)
local MapBuildings = require(script.Parent.MapBuildings)
local MapPlots = require(script.Parent.MapPlots)
local MapDistricts = require(script.Parent.MapDistricts)
local MapExtras = require(script.Parent.MapExtras)
local MapLife = require(script.Parent.MapLife)
local MapBlackMarket = require(script.Parent.MapBlackMarket)
local ConceptPolish = require(script.Parent.ConceptPolish)
local HeroLandmarks = require(script.Parent.HeroLandmarks)
local VisualQuality = require(script.Parent.VisualQuality)

local WorldBuilder = {}

local function setupLighting()
	local L = MasterLayout.Lighting
	pcall(function()
		Lighting.Technology = Enum.Technology.Future
	end)
	-- Cozy readable night by default (Eggs After Dark)
	Lighting.Brightness = L.Brightness
	Lighting.ClockTime = L.ClockTime
	Lighting.Ambient = L.Ambient
	Lighting.OutdoorAmbient = L.OutdoorAmbient
	Lighting.GlobalShadows = true
	Lighting.EnvironmentDiffuseScale = 0.55
	Lighting.EnvironmentSpecularScale = 0.4
	Lighting.FogColor = L.FogColor
	Lighting.FogStart = 220
	Lighting.FogEnd = 900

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
	bloom.Intensity = L.BloomIntensity
	bloom.Size = L.BloomSize
	bloom.Threshold = L.BloomThreshold

	local rays = ensure("SunRaysEffect", "EggsSunRays") :: SunRaysEffect
	rays.Intensity = 0.05
	rays.Spread = 0.4

	local cc = ensure("ColorCorrectionEffect", "EggsAfterDarkCC") :: ColorCorrectionEffect
	cc.Saturation = L.Saturation
	cc.Contrast = L.Contrast
	cc.TintColor = L.Tint

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if not atmosphere then
		atmosphere = Instance.new("Atmosphere")
		atmosphere.Parent = Lighting
	end
	atmosphere.Density = L.AtmosphereDensity
	atmosphere.Color = L.AtmosphereColor
	atmosphere.Haze = 0.4
	atmosphere.Glare = 0.15

	local sky = Lighting:FindFirstChildOfClass("Sky")
	if not sky then
		sky = Instance.new("Sky")
		sky.Parent = Lighting
	end
	sky.CelestialBodiesShown = true
	sky.StarCount = 4000
	sky.MoonAngularSize = 6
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
		local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
		for _, nestDef in MasterLayout.Nests do
			local plot = Instance.new("Folder")
			plot.Name = "Plot" .. nestDef.Id
			plot:SetAttribute("PlotIndex", nestDef.Id)
			plot.Parent = plots
			local owner = Instance.new("ObjectValue")
			owner.Name = "Owner"
			owner.Parent = plot
			Instance.new("Folder", plot).Name = "Eggs"
			Instance.new("Folder", plot).Name = "Creatures"
			local nest = MapUtil.Part({
				Name = "NestPad",
				Parent = plot,
				Size = Vector3.new(24, 1, 24),
				CFrame = CFrame.new(nestDef.X, 1.5, nestDef.Z),
				Color = Color3.fromRGB(80, 60, 50),
				Material = Enum.Material.WoodPlanks,
				CanCollide = true,
			})
			MapUtil.Label(nest, "NEST " .. nestDef.Id, nestDef.Accent or Color3.fromRGB(255, 220, 160), 3, 28)
			local spawn = Instance.new("SpawnLocation")
			spawn.Name = "PlotSpawn"
			spawn.Anchored = true
			spawn.Duration = 0
			spawn.Neutral = true
			spawn.Size = Vector3.new(6, 1, 6)
			spawn.CFrame = nest.CFrame * CFrame.new(0, 2, 14)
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
	staging:SetAttribute("MapName", MasterLayout.MapName)
	staging:SetAttribute("MapVersion", MasterLayout.Version)

	local roads = nil
	local function phase(label: string, fn: () -> ())
		print("[EggsAfterDark]", label)
		local ok, err = pcall(fn)
		if not ok then
			warn("[EggsAfterDark] Phase failed:", label, err)
		end
		return ok
	end

	phase("Phase 1: Island terrain", function()
		local _, r = MapIsland.Build(staging)
		roads = r
	end)
	phase("Phase 1b: Road network", function()
		MapRoads.Build(staging)
	end)
	phase("Phase 1c: Central Plaza", function()
		MapPlaza.Build(staging)
	end)
	phase("Phase 2: Player nests", function()
		MapPlots.Build(staging, roads or staging:FindFirstChild("Roads"))
	end)
	phase("Phase 3: Buildings + pads + gate", function()
		MapBuildings.Build(staging)
	end)
	phase("Phase 4: Outer districts", function()
		MapDistricts.BuildAll(staging)
	end)
	phase("Phase 5: Sky Nest, sewers, secrets", function()
		MapExtras.BuildAll(staging)
	end)
	phase("Phase 5b: City life + Black Market alley", function()
		MapLife.Build(staging)
		local interactiveFolder = staging:FindFirstChild("InteractiveObjects")
		MapBlackMarket.Build(staging, interactiveFolder)
	end)

	-- Guarantee shop / sell / nests / ground even if phases failed
	ensureCorePlayable(staging, MapUtil)

	phase("Phase 6: Cozy night lighting", function()
		setupLighting()
	end)

	phase("Phase 6b: Daily rewards + golden pad", function()
		local interactive = staging:FindFirstChild("InteractiveObjects")
		if not interactive then
			interactive = Instance.new("Folder")
			interactive.Name = "InteractiveObjects"
			interactive.Parent = staging
		end
		if not interactive:FindFirstChild("GoldenEggSpot") then
			local goldenSpot = Instance.new("Part")
			goldenSpot.Name = "GoldenEggSpot"
			goldenSpot.Anchored = true
			goldenSpot.CanCollide = false
			goldenSpot.Size = Vector3.new(6, 0.5, 6)
			goldenSpot.CFrame = CFrame.new(-40, 2.2, -140)
			goldenSpot.Color = GameInfo.Theme.Gold
			goldenSpot.Material = Enum.Material.Neon
			goldenSpot.Transparency = 0.45
			goldenSpot.Parent = interactive
			goldenSpot:SetAttribute("Interact", "GoldenEggSpot")
		end
		if not interactive:FindFirstChild("DailyRewardPad") then
			local daily = MapUtil.Part({
				Name = "DailyRewardPad",
				Parent = interactive,
				Size = Vector3.new(14, 1.2, 12),
				CFrame = MasterLayout.CF(MasterLayout.Attractions.DailyRewards, 1.8),
				Color = GameInfo.Theme.Gold,
				Material = Enum.Material.Neon,
				CanCollide = true,
			})
			MapUtil.Label(daily, "DAILY REWARDS", GameInfo.Theme.Gold, 3, 34)
			MapUtil.Prompt(daily, "ClaimDailyPrompt", "Claim Daily", "Rewards", 16)
			MapUtil.Light(daily, GameInfo.Theme.Gold, 2, 26)
		end
	end)

	phase("Phase 7: Concept-art polish (mushrooms, lighthouse, crystals…)", function()
		ConceptPolish.Apply(staging)
	end)

	phase("Phase 8: Hero landmarks (moat, fortress gate, market canopy…)", function()
		HeroLandmarks.Apply(staging)
	end)

	phase("Phase 9: Visual quality (dense lamps, pines, plaza, night)", function()
		VisualQuality.Apply(staging)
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

	local L = MasterLayout.Lighting
	if isNight then
		-- Readable cozy night — never pitch black
		Lighting.ClockTime = L.ClockTime
		Lighting.Brightness = L.Brightness
		Lighting.Ambient = L.Ambient
		Lighting.OutdoorAmbient = L.OutdoorAmbient
		if atmosphere then
			atmosphere.Density = L.AtmosphereDensity
			atmosphere.Color = L.AtmosphereColor
			atmosphere.Haze = 0.45
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = L.Saturation
			cc.Contrast = L.Contrast
			cc.TintColor = L.Tint
		end
	else
		-- Soft dusk market (still branded “After Dark” but brighter)
		Lighting.ClockTime = 17.5
		Lighting.Brightness = 2.4
		Lighting.Ambient = Color3.fromRGB(110, 105, 130)
		Lighting.OutdoorAmbient = Color3.fromRGB(130, 125, 150)
		if atmosphere then
			atmosphere.Density = 0.18
			atmosphere.Color = Color3.fromRGB(160, 150, 200)
			atmosphere.Haze = 0.25
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.06
			cc.Contrast = 0.04
			cc.TintColor = Color3.fromRGB(255, 245, 255)
		end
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
