--[[
	Admin panel — visible only when server confirms IsAdmin (Studio / Creator / AdminUserIds).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MasterLayout = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("MasterLayout"))

local AdminUI = {}

local function btn(parent, text, order, color)
	local b = Instance.new("TextButton")
	b.Name = text
	b.LayoutOrder = order
	b.Size = UDim2.new(1, -8, 0, 34)
	b.BackgroundColor3 = color or Color3.fromRGB(50, 45, 80)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 14
	b.TextColor3 = Color3.fromRGB(255, 255, 255)
	b.Text = text
	b.AutoButtonColor = true
	b.Parent = parent
	Instance.new("UICorner", b).CornerRadius = UDim.new(0, 8)
	return b
end

function AdminUI.Start(Hud: any)
	local player = Players.LocalPlayer
	local pg = player:WaitForChild("PlayerGui")

	local isAdmin = false
	pcall(function()
		local res = Remotes.Function("AdminCheck"):InvokeServer()
		isAdmin = res and res.IsAdmin == true
	end)
	if not isAdmin then
		return
	end

	local gui = Instance.new("ScreenGui")
	gui.Name = "EggsAfterDarkAdmin"
	gui.ResetOnSpawn = false
	gui.DisplayOrder = 120
	gui.IgnoreGuiInset = true
	gui.Parent = pg

	local openBtn = Instance.new("TextButton")
	openBtn.Name = "AdminToggle"
	openBtn.AnchorPoint = Vector2.new(0, 0)
	openBtn.Position = UDim2.new(0, 12, 0, 72)
	openBtn.Size = UDim2.new(0, 100, 0, 36)
	openBtn.BackgroundColor3 = Color3.fromRGB(160, 40, 90)
	openBtn.Font = Enum.Font.GothamBlack
	openBtn.TextSize = 16
	openBtn.TextColor3 = Color3.new(1, 1, 1)
	openBtn.Text = "ADMIN"
	openBtn.ZIndex = 80
	openBtn.Parent = gui
	Instance.new("UICorner", openBtn).CornerRadius = UDim.new(0, 10)
	local stroke = Instance.new("UIStroke")
	stroke.Color = Color3.fromRGB(255, 120, 180)
	stroke.Thickness = 2
	stroke.Parent = openBtn

	local panel = Instance.new("Frame")
	panel.Name = "Panel"
	panel.Visible = false
	panel.AnchorPoint = Vector2.new(0, 0)
	panel.Position = UDim2.new(0, 12, 0, 116)
	panel.Size = UDim2.new(0, 260, 0, 420)
	panel.BackgroundColor3 = Color3.fromRGB(18, 16, 36)
	panel.BackgroundTransparency = 0.08
	panel.Parent = gui
	Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
	local pStroke = Instance.new("UIStroke")
	pStroke.Color = Color3.fromRGB(200, 100, 160)
	pStroke.Thickness = 2
	pStroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -16, 0, 32)
	title.Position = UDim2.new(0, 8, 0, 6)
	title.Font = Enum.Font.GothamBlack
	title.TextSize = 18
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.TextColor3 = Color3.fromRGB(255, 200, 230)
	title.Text = "Owner Admin"
	title.Parent = panel

	local status = Instance.new("TextLabel")
	status.Name = "Status"
	status.BackgroundTransparency = 1
	status.Size = UDim2.new(1, -16, 0, 28)
	status.Position = UDim2.new(0, 8, 1, -32)
	status.Font = Enum.Font.Gotham
	status.TextSize = 12
	status.TextXAlignment = Enum.TextXAlignment.Left
	status.TextColor3 = Color3.fromRGB(180, 200, 255)
	status.Text = "Ready"
	status.Parent = panel

	local scroll = Instance.new("ScrollingFrame")
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.Position = UDim2.new(0, 4, 0, 40)
	scroll.Size = UDim2.new(1, -8, 1, -78)
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.ScrollBarThickness = 4
	scroll.Parent = panel
	local list = Instance.new("UIListLayout")
	list.Padding = UDim.new(0, 6)
	list.Parent = scroll
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 4)
	pad.PaddingLeft = UDim.new(0, 4)
	pad.PaddingRight = UDim.new(0, 4)
	pad.Parent = scroll

	local function run(action: string, payload: any?)
		local ok, res = pcall(function()
			return Remotes.Function("AdminCommand"):InvokeServer(action, payload or {})
		end)
		if ok and res then
			status.Text = tostring(res.Message or (res.Ok and "OK" or "Failed"))
			status.TextColor3 = if res.Ok then Color3.fromRGB(140, 255, 180) else Color3.fromRGB(255, 140, 140)
		else
			status.Text = "Command error"
			status.TextColor3 = Color3.fromRGB(255, 140, 140)
		end
	end

	btn(scroll, "+ $100,000", 1, Color3.fromRGB(40, 120, 70)).MouseButton1Click:Connect(function()
		run("cash", { amount = 100000 })
	end)
	btn(scroll, "+ $1,000,000", 2, Color3.fromRGB(30, 100, 60)).MouseButton1Click:Connect(function()
		run("cash", { amount = 1000000 })
	end)
	btn(scroll, "Spawn Legendary Egg", 3, Color3.fromRGB(140, 90, 30)).MouseButton1Click:Connect(function()
		run("egg", { rarity = "Legendary", mutation = "Normal" })
	end)
	btn(scroll, "Fill Nest Eggs", 4, Color3.fromRGB(120, 70, 40)).MouseButton1Click:Connect(function()
		run("filleggs", {})
	end)
	btn(scroll, "Toggle Speed / Fly", 5, Color3.fromRGB(60, 80, 140)).MouseButton1Click:Connect(function()
		run("fly", {})
	end)
	btn(scroll, "Force Cozy Night", 6, Color3.fromRGB(50, 40, 100)).MouseButton1Click:Connect(function()
		run("night", {})
	end)
	btn(scroll, "Rebuild Map", 7, Color3.fromRGB(140, 50, 50)).MouseButton1Click:Connect(function()
		run("rebuild", {})
	end)

	local locs = {
		"Plaza",
		"Shop",
		"Lab",
		"Museum",
		"NightMarket",
		"Sell",
		"Spawn",
		"BlackMarket",
		"Gardens",
		"Harbor",
		"Caverns",
		"Arena",
		"SkyNest",
		"Nest1",
	}
	local order = 10
	for _, loc in locs do
		if MasterLayout.Teleports[loc] then
			local locName = loc
			btn(scroll, "TP " .. locName, order, Color3.fromRGB(45, 55, 90)).MouseButton1Click:Connect(function()
				run("tp", { location = locName })
				if Hud and Hud.OpenPanel then
					-- keep admin open
				end
			end)
			order += 1
		end
	end

	openBtn.MouseButton1Click:Connect(function()
		panel.Visible = not panel.Visible
		if panel.Visible then
			TweenService:Create(panel, TweenInfo.new(0.15), { BackgroundTransparency = 0.08 }):Play()
		end
	end)

	print("[EggsAfterDark] AdminUI ready")
end

return AdminUI
