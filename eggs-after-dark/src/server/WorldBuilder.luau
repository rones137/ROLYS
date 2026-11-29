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

function WorldBuilder.Build()
	local existing = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if existing then
		existing:Destroy()
	end

	local world = Instance.new("Folder")
	world.Name = "EggsAfterDarkWorld"
	world.Parent = Workspace

	-- Tag for debugging / tools
	world:SetAttribute("MapName", "EggCity_TheNeonNest")
	world:SetAttribute("MapVersion", 9)

	print("[EggsAfterDark] Building Egg City — Phase 1: Island & roads...")
	local _, roads = MapIsland.Build(world)

	print("[EggsAfterDark] Phase 1b: Central Plaza...")
	MapPlaza.Build(world)

	print("[EggsAfterDark] Phase 2: Player plots...")
	MapPlots.Build(world, roads)

	print("[EggsAfterDark] Phase 3: Major buildings...")
	MapBuildings.Build(world)

	print("[EggsAfterDark] Phase 4: Districts...")
	MapDistricts.BuildAll(world)

	print("[EggsAfterDark] Phase 5: Sky Nest, sewers, secrets...")
	MapExtras.BuildAll(world)

	print("[EggsAfterDark] Phase 5b: Neon District + Black Market + city life...")
	MapLife.Build(world)
	local interactiveFolder = world:FindFirstChild("InteractiveObjects")
	MapBlackMarket.Build(world, interactiveFolder)

	-- Southern Gate landmark (spawn approach)
	local decorations = world:FindFirstChild("Decorations") or world
	local gateFolder = Instance.new("Folder")
	gateFolder.Name = "SouthernGate"
	gateFolder.Parent = world
	local MapUtil = require(script.Parent.MapUtil)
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
	MapUtil.Label(gateFolder:FindFirstChild("GateArch") :: BasePart, "SOUTHERN GATE — WELCOME TO EGG CITY", Color3.fromRGB(255, 230, 140), 4, 44)
	MapUtil.Part({
		Name = "GateRoad",
		Parent = gateFolder,
		Size = Vector3.new(24, 0.6, 40),
		CFrame = CFrame.new(0, 0.9, 155),
		Color = Color3.fromRGB(55, 55, 65),
		Material = Enum.Material.Asphalt,
		CanCollide = true,
	})
	-- City arrival spawn (before plot assign / visitors)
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

	-- Plaza announcement board (event text)
	local plaza = world:FindFirstChild("CentralPlaza")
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

	print("[EggsAfterDark] Phase 6: Lighting...")
	setupLighting()

	-- Golden egg spot at plaza for events
	local interactive = world:FindFirstChild("InteractiveObjects")
	if interactive then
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

	print("[EggsAfterDark] Egg City build complete.")
	return world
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
