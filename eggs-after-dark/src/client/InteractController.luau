local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local InteractController = {}

function InteractController.Start(hud)
	Remotes.Event("OpenPanel").OnClientEvent:Connect(function(panelName)
		if typeof(panelName) ~= "string" then
			return
		end
		if panelName == "Shop" or panelName == "Bag" or panelName == "Upgrades" or panelName == "Quests" or panelName == "More" then
			hud.CloseAllPanels()
			hud.TogglePanel(panelName)
			if panelName == "Shop" then
				hud.Toast("Tap an egg to buy — you have starting cash", "success")
			end
		elseif panelName == "BlackMarket" then
			hud.TogglePanel("Shop")
			hud.Toast("Black Market shares the egg catalog for now — night bonus mutations!", "info")
		elseif panelName == "Collection" then
			hud.TogglePanel("Bag")
		elseif panelName == "Rebirth" then
			hud.TogglePanel("More")
			hud.Toast("Open MORE → Confirm Rebirth when ready", "info")
		end
	end)

	Remotes.Event("GuidePulse").OnClientEvent:Connect(function()
		hud.Toast("Tap SHOP at the bottom → buy a Common Egg", "success")
		task.delay(0.4, function()
			hud.CloseAllPanels()
			hud.TogglePanel("Shop")
		end)
	end)
end

return InteractController
