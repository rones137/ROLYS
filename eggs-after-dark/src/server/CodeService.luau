-- Promo codes (cash / luck / eggs). One redeem per code per player.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CodeService = {}

local PlayerService
local PlotService
local EggService
local DataService

local CODES = {
	NEONNEST = { cash = 500, message = "Welcome to the Neon Nest! +$500" },
	EGGCITY = { cash = 250, luck = 120, message = "Egg City tip — luck for 2 minutes + $250" },
	YOLKING = { cash = 1000, message = "All hail brunch. +$1,000" },
	DRAGON = { rarity = "Legendary", mutation = "Golden", message = "A Golden Legendary landed in your nest!" },
	STREAK7 = { cash = 750, message = "Streak bonus code — +$750" },
}

function CodeService.Redeem(player: Player, raw: string): (boolean, string?)
	if typeof(raw) ~= "string" then
		return false, "Enter a code"
	end
	local code = string.upper((string.gsub(raw, "%s+", "")))
	local def = CODES[code]
	if not def then
		return false, "Invalid code"
	end
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	profile.RedeemedCodes = profile.RedeemedCodes or {}
	if profile.RedeemedCodes[code] then
		return false, "Already redeemed"
	end
	profile.RedeemedCodes[code] = true
	DataService.MarkDirty(player)

	if def.cash then
		PlayerService.AddCash(player, def.cash)
	end
	if def.luck then
		profile.LuckUntil = math.max(profile.LuckUntil or 0, workspace:GetServerTimeNow() + def.luck)
		DataService.MarkDirty(player)
	end
	if def.rarity then
		local plot = PlotService.GetPlot(player)
		if plot then
			local rarity = GameInfo.GetRarity(def.rarity)
			local mut = def.mutation or "Normal"
			EggService.CreateEggOnPlot(plot, def.rarity, mut, math.floor(rarity.BaseValue * 2))
		else
			PlayerService.AddCash(player, 400)
		end
	end
	return true, def.message or "Code redeemed!"
end

function CodeService.Init(deps)
	PlayerService = deps.PlayerService
	PlotService = deps.PlotService
	EggService = deps.EggService
	DataService = deps.DataService

	Remotes.Function("RedeemCode").OnServerInvoke = function(player, code)
		local ok, message = CodeService.Redeem(player, code)
		return { ok = ok, message = message }
	end
end

return CodeService
