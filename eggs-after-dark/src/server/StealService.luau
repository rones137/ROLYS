local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local Mutations = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Mutations"))
local EggModelFactory = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("EggModelFactory"))

local StealService = {}

local PlotService
local EggService
local CycleService
local PlayerService
local EventService
local SecurityService

local carrying: { [number]: any } = {}
local carryModels: { [number]: Model } = {}
local streaks: { [number]: number } = {}
local lastStealAt: { [number]: number } = {}
local stunnedUntil: { [number]: number } = {}

local function clearVisual(userId: number)
	local m = carryModels[userId]
	if m then
		m:Destroy()
		carryModels[userId] = nil
	end
	local player = Players:GetPlayerByUserId(userId)
	if player and player.Character then
		local hum = player.Character:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.WalkSpeed = 16
		end
		local beacon = player.Character:FindFirstChild("StealBeacon")
		if beacon then
			beacon:Destroy()
		end
	end
end

local function attachVisual(player: Player, data: any)
	clearVisual(player.UserId)
	local character = player.Character
	if not character then
		return
	end
	local hrp = character:FindFirstChild("HumanoidRootPart")
	local hum = character:FindFirstChildOfClass("Humanoid")
	if not (hrp and hrp:IsA("BasePart")) then
		return
	end

	local model = EggModelFactory.Create(data.rarity, data.mutation, data.value)
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") then
			d.Anchored = false
			d.CanCollide = false
			d.Massless = true
		end
	end
	model.Name = "CarriedEgg"
	model:PivotTo(hrp.CFrame * CFrame.new(0, 2.6, 0))
	model.Parent = character
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = hrp
	weld.Part1 = model.PrimaryPart
	weld.Parent = model.PrimaryPart
	carryModels[player.UserId] = model

	local beacon = Instance.new("Part")
	beacon.Name = "StealBeacon"
	beacon.Anchored = false
	beacon.CanCollide = false
	beacon.Massless = true
	beacon.Size = Vector3.new(1, 8, 1)
	beacon.Material = Enum.Material.Neon
	beacon.Color = Color3.fromRGB(255, 60, 80)
	beacon.Transparency = 0.35
	beacon.CFrame = hrp.CFrame * CFrame.new(0, 6, 0)
	beacon.Parent = character
	local bw = Instance.new("WeldConstraint")
	bw.Part0 = hrp
	bw.Part1 = beacon
	bw.Parent = beacon
	local light = Instance.new("PointLight")
	light.Brightness = 3
	light.Range = 24
	light.Color = Color3.fromRGB(255, 80, 100)
	light.Parent = beacon

	if hum then
		hum.WalkSpeed = 16 * GameInfo.CarryWalkSpeedMultiplier
		local event = EventService and EventService.GetActiveNightEvent()
		if event and event.SpeedBoost then
			hum.WalkSpeed = 16 * GameInfo.CarryWalkSpeedMultiplier * event.SpeedBoost
		end
		-- laser slow
		if SecurityService then
			local slow = SecurityService.GetThiefSlow(player)
			hum.WalkSpeed *= (1 - slow)
		end
	end

	Remotes.Event("CarryChanged"):FireClient(player, { carrying = true, rarity = data.rarity, value = data.value })
end

function StealService.GetCarry(player: Player)
	return carrying[player.UserId]
end

function StealService.IsStunned(player: Player): boolean
	return (stunnedUntil[player.UserId] or 0) > os.clock()
end

function StealService.Stun(player: Player, seconds: number)
	stunnedUntil[player.UserId] = os.clock() + seconds
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.WalkSpeed = 4
		task.delay(seconds, function()
			if player.Character and player.Character:FindFirstChildOfClass("Humanoid") then
				local h = player.Character:FindFirstChildOfClass("Humanoid")
				if carrying[player.UserId] then
					h.WalkSpeed = 16 * GameInfo.CarryWalkSpeedMultiplier
				else
					h.WalkSpeed = 16
				end
			end
		end)
	end
	Remotes.Event("CombatFx"):FireClient(player, { kind = "stun", seconds = seconds })
