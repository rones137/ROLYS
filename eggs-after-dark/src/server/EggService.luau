local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))

local EggService = {}

local PlotService
local CycleService
local PlayerService
local DataService
local EventService
local HatchService

local function profileOf(player: Player)
	return PlayerService.GetProfile(player)
end

local function eggSlotsCFrames(plot: Folder, maxSlots: number): { CFrame }
	local pad = plot:FindFirstChild("NestPad")
	if not pad or not pad:IsA("BasePart") then
		return { CFrame.new(0, 3, 0) }
	end
	local origin = pad.CFrame
	local slots = {}
	local cols = 4
	for i = 0, maxSlots - 1 do
		local row = math.floor(i / cols)
		local col = i % cols
		local offset = Vector3.new((col - 1.5) * 5, 2.6, (row - 1) * 5)
		table.insert(slots, origin * CFrame.new(offset))
	end
	return slots
end

local function usedSlots(folder: Folder): { [number]: boolean }
	local used = {}
	for _, child in folder:GetChildren() do
		local slot = child:GetAttribute("SlotIndex")
		if typeof(slot) == "number" then
			used[slot] = true
		end
	end
	return used
end

local function nextFreeSlot(folder: Folder, maxSlots: number): number?
	local used = usedSlots(folder)
	for i = 1, maxSlots do
		if not used[i] then
			return i
		end
	end
	return nil
end

local function syncProfileEggs(player: Player)
	local profile = profileOf(player)
	local plot = PlotService.GetPlot(player)
	if not profile or not plot then
		return
	end
	local folder = plot:FindFirstChild("Eggs")
	if not folder then
		return
	end
	local list = {}
	for _, egg in folder:GetChildren() do
		if egg:IsA("Model") then
			table.insert(list, {
				id = egg:GetAttribute("EggId"),
				rarity = egg:GetAttribute("Rarity"),
				mutation = egg:GetAttribute("Mutation") or "Normal",
				value = egg:GetAttribute("Value"),
				slot = egg:GetAttribute("SlotIndex"),
			})
		end
	end
	profile.Eggs = list
	DataService.MarkDirty(player)
	PlayerService.SyncLeaderstats(player)
end

local function attachStealPrompt(eggModel: Model)
	local body = eggModel.PrimaryPart or eggModel:FindFirstChild("EggBody")
	if not body then
		return
	end
	local old = body:FindFirstChild("StealPrompt")
	if old then
		old:Destroy()
	end
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "StealPrompt"
	prompt.ActionText = "Steal"
	prompt.ObjectText = eggModel.Name
	prompt.HoldDuration = GameInfo.StealHoldSeconds
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Enabled = CycleService.IsNight()
	prompt.Parent = body

	local hatchPrompt = Instance.new("ProximityPrompt")
	hatchPrompt.Name = "HatchPrompt"
	hatchPrompt.ActionText = "Hatch"
	hatchPrompt.ObjectText = "Crack it open"
	hatchPrompt.HoldDuration = 0.8
	hatchPrompt.MaxActivationDistance = 10
	hatchPrompt.RequiresLineOfSight = false
	hatchPrompt.UIOffset = Vector2.new(0, 60)
	hatchPrompt.KeyboardKeyCode = Enum.KeyCode.H
	hatchPrompt.Parent = body
end

function EggService.SyncStealPrompts()
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local plots = world and world:FindFirstChild("Plots")
	if not plots then
		return
	end
	local isNight = CycleService.IsNight()
	local hold = GameInfo.StealHoldSeconds
	local event = EventService and EventService.GetActiveNightEvent()
	if event and event.StealHoldMult then
		hold *= event.StealHoldMult
	end
	for _, plot in plots:GetChildren() do
		local lockdown = PlotService.IsLockdown(plot)
		local owner = PlotService.GetOwner(plot)
		local lockBonus = 0
		if owner then
			local profile = profileOf(owner)
			local lvl = profile and profile.Upgrades and profile.Upgrades.WoodenLock or 0
			lockBonus = lvl * 0.8
		end
		local folder = plot:FindFirstChild("Eggs")
		if folder then
			for _, egg in folder:GetChildren() do
				local body = egg:IsA("Model") and (egg.PrimaryPart or egg:FindFirstChild("EggBody"))
				local prompt = body and body:FindFirstChild("StealPrompt")
				if prompt and prompt:IsA("ProximityPrompt") then
					prompt.HoldDuration = hold + lockBonus
					prompt.Enabled = isNight and not lockdown
				end
			end
		end
	end
