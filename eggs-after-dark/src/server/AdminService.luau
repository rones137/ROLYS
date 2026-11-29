--[[
	Full owner/Studio admin command surface (server-gated).
	Studio Play = always admin. Live = CreatorId + GameInfo.AdminUserIds.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))
local Creatures = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Creatures"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))

local AdminService = {}

local deps: any = {}

local RARITIES = {
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
	"Mythic",
	"Arcane",
	"Infernal",
	"Celestial",
	"Cosmic",
	"Divine",
	"Glitched",
	"Eternal",
	"Singularity",
	"Secret",
}

function AdminService.IsAdmin(player: Player): boolean
	if RunService:IsStudio() then
		return true
	end
	if player.UserId == game.CreatorId and game.CreatorId > 0 then
		return true
	end
	for _, id in GameInfo.AdminUserIds or {} do
		if player.UserId == id then
			return true
		end
	end
	return false
end

local function notify(player: Player, text: string, kind: string?)
	pcall(function()
		Remotes.Event("Notify"):FireClient(player, {
			Text = text,
			Kind = kind or "Info",
			text = text,
			kind = kind or "info",
		})
	end)
end

local function announce(text: string)
	pcall(function()
		Remotes.Event("Announcement"):FireAllClients({ kind = "admin", text = text })
	end)
end

local function syncProfile(player: Player)
	local PlayerService = deps.PlayerService
	if not PlayerService then
		return
	end
	PlayerService.SyncLeaderstats(player)
	Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
end

local function markDirty(player: Player)
	if deps.DataService then
		deps.DataService.MarkDirty(player)
	end
end

local function teleportTo(player: Player, cf: CFrame): boolean
	local char = player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart")
	if hrp and hrp:IsA("BasePart") then
		hrp.CFrame = cf + Vector3.new(0, 4, 0)
		return true
	end
	return false
end

local function resolveTarget(payload: any, fallback: Player): Player?
	local name = payload and (payload.target or payload.player or payload.name)
	if typeof(name) ~= "string" or name == "" or string.lower(name) == "me" then
		return fallback
	end
	local lower = string.lower(name)
	for _, p in Players:GetPlayers() do
		if string.lower(p.Name) == lower or string.lower(p.DisplayName) == lower then
			return p
		end
	end
	local partial = {}
	for _, p in Players:GetPlayers() do
		if string.find(string.lower(p.Name), lower, 1, true) then
			table.insert(partial, p)
		end
	end
	if #partial == 1 then
		return partial[1]
	end
	return nil
end

local function ensurePlot(player: Player): Folder?
	local PlotService = deps.PlotService
	if not PlotService then
		return nil
	end
	return PlotService.GetPlot(player) or PlotService.Assign(player)
end

local function syncEggsFromPlot(player: Player)
	local plot = ensurePlot(player)
	local profile = deps.PlayerService and deps.PlayerService.GetProfile(player)
	if not plot or not profile then
		return
	end
	local folder = plot:FindFirstChild("Eggs")
	local list = {}
	if folder then
		for _, egg in folder:GetChildren() do
			if egg:IsA("Model") then
				table.insert(list, {
					id = egg:GetAttribute("EggId"),
					rarity = egg:GetAttribute("Rarity"),
					mutation = egg:GetAttribute("Mutation") or "Normal",
					value = egg:GetAttribute("Value"),
					slot = egg:GetAttribute("SlotIndex"),
				})
			end
		end
	end
	profile.Eggs = list
	markDirty(player)
	syncProfile(player)
	Remotes.Event("EggUpdate"):FireClient(player, { Action = "AdminSync" })
end

local function spawnEgg(player: Player, rarity: string, mutation: string): (boolean, string)
	local EggService = deps.EggService
	local plot = ensurePlot(player)
	if not plot then
		return false, "No nest assigned"
	end
	if not GameInfo.GetRarity(rarity) then
		return false, "Unknown rarity: " .. rarity
	end
	if not Mutations.Get(mutation) then
		mutation = "Normal"
	end
	local model = EggService.CreateEggOnPlot(plot, rarity, mutation)
	if not model then
		return false, "Nest full or spawn failed"
	end
	syncEggsFromPlot(player)
	return true, string.format("Spawned %s (%s)", rarity, mutation)
