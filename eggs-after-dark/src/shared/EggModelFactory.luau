-- Procedural egg visuals per 15-rank look. No invented asset IDs.
-- Rank 8+ glow. Glitched flickers. Secret cycles colors. Materials stay restrained.

local GameInfo = require(script.Parent:WaitForChild("GameInfo"))
local Mutations = require(script.Parent:WaitForChild("Mutations"))

local EggModelFactory = {}

local MATERIAL_MAP = {
	SmoothPlastic = Enum.Material.SmoothPlastic,
	Glass = Enum.Material.Glass,
	Metal = Enum.Material.Metal,
	Marble = Enum.Material.Marble,
	Slate = Enum.Material.Slate,
	ForceField = Enum.Material.ForceField,
}

local function part(props): BasePart
	local p = Instance.new("Part")
	p.Anchored = props.Anchored ~= false
	p.CanCollide = props.CanCollide == true
	p.CanQuery = true
	p.CanTouch = false
	p.Massless = true
	p.Material = props.Material or Enum.Material.SmoothPlastic
	p.Color = props.Color or Color3.new(1, 1, 1)
	p.Size = props.Size or Vector3.new(1, 1, 1)
	p.CFrame = props.CFrame or CFrame.new()
	p.Name = props.Name or "Part"
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CastShadow = props.CastShadow == true
	if props.Shape then
		p.Shape = props.Shape
	end
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	p.Parent = props.Parent
	return p
end

local function weld(a: BasePart, b: BasePart)
	local w = Instance.new("WeldConstraint")
	w.Part0 = a
	w.Part1 = b
	w.Parent = b
end

local function softHighlight(model: Model, fill: Color3, outline: Color3, fillT: number?)
	local highlight = Instance.new("Highlight")
	highlight.FillColor = fill
	highlight.OutlineColor = outline
	highlight.FillTransparency = fillT or 0.82
	highlight.OutlineTransparency = 0.35
	highlight.Parent = model
	return highlight
end

local function addSpeckles(model: Model, body: BasePart, color: Color3, count: number)
	for i = 1, count do
		local spot = part({
			Name = "Speckle" .. i,
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(0.22, 0.18, 0.22),
			Color = color,
			Material = Enum.Material.SmoothPlastic,
			CFrame = body.CFrame
				* CFrame.Angles(math.rad(i * 47), math.rad(i * 71), math.rad(i * 19))
				* CFrame.new(0, 0, 1.05),
		})
		weld(body, spot)
	end
end

local function addVeinLines(model: Model, body: BasePart, color: Color3)
	for i = 1, 3 do
		local vein = part({
			Name = "Vein" .. i,
			Parent = model,
			Size = Vector3.new(0.08, 1.6, 0.08),
			Color = color,
			Material = Enum.Material.SmoothPlastic,
			Transparency = 0.15,
			CFrame = body.CFrame * CFrame.Angles(0, math.rad(i * 60), math.rad(12 + i * 8)) * CFrame.new(0.95, 0, 0),
		})
		weld(body, vein)
	end
end

local function addSparkles(body: BasePart, color: Color3, rate: number)
	local att = Instance.new("Attachment")
	att.Name = "SparkAtt"
	att.Parent = body
	local pe = Instance.new("ParticleEmitter")
	pe.Name = "Sparkles"
	pe.Rate = rate
	pe.Lifetime = NumberRange.new(0.6, 1.2)
	pe.Speed = NumberRange.new(0.2, 0.8)
	pe.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.12),
		NumberSequenceKeypoint.new(1, 0),
	})
	pe.Color = ColorSequence.new(color)
	pe.LightEmission = 0.35
	pe.SpreadAngle = Vector2.new(40, 40)
	pe.Parent = att
	return pe
end

local function addOrbitRunes(model: Model, body: BasePart, color: Color3)
	for i = 1, 4 do
		local rune = part({
			Name = "Rune" .. i,
			Parent = model,
			Size = Vector3.new(0.35, 0.12, 0.35),
			Color = color,
			Material = Enum.Material.Neon,
			Transparency = 0.25,
			CFrame = body.CFrame * CFrame.Angles(0, math.rad(i * 90), 0) * CFrame.new(1.6, 0.4, 0),
		})
		weld(body, rune)
	end
