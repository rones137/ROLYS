--[[
	Pride features for Egg City:
	- Harbor fishing minigame
	- Plaza wish fountain (cash → luck buff)
	- Physical quest board
	- Paid district hop pads
	- Night wanted posters + heist scoreboard
	- Plaza radio ticker
	- Viewpoint photo spots
	- Moonbeam night buff zone
	- Neon arcade roulette
	- Plaza dance floor tips
	- Egg lottery jackpot
	- Daily streak shrine
]]

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameInfo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameInfo"))
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local MapUtil = require(script.Parent.MapUtil)

local WorldAttractions = {}

local CycleService
local PlayerService
local PlotService
local EggService
local QuestService
local LeaderboardService
local DataService

local fishCd: { [number]: number } = {}
local wishCd: { [number]: number } = {}
local hopCd: { [number]: number } = {}
local arcadeCd: { [number]: number } = {}
local lotteryCd: { [number]: number } = {}
local danceCd: { [number]: number } = {}
local luckUntil: { [number]: number } = {}
local radioRunning = false
local lotteryJackpot = 400

local function world(): Folder?
	return Workspace:FindFirstChild("EggsAfterDarkWorld") :: Folder?
end

local function setBillboard(part: BasePart, text: string, color: Color3?)
	local bb = part:FindFirstChild("Label")
	local label = bb and bb:FindFirstChildOfClass("TextLabel")
	if label then
		label.Text = text
		if color then
			label.TextColor3 = color
		end
	end
end

