-- Mutation Lab: pay to re-roll an egg's mutation. Never worse; can fizzle.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local LabService = {}

local PlayerService
local PlotService
local DataService
local EggService

local BASE_COST = 75

local function labCost(currentMult: number): number
	return math.floor(BASE_COST * (1 + currentMult))
end

function LabService.ListEggs(player: Player)
	local plot = PlotService.GetPlot(player)
	if not plot then
		return {}
	end
	local folder = plot:FindFirstChild("Eggs")
	if not folder then
		return {}
	end
	local out = {}
	for _, egg in folder:GetChildren() do
		if egg:IsA("Model") then
			local mut = Mutations.Get(egg:GetAttribute("Mutation") or "Normal")
			table.insert(out, {
				id = egg:GetAttribute("EggId"),
				rarity = egg:GetAttribute("Rarity") or "Common",
				mutation = mut.Id,
				value = egg:GetAttribute("Value") or 0,
				cost = labCost(mut.Multiplier),
			})
		end
	end
	return out
end

function LabService.Reroll(player: Player, eggId: string): (boolean, string?)
	if typeof(eggId) ~= "string" or eggId == "" then
		return false, "Pick an egg"
	end
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "Claim a nest first"
	end
	local folder = plot:FindFirstChild("Eggs")
	if not folder then
		return false, "No eggs"
	end
	local target: Model? = nil
	for _, egg in folder:GetChildren() do
		if egg:IsA("Model") and egg:GetAttribute("EggId") == eggId then
			target = egg
			break
		end
	end
	if not target then
		return false, "Egg not found"
	end

	local currentId = target:GetAttribute("Mutation") or "Normal"
	local current = Mutations.Get(currentId)
	local cost = labCost(current.Multiplier)
	if not PlayerService.SpendCash(player, cost) then
		return false, "Need " .. GameInfo.FormatCash(cost)
	end

	-- 22% fizzle — keep mutation, keep cash spent
	if math.random() < 0.22 then
		return true, "The tube fizzled… mutation unchanged. (Lab fee kept)"
	end

	-- Roll with boosted luck; reject if worse
	local rolled = Mutations.Roll(nil, 2.5)
	local newMut = Mutations.Get(rolled)
	if newMut.Multiplier < current.Multiplier then
		-- Try once more
		rolled = Mutations.Roll(nil, 3)
		newMut = Mutations.Get(rolled)
	end
	if newMut.Multiplier < current.Multiplier then
		return true, "Lab held the line — wouldn't make it worse. Fee kept."
	end
	if newMut.Id == current.Id then
		return true, "Same mutation again. Fee kept."
	end

	local rarityId = target:GetAttribute("Rarity") or "Common"
	local rarity = GameInfo.GetRarity(rarityId)
	local base = rarity.BaseValue
	-- Preserve growth progress roughly: scale old value by mutation ratio
	local oldValue = target:GetAttribute("Value") or base
	local ratio = if current.Multiplier > 0 then oldValue / (base * current.Multiplier) else 1
	local newValue = math.floor(base * newMut.Multiplier * math.max(1, ratio))
	local slot = target:GetAttribute("SlotIndex")
	local id = target:GetAttribute("EggId")

	target:Destroy()
	local fresh = EggService.CreateEggOnPlot(plot, rarityId, newMut.Id, newValue, slot, id)
	if not fresh then
		-- Emergency: refund and restore old
		PlayerService.AddCash(player, cost)
		EggService.CreateEggOnPlot(plot, rarityId, current.Id, oldValue, slot, id)
		return false, "Lab glitch — refunded"
	end

	if EggService.SyncStealPrompts then
		EggService.SyncStealPrompts()
	end
	if DataService then
		DataService.MarkDirty(player)
	end
	Remotes.Event("EggUpdate"):FireClient(player, { action = "mutated", rarity = rarityId, mutation = newMut.Id })
	return true, "Mutation upgraded → " .. newMut.DisplayName .. "!"
end

function LabService.Init(deps)
	PlayerService = deps.PlayerService
	PlotService = deps.PlotService
	DataService = deps.DataService
	EggService = deps.EggService

	Remotes.Function("GetLabEggs").OnServerInvoke = function(player)
		return LabService.ListEggs(player)
	end

	Remotes.Function("RerollMutation").OnServerInvoke = function(player, eggId)
		local ok, message = LabService.Reroll(player, eggId)
		return { ok = ok, message = message, eggs = LabService.ListEggs(player) }
	end
end

return LabService