end

function EggService.CreateEggOnPlot(
	plot: Folder,
	rarityId: string,
	mutationId: string,
	value: number?,
	slotIndex: number?,
	eggId: string?
): Model?
	local folder = plot:FindFirstChild("Eggs")
	if not folder then
		return nil
	end
	local owner = PlotService.GetOwner(plot)
	local maxSlots = if owner then PlotService.GetMaxSlots(owner) else GameInfo.MaxEggsPerPlot
	if #folder:GetChildren() >= maxSlots then
		return nil
	end
	local slot = slotIndex or nextFreeSlot(folder, maxSlots)
	if not slot then
		return nil
	end

	local mutation = Mutations.Get(mutationId)
	local rarity = GameInfo.GetRarity(rarityId)
	local startValue = value or math.floor(rarity.BaseValue * mutation.Multiplier)
	local model = EggModelFactory.Create(rarityId, mutationId, startValue)
	model:SetAttribute("SlotIndex", slot)
	model:SetAttribute("EggId", eggId or HttpService:GenerateGUID(false))
	local slots = eggSlotsCFrames(plot, maxSlots)
	local cf = slots[slot] or slots[1]
	EggModelFactory.CreatePedestal(folder, cf * CFrame.new(0, -1.1, 0))
	model:PivotTo(cf)
	model.Parent = folder
	attachStealPrompt(model)
	return model
end

function EggService.RestoreFromProfile(player: Player)
	local profile = profileOf(player)
	local plot = PlotService.GetPlot(player)
	if not profile or not plot then
		return
	end
	local folder = plot:FindFirstChild("Eggs")
	if folder then
		folder:ClearAllChildren()
	end
	for _, eggData in profile.Eggs or {} do
		if typeof(eggData) == "table" and eggData.rarity then
			EggService.CreateEggOnPlot(
				plot,
				eggData.rarity,
				eggData.mutation or "Normal",
				eggData.value,
				eggData.slot,
				eggData.id
			)
		end
	end
	PlayerService.SyncLeaderstats(player)
	EggService.SyncStealPrompts()
end

local function playerLuck(player: Player): number
	local luck = 0
	local event = EventService and EventService.GetActiveNightEvent()
	if CycleService.IsNight() and event and event.MutationLuck then
		luck += event.MutationLuck
	end
	local profile = PlayerService.GetProfile(player)
	if profile and (profile.LuckUntil or 0) > workspace:GetServerTimeNow() then
		luck += 1
	end
	return luck
end

local function placeBoughtEgg(player: Player, rarityId: string, luck: number): (boolean, string?)
	local rarity = GameInfo.GetRarity(rarityId)
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "Claim a nest first"
	end
	local folder = plot:FindFirstChild("Eggs")
	local maxSlots = PlotService.GetMaxSlots(player)
	if folder and #folder:GetChildren() >= maxSlots then
		return false, "Nest is full"
	end
	local mutationId = Mutations.Roll(nil, luck)
	local mutation = Mutations.Get(mutationId)
	local value = math.floor(rarity.BaseValue * mutation.Multiplier)
	local egg = EggService.CreateEggOnPlot(plot, rarity.Id, mutationId, value)
	if not egg then
		return false, "Could not place egg"
	end
	if mutationId == "Golden" then
		PlayerService.BumpStat(player, "GoldenMutation", 1)
	end
	syncProfileEggs(player)
	EggService.SyncStealPrompts()
	Remotes.Event("EggUpdate"):FireClient(player, { action = "bought", rarity = rarity.Id, mutation = mutationId })
	local label = (mutationId ~= "Normal" and (mutation.DisplayName .. " ") or "") .. rarity.DisplayName
	Remotes.Event("Notify"):FireClient(player, { kind = "success", text = "Got " .. label .. "!" })
	local okFx, EmporiumFX = pcall(function()
		return require(script.Parent:WaitForChild("EmporiumFX"))
	end)
	if okFx and EmporiumFX then
		task.spawn(function()
			EmporiumFX.PlayPurchase(player, rarity.DisplayName, rarity.Color)
		end)
	end
	return true, "Purchased " .. label .. "!"