----------------------------------------------------------------
-- Build physical attractions into the map
----------------------------------------------------------------
local function buildFishing(w: Folder)
	local harbor = w:FindFirstChild("Harbor")
	if not harbor then
		return
	end
	local pad = MapUtil.Part({
		Name = "FishingSpot",
		Parent = harbor,
		Size = Vector3.new(10, 1.2, 10),
		CFrame = CFrame.new(450, 2, 380),
		Color = Color3.fromRGB(40, 100, 140),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(pad, "FISH FOR EGGS — Hold to cast", Color3.fromRGB(120, 220, 255), 3, 36)
	MapUtil.Prompt(pad, "FishPrompt", "Cast Line", "Harbor Fishing", 14)
	MapUtil.Part({
		Name = "FishingRod",
		Parent = harbor,
		Size = Vector3.new(0.4, 0.4, 14),
		CFrame = CFrame.new(450, 5, 375) * CFrame.Angles(math.rad(-35), 0, 0),
		Color = Color3.fromRGB(120, 90, 50),
		Material = Enum.Material.Wood,
		CanCollide = false,
	})
end

local function buildWishFountain(w: Folder)
	local folder = w:FindFirstChild("Attractions") or w
	local pad = MapUtil.Part({
		Name = "WishPad",
		Parent = folder,
		Size = Vector3.new(12, 1.2, 12),
		CFrame = CFrame.new(-100, 2.2, -180),
		Color = Color3.fromRGB(255, 200, 80),
		Material = Enum.Material.Neon,
		CanCollide = true,
		Transparency = 0.25,
	})
	MapUtil.Label(pad, "WISH FOUNTAIN — $25 hatch luck", GameInfo.Theme.Gold, 3, 34)
	MapUtil.Prompt(pad, "WishPrompt", "Toss Coin", "Wish Fountain", 12)
	MapUtil.Light(pad, GameInfo.Theme.Gold, 2, 28)
end

local function buildQuestBoard(w: Folder)
	local board = MapUtil.Part({
		Name = "QuestBoard",
		Parent = w:FindFirstChild("Decorations") or w,
		Size = Vector3.new(16, 10, 1),
		CFrame = CFrame.new(-100, 7, 100),
		Color = Color3.fromRGB(35, 40, 60),
		CanCollide = true,
	})
	MapUtil.Label(board, "CITY QUESTS", Color3.fromRGB(180, 220, 255), 6, 44)
	MapUtil.Prompt(board, "OpenQuestPrompt", "View Quests", "Quest Board", 14)
	MapUtil.Part({
		Name = "QuestBoardTrim",
		Parent = board.Parent,
		Size = Vector3.new(17, 11, 0.4),
		CFrame = board.CFrame * CFrame.new(0, 0, -0.4),
		Color = GameInfo.Theme.Cyan,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.4,
	})
end

local function buildHopPads(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "DistrictHops"
	folder.Parent = w
	-- All hops clustered at Hop Station (180, 180) — not scattered on plaza
	local station = Vector3.new(180, 1.5, 180)
	local hops = {
		{ Name = "Hop_Plaza", Pos = station + Vector3.new(-12, 0, -12), Dest = CFrame.new(0, 6, 35), Label = "HOP → PLAZA  $15" },
		{ Name = "Hop_Harbor", Pos = station + Vector3.new(12, 0, -12), Dest = CFrame.new(450, 6, 330), Label = "HOP → HARBOR  $15" },
		{ Name = "Hop_Forest", Pos = station + Vector3.new(-12, 0, 12), Dest = CFrame.new(-450, 6, -330), Label = "HOP → FOREST  $15" },
		{ Name = "Hop_Arena", Pos = station + Vector3.new(12, 0, 12), Dest = CFrame.new(-450, 6, 330), Label = "HOP → ARENA  $15" },
		{ Name = "Hop_Caverns", Pos = station + Vector3.new(0, 0, -22), Dest = CFrame.new(430, 6, -350), Label = "HOP → CAVERNS  $15" },
		{ Name = "Hop_Sky", Pos = station + Vector3.new(0, 0, 22), Dest = CFrame.new(0, 210, -500), Label = "HOP → SKY NEST  $40" },
	}
	MapUtil.Label(
		MapUtil.Part({
			Name = "HopStationSign",
			Parent = folder,
			Size = Vector3.new(20, 6, 1),
			CFrame = CFrame.new(180, 8, 160),
			Color = Color3.fromRGB(30, 40, 70),
			CanCollide = false,
		}),
		"HOP STATION — FAST TRAVEL",
		Color3.fromRGB(160, 220, 255),
		0.5,
		40
	)
	for _, h in hops do
		local pad = MapUtil.Part({
			Name = h.Name,
			Parent = folder,
			Size = Vector3.new(10, 1.2, 10),
			CFrame = CFrame.new(h.Pos),
			Color = Color3.fromRGB(80, 160, 255),
			Material = Enum.Material.Neon,
			CanCollide = true,
		})
		pad:SetAttribute("HopDestX", h.Dest.X)
		pad:SetAttribute("HopDestY", h.Dest.Y)
		pad:SetAttribute("HopDestZ", h.Dest.Z)
		pad:SetAttribute("HopCost", if string.find(h.Name, "Sky") then 40 else 15)
		MapUtil.Label(pad, h.Label, Color3.fromRGB(160, 220, 255), 3, 32)
		MapUtil.Prompt(pad, "DistrictHop", "Hop", "Fast Travel", 12)
	end
end

local function buildViewpoints(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "Viewpoints"
	folder.Parent = w
	local spots = {
		{ Pos = Vector3.new(55, 3, 55), Label = "PLAZA OVERLOOK" },
		{ Pos = Vector3.new(450, 8, 350), Label = "HARBOR SUNSET" },
		{ Pos = Vector3.new(-450, 6, -350), Label = "FOREST GLADE" },
		{ Pos = Vector3.new(0, 210, -500), Label = "SKY NEST VISTA" },
	}
	for i, s in spots do
		local pad = MapUtil.Part({
			Name = "Viewpoint" .. i,
			Parent = folder,
			Size = Vector3.new(8, 1, 8),
			CFrame = CFrame.new(s.Pos),
			Color = Color3.fromRGB(255, 180, 220),
			Material = Enum.Material.Neon,
			CanCollide = true,
			Transparency = 0.4,
		})
		MapUtil.Label(pad, s.Label, Color3.fromRGB(255, 200, 230), 2, 28)
		MapUtil.Prompt(pad, "PhotoSpot", "Strike a Pose", "Viewpoint", 10)
	end
end

local function buildWantedAndScoreboard(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "HeistBoards"
	folder.Parent = w

	local wanted = MapUtil.Part({
		Name = "WantedBoard",
		Parent = folder,
		Size = Vector3.new(14, 12, 1),
		CFrame = CFrame.new(-180, 8, 100),
		Color = Color3.fromRGB(40, 20, 25),
		CanCollide = true,
	})
	MapUtil.Label(wanted, "WANTED — Most Wanted Egg Thieves", Color3.fromRGB(255, 100, 100), 7, 40)
	wanted:SetAttribute("NightOnlyVisible", false)

	local heist = MapUtil.Part({
		Name = "HeistScoreboard",
		Parent = folder,
		Size = Vector3.new(18, 10, 1),
		CFrame = CFrame.new(-180, 8, 120),
		Color = Color3.fromRGB(25, 20, 45),
		CanCollide = true,
	})
	MapUtil.Label(heist, "TONIGHT'S HEIST SCORE", Color3.fromRGB(255, 180, 80), 6, 40)

	-- Plaza radio
	local radio = MapUtil.Part({
		Name = "CityRadio",
		Parent = folder,
		Size = Vector3.new(6, 8, 4),
		CFrame = CFrame.new(-180, 5, -100),
		Color = Color3.fromRGB(50, 55, 80),
		CanCollide = true,
	})
	MapUtil.Label(radio, "EGG CITY RADIO 🔊", Color3.fromRGB(120, 220, 255), 5, 32)
	MapUtil.Part({
		Name = "RadioDish",
		Parent = folder,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(5, 5, 5),
		CFrame = CFrame.new(-180, 12, -100),
		Color = GameInfo.Theme.Cyan,
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.3,
	})
end

local function buildMoonbeam(w: Folder)
	local beam = MapUtil.Part({
		Name = "Moonbeam",
		Parent = w:FindFirstChild("CentralPlaza") or w,
		Size = Vector3.new(16, 40, 16),
		CFrame = CFrame.new(100, 22, -180),
		Color = Color3.fromRGB(200, 180, 255),
		Material = Enum.Material.ForceField,
		CanCollide = false,
		Transparency = 1,
	})
	beam:SetAttribute("NightOnlyVisible", true)
	local pad = MapUtil.Part({
		Name = "MoonbeamPad",
		Parent = beam.Parent,
		Size = Vector3.new(14, 0.6, 14),
		CFrame = CFrame.new(100, 2, -180),
		Color = Color3.fromRGB(180, 140, 255),
		Material = Enum.Material.Neon,
		CanCollide = true,
		Transparency = 0.7,
	})
	MapUtil.Label(pad, "MOONBEAM — Night speed shrine", Color3.fromRGB(200, 160, 255), 2, 28)
	MapUtil.Prompt(pad, "MoonbeamPrompt", "Stand in Light", "Moonbeam", 10)
end

local function buildArcade(w: Folder)
	local folder = Instance.new("Folder")
	folder.Name = "NeonArcade"
	folder.Parent = w
	local machine = MapUtil.Part({
		Name = "ArcadeCabinet",
		Parent = folder,
		Size = Vector3.new(6, 8, 4),
		CFrame = CFrame.new(180, 5, 100),
		Color = Color3.fromRGB(30, 20, 55),
		CanCollide = true,
	})
	MapUtil.Label(machine, "NEON ARCADE — $10 spin", Color3.fromRGB(255, 80, 200), 5, 36)
	MapUtil.Prompt(machine, "ArcadeSpin", "Spin", "Neon Arcade", 12)
	MapUtil.Part({
		Name = "ArcadeScreen",
		Parent = folder,
		Size = Vector3.new(4.5, 3.2, 0.4),
		CFrame = CFrame.new(180, 6.5, 97.8),
		Color = Color3.fromRGB(255, 60, 180),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	-- Dance floor near neon district approach
	local floor = MapUtil.Part({
		Name = "DanceFloor",
		Parent = folder,
		Size = Vector3.new(28, 0.5, 28),
		CFrame = CFrame.new(200, 1.1, 100),
		Color = Color3.fromRGB(255, 40, 160),
		Material = Enum.Material.Neon,
		CanCollide = true,
		Transparency = 0.25,
	})
	MapUtil.Label(floor, "DANCE FLOOR — Groove for tips", Color3.fromRGB(255, 160, 220), 3, 32)
	MapUtil.Prompt(floor, "DancePrompt", "Dance", "Plaza Dance Floor", 14)
	for i = 1, 8 do
		local ang = (i / 8) * math.pi * 2
		MapUtil.Part({
			Name = "DanceTile" .. i,
			Parent = folder,
			Size = Vector3.new(5, 0.35, 5),
			CFrame = CFrame.new(200 + math.cos(ang) * 10, 1.35, 100 + math.sin(ang) * 10),
			Color = Color3.fromHSV(i / 8, 0.85, 1),
			Material = Enum.Material.Neon,
			CanCollide = false,
			Transparency = 0.15,
		})
	end
end

local function buildLottery(w: Folder)
	local booth = MapUtil.Part({
		Name = "EggLottery",
		Parent = w:FindFirstChild("CentralPlaza") or w,
		Size = Vector3.new(10, 9, 8),
		CFrame = CFrame.new(180, 5.5, -100),
		Color = Color3.fromRGB(40, 55, 30),
		CanCollide = true,
	})
	MapUtil.Label(booth, "EGG LOTTERY — $50 ticket", GameInfo.Theme.Toxic, 5, 36)
	MapUtil.Prompt(booth, "LotteryBuy", "Buy Ticket", "Egg Lottery", 12)
	MapUtil.Part({
		Name = "LotteryGlobe",
		Parent = booth.Parent,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(5, 5, 5),
		CFrame = CFrame.new(180, 12, -100),
		Color = Color3.fromRGB(120, 255, 80),
		Material = Enum.Material.Neon,
		CanCollide = false,
		Transparency = 0.25,
	})
end

local function buildStreakShrine(w: Folder)
	local shrine = MapUtil.Part({
		Name = "StreakShrine",
		Parent = w:FindFirstChild("Decorations") or w,
		Size = Vector3.new(12, 2, 12),
		CFrame = CFrame.new(100, 2, -100),
		Color = Color3.fromRGB(255, 170, 60),
		Material = Enum.Material.Neon,
		CanCollide = true,
	})
	MapUtil.Label(shrine, "STREAK SHRINE — Claim daily bonus", GameInfo.Theme.Gold, 4, 36)
	MapUtil.Prompt(shrine, "StreakClaim", "Claim Streak", "Daily Streak", 12)
	MapUtil.Part({
		Name = "StreakObelisk",
		Parent = shrine.Parent,
		Size = Vector3.new(3, 16, 3),
		CFrame = CFrame.new(100, 10, -100),
		Color = Color3.fromRGB(255, 200, 80),
		Material = Enum.Material.Marble,
		CanCollide = true,
	})
end

local function buildAll(w: Folder)
	buildFishing(w)
	buildWishFountain(w)
	buildQuestBoard(w)
	buildHopPads(w)
	buildViewpoints(w)
	buildWantedAndScoreboard(w)
	buildMoonbeam(w)
	buildArcade(w)
	buildLottery(w)
	buildStreakShrine(w)
end

----------------------------------------------------------------
-- Gameplay handlers
----------------------------------------------------------------
local function doFish(player: Player): (boolean, string?)
	local now = os.clock()
	if (fishCd[player.UserId] or 0) > now then
		return false, "Wait to cast again"
	end
	fishCd[player.UserId] = now + 8
	local roll = math.random()
	local luck = if (luckUntil[player.UserId] or 0) > workspace:GetServerTimeNow() then 1.25 else 1
	roll = roll / luck
	if roll < 0.35 then
		return true, "Nothing but seaweed…"
	elseif roll < 0.7 then
		PlayerService.AddCash(player, 20 + math.random(0, 30))
		return true, "Caught a shiny coin! Cash tossed into your pocket."
	elseif roll < 0.9 then
		local plot = PlotService.GetPlot(player)
		if plot then
			EggService.CreateEggOnPlot(plot, "Rare", "Normal", 110)
			return true, "You reeled in a Rare egg!"
		end
		PlayerService.AddCash(player, 80)
		return true, "Rare catch sold for $80 (claim a nest next time)"
	else
		local plot = PlotService.GetPlot(player)
		if plot then
			EggService.CreateEggOnPlot(plot, "Epic", "Golden", 350)
			Remotes.Event("Announcement"):FireAllClients({
				kind = "fish",
				text = player.DisplayName .. " pulled a GOLDEN EPIC from the harbor!",
			})
			return true, "LEGENDARY CATCH — Golden Epic egg!"
		end
		PlayerService.AddCash(player, 200)
		return true, "Big catch sold for $200"
	end
end

local function doWish(player: Player): (boolean, string?)
	local now = os.clock()
	if (wishCd[player.UserId] or 0) > now then
		return false, "Fountain still swirling…"
	end
	if not PlayerService.SpendCash(player, 25) then
		return false, "Need $25 for a wish"
	end
	wishCd[player.UserId] = now + 45
	luckUntil[player.UserId] = workspace:GetServerTimeNow() + 60
	-- Visual coin toss
	local w = world()
	local plaza = w and w:FindFirstChild("CentralPlaza")
	if plaza then
		local coin = Instance.new("Part")
		coin.Name = "WishCoin"
		coin.Shape = Enum.PartType.Cylinder
		coin.Size = Vector3.new(0.3, 1.5, 1.5)
		coin.Anchored = true
		coin.CanCollide = false
		coin.Color = GameInfo.Theme.Gold
		coin.Material = Enum.Material.Neon
		coin.CFrame = CFrame.new(-100, 6, -180)
		coin.Parent = plaza
		TweenService:Create(coin, TweenInfo.new(0.8), { CFrame = CFrame.new(-100, 14, -180) }):Play()
		task.delay(0.9, function()
			if coin.Parent then
				coin:Destroy()
			end
		end)
	end
	Remotes.Event("Notify"):FireClient(player, {
		kind = "success",
		text = "Wish granted — hatch & fish luck for 60s!",
	})
	return true, "The fountain glows for you"
end

local function doHop(player: Player, pad: BasePart): (boolean, string?)
	local now = os.clock()
	if (hopCd[player.UserId] or 0) > now then
		return false, "Hop cooling down"
	end
	local cost = pad:GetAttribute("HopCost")
	if typeof(cost) ~= "number" then
		cost = 15
	end
	if not PlayerService.SpendCash(player, cost) then
		return false, "Need $" .. tostring(cost)
	end
	hopCd[player.UserId] = now + 3
	local x = pad:GetAttribute("HopDestX")
	local y = pad:GetAttribute("HopDestY")
	local z = pad:GetAttribute("HopDestZ")
	if typeof(x) ~= "number" then
		return false, "Broken hop pad"
	end
	local hrp = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if hrp and hrp:IsA("BasePart") then
		-- Brief swirl then teleport
		Remotes.Event("CombatFx"):FireClient(player, { kind = "stun", seconds = 0.4 })
		task.wait(0.15)
		hrp.CFrame = CFrame.new(x, y, z)
	end
	return true, "Whoosh!"
end

local function doMoonbeam(player: Player): (boolean, string?)
	if not (CycleService and CycleService.IsNight()) then
		return false, "Moonbeam only shines at night"
	end
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if not hum then
		return false, "No character"
	end
	hum.WalkSpeed = 22
	task.delay(20, function()
		if hum.Parent then
			hum.WalkSpeed = 16
		end
	end)
	return true, "Moonbeam speed for 20s!"
end

local function doArcade(player: Player): (boolean, string?)
	local now = os.clock()
	if (arcadeCd[player.UserId] or 0) > now then
		return false, "Arcade cooling down"
	end
	if not PlayerService.SpendCash(player, 10) then
		return false, "Need $10 to spin"
	end
	arcadeCd[player.UserId] = now + 4
	lotteryJackpot += 5
	local roll = math.random()
	if roll < 0.42 then
		return true, "Arcade buzz… nothing this spin."
	elseif roll < 0.72 then
		local cash = 15 + math.random(0, 35)
		PlayerService.AddCash(player, cash)
		return true, "Arcade win! +$" .. cash
	elseif roll < 0.9 then
		local plot = PlotService.GetPlot(player)
		if plot and EggService.CreateEggOnPlot(plot, "Common", "Golden", 55) then
			return true, "Cabinet spit out a Golden Common egg!"
		end
		PlayerService.AddCash(player, 40)
		return true, "Cabinet paid $40 (nest full)"
	else
		local plot = PlotService.GetPlot(player)
		if plot and EggService.CreateEggOnPlot(plot, "Rare", "Neon", 180) then
			Remotes.Event("Announcement"):FireAllClients({
				kind = "arcade",
				text = player.DisplayName .. " cracked the Neon Arcade jackpot egg!",
			})
			return true, "JACKPOT — Neon Rare egg!"
		end
		PlayerService.AddCash(player, 120)
		return true, "Jackpot cashed for $120"
	end
end

local function doDance(player: Player): (boolean, string?)
	local now = os.clock()
	if (danceCd[player.UserId] or 0) > now then
		return false, "Keep dancing… tips every few seconds"
	end
	danceCd[player.UserId] = now + 6
	local tip = 8 + math.random(0, 12)
	if CycleService and CycleService.IsNight() then
		tip += 10
	end
	PlayerService.AddCash(player, tip)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.Jump = true
	end
	Remotes.Event("CombatFx"):FireClient(player, { kind = "photo" })
	return true, "Crowd tips you $" .. tip .. "!"
end

local function doLottery(player: Player): (boolean, string?)
	local now = os.clock()
	if (lotteryCd[player.UserId] or 0) > now then
		return false, "Lottery booth busy"
	end
	if not PlayerService.SpendCash(player, 50) then
		return false, "Need $50 for a ticket"
	end
	lotteryCd[player.UserId] = now + 12
	lotteryJackpot += 40
	local w = world()
	local booth = w and w:FindFirstChild("EggLottery", true)
	if booth and booth:IsA("BasePart") then
		setBillboard(booth, string.format("EGG LOTTERY — Jackpot $%d", lotteryJackpot), GameInfo.Theme.Toxic)
	end
	local roll = math.random()
	if roll < 0.55 then
		return true, "Ticket scratched… lose this round."
	elseif roll < 0.82 then
		local cash = 60 + math.random(0, 80)
		PlayerService.AddCash(player, cash)
		return true, "Lottery hit! +$" .. cash
	elseif roll < 0.96 then
		local plot = PlotService.GetPlot(player)
		if plot and EggService.CreateEggOnPlot(plot, "Epic", "Normal", 280) then
			return true, "Lottery egg — Epic!"
		end
		PlayerService.AddCash(player, 150)
		return true, "Lottery paid $150"
	else
		local payout = lotteryJackpot
		lotteryJackpot = 400
		PlayerService.AddCash(player, payout)
		Remotes.Event("Announcement"):FireAllClients({
			kind = "lottery",
			text = player.DisplayName .. " hit the EGG LOTTERY jackpot ($" .. payout .. ")!",
		})
		if booth and booth:IsA("BasePart") then
			setBillboard(booth, "EGG LOTTERY — Jackpot reset $400", GameInfo.Theme.Gold)
		end
		return true, "JACKPOT $" .. payout .. "!"
	end
end

local function doStreak(player: Player): (boolean, string?)
	local profile = PlayerService.GetProfile(player)
	if not profile then
		return false, "No profile"
	end
	profile.Stats = profile.Stats or {}
	local today = os.date("!%Y-%m-%d")
	local last = profile.Stats.LastStreakDay
	if last == today then
		return false, "Already claimed today — streak " .. tostring(profile.Stats.LoginStreak or 1)
	end
	local yesterday = os.date("!%Y-%m-%d", os.time() - 86400)
	if last == yesterday then
		profile.Stats.LoginStreak = (profile.Stats.LoginStreak or 1) + 1
	else
		profile.Stats.LoginStreak = 1
	end
	profile.Stats.LastStreakDay = today
	if DataService then
		DataService.MarkDirty(player)
	end
	local streak = profile.Stats.LoginStreak
	local reward = 40 + math.min(streak, 14) * 15
	PlayerService.AddCash(player, reward)
	PlayerService.AddXP(player, 20 + streak * 2)
	if streak >= 3 and streak % 3 == 0 then
		local plot = PlotService.GetPlot(player)
		if plot then
			EggService.CreateEggOnPlot(plot, "Rare", "Golden", 160)
		end
		return true, "Day " .. streak .. " streak! +$" .. reward .. " + Golden Rare"
	end
	return true, "Day " .. streak .. " streak claimed — +$" .. reward
end

local function refreshWantedBoard()
	local w = world()
	local board = w and w:FindFirstChild("WantedBoard", true)
	if not (board and board:IsA("BasePart")) then
		return
	end
	local ranking = {}
	for _, player in Players:GetPlayers() do
		local profile = PlayerService.GetProfile(player)
		if profile then
			table.insert(ranking, {
				name = player.DisplayName,
				stolen = profile.Stolen or 0,
			})
		end
	end
	table.sort(ranking, function(a, b)
		return a.stolen > b.stolen
	end)
	local lines = { "WANTED — EGG THIEVES" }
	for i = 1, math.min(3, #ranking) do
		table.insert(lines, string.format("#%d %s — %d steals", i, ranking[i].name, ranking[i].stolen))
	end
	if #ranking == 0 then
		table.insert(lines, "No thieves… yet. Be the first.")
	end
	setBillboard(board, table.concat(lines, "\n"), Color3.fromRGB(255, 120, 100))
end

local function refreshHeistBoard()
	local w = world()
	local board = w and w:FindFirstChild("HeistScoreboard", true)
	if not (board and board:IsA("BasePart")) then
		return
	end
	local isNight = CycleService and CycleService.IsNight()
	if not isNight then
		setBillboard(board, "HEIST SCORE — Wait for night", Color3.fromRGB(180, 180, 200))
		return
	end
	local best = { name = "—", cash = 0 }
	for _, player in Players:GetPlayers() do
		local profile = PlayerService.GetProfile(player)
		if profile and (profile.Cash or 0) > best.cash then
			best = { name = player.DisplayName, cash = profile.Cash or 0 }
		end
	end
	local endsAt = CycleService.GetEndsAt()
	local left = math.max(0, math.floor(endsAt - workspace:GetServerTimeNow()))
	setBillboard(
		board,
		string.format("HEIST LIVE — %ds left\nRichest: %s ($%d)\nSteal. Escape. Survive.", left, best.name, best.cash),
		Color3.fromRGB(255, 200, 100)
	)
end

local function startRadio()
	if radioRunning then
		return
	end
	radioRunning = true
	local lines = {
		"Egg City Radio — Keep your nests lit tonight.",
		"Tip: Black Market opens after dark under the Neon District.",
		"Sky Nest legendary eggs wake the dragon. Bring friends.",
		"Toss a coin in the Wish Fountain for hatch luck.",
		"Harbor fishing can pull Golden Epics — rarely.",
		"Use district hop pads if you're late to an event.",
		"Thieves: sewers are a shortcut, not a free ride.",
		"Defenders: upgrade lasers. Guard chickens don't take days off.",
		"Neon Arcade spins are cheap thrills — jackpots spit Neon Rares.",
		"Claim the Streak Shrine every day. Day 3 gifts a Golden Rare.",
		"Egg Lottery jackpot grows with every ticket sold.",
		"Dance floor tips double after dark. Show off.",
	}
	task.spawn(function()
		local i = 1
		while radioRunning do
			local w = world()
			local radio = w and w:FindFirstChild("CityRadio", true)
			if radio and radio:IsA("BasePart") then
				setBillboard(radio, "📻 " .. lines[i], Color3.fromRGB(120, 220, 255))
			end
			Remotes.Event("Notify"):FireAllClients({
				kind = "info",
				text = "📻 " .. lines[i],
			})
			i = i % #lines + 1
			task.wait(55)
		end
	end)
end

function WorldAttractions.GetLuckBonus(player: Player): number
	if (luckUntil[player.UserId] or 0) > workspace:GetServerTimeNow() then
		return 1.35
	end
	return 1
end

function WorldAttractions.Init(deps)
	CycleService = deps.CycleService
	PlayerService = deps.PlayerService
	PlotService = deps.PlotService
	EggService = deps.EggService
	QuestService = deps.QuestService
	LeaderboardService = deps.LeaderboardService
	DataService = deps.DataService

	local w = world()
	if w then
		buildAll(w)
	end

	local ProximityPromptService = game:GetService("ProximityPromptService")
	ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
		if prompt.Name == "FishPrompt" then
			local ok, msg = doFish(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		elseif prompt.Name == "WishPrompt" then
			local ok, msg = doWish(player)
			if not ok then
				Remotes.Event("Notify"):FireClient(player, { kind = "error", text = msg or "" })
			end
		elseif prompt.Name == "DistrictHop" then
			local pad = prompt.Parent
			if pad and pad:IsA("BasePart") then
				local ok, msg = doHop(player, pad)
				Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
			end
		elseif prompt.Name == "MoonbeamPrompt" then
			local ok, msg = doMoonbeam(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		elseif prompt.Name == "OpenQuestPrompt" then
			Remotes.Event("OpenPanel"):FireClient(player, "Quests")
		elseif prompt.Name == "PhotoSpot" then
			Remotes.Event("Notify"):FireClient(player, {
				kind = "success",
				text = "Viewpoint unlocked — look around and screenshot!",
			})
			Remotes.Event("CombatFx"):FireClient(player, { kind = "photo" })
		elseif prompt.Name == "ArcadeSpin" then
			local ok, msg = doArcade(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		elseif prompt.Name == "DancePrompt" then
			local ok, msg = doDance(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		elseif prompt.Name == "LotteryBuy" then
			local ok, msg = doLottery(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		elseif prompt.Name == "StreakClaim" then
			local ok, msg = doStreak(player)
			Remotes.Event("Notify"):FireClient(player, { kind = if ok then "success" else "error", text = msg or "" })
		end
	end)

	if CycleService then
		CycleService.OnPhaseChanged(function(phase)
			local w2 = world()
			local beam = w2 and w2:FindFirstChild("Moonbeam", true)
			if beam and beam:IsA("BasePart") then
				beam.Transparency = if phase == GameInfo.Phases.Night then 0.55 else 1
			end
			refreshWantedBoard()
			refreshHeistBoard()
		end)
	end

	startRadio()
	task.spawn(function()
		while true do
			refreshWantedBoard()
			refreshHeistBoard()
			task.wait(8)
		end
	end)

	Players.PlayerRemoving:Connect(function(player)
		fishCd[player.UserId] = nil
		wishCd[player.UserId] = nil
		hopCd[player.UserId] = nil
		arcadeCd[player.UserId] = nil
		lotteryCd[player.UserId] = nil
		danceCd[player.UserId] = nil
		luckUntil[player.UserId] = nil
	end)

	-- Soft pulse the dance tiles so the floor feels alive
	task.spawn(function()
		while true do
			local w3 = world()
			local arcade = w3 and w3:FindFirstChild("NeonArcade")
			if arcade then
				for _, child in arcade:GetChildren() do
					if child.Name:match("^DanceTile") and child:IsA("BasePart") then
						local h, s, v = child.Color:ToHSV()
						child.Color = Color3.fromHSV((h + 0.04) % 1, s, v)
					end
				end
			end
			task.wait(0.35)
		end
	end)
end

return WorldAttractions
