-- Night-only black market deals: risky eggs, buffs, tools (temporary).

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))

local BlackMarketService = {}

local CycleService
local PlayerService
local EggService
local PlotService
local DataService

local DEALS = {
	{
		Id = "RiskyEpic",
		DisplayName = "Risky Epic Egg",
		Price = 180,
		Kind = "egg",
		Rarity = "Epic",
		MutationLuck = 2,
	},
	{
		Id = "StolenLegendary",
		DisplayName = "Hot Legendary",
		Price = 420,
		Kind = "egg",
		Rarity = "Legendary",
		MutationLuck = 1.5,
	},
	{
		Id = "SpeedBuff",
		DisplayName = "Night Speed Shot",
		Price = 80,
		Kind = "buff",
		Speed = 22,
		Duration = 45,
	},
	{
		Id = "MysteryBox",
		DisplayName = "Mystery Box",
		Price = 120,
		Kind = "mystery",
	},
	{
		Id = "NightPan",
		DisplayName = "Shadow Pan Charge",
		Price = 60,
		Kind = "tool",
	},
	{
		Id = "IllegalMutation",
		DisplayName = "Illegal Mutation Shot",
		Price = 200,
		Kind = "mutation",
		MutationLuck = 3,
	},
}

function BlackMarketService.GetDeals()
	return DEALS
end

function BlackMarketService.Buy(player: Player, dealId: string): (boolean, string?)
	if not CycleService.IsNight() then
		return false, "Black Market is closed until night"
	end
	local deal = nil
	for _, d in DEALS do
		if d.Id == dealId then
			deal = d
			break
		end
	end
	if not deal then
		return false, "Unknown deal"
	end
	if not PlayerService.SpendCash(player, deal.Price) then
		return false, "Need $" .. deal.Price
	end

	if deal.Kind == "egg" then
		local plot = PlotService.GetPlot(player)
		if not plot then
			PlayerService.AddCash(player, deal.Price)
			return false, "Claim a nest first"
		end
		local mutationId = Mutations.Roll(nil, deal.MutationLuck or 1)
		local rarity = GameInfo.GetRarity(deal.Rarity)
		local mutation = Mutations.Get(mutationId)
		local value = math.floor(rarity.BaseValue * mutation.Multiplier)
		local egg = EggService.CreateEggOnPlot(plot, deal.Rarity, mutationId, value)
		if not egg then
			PlayerService.AddCash(player, deal.Price)
			return false, "Nest full"
		end
		return true, "Shady egg acquired: " .. rarity.DisplayName
	elseif deal.Kind == "buff" then
		local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.WalkSpeed = deal.Speed or 20
			task.delay(deal.Duration or 30, function()
				if hum.Parent then
					hum.WalkSpeed = 16
				end
			end)
		end
		return true, "Speed buff active!"
	elseif deal.Kind == "mystery" then
		local roll = math.random()
		if roll < 0.4 then
			PlayerService.AddCash(player, 200)
			return true, "Mystery: +$200!"
		elseif roll < 0.75 then
			local plot = PlotService.GetPlot(player)
			if plot then
				EggService.CreateEggOnPlot(plot, "Rare", "Golden", 200)
			end
			return true, "Mystery: Golden Rare egg!"
		else
			return true, "Mystery: empty box... Vex laughs."
		end
	elseif deal.Kind == "tool" then
		-- Shorter frying pan cooldown via attribute
		player:SetAttribute("NightPanUntil", workspace:GetServerTimeNow() + 60)
		return true, "Shadow Pan charged for 60s (faster swings)"
	elseif deal.Kind == "mutation" then
		local plot = PlotService.GetPlot(player)
		if not plot then
			PlayerService.AddCash(player, deal.Price)
			return false, "Claim a nest first"
		end
		-- Risky: random egg with boosted mutation, or get burned
		if math.random() < 0.25 then
			return true, "Illegal mutator backfired — Vex kept your cash."
		end
		local rarities = { "Rare", "Epic", "Legendary" }
		local rarityId = rarities[math.random(1, #rarities)]
		local mutationId = Mutations.Roll(nil, deal.MutationLuck or 3)
		local rarity = GameInfo.GetRarity(rarityId)
		local mutation = Mutations.Get(mutationId)
		local value = math.floor(rarity.BaseValue * mutation.Multiplier * 1.2)
		local egg = EggService.CreateEggOnPlot(plot, rarityId, mutationId, value)
		if not egg then
			PlayerService.AddCash(player, deal.Price)
			return false, "Nest full"
		end
		return true, "Illegal mutation succeeded: " .. rarity.DisplayName .. " (" .. mutationId .. ")"
	end
	return false, "Deal failed"
end

function BlackMarketService.Init(deps)
	CycleService = deps.CycleService
	PlayerService = deps.PlayerService
	EggService = deps.EggService
	PlotService = deps.PlotService
	DataService = deps.DataService

	Remotes.Function("BuyBlackMarket").OnServerInvoke = function(player, dealId)
		if typeof(dealId) ~= "string" then
			return { ok = false, message = "Bad request" }
		end
		local ok, message = BlackMarketService.Buy(player, dealId)
		return { ok = ok, message = message }
	end
end

return BlackMarketService
