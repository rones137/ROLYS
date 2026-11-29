-- Client helper: when swinging FryingPan, find nearest carrying thief and ask server.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CombatController = {}

local player = Players.LocalPlayer

local function nearestThief(): number?
	local char = player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart")
	if not hrp then
		return nil
	end
	local bestId, bestDist = nil, GameInfo.FryingPanRange
	for _, other in Players:GetPlayers() do
		if other ~= player and other.Character and other.Character:FindFirstChild("StealBeacon") then
			local ohrp = other.Character:FindFirstChild("HumanoidRootPart")
			if ohrp then
				local d = (hrp.Position - ohrp.Position).Magnitude
				if d <= bestDist then
					bestDist = d
					bestId = other.UserId
				end
			end
		end
	end
	return bestId
end

function CombatController.Start(hud)
	local function hookTool(tool: Tool)
		if tool.Name ~= "FryingPan" then
			return
		end
		tool.Activated:Connect(function()
			local target = nearestThief()
			if not target then
				hud.Toast("No thief in range", "info")
				return
			end
			local ok, result = pcall(function()
				return Remotes.Function("UseFryingPan"):InvokeServer(target)
			end)
			if ok and result then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			end
		end)
	end

	local function scan(container: Instance)
		for _, child in container:GetChildren() do
			if child:IsA("Tool") then
				hookTool(child)
			end
		end
		container.ChildAdded:Connect(function(child)
			if child:IsA("Tool") then
				hookTool(child)
			end
		end)
	end

	player.CharacterAdded:Connect(function(character)
		scan(character)
		local backpack = player:WaitForChild("Backpack")
		scan(backpack)
	end)
	if player.Character then
		scan(player.Character)
	end
	scan(player:WaitForChild("Backpack"))
end

return CombatController
