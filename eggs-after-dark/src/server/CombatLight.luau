local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))

local CombatLight = {}

local StealService
local CycleService

local function getHrp(player: Player): BasePart?
	local character = player.Character
	if not character then
		return nil
	end
	local hrp = character:FindFirstChild("HumanoidRootPart")
	if hrp and hrp:IsA("BasePart") then
		return hrp
	end
	return nil
end

function CombatLight.Init(deps)
	StealService = deps.StealService
	CycleService = deps.CycleService

	task.spawn(function()
		while true do
			task.wait(0.2)
			if not CycleService.IsNight() then
				continue
			end

			for _, thief in Players:GetPlayers() do
				if not StealService.GetCarry(thief) then
					continue
				end
				local thiefHrp = getHrp(thief)
				if not thiefHrp then
					continue
				end

				for _, other in Players:GetPlayers() do
					if other ~= thief then
						local otherHrp = getHrp(other)
						if otherHrp and (thiefHrp.Position - otherHrp.Position).Magnitude <= GameInfo.BustTouchDistance then
							StealService.ReturnCarryToVictim(thief)
							break
						end
					end
				end
			end
		end
	end)
end

return CombatLight
