--[[
	Main server. WorldBoot.server.luau builds a guaranteed city with zero requires.
	This script layers gameplay services on top. Every require/init is pcalled so
	one broken module cannot wipe the map or leave Play looking empty.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ProximityPromptService = game:GetService("ProximityPromptService")

local function safeRequire(inst: Instance?): (boolean, any)
	if not inst then
		return false, "missing instance"
	end
	local ok, result = pcall(require, inst)
	return ok, result
end

local function waitShared(name: string, timeout: number?)
	local shared = ReplicatedStorage:WaitForChild("Shared", timeout or 10)
	if not shared then
		return nil
	end
	return shared:WaitForChild(name, timeout or 10)
end

local GameInfo
do
	local ok, result = safeRequire(waitShared("GameInfo", 10))
	if ok then
		GameInfo = result
	else
		warn("[EggsAfterDark] GameInfo failed to load:", result)
		GameInfo = { Name = "Eggs After Dark", Version = "3.0.4-safe", Theme = {} }
	end
end

local Remotes
do
	local ok, result = safeRequire(waitShared("Remotes", 10))
	if ok then
		Remotes = result
		pcall(function()
			Remotes.Ensure()
		end)
	else
		warn("[EggsAfterDark] Remotes failed:", result)
	end
end

-- Build the rich Neon Nest map first (WorldBoot now waits and only falls back).
do
	local okMod, WorldBuilder = safeRequire(script:FindFirstChild("WorldBuilder"))
	if okMod and WorldBuilder and WorldBuilder.Build then
		local okBuild, err = pcall(function()
			WorldBuilder.Build()
		end)
		if not okBuild then
			warn("[EggsAfterDark] WorldBuilder.Build FAILED:", err)
		else
			print("[EggsAfterDark] WorldBuilder.Build OK — concept map live")
		end
	else
		warn("[EggsAfterDark] WorldBuilder module unavailable:", WorldBuilder)
	end

	local world = workspace:FindFirstChild("EggsAfterDarkWorld")
	local n = 0
	if world then
		for _, d in world:GetDescendants() do
			if d:IsA("BasePart") then
				n += 1
			end
		end
		print(string.format(
			"[EggsAfterDark] world parts=%d MapVersion=%s MapName=%s",
			n,
			tostring(world:GetAttribute("MapVersion")),
			tostring(world:GetAttribute("MapName"))
		))
	else
		warn("[EggsAfterDark] No EggsAfterDarkWorld after build")
	end
end

local services: { [string]: any } = {}

local function loadService(name: string): any?
	local ok, mod = safeRequire(script:FindFirstChild(name))
	if not ok then
		warn("[EggsAfterDark] service load failed:", name, mod)
		return nil
	end
	services[name] = mod
	return mod
end

local DataService = loadService("DataService")
local PlayerService = loadService("PlayerService")
local WorldBuilder = services.WorldBuilder or loadService("WorldBuilder")
local CycleService = loadService("CycleService")
local PlotService = loadService("PlotService")
local EggService = loadService("EggService")
local HatchService = loadService("HatchService")
local StealService = loadService("StealService")
local CombatService = loadService("CombatService")
local SecurityService = loadService("SecurityService")
local EventService = loadService("EventService")
local QuestService = loadService("QuestService")
local CollectionService = loadService("CollectionService")
local RebirthService = loadService("RebirthService")
local LeaderboardService = loadService("LeaderboardService")
local TutorialService = loadService("TutorialService")
local SecretsService = loadService("SecretsService")
local BlackMarketService = loadService("BlackMarketService")
local CitySystems = loadService("CitySystems")
local WorldAttractions = loadService("WorldAttractions")
local LabService = loadService("LabService")
local CodeService = loadService("CodeService")
local WorldEggService = loadService("WorldEggService")
local AdminService = loadService("AdminService")

local function tryInit(name: string, fn: () -> ())
	local ok, err = pcall(fn)
	if not ok then
		warn("[EggsAfterDark] Init failed:", name, err)
	end
end

if DataService then
	tryInit("DataService", function()
		DataService.Init()
	end)
end
if PlayerService and DataService then
	tryInit("PlayerService", function()
		PlayerService.Init({ DataService = DataService })
	end)
end
if PlotService then
	tryInit("PlotService", function()
		PlotService.Init()
	end)
end
if CycleService and WorldBuilder then
	tryInit("CycleService", function()
		CycleService.Start(WorldBuilder)
	end)
end
if SecurityService then
	tryInit("SecurityService", function()
		SecurityService.Init({
			PlayerService = PlayerService,
			PlotService = PlotService,
			DataService = DataService,
		})
	end)
end
if EventService then
	tryInit("EventService", function()
		EventService.Init({
			CycleService = CycleService,
			WorldBuilder = WorldBuilder,
			PlayerService = PlayerService,
		})
	end)
end
if CollectionService then
	tryInit("CollectionService", function()
		CollectionService.Init({
			PlayerService = PlayerService,
			DataService = DataService,
		})
	end)
end
if EggService then
	tryInit("EggService", function()
		EggService.Init({
			PlotService = PlotService,
			CycleService = CycleService,
			PlayerService = PlayerService,
			DataService = DataService,
			EventService = EventService,
			HatchService = HatchService,
		})
	end)
end
if HatchService then
	tryInit("HatchService", function()
		HatchService.Init({
			EggService = EggService,
			PlotService = PlotService,
			PlayerService = PlayerService,
			DataService = DataService,
			CollectionService = CollectionService,
		})
	end)
end
if StealService then
	tryInit("StealService", function()
		StealService.Init({
			PlotService = PlotService,
			EggService = EggService,
			CycleService = CycleService,
			PlayerService = PlayerService,
			EventService = EventService,
			SecurityService = SecurityService,
		})
	end)
end
if CombatService then
	tryInit("CombatService", function()
		CombatService.Init({ StealService = StealService })
	end)
end
if QuestService then
	tryInit("QuestService", function()
		QuestService.Init({
			PlayerService = PlayerService,
			DataService = DataService,
		})
	end)
end
if RebirthService then
	tryInit("RebirthService", function()
		RebirthService.Init({
			PlayerService = PlayerService,
			DataService = DataService,
			EggService = EggService,
			PlotService = PlotService,
		})
	end)
end
if LeaderboardService then
	tryInit("LeaderboardService", function()
		LeaderboardService.Init({ PlayerService = PlayerService })
	end)
end
if TutorialService then
	tryInit("TutorialService", function()
		TutorialService.Init({
			PlayerService = PlayerService,
			DataService = DataService,
		})
	end)
end
if SecretsService then
	tryInit("SecretsService", function()
		SecretsService.Init({
			PlayerService = PlayerService,
			DataService = DataService,
			EggService = EggService,
			PlotService = PlotService,
		})
	end)
end
if BlackMarketService then
	tryInit("BlackMarketService", function()
		BlackMarketService.Init({
			CycleService = CycleService,
			PlayerService = PlayerService,
			EggService = EggService,
			PlotService = PlotService,
			DataService = DataService,
		})
	end)
end
if CitySystems then
	tryInit("CitySystems", function()
		CitySystems.Init({
			CycleService = CycleService,
			PlayerService = PlayerService,
			PlotService = PlotService,
			EggService = EggService,
			LeaderboardService = LeaderboardService,
		})
	end)
end
if WorldAttractions then
	tryInit("WorldAttractions", function()
		WorldAttractions.Init({
			CycleService = CycleService,
			PlayerService = PlayerService,
			PlotService = PlotService,
			EggService = EggService,
			QuestService = QuestService,
			LeaderboardService = LeaderboardService,
			DataService = DataService,
		})
	end)
end
if LabService then
	tryInit("LabService", function()
		LabService.Init({
			PlayerService = PlayerService,
			PlotService = PlotService,
			DataService = DataService,
			EggService = EggService,
		})
	end)
end
if CodeService then
	tryInit("CodeService", function()
		CodeService.Init({
			PlayerService = PlayerService,
			PlotService = PlotService,
			EggService = EggService,
			DataService = DataService,
		})
	end)
end
if WorldEggService then
	tryInit("WorldEggService", function()
		WorldEggService.Init({
			PlayerService = PlayerService,
			EggService = EggService,
			PlotService = PlotService,
			DataService = DataService,
		})
	end)
end
if AdminService then
	tryInit("AdminService", function()
		AdminService.Init({
			PlayerService = PlayerService,
			EggService = EggService,
			PlotService = PlotService,
			DataService = DataService,
			WorldBuilder = WorldBuilder,
			CycleService = CycleService,
			EventService = EventService,
			WorldEggService = WorldEggService,
			TutorialService = TutorialService,
			RebirthService = RebirthService,
			CollectionService = CollectionService,
			QuestService = QuestService,
		})
	end)
end

-- Safe map teleports (MasterLayout destinations)
if Remotes and Remotes.Function then
	pcall(function()
		local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
		Remotes.Function("TeleportTo").OnServerInvoke = function(player, locationId)
			if typeof(locationId) ~= "string" then
				return { ok = false, message = "Invalid location" }
			end
			local dest = MasterLayout.Teleports[locationId]
			if not dest then
				return { ok = false, message = "Unknown location" }
			end
			local character = player.Character
			local hrp = character and character:FindFirstChild("HumanoidRootPart")
			if not (hrp and hrp:IsA("BasePart")) then
				return { ok = false, message = "No character" }
			end
			hrp.CFrame = dest + Vector3.new(0, 3, 0)
			return { ok = true, message = "Traveled to " .. locationId }
		end
	end)
end

if Remotes and Remotes.Function then
	pcall(function()
		Remotes.Function("GetState").OnServerInvoke = function(player)
			local plot = PlotService and PlotService.GetPlot(player)
			return {
				cycle = CycleService and CycleService.GetSnapshot() or { phase = "Day" },
				plot = plot and plot.Name or nil,
				carrying = StealService and StealService.GetCarry(player) ~= nil or false,
				version = GameInfo.Version,
				profile = PlayerService and PlayerService.PublicProfile(player) or nil,
				event = EventService and EventService.GetActiveNightEvent() and {
					id = EventService.GetActiveNightEvent().Id,
					name = EventService.GetActiveNightEvent().DisplayName,
					description = EventService.GetActiveNightEvent().Description,
				} or nil,
				quests = QuestService and QuestService.Public(player) or {},
				rebirth = RebirthService and RebirthService.Preview(player) or nil,
				upgrades = GameInfo.DefenseUpgrades,
			}
		end
	end)
end

local function onPlayer(player: Player)
	if not PlayerService then
		return
	end
	pcall(function()
		PlayerService.Setup(player)
	end)
	if QuestService then
		pcall(function()
			QuestService.Ensure(player)
		end)
	end

	task.defer(function()
		local plot = PlotService and PlotService.Assign(player)
		if plot and EggService then
			pcall(function()
				EggService.RestoreFromProfile(player)
			end)
			if SecurityService then
				pcall(function()
					SecurityService.RefreshNestVisuals(player)
				end)
			end
		end
		if Remotes and Remotes.Event then
			pcall(function()
				if CycleService then
					Remotes.Event("CycleChanged"):FireClient(player, CycleService.GetSnapshot())
				end
				if PlayerService then
					Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
				end
				Remotes.Event("Notify"):FireClient(player, {
					kind = "info",
					text = "Walk to the cyan BUY pad → open Shop → buy a Common egg.",
				})
			end)
		end
		if TutorialService then
			pcall(function()
				TutorialService.Start(player)
			end)
		end
		task.delay(1.2, function()
			if player.Parent and Remotes and Remotes.Event then
				pcall(function()
					Remotes.Event("GuidePulse"):FireClient(player)
				end)
			end
		end)
	end)

	player.CharacterAdded:Connect(function(character)
		task.wait(0.35)
		local plot = PlotService and PlotService.GetPlot(player)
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
	local plot = PlotService and PlotService.GetPlot(player)
	local profile = PlayerService and PlayerService.GetProfile(player)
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
		if DataService then
			DataService.MarkDirty(player)
		end
	end
	if LeaderboardService then
		pcall(function()
			LeaderboardService.UpdatePlayer(player)
		end)
	end
	if DataService then
		pcall(function()
			DataService.Release(player)
		end)
	end
	if PlotService then
		pcall(function()
			PlotService.Release(player)
		end)
	end
end)

ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
	if not Remotes or not Remotes.Event then
		return
	end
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
		if EggService then
			local ok, message = EggService.SellEggs(player)
			Remotes.Event("Notify"):FireClient(player, {
				kind = if ok then "success" else "error",
				text = message or (ok and "Sold!" or "Nothing to sell"),
			})
			if not ok then
				Remotes.Event("OpenPanel"):FireClient(player, "Shop")
			end
		end
	elseif prompt.Name == "ClaimDailyPrompt" then
		if RebirthService and RebirthService.ClaimDaily then
			local ok, message = RebirthService.ClaimDaily(player)
			Remotes.Event("Notify"):FireClient(player, {
				kind = if ok then "success" else "error",
				text = message or (ok and "Daily claimed!" or "Come back tomorrow"),
			})
		end
	end
end)

print(string.format("[%s] server online — v%s", GameInfo.Name or "Eggs After Dark", tostring(GameInfo.Version)))
