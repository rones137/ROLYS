local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local DataService = require(script:WaitForChild("DataService"))
local PlayerService = require(script:WaitForChild("PlayerService"))
local WorldBuilder = require(script:WaitForChild("WorldBuilder"))
local CycleService = require(script:WaitForChild("CycleService"))
local PlotService = require(script:WaitForChild("PlotService"))
local EggService = require(script:WaitForChild("EggService"))
local HatchService = require(script:WaitForChild("HatchService"))
local StealService = require(script:WaitForChild("StealService"))
local CombatService = require(script:WaitForChild("CombatService"))
local SecurityService = require(script:WaitForChild("SecurityService"))
local EventService = require(script:WaitForChild("EventService"))
local QuestService = require(script:WaitForChild("QuestService"))
local CollectionService = require(script:WaitForChild("CollectionService"))
local RebirthService = require(script:WaitForChild("RebirthService"))
local LeaderboardService = require(script:WaitForChild("LeaderboardService"))
local TutorialService = require(script:WaitForChild("TutorialService"))

Remotes.Ensure()
DataService.Init()
PlayerService.Init({ DataService = DataService })
PlotService.Init()

-- Build world AFTER remotes exist; never let a map error kill buy/sell handlers
local buildOk, buildErr = pcall(function()
	WorldBuilder.Build()
end)
if not buildOk then
	warn("[EggsAfterDark] WorldBuilder.Build FAILED:", buildErr)
	-- Minimal fallback so nests/shop pads still exist
	local world = workspace:FindFirstChild("EggsAfterDarkWorld")
	if not world then
		world = Instance.new("Folder")
		world.Name = "EggsAfterDarkWorld"
		world.Parent = workspace
	end
	if not world:FindFirstChild("Plots") then
		local plots = Instance.new("Folder")
		plots.Name = "Plots"
		plots.Parent = world
		for i = 1, 8 do
			local plot = Instance.new("Folder")
			plot.Name = "Plot" .. i
			plot.Parent = plots
			local owner = Instance.new("ObjectValue")
			owner.Name = "Owner"
			owner.Parent = plot
			Instance.new("Folder", plot).Name = "Eggs"
			local nest = Instance.new("Part")
			nest.Name = "NestPad"
			nest.Anchored = true
			nest.Size = Vector3.new(22, 1, 22)
			nest.Position = Vector3.new((i - 4.5) * 30, 1, 80)
			nest.Color = Color3.fromRGB(60, 50, 40)
			nest.Parent = plot
			local spawn = Instance.new("SpawnLocation")
			spawn.Name = "PlotSpawn"
			spawn.Anchored = true
			spawn.Size = Vector3.new(6, 1, 6)
			spawn.Position = nest.Position + Vector3.new(0, 2, 10)
			spawn.Duration = 0
			spawn.Neutral = true
			spawn.Parent = plot
		end
	end
end

CycleService.Start(WorldBuilder)

SecurityService.Init({
	PlayerService = PlayerService,
	PlotService = PlotService,
	DataService = DataService,
})

EventService.Init({
	CycleService = CycleService,
	WorldBuilder = WorldBuilder,
	PlayerService = PlayerService,
})

CollectionService.Init({
	PlayerService = PlayerService,
	DataService = DataService,
})

EggService.Init({
	PlotService = PlotService,
	CycleService = CycleService,
	PlayerService = PlayerService,
	DataService = DataService,
	EventService = EventService,
	HatchService = HatchService,
})

HatchService.Init({
	EggService = EggService,
	PlotService = PlotService,
	PlayerService = PlayerService,
	DataService = DataService,
	CollectionService = CollectionService,
})

StealService.Init({
	PlotService = PlotService,
	EggService = EggService,
	CycleService = CycleService,
	PlayerService = PlayerService,
	EventService = EventService,
	SecurityService = SecurityService,
})

CombatService.Init({ StealService = StealService })

QuestService.Init({
	PlayerService = PlayerService,
	DataService = DataService,
})

RebirthService.Init({
	PlayerService = PlayerService,
	DataService = DataService,
	EggService = EggService,
	PlotService = PlotService,
})

LeaderboardService.Init({ PlayerService = PlayerService })
TutorialService.Init({
	PlayerService = PlayerService,
	DataService = DataService,
})

local SecretsService = require(script:WaitForChild("SecretsService"))
SecretsService.Init({
	PlayerService = PlayerService,
	DataService = DataService,
	EggService = EggService,
	PlotService = PlotService,
})

local BlackMarketService = require(script:WaitForChild("BlackMarketService"))
BlackMarketService.Init({
	CycleService = CycleService,
	PlayerService = PlayerService,
	EggService = EggService,
	PlotService = PlotService,
	DataService = DataService,
})

local CitySystems = require(script:WaitForChild("CitySystems"))
CitySystems.Init({
	CycleService = CycleService,
	PlayerService = PlayerService,
	PlotService = PlotService,
	EggService = EggService,
	LeaderboardService = LeaderboardService,
})

