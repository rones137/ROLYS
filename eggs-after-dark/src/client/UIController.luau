local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local UIController = {}

local function panelShell(gui, name, titleText, accent: Color3)
	local panel = Instance.new("Frame")
	panel.Name = name
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.fromScale(0.5, 0.52)
	panel.Size = UDim2.new(0, 340, 0, 440)
	panel.BackgroundColor3 = Color3.fromRGB(14, 12, 30)
	panel.Visible = false
	panel.Parent = gui
	Instance.new("UICorner", panel).CornerRadius = UDim.new(0, 14)
	local stroke = Instance.new("UIStroke")
	stroke.Color = accent
	stroke.Parent = panel

	local title = Instance.new("TextLabel")
	title.BackgroundTransparency = 1
	title.Size = UDim2.new(1, -56, 0, 36)
	title.Position = UDim2.new(0, 12, 0, 8)
	title.Font = Enum.Font.GothamBlack
	title.TextScaled = true
	title.TextColor3 = accent
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.Text = titleText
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

	local body = Instance.new("ScrollingFrame")
	body.Name = "Body"
	body.BackgroundTransparency = 1
	body.Position = UDim2.new(0, 10, 0, 52)
	body.Size = UDim2.new(1, -20, 1, -64)
	body.ScrollBarThickness = 5
	body.AutomaticCanvasSize = Enum.AutomaticSize.Y
	body.CanvasSize = UDim2.new()
	body.Parent = panel
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.Parent = body

	return panel, body, close
end

local function textRow(parent, text, color)
	local label = Instance.new("TextLabel")
	label.Size = UDim2.new(1, 0, 0, 36)
	label.BackgroundColor3 = Color3.fromRGB(24, 20, 42)
	label.Font = Enum.Font.Gotham
	label.TextScaled = true
	label.TextColor3 = color or Color3.fromRGB(220, 220, 240)
	label.Text = text
	label.Parent = parent
	Instance.new("UICorner", label).CornerRadius = UDim.new(0, 8)
	return label
end

local function actionButton(parent, text, color, fn)
	local btn = Instance.new("TextButton")
	btn.Size = UDim2.new(1, 0, 0, 44)
	btn.BackgroundColor3 = color
	btn.Font = Enum.Font.GothamBold
	btn.TextScaled = true
	btn.TextColor3 = Color3.fromRGB(255, 255, 255)
	btn.Text = text
	btn.Parent = parent
	Instance.new("UICorner", btn).CornerRadius = UDim.new(0, 8)
	btn.MouseButton1Click:Connect(fn)
	return btn
end