end

function EggService.BuyEgg(player: Player, rarityId: string): (boolean, string?)
	local rarity = nil
	for _, r in GameInfo.Rarities do
		if r.Id == rarityId then
			rarity = r
			break
		end
	end
	if not rarity then
		return false, "Unknown egg type"
	end
	if not rarity.ShopDirect or not rarity.Price or rarity.Price <= 0 then
		return false, "Not sold in the shop — try a Mystery Egg"
	end
	if not PlotService.GetPlot(player) then
		return false, "Claim a nest first"
	end
	if not PlayerService.SpendCash(player, rarity.Price) then
		return false, "Need " .. GameInfo.FormatCash(rarity.Price)
	end
	local ok, msg = placeBoughtEgg(player, rarity.Id, playerLuck(player))
	if not ok then
		PlayerService.AddCash(player, rarity.Price)
	end
	return ok, msg
end

function EggService.BuyMystery(player: Player, mysteryId: string): (boolean, string?)
	local pack = GameInfo.GetMystery(mysteryId)
	if not pack then
		return false, "Unknown mystery egg"
	end
	if not PlotService.GetPlot(player) then
		return false, "Claim a nest first"
	end
	if not PlayerService.SpendCash(player, pack.Price) then
		return false, "Need " .. GameInfo.FormatCash(pack.Price)
	end
	local rolled = GameInfo.RollMystery(mysteryId, playerLuck(player))
	local ok, msg = placeBoughtEgg(player, rolled, playerLuck(player))
	if not ok then
		PlayerService.AddCash(player, pack.Price)
		return false, msg
	end
	return true, "Mystery revealed: " .. (msg or rolled)
end

function EggService.NearSellPad(player: Player): boolean
	local character = player.Character
	local hrp = character and character:FindFirstChild("HumanoidRootPart")
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local sell = world and world:FindFirstChild("SellPad", true)
	if not (hrp and sell and sell:IsA("BasePart")) then
		return false
	end
	return (hrp.Position - sell.Position).Magnitude <= GameInfo.SellPadMaxDistance
end

function EggService.SellEggs(player: Player): (boolean, string?, number?)
	-- Allow sell from HUD or sell pad (pad was too easy to miss)
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest", 0
	end
	local folder = plot:FindFirstChild("Eggs")
	if not folder or #folder:GetChildren() == 0 then
		return false, "No eggs to sell", 0
	end

	local total = 0
	local event = EventService and EventService.GetActiveNightEvent()
	local mult = 1
	if CycleService.IsNight() and event and event.EggValueMult then
		mult = event.EggValueMult
	end
	mult *= PlayerService.IncomeMultiplier(player)

	for _, egg in folder:GetChildren() do
		if egg:IsA("Model") then
			total += math.floor(((egg:GetAttribute("Value") :: number) or 0) * mult)
		end
	end
	folder:ClearAllChildren()
	PlayerService.AddCash(player, total)
	PlayerService.BumpStat(player, "Sold", 1)
	syncProfileEggs(player)
	Remotes.Event("EggUpdate"):FireClient(player, { action = "sold", amount = total })
	return true, "Sold eggs for " .. GameInfo.FormatCash(total), total
end

function EggService.TakeEggModel(egg: Model): (Folder?, any?)
	local folder = egg.Parent
	if not folder or folder.Name ~= "Eggs" then
		return nil
	end
	local plot = folder.Parent
	if not plot or not plot:IsA("Folder") then
		return nil
	end
	local data = {
		id = egg:GetAttribute("EggId"),
		rarity = egg:GetAttribute("Rarity") or "Common",
		mutation = egg:GetAttribute("Mutation") or "Normal",
		value = egg:GetAttribute("Value") or 0,
		slot = egg:GetAttribute("SlotIndex"),
	}
	egg:Destroy()
	-- clean orphan pedestals near empty slots is optional; clear loose Pedestal parts with no egg above handled simply:
	local owner = PlotService.GetOwner(plot)
	if owner then
		syncProfileEggs(owner)
	end
	return plot, data
