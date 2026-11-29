-- Central gameplay / economy / timing config for Eggs After Dark.
-- 15 egg ranks + 4 mystery eggs. Tunables live here — never hardcode economy on the client.

local GameInfo = {
	Name = "Eggs After Dark",
	Version = "3.3.1",
	SchemaVersion = 2,

	-- Roblox user ids with admin in published games (Studio Play = always admin).
	-- Add your UserId here for live servers:
	AdminUserIds = {
		-- 123456789,
	},

	-- Cycle (seconds)
	DayLengthSeconds = 120,
	NightLengthSeconds = 90,
	NightWarningSeconds = 10,

	-- Economy
	StartingCash = 150,
	MaxEggsPerPlot = 12,
	EggGrowInterval = 1,
	GrowOnlyDuringDay = true,
	MaxGrowMultiplier = 5, -- cap: BaseValue * this * mutation
	PassiveIncomeInterval = 2,
	SellPadMaxDistance = 9999,
	ShopPadMaxDistance = 9999,
	NestDepositDistance = 14,
	MaxCash = 1e15, -- soft ceiling to avoid overflow display

	-- Steal / combat
	StealHoldSeconds = 1.2,
	StealCooldownSeconds = 1.5,
	CarryWalkSpeedMultiplier = 0.75,
	FryingPanStunSeconds = 2,
	FryingPanCooldownSeconds = 4,
	FryingPanRange = 8,
	EscapeStreakBonusCash = 25,

	PlotCount = 8,
	PlotRadius = 235,

	AutosaveSeconds = 60,
	DataStoreName = "EggsAfterDark_Player_v2",
	OrderedCashStore = "EggsAfterDark_Cash_v2",
	OrderedStolenStore = "EggsAfterDark_Stolen_v2",
	OrderedLevelStore = "EggsAfterDark_Level_v2",
	OrderedRebirthStore = "EggsAfterDark_Rebirth_v2",
	OrderedDiscoverStore = "EggsAfterDark_Discover_v2",

	XPPerHatch = 15,
	XPPerSteal = 25,
	XPPerDeposit = 20,
	XPPerQuest = 40,
	XPPerDiscover = 30,
	XPBaseToLevel = 100,
	XPLevelScale = 1.35,

	-- Rebirth grows faster so late-game cash isn't pointless
	RebirthBaseCost = 8000,
	RebirthCostScale = 2.15,
	RebirthIncomeBonus = 0.5,

	LockdownDuration = 10,
	LockdownCooldown = 90,

	Phases = {
		Day = "Day",
		Night = "Night",
	},

	Theme = {
		Navy = Color3.fromRGB(18, 22, 36),
		Purple = Color3.fromRGB(90, 70, 120),
		Cyan = Color3.fromRGB(90, 170, 200),
		Magenta = Color3.fromRGB(190, 90, 140),
		Gold = Color3.fromRGB(220, 180, 90),
		Toxic = Color3.fromRGB(100, 180, 110),
		Orange = Color3.fromRGB(210, 130, 70),
		Cream = Color3.fromRGB(236, 228, 210),
		Ink = Color3.fromRGB(28, 30, 38),
	},

	--[[
		15 ranks (shop sells Common→Arcane). Rank 8+ only via mystery / events / night market.
		Look = museum/shop flavor text. Glow = PointLight on egg for rank >= 8.
	]]
	Rarities = {
		{
			Id = "Common",
			Rank = 1,
			DisplayName = "Common Egg",
			Look = "Plain cream shell with brown speckles",
			Price = 25,
			BaseValue = 30,
			GrowPerSecond = 1,
			PassiveIncome = 0.5,
			ValueCap = 150,
			Color = Color3.fromRGB(232, 222, 205),
			Accent = Color3.fromRGB(140, 105, 75),
			Material = "SmoothPlastic",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 15,
		},
		{
			Id = "Uncommon",
			Rank = 2,
			DisplayName = "Uncommon Egg",
			Look = "Soft green shell with leaf-vein patterns",
			Price = 50,
			BaseValue = 60,
			GrowPerSecond = 1.4,
			PassiveIncome = 0.9,
			ValueCap = 280,
			Color = Color3.fromRGB(150, 185, 140),
			Accent = Color3.fromRGB(70, 110, 65),
			Material = "SmoothPlastic",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 25,
		},
		{
			Id = "Rare",
			Rank = 3,
			DisplayName = "Rare Egg",
			Look = "Glossy blue shell with white sparkles",
			Price = 75,
			BaseValue = 95,
			GrowPerSecond = 2,
			PassiveIncome = 1.5,
			ValueCap = 475,
			Color = Color3.fromRGB(95, 150, 210),
			Accent = Color3.fromRGB(220, 235, 250),
			Material = "Glass",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 40,
		},
		{
			Id = "Epic",
			Rank = 4,
			DisplayName = "Epic Egg",
			Look = "Deep purple, swirling galaxy tint, faint aura",
			Price = 200,
			BaseValue = 260,
			GrowPerSecond = 4,
			PassiveIncome = 4,
			ValueCap = 1300,
			Color = Color3.fromRGB(110, 70, 160),
			Accent = Color3.fromRGB(160, 120, 210),
			Material = "SmoothPlastic",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 70,
		},
		{
			Id = "Legendary",
			Rank = 5,
			DisplayName = "Legendary Egg",
			Look = "Polished gold wrapped in slow golden flames",
			Price = 500,
			BaseValue = 700,
			GrowPerSecond = 8,
			PassiveIncome = 10,
			ValueCap = 3500,
			Color = Color3.fromRGB(220, 175, 70),
			Accent = Color3.fromRGB(255, 220, 140),
			Material = "Metal",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 120,
		},
		{
			Id = "Mythic",
			Rank = 6,
			DisplayName = "Mythic Egg",
			Look = "Hot-pink crystal shell, light leaking from the cracks",
			Price = 1200,
			BaseValue = 1800,
			GrowPerSecond = 15,
			PassiveIncome = 25,
			ValueCap = 9000,
			Color = Color3.fromRGB(210, 90, 140),
			Accent = Color3.fromRGB(255, 180, 210),
			Material = "Glass",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 200,
		},
		{
			Id = "Arcane",
			Rank = 7,
			DisplayName = "Arcane Egg",
			Look = "Indigo shell, glowing runes orbit it like tiny moons",
			Price = 3500,
			BaseValue = 4800,
			GrowPerSecond = 28,
			PassiveIncome = 45,
			ValueCap = 22000,
			Color = Color3.fromRGB(70, 60, 140),
			Accent = Color3.fromRGB(140, 160, 255),
			Material = "SmoothPlastic",
			ShopDirect = true,
			Glow = false,
			IndexBonus = 350,
		},
		{
			Id = "Infernal",
			Rank = 8,
			DisplayName = "Infernal Egg",
			Look = "Charred red-black shell, molten cracks, rising embers",
			Price = 0, -- not sold direct
			BaseValue = 12000,
			GrowPerSecond = 50,
			PassiveIncome = 80,
			ValueCap = 55000,
			Color = Color3.fromRGB(90, 30, 25),
			Accent = Color3.fromRGB(230, 110, 40),
			Material = "Slate",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 600,
		},
		{
			Id = "Celestial",
			Rank = 9,
			DisplayName = "Celestial Egg",
			Look = "Pale sky-blue shell, floating halo ring, drifting stars",
			Price = 0,
			BaseValue = 28000,
			GrowPerSecond = 90,
			PassiveIncome = 140,
			ValueCap = 130000,
			Color = Color3.fromRGB(175, 205, 230),
			Accent = Color3.fromRGB(255, 245, 210),
			Material = "Glass",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 900,
		},
		{
			Id = "Cosmic",
			Rank = 10,
			DisplayName = "Cosmic Egg",
			Look = "A tiny nebula inside a dark-navy shell, planets circling",
			Price = 0,
			BaseValue = 65000,
			GrowPerSecond = 160,
			PassiveIncome = 260,
			ValueCap = 300000,
			Color = Color3.fromRGB(25, 35, 70),
			Accent = Color3.fromRGB(140, 160, 220),
			Material = "SmoothPlastic",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 1400,
		},
		{
			Id = "Divine",
			Rank = 11,
			DisplayName = "Divine Egg",
			Look = "Radiant white-gold shell, light beams and a halo above",
			Price = 0,
			BaseValue = 150000, -- Golden Dragon tier
			GrowPerSecond = 280,
			PassiveIncome = 420,
			ValueCap = 700000,
			Color = Color3.fromRGB(245, 235, 210),
			Accent = Color3.fromRGB(255, 215, 120),
			Material = "Marble",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 2200,
		},
		{
			Id = "Glitched",
			Rank = 12,
			DisplayName = "Glitched Egg",
			Look = "Flickers cyan and magenta, stutters, appears in two places",
			Price = 0,
			BaseValue = 280000,
			GrowPerSecond = 420,
			PassiveIncome = 700,
			ValueCap = 1300000,
			Color = Color3.fromRGB(60, 220, 200),
			Accent = Color3.fromRGB(220, 60, 200),
			Material = "ForceField",
			ShopDirect = false,
			Glow = true,
			Flicker = true,
			IndexBonus = 3500,
		},
		{
			Id = "Eternal",
			Rank = 13,
			DisplayName = "Eternal Egg",
			Look = "Silver shell etched with clock gears that never stop",
			Price = 0,
			BaseValue = 520000,
			GrowPerSecond = 700,
			PassiveIncome = 1100,
			ValueCap = 2400000,
			Color = Color3.fromRGB(190, 195, 205),
			Accent = Color3.fromRGB(120, 130, 150),
			Material = "Metal",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 5000,
		},
		{
			Id = "Singularity",
			Rank = 14,
			DisplayName = "Singularity Egg",
			Look = "Pitch-black egg that bends light, ringed by a thin white glow",
			Price = 0,
			BaseValue = 950000,
			GrowPerSecond = 1100,
			PassiveIncome = 1800,
			ValueCap = 4500000,
			Color = Color3.fromRGB(12, 12, 16),
			Accent = Color3.fromRGB(230, 230, 240),
			Material = "SmoothPlastic",
			ShopDirect = false,
			Glow = true,
			IndexBonus = 8000,
		},
		{
			Id = "Secret",
			Rank = 15,
			DisplayName = "Secret Egg",
			Look = "Cycles through every rainbow color, prismatic sparkles",
			Price = 0,
			BaseValue = 1800000,
			GrowPerSecond = 2000,
			PassiveIncome = 3200,
			ValueCap = 9000000,
			Color = Color3.fromRGB(255, 140, 180),
			Accent = Color3.fromRGB(140, 220, 255),
			Material = "Glass",
			ShopDirect = false,
			Glow = true,
			CycleColors = true,
			IndexBonus = 15000,
		},
	},

	-- Four mystery eggs — EV tuned ~1.0–1.3× price
	MysteryEggs = {
		{
			Id = "Mystery",
			DisplayName = "Mystery Egg",
			Price = 100,
			Description = "Common → Legendary",
			Weights = {
				{ Id = "Common", Weight = 40 },
				{ Id = "Uncommon", Weight = 22 },
				{ Id = "Rare", Weight = 22 },
				{ Id = "Epic", Weight = 10 },
				{ Id = "Legendary", Weight = 6 },
			},
		},
		{
			Id = "ArcaneMystery",
			DisplayName = "Arcane Mystery Egg",
			Price = 2000,
			Description = "Epic → Celestial",
			Weights = {
				{ Id = "Epic", Weight = 35 },
				{ Id = "Legendary", Weight = 28 },
				{ Id = "Mythic", Weight = 18 },
				{ Id = "Arcane", Weight = 12 },
				{ Id = "Infernal", Weight = 5 },
				{ Id = "Celestial", Weight = 2 },
			},
		},
		{
			Id = "CosmicMystery",
			DisplayName = "Cosmic Mystery Egg",
			Price = 80000,
			Description = "Infernal → Eternal",
			Weights = {
				{ Id = "Infernal", Weight = 40 },
				{ Id = "Celestial", Weight = 28 },
				{ Id = "Cosmic", Weight = 18 },
				{ Id = "Divine", Weight = 9 },
				{ Id = "Glitched", Weight = 3.5 },
				{ Id = "Eternal", Weight = 1.5 },
			},
		},
		{
			Id = "OmegaMystery",
			DisplayName = "Omega Mystery Egg",
			Price = 750000,
			Description = "Divine → Secret",
			Weights = {
				{ Id = "Divine", Weight = 48 },
				{ Id = "Glitched", Weight = 30 },
				{ Id = "Eternal", Weight = 18.63 },
				{ Id = "Singularity", Weight = 2.8 },
				{ Id = "Secret", Weight = 0.57 },
			},
		},
	},

	-- Creator Hub stubs — paste real IDs when ready
	Passes = {
		{ Key = "Cash2x", DisplayName = "2x Cash", Robux = 399, Id = 0 },
		{ Key = "NestSlots", DisplayName = "+3 Nest Slots", Robux = 199, Id = 0 },
		{ Key = "FastSneakers", DisplayName = "Fast Sneakers", Robux = 99, Id = 0 },
	},
	Products = {
		{ Key = "LuckyHatch", DisplayName = "Lucky Hatch", Robux = 49, Id = 0, Effect = "Luck" },
		{ Key = "Cash5k", DisplayName = "$5,000 Cash", Robux = 49, Id = 0, Cash = 5000 },
		{ Key = "Cash75k", DisplayName = "$75,000 Cash", Robux = 299, Id = 0, Cash = 75000 },
		{ Key = "Cash1M", DisplayName = "$1,000,000 Cash", Robux = 1999, Id = 0, Cash = 1000000 },
		{ Key = "InstantMythic", DisplayName = "Instant Mythic Egg", Robux = 299, Id = 0, Rarity = "Mythic" },
		{ Key = "StarterPack", DisplayName = "Starter Pack", Robux = 149, Id = 0, Cash = 2500, Rarity = "Rare" },
	},

	DefenseUpgrades = {
		{
			Id = "WoodenLock",
			DisplayName = "Wooden Lock",
			Description = "Steal hold time +0.8s",
			MaxLevel = 3,
			BaseCost = 200,
			CostScale = 1.6,
			StealHoldBonusPerLevel = 0.8,
		},
		{
			Id = "LaserGrid",
			DisplayName = "Laser Grid",
			Description = "Slows thieves in your nest",
			MaxLevel = 3,
			BaseCost = 350,
			CostScale = 1.7,
			SlowPercentPerLevel = 0.15,
		},
		{
			Id = "GuardChicken",
			DisplayName = "Guard Chicken",
			Description = "Alerts you when thieves enter",
			MaxLevel = 1,
			BaseCost = 500,
			CostScale = 1,
		},
		{
			Id = "Capacity",
			DisplayName = "Nest Capacity",
			Description = "+1 egg slot per level",
			MaxLevel = 3,
			BaseCost = 400,
			CostScale = 1.8,
			SlotsPerLevel = 1,
		},
		{
			Id = "IncomeBoost",
			DisplayName = "Income Nest",
			Description = "+10% passive income per level",
			MaxLevel = 5,
			BaseCost = 300,
			CostScale = 1.55,
			IncomeBonusPerLevel = 0.1,
		},
	},
}

