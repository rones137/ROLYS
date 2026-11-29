local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local InteractController = {}

local function open(hud, panelName: string, toast: string?, kind: string?)
	if hud.OpenPanel then
		hud.OpenPanel(panelName)
	else
		hud.CloseAllPanels()
		hud.TogglePanel(panelName)
	end
	if toast then
		hud.Toast(toast, kind or "info")
	end
end

function InteractController.Start(hud)
	Remotes.Event("OpenPanel").OnClientEvent:Connect(function(panelName)
		if typeof(panelName) ~= "string" then
			return
		end
		if panelName == "Shop" then
			open(hud, "Shop", "Buy eggs or sell everything at the bottom", "success")
		elseif panelName == "Bag" or panelName == "Collection" then
			open(hud, "Bag", "Your collection", "info")
		elseif panelName == "Upgrades" then
			open(hud, "Upgrades", "Upgrade nest defenses & capacity", "info")
		elseif panelName == "Quests" then
			open(hud, "Quests")
		elseif panelName == "More" or panelName == "Rebirth" then
			open(hud, "More", if panelName == "Rebirth" then "MORE → Confirm Rebirth when ready" else nil, "info")
		elseif panelName == "Lab" then
			open(hud, "Lab", "Re-roll mutations — never worse, can fizzle", "info")
		elseif panelName == "BlackMarket" then
			open(hud, "BlackMarket", "Night only deals. Watch your back.", "info")
		elseif panelName == "Map" then
			open(hud, "Map", "Tap GO to travel safely", "info")
		elseif panelName == "Sell" then
			-- Instant sell from pad
			local ok, result = pcall(function()
				return Remotes.Function("SellEggs"):InvokeServer()
			end)
			if ok and typeof(result) == "table" then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			else
				hud.Toast("Sell failed — claim a nest and buy eggs first", "error")
			end
		end
	end)

	Remotes.Event("GuidePulse").OnClientEvent:Connect(function()
		hud.Toast("Tap SHOP (right) → buy a Common Egg!", "success")
		task.delay(0.2, function()
			open(hud, "Shop")
		end)
	end)
end

return InteractController