end

function AdminService.Run(player: Player, action: string, payload: any): (boolean, string)
	if not AdminService.IsAdmin(player) then
		return false, "Not admin"
	end
	action = string.lower(tostring(action or ""))
	payload = if typeof(payload) == "table" then payload else {}

	local PlayerService = deps.PlayerService
	local EggService = deps.EggService
	local PlotService = deps.PlotService
	local WorldBuilder = deps.WorldBuilder
	local CycleService = deps.CycleService
	local EventService = deps.EventService
	local WorldEggService = deps.WorldEggService
	local TutorialService = deps.TutorialService
	local RebirthService = deps.RebirthService
	local DataService = deps.DataService

	local target = resolveTarget(payload, player)
	----------------------------------------------------------------
	-- Status / debug
	----------------------------------------------------------------
	if action == "ping" or action == "status" then
		local profile = PlayerService.GetProfile(player)
		local world = workspace:FindFirstChild("EggsAfterDarkWorld")
		local parts = 0
		if world then
			for _, d in world:GetDescendants() do
				if d:IsA("BasePart") then
					parts += 1
				end
			end
		end
		return true,
			string.format(
				"v%s · phase=%s · cash=$%s · eggs=%d · worldParts=%d · map=%s",
				tostring(GameInfo.Version),
				CycleService and CycleService.GetPhase() or "?",
				tostring(profile and profile.Cash or 0),
				profile and #(profile.Eggs or {}) or 0,
				parts,
				tostring(world and world:GetAttribute("MapName"))
			)
	end

	if action == "players" or action == "listplayers" then
		local names = {}
		for _, p in Players:GetPlayers() do
			table.insert(names, p.Name)
		end
		return true, (#names > 0 and table.concat(names, ", ") or "No players")
	end

	if action == "plotinfo" then
		local plot = ensurePlot(target or player)
		if not plot then
			return false, "No plot"
		end
		local folder = plot:FindFirstChild("Eggs")
		local n = folder and #folder:GetChildren() or 0
		return true, string.format("%s · %s · eggs=%d", (target or player).Name, plot.Name, n)
	end

	if action == "dumpprofile" then
		local profile = PlayerService.GetProfile(target or player)
		if not profile then
			return false, "No profile"
		end
		return true,
			string.format(
				"%s L%d XP%d R%d $%s disc=%d hatch=%d",
				(target or player).Name,
				profile.Level or 1,
				profile.XP or 0,
				profile.Rebirths or 0,
				tostring(profile.Cash or 0),
				PlayerService.DiscoverCount(target or player),
				(profile.Stats and profile.Stats.Hatched) or 0
			)
	end

	----------------------------------------------------------------
	-- Economy
	----------------------------------------------------------------
	if action == "cash" or action == "addcash" then
		if not target then
			return false, "Player not found"
		end
		local amount = math.floor(tonumber(payload.amount) or 100000)
		PlayerService.AddCash(target, amount)
		return true, string.format("+ $%s → %s", tostring(amount), target.Name)
	end

	if action == "setcash" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Cash = math.clamp(math.floor(tonumber(payload.amount) or 0), 0, GameInfo.MaxCash or 1e15)
		markDirty(target)
		syncProfile(target)
		return true, string.format("Set %s cash → $%s", target.Name, tostring(profile.Cash))
	end

	if action == "maxcash" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Cash = GameInfo.MaxCash or 1e15
		markDirty(target)
		syncProfile(target)
		return true, "Cash maxed for " .. target.Name
	end

	if action == "wipecash" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Cash = 0
		markDirty(target)
		syncProfile(target)
		return true, "Cash wiped for " .. target.Name
	end

	if action == "payall" or action == "cashall" then
		local amount = math.floor(tonumber(payload.amount) or 50000)
		local n = 0
		for _, p in Players:GetPlayers() do
			PlayerService.AddCash(p, amount)
			n += 1
		end
		announce(string.format("Admin paid everyone $%s", tostring(amount)))
		return true, string.format("Paid %d players $%s each", n, tostring(amount))
	end

	----------------------------------------------------------------
	-- Eggs / nest
	----------------------------------------------------------------
	if action == "egg" or action == "spawnegg" then
		if not target then
			return false, "Player not found"
		end
		return spawnEgg(target, tostring(payload.rarity or "Legendary"), tostring(payload.mutation or "Normal"))
	end

	if action == "eggeach" or action == "spawnallrarities" then
		if not target then
			return false, "Player not found"
		end
		local n = 0
		for _, r in RARITIES do
			local ok = spawnEgg(target, r, "Normal")
			if ok then
				n += 1
			else
				break
			end
		end
		return true, "Spawned " .. n .. " rarities onto nest"
	end

	if action == "goldenegg" then
		if not target then
			return false, "Player not found"
		end
		return spawnEgg(target, tostring(payload.rarity or "Legendary"), "Golden")
	end

	if action == "neonegg" then
		if not target then
			return false, "Player not found"
		end
		return spawnEgg(target, tostring(payload.rarity or "Mythic"), "Neon")
	end

	if action == "voidegg" then
		if not target then
			return false, "Player not found"
		end
		return spawnEgg(target, tostring(payload.rarity or "Singularity"), "Void")
	end

	if action == "filleggs" then
		if not target then
			return false, "Player not found"
		end
		local n = 0
		for i = 1, GameInfo.MaxEggsPerPlot do
			local r = RARITIES[((i - 1) % #RARITIES) + 1]
			local ok = spawnEgg(target, r, if i % 5 == 0 then "Golden" else "Normal")
			if not ok then
				break
			end
			n += 1
		end
		return true, "Filled nest with " .. n .. " eggs"
	end

	if action == "clearnest" or action == "wipeeggs" then
		if not target then
			return false, "Player not found"
		end
		local plot = ensurePlot(target)
		if not plot then
			return false, "No nest"
		end
		local folder = plot:FindFirstChild("Eggs")
		if folder then
			folder:ClearAllChildren()
		end
		local profile = PlayerService.GetProfile(target)
		if profile then
			profile.Eggs = {}
			markDirty(target)
			syncProfile(target)
		end
		Remotes.Event("EggUpdate"):FireClient(target, { Action = "Cleared" })
		return true, "Cleared nest for " .. target.Name
	end

	if action == "forceell" or action == "forcesell" or action == "sellall" then
		if not target then
			return false, "Player not found"
		end
		if not EggService or not EggService.SellEggs then
			return false, "EggService.SellEggs missing"
		end
		-- Temporarily ignore pad distance by selling via profile eggs on plot
		local plot = ensurePlot(target)
		if not plot then
			return false, "No nest"
		end
		local folder = plot:FindFirstChild("Eggs")
		local total = 0
		local count = 0
		if folder then
			for _, egg in folder:GetChildren() do
				if egg:IsA("Model") then
					total += tonumber(egg:GetAttribute("Value")) or 0
					count += 1
					egg:Destroy()
				end
			end
		end
		if count == 0 then
			return false, "No eggs to sell"
		end
		PlayerService.AddCash(target, total)
		PlayerService.BumpStat(target, "Sold", count)
		local profile = PlayerService.GetProfile(target)
		if profile then
			profile.Eggs = {}
			markDirty(target)
		end
		syncProfile(target)
		Remotes.Event("EggUpdate"):FireClient(target, { Action = "Sold" })
		return true, string.format("Force-sold %d eggs for $%s", count, tostring(total))
	end

	if action == "worldeggs" or action == "respawnworldeggs" then
		if WorldEggService and WorldEggService.SpawnAll then
			WorldEggService.SpawnAll()
			return true, "World eggs respawned"
		end
		return false, "WorldEggService unavailable"
	end

	----------------------------------------------------------------
	-- Progression
	----------------------------------------------------------------
	if action == "setlevel" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Level = math.max(1, math.floor(tonumber(payload.level) or 50))
		profile.XP = 0
		markDirty(target)
		syncProfile(target)
		return true, string.format("%s → Level %d", target.Name, profile.Level)
	end

	if action == "addxp" then
		if not target then
			return false, "Player not found"
		end
		PlayerService.AddXP(target, math.floor(tonumber(payload.amount) or 500))
		return true, "XP granted to " .. target.Name
	end

	if action == "setrebirths" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Rebirths = math.max(0, math.floor(tonumber(payload.amount) or 5))
		markDirty(target)
		syncProfile(target)
		return true, string.format("%s rebirths → %d", target.Name, profile.Rebirths)
	end

	if action == "freerebirth" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		-- Give enough cash then rebirth
		local preview = RebirthService and RebirthService.Preview(target)
		local cost = preview and preview.cost or GameInfo.RebirthBaseCost
		profile.Cash = math.max(profile.Cash or 0, cost)
		markDirty(target)
		if RebirthService and RebirthService.DoRebirth then
			local ok, msg = RebirthService.DoRebirth(target)
			return ok, msg or (ok and "Rebirthed" or "Rebirth failed")
		end
		profile.Rebirths = (profile.Rebirths or 0) + 1
		syncProfile(target)
		return true, "Rebirth +1"
	end

	if action == "unlockall" or action == "discoverall" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Discovered = profile.Discovered or {}
		profile.Creatures = profile.Creatures or {}
		local n = 0
		for _, c in Creatures.List do
			if not profile.Discovered[c.Id] then
				profile.Discovered[c.Id] = true
				n += 1
			end
			local owned = false
			for _, ownedId in profile.Creatures do
				if ownedId == c.Id then
					owned = true
					break
				end
			end
			if not owned then
				table.insert(profile.Creatures, c.Id)
			end
		end
		markDirty(target)
		syncProfile(target)
		PlayerService.CheckAchievements(target)
		return true, string.format("Unlocked collection (+%d new) for %s", n, target.Name)
	end

	if action == "skiptutorial" then
		if not target then
			return false, "Player not found"
		end
		if TutorialService and TutorialService.Skip then
			TutorialService.Skip(target)
		else
			local profile = PlayerService.GetProfile(target)
			if profile then
				profile.TutorialDone = true
				markDirty(target)
				syncProfile(target)
			end
		end
		return true, "Tutorial skipped for " .. (target and target.Name or "?")
	end

	if action == "claimdaily" then
		if not target then
			return false, "Player not found"
		end
		if RebirthService and RebirthService.ClaimDaily then
			-- Reset last claim so admin can re-claim
			local profile = PlayerService.GetProfile(target)
			if profile and profile.Daily then
				profile.Daily.LastClaimDay = 0
			end
			local ok, msg = RebirthService.ClaimDaily(target)
			return ok, msg or (ok and "Daily claimed" or "Daily failed")
		end
		return false, "RebirthService.ClaimDaily missing"
	end

	if action == "luck" or action == "templuck" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		local secs = math.floor(tonumber(payload.seconds) or 300)
		profile.LuckUntil = workspace:GetServerTimeNow() + secs
		markDirty(target)
		syncProfile(target)
		return true, string.format("Luck buff %ds → %s", secs, target.Name)
	end

	if action == "maxstats" then
		if not target then
			return false, "Player not found"
		end
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		profile.Level = 100
		profile.XP = 0
		profile.Rebirths = math.max(profile.Rebirths or 0, 10)
		profile.Cash = GameInfo.MaxCash or 1e15
		profile.TutorialDone = true
		profile.Daily = profile.Daily or { LastClaimDay = 0, Streak = 0 }
		profile.Daily.Streak = math.max(profile.Daily.Streak or 0, 30)
		profile.Stats = profile.Stats or {}
		profile.Stats.Hatched = math.max(profile.Stats.Hatched or 0, 500)
		profile.Stats.Sold = math.max(profile.Stats.Sold or 0, 500)
		profile.Stats.StolenSuccess = math.max(profile.Stats.StolenSuccess or 0, 100)
		profile.Stats.NightsSurvived = math.max(profile.Stats.NightsSurvived or 0, 50)
		markDirty(target)
		syncProfile(target)
		AdminService.Run(player, "unlockall", { target = target.Name })
		return true, "Maxed progression for " .. target.Name
	end

	----------------------------------------------------------------
	-- Cycle / events / lighting
	----------------------------------------------------------------
	if action == "night" or action == "forcenight" then
		if CycleService and CycleService.ForcePhase then
			CycleService.ForcePhase(GameInfo.Phases.Night)
		elseif WorldBuilder and WorldBuilder.ApplyPhaseLighting then
			WorldBuilder.ApplyPhaseLighting("Night")
		end
		return true, "Forced NIGHT phase"
	end

	if action == "day" or action == "forceday" then
		if CycleService and CycleService.ForcePhase then
			CycleService.ForcePhase(GameInfo.Phases.Day)
		elseif WorldBuilder and WorldBuilder.ApplyPhaseLighting then
			WorldBuilder.ApplyPhaseLighting("Day")
		end
		return true, "Forced DAY phase"
	end

	if action == "startevent" then
		if EventService and EventService.StartNightEvent then
			if CycleService and not CycleService.IsNight() then
				CycleService.ForcePhase(GameInfo.Phases.Night)
			end
			EventService.StartNightEvent()
			return true, "Night event started"
		end
		return false, "EventService unavailable"
	end

	if action == "endevent" then
		if EventService and EventService.EndNightEvent then
			EventService.EndNightEvent()
			return true, "Night event ended"
		end
		return false, "EventService unavailable"
	end

	if action == "announce" then
		local text = tostring(payload.text or payload.message or "Admin announcement")
		announce(text)
		return true, "Announced"
	end

	if action == "syncsteal" then
		if EggService and EggService.SyncStealPrompts then
			EggService.SyncStealPrompts()
			return true, "Steal prompts synced"
		end
		return false, "EggService.SyncStealPrompts missing"
	end

	----------------------------------------------------------------
	-- Map / world
	----------------------------------------------------------------
	if action == "rebuild" then
		if not WorldBuilder or not WorldBuilder.Build then
			return false, "WorldBuilder missing"
		end
		task.defer(function()
			local ok, err = pcall(function()
				WorldBuilder.Build()
			end)
			notify(player, ok and "World rebuilt" or ("Rebuild failed: " .. tostring(err)), ok and "Success" or "Error")
		end)
		return true, "Rebuilding world…"
	end

	if action == "tp" or action == "teleport" then
		local id = tostring(payload.location or "Plaza")
		local cf = MasterLayout.Teleports[id]
		if typeof(cf) ~= "CFrame" then
			local keys = {}
			for k in MasterLayout.Teleports do
				table.insert(keys, k)
			end
			table.sort(keys)
			return false, "Unknown location. Try: " .. table.concat(keys, ", ")
		end
		if not target then
			return false, "Player not found"
		end
		if teleportTo(target, cf) then
			return true, string.format("TP %s → %s", target.Name, id)
		end
		return false, "No character"
	end

	if action == "tplocations" then
		local keys = {}
		for k in MasterLayout.Teleports do
			table.insert(keys, k)
		end
		table.sort(keys)
		return true, table.concat(keys, ", ")
	end

	----------------------------------------------------------------
	-- Players / moderation
	----------------------------------------------------------------
	if action == "bring" then
		if not target or target == player then
			return false, "Specify another player"
		end
		local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
		if not hrp then
			return false, "No character"
		end
		if teleportTo(target, hrp.CFrame) then
			return true, "Brought " .. target.Name
		end
		return false, "Could not bring"
	end

	if action == "goto" or action == "to" then
		if not target or target == player then
			return false, "Specify another player"
		end
		local hrp = target.Character and target.Character:FindFirstChild("HumanoidRootPart")
		if not hrp or not hrp:IsA("BasePart") then
			return false, "Target has no character"
		end
		if teleportTo(player, hrp.CFrame) then
			return true, "Went to " .. target.Name
		end
		return false, "Failed"
	end

	if action == "kick" then
		if not target then
			return false, "Player not found"
		end
		if target == player and not RunService:IsStudio() then
			return false, "Won't self-kick outside Studio"
		end
		local reason = tostring(payload.reason or "Removed by admin")
		target:Kick(reason)
		return true, "Kicked " .. target.Name
	end

	if action == "heal" or action == "respawn" then
		if not target then
			return false, "Player not found"
		end
		target:LoadCharacter()
		return true, "Respawned " .. target.Name
	end

	if action == "freeze" then
		if not target then
			return false, "Player not found"
		end
		local hrp = target.Character and target.Character:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.Anchored = true
			return true, "Froze " .. target.Name
		end
		return false, "No character"
	end

	if action == "unfreeze" then
		if not target then
			return false, "Player not found"
		end
		local hrp = target.Character and target.Character:FindFirstChild("HumanoidRootPart")
		if hrp and hrp:IsA("BasePart") then
			hrp.Anchored = false
			return true, "Unfroze " .. target.Name
		end
		return false, "No character"
	end

	----------------------------------------------------------------
	-- Data
	----------------------------------------------------------------
	if action == "save" then
		if not target then
			return false, "Player not found"
		end
		if DataService and DataService.Save then
			local ok = DataService.Save(target)
			return ok, ok and ("Saved " .. target.Name) or "Save failed"
		end
		return false, "DataService.Save missing"
	end

	if action == "saveall" then
		local n = 0
		if DataService and DataService.Save then
			for _, p in Players:GetPlayers() do
				if DataService.Save(p) then
					n += 1
				end
			end
		end
		return true, "Saved " .. n .. " profiles"
	end

	if action == "wipeprofile" then
		if not target then
			return false, "Player not found"
		end
		if payload.confirm ~= true and payload.confirm ~= "yes" then
			return false, "Pass confirm=true to wipe profile"
		end
		local fresh = GameInfo.DefaultProfile()
		-- Replace in-memory profile fields
		local profile = PlayerService.GetProfile(target)
		if not profile then
			return false, "No profile"
		end
		for k in pairs(profile) do
			profile[k] = nil
		end
		for k, v in fresh do
			profile[k] = v
		end
		local plot = PlotService and PlotService.GetPlot(target)
		if plot then
			local folder = plot:FindFirstChild("Eggs")
			if folder then
				folder:ClearAllChildren()
			end
		end
		markDirty(target)
		syncProfile(target)
		if DataService and DataService.Save then
			DataService.Save(target)
		end
		return true, "Wiped profile for " .. target.Name
	end

	if action == "help" or action == "commands" then
		return true,
			"cash/setcash/maxcash/wipecash/payall · egg/filleggs/clearnest/forcesell/worldeggs/eggeach/goldenegg · setlevel/addxp/setrebirths/freerebirth/unlockall/skiptutorial/claimdaily/luck/maxstats · night/day/startevent/endevent/announce · rebuild/tp · bring/goto/kick/heal/freeze · save/saveall/wipeprofile · status/players/plotinfo/dumpprofile"
	end

	return false, "Unknown action: " .. action .. " (try help)"
end

function AdminService.Init(d: any)
	deps = d

	Remotes.Function("AdminCommand").OnServerInvoke = function(player, action, payload)
		local okRun, a, b = pcall(function()
			return AdminService.Run(player, action, payload)
		end)
		if not okRun then
			warn("[EggsAfterDark] AdminCommand error:", a)
			return { Ok = false, Message = "Admin error: " .. tostring(a), IsAdmin = AdminService.IsAdmin(player) }
		end
		return { Ok = a, Message = b, IsAdmin = AdminService.IsAdmin(player) }
	end

	Remotes.Function("AdminCheck").OnServerInvoke = function(player)
		return {
			IsAdmin = AdminService.IsAdmin(player),
			Version = GameInfo.Version,
			Rarities = RARITIES,
			Locations = (function()
				local keys = {}
				for k in MasterLayout.Teleports do
					table.insert(keys, k)
				end
				table.sort(keys)
				return keys
			end)(),
		}
	end

	-- Chat: /admin <action> [args]
	local function onChatted(player: Player, message: string)
		if not AdminService.IsAdmin(player) then
			return
		end
		local msg = string.gsub(message, "^%s+", "")
		local cmd, rest = string.match(msg, "^/admin%s+(%S+)%s*(.*)$")
		if not cmd then
			cmd, rest = string.match(msg, "^/ead%s+(%S+)%s*(.*)$")
		end
		if not cmd then
			return
		end
		local payload: any = {}
		if rest and rest ~= "" then
			-- patterns: /admin cash 50000 | /admin egg Legendary Golden | /admin tp SkyNest | /admin kick Name
			local args = {}
			for token in string.gmatch(rest, "%S+") do
				table.insert(args, token)
			end
			local action = string.lower(cmd)
			if action == "cash" or action == "addcash" or action == "addxp" or action == "payall" or action == "cashall" then
				payload.amount = tonumber(args[1]) or tonumber(args[2])
				if args[2] and not tonumber(args[1]) then
					payload.target = args[1]
					payload.amount = tonumber(args[2])
				elseif args[2] and tonumber(args[1]) then
					payload.target = args[2]
				end
			elseif action == "setcash" or action == "setlevel" or action == "setrebirths" then
				if tonumber(args[1]) then
					payload.amount = tonumber(args[1])
					payload.level = tonumber(args[1])
				else
					payload.target = args[1]
					payload.amount = tonumber(args[2])
					payload.level = tonumber(args[2])
				end
			elseif action == "egg" or action == "spawnegg" then
				payload.rarity = args[1] or "Legendary"
				payload.mutation = args[2] or "Normal"
				if args[3] then
					payload.target = args[3]
				end
			elseif action == "tp" or action == "teleport" then
				payload.location = args[1]
				payload.target = args[2]
			elseif action == "kick" or action == "bring" or action == "goto" or action == "to" or action == "heal" or action == "freeze" or action == "unfreeze" or action == "dumpprofile" or action == "plotinfo" or action == "clearnest" or action == "unlockall" or action == "maxstats" or action == "skiptutorial" or action == "claimdaily" or action == "save" or action == "wipeprofile" then
				payload.target = args[1]
				payload.reason = table.concat(args, " ", 2)
				if action == "wipeprofile" then
					payload.confirm = args[2] == "confirm" or args[2] == "yes"
				end
			elseif action == "announce" then
				payload.text = rest
			elseif action == "luck" then
				payload.seconds = tonumber(args[1]) or 300
				payload.target = args[2]
			else
				payload.target = args[1]
				payload.amount = tonumber(args[1])
				payload.rarity = args[1]
				payload.location = args[1]
				payload.text = rest
			end
		end
		local ok, msg = AdminService.Run(player, cmd, payload)
		notify(player, tostring(msg), ok and "Success" or "Error")
	end

	local function hookPlayer(player: Player)
		player.Chatted:Connect(function(message)
			onChatted(player, message)
		end)
		if AdminService.IsAdmin(player) then
			task.delay(2, function()
				if player.Parent then
					notify(player, "ADMIN ready — panel top-left · chat /admin help", "Success")
				end
			end)
		end
	end

	for _, p in Players:GetPlayers() do
		hookPlayer(p)
	end
	Players.PlayerAdded:Connect(hookPlayer)

	print("[EggsAfterDark] AdminService ready — full command set + /admin chat")
end

return AdminService
