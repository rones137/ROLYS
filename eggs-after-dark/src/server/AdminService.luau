--[[
	Owner / Studio admin commands (server-gated).
	Studio Play = always admin. Published place = CreatorId + AdminUserIds.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))

local AdminService = {}

local deps: any = {}
local flying: { [number]: boolean } = {}

function AdminService.IsAdmin(player: Player): boolean
	if RunService:IsStudio() then
		return true
	end
	if player.UserId == game.CreatorId and game.CreatorId > 0 then
		return true
	end
	local list = GameInfo.AdminUserIds or {}
	for _, id in list do
		if player.UserId == id then
			return true
		end
	end
	return false
end

local function notify(player: Player, text: string, kind: string?)
	pcall(function()
		Remotes.Event("Notify"):FireClient(player, { Text = text, Kind = kind or "Info" })
	end)
end

local function teleportTo(player: Player, cf: CFrame)
	local char = player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart")
	if hrp and hrp:IsA("BasePart") then
		hrp.CFrame = cf + Vector3.new(0, 4, 0)
		return true
	end
	return false
end

function AdminService.Run(player: Player, action: string, payload: any): (boolean, string)
	if not AdminService.IsAdmin(player) then
		return false, "Not admin"
	end
	action = string.lower(tostring(action or ""))
	payload = payload or {}

	local PlayerService = deps.PlayerService
	local EggService = deps.EggService
	local PlotService = deps.PlotService
	local WorldBuilder = deps.WorldBuilder
	local CycleService = deps.CycleService

	if action == "ping" or action == "status" then
		return true, string.format("Admin OK · %s · v%s", GameInfo.Name, tostring(GameInfo.Version))
	end

	if action == "cash" then
		local amount = tonumber(payload.amount) or 100000
		PlayerService.AddCash(player, amount)
		return true, string.format("Added $%s", tostring(amount))
	end

	if action == "setcash" then
		local profile = PlayerService.GetProfile(player)
		if not profile then
			return false, "No profile"
		end
		profile.Cash = math.floor(tonumber(payload.amount) or 0)
		PlayerService.SyncLeaderstats(player)
		Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
		return true, "Cash set"
	end

	if action == "egg" then
		local plot = PlotService.GetPlot(player)
		if not plot then
			plot = PlotService.Assign(player)
		end
		if not plot then
			return false, "No nest assigned"
		end
		local rarity = tostring(payload.rarity or "Legendary")
		local mutation = tostring(payload.mutation or "Normal")
		local model = EggService.CreateEggOnPlot(plot, rarity, mutation)
		if not model then
			return false, "Could not spawn egg (nest full?)"
		end
		local profile = PlayerService.GetProfile(player)
		if profile then
			profile.Eggs = profile.Eggs or {}
			table.insert(profile.Eggs, {
				id = model:GetAttribute("EggId"),
				rarity = rarity,
				mutation = mutation,
				value = model:GetAttribute("Value") or 100,
				slot = model:GetAttribute("SlotIndex"),
			})
			if deps.DataService then
				deps.DataService.MarkDirty(player)
			end
			Remotes.Event("EggUpdate"):FireClient(player, { Action = "Spawn" })
			Remotes.Event("ProfileSync"):FireClient(player, PlayerService.PublicProfile(player))
		end
		return true, "Spawned " .. rarity .. " egg"
	end

	if action == "filleggs" then
		local plot = PlotService.GetPlot(player) or PlotService.Assign(player)
		if not plot then
			return false, "No nest"
		end
		local rarities = { "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic" }
		local n = 0
		for i = 1, 6 do
			local m = EggService.CreateEggOnPlot(plot, rarities[((i - 1) % #rarities) + 1], "Normal")
			if m then
				n += 1
			end
		end
		return true, "Spawned " .. n .. " eggs"
	end

	if action == "tp" or action == "teleport" then
		local id = tostring(payload.location or "Plaza")
		local cf = MasterLayout.Teleports[id]
		if typeof(cf) ~= "CFrame" then
			return false, "Unknown location " .. id
		end
		if teleportTo(player, cf) then
			return true, "Teleported to " .. id
		end
		return false, "No character"
	end

	if action == "fly" then
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		local hrp = char and char:FindFirstChild("HumanoidRootPart")
		if not hum or not hrp then
			return false, "No character"
		end
		local on = not flying[player.UserId]
		flying[player.UserId] = on
		if on then
			hum.PlatformStand = false
			local bv = hrp:FindFirstChild("AdminFly")
			if not bv then
				bv = Instance.new("BodyVelocity")
				bv.Name = "AdminFly"
				bv.MaxForce = Vector3.new(1e5, 1e5, 1e5)
				bv.Velocity = Vector3.zero
				bv.Parent = hrp
			end
			hum.WalkSpeed = 50
			hum.JumpPower = 80
			return true, "Fly helpers ON (high speed). Use again to reset."
		else
			local bv = hrp:FindFirstChild("AdminFly")
			if bv then
				bv:Destroy()
			end
			hum.WalkSpeed = 16
			hum.JumpPower = 50
			return true, "Fly helpers OFF"
		end
	end

	if action == "speed" then
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if not hum then
			return false, "No character"
		end
		hum.WalkSpeed = tonumber(payload.speed) or 40
		return true, "Speed set"
	end

	if action == "night" then
		if WorldBuilder and WorldBuilder.ApplyPhaseLighting then
			WorldBuilder.ApplyPhaseLighting("Night")
		end
		return true, "Forced cozy night"
	end

	if action == "day" then
		if WorldBuilder and WorldBuilder.ApplyPhaseLighting then
			WorldBuilder.ApplyPhaseLighting("Day")
		end
		return true, "Day lighting"
	end

	if action == "rebuild" then
		if not WorldBuilder or not WorldBuilder.Build then
			return false, "WorldBuilder missing"
		end
		task.defer(function()
			local ok, err = pcall(function()
				WorldBuilder.Build()
			end)
			if ok then
				notify(player, "World rebuilt", "Success")
			else
				notify(player, "Rebuild failed: " .. tostring(err), "Error")
			end
		end)
		return true, "Rebuilding world…"
	end

	if action == "skipnight" or action == "skip" then
		if CycleService and CycleService.ForcePhase then
			CycleService.ForcePhase(payload.phase or "Day")
			return true, "Phase forced"
		end
		return false, "CycleService unavailable"
	end

	return false, "Unknown action: " .. action
end

function AdminService.Init(d: any)
	deps = d
	Remotes.Function("AdminCommand").OnServerInvoke = function(player, action, payload)
		local ok, msg = AdminService.Run(player, action, payload)
		return { Ok = ok, Message = msg, IsAdmin = AdminService.IsAdmin(player) }
	end

	Remotes.Function("AdminCheck").OnServerInvoke = function(player)
		return { IsAdmin = AdminService.IsAdmin(player) }
	end

	Players.PlayerAdded:Connect(function(player)
		if AdminService.IsAdmin(player) then
			task.delay(2, function()
				notify(player, "ADMIN enabled — open ADMIN panel (top-left)", "Success")
			end)
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		flying[player.UserId] = nil
	end)

	print("[EggsAfterDark] AdminService ready (Studio = always admin)")
end

return AdminService