-- Fill Source strings (shop vs mystery) once at load
for _, r in GameInfo.Rarities do
	if r.ShopDirect then
		r.Source = "Egg Emporium shop"
	elseif r.Rank and r.Rank <= 9 then
		r.Source = "Arcane / Cosmic Mystery · Night Market · Events"
	elseif r.Rank and r.Rank <= 13 then
		r.Source = "Cosmic / Omega Mystery · Events"
	else
		r.Source = "Omega Mystery Egg · rare events"
	end
end

function GameInfo.GetRarity(id: string)
	for _, rarity in GameInfo.Rarities do
		if rarity.Id == id then
			return rarity
		end
	end
	-- Legacy aliases from older saves
	if id == "Void" then
		return GameInfo.GetRarity("Singularity")
	end
	return GameInfo.Rarities[1]
end

function GameInfo.GetMystery(id: string)
	for _, m in GameInfo.MysteryEggs do
		if m.Id == id then
			return m
		end
	end
	return nil
end

function GameInfo.ShopRarities()
	local out = {}
	for _, r in GameInfo.Rarities do
		if r.ShopDirect then
			table.insert(out, r)
		end
	end
	return out
end

function GameInfo.FormatCash(n: number): string
	n = math.floor(math.clamp(n or 0, 0, GameInfo.MaxCash))
	local s = tostring(n)
	local k
	while true do
		s, k = string.gsub(s, "^(-?%d+)(%d%d%d)", "%1,%2")
		if k == 0 then
			break
		end
	end
	return "$" .. s
