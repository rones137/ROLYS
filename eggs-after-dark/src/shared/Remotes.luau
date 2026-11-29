local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local FOLDER_NAME = "EggsAfterDarkRemotes"

local REMOTE_EVENTS = {
	"CycleChanged",
	"Notify",
	"EggUpdate",
	"PlotAssigned",
	"PhaseFlash",
	"EventChanged",
	"HatchFx",
	"Announcement",
	"ProfileSync",
	"TutorialStep",
	"CarryChanged",
	"CombatFx",
	"OpenPanel",
	"GuidePulse",
}

local REMOTE_FUNCTIONS = {
	"BuyEgg",
	"SellEggs",
	"HatchEgg",
	"GetState",
	"BuyUpgrade",
	"Lockdown",
	"ClaimDaily",
	"ClaimQuest",
	"Rebirth",
	"SetSetting",
	"SkipTutorial",
	"GetCollection",
	"GetLeaderboards",
	"UseFryingPan",
	"BuyBlackMarket",
	"GetLabEggs",
	"RerollMutation",
	"RedeemCode",
	"TeleportTo",
	"AdminCommand",
	"AdminCheck",
}

local Remotes = {}

local function getFolder(): Folder
	local folder = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
	if folder and folder:IsA("Folder") then
		return folder
	end
	if RunService:IsServer() then
		folder = Instance.new("Folder")
		folder.Name = FOLDER_NAME
		folder.Parent = ReplicatedStorage
		return folder
	end
	return ReplicatedStorage:WaitForChild(FOLDER_NAME) :: Folder
end

function Remotes.Ensure()
	local folder = getFolder()
	if RunService:IsServer() then
		for _, name in REMOTE_EVENTS do
			if not folder:FindFirstChild(name) then
				local remote = Instance.new("RemoteEvent")
				remote.Name = name
				remote.Parent = folder
			end
		end
		for _, name in REMOTE_FUNCTIONS do
			if not folder:FindFirstChild(name) then
				local remote = Instance.new("RemoteFunction")
				remote.Name = name
				remote.Parent = folder
			end
		end
	end
	return folder
end

function Remotes.Get(name: string): Instance
	local folder = Remotes.Ensure()
	local remote = folder:FindFirstChild(name)
	if remote then
		return remote
	end
	return folder:WaitForChild(name)
end

function Remotes.Event(name: string): RemoteEvent
	return Remotes.Get(name) :: RemoteEvent
end

function Remotes.Function(name: string): RemoteFunction
	return Remotes.Get(name) :: RemoteFunction
end

return Remotes
