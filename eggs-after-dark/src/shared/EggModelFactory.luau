-- Procedural egg visuals (no invented asset IDs). Returns a Model with PrimaryPart.

local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(script.Parent:WaitForChild("GameInfo"))
local Mutations = require(script.Parent:WaitForChild("Mutations"))

local EggModelFactory = {}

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
	p.CastShadow = false
	if props.Shape then
		p.Shape = props.Shape
	end
	if props.Transparency then
		p.Transparency = props.Transparency
	end
	p.Parent = props.Parent
	return p
end

function EggModelFactory.Create(rarityId: string, mutationId: string?, value: number?): Model
	local rarity = GameInfo.GetRarity(rarityId)
	local mutation = Mutations.Get(mutationId or "Normal")
	local model = Instance.new("Model")
	model.Name = rarity.Id .. "_" .. mutation.Id .. "_Egg"

	local body = part({
		Name = "EggBody",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.2, 2.8, 2.2),
		Color = rarity.Color,
		Material = Enum.Material.SmoothPlastic,
	})
	model.PrimaryPart = body

	-- Tip for egg silhouette
	local tip = part({
		Name = "EggTip",
		Parent = model,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.5, 1.5, 1.5),
		Color = rarity.Color:Lerp(Color3.new(1, 1, 1), 0.15),
		CFrame = body.CFrame * CFrame.new(0, 0.85, 0),
		Material = Enum.Material.SmoothPlastic,
	})
	local weldTip = Instance.new("WeldConstraint")
	weldTip.Part0 = body
	weldTip.Part1 = tip
	weldTip.Parent = tip

	-- Pattern accents by rarity
	if rarity.Id == "Rare" or rarity.Id == "Epic" then
		for i = 1, 3 do
			local stripe = part({
				Name = "Stripe" .. i,
				Parent = model,
				Size = Vector3.new(2.35, 0.12, 0.35),
				Color = mutation.Id ~= "Normal" and mutation.Color or Color3.fromRGB(230, 230, 255),
				Material = Enum.Material.Neon,
				CFrame = body.CFrame * CFrame.Angles(0, math.rad(i * 40), math.rad(20)) * CFrame.new(0, -0.3 + i * 0.25, 0),
			})
			local w = Instance.new("WeldConstraint")
			w.Part0 = body
			w.Part1 = stripe
			w.Parent = stripe
		end
	elseif rarity.Id == "Legendary" or rarity.Id == "Mythic" or rarity.Id == "Cosmic" or rarity.Id == "Void" then
		local ring = part({
			Name = "RarityRing",
			Parent = model,
			Size = Vector3.new(2.8, 0.15, 2.8),
			Color = rarity.Color,
			Material = Enum.Material.Neon,
			Transparency = 0.25,
			CFrame = body.CFrame * CFrame.new(0, -0.2, 0),
		})
		local w = Instance.new("WeldConstraint")
		w.Part0 = body
		w.Part1 = ring
		w.Parent = ring
	else
		-- Common spots
		for i = 1, 4 do
			local spot = part({
				Name = "Spot" .. i,
				Parent = model,
				Shape = Enum.PartType.Ball,
				Size = Vector3.new(0.35, 0.35, 0.35),
				Color = Color3.fromRGB(255, 160, 120),
				CFrame = body.CFrame * CFrame.Angles(0, math.rad(i * 70), math.rad(15 * i)) * CFrame.new(0, 0, 1.05),
			})
			local w = Instance.new("WeldConstraint")
			w.Part0 = body
			w.Part1 = spot
			w.Parent = spot
		end
	end

	if mutation.Id ~= "Normal" then
		local aura = part({
			Name = "MutationAura",
			Parent = model,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(3.2, 3.8, 3.2),
			Color = mutation.Color,
			Material = Enum.Material.ForceField,
			Transparency = 0.55,
			CFrame = body.CFrame,
		})
		local w = Instance.new("WeldConstraint")
		w.Part0 = body
		w.Part1 = aura
		w.Parent = aura

		local att = Instance.new("Attachment")
		att.Parent = body
		local particles = Instance.new("ParticleEmitter")
		particles.Name = "MutationSparks"
		particles.Rate = if mutation.Multiplier >= 5 then 12 else 6
		particles.Lifetime = NumberRange.new(0.4, 0.9)
		particles.Speed = NumberRange.new(0.5, 1.5)
		particles.Size = NumberSequence.new(0.15, 0)
		particles.Color = ColorSequence.new(mutation.Color)
		particles.LightEmission = 0.6
		particles.Parent = att
	end

	local highlight = Instance.new("Highlight")
	highlight.FillColor = rarity.Color
	highlight.OutlineColor = mutation.Color
	highlight.FillTransparency = 0.75
	highlight.OutlineTransparency = 0.15
	highlight.Parent = model

	local bb = Instance.new("BillboardGui")
	bb.Name = "EggBillboard"
	bb.Size = UDim2.fromOffset(150, 54)
	bb.StudsOffset = Vector3.new(0, 2.6, 0)
	bb.AlwaysOnTop = true
	bb.Parent = body

	local label = Instance.new("TextLabel")
	label.Name = "Text"
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextStrokeTransparency = 0.4
	label.TextColor3 = rarity.Color
	local mutLabel = if mutation.Id ~= "Normal" then mutation.DisplayName .. " " else ""
	label.Text = string.format("%s%s\n$%d", mutLabel, rarity.DisplayName, value or rarity.BaseValue)
	label.Parent = bb

	model:SetAttribute("Rarity", rarity.Id)
	model:SetAttribute("Mutation", mutation.Id)
	model:SetAttribute("Value", value or rarity.BaseValue)
	model:SetAttribute("GrowPerSecond", rarity.GrowPerSecond)
	model:SetAttribute("PassiveIncome", rarity.PassiveIncome)

	-- Idle bob
	task.defer(function()
		if not body.Parent then
			return
		end
		local base = body.Position
		local tweenUp = TweenService:Create(body, TweenInfo.new(1.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
			Position = base + Vector3.new(0, 0.25, 0),
		})
		-- Anchored parts tween Position relative - better use CFrame on model
		tweenUp:Cancel()
	end)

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
	label.Text = string.format("%s%s\n$%d", mutLabel, rarity.DisplayName, value)
	label.TextColor3 = rarity.Color
end

function EggModelFactory.CreatePedestal(parent: Instance, cf: CFrame): BasePart
	local ped = part({
		Name = "Pedestal",
		Parent = parent,
		Size = Vector3.new(2.4, 0.6, 2.4),
		Color = Color3.fromRGB(40, 35, 70),
		Material = Enum.Material.SmoothPlastic,
		CFrame = cf,
	})
	local glow = part({
		Name = "PedestalGlow",
		Parent = parent,
		Size = Vector3.new(2.2, 0.15, 2.2),
		Color = Color3.fromRGB(120, 80, 255),
		Material = Enum.Material.Neon,
		CFrame = cf * CFrame.new(0, 0.35, 0),
		CanCollide = false,
	})
	return ped
end

return EggModelFactory
