local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Creatures = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Creatures"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local HatchService = {}

local EggService
local PlotService
local PlayerService
local DataService
local CollectionService

local hatching: { [number]: boolean } = {}

local function buildCreatureVisual(creature, mutation, parent: Instance, cf: CFrame)
	local model = Instance.new("Model")
	model.Name = creature.Name
	local body = Instance.new("Part")
	body.Name = "Body"
	body.Shape = Enum.PartType.Ball
	body.Anchored = true
	body.CanCollide = false
	body.Size = Vector3.new(2.2, 2.2, 2.2)
	body.Color = creature.Color
	body.Material = Enum.Material.SmoothPlastic
	body.CFrame = cf
	body.Parent = model
	local accent = Instance.new("Part")
	accent.Name = "Accent"
	accent.Shape = Enum.PartType.Ball
	accent.Anchored = true
	accent.CanCollide = false
	accent.Size = Vector3.new(1.2, 1.2, 1.2)
	accent.Color = creature.Accent
	accent.Material = Enum.Material.Neon
	accent.CFrame = cf * CFrame.new(0, 1.2, 0)
	accent.Parent = model
	local highlight = Instance.new("Highlight")
	highlight.FillColor = creature.Color
	highlight.OutlineColor = Mutations.Get(mutation).Color
	highlight.FillTransparency = 0.7
	highlight.Parent = model
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(140, 40)
	bb.StudsOffset = Vector3.new(0, 2.4, 0)
	bb.AlwaysOnTop = true
	bb.Parent = body
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.TextColor3 = creature.Color
	label.Text = creature.Name
	label.Parent = bb
	model.PrimaryPart = body
	model.Parent = parent
	return model
end

function HatchService.Hatch(player: Player, eggModel: Model): (boolean, string?)
	if hatching[player.UserId] then
		return false, "Already hatching"
	end
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest"
	end
	if eggModel.Parent == nil or eggModel.Parent.Parent ~= plot then
		return false, "Not your egg"
	end
	local owner = PlotService.GetOwner(plot)
	if owner ~= player then
		return false, "Not your egg"
	end

	hatching[player.UserId] = true
	local rarityId = eggModel:GetAttribute("Rarity") or "Common"
	local mutationId = eggModel:GetAttribute("Mutation") or "Normal"
	local eggId = eggModel:GetAttribute("EggId")

	-- Wish Fountain luck: small chance to upgrade a Normal mutation on hatch
	local WorldAttractionsMod = script.Parent:FindFirstChild("WorldAttractions")
	if WorldAttractionsMod then
		local okAttr, WorldAttractions = pcall(require, WorldAttractionsMod)
		if okAttr and WorldAttractions and WorldAttractions.GetLuckBonus then
			local luck = WorldAttractions.GetLuckBonus(player)
			if luck > 1 and mutationId == "Normal" and math.random() < 0.28 then
				mutationId = Mutations.Roll(nil, luck)
			end
		end
	end

	local skip = false
	local profile = PlayerService.GetProfile(player)
	if profile and profile.Settings and profile.Settings.SkipHatchAnim then
		skip = true
	end

	Remotes.Event("HatchFx"):FireClient(player, {
		rarity = rarityId,
		mutation = mutationId,
		skip = skip,
		position = eggModel:GetPivot().Position,
	})

	if not skip then
		-- brief shake on server visual
		local body = eggModel.PrimaryPart
		if body then
			local base = body.CFrame
			for _ = 1, 8 do
				body.CFrame = base * CFrame.Angles(0, 0, math.rad(math.random(-8, 8)))
				task.wait(0.08)
			end
			body.CFrame = base
		end
		task.wait(0.35)
	end

	local creature = Creatures.RollForRarity(rarityId)
	if not creature then
		hatching[player.UserId] = false
		return false, "Hatch failed"
	end

	EggService.TakeEggModel(eggModel)

	local firstDiscover = false
	profile = PlayerService.GetProfile(player)
	if profile then
		profile.Discovered = profile.Discovered or {}
		firstDiscover = profile.Discovered[creature.Id] ~= true
		profile.Discovered[creature.Id] = true
		profile.Creatures = profile.Creatures or {}
		local entry = profile.Creatures[creature.Id] or { mutation = mutationId, count = 0 }
		entry.count = (entry.count or 0) + 1
		if Mutations.Get(mutationId).Multiplier > Mutations.Get(entry.mutation or "Normal").Multiplier then
			entry.mutation = mutationId
		end
		profile.Creatures[creature.Id] = entry
		DataService.MarkDirty(player)

		if firstDiscover then
			PlayerService.BumpStat(player, "DiscoverSession", 1)
			if creature.Rarity == "Mythic" then
				PlayerService.BumpStat(player, "MythicDiscover", 1)
			end
		end
	end

	local creaturesFolder = plot:FindFirstChild("Creatures")
	if creaturesFolder then
		local n = #creaturesFolder:GetChildren()
		local nestPad = plot:FindFirstChild("NestPad")
		local cf = CFrame.new(0, 3, 0)
		if nestPad and nestPad:IsA("BasePart") then
			cf = nestPad.CFrame * CFrame.new((n % 4 - 1.5) * 3.2, 2.8, 9)
		end
		buildCreatureVisual(creature, mutationId, creaturesFolder, cf)
	end

	PlayerService.BumpStat(player, "Hatched", 1)
	PlayerService.AddXP(player, GameInfo.XPPerHatch + (firstDiscover and GameInfo.XPPerDiscover or 0))
	if CollectionService then
		CollectionService.CheckMilestones(player)
	end

	local mut = Mutations.Get(mutationId)
	local label = (mutationId ~= "Normal" and (mut.DisplayName .. " ") or "") .. creature.Name
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Hatched " .. label .. "!",
	})

	if rarityId == "Legendary" or rarityId == "Mythic" or rarityId == "Cosmic" or rarityId == "Void" then
		Remotes.Event("Announcement"):FireAllClients({
			kind = "hatch",
			text = player.DisplayName .. " hatched a " .. string.upper(rarityId) .. " " .. creature.Name .. "!",
		})
	end

	hatching[player.UserId] = false
	return true, label
end

function HatchService.Init(deps)
	EggService = deps.EggService
	PlotService = deps.PlotService
	PlayerService = deps.PlayerService
	DataService = deps.DataService
	CollectionService = deps.CollectionService

	Remotes.Function("HatchEgg").OnServerInvoke = function(player, eggId)
		if typeof(eggId) ~= "string" then
			return { ok = false, message = "Bad request" }
		end
		local plot = PlotService.GetPlot(player)
		local folder = plot and plot:FindFirstChild("Eggs")
		if not folder then
			return { ok = false, message = "No eggs" }
		end
		for _, egg in folder:GetChildren() do
			if egg:IsA("Model") and egg:GetAttribute("EggId") == eggId then
				local ok, message = HatchService.Hatch(player, egg)
				return { ok = ok, message = message }
			end
		end
		return { ok = false, message = "Egg not found" }
	end

	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name ~= "HatchPrompt" then
			return
		end
		local body = prompt.Parent
		local egg = body and body.Parent
		if egg and egg:IsA("Model") then
			local ok, message = HatchService.Hatch(player, egg)
			Remotes.Event("Notify"):FireClient(player, {
				kind = ok and "success" or "error",
				text = message or (ok and "Hatched" or "Failed"),
			})
		end
	end)
end

return HatchService