end

function StealService.ClearCarry(player: Player, silent: boolean?)
	carrying[player.UserId] = nil
	clearVisual(player.UserId)
	Remotes.Event("CarryChanged"):FireClient(player, { carrying = false })
	if not silent then
		Remotes.Event("Notify"):FireClient(player, { kind = "info", text = "You dropped the stolen egg" })
	end
end

function StealService.ReturnCarryToVictim(thief: Player, byPlayer: Player?): boolean
	local data = carrying[thief.UserId]
	if not data then
		return false
	end
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local plots = world and world:FindFirstChild("Plots")
	local plot = plots and plots:FindFirstChild(data.fromPlot)
	if plot and plot:IsA("Folder") then
		EggService.PlaceEggData(plot, data)
		local owner = PlotService.GetOwner(plot)
		if owner then
			Remotes.Event("Notify"):FireClient(owner, {
				kind = "success",
				text = "Egg recovered" .. (byPlayer and (" by " .. byPlayer.DisplayName) or "") .. "!",
			})
		end
	end
	streaks[thief.UserId] = 0
	PlayerService.BumpStat(thief, "Caught", 1)
	StealService.ClearCarry(thief, true)
	Remotes.Event("Notify"):FireClient(thief, { kind = "error", text = "BUSTED! Egg returned to the nest" })
	return true
end

function StealService.DepositCarry(player: Player): (boolean, string?)
	local data = carrying[player.UserId]
	if not data then
		return false, "Not carrying"
	end
	if StealService.IsStunned(player) then
		return false, "Stunned!"
	end
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest"
	end
	local folder = plot:FindFirstChild("Eggs")
	local maxSlots = PlotService.GetMaxSlots(player)
	if folder and #folder:GetChildren() >= maxSlots then
		return false, "Nest full — sell or hatch first"
	end

	local character = player.Character
	local hrp = character and character:FindFirstChild("HumanoidRootPart")
	local marker = plot:FindFirstChild("NestMarker")
	if not (hrp and marker and marker:IsA("BasePart")) then
		return false, "No deposit point"
	end
	if (hrp.Position - marker.Position).Magnitude > GameInfo.NestDepositDistance then
		return false, "Get closer to your nest marker"
	end

	local event = EventService and EventService.GetActiveNightEvent()
	if event and event.StealRewardMult then
		data.value = math.floor(data.value * event.StealRewardMult)
	end

	EggService.PlaceEggData(plot, data)
	local profile = PlayerService.GetProfile(player)
	if profile then
		profile.Stolen = (profile.Stolen or 0) + 1
		PlayerService.SyncLeaderstats(player)
	end
	PlayerService.BumpStat(player, "StolenSuccess", 1)
	PlayerService.AddXP(player, GameInfo.XPPerDeposit)

	local streak = (streaks[player.UserId] or 0) + 1
	streaks[player.UserId] = streak
	local bonus = 0
	if streak >= 2 then
		bonus = GameInfo.EscapeStreakBonusCash * (streak - 1)
		PlayerService.AddCash(player, bonus)
	end

	StealService.ClearCarry(player, true)
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Stashed! Streak x"
			.. streak
			.. (bonus > 0 and (" (+$" .. bonus .. ")") or ""),
	})
	return true, "Stashed"
end

