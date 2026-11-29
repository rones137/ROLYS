-- Physical purchase ceremony at Egg Emporium: conveyor egg, flash, arm, announce.

local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local EmporiumFX = {}

local function makeEggPart(parent: Instance, cf: CFrame, color: Color3): Part
	local egg = Instance.new("Part")
	egg.Name = "PurchasedEggFX"
	egg.Shape = Enum.PartType.Ball
	-- Egg silhouette (taller than wide) — not a plain sphere
	egg.Size = Vector3.new(2.0, 2.7, 2.0)
	egg.Anchored = true
	egg.CanCollide = false
	egg.Color = color
	egg.Material = Enum.Material.SmoothPlastic
	egg.CFrame = cf
	egg.Parent = parent

	local tip = Instance.new("Part")
	tip.Name = "PurchasedEggTip"
	tip.Shape = Enum.PartType.Ball
	tip.Size = Vector3.new(1.3, 1.3, 1.3)
	tip.Anchored = true
	tip.CanCollide = false
	tip.Color = color:Lerp(Color3.new(1, 1, 1), 0.25)
	tip.Material = Enum.Material.SmoothPlastic
	tip.CFrame = cf * CFrame.new(0, 0.95, 0)
	tip.Parent = parent

	return egg
end

function EmporiumFX.PlayPurchase(player: Player, rarityId: string, color: Color3?)
	local world = Workspace:FindFirstChild("EggsAfterDarkWorld")
	local emporium = world and world:FindFirstChild("EggEmporium", true)
	if not emporium then
		return
	end

	local eggColor = color or Color3.fromRGB(255, 230, 180)
	local start = CFrame.new(-18, 4, -107)
	local mid = CFrame.new(0, 4, -107)
	local finish = CFrame.new(10, 4, -100)

	local egg = makeEggPart(emporium, start, eggColor)
	local tip = emporium:FindFirstChild("PurchasedEggTip")

	-- Flash lights
	for _, d in emporium:GetDescendants() do
		if d:IsA("BasePart") and d:GetAttribute("PurchaseFlash") then
			d.Transparency = 0
			d.Color = eggColor
			task.delay(0.35, function()
				if d.Parent then
					d.Transparency = 0.85
				end
			end)
		end
	end

	-- Arm reach (home stored as Position + LookVector attributes)
	local arm = emporium:FindFirstChild("DeliveryArm")
	if arm and arm:IsA("BasePart") then
		local homePos = arm:GetAttribute("HomePos")
		local homeLook = arm:GetAttribute("HomeLook")
		local homeCF = if typeof(homePos) == "Vector3"
			then CFrame.lookAt(homePos, homePos + (if typeof(homeLook) == "Vector3" then homeLook else Vector3.new(0, 0, -1)))
			else arm.CFrame
		TweenService:Create(arm, TweenInfo.new(0.4), { CFrame = mid * CFrame.new(0, 2, 0) }):Play()
		task.delay(0.9, function()
			if arm.Parent then
				TweenService:Create(arm, TweenInfo.new(0.4), { CFrame = homeCF }):Play()
			end
		end)
	end

	TweenService:Create(egg, TweenInfo.new(0.7, Enum.EasingStyle.Quad), { CFrame = mid }):Play()
	if tip and tip:IsA("BasePart") then
		TweenService:Create(tip, TweenInfo.new(0.7, Enum.EasingStyle.Quad), { CFrame = mid * CFrame.new(0, 0.95, 0) }):Play()
	end
	task.delay(0.75, function()
		if not egg.Parent then
			return
		end
		TweenService:Create(egg, TweenInfo.new(0.55), { CFrame = finish }):Play()
		if tip and tip.Parent and tip:IsA("BasePart") then
			TweenService:Create(tip, TweenInfo.new(0.55), { CFrame = finish * CFrame.new(0, 0.95, 0) }):Play()
		end
		task.delay(0.6, function()
			if egg.Parent then
				egg:Destroy()
			end
			if tip and tip.Parent then
				tip:Destroy()
			end
		end)
	end)

	Remotes.Event("Announcement"):FireAllClients({
		kind = "purchase",
		text = player.DisplayName .. " bought a " .. rarityId .. " egg at the Emporium!",
	})
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Emporium delivered your " .. rarityId .. " to your nest!",
	})
end

return EmporiumFX
