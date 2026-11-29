-- Shared constants for Eggs After Dark.
-- Keep gameplay numbers here so server and client stay in sync.

local GameInfo = {
	Name = "Eggs After Dark",
	Version = "0.2.0",
	DayLengthSeconds = 90,
	NightLengthSeconds = 60,
	StartingCash = 150,
	MaxEggsPerPlot = 6,
	EggGrowInterval = 1,
	StealHoldSeconds = 1.2,
	BustTouchDistance = 6,
	PlotCount = 8,
	PlotRadius = 70,
	SpawnCashBonus = 0,

	Phases = {
		Day = "Day",
		Night = "Night",
	},

	-- Shop catalog + hatch weights (weights used if BuyRandom)
	Rarities = {
		{
			Id = "Common",
			DisplayName = "Common Egg",
			Price = 25,
			BaseValue = 30,
			GrowPerSecond = 1,
			Color = Color3.fromRGB(190, 190, 200),
			Weight = 50,
		},
		{
			Id = "Rare",
			DisplayName = "Rare Egg",
			Price = 75,
			BaseValue = 95,
			GrowPerSecond = 2,
			Color = Color3.fromRGB(80, 170, 255),
			Weight = 28,
		},
		{
			Id = "Epic",
			DisplayName = "Epic Egg",
			Price = 200,
			BaseValue = 260,
			GrowPerSecond = 4,
			Color = Color3.fromRGB(190, 90, 255),
			Weight = 14,
		},
		{
			Id = "Legendary",
			DisplayName = "Legendary Egg",
			Price = 500,
			BaseValue = 700,
			GrowPerSecond = 8,
			Color = Color3.fromRGB(255, 190, 60),
			Weight = 6,
		},
		{
			Id = "Mythic",
			DisplayName = "Mythic Egg",
			Price = 1200,
			BaseValue = 1800,
			GrowPerSecond = 15,
			Color = Color3.fromRGB(255, 70, 130),
			Weight = 2,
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

return GameInfo