end

function GameInfo.XPRequiredForLevel(level: number): number
	return math.floor(GameInfo.XPBaseToLevel * (GameInfo.XPLevelScale ^ math.max(0, level - 1)))
end

function GameInfo.RebirthCost(rebirths: number): number
	return math.floor(GameInfo.RebirthBaseCost * (GameInfo.RebirthCostScale ^ rebirths))
end

function GameInfo.MaxEggValue(rarityId: string, mutationMult: number): number
	local rarity = GameInfo.GetRarity(rarityId)
	local cap = rarity.ValueCap or (rarity.BaseValue * GameInfo.MaxGrowMultiplier)
	return math.floor(cap * (mutationMult or 1))
end

-- Lucky buff: Epic+ weights get a nudge (used by mystery rolls)
function GameInfo.RollMystery(mysteryId: string, luckBonus: number?, rng: Random?): string
	local pack = GameInfo.GetMystery(mysteryId)
	if not pack then
		return "Common"
	end
	local random = rng or Random.new()
	local luck = luckBonus or 0
	local total = 0
	local weights = {}
	for i, entry in pack.Weights do
		local r = GameInfo.GetRarity(entry.Id)
		local w = entry.Weight
		if luck > 0 and r.Rank and r.Rank >= 4 then
			w = w * (1 + luck * 0.55)
		end
		weights[i] = w
		total += w
	end
	local roll = random:NextNumber() * total
	local acc = 0
	for i, w in weights do
		acc += w
		if roll <= acc then
			return pack.Weights[i].Id
		end
	end
	return pack.Weights[1].Id
