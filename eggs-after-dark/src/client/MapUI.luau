--[[
	City map screen with safe teleports via MasterLayout destinations.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))

local MapUI = {}

local ENTRIES = {
	{ Id = "Plaza", Name = "Central Plaza", Desc = "Giant egg hub", Icon = "[P]" },
	{ Id = "Shop", Name = "Egg Emporium", Desc = "Buy eggs", Icon = "[S]" },
	{ Id = "Lab", Name = "Mutation Lab", Desc = "Re-roll mutations", Icon = "[L]" },
	{ Id = "Museum", Name = "Museum", Desc = "Collection", Icon = "[M]" },
	{ Id = "NightMarket", Name = "Night Market", Desc = "Night trading", Icon = "[N]" },
	{ Id = "Sell", Name = "Sell Pad", Desc = "Cash out eggs", Icon = "[$]" },
	{ Id = "Rebirth", Name = "Rebirth Shrine", Desc = "Progression", Icon = "[R]" },
	{ Id = "Spawn", Name = "South Gate", Desc = "Arrival", Icon = "[G]" },
	{ Id = "BlackMarket", Name = "Black Market", Desc = "Hidden alley", Icon = "[B]" },
	{ Id = "Gardens", Name = "Emerald Gardens", Desc = "Forest district", Icon = "[F]" },
	{ Id = "Harbor", Name = "Harbor", Desc = "Docks & fishing", Icon = "[H]" },
	{ Id = "Caverns", Name = "Crystal Caverns", Desc = "Glowing caves", Icon = "[C]" },
	{ Id = "Arena", Name = "Event Arena", Desc = "Competitions", Icon = "[A]" },
	{ Id = "SkyNest", Name = "Sky Nest", Desc = "Floating island", Icon = "[Y]" },
	{ Id = "Nest1", Name = "Nest 1", Desc = "Player nest", Icon = "1" },
	{ Id = "Nest2", Name = "Nest 2", Desc = "Player nest", Icon = "2" },
	{ Id = "Nest3", Name = "Nest 3", Desc = "Player nest", Icon = "3" },
	{ Id = "Nest4", Name = "Nest 4", Desc = "Player nest", Icon = "4" },
	{ Id = "Nest5", Name = "Nest 5", Desc = "Player nest", Icon = "5" },
	{ Id = "Nest6", Name = "Nest 6", Desc = "Player nest", Icon = "6" },
	{ Id = "Nest7", Name = "Nest 7", Desc = "Player nest", Icon = "7" },
	{ Id = "Nest8", Name = "Nest 8", Desc = "Player nest", Icon = "8" },
}

function MapUI.Start(hud)
	local gui = hud.GetGui()
	local panel = Instance.new("Frame")
	panel.Name = "MapPanel"
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.fromScale(0.5, 0.52)
	panel.Size = UDim2.new(0, 420, 0, 520)
	panel.BackgroundColor3 = Color3.fromRGB(16, 18, 36)
	panel.BorderSizePixel = 0
	panel.Visible = false
	panel.ZIndex = 70
	panel.Parent = gui
	Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
	local stroke = Instance.new("UIStroke")
	stroke.Color = Color3.fromRGB(255, 180, 80)
	stroke.Thickness = 2
	stroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -56, 0, 40)
	title.Position = UDim2.new(0, 14, 0, 8)
	title.Font = Enum.Font.GothamBlack
	title.TextScaled = true
	title.TextColor3 = Color3.fromRGB(255, 200, 100)
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.Text = "EGG CITY MAP"
	title.Parent = panel

	local close = Instance.new("TextButton")
	close.Size = UDim2.new(0, 36, 0, 36)
	close.Position = UDim2.new(1, -44, 0, 8)
	close.BackgroundColor3 = Color3.fromRGB(50, 30, 50)
	close.Text = "X"
	close.Font = Enum.Font.GothamBlack
	close.TextScaled = true
	close.TextColor3 = Color3.fromRGB(255, 200, 200)
	close.Parent = panel
	Instance.new("UICorner", close).CornerRadius = UDim.new(0, 8)
	close.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)

	local list = Instance.new("ScrollingFrame")
	list.BackgroundTransparency = 1
	list.Position = UDim2.new(0, 12, 0, 56)
	list.Size = UDim2.new(1, -24, 1, -68)
	list.ScrollBarThickness = 6
	list.AutomaticCanvasSize = Enum.AutomaticSize.Y
	list.CanvasSize = UDim2.new()
	list.Parent = panel
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.Parent = list

	for _, entry in ENTRIES do
		if MasterLayout.Teleports[entry.Id] then
			local row = Instance.new("Frame")
			row.Size = UDim2.new(1, 0, 0, 56)
			row.BackgroundColor3 = Color3.fromRGB(28, 30, 50)
			row.Parent = list
			Instance.new("UICorner", row).CornerRadius = UDim.new(0, 8)

			local name = Instance.new("TextLabel")
			name.BackgroundTransparency = 1
			name.Position = UDim2.new(0, 10, 0, 4)
			name.Size = UDim2.new(1, -120, 0, 28)
			name.Font = Enum.Font.GothamBold
			name.TextScaled = true
			name.TextXAlignment = Enum.TextXAlignment.Left
			name.TextColor3 = Color3.fromRGB(240, 235, 255)
			name.Text = entry.Icon .. "  " .. entry.Name
			name.Parent = row

			local desc = Instance.new("TextLabel")
			desc.BackgroundTransparency = 1
			desc.Position = UDim2.new(0, 12, 0, 30)
			desc.Size = UDim2.new(1, -120, 0, 20)
			desc.Font = Enum.Font.Gotham
			desc.TextScaled = true
			desc.TextXAlignment = Enum.TextXAlignment.Left
			desc.TextColor3 = Color3.fromRGB(170, 175, 200)
			desc.Text = entry.Desc
			desc.Parent = row

			local go = Instance.new("TextButton")
			go.Size = UDim2.new(0, 90, 0, 40)
			go.Position = UDim2.new(1, -100, 0.5, -20)
			go.BackgroundColor3 = Color3.fromRGB(60, 120, 200)
			go.Font = Enum.Font.GothamBold
			go.TextScaled = true
			go.TextColor3 = Color3.fromRGB(255, 255, 255)
			go.Text = "GO"
			go.Parent = row
			Instance.new("UICorner", go).CornerRadius = UDim.new(0, 8)
			local id = entry.Id
			go.MouseButton1Click:Connect(function()
				local ok, result = pcall(function()
					return Remotes.Function("TeleportTo"):InvokeServer(id)
				end)
				if ok and typeof(result) == "table" then
					hud.Toast(result.message or "", result.ok and "success" or "error")
					if result.ok then
						hud.CloseAllPanels()
					end
				else
					hud.Toast("Teleport failed", "error")
				end
			end)
		end
	end

	hud.RegisterPanel("Map", panel)
end

return MapUI
