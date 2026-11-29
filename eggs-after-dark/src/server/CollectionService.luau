local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Creatures = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Creatures"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CollectionService = {}

local PlayerService
local DataService

local MILESTONES = { 5, 10, 25 }

local function updateMuseumProgressWall(player: Player)
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local wall = world and world:FindFirstChild("ProgressWall", true)
	if not (wall and wall:IsA("BasePart")) then
		return
	end
	local data = CollectionService.Public(player)
	local text = string.format("COLLECTION — %d / %d discovered", data.Discovered or 0, data.Total or 0)
	local bb = wall:FindFirstChild("Label")
	local label = bb and bb:FindFirstChildOfClass("TextLabel")
	if label then
		label.Text = text
	end
	-- Brighten rarity bars based on known cards of that rarity
	local byRarity: { [string]: { known: number, total: number } } = {}
	for _, card in data.Cards or {} do
		local r = card.Rarity or "Common"
		byRarity[r] = byRarity[r] or { known = 0, total = 0 }
		byRarity[r].total += 1
		if card.Known then
			byRarity[r].known += 1
		end
	end
	local museum = wall.Parent
	if museum then
		for rarity, stats in byRarity do
			local bar = museum:FindFirstChild("ProgressBar_" .. rarity)
			if bar and bar:IsA("BasePart") then
				local ratio = if stats.total > 0 then stats.known / stats.total else 0
				bar.Transparency = 0.55 - ratio * 0.45
			end
		end
	end
end

function CollectionService.CheckMilestones(player)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return
	end
	profile.CollectionRewards = profile.CollectionRewards or {}
	local count = 0
	for _ in profile.Discovered or {} do
		count += 1
	end
	for _, m in MILESTONES do
		local key = "m" .. m
		if count >= m and not profile.CollectionRewards[key] then
			profile.CollectionRewards[key] = true
			local reward = m * 40
			PlayerService.AddCash(player, reward)
			Remotes.Event("Notify"):FireClient(player, {
				kind = "success",
				text = "Collection milestone " .. m .. "! +$" .. reward,
			})
			DataService.MarkDirty(player)
		end
	end
	task.defer(updateMuseumProgressWall, player)
end

function CollectionService.Public(player)
	local profile = PlayerService.GetProfile(player)
	local discovered = profile and profile.Discovered or {}
	local creatures = profile and profile.Creatures or {}
	local cards = {}
	for _, c in Creatures.List do
		local known = discovered[c.Id] == true
		table.insert(cards, {
			Id = c.Id,
			Name = known and c.Name or "???",
			Rarity = c.Rarity,
			Description = known and c.Description or "Undiscovered",
			Known = known,
			Color = { c.Color.R, c.Color.G, c.Color.B },
			Mutation = creatures[c.Id] and creatures[c.Id].mutation or nil,
			Count = creatures[c.Id] and creatures[c.Id].count or 0,
		})
	end
	return {
		Cards = cards,
		Discovered = PlayerService.DiscoverCount(player),
		Total = Creatures.Count(),
	}
end

function CollectionService.Init(deps)
	PlayerService = deps.PlayerService
	DataService = deps.DataService

	Remotes.Function("GetCollection").OnServerInvoke = function(player)
		task.defer(updateMuseumProgressWall, player)
		return CollectionService.Public(player)
	end
end

return CollectionService
