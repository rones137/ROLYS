local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local RebirthService = {}

local PlayerService
local DataService
local EggService
local PlotService

function RebirthService.Preview(player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return nil
	end
	local cost = GameInfo.RebirthCost(profile.Rebirths or 0)
	return {
		Cost = cost,
		CanAfford = (profile.Cash or 0) >= cost,
		NextBonus = GameInfo.RebirthIncomeBonus,
		CurrentRebirths = profile.Rebirths or 0,
		Keeps = { "Collection", "Achievements", "Cosmetics/Titles", "Rebirth count", "Settings" },
		Resets = { "Cash", "Nest eggs", "Temporary upgrades" },
	}
end

function RebirthService.DoRebirth(player: Player): (boolean, string?)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	local cost = GameInfo.RebirthCost(profile.Rebirths or 0)
	if (profile.Cash or 0) < cost then
		return false, "Need $" .. cost
	end

	profile.Cash = 0
	profile.Eggs = {}
	profile.Upgrades = {}
	profile.Rebirths = (profile.Rebirths or 0) + 1
	profile.Title = profile.Title or "Underground"
	DataService.MarkDirty(player)

	local plot = PlotService.GetPlot(player)
	if plot then
		local eggs = plot:FindFirstChild("Eggs")
		if eggs then
			eggs:ClearAllChildren()
		end
	end

	PlayerService.AddCash(player, GameInfo.StartingCash)
	PlayerService.SyncLeaderstats(player)
	PlayerService.CheckAchievements(player)

	-- Rebirths raise plot tier; refresh visuals after reset upgrades
	local okSec, SecurityService = pcall(function()
		return require(script.Parent.SecurityService)
	end)
	if okSec and SecurityService and SecurityService.RefreshNestVisuals then
		SecurityService.RefreshNestVisuals(player)
	end

	Remotes.Event("Announcement"):FireAllClients({
		kind = "rebirth",
		text = player.DisplayName .. " went UNDERGROUND (Rebirth " .. profile.Rebirths .. ")!",
	})
	return true, "Rebirth complete! Permanent income +" .. math.floor(GameInfo.RebirthIncomeBonus * 100) .. "% each"
end

function RebirthService.ClaimDaily(player: Player): (boolean, string?)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	profile.Daily = profile.Daily or { LastClaimDay = 0, Streak = 0 }
	local day = math.floor(os.time() / 86400)
	if profile.Daily.LastClaimDay == day then
		return false, "Already claimed today"
	end
	if profile.Daily.LastClaimDay == day - 1 then
		profile.Daily.Streak = (profile.Daily.Streak or 0) + 1
	else
		profile.Daily.Streak = 1
	end
	profile.Daily.LastClaimDay = day
	local streak = profile.Daily.Streak
	local rewards = {
		{ cash = 100 },
		{ cash = 150 },
		{ cash = 200 },
		{ cash = 300 },
		{ cash = 400 },
		{ cash = 500 },
		{ cash = 1000 },
	}
	local reward = rewards[((streak - 1) % 7) + 1]
	PlayerService.AddCash(player, reward.cash)
	DataService.MarkDirty(player)
	return true, "Day " .. streak .. " reward: $" .. reward.cash
end

function RebirthService.Init(deps)
	PlayerService = deps.PlayerService
	DataService = deps.DataService
	EggService = deps.EggService
	PlotService = deps.PlotService

	Remotes.Function("Rebirth").OnServerInvoke = function(player, confirm)
		if confirm ~= true then
			return { ok = false, message = "Confirm required", preview = RebirthService.Preview(player) }
		end
		local ok, message = RebirthService.DoRebirth(player)
		return { ok = ok, message = message, preview = RebirthService.Preview(player) }
	end

	Remotes.Function("ClaimDaily").OnServerInvoke = function(player)
		local ok, message = RebirthService.ClaimDaily(player)
		return { ok = ok, message = message }
	end
end

return RebirthService