local WorldAttractions = require(script:WaitForChild("WorldAttractions"))
WorldAttractions.Init({
	CycleService = CycleService,
	PlayerService = PlayerService,
	PlotService = PlotService,
	EggService = EggService,
	QuestService = QuestService,
	LeaderboardService = LeaderboardService,
	DataService = DataService,
})

local LabService = require(script:WaitForChild("LabService"))
LabService.Init({
	PlayerService = PlayerService,
	PlotService = PlotService,
	DataService = DataService,
	EggService = EggService,
})

local CodeService = require(script:WaitForChild("CodeService"))
CodeService.Init({
	PlayerService = PlayerService,
	PlotService = PlotService,
	EggService = EggService,
	DataService = DataService,
})

Remotes.Function("GetState").OnServerInvoke = function(player)
	local plot = PlotService.GetPlot(player)
	return {
		cycle = CycleService.GetSnapshot(),
		plot = plot and plot.Name or nil,
		carrying = StealService.GetCarry(player) ~= nil,
		version = GameInfo.Version,
		profile = PlayerService.PublicProfile(player),
		event = EventService.GetActiveNightEvent() and {
			id = EventService.GetActiveNightEvent().Id,
			name = EventService.GetActiveNightEvent().DisplayName,
			description = EventService.GetActiveNightEvent().Description,
		} or nil,
		quests = QuestService.Public(player),
		rebirth = RebirthService.Preview(player),
		upgrades = GameInfo.DefenseUpgrades,
	}
end

local function onPlayer(player: Player)
	PlayerService.Setup(player)
	QuestService.Ensure(player)

	task.defer(function()
		local plot = PlotService.Assign(player)
		if plot then
			EggService.RestoreFromProfile(player)
			SecurityService.RefreshNestVisuals(player)
		end
		Remotes.Event("CycleChanged"):FireClient(player, CycleService.GetSnapshot())
		Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
		TutorialService.Start(player)
		Remotes.Event("Notify"):FireClient(player, {
			kind = "info",
			text = "Tap SHOP → buy a Common egg. Hatch it on your nest.",
		})
		task.delay(1.2, function()
			if player.Parent then
				Remotes.Event("GuidePulse"):FireClient(player)
			end
		end)
	end)

	player.CharacterAdded:Connect(function(character)
		task.wait(0.35)
		local plot = PlotService.GetPlot(player)
		local spawn = plot and plot:FindFirstChild("PlotSpawn")
		local hrp = character:FindFirstChild("HumanoidRootPart")
		if spawn and spawn:IsA("BasePart") and hrp and hrp:IsA("BasePart") then
			hrp.CFrame = spawn.CFrame + Vector3.new(0, 3, 0)
		end
	end)
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	onPlayer(player)
end

Players.PlayerRemoving:Connect(function(player)
	-- Persist eggs from world into profile before release
	local plot = PlotService.GetPlot(player)
	local profile = PlayerService.GetProfile(player)
	if plot and profile then
		local folder = plot:FindFirstChild("Eggs")
		local list = {}
		if folder then
			for _, egg in folder:GetChildren() do
				if egg:IsA("Model") then
					table.insert(list, {
						id = egg:GetAttribute("EggId"),
						rarity = egg:GetAttribute("Rarity"),
						mutation = egg:GetAttribute("Mutation"),
						value = egg:GetAttribute("Value"),
						slot = egg:GetAttribute("SlotIndex"),
					})
				end
			end
		end
		profile.Eggs = list
		DataService.MarkDirty(player)
	end
	LeaderboardService.UpdatePlayer(player)
	DataService.Release(player)
	PlotService.Release(player)
end)

-- Building / pad prompts → open UI / sell
local ProximityPromptService = game:GetService("ProximityPromptService")
ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
	if prompt.Name == "OpenShopPrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "Shop")
	elseif prompt.Name == "OpenMuseumPrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "Collection")
	elseif prompt.Name == "OpenRebirthPrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "Rebirth")
	elseif prompt.Name == "OpenBlackMarketPrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "BlackMarket")
	elseif prompt.Name == "OpenLabPrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "Lab")
	elseif prompt.Name == "UpgradePrompt" then
		Remotes.Event("OpenPanel"):FireClient(player, "Upgrades")
	elseif prompt.Name == "SellPrompt" then
		-- Direct sell (also handled in StealService — double-fire is ok / same result)
		local ok, message = EggService.SellEggs(player)
		Remotes.Event("Notify"):FireClient(player, {
			kind = if ok then "success" else "error",
			text = message or (ok and "Sold!" or "Nothing to sell"),
		})
		-- Also poke shop open so they see the Sell button next time
		if not ok then
			Remotes.Event("OpenPanel"):FireClient(player, "Shop")
		end
	end
end)

print(string.format("[%s] server online — v%s (Egg City — The Neon Nest)", GameInfo.Name, GameInfo.Version))
