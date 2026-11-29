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

		-- Confetti burst at hatch position (or near camera)
		local pos = payload.position
		if typeof(pos) ~= "Vector3" then
			pos = cam.CFrame.Position + cam.CFrame.LookVector * 8
		end
		local rarityColor = GameInfo.GetRarity(rarity)
		local color = if rarityColor then rarityColor.Color else Color3.fromRGB(255, 220, 120)
		local anchor = Instance.new("Part")
		anchor.Anchored = true
		anchor.CanCollide = false
		anchor.Transparency = 1
		anchor.Size = Vector3.new(1, 1, 1)
		anchor.CFrame = CFrame.new(pos)
		anchor.Parent = workspace
		local att = Instance.new("Attachment")
		att.Parent = anchor
		local pe = Instance.new("ParticleEmitter")
		pe.Texture = "" -- default particle
		pe.Rate = 0
		pe.Lifetime = NumberRange.new(0.8, 1.4)
		pe.Speed = NumberRange.new(8, 18)
		pe.SpreadAngle = Vector2.new(180, 180)
		pe.Size = NumberSequence.new(0.35, 0.05)
		pe.Color = ColorSequence.new(color, Color3.fromRGB(255, 255, 255))
		pe.LightEmission = 0.7
		pe.Parent = att
		pe:Emit(if rarity == "Legendary" or rarity == "Mythic" then 40 else 18)
		task.delay(2, function()
			if anchor.Parent then
				anchor:Destroy()
			end
		end)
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
		elseif payload.kind == "photo" then
			local cam = workspace.CurrentCamera
			if cam then
				local original = cam.FieldOfView
				TweenService:Create(cam, TweenInfo.new(0.2), { FieldOfView = original - 8 }):Play()
				task.delay(0.35, function()
					TweenService:Create(cam, TweenInfo.new(0.35), { FieldOfView = original }):Play()
				end)
			end
			-- Soft white flash
			local pg = Players.LocalPlayer and Players.LocalPlayer:FindFirstChild("PlayerGui")
			local gui = pg and pg:FindFirstChild("EggsAfterDarkHud")
			if gui then
				local flash = Instance.new("Frame")
				flash.Size = UDim2.fromScale(1, 1)
				flash.BackgroundColor3 = Color3.new(1, 1, 1)
				flash.BackgroundTransparency = 0.35
				flash.BorderSizePixel = 0
				flash.ZIndex = 100
				flash.Parent = gui
				TweenService:Create(flash, TweenInfo.new(0.45), { BackgroundTransparency = 1 }):Play()
				task.delay(0.5, function()
					flash:Destroy()
				end)
			end
		end
	end)
end

return Effects