function UIController.Start(hud)
	local gui = hud.GetGui()

	-- Bag / Collection
	local bagPanel, bagBody, bagClose = panelShell(gui, "BagPanel", "COLLECTION", Color3.fromRGB(255, 200, 80))
	bagClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)
	hud.RegisterPanel("Bag", bagPanel)

	local function clearBody(body: Instance)
		for _, c in body:GetChildren() do
			if not c:IsA("UIListLayout") and not c:IsA("UIPadding") then
				c:Destroy()
			end
		end
		if not body:FindFirstChildOfClass("UIListLayout") then
			local layout = Instance.new("UIListLayout")
			layout.Padding = UDim.new(0, 6)
			layout.Parent = body
		end
	end

	local bagDirty = true
	local bagBusy = false

	local function refreshBag()
		if bagBusy then
			return
		end
		bagBusy = true
		clearBody(bagBody)
		local ok, data = pcall(function()
			return Remotes.Function("GetCollection"):InvokeServer()
		end)
		if not (ok and data) then
			textRow(bagBody, "Could not load collection — try again", Color3.fromRGB(255, 120, 120))
			bagBusy = false
			return
		end
		textRow(
			bagBody,
			string.format("Discovered %d / %d creatures", data.Discovered or 0, data.Total or 0),
			Color3.fromRGB(255, 230, 140)
		)
		local known = 0
		for _, card in data.Cards or {} do
			local color = Color3.fromRGB(180, 180, 200)
			if typeof(card.Color) == "Color3" then
				color = card.Color
			elseif typeof(card.Color) == "table" then
				color = Color3.new(card.Color[1] or 1, card.Color[2] or 1, card.Color[3] or 1)
			end
			if card.Known then
				known += 1
			end
			local count = tonumber(card.Count) or 0
			textRow(
				bagBody,
				string.format(
					"%s   [%s]%s%s",
					tostring(card.Name or "?"),
					tostring(card.Rarity or "?"),
					card.Known and (count > 0 and ("  x" .. tostring(count)) or "") or "  (locked)",
					card.Mutation and ("  · " .. tostring(card.Mutation)) or ""
				),
				card.Known and color or Color3.fromRGB(100, 100, 120)
			)
		end
		if known == 0 then
			textRow(bagBody, "Empty — hatch eggs on your nest to fill this!", Color3.fromRGB(180, 190, 220))
		end
		bagDirty = false
		bagBusy = false
	end

	-- Refresh only when Bag opens or data changes (not every 0.25s — that broke scrolling)
	bagPanel:GetPropertyChangedSignal("Visible"):Connect(function()
		if bagPanel.Visible then
			bagDirty = true
			refreshBag()
		end
	end)
	pcall(function()
		Remotes.Event("ProfileSync").OnClientEvent:Connect(function()
			bagDirty = true
			if bagPanel.Visible then
				refreshBag()
			end
		end)
		Remotes.Event("EggUpdate").OnClientEvent:Connect(function()
			bagDirty = true
			if bagPanel.Visible then
				refreshBag()
			end
		end)
	end)

	-- Upgrades
	local upPanel, upBody, upClose = panelShell(gui, "UpgradesPanel", "NEST UPGRADES", Color3.fromRGB(120, 255, 180))
	upClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)
	hud.RegisterPanel("Upgrades", upPanel)

	local function refreshUpgrades()
		clearBody(upBody)
		for _, def in GameInfo.DefenseUpgrades do
			actionButton(upBody, def.DisplayName .. " — " .. def.Description, Color3.fromRGB(40, 70, 55), function()
				local ok, result = pcall(function()
					return Remotes.Function("BuyUpgrade"):InvokeServer(def.Id)
				end)
				if ok and result then
					hud.Toast(result.message or "", result.ok and "success" or "error")
					refreshUpgrades()
				end
			end)
		end
	end

	-- Quests
	local qPanel, qBody, qClose = panelShell(gui, "QuestsPanel", "QUESTS", Color3.fromRGB(140, 180, 255))
	qClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)
	hud.RegisterPanel("Quests", qPanel)

	local function refreshQuests()
		clearBody(qBody)
		local ok, state = pcall(function()
			return Remotes.Function("GetState"):InvokeServer()
		end)
		local quests = ok and state and state.quests or { Daily = {}, Weekly = {} }
		textRow(qBody, "DAILY", Color3.fromRGB(255, 230, 140))
		for _, q in quests.Daily or {} do
			local label = string.format("%s (%d/%d)", q.Title, q.Progress or 0, q.Target or 0)
			if q.Claimed then
				textRow(qBody, label .. " ✓", Color3.fromRGB(120, 200, 140))
			else
				actionButton(qBody, label .. " — Claim", Color3.fromRGB(40, 55, 90), function()
					local ok2, result = pcall(function()
						return Remotes.Function("ClaimQuest"):InvokeServer(q.Id)
					end)
					if ok2 and result then
						hud.Toast(result.message or "", result.ok and "success" or "error")
						refreshQuests()
					end
				end)
			end
		end
		textRow(qBody, "WEEKLY", Color3.fromRGB(255, 230, 140))
		for _, q in quests.Weekly or {} do
			local label = string.format("%s (%d/%d)", q.Title, q.Progress or 0, q.Target or 0)
			actionButton(qBody, label, Color3.fromRGB(40, 55, 90), function()
				local ok2, result = pcall(function()
					return Remotes.Function("ClaimQuest"):InvokeServer(q.Id)
				end)
				if ok2 and result then
					hud.Toast(result.message or "", result.ok and "success" or "error")
					refreshQuests()
				end
			end)
		end
	end

	-- Mutation Lab
	local labPanel, labBody, labClose = panelShell(gui, "LabPanel", "MUTATION LAB", Color3.fromRGB(180, 120, 255))
	labClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)
	hud.RegisterPanel("Lab", labPanel)

	local function refreshLab()
		clearBody(labBody)
		textRow(labBody, "Re-roll mutation — never worse, can fizzle", Color3.fromRGB(200, 180, 255))
		local ok, eggs = pcall(function()
			return Remotes.Function("GetLabEggs"):InvokeServer()
		end)
		if not (ok and eggs) or #eggs == 0 then
			textRow(labBody, "No eggs in your nest", Color3.fromRGB(180, 180, 200))
			return
		end
		for _, egg in eggs do
			local label = string.format(
				"%s · %s · %s — reroll %s",
				tostring(egg.rarity),
				tostring(egg.mutation),
				GameInfo.FormatCash(egg.value or 0),
				GameInfo.FormatCash(egg.cost or 75)
			)
			actionButton(labBody, label, Color3.fromRGB(50, 35, 80), function()
				local ok2, result = pcall(function()
					return Remotes.Function("RerollMutation"):InvokeServer(egg.id)
				end)
				if ok2 and result then
					hud.Toast(result.message or "", result.ok and "success" or "error")
					refreshLab()
				end
			end)
		end
	end

	-- More: daily, rebirth, codes, leaderboards, settings
	local morePanel, moreBody, moreClose = panelShell(gui, "MorePanel", "MORE", Color3.fromRGB(200, 160, 255))
	moreClose.MouseButton1Click:Connect(function()
		hud.CloseAllPanels()
	end)
	hud.RegisterPanel("More", morePanel)

	local function refreshMore()
		clearBody(moreBody)

		actionButton(moreBody, "Claim Daily Reward", Color3.fromRGB(70, 50, 20), function()
			local ok, result = pcall(function()
				return Remotes.Function("ClaimDaily"):InvokeServer()
			end)
			if ok and result then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			end
		end)

		textRow(moreBody, "Enter code in chat tip: use field below", Color3.fromRGB(180, 170, 210))
		local codeBox = Instance.new("TextBox")
		codeBox.Size = UDim2.new(1, 0, 0, 40)
		codeBox.BackgroundColor3 = Color3.fromRGB(30, 26, 48)
		codeBox.Font = Enum.Font.GothamBold
		codeBox.TextScaled = true
		codeBox.TextColor3 = Color3.fromRGB(255, 255, 255)
		codeBox.PlaceholderText = "CODE (e.g. NEONNEST)"
		codeBox.Text = ""
		codeBox.Parent = moreBody
		Instance.new("UICorner", codeBox).CornerRadius = UDim.new(0, 8)
		actionButton(moreBody, "Redeem Code", Color3.fromRGB(60, 50, 90), function()
			local ok, result = pcall(function()
				return Remotes.Function("RedeemCode"):InvokeServer(codeBox.Text)
			end)
			if ok and result then
				hud.Toast(result.message or "", result.ok and "success" or "error")
			end
		end)

		local ok, state = pcall(function()
			return Remotes.Function("GetState"):InvokeServer()
		end)
		local preview = ok and state and state.rebirth
		if preview then
			textRow(
				moreBody,
				string.format("Rebirth cost $%d | You have %d rebirths", preview.Cost or 0, preview.CurrentRebirths or 0),
				Color3.fromRGB(220, 180, 255)
			)
			actionButton(moreBody, "CONFIRM REBIRTH (Go Underground)", Color3.fromRGB(80, 30, 90), function()
				local ok2, result = pcall(function()
					return Remotes.Function("Rebirth"):InvokeServer(true)
				end)
				if ok2 and result then
					hud.Toast(result.message or "", result.ok and "success" or "error")
					refreshMore()
				end
			end)
		end

		actionButton(moreBody, "Leaderboards", Color3.fromRGB(40, 40, 70), function()
			local ok2, boards = pcall(function()
				return Remotes.Function("GetLeaderboards"):InvokeServer()
			end)
			if ok2 and boards then
				hud.CloseAllPanels()
				local msg = "Top Cash: "
				for i, row in boards.Cash or {} do
					if i <= 3 then
						msg ..= (row.Name or "?") .. " $" .. tostring(row.Value) .. "  "
					end
				end
				hud.Toast(msg, "info")
			end
		end)

		actionButton(moreBody, "Skip Hatch Animations", Color3.fromRGB(40, 50, 70), function()
			Remotes.Function("SetSetting"):InvokeServer("SkipHatchAnim", true)
			hud.Toast("Hatch animations skipped", "success")
		end)

		actionButton(moreBody, "Skip Tutorial", Color3.fromRGB(50, 40, 40), function()
			Remotes.Function("SkipTutorial"):InvokeServer()
			hud.Toast("Tutorial skipped", "info")
		end)
	end

	-- Refresh non-bag panels when opened (bag has its own Visible listener)
	local function onPanelVisible(panel: Frame, refresh: () -> ())
		panel:GetPropertyChangedSignal("Visible"):Connect(function()
			if panel.Visible then
				refresh()
			end
		end)
	end
	onPanelVisible(upPanel, refreshUpgrades)
	onPanelVisible(labPanel, refreshLab)
	onPanelVisible(qPanel, refreshQuests)
	onPanelVisible(morePanel, refreshMore)
end

return UIController
