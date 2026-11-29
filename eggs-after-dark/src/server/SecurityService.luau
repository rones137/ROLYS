local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local SecurityService = {}

local PlayerService
local PlotService
local DataService
local lockdownCd: { [number]: number } = {}
local alerted: { [string]: number } = {}

function SecurityService.GetThiefSlow(thief: Player): number
	local character = thief.Character
	local hrp = character and character:FindFirstChild("HumanoidRootPart")
	if not hrp then
		return 0
	end
	local slow = 0
	for _, other in Players:GetPlayers() do
		if other == thief then
			continue
		end
		local plot = PlotService.GetPlot(other)
		local pad = plot and plot:FindFirstChild("NestPad")
		local profile = PlayerService.GetProfile(other)
		local laser = profile and profile.Upgrades and profile.Upgrades.LaserGrid or 0
		if laser > 0 and pad and pad:IsA("BasePart") then
			if (hrp.Position - pad.Position).Magnitude < 16 then
				local def
				for _, d in GameInfo.DefenseUpgrades do
					if d.Id == "LaserGrid" then
						def = d
						break
					end
				end
				slow = math.max(slow, laser * ((def and def.SlowPercentPerLevel) or 0.15))
			end
		end
	end
	return math.clamp(slow, 0, 0.55)
end

function SecurityService.ApplyLaserSlow(thief: Player)
	local hum = thief.Character and thief.Character:FindFirstChildOfClass("Humanoid")
	if not hum then
		return
	end
	local slow = SecurityService.GetThiefSlow(thief)
	local base = 16 * GameInfo.CarryWalkSpeedMultiplier
	hum.WalkSpeed = base * (1 - slow)
end

function SecurityService.AlertOwner(plot: Folder, thief: Player)
	local owner = PlotService.GetOwner(plot)
	if not owner then
		return
	end
	local profile = PlayerService.GetProfile(owner)
	local chicken = profile and profile.Upgrades and profile.Upgrades.GuardChicken or 0
	local key = plot.Name .. ":" .. thief.UserId
	if (alerted[key] or 0) + 8 > os.clock() then
		return
	end
	alerted[key] = os.clock()
	if chicken > 0 then
		Remotes.Event("Notify"):FireClient(owner, {
			kind = "error",
			text = "GUARD CHICKEN: " .. thief.DisplayName .. " is in your nest!",
		})
	end
end

function SecurityService.BuyUpgrade(player: Player, upgradeId: string): (boolean, string?)
	local def
	for _, d in GameInfo.DefenseUpgrades do
		if d.Id == upgradeId then
			def = d
			break
		end
	end
	if not def then
		return false, "Unknown upgrade"
	end
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	profile.Upgrades = profile.Upgrades or {}
	local level = profile.Upgrades[upgradeId] or 0
	if level >= def.MaxLevel then
		return false, "Max level"
	end
	local cost = math.floor(def.BaseCost * (def.CostScale ^ level))
	if not PlayerService.SpendCash(player, cost) then
		return false, "Need $" .. cost
	end
	profile.Upgrades[upgradeId] = level + 1
	DataService.MarkDirty(player)
	PlayerService.BumpStat(player, "UpgradesBought", 1)
	SecurityService.RefreshNestVisuals(player)
	return true, def.DisplayName .. " → Lv " .. (level + 1)
end

function SecurityService.Lockdown(player: Player): (boolean, string?)
	local now = os.clock()
	if (lockdownCd[player.UserId] or 0) > now then
		return false, "Lockdown cooling down"
	end
	local plot = PlotService.GetPlot(player)
	if not plot then
		return false, "No nest"
	end
	plot:SetAttribute("LockdownUntil", workspace:GetServerTimeNow() + GameInfo.LockdownDuration)
	lockdownCd[player.UserId] = now + GameInfo.LockdownCooldown
	local pad = plot:FindFirstChild("NestPad")
	if pad and pad:IsA("BasePart") then
		pad.Color = Color3.fromRGB(80, 200, 255)
		task.delay(GameInfo.LockdownDuration, function()
			if pad.Parent then
				pad.Color = Color3.fromRGB(35, 32, 55)
			end
		end)
	end
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "LOCKDOWN active for " .. GameInfo.LockdownDuration .. "s",
	})
	return true, "Locked"
end

