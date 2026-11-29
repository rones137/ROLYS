--[[
	WorldBoot — emergency fallback ONLY.
	Does NOT build a full box city up front (that raced WorldBuilder and
	overwrote the concept map with crude cubes + daytime lighting).

	Order:
	1. Wait briefly for WorldBuilder (rich Neon Nest map).
	2. If a rich city is already present, do nothing.
	3. Only then build a minimal playable fallback.
]]

local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

local RICH_VERSION = 16

local function part(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = if props.CanCollide == nil then true else props.CanCollide
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.fromRGB(200, 200, 210)
	p.Size = props.Size or Vector3.new(4, 1, 4)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Part"
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if props.Shape then
		p.Shape = props.Shape
	end
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	p.Parent = props.Parent
	return p
end

local function label(adornee, text, color, height, sizeY)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset(220, sizeY or 40)
	bb.StudsOffset = Vector3.new(0, height or 4, 0)
	bb.AlwaysOnTop = true
	bb.MaxDistance = 400
	bb.Parent = adornee
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.fromScale(1, 1)
	t.Font = Enum.Font.GothamBold
	t.TextScaled = true
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.4
	t.Text = text
	t.Parent = bb
	return bb
end

local function isRichCity(world: Instance?): boolean
	if not world then
		return false
	end
	local ver = world:GetAttribute("MapVersion")
	local name = tostring(world:GetAttribute("MapName") or "")
	if typeof(ver) == "number" and ver >= RICH_VERSION then
		return true
	end
	if string.find(name, "NeonNest", 1, true) then
		return true
	end
	-- Hero landmarks mean WorldBuilder + HeroLandmarks finished
	if world:FindFirstChild("Moat") or world:FindFirstChild("SkyNest") then
		local sky = world:FindFirstChild("SkyNest")
		if sky and (sky:FindFirstChild("CloudCastle") or sky:FindFirstChild("CloudIsland")) then
			return true
		end
	end
	if world:FindFirstChild("Buildings") and world:FindFirstChild("Plots") then
		local parts = 0
		for _, d in world:GetDescendants() do
			if d:IsA("BasePart") then
				parts += 1
				if parts >= 200 then
					return true
				end
			end
		end
	end
	return false
end

local function stripPreviewJunk(world: Instance)
	for _, name in { "PressPlaySign", "PreviewEgg", "LandmarkEgg" } do
		local inst = world:FindFirstChild(name, true)
		if inst and (inst.Name == "PressPlaySign" or inst.Name == "PreviewEgg") then
			inst:Destroy()
		end
	end
end

local function applyCozyNight()
	Lighting.ClockTime = 20
	Lighting.Brightness = 2.45
	Lighting.Ambient = Color3.fromRGB(85, 88, 125)
	Lighting.OutdoorAmbient = Color3.fromRGB(115, 118, 155)
	Lighting.FogColor = Color3.fromRGB(50, 55, 90)
	Lighting.FogStart = 220
	Lighting.FogEnd = 900
	pcall(function()
		Lighting.Technology = Enum.Technology.Future
	end)
end

local function buildMinimalFallback()
	-- Destroy any stale edit-preview / boot leftovers
	for _, child in Workspace:GetChildren() do
		if child.Name == "EggsAfterDarkWorld" or child.Name == "EggsAfterDarkWorld_BootStaging" then
			if not isRichCity(child) then
				child:Destroy()
			end
		end
	end

	if isRichCity(Workspace:FindFirstChild("EggsAfterDarkWorld")) then
		print("[EggsAfterDark] WorldBoot: rich city present — no fallback needed")
		applyCozyNight()
		return
	end

	warn("[EggsAfterDark] WorldBoot: building MINIMAL fallback (WorldBuilder did not produce a rich city)")

	local staging = Instance.new("Folder")
	staging.Name = "EggsAfterDarkWorld"
	staging:SetAttribute("MapName", "EggCity_BootFallback")
	staging:SetAttribute("MapVersion", 1)
	staging.Parent = Workspace

	local terrain = Instance.new("Folder")
	terrain.Name = "Terrain"
	terrain.Parent = staging

	part({
		Name = "CityPlate",
		Parent = terrain,
		Size = Vector3.new(520, 3, 520),
		CFrame = CFrame.new(0, -0.5, 0),
		Color = Color3.fromRGB(70, 160, 90),
		Material = Enum.Material.Grass,
	})

	local egg = part({
		Name = "LandmarkEgg",
		Parent = staging,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(22, 28, 22),
		CFrame = CFrame.new(0, 16, 0),
		Color = Color3.fromRGB(255, 210, 100),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	label(egg, "EGG CITY — SAFE MODE (rebuild failed)", Color3.fromRGB(255, 230, 140), 18, 44)

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "CitySpawn"
	spawn.Anchored = true
	spawn.Duration = 0
	spawn.Neutral = true
	spawn.Enabled = true
	spawn.Size = Vector3.new(14, 1, 14)
	spawn.CFrame = CFrame.new(0, 2.5, 240)
	spawn.Color = Color3.fromRGB(80, 200, 255)
	spawn.Parent = staging
	label(spawn, "SPAWN", Color3.fromRGB(120, 220, 255), 3, 28)

	-- Minimal plots so gameplay can attach
	local plots = Instance.new("Folder")
	plots.Name = "Plots"
	plots.Parent = staging
	local nestPos = {
		{ 0, -300 },
		{ 212, -212 },
		{ 300, 0 },
		{ 212, 212 },
		{ 0, 300 },
		{ -212, 212 },
		{ -300, 0 },
		{ -212, -212 },
	}
	for i, xz in nestPos do
		local plot = Instance.new("Folder")
		plot.Name = "Plot" .. i
		plot.Parent = plots
		Instance.new("Folder", plot).Name = "Eggs"
		Instance.new("Folder", plot).Name = "Creatures"
		local nest = part({
			Name = "NestPad",
			Parent = plot,
			Size = Vector3.new(24, 1, 24),
			CFrame = CFrame.new(xz[1], 1.5, xz[2]),
			Color = Color3.fromRGB(80, 60, 50),
			Material = Enum.Material.WoodPlanks,
		})
		label(nest, "NEST " .. i, Color3.fromRGB(255, 220, 160), 3, 28)
		local owner = Instance.new("ObjectValue")
		owner.Name = "Owner"
		owner.Parent = plot
	end

	local interactive = Instance.new("Folder")
	interactive.Name = "InteractiveObjects"
	interactive.Parent = staging
	local shop = part({
		Name = "ShopPad",
		Parent = interactive,
		Size = Vector3.new(16, 1.2, 12),
		CFrame = CFrame.new(0, 1.8, -125),
		Color = Color3.fromRGB(80, 200, 255),
		Material = Enum.Material.Neon,
	})
	shop:SetAttribute("Interact", "Shop")
	label(shop, "SHOP", Color3.fromRGB(120, 220, 255), 3, 32)
	local sell = part({
		Name = "SellPad",
		Parent = interactive,
		Size = Vector3.new(16, 1.2, 12),
		CFrame = CFrame.new(85, 1.8, 85),
		Color = Color3.fromRGB(255, 210, 60),
		Material = Enum.Material.Neon,
	})
	sell:SetAttribute("Interact", "Sell")
	label(sell, "SELL", Color3.fromRGB(255, 230, 120), 3, 32)

	applyCozyNight()
	print("[EggsAfterDark] WorldBoot minimal fallback ready")
end

-- Clean edit-preview junk immediately
do
	local preview = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if preview then
		local name = tostring(preview:GetAttribute("MapName") or "")
		local ver = preview:GetAttribute("MapVersion")
		if name == "EggCity_EditPreview" or ver == 0 then
			stripPreviewJunk(preview)
			-- Leave it for WorldBuilder to replace; don't promote preview as final
		end
	end
end

-- Wait for WorldBuilder, then fallback only if needed
task.spawn(function()
	for _ = 1, 40 do -- ~8 seconds
		task.wait(0.2)
		local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
		if isRichCity(world) then
			print("[EggsAfterDark] WorldBoot: rich Neon Nest city detected — standing down")
			applyCozyNight()
			-- Remove any duplicate boot staging leftovers
			local boot = Workspace:FindFirstChild("EggsAfterDarkWorld_BootStaging")
			if boot then
				boot:Destroy()
			end
			-- If multiple EggsAfterDarkWorld folders exist, keep the richest
			local worlds = {}
			for _, child in Workspace:GetChildren() do
				if child.Name == "EggsAfterDarkWorld" then
					table.insert(worlds, child)
				end
			end
			if #worlds > 1 then
				table.sort(worlds, function(a, b)
					local va = if typeof(a:GetAttribute("MapVersion")) == "number" then a:GetAttribute("MapVersion") else 0
					local vb = if typeof(b:GetAttribute("MapVersion")) == "number" then b:GetAttribute("MapVersion") else 0
					return va > vb
				end)
				for i = 2, #worlds do
					worlds[i]:Destroy()
				end
			end
			return
		end
	end
	local ok, err = pcall(buildMinimalFallback)
	if not ok then
		warn("[EggsAfterDark] WorldBoot fallback FAILED:", err)
	end
end)