end

function EggService.PlaceEggData(plot: Folder, data: any): Model?
	return EggService.CreateEggOnPlot(plot, data.rarity, data.mutation or "Normal", data.value, nil, data.id)
end

function EggService.Init(deps)
	PlotService = deps.PlotService
	CycleService = deps.CycleService
	PlayerService = deps.PlayerService
	DataService = deps.DataService
	EventService = deps.EventService
	HatchService = deps.HatchService

	Remotes.Function("BuyEgg").OnServerInvoke = function(player, rarityId)
		if typeof(rarityId) ~= "string" then
			return { ok = false, message = "Bad request" }
		end
		-- Mystery packs use Id from GameInfo.MysteryEggs
		if GameInfo.GetMystery(rarityId) then
			local ok, message = EggService.BuyMystery(player, rarityId)
			return { ok = ok, message = message }
		end
		local ok, message = EggService.BuyEgg(player, rarityId)
		return { ok = ok, message = message }
	end

	Remotes.Function("SellEggs").OnServerInvoke = function(player)
		local ok, message, amount = EggService.SellEggs(player)
		return { ok = ok, message = message, amount = amount }
	end

	-- Growth + passive income
	task.spawn(function()
		while true do
			task.wait(GameInfo.EggGrowInterval)
			local isDay = not CycleService.IsNight()
			local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
			local plots = world and world:FindFirstChild("Plots")
			if not plots then
				continue
			end
			for _, plot in plots:GetChildren() do
				local folder = plot:FindFirstChild("Eggs")
				local owner = PlotService.GetOwner(plot)
				if folder then
					for _, egg in folder:GetChildren() do
						if egg:IsA("Model") then
							if isDay or not GameInfo.GrowOnlyDuringDay then
								local rarityId = egg:GetAttribute("Rarity") or "Common"
								local mutationId = egg:GetAttribute("Mutation") or "Normal"
								local mutation = Mutations.Get(mutationId)
								local grow = (egg:GetAttribute("GrowPerSecond") or 0.3) * mutation.Multiplier
								local value = egg:GetAttribute("Value") or 0
								local cap = GameInfo.MaxEggValue(rarityId, mutation.Multiplier)
								if value < cap then
									egg:SetAttribute("Value", math.min(cap, value + grow))
									EggModelFactory.RefreshBillboard(egg)
								end
							end
						end
					end
					if owner and (tick() // GameInfo.PassiveIncomeInterval) then
						-- passive handled below on interval
					end
				end
			end
		end
	end)

	task.spawn(function()
		while true do
			task.wait(GameInfo.PassiveIncomeInterval)
			for _, player in Players:GetPlayers() do
				local plot = PlotService.GetPlot(player)
				if not plot then
					continue
				end
				local folder = plot:FindFirstChild("Eggs")
				if not folder then
					continue
				end
				local income = 0
				local mult = PlayerService.IncomeMultiplier(player)
				for _, egg in folder:GetChildren() do
					if egg:IsA("Model") then
						local mutation = Mutations.Get(egg:GetAttribute("Mutation") or "Normal")
						income += (egg:GetAttribute("PassiveIncome") or 1) * mutation.Multiplier
					end
				end
				-- creature income
				local profile = profileOf(player)
				if profile and profile.Creatures then
					local Creatures = require(ReplicatedStorage.Shared.Creatures)
					for creatureId, info in profile.Creatures do
						local c = Creatures.Get(creatureId)
						if c then
							local m = Mutations.Get((info and info.mutation) or "Normal")
							income += 2 * c.IncomeMult * m.Multiplier * ((info and info.count) or 1)
						end
					end
				end
				income = math.floor(income * mult)
				if income > 0 then
					PlayerService.AddCash(player, income)
				end
			end
		end
	end)

	task.spawn(function()
		local last = nil
		while true do
			task.wait(0.4)
			local now = CycleService.GetPhase()
			if now ~= last then
				last = now
				EggService.SyncStealPrompts()
			end
		end
	end)
end

return EggService