function SecurityService.RefreshNestVisuals(player: Player)
	local plot = PlotService.GetPlot(player)
	local profile = PlayerService.GetProfile(player)
	if not (plot and profile) then
		return
	end

	-- Plot tier cosmetics from total upgrade investment
	local upgrades = profile.Upgrades or {}
	local score = 0
	for _, v in upgrades do
		if typeof(v) == "number" then
			score += v
		end
	end
	local tier = if score >= 10 then 4 elseif score >= 6 then 3 elseif score >= 3 then 2 else 1
	plot:SetAttribute("PlotTier", tier)
	local oldTier = plot:FindFirstChild("TierDecor")
	if oldTier then
		oldTier:Destroy()
	end
	local tierFolder = Instance.new("Folder")
	tierFolder.Name = "TierDecor"
	tierFolder.Parent = plot
	local pad = plot:FindFirstChild("NestPad")
	if pad and pad:IsA("BasePart") then
		if tier >= 2 then
			local neon = Instance.new("Part")
			neon.Name = "TierNeon"
			neon.Anchored = true
			neon.CanCollide = false
			neon.Size = pad.Size + Vector3.new(2, 0, 2)
			neon.CFrame = pad.CFrame * CFrame.new(0, 0.7, 0)
			neon.Color = Color3.fromRGB(80, 220, 255)
			neon.Material = Enum.Material.Neon
			neon.Transparency = 0.55
			neon.Parent = tierFolder
		end
		if tier >= 3 then
			local gold = Instance.new("Part")
			gold.Name = "TierGold"
			gold.Anchored = true
			gold.CanCollide = false
			gold.Size = Vector3.new(8, 1, 8)
			gold.CFrame = pad.CFrame * CFrame.new(0, 1.2, 0)
			gold.Color = Color3.fromRGB(255, 200, 70)
			gold.Material = Enum.Material.Neon
			gold.Transparency = 0.35
			gold.Parent = tierFolder
		end
		if tier >= 4 then
			local crystal = Instance.new("Part")
			crystal.Name = "TierCrystal"
			crystal.Anchored = true
			crystal.CanCollide = false
			crystal.Size = Vector3.new(3, 12, 3)
			crystal.CFrame = pad.CFrame * CFrame.new(18, 7, 0)
			crystal.Color = Color3.fromRGB(160, 100, 255)
			crystal.Material = Enum.Material.Neon
			crystal.Parent = tierFolder
			-- Mini dragon statue + floating pad
			local dragon = Instance.new("Part")
			dragon.Name = "TierDragon"
			dragon.Anchored = true
			dragon.CanCollide = false
			dragon.Size = Vector3.new(6, 4, 10)
			dragon.CFrame = pad.CFrame * CFrame.new(-18, 8, 0)
			dragon.Color = Color3.fromRGB(80, 40, 120)
			dragon.Material = Enum.Material.SmoothPlastic
			dragon.Parent = tierFolder
			local float = Instance.new("Part")
			float.Name = "TierFloat"
			float.Anchored = true
			float.CanCollide = false
			float.Size = Vector3.new(10, 1, 10)
			float.CFrame = pad.CFrame * CFrame.new(0, 6, 12)
			float.Color = Color3.fromRGB(120, 200, 255)
			float.Material = Enum.Material.ForceField
			float.Transparency = 0.4
			float.Parent = tierFolder
		end
	end

	local mount = plot:FindFirstChild("SecurityMount")
	if not mount then
		return
	end
	-- clear old
	for _, c in mount:GetChildren() do
		if c.Name == "GuardChicken" or c.Name == "LaserViz" then
			c:Destroy()
		end
	end
	local chicken = profile.Upgrades and profile.Upgrades.GuardChicken or 0
	if chicken > 0 and mount:IsA("BasePart") then
		local g = Instance.new("Part")
		g.Name = "GuardChicken"
		g.Shape = Enum.PartType.Ball
		g.Size = Vector3.new(2, 2, 2)
		g.Color = Color3.fromRGB(255, 220, 80)
		g.Material = Enum.Material.SmoothPlastic
		g.Anchored = true
		g.CanCollide = false
		g.CFrame = mount.CFrame * CFrame.new(0, 1.5, 0)
		g.Parent = mount
		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(100, 30)
		bb.StudsOffset = Vector3.new(0, 2, 0)
		bb.AlwaysOnTop = true
		bb.Parent = g
		local t = Instance.new("TextLabel")
		t.BackgroundTransparency = 1
		t.Size = UDim2.fromScale(1, 1)
		t.Font = Enum.Font.GothamBold
		t.TextScaled = true
		t.TextColor3 = Color3.fromRGB(255, 220, 100)
		t.Text = "GUARD"
		t.Parent = bb
	end
	local laser = profile.Upgrades and profile.Upgrades.LaserGrid or 0
	if laser > 0 and mount:IsA("BasePart") then
		local pad = plot:FindFirstChild("NestPad")
		if pad and pad:IsA("BasePart") then
			local viz = Instance.new("Part")
			viz.Name = "LaserViz"
			viz.Size = Vector3.new(26, 0.2, 26)
			viz.Transparency = 0.7
			viz.Color = Color3.fromRGB(255, 60, 80)
			viz.Material = Enum.Material.Neon
			viz.Anchored = true
			viz.CanCollide = false
			viz.CFrame = pad.CFrame * CFrame.new(0, 1.2, 0)
			viz.Parent = mount
		end
	end
end

function SecurityService.Init(deps)
	PlayerService = deps.PlayerService
	PlotService = deps.PlotService
	DataService = deps.DataService

	Remotes.Function("BuyUpgrade").OnServerInvoke = function(player, upgradeId)
		if typeof(upgradeId) ~= "string" then
			return { ok = false, message = "Bad request" }
		end
		local ok, message = SecurityService.BuyUpgrade(player, upgradeId)
		return { ok = ok, message = message }
	end

	Remotes.Function("Lockdown").OnServerInvoke = function(player)
		local ok, message = SecurityService.Lockdown(player)
		return { ok = ok, message = message }
	end
end

return SecurityService
