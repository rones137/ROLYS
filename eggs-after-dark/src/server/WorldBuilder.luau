local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local WorldBuilder = {}

local function part(props): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = props.CanCollide ~= false
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.fromRGB(60, 60, 70)
	p.Size = props.Size or Vector3.new(4, 1, 4)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Part"
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	p.Parent = props.Parent
	return p
end

local function billboard(parent: Instance, text: string, color: Color3, sizeY: number?)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset(200, sizeY or 40)
	bb.StudsOffset = Vector3.new(0, 3, 0)
	bb.AlwaysOnTop = true
	bb.Parent = parent

	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextColor3 = color
	label.TextStrokeTransparency = 0.5
	label.Text = text
	label.Parent = bb
	return bb
end

function WorldBuilder.Build()
	local existing = Workspace:FindFirstChild("EggsAfterDarkWorld")
	if existing then
		existing:Destroy()
	end

	local world = Instance.new("Folder")
	world.Name = "EggsAfterDarkWorld"
	world.Parent = Workspace

	part({
		Name = "PlazaFloor",
		Parent = world,
		Size = Vector3.new(80, 1, 80),
		CFrame = CFrame.new(0, 0.5, 0),
		Color = Color3.fromRGB(35, 30, 55),
		Material = Enum.Material.Asphalt,
	})

	local plaza = part({
		Name = "PlazaCenter",
		Parent = world,
		Size = Vector3.new(24, 1.2, 24),
		CFrame = CFrame.new(0, 1.1, 0),
		Color = Color3.fromRGB(70, 40, 120),
		Material = Enum.Material.Neon,
	})
	billboard(plaza, "EGGS AFTER DARK", Color3.fromRGB(255, 230, 120), 48)

	local shop = part({
		Name = "ShopPad",
		Parent = world,
		Size = Vector3.new(18, 1.2, 12),
		CFrame = CFrame.new(0, 1.1, -28),
		Color = Color3.fromRGB(40, 90, 140),
		Material = Enum.Material.Neon,
	})
	billboard(shop, "EGG SHOP — open HUD to buy", Color3.fromRGB(120, 220, 255))

	local sellPad = part({
		Name = "SellPad",
		Parent = world,
		Size = Vector3.new(14, 1.2, 10),
		CFrame = CFrame.new(0, 1.1, 28),
		Color = Color3.fromRGB(40, 140, 80),
		Material = Enum.Material.Neon,
	})
	billboard(sellPad, "SELL EGGS", Color3.fromRGB(140, 255, 170))

	local sellPrompt = Instance.new("ProximityPrompt")
	sellPrompt.Name = "SellPrompt"
	sellPrompt.ActionText = "Sell All Eggs"
	sellPrompt.ObjectText = "Market"
	sellPrompt.HoldDuration = 0.4
	sellPrompt.MaxActivationDistance = 14
	sellPrompt.RequiresLineOfSight = false
	sellPrompt.Parent = sellPad

	local plotsFolder = Instance.new("Folder")
	plotsFolder.Name = "Plots"
	plotsFolder.Parent = world

	local plotCount = GameInfo.PlotCount
	local radius = GameInfo.PlotRadius
	for i = 1, plotCount do
		local angle = ((i - 1) / plotCount) * math.pi * 2
		local x = math.cos(angle) * radius
		local z = math.sin(angle) * radius

		local plot = Instance.new("Folder")
		plot.Name = "Plot" .. i
		plot.Parent = plotsFolder

		local pad = part({
			Name = "NestPad",
			Parent = plot,
			Size = Vector3.new(22, 1, 22),
			CFrame = CFrame.new(x, 1, z),
			Color = Color3.fromRGB(45, 45, 60),
			Material = Enum.Material.Slate,
		})
		pad:SetAttribute("PlotIndex", i)

		local marker = part({
			Name = "NestMarker",
			Parent = plot,
			Size = Vector3.new(4, 0.6, 4),
			CFrame = CFrame.new(x, 1.6, z),
			Color = Color3.fromRGB(255, 120, 80),
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		marker:SetAttribute("PlotIndex", i)

		local ownerValue = Instance.new("ObjectValue")
		ownerValue.Name = "Owner"
		ownerValue.Parent = plot

		local eggsFolder = Instance.new("Folder")
		eggsFolder.Name = "Eggs"
		eggsFolder.Parent = plot

		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlotSpawn"
		spawn.Anchored = true
		spawn.Duration = 0
		spawn.Neutral = true
		spawn.Size = Vector3.new(6, 1, 6)
		spawn.CFrame = CFrame.new(x, 2.2, z - 8)
		spawn.Color = Color3.fromRGB(90, 90, 110)
		spawn.Transparency = 0.35
		spawn.Parent = plot

		billboard(marker, "Nest " .. i, Color3.fromRGB(255, 200, 160), 32)
	end

	Lighting.ClockTime = 14
	Lighting.Brightness = 2
	Lighting.Ambient = Color3.fromRGB(80, 80, 90)
	Lighting.OutdoorAmbient = Color3.fromRGB(90, 90, 100)

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
	if not atmosphere then
		atmosphere = Instance.new("Atmosphere")
		atmosphere.Parent = Lighting
	end
	atmosphere.Density = 0.25
	atmosphere.Color = Color3.fromRGB(200, 200, 220)

	local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
	if not cc then
		cc = Instance.new("ColorCorrectionEffect")
		cc.Name = "EggsAfterDarkCC"
		cc.Parent = Lighting
	end
	;(cc :: ColorCorrectionEffect).Saturation = 0.1
	;(cc :: ColorCorrectionEffect).Contrast = 0.05
	;(cc :: ColorCorrectionEffect).TintColor = Color3.fromRGB(255, 255, 255)

	return world
end

function WorldBuilder.ApplyPhaseLighting(phase: string)
	local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")

	if phase == GameInfo.Phases.Night then
		Lighting.ClockTime = 0
		Lighting.Brightness = 0.6
		Lighting.Ambient = Color3.fromRGB(20, 10, 40)
		Lighting.OutdoorAmbient = Color3.fromRGB(30, 15, 55)
		if atmosphere then
			atmosphere.Density = 0.45
			atmosphere.Color = Color3.fromRGB(40, 20, 80)
			atmosphere.Haze = 2
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.35
			cc.Contrast = 0.2
			cc.TintColor = Color3.fromRGB(180, 140, 255)
		end
	else
		Lighting.ClockTime = 14
		Lighting.Brightness = 2.2
		Lighting.Ambient = Color3.fromRGB(90, 90, 100)
		Lighting.OutdoorAmbient = Color3.fromRGB(110, 110, 120)
		if atmosphere then
			atmosphere.Density = 0.2
			atmosphere.Color = Color3.fromRGB(210, 210, 230)
			atmosphere.Haze = 0
		end
		if cc and cc:IsA("ColorCorrectionEffect") then
			cc.Saturation = 0.15
			cc.Contrast = 0.05
			cc.TintColor = Color3.fromRGB(255, 255, 255)
		end
	end
end

return WorldBuilder
