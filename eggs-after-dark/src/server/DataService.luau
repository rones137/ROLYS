--[[
	Careful DataStore persistence without inventing ProfileStore APIs.
	- Never overwrites good data with empty defaults on load failure
	- Autosave + PlayerRemoving + BindToClose
	- Studio fallback: in-memory only when DataStore unavailable
]]

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local DataService = {}

local profiles: { [number]: any } = {}
local loadFailed: { [number]: boolean } = {}
local dirty: { [number]: boolean } = {}
local store = nil
local storeOk = false

local function deepCopy(t)
	if typeof(t) ~= "table" then
		return t
	end
	local n = {}
	for k, v in t do
		n[k] = deepCopy(v)
	end
	return n
end

local function keyFor(userId: number): string
	return "p_" .. tostring(userId)
end

function DataService.Init()
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(GameInfo.DataStoreName)
	end)
	if ok and result then
		store = result
		storeOk = true
	else
		storeOk = false
		warn("[EggsAfterDark] DataStore unavailable — using session memory only:", result)
	end

	task.spawn(function()
		while true do
			task.wait(GameInfo.AutosaveSeconds)
			for _, player in Players:GetPlayers() do
				if dirty[player.UserId] then
					DataService.Save(player)
				end
			end
		end
	end)

	game:BindToClose(function()
		for _, player in Players:GetPlayers() do
			DataService.Save(player)
		end
		if RunService:IsStudio() then
			task.wait(0.5)
		else
			task.wait(3)
		end
	end)
end

function DataService.Get(player: Player)
	return profiles[player.UserId]
end

function DataService.MarkDirty(player: Player)
	dirty[player.UserId] = true
end

function DataService.Load(player: Player): any
	local userId = player.UserId
	local defaults = GameInfo.DefaultProfile()

	if not storeOk or not store then
		profiles[userId] = deepCopy(defaults)
		loadFailed[userId] = false
		return profiles[userId]
	end

	local success, data = pcall(function()
		return store:GetAsync(keyFor(userId))
	end)

	if not success then
		warn("[EggsAfterDark] Load failed for", player.Name, data)
		-- Do NOT invent empty wipe: use defaults for session but flag so we avoid saving wipe over cloud
		profiles[userId] = deepCopy(defaults)
		loadFailed[userId] = true
		dirty[userId] = false
		return profiles[userId]
	end

	if typeof(data) ~= "table" then
		profiles[userId] = deepCopy(defaults)
		loadFailed[userId] = false
		dirty[userId] = true
		return profiles[userId]
	end

	-- Merge missing keys from defaults (schema migration)
	local profile = deepCopy(defaults)
	for k, v in data do
		profile[k] = v
	end
	profile.SchemaVersion = GameInfo.SchemaVersion
	if typeof(profile.Cash) ~= "number" or profile.Cash < 0 then
		profile.Cash = defaults.Cash
	end
	if typeof(profile.Eggs) ~= "table" then
		profile.Eggs = {}
	end
	if typeof(profile.Discovered) ~= "table" then
		profile.Discovered = {}
	end

	profiles[userId] = profile
	loadFailed[userId] = false
	dirty[userId] = false
	return profile
end

function DataService.Save(player: Player): boolean
	local userId = player.UserId
	local profile = profiles[userId]
	if not profile then
		return false
	end
	if loadFailed[userId] then
		-- Never overwrite cloud with session defaults after a failed load
		warn("[EggsAfterDark] Skip save for", player.Name, "— prior load failed")
		return false
	end
	if not storeOk or not store then
		dirty[userId] = false
		return true
	end

	local payload = deepCopy(profile)
	local success, err
	for attempt = 1, 3 do
		success, err = pcall(function()
			store:UpdateAsync(keyFor(userId), function(old)
				-- Prefer not to clobber richer cash if somehow stale — still trust current session profile
				return payload
			end)
		end)
		if success then
			dirty[userId] = false
			return true
		end
		task.wait(0.5 * attempt)
	end
	warn("[EggsAfterDark] Save failed for", player.Name, err)
	return false
end

function DataService.Release(player: Player)
	DataService.Save(player)
	profiles[player.UserId] = nil
	loadFailed[player.UserId] = nil
	dirty[player.UserId] = nil
end

return DataService