end

local function addHalo(model: Model, body: BasePart, color: Color3, y: number?)
	local halo = part({
		Name = "Halo",
		Parent = model,
		Size = Vector3.new(2.6, 0.12, 2.6),
		Color = color,
		Material = Enum.Material.Neon,
		Transparency = 0.35,
		CFrame = body.CFrame * CFrame.new(0, y or 1.6, 0),
	})
	weld(body, halo)
	return halo
end

local function addCracks(model: Model, body: BasePart, color: Color3)
	for i = 1, 4 do
		local crack = part({
			Name = "Crack" .. i,
			Parent = model,
			Size = Vector3.new(0.08, 1.4, 0.08),
			Color = color,
			Material = Enum.Material.Neon,
			Transparency = 0.2,
			CFrame = body.CFrame * CFrame.Angles(math.rad(i * 35), math.rad(i * 55), 0) * CFrame.new(0.95, 0, 0),
		})
		weld(body, crack)
	end
end

local function addGearEtch(model: Model, body: BasePart, color: Color3)
	for i = 1, 3 do
		local gear = part({
			Name = "Gear" .. i,
			Parent = model,
			Size = Vector3.new(0.7, 0.1, 0.7),
			Color = color,
			Material = Enum.Material.Metal,
			Transparency = 0.2,
			CFrame = body.CFrame * CFrame.Angles(math.rad(20 * i), math.rad(i * 40), 0) * CFrame.new(0, -0.2 + i * 0.35, 1.05),
		})
		weld(body, gear)
	end
end

local function addGlow(body: BasePart, color: Color3, brightness: number?)
	local light = Instance.new("PointLight")
	light.Name = "RankGlow"
	light.Color = color
	light.Brightness = brightness or 1.1
	light.Range = 10
	light.Parent = body
	return light
end

local function startFlicker(model: Model, body: BasePart, c1: Color3, c2: Color3)
	task.defer(function()
		local t = 0
		while model.Parent and body.Parent do
			t += 1
			if t % 3 == 0 then
				body.Color = if body.Color == c1 then c2 else c1
				body.Transparency = if body.Transparency < 0.2 then 0.35 else 0.05
			end
			-- Ghost duplicate stutter
			local ghost = model:FindFirstChild("GlitchGhost")
			if ghost and ghost:IsA("BasePart") then
				ghost.CFrame = body.CFrame * CFrame.new(0.35 * math.sin(os.clock() * 9), 0, 0)
				ghost.Color = if body.Color == c1 then c2 else c1
			end
			task.wait(0.12)
		end
	end)
end

local function startColorCycle(body: BasePart)
	task.defer(function()
		local hue = 0
		while body.Parent do
			hue = (hue + 0.01) % 1
			body.Color = Color3.fromHSV(hue, 0.55, 0.95)
			task.wait(0.08)
		end
	end)
end

