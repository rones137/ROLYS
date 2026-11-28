local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

print(string.format("[%s] server online — v%s", GameInfo.Name, GameInfo.Version))

-- Placeholder: player join + leaderstats (Cash, EggsStolen)
game.Players.PlayerAdded:Connect(function(player)
	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local cash = Instance.new("IntValue")
	cash.Name = "Cash"
	cash.Value = 0
	cash.Parent = leaderstats

	local eggs = Instance.new("IntValue")
	eggs.Name = "Eggs"
	eggs.Value = 0
	eggs.Parent = leaderstats

	print(string.format("[%s] %s joined", GameInfo.Name, player.Name))
end)
