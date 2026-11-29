-- Frying Pan: non-lethal tag tool. Replaces proximity busting.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CombatService = {}

local StealService
local lastSwing: { [number]: number } = {}

local function givePan(player: Player)
	local backpack = player:FindFirstChildOfClass("Backpack")
	local character = player.Character
	if not backpack then
		return
	end
	if backpack:FindFirstChild("FryingPan") or (character and character:FindFirstChild("FryingPan")) then
		return
	end

	local tool = Instance.new("Tool")
	tool.Name = "FryingPan"
	tool.RequiresHandle = true
	tool.CanBeDropped = false
	tool.ToolTip = "Bonk thieves (night)"

	local handle = Instance.new("Part")
	handle.Name = "Handle"
	handle.Size = Vector3.new(1, 0.4, 3)
	handle.Color = Color3.fromRGB(90, 90, 100)
	handle.Material = Enum.Material.Metal
	handle.Parent = tool

	local pan = Instance.new("Part")
	pan.Name = "PanHead"
	pan.Shape = Enum.PartType.Cylinder
	pan.Size = Vector3.new(0.6, 2.4, 2.4)
	pan.Color = Color3.fromRGB(160, 160, 170)
	pan.Material = Enum.Material.Metal
	pan.CanCollide = false
	pan.Massless = true
	pan.CFrame = handle.CFrame * CFrame.new(0, 0, -1.6) * CFrame.Angles(0, 0, math.rad(90))
	pan.Parent = tool
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = handle
	weld.Part1 = pan
	weld.Parent = handle

	tool.Parent = backpack
end

function CombatService.TryHit(attacker: Player, targetUserId: number): (boolean, string?)
	if typeof(targetUserId) ~= "number" then
		return false, "Bad target"
	end
	local now = os.clock()
	local cd = GameInfo.FryingPanCooldownSeconds
	local panUntil = attacker:GetAttribute("NightPanUntil")
	if typeof(panUntil) == "number" and workspace:GetServerTimeNow() < panUntil then
		cd *= 0.45
	end
	if (lastSwing[attacker.UserId] or 0) + cd > now then
		return false, "Cooldown"
	end
	local target = Players:GetPlayerByUserId(targetUserId)
	if not target then
		return false, "No target"
	end
	if target == attacker then
		return false, "Nice try"
	end
	if not StealService.GetCarry(target) then
		return false, "They're not carrying stolen goods"
	end

	local aChar = attacker.Character
	local tChar = target.Character
	local aHrp = aChar and aChar:FindFirstChild("HumanoidRootPart")
	local tHrp = tChar and tChar:FindFirstChild("HumanoidRootPart")
	if not (aHrp and tHrp and aHrp:IsA("BasePart") and tHrp:IsA("BasePart")) then
		return false, "Too far"
	end
	if (aHrp.Position - tHrp.Position).Magnitude > GameInfo.FryingPanRange then
		return false, "Too far"
	end

	lastSwing[attacker.UserId] = now
	StealService.Stun(target, GameInfo.FryingPanStunSeconds)
	StealService.ReturnCarryToVictim(target, attacker)
	Remotes.Event("CombatFx"):FireAllClients({
		kind = "bonk",
		attacker = attacker.UserId,
		target = target.UserId,
	})
	Remotes.Event("Notify"):FireClient(attacker, { kind = "success", text = "BONK! Egg returned." })
	return true, "Hit"
end

function CombatService.Init(deps)
	StealService = deps.StealService

	Remotes.Function("UseFryingPan").OnServerInvoke = function(player, targetUserId)
		local ok, message = CombatService.TryHit(player, targetUserId)
		return { ok = ok, message = message }
	end

	local function hook(player: Player)
		player.CharacterAdded:Connect(function()
			task.wait(0.5)
			givePan(player)
		end)
		if player.Character then
			givePan(player)
		end
	end
	Players.PlayerAdded:Connect(hook)
	for _, p in Players:GetPlayers() do
		hook(p)
	end
end

return CombatService