function EggModelFactory.Create(rarityId: string, mutationId: string?, value: number?): Model
	local rarity = GameInfo.GetRarity(rarityId)
	local mutation = Mutations.Get(mutationId or "Normal")
	local model = Instance.new("Model")
	model.Name = rarity.Id .. "_" .. mutation.Id .. "_Egg"

	local mat = MATERIAL_MAP[rarity.Material or "SmoothPlastic"] or Enum.Material.SmoothPlastic
	-- Proper egg silhouette: wider lower body + mid + narrow tip (not a single ball)
	local body = part({
		Name = "EggBody",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.35, 2.45, 2.35),
		Color = rarity.Color,
		Material = mat,
		CastShadow = true,
	})
	model.PrimaryPart = body

	local mid = part({
		Name = "EggMid",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.0, 2.05, 2.0),
		Color = rarity.Color:Lerp(Color3.new(1, 1, 1), 0.05),
		Material = mat,
		CFrame = body.CFrame * CFrame.new(0, 0.75, 0),
	})
	weld(body, mid)

	local tip = part({
		Name = "EggTip",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.35, 1.45, 1.35),
		Color = rarity.Color:Lerp(Color3.new(1, 1, 1), 0.14),
		Material = mat,
		CFrame = body.CFrame * CFrame.new(0, 1.55, 0),
	})
	weld(body, tip)

	local rank = rarity.Rank or 1
	local accent = rarity.Accent or rarity.Color

	if rank == 1 then
		addSpeckles(model, body, accent, 5)
	elseif rank == 2 then
		addVeinLines(model, body, accent)
	elseif rank == 3 then
		addSparkles(body, Color3.fromRGB(245, 250, 255), 4)
		body.Reflectance = 0.15
	elseif rank == 4 then
		local aura = part({
			Name = "GalaxyAura",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(2.8, 3.4, 2.8),
			Color = accent,
			Material = Enum.Material.ForceField,
			Transparency = 0.72,
			CFrame = body.CFrame,
		})
		weld(body, aura)
	elseif rank == 5 then
		body.Reflectance = 0.35
		addSparkles(body, accent, 3)
		local flame = part({
			Name = "GoldFlame",
			Parent = model,
			Size = Vector3.new(1.8, 0.4, 1.8),
			Color = accent,
			Material = Enum.Material.Neon,
			Transparency = 0.45,
			CFrame = body.CFrame * CFrame.new(0, -1.1, 0),
		})
		weld(body, flame)
	elseif rank == 6 then
		addCracks(model, body, accent)
		body.Reflectance = 0.25
		addSparkles(body, accent, 5)
	elseif rank == 7 then
		addOrbitRunes(model, body, accent)
	elseif rank == 8 then
		addCracks(model, body, accent)
		addSparkles(body, accent, 6)
	elseif rank == 9 then
		addHalo(model, body, accent, 1.7)
		addSparkles(body, Color3.fromRGB(255, 250, 230), 4)
	elseif rank == 10 then
		-- Inner nebula sphere
		local nebula = part({
			Name = "NebulaCore",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(1.2, 1.2, 1.2),
			Color = accent,
			Material = Enum.Material.Neon,
			Transparency = 0.35,
			CFrame = body.CFrame,
		})
		weld(body, nebula)
		for i = 1, 3 do
			local planet = part({
				Name = "Planet" .. i,
				Parent = model,
				Shape = Enum.PartType.Ball,
				Size = Vector3.new(0.35, 0.35, 0.35),
				Color = Color3.fromRGB(160 + i * 20, 170, 210),
				CFrame = body.CFrame * CFrame.Angles(0, math.rad(i * 120), 0) * CFrame.new(1.5, 0.2, 0),
			})
			weld(body, planet)
		end
	elseif rank == 11 then
		addHalo(model, body, accent, 1.85)
		addSparkles(body, accent, 7)
		body.Reflectance = 0.4
	elseif rank == 12 then
		local ghost = part({
			Name = "GlitchGhost",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(2.0, 2.6, 2.0),
			Color = accent,
			Material = Enum.Material.ForceField,
			Transparency = 0.55,
			CFrame = body.CFrame * CFrame.new(0.4, 0, 0),
		})
		weld(body, ghost)
		startFlicker(model, body, rarity.Color, accent)
	elseif rank == 13 then
		addGearEtch(model, body, accent)
		body.Reflectance = 0.5
	elseif rank == 14 then
		local ring = part({
			Name = "EventRing",
			Parent = model,
			Size = Vector3.new(3.2, 0.08, 3.2),
			Color = accent,
			Material = Enum.Material.Neon,
			Transparency = 0.2,
			CFrame = body.CFrame * CFrame.new(0, 0, 0),
		})
		weld(body, ring)
		body.Reflectance = 0.1
	elseif rank == 15 then
		addSparkles(body, Color3.fromRGB(255, 255, 255), 10)
		addHalo(model, body, Color3.fromRGB(255, 200, 230), 1.75)
		startColorCycle(body)
	end

	if rarity.Glow then
		addGlow(body, rarity.Color:Lerp(accent, 0.4), if rank >= 12 then 1.6 else 1.0)
	end

	if mutation.Id ~= "Normal" then
		local aura = part({
			Name = "MutationAura",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(3.0, 3.6, 3.0),
			Color = mutation.Color,
			Material = Enum.Material.ForceField,
			Transparency = 0.7,
			CFrame = body.CFrame,
		})
		weld(body, aura)
		addSparkles(body, mutation.Color, if mutation.Multiplier >= 5 then 8 else 4)
	end

	softHighlight(model, rarity.Color, mutation.Color, if rank >= 10 then 0.7 else 0.85)

	local bb = Instance.new("BillboardGui")
	bb.Name = "EggBillboard"
	bb.Size = UDim2.fromOffset(160, 54)
	bb.StudsOffset = Vector3.new(0, 2.7, 0)
	bb.AlwaysOnTop = true
	bb.Parent = body

	local label = Instance.new("TextLabel")
	label.Name = "Text"
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextStrokeTransparency = 0.5
	label.TextColor3 = if rank >= 14 then Color3.fromRGB(240, 240, 250) else rarity.Color
	local mutLabel = if mutation.Id ~= "Normal" then mutation.DisplayName .. " " else ""
	label.Text = string.format("%s%s\n%s", mutLabel, rarity.DisplayName, GameInfo.FormatCash(value or rarity.BaseValue))
	label.Parent = bb

	model:SetAttribute("Rarity", rarity.Id)
	model:SetAttribute("Mutation", mutation.Id)
	model:SetAttribute("Value", value or rarity.BaseValue)
	model:SetAttribute("GrowPerSecond", rarity.GrowPerSecond)
	model:SetAttribute("PassiveIncome", rarity.PassiveIncome)
	model:SetAttribute("Rank", rank)

	return model
