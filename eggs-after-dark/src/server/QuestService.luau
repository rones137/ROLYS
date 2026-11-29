local ReplicatedStorage = game:GetService("ReplicatedStorage")

local QuestsConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("QuestsConfig"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local QuestService = {}

local PlayerService
local DataService

local function dayKey(): number
	return math.floor(os.time() / 86400)
end

local function weekKey(): number
	return math.floor(os.time() / (86400 * 7))
end

local function pick(pool, count: number, rng: Random)
	local copy = table.clone(pool)
	local out = {}
	for _ = 1, math.min(count, #copy) do
		local i = rng:NextInteger(1, #copy)
		table.insert(out, {
			Id = copy[i].Id,
			Title = copy[i].Title,
			Description = copy[i].Description,
			Stat = copy[i].Stat,
			Target = copy[i].Target,
			RewardCash = copy[i].RewardCash,
			RewardXP = copy[i].RewardXP,
			Progress = 0,
			Claimed = false,
		})
		table.remove(copy, i)
	end
	return out
end

function QuestService.Ensure(player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return
	end
	profile.Quests = profile.Quests or {}
	local d = dayKey()
	local w = weekKey()
	if profile.Quests.DailyDay ~= d then
		profile.Quests.DailyDay = d
		profile.Quests.Daily = pick(QuestsConfig.DailyPool, 3, Random.new(player.UserId + d))
		DataService.MarkDirty(player)
	end
	if profile.Quests.WeeklyWeek ~= w then
		profile.Quests.WeeklyWeek = w
		profile.Quests.Weekly = pick(QuestsConfig.WeeklyPool, 2, Random.new(player.UserId + w))
		DataService.MarkDirty(player)
	end
end

function QuestService.UpdateProgress(player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return
	end
	QuestService.Ensure(player)
	local stats = profile.Stats or {}
	local function apply(list)
		if typeof(list) ~= "table" then
			return
		end
		for _, q in list do
			if not q.Claimed then
				local val = stats[q.Stat] or 0
				if q.Stat == "Level" then
					val = profile.Level or 1
				end
				q.Progress = math.min(q.Target, val)
			end
		end
	end
	apply(profile.Quests.Daily)
	apply(profile.Quests.Weekly)
	DataService.MarkDirty(player)
end

function QuestService.Claim(player: Player, questId: string): (boolean, string?)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	QuestService.UpdateProgress(player)
	local function try(list)
		for _, q in list or {} do
			if q.Id == questId then
				if q.Claimed then
					return false, "Already claimed"
				end
				if (q.Progress or 0) < q.Target then
					return false, "Not complete"
				end
				q.Claimed = true
				PlayerService.AddCash(player, q.RewardCash or 0)
				PlayerService.AddXP(player, q.RewardXP or 0)
				DataService.MarkDirty(player)
				return true, "Claimed " .. q.Title
			end
		end
		return nil
	end
	local ok, msg = try(profile.Quests.Daily)
	if ok ~= nil then
		return ok, msg
	end
	ok, msg = try(profile.Quests.Weekly)
	if ok ~= nil then
		return ok, msg
	end
	return false, "Quest not found"
end

function QuestService.Public(player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return { Daily = {}, Weekly = {} }
	end
	QuestService.UpdateProgress(player)
	return {
		Daily = profile.Quests.Daily,
		Weekly = profile.Quests.Weekly,
	}
end

function QuestService.Init(deps)
	PlayerService = deps.PlayerService
	DataService = deps.DataService

	Remotes.Function("ClaimQuest").OnServerInvoke = function(player, questId)
		if typeof(questId) ~= "string" then
			return { ok = false, message = "Bad" }
		end
		local ok, message = QuestService.Claim(player, questId)
		return { ok = ok, message = message, quests = QuestService.Public(player) }
	end

	PlayerService.On("Stat", function(player)
		QuestService.UpdateProgress(player)
	end)
end

return QuestService