local function trySteal(player: Player, eggModel: Model)
	if not CycleService.IsNight() then
		Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "Stealing only at NIGHT" })
		return
	end
	if StealService.IsStunned(player) then
		Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "You're stunned!" })
		return
	end
	if carrying[player.UserId] then
		Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "Already carrying — stash at your nest!" })
		return
	end
	local now = os.clock()
	if (lastStealAt[player.UserId] or 0) + GameInfo.StealCooldownSeconds > now then
		return
	end

	local folder = eggModel.Parent
	local plot = folder and folder.Parent
	if not (plot and plot:IsA("Folder")) then
		return
	end
	if PlotService.IsLockdown(plot) then
		Remotes.Event("Notify"):FireClient(player, { kind = "error", text = "Nest is LOCKED DOWN!" })
		return
	end
	local owner = PlotService.GetOwner(plot)
	if owner == player then
		Remotes.Event("Notify"):FireClient(player, { kind = "info", text = "That's your egg" })
		return
	end

	-- Laser slow zone check happens on enter via SecurityService
	if SecurityService then
		SecurityService.AlertOwner(plot, player)
	end

	local plotName = plot.Name
	local _, data = EggService.TakeEggModel(eggModel)
	if not data then
		return
	end

	lastStealAt[player.UserId] = now
	carrying[player.UserId] = {
		id = data.id,
		rarity = data.rarity,
		mutation = data.mutation,
		value = data.value,
		fromPlot = plotName,
	}
	attachVisual(player, carrying[player.UserId])

	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Stolen! Run home — watch for frying pans!",
	})
	if owner then
		Remotes.Event("Notify"):FireClient(owner, {
			kind = "error",
			text = "ALARM! " .. player.DisplayName .. " stole your egg!",
		})
		-- nest flash
		local pad = plot:FindFirstChild("NestPad")
		if pad and pad:IsA("BasePart") then
			local old = pad.Color
			pad.Color = Color3.fromRGB(255, 40, 40)
			task.delay(0.6, function()
				if pad.Parent then
					pad.Color = old
				end
			end)
		end
	end
end

function StealService.Init(deps)
	PlotService = deps.PlotService
	EggService = deps.EggService
	CycleService = deps.CycleService
	PlayerService = deps.PlayerService
	EventService = deps.EventService
	SecurityService = deps.SecurityService

	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "StealPrompt" then
			local body = prompt.Parent
			local egg = body and body.Parent
			if egg and egg:IsA("Model") then
				trySteal(player, egg)
			end
		elseif prompt.Name == "SellPrompt" then
			local ok, message = EggService.SellEggs(player)
			Remotes.Event("Notify"):FireClient(player, {
				kind = ok and "success" or "error",
				text = message or "",
			})
		end
	end)

	task.spawn(function()
		while true do
			task.wait(0.2)
			for _, player in Players:GetPlayers() do
				if carrying[player.UserId] then
					local plot = PlotService.GetPlot(player)
					local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
					local marker = plot and plot:FindFirstChild("NestMarker")
					if hrp and marker and marker:IsA("BasePart") then
						if (hrp.Position - marker.Position).Magnitude <= GameInfo.NestDepositDistance then
							StealService.DepositCarry(player)
						end
					end
					if SecurityService then
						SecurityService.ApplyLaserSlow(player)
					end
				end
			end
		end
	end)

	local function hookCharacter(player: Player, character: Model)
		local hum = character:WaitForChild("Humanoid", 5)
		if hum and hum:IsA("Humanoid") then
			hum.Died:Connect(function()
				if carrying[player.UserId] then
					StealService.ReturnCarryToVictim(player, nil)
				end
			end)
		end
		-- Do NOT re-attach stolen egg after death respawn — already returned
	end

	Players.PlayerAdded:Connect(function(player)
		player.CharacterAdded:Connect(function(character)
			hookCharacter(player, character)
		end)
		if player.Character then
			hookCharacter(player, player.Character)
		end
	end)
	for _, player in Players:GetPlayers() do
		player.CharacterAdded:Connect(function(character)
			hookCharacter(player, character)
		end)
		if player.Character then
			hookCharacter(player, player.Character)
		end
	end

	Players.PlayerRemoving:Connect(function(player)
		if carrying[player.UserId] then
			StealService.ReturnCarryToVictim(player, nil)
		end
		carrying[player.UserId] = nil
		clearVisual(player.UserId)
		streaks[player.UserId] = nil
		lastStealAt[player.UserId] = nil
		stunnedUntil[player.UserId] = nil
	end)
end

return StealService
