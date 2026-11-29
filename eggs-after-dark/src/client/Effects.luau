local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local Effects = {}

local function ensureSound(name: string, id: string, volume: number): Sound
	local existing = SoundService:FindFirstChild(name)
	if existing and existing:IsA("Sound") then
		return existing
	end
	local sound = Instance.new("Sound")
	sound.Name = name
	sound.SoundId = id
	sound.Volume = volume
	sound.Parent = SoundService
	return sound
end

function Effects.Start()
	-- Soft UI blips using built-in Roblox sounds
	local nightSound = ensureSound("EAD_Night", "rbxassetid://6026984224", 0.35)
	local daySound = ensureSound("EAD_Day", "rbxassetid://6026984224", 0.25)

	Remotes.Event("PhaseFlash").OnClientEvent:Connect(function(phase)
		local cc = Lighting:FindFirstChild("EggsAfterDarkCC")
		if cc and cc:IsA("ColorCorrectionEffect") then
			local targetTint = if phase == GameInfo.Phases.Night
				then Color3.fromRGB(180, 140, 255)
				else Color3.fromRGB(255, 255, 255)
			TweenService:Create(cc, TweenInfo.new(0.6), { TintColor = targetTint }):Play()
		end

		if phase == GameInfo.Phases.Night then
			nightSound:Play()
		else
			daySound:Play()
		end
	end)

	Remotes.Event("EggUpdate").OnClientEvent:Connect(function(payload)
		if typeof(payload) ~= "table" then
			return
		end
		-- tiny camera punch via FOV tween
		local cam = workspace.CurrentCamera
		if not cam then
			return
		end
		local original = cam.FieldOfView
		TweenService:Create(cam, TweenInfo.new(0.08), { FieldOfView = original + 3 }):Play()
		task.delay(0.1, function()
			TweenService:Create(cam, TweenInfo.new(0.15), { FieldOfView = original }):Play()
		end)
	end)
end

return Effects