end

function EggModelFactory.RefreshBillboard(model: Model)
	local body = model.PrimaryPart or model:FindFirstChild("EggBody")
	if not body then
		return
	end
	local bb = body:FindFirstChild("EggBillboard")
	local label = bb and bb:FindFirstChild("Text")
	if not (label and label:IsA("TextLabel")) then
		return
	end
	local rarity = GameInfo.GetRarity(model:GetAttribute("Rarity") or "Common")
	local mutation = Mutations.Get(model:GetAttribute("Mutation") or "Normal")
	local value = model:GetAttribute("Value") or rarity.BaseValue
	local mutLabel = if mutation.Id ~= "Normal" then mutation.DisplayName .. " " else ""
	label.Text = string.format("%s%s\n%s", mutLabel, rarity.DisplayName, GameInfo.FormatCash(value))
	label.TextColor3 = rarity.Color
end

function EggModelFactory.CreatePedestal(parent: Instance, cf: CFrame): BasePart
	local ped = part({
		Name = "Pedestal",
		Parent = parent,
		Size = Vector3.new(2.4, 0.55, 2.4),
		Color = Color3.fromRGB(55, 52, 62),
		Material = Enum.Material.SmoothPlastic,
		CFrame = cf,
		CastShadow = true,
	})
	local glow = part({
		Name = "PedestalGlow",
		Parent = parent,
		Size = Vector3.new(2.1, 0.12, 2.1),
		Color = Color3.fromRGB(160, 145, 110),
		Material = Enum.Material.Neon,
		Transparency = 0.45,
		CFrame = cf * CFrame.new(0, 0.32, 0),
		CanCollide = false,
	})
	return ped
end

-- Display-only egg for museum / shop shelves (no billboard clutter)
function EggModelFactory.CreateDisplay(rarityId: string, parent: Instance, cf: CFrame, scale: number?): Model
	local model = EggModelFactory.Create(rarityId, "Normal", GameInfo.GetRarity(rarityId).BaseValue)
	local s = scale or 1
	if s ~= 1 and model.PrimaryPart then
		for _, d in model:GetDescendants() do
			if d:IsA("BasePart") then
				d.Size *= s
			end
		end
	end
	local bb = model.PrimaryPart and model.PrimaryPart:FindFirstChild("EggBillboard")
	if bb then
		bb:Destroy()
	end
	model:PivotTo(cf)
	model.Parent = parent
	return model
end

return EggModelFactory
