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
		Id = "ShadyEgg",
		DisplayName = "Shady Egg",
		Price = 400,
		Kind = "egg",
		Rarity = "Arcane",
		MutationLuck = 1.5,
	},
	{
		Id = "LuckyPotion",
		DisplayName = "Lucky Potion",
		Price = 1500,
		Kind = "luck",
		Duration = 180,
	},
	{
		Id = "SpeedTonic",
		DisplayName = "Speed Tonic",
		Price = 600,
		Kind = "buff",
		Speed = 24,
		Duration = 60,
	},
	{
		Id = "RiskyInfernal",
		DisplayName = "Hot Infernal",
		Price = 9000,
		Kind = "egg",
		Rarity = "Infernal",
		MutationLuck = 2,
	},
	{
		Id = "NightPan",
		DisplayName = "Shadow Pan Charge",
		Price = 60,
		Kind = "tool",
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
		return true, "Speed tonic active!"
	elseif deal.Kind == "luck" then
		local profile = PlayerService.GetProfile(player)
		if profile then
			profile.LuckUntil = workspace:GetServerTimeNow() + (deal.Duration or 180)
			DataService.MarkDirty(player)
		end
		return true, "Lucky Potion — Epic+ odds boosted for " .. tostring(deal.Duration or 180) .. "s!"
	elseif deal.Kind == "tool" then
		player:SetAttribute("NightPanUntil", workspace:GetServerTimeNow() + 60)
		return true, "Shadow Pan charged for 60s (faster swings)"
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