end

function GameInfo.MysteryOddsText(mysteryId: string): string
	local pack = GameInfo.GetMystery(mysteryId)
	if not pack then
		return ""
	end
	local total = 0
	for _, e in pack.Weights do
		total += e.Weight
	end
	local parts = {}
	for _, e in pack.Weights do
		table.insert(parts, string.format("%s %.1f%%", e.Id, (e.Weight / total) * 100))
	end
	return table.concat(parts, " · ")
end

function GameInfo.DefaultProfile()
	return {
		SchemaVersion = GameInfo.SchemaVersion,
		Cash = GameInfo.StartingCash,
		Stolen = 0,
		Level = 1,
		XP = 0,
		Rebirths = 0,
		Eggs = {},
		Creatures = {},
		Discovered = {},
		Achievements = {},
		Quests = { Daily = {}, Weekly = {}, Progress = {} },
		Daily = { LastClaimDay = 0, Streak = 0 },
		Upgrades = {},
		Settings = { SkipHatchAnim = false, Music = true, Sfx = true },
		TutorialDone = false,
		Title = "Egg Employee",
		Secrets = {},
		IndexClaimed = {},
		LuckUntil = 0,
		Stats = {
			Hatched = 0,
			Sold = 0,
			StolenSuccess = 0,
			Caught = 0,
			EventsJoined = 0,
			NightsSurvived = 0,
		},
	}
end

return GameInfo
