local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Creatures = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Creatures"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CollectionService = {}

local PlayerService
local DataService

local MILESTONES = { 5, 10, 25 }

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
		return CollectionService.Public(player)
	end
end

return CollectionService
