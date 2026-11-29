local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local InteractController = {}

function InteractController.Start(hud)
	Remotes.Event("OpenPanel").OnClientEvent:Connect(function(panelName)
		if typeof(panelName) ~= "string" then
			return
		end
		if panelName == "Shop" or panelName == "Bag" or panelName == "Upgrades" or panelName == "Quests" or panelName == "More" or panelName == "Lab" or panelName == "Collection" then
			hud.CloseAllPanels()
			hud.TogglePanel(panelName)
			if panelName == "Shop" then
				hud.Toast("Tap an egg rarity to buy — starting cash is ready", "success")
			elseif panelName == "Upgrades" then
				hud.Toast("Upgrade your nest defenses & capacity", "info")
			end
		elseif panelName == "BlackMarket" then
			hud.CloseAllPanels()
			hud.TogglePanel("BlackMarket")
			hud.Toast("Black Market — night only deals. Watch your back.", "info")
		elseif panelName == "Collection" then
			hud.CloseAllPanels()
			hud.TogglePanel("Bag")
		elseif panelName == "Rebirth" then
			hud.CloseAllPanels()
			hud.TogglePanel("More")
			hud.Toast("MORE → Confirm Rebirth when ready", "info")
		end
	end)

	Remotes.Event("GuidePulse").OnClientEvent:Connect(function()
		hud.Toast("Tap the big SHOP button on the right → buy a Common Egg!", "success")
		task.delay(0.35, function()
			hud.CloseAllPanels()
			hud.TogglePanel("Shop")
		end)
	end)
end

return InteractController
