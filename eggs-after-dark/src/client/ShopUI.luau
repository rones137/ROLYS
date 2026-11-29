local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local ShopUI = {}

local function notify(text: string, kind: string?)
	local Hud = require(script.Parent:WaitForChild("Hud"))
	Hud.Toast(text, kind)
end

function ShopUI.Start(parentGui: ScreenGui)
	local panel = Instance.new("Frame")
	panel.Name = "ShopPanel"
	panel.AnchorPoint = Vector2.new(0, 1)
	panel.Position = UDim2.new(0, 16, 1, -16)
	panel.Size = UDim2.new(0, 280, 0, 320)
	panel.BackgroundColor3 = Color3.fromRGB(16, 12, 28)
	panel.BackgroundTransparency = 0.15
	panel.BorderSizePixel = 0
	panel.Parent = parentGui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 12)
	corner.Parent = panel

	local stroke = Instance.new("UIStroke")
	stroke.Color = Color3.fromRGB(140, 90, 255)
	stroke.Thickness = 1.5
	stroke.Transparency = 0.3
	stroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -16, 0, 32)
	title.Position = UDim2.new(0, 8, 0, 8)
	title.Font = Enum.Font.GothamBlack
	title.TextScaled = true
	title.TextColor3 = Color3.fromRGB(200, 180, 255)
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.Text = "EGG SHOP"
	title.Parent = panel

	local list = Instance.new("ScrollingFrame")
	list.Name = "List"
	list.BackgroundTransparency = 1
	list.Position = UDim2.new(0, 8, 0, 44)
	list.Size = UDim2.new(1, -16, 1, -92)
	list.ScrollBarThickness = 4
	list.CanvasSize = UDim2.new(0, 0, 0, 0)
	list.AutomaticCanvasSize = Enum.AutomaticSize.Y
	list.Parent = panel

	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = list

	for i, rarity in GameInfo.Rarities do
		local btn = Instance.new("TextButton")
		btn.Name = rarity.Id
		btn.Size = UDim2.new(1, 0, 0, 44)
		btn.BackgroundColor3 = Color3.fromRGB(30, 24, 48)
		btn.AutoButtonColor = true
		btn.Font = Enum.Font.GothamBold
		btn.TextScaled = true
		btn.TextColor3 = rarity.Color
		btn.Text = string.format("%s  —  $%d", rarity.DisplayName, rarity.Price)
		btn.LayoutOrder = i
		btn.Parent = list

		local btnCorner = Instance.new("UICorner")
		btnCorner.CornerRadius = UDim.new(0, 8)
		btnCorner.Parent = btn

		local accent = Instance.new("UIStroke")
		accent.Color = rarity.Color
		accent.Thickness = 1
		accent.Transparency = 0.4
		accent.Parent = btn

		btn.MouseButton1Click:Connect(function()
			btn.Active = false
			local ok, result = pcall(function()
				return Remotes.Function("BuyEgg"):InvokeServer(rarity.Id)
			end)
			btn.Active = true
			if ok and typeof(result) == "table" then
				notify(result.message or (result.ok and "Bought!" or "Failed"), result.ok and "success" or "error")
			else
				notify("Buy failed", "error")
			end
		end)
	end

	local sellBtn = Instance.new("TextButton")
	sellBtn.Name = "SellAll"
	sellBtn.AnchorPoint = Vector2.new(0.5, 1)
	sellBtn.Position = UDim2.new(0.5, 0, 1, -10)
	sellBtn.Size = UDim2.new(1, -20, 0, 36)
	sellBtn.BackgroundColor3 = Color3.fromRGB(30, 100, 60)
	sellBtn.Font = Enum.Font.GothamBlack
	sellBtn.TextScaled = true
	sellBtn.TextColor3 = Color3.fromRGB(180, 255, 200)
	sellBtn.Text = "SELL ALL EGGS"
	sellBtn.Parent = panel

	local sellCorner = Instance.new("UICorner")
	sellCorner.CornerRadius = UDim.new(0, 8)
	sellCorner.Parent = sellBtn

	sellBtn.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return Remotes.Function("SellEggs"):InvokeServer()
		end)
		if ok and typeof(result) == "table" then
			notify(result.message or (result.ok and "Sold!" or "Nothing to sell"), result.ok and "success" or "error")
		else
			notify("Sell failed", "error")
		end
	end)
end

return ShopUI
