local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local ShopUI = {}

function ShopUI.Start(hud)
	local gui = hud.GetGui()
	local panel = Instance.new("Frame")
	panel.Name = "ShopPanel"
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.fromScale(0.5, 0.52)
	panel.Size = UDim2.new(0, 360, 0, 480)
	panel.BackgroundColor3 = Color3.fromRGB(14, 12, 30)
	panel.BorderSizePixel = 0
	panel.Visible = false
	panel.ZIndex = 60
	panel.Parent = gui
	Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
	local stroke = Instance.new("UIStroke")
	stroke.Color = Color3.fromRGB(40, 200, 255)
	stroke.Thickness = 3
	stroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -20, 0, 40)
	title.Position = UDim2.new(0, 10, 0, 8)
	title.Font = Enum.Font.GothamBlack
	title.TextScaled = true
	title.TextColor3 = Color3.fromRGB(120, 220, 255)
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.Text = "EGG EMPORIUM — BUY"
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

	local hint = Instance.new("TextLabel")
	hint.BackgroundTransparency = 1
	hint.Position = UDim2.new(0, 10, 0, 44)
	hint.Size = UDim2.new(1, -20, 0, 24)
	hint.Font = Enum.Font.Gotham
	hint.TextScaled = true
	hint.TextColor3 = Color3.fromRGB(180, 190, 220)
	hint.TextXAlignment = Enum.TextXAlignment.Left
	hint.Text = "Tap a rarity below — buys instantly"
	hint.Parent = panel

	local list = Instance.new("ScrollingFrame")
	list.BackgroundTransparency = 1
	list.Position = UDim2.new(0, 10, 0, 72)
	list.Size = UDim2.new(1, -20, 1, -130)
	list.ScrollBarThickness = 5
	list.AutomaticCanvasSize = Enum.AutomaticSize.Y
	list.CanvasSize = UDim2.new(0, 0, 0, 0)
	list.Parent = panel
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.Parent = list

	for i, rarity in GameInfo.Rarities do
		local btn = Instance.new("TextButton")
		btn.Size = UDim2.new(1, 0, 0, 48)
		btn.BackgroundColor3 = Color3.fromRGB(28, 24, 50)
		btn.Font = Enum.Font.GothamBold
		btn.TextScaled = true
		btn.TextColor3 = rarity.Color
		btn.Text = string.format("%s  $%d", rarity.DisplayName, rarity.Price)
		btn.LayoutOrder = i
		btn.Parent = list
		Instance.new("UICorner", btn).CornerRadius = UDim.new(0, 8)
		btn.MouseButton1Click:Connect(function()
			local ok, result = pcall(function()
				return Remotes.Function("BuyEgg"):InvokeServer(rarity.Id)
			end)
			if ok and typeof(result) == "table" then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			else
				hud.Toast("Buy failed", "error")
			end
		end)
	end

	local sell = Instance.new("TextButton")
	sell.AnchorPoint = Vector2.new(0.5, 1)
	sell.Position = UDim2.new(0.5, 0, 1, -12)
	sell.Size = UDim2.new(1, -24, 0, 40)
	sell.BackgroundColor3 = Color3.fromRGB(30, 110, 70)
	sell.Font = Enum.Font.GothamBlack
	sell.TextScaled = true
	sell.TextColor3 = Color3.fromRGB(180, 255, 200)
	sell.Text = "SELL ALL EGGS NOW"
	sell.Parent = panel
	Instance.new("UICorner", sell).CornerRadius = UDim.new(0, 8)
	sell.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return Remotes.Function("SellEggs"):InvokeServer()
		end)
		if ok and typeof(result) == "table" then
			hud.Toast(result.message or "", result.ok and "success" or "error")
		end
	end)

	hud.RegisterPanel("Shop", panel)
end

return ShopUI
