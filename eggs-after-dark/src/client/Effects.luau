local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Effects = {}

function Effects.Start()
	Remotes.Event("PhaseFlash").OnClientEvent:Connect(function(phase)
		local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
		if cc and cc:IsA("ColorCorrectionEffect") then
			local tint = if phase == GameInfo.Phases.Night
				then Color3.fromRGB(180, 140, 255)
				else Color3.fromRGB(255, 255, 255)
			TweenService:Create(cc, TweenInfo.new(0.55), { TintColor = tint }):Play()
		end
	end)

	Remotes.Event("HatchFx").OnClientEvent:Connect(function(payload)
		if typeof(payload) ~= "table" then
			return
		end
		if payload.skip then
			return
		end
		local cam = workspace.CurrentCamera
		if not cam then
			return
		end
		local original = cam.FieldOfView
		local boost = 4
		local rarity = payload.rarity or "Common"
		if rarity == "Legendary" or rarity == "Mythic" then
			boost = 10
		end
		TweenService:Create(cam, TweenInfo.new(0.12), { FieldOfView = original + boost }):Play()
		task.delay(0.2, function()
			TweenService:Create(cam, TweenInfo.new(0.25), { FieldOfView = original }):Play()
		end)

		local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
		if cc and cc:IsA("ColorCorrectionEffect") and (rarity == "Legendary" or rarity == "Mythic") then
			local old = cc.TintColor
			cc.TintColor = GameInfo.GetRarity(rarity).Color
			task.delay(0.35, function()
				TweenService:Create(cc, TweenInfo.new(0.4), { TintColor = old }):Play()
			end)
		end
	end)

	Remotes.Event("EggUpdate").OnClientEvent:Connect(function()
		local cam = workspace.CurrentCamera
		if not cam then
			return
		end
		local original = cam.FieldOfView
		TweenService:Create(cam, TweenInfo.new(0.07), { FieldOfView = original + 2 }):Play()
		task.delay(0.1, function()
			TweenService:Create(cam, TweenInfo.new(0.12), { FieldOfView = original }):Play()
		end)
	end)

	Remotes.Event("CombatFx").OnClientEvent:Connect(function(payload)
		if typeof(payload) ~= "table" then
			return
		end
		if payload.kind == "stun" and Players.LocalPlayer then
			local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
			if cc and cc:IsA("ColorCorrectionEffect") then
				local old = cc.Contrast
				cc.Contrast = 0.45
				task.delay(payload.seconds or 2, function()
					TweenService:Create(cc, TweenInfo.new(0.3), { Contrast = old }):Play()
				end)
			end
		end
	end)
end

return Effects
