local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local AchievementsConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("AchievementsConfig"))

local PlayerService = {}

local DataService
local listeners: { [string]: { (...any) -> () } } = {}

local function fire(event: string, ...)
	local list = listeners[event]
	if not list then
		return
	end
	for _, fn in list do
		task.spawn(fn, ...)
	end
end

function PlayerService.On(event: string, fn: (...any) -> ())
	listeners[event] = listeners[event] or {}
	table.insert(listeners[event], fn)
end

local function ensureLeaderstats(player: Player, profile: any)
	local stats = player:FindFirstChild("leaderstats")
	if not stats then
		stats = Instance.new("Folder")
		stats.Name = "leaderstats"
		stats.Parent = player
	end

	local function intVal(name: string, value: number)
		local v = stats:FindFirstChild(name)
		if not v then
			v = Instance.new("IntValue")
			v.Name = name
			v.Parent = stats
		end
		;(v :: IntValue).Value = math.floor(value)
		return v :: IntValue
	end

	intVal("Cash", profile.Cash or 0)
	intVal("Eggs", #(profile.Eggs or {}))
	intVal("Stolen", profile.Stolen or 0)
	intVal("Level", profile.Level or 1)
	intVal("Rebirths", profile.Rebirths or 0)
end

function PlayerService.SyncLeaderstats(player: Player)
	local profile = DataService.Get(player)
	if not profile then
		return
	end
	ensureLeaderstats(player, profile)
end

function PlayerService.GetProfile(player: Player)
	return DataService.Get(player)
end

function PlayerService.AddCash(player: Player, amount: number)
	local profile = DataService.Get(player)
	if not profile then
		return
	end
	local maxCash = GameInfo.MaxCash or 1e15
	profile.Cash = math.clamp(math.floor((profile.Cash or 0) + amount), 0, maxCash)
	DataService.MarkDirty(player)
	PlayerService.SyncLeaderstats(player)
	Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
end

function PlayerService.SpendCash(player: Player, amount: number): boolean
	local profile = DataService.Get(player)
	if not profile then
		return false
	end
	amount = math.floor(amount)
	if amount < 0 or profile.Cash < amount then
		return false
	end
	profile.Cash = math.clamp(profile.Cash - amount, 0, GameInfo.MaxCash or 1e15)
	DataService.MarkDirty(player)
	PlayerService.SyncLeaderstats(player)
	Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
	return true
end

function PlayerService.IncomeMultiplier(player: Player): number
	local profile = DataService.Get(player)
	if not profile then
		return 1
	end
	local rebirths = profile.Rebirths or 0
	local upgrades = profile.Upgrades or {}
	local incomeLvl = upgrades.IncomeBoost or 0
	local def = nil
	for _, d in GameInfo.DefenseUpgrades do
		if d.Id == "IncomeBoost" then
			def = d
			break
		end
	end
	local upgradeBonus = incomeLvl * ((def and def.IncomeBonusPerLevel) or 0.1)
	return 1 + rebirths * GameInfo.RebirthIncomeBonus + upgradeBonus
end

function PlayerService.AddXP(player: Player, amount: number)
	local profile = DataService.Get(player)
	if not profile then
		return
	end
	profile.XP = (profile.XP or 0) + math.max(0, math.floor(amount))
	local leveled = false
	while profile.XP >= GameInfo.XPRequiredForLevel(profile.Level) do
		profile.XP -= GameInfo.XPRequiredForLevel(profile.Level)
		profile.Level += 1
		leveled = true
		PlayerService.AddCash(player, 50 * profile.Level)
		Remotes.Event("Notify"):FireClient(player, {
			kind = "success",
			text = "LEVEL UP! You are now level " .. profile.Level,
		})
	end
	DataService.MarkDirty(player)
	PlayerService.SyncLeaderstats(player)
	PlayerService.CheckAchievements(player)
	if leveled then
		fire("LevelUp", player, profile.Level)
	end
	Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
end

function PlayerService.BumpStat(player: Player, stat: string, amount: number?)
	local profile = DataService.Get(player)
	if not profile then
		return
	end
	profile.Stats = profile.Stats or {}
	profile.Stats[stat] = (profile.Stats[stat] or 0) + (amount or 1)
	-- session discover helper
	if stat == "DiscoverSession" then
		profile.Stats.DiscoverSession = (profile.Stats.DiscoverSession or 0) + (amount or 1)
	end
	DataService.MarkDirty(player)
	fire("Stat", player, stat, profile.Stats[stat])
	PlayerService.CheckAchievements(player)
end

function PlayerService.DiscoverCount(player: Player): number
	local profile = DataService.Get(player)
	if not profile or typeof(profile.Discovered) ~= "table" then
		return 0
	end
	local n = 0
	for _ in profile.Discovered do
		n += 1
	end
	return n
end

function PlayerService.CheckAchievements(player: Player)
	local profile = DataService.Get(player)
	if not profile then
		return
	end
	profile.Achievements = profile.Achievements or {}
	local stats = profile.Stats or {}

	local function valueFor(statName: string): number
		if statName == "Level" then
			return profile.Level or 1
		elseif statName == "Rebirths" then
			return profile.Rebirths or 0
		elseif statName == "DiscoverCount" then
			return PlayerService.DiscoverCount(player)
		elseif statName == "UpgradesBought" then
			local total = 0
			for _, v in profile.Upgrades or {} do
				total += v
			end
			return total
		elseif statName == "GoldenMutation" then
			return stats.GoldenMutation or 0
		elseif statName == "MythicDiscover" then
			return stats.MythicDiscover or 0
		end
		return stats[statName] or 0
	end

	for _, ach in AchievementsConfig.List do
		if not profile.Achievements[ach.Id] then
			if valueFor(ach.Stat) >= ach.Target then
				profile.Achievements[ach.Id] = true
				if ach.RewardCash and ach.RewardCash > 0 then
					PlayerService.AddCash(player, ach.RewardCash)
				end
				if ach.TitleUnlock then
					profile.Title = ach.TitleUnlock
				end
				Remotes.Event("Announcement"):FireAllClients({
					kind = "achievement",
					text = player.DisplayName .. " earned " .. ach.Title .. "!",
				})
				Remotes.Event("Notify"):FireClient(player, {
					kind = "success",
					text = "Achievement: " .. ach.Title,
				})
				DataService.MarkDirty(player)
			end
		end
	end
end

function PlayerService.PublicProfile(player: Player)
	local profile = DataService.Get(player)
	if not profile then
		return nil
	end
	return {
		Cash = profile.Cash,
		Level = profile.Level,
		XP = profile.XP,
		XPNeeded = GameInfo.XPRequiredForLevel(profile.Level),
		Rebirths = profile.Rebirths,
		Stolen = profile.Stolen,
		Eggs = #(profile.Eggs or {}),
		Title = profile.Title,
		TutorialDone = profile.TutorialDone,
		Settings = profile.Settings,
		Upgrades = profile.Upgrades,
		DiscoverCount = PlayerService.DiscoverCount(player),
		CreatureTotal = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Creatures")).Count(),
		IncomeMult = PlayerService.IncomeMultiplier(player),
		Stats = profile.Stats,
		Daily = profile.Daily,
		Achievements = profile.Achievements,
	}
end

function PlayerService.Setup(player: Player)
	local profile = DataService.Load(player)
	ensureLeaderstats(player, profile)
	Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
	return profile
end

function PlayerService.Init(deps)
	DataService = deps.DataService
end

return PlayerService
