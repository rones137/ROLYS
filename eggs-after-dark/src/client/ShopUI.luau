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
	panel.Active = true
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
	hint.Text = "Shop: Common→Arcane · Mysteries for rarer ranks"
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

	local order = 0
	local function addBuyRow(id: string, title: string, subtitle: string, color: Color3, height: number?)
		order += 1
		local btn = Instance.new("TextButton")
		btn.Size = UDim2.new(1, 0, 0, height or 56)
		btn.BackgroundColor3 = Color3.fromRGB(28, 26, 40)
		btn.Font = Enum.Font.GothamBold
		btn.TextScaled = true
		btn.TextColor3 = color
		btn.Text = title .. "\n" .. subtitle
		btn.LayoutOrder = order
		btn.Active = true
		btn.AutoButtonColor = true
		btn.Parent = list
		Instance.new("UICorner", btn).CornerRadius = UDim.new(0, 8)
		btn.MouseButton1Click:Connect(function()
			local ok, result = pcall(function()
				return Remotes.Function("BuyEgg"):InvokeServer(id)
			end)
			if ok and typeof(result) == "table" then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			else
				hud.Toast("Buy failed — is the server running? Claim a nest first.", "error")
			end
		end)
	end

	for _, rarity in GameInfo.ShopRarities() do
		addBuyRow(
			rarity.Id,
			string.format("%s  %s", rarity.DisplayName, GameInfo.FormatCash(rarity.Price)),
			rarity.Look or ("Earns " .. tostring(rarity.PassiveIncome) .. "/s"),
			rarity.Color,
			58
		)
	end

	local divider = Instance.new("TextLabel")
	divider.Size = UDim2.new(1, 0, 0, 28)
	divider.BackgroundTransparency = 1
	divider.Font = Enum.Font.GothamBlack
	divider.TextScaled = true
	divider.TextColor3 = Color3.fromRGB(200, 180, 120)
	divider.Text = "— MYSTERY EGGS —"
	divider.LayoutOrder = order + 1
	divider.Parent = list
	order += 1

	for _, pack in GameInfo.MysteryEggs do
		addBuyRow(
			pack.Id,
			string.format("%s  %s", pack.DisplayName, GameInfo.FormatCash(pack.Price)),
			(pack.Description or "") .. " · " .. GameInfo.MysteryOddsText(pack.Id),
			Color3.fromRGB(210, 170, 255),
			72
		)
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
	sell.ZIndex = 61
	sell.Active = true
	sell.AutoButtonColor = true
	sell.Parent = panel
	Instance.new("UICorner", sell).CornerRadius = UDim.new(0, 8)
	sell.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return Remotes.Function("SellEggs"):InvokeServer()
		end)
		if ok and typeof(result) == "table" then
			hud.Toast(result.message or "", result.ok and "success" or "error")
		else
			hud.Toast("Sell failed — claim a nest and own eggs first", "error")
		end
	end)

	hud.RegisterPanel("Shop", panel)

	----------------------------------------------------------------
	-- Black Market night panel
	----------------------------------------------------------------
	local bm = Instance.new("Frame")
	bm.Name = "BlackMarketPanel"
	bm.AnchorPoint = Vector2.new(0.5, 0.5)
	bm.Position = UDim2.fromScale(0.5, 0.52)
	bm.Size = UDim2.new(0, 360, 0, 460)
	bm.BackgroundColor3 = Color3.fromRGB(28, 10, 24)
	bm.Visible = false
	bm.ZIndex = 60
	bm.Parent = gui
	Instance.new("UICorner", bm).CornerRadius = UDim.new(0, 14)
	local bmStroke = Instance.new("UIStroke")
	bmStroke.Color = Color3.fromRGB(255, 60, 180)
	bmStroke.Thickness = 3
	bmStroke.Parent = bm

	local bmTitle = Instance.new("TextLabel")
	bmTitle.BackgroundTransparency = 1
	bmTitle.Size = UDim2.new(1, -56, 0, 40)
	bmTitle.Position = UDim2.new(0, 12, 0, 8)
	bmTitle.Font = Enum.Font.GothamBlack
	bmTitle.TextScaled = true
	bmTitle.TextColor3 = Color3.fromRGB(255, 100, 180)
	bmTitle.TextXAlignment = Enum.TextXAlignment.Left
	bmTitle.Text = "BLACK MARKET"
	bmTitle.Parent = bm

	local bmClose = Instance.new("TextButton")
	bmClose.Size = UDim2.new(0, 36, 0, 36)
	bmClose.Position = UDim2.new(1, -44, 0, 8)
	bmClose.BackgroundColor3 = Color3.fromRGB(50, 20, 40)
	bmClose.Text = "X"
	bmClose.Font = Enum.Font.GothamBlack
	bmClose.TextScaled = true
	bmClose.TextColor3 = Color3.fromRGB(255, 200, 200)
	bmClose.Parent = bm
	Instance.new("UICorner", bmClose).CornerRadius = UDim.new(0, 8)
	bmClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)

	local bmHint = Instance.new("TextLabel")
	bmHint.BackgroundTransparency = 1
	bmHint.Position = UDim2.new(0, 12, 0, 48)
	bmHint.Size = UDim2.new(1, -24, 0, 28)
	bmHint.Font = Enum.Font.Gotham
	bmHint.TextScaled = true
	bmHint.TextColor3 = Color3.fromRGB(220, 160, 200)
	bmHint.Text = "Night only. Escape tunnel behind you."
	bmHint.Parent = bm

	local bmList = Instance.new("ScrollingFrame")
	bmList.BackgroundTransparency = 1
	bmList.Position = UDim2.new(0, 10, 0, 84)
	bmList.Size = UDim2.new(1, -20, 1, -100)
	bmList.ScrollBarThickness = 5
	bmList.AutomaticCanvasSize = Enum.AutomaticSize.Y
	bmList.CanvasSize = UDim2.new()
	bmList.Parent = bm
	Instance.new("UIListLayout", bmList).Padding = UDim.new(0, 6)

	local deals = {
		{ Id = "ShadyEgg", Text = "Shady Egg  $400", Color = Color3.fromRGB(160, 120, 255) },
		{ Id = "LuckyPotion", Text = "Lucky Potion  $1,500", Color = Color3.fromRGB(120, 255, 180) },
		{ Id = "SpeedTonic", Text = "Speed Tonic  $600", Color = Color3.fromRGB(80, 200, 255) },
		{ Id = "RiskyInfernal", Text = "Hot Infernal  $9,000", Color = Color3.fromRGB(255, 100, 60) },
		{ Id = "NightPan", Text = "Shadow Pan Charge  $60", Color = Color3.fromRGB(100, 180, 255) },
	}
	for i, deal in deals do
		local btn = Instance.new("TextButton")
		btn.Size = UDim2.new(1, 0, 0, 48)
		btn.BackgroundColor3 = Color3.fromRGB(40, 18, 35)
		btn.Font = Enum.Font.GothamBold
		btn.TextScaled = true
		btn.TextColor3 = deal.Color
		btn.Text = deal.Text
		btn.LayoutOrder = i
		btn.Parent = bmList
		Instance.new("UICorner", btn).CornerRadius = UDim.new(0, 8)
		btn.MouseButton1Click:Connect(function()
			local ok, result = pcall(function()
				return Remotes.Function("BuyBlackMarket"):InvokeServer(deal.Id)
			end)
			if ok and typeof(result) == "table" then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			else
				hud.Toast("Deal failed", "error")
			end
		end)
	end

	hud.RegisterPanel("BlackMarket", bm)
end

return ShopUI
