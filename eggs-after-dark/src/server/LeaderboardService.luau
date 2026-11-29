local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local LeaderboardService = {}

local PlayerService
local stores = {}
local cache = {
	Cash = {},
	Stolen = {},
	Level = {},
	Rebirths = {},
	Discoveries = {},
}
local lastRefresh = 0

local function getStore(name: string)
	if stores[name] then
		return stores[name]
	end
	local ok, store = pcall(function()
		return DataStoreService:GetOrderedDataStore(name)
	end)
	if ok then
		stores[name] = store
		return store
	end
	return nil
end

function LeaderboardService.UpdatePlayer(player: Player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return
	end
	local maps = {
		{ GameInfo.OrderedCashStore, profile.Cash or 0 },
		{ GameInfo.OrderedStolenStore, profile.Stolen or 0 },
		{ GameInfo.OrderedLevelStore, profile.Level or 1 },
		{ GameInfo.OrderedRebirthStore, profile.Rebirths or 0 },
		{ GameInfo.OrderedDiscoverStore, PlayerService.DiscoverCount(player) },
	}
	for _, entry in maps do
		local store = getStore(entry[1])
		if store then
			pcall(function()
				store:SetAsync(tostring(player.UserId), math.floor(math.max(0, entry[2])))
			end)
		end
	end
end

local function fetch(storeName: string): { any }
	local store = getStore(storeName)
	local out = {}
	if not store then
		-- fallback: local players only
		for _, player in Players:GetPlayers() do
			local profile = PlayerService.GetProfile(player)
			if profile then
				table.insert(out, {
					Name = player.DisplayName,
					Value = 0,
					UserId = player.UserId,
				})
			end
		end
		return out
	end
	local ok, pages = pcall(function()
		return store:GetSortedAsync(false, 10)
	end)
	if not ok or not pages then
		return out
	end
	local page = pages:GetCurrentPage()
	for _, item in page do
		local userId = tonumber(item.key)
		local name = "Player"
		if userId then
			local ok2, result = pcall(function()
				return Players:GetNameFromUserIdAsync(userId)
			end)
			if ok2 then
				name = result
			end
		end
		table.insert(out, { Name = name, Value = item.value, UserId = userId })
	end
	return out
end

function LeaderboardService.GetCached(kind: string?): { any }
	LeaderboardService.Refresh()
	if kind == "Stolen" then
		return cache.Stolen
	elseif kind == "Level" then
		return cache.Level
	elseif kind == "Rebirths" then
		return cache.Rebirths
	elseif kind == "Discoveries" then
		return cache.Discoveries
	end
	return cache.Cash
end

function LeaderboardService.Refresh()
	if os.clock() - lastRefresh < 30 then
		return cache
	end
	lastRefresh = os.clock()
	cache.Cash = fetch(GameInfo.OrderedCashStore)
	cache.Stolen = fetch(GameInfo.OrderedStolenStore)
	cache.Level = fetch(GameInfo.OrderedLevelStore)
	cache.Rebirths = fetch(GameInfo.OrderedRebirthStore)
	cache.Discoveries = fetch(GameInfo.OrderedDiscoverStore)
	return cache
end

function LeaderboardService.Init(deps)
	PlayerService = deps.PlayerService

	Remotes.Function("GetLeaderboards").OnServerInvoke = function()
		return LeaderboardService.Refresh()
	end

	task.spawn(function()
		while true do
			task.wait(60)
			for _, player in Players:GetPlayers() do
				LeaderboardService.UpdatePlayer(player)
			end
			LeaderboardService.Refresh()
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		LeaderboardService.UpdatePlayer(player)
	end)
end

return LeaderboardService
