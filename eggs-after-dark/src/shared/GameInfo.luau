-- Central gameplay / economy / timing config for Eggs After Dark.
-- All tunable numbers live here (or sibling Shared catalogs). Never hardcode economy on the client.

local GameInfo = {
	Name = "Eggs After Dark",
	Version = "2.3.1",
	SchemaVersion = 1,

	-- Cycle (seconds)
	DayLengthSeconds = 120,
	NightLengthSeconds = 90,
	NightWarningSeconds = 10,

	-- Economy
	StartingCash = 150,
	MaxEggsPerPlot = 12,
	EggGrowInterval = 1,
	GrowOnlyDuringDay = true,
	MaxGrowMultiplier = 2.5, -- cap: BaseValue * this (mutation applied after)
	PassiveIncomeInterval = 2,
	SellPadMaxDistance = 9999, -- HUD sell always allowed
	ShopPadMaxDistance = 9999, -- HUD shop always allowed
	NestDepositDistance = 14,

	-- Steal / combat
	StealHoldSeconds = 1.2,
	StealCooldownSeconds = 1.5,
	CarryWalkSpeedMultiplier = 0.75,
	FryingPanStunSeconds = 2,
	FryingPanCooldownSeconds = 4,
	FryingPanRange = 8,
	EscapeStreakBonusCash = 25,

	-- Plots (positions defined in MapPlots — ring ~235 from plaza)
	PlotCount = 8,
	PlotRadius = 235,

	-- Data
	AutosaveSeconds = 60,
	DataStoreName = "EggsAfterDark_Player_v1",
	OrderedCashStore = "EggsAfterDark_Cash_v1",
	OrderedStolenStore = "EggsAfterDark_Stolen_v1",
	OrderedLevelStore = "EggsAfterDark_Level_v1",
	OrderedRebirthStore = "EggsAfterDark_Rebirth_v1",
	OrderedDiscoverStore = "EggsAfterDark_Discover_v1",

	-- XP
	XPPerHatch = 15,
	XPPerSteal = 25,
	XPPerDeposit = 20,
	XPPerQuest = 40,
	XPPerDiscover = 30,
	XPBaseToLevel = 100,
	XPLevelScale = 1.35,

	-- Rebirth
	RebirthBaseCost = 5000,
	RebirthCostScale = 1.75,
	RebirthIncomeBonus = 0.5, -- +50% per rebirth

	-- Lockdown
	LockdownDuration = 10,
	LockdownCooldown = 90,

	Phases = {
		Day = "Day",
		Night = "Night",
	},

	Theme = {
		Navy = Color3.fromRGB(12, 16, 40),
		Purple = Color3.fromRGB(70, 30, 110),
		Cyan = Color3.fromRGB(40, 220, 255),
		Magenta = Color3.fromRGB(255, 60, 180),
		Gold = Color3.fromRGB(255, 200, 70),
		Toxic = Color3.fromRGB(80, 255, 120),
		Orange = Color3.fromRGB(255, 140, 50),
	},

	-- Shop catalog (buy prices). Growth/sell use BaseValue + caps.
	Rarities = {
		{
			Id = "Common",
			DisplayName = "Common Egg",
			Price = 25,
			BaseValue = 30,
			GrowPerSecond = 0.35,
			PassiveIncome = 1,
			Color = Color3.fromRGB(220, 220, 230),
			Weight = 50,
		},
		{
			Id = "Rare",
			DisplayName = "Rare Egg",
			Price = 90,
			BaseValue = 100,
			GrowPerSecond = 0.55,
			PassiveIncome = 2,
			Color = Color3.fromRGB(80, 170, 255),
			Weight = 26,
		},
		{
			Id = "Epic",
			DisplayName = "Epic Egg",
			Price = 250,
			BaseValue = 280,
			GrowPerSecond = 0.8,
			PassiveIncome = 4,
			Color = Color3.fromRGB(180, 90, 255),
			Weight = 14,
		},
		{
			Id = "Legendary",
			DisplayName = "Legendary Egg",
			Price = 650,
			BaseValue = 720,
			GrowPerSecond = 1.1,
			PassiveIncome = 8,
			Color = Color3.fromRGB(255, 190, 60),
			Weight = 7,
		},
		{
			Id = "Mythic",
			DisplayName = "Mythic Egg",
			Price = 1600,
			BaseValue = 1900,
			GrowPerSecond = 1.5,
			PassiveIncome = 15,
			Color = Color3.fromRGB(255, 70, 130),
			Weight = 2.5,
		},
		{
			Id = "Cosmic",
			DisplayName = "Cosmic Egg",
			Price = 3500,
			BaseValue = 4000,
			GrowPerSecond = 2,
			PassiveIncome = 25,
			Color = Color3.fromRGB(120, 200, 255),
			Weight = 0.4,
		},
		{
			Id = "Void",
			DisplayName = "Void Egg",
			Price = 5000,
			BaseValue = 5500,
			GrowPerSecond = 2.2,
			PassiveIncome = 30,
			Color = Color3.fromRGB(40, 10, 60),
			Weight = 0.15,
		},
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

function GameInfo.GetRarity(id: string)
	for _, rarity in GameInfo.Rarities do
		if rarity.Id == id then
			return rarity
		end
	end
	return GameInfo.Rarities[1]
end

function GameInfo.XPRequiredForLevel(level: number): number
	return math.floor(GameInfo.XPBaseToLevel * (GameInfo.XPLevelScale ^ math.max(0, level - 1)))
end

function GameInfo.RebirthCost(rebirths: number): number
	return math.floor(GameInfo.RebirthBaseCost * (GameInfo.RebirthCostScale ^ rebirths))
end

function GameInfo.MaxEggValue(rarityId: string, mutationMult: number): number
	local rarity = GameInfo.GetRarity(rarityId)
	return math.floor(rarity.BaseValue * GameInfo.MaxGrowMultiplier * (mutationMult or 1))
end

function GameInfo.DefaultProfile()
	return {
		SchemaVersion = GameInfo.SchemaVersion,
		Cash = GameInfo.StartingCash,
		Stolen = 0,
		Level = 1,
		XP = 0,
		Rebirths = 0,
		Eggs = {}, -- { rarity, value, mutation, slot, id }
		Creatures = {}, -- discovered creature ids -> { mutation, count }
		Discovered = {}, -- creatureId -> true
		Achievements = {},
		Quests = { Daily = {}, Weekly = {}, Progress = {} },
		Daily = { LastClaimDay = 0, Streak = 0 },
		Upgrades = {},
		Settings = { SkipHatchAnim = false, Music = true, Sfx = true },
		TutorialDone = false,
		Title = "Egg Employee",
		Secrets = {},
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
