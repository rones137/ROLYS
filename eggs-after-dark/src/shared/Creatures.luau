-- 30+ collectible creatures across rarities. Visual identity is used by CreatureFactory.

local Creatures = {
	List = {
		-- COMMON
		{ Id = "scrambled", Name = "Scrambled", Rarity = "Common", Description = "A messy little friend who smells like breakfast.", IncomeMult = 1.0, Category = "City", Color = Color3.fromRGB(240, 230, 200), Accent = Color3.fromRGB(255, 180, 80) },
		{ Id = "eggbert", Name = "Eggbert", Rarity = "Common", Description = "Polite. Punctual. Slightly round.", IncomeMult = 1.05, Category = "City", Color = Color3.fromRGB(250, 245, 220), Accent = Color3.fromRGB(80, 80, 90) },
		{ Id = "peep", Name = "Peep", Rarity = "Common", Description = "Says peep. Then says peep again.", IncomeMult = 1.0, Category = "City", Color = Color3.fromRGB(255, 220, 120), Accent = Color3.fromRGB(255, 140, 60) },
		{ Id = "shellby", Name = "Shellby", Rarity = "Common", Description = "Wears a cracked shell like a hoodie.", IncomeMult = 1.08, Category = "City", Color = Color3.fromRGB(230, 220, 210), Accent = Color3.fromRGB(180, 160, 140) },
		{ Id = "chicklet", Name = "Chicklet", Rarity = "Common", Description = "Tiny legs. Huge attitude.", IncomeMult = 1.02, Category = "City", Color = Color3.fromRGB(255, 235, 100), Accent = Color3.fromRGB(255, 100, 80) },
		{ Id = "noodle", Name = "Noodle", Rarity = "Common", Description = "Somehow both egg and pasta.", IncomeMult = 1.1, Category = "City", Color = Color3.fromRGB(255, 210, 160), Accent = Color3.fromRGB(200, 120, 80) },

		-- RARE
		{ Id = "bluebell", Name = "Bluebell", Rarity = "Rare", Description = "Rings softly when happy.", IncomeMult = 1.25, Category = "Sky", Color = Color3.fromRGB(120, 180, 255), Accent = Color3.fromRGB(220, 240, 255) },
		{ Id = "frostpeck", Name = "Frost Peck", Rarity = "Rare", Description = "Leaves tiny ice footprints.", IncomeMult = 1.3, Category = "Sky", Color = Color3.fromRGB(180, 230, 255), Accent = Color3.fromRGB(100, 180, 255) },
		{ Id = "bubblebird", Name = "Bubblebird", Rarity = "Rare", Description = "Floats in its own soap opera.", IncomeMult = 1.28, Category = "Sky", Color = Color3.fromRGB(160, 220, 255), Accent = Color3.fromRGB(255, 180, 220) },
		{ Id = "moonchick", Name = "Moon Chick", Rarity = "Rare", Description = "Glows at night only.", IncomeMult = 1.35, Category = "Sky", Color = Color3.fromRGB(200, 210, 255), Accent = Color3.fromRGB(255, 240, 160) },
		{ Id = "sparkwing", Name = "Sparkwing", Rarity = "Rare", Description = "Static cling personality.", IncomeMult = 1.32, Category = "Sky", Color = Color3.fromRGB(100, 200, 255), Accent = Color3.fromRGB(255, 255, 120) },
		{ Id = "duckbyte", Name = "Duckbyte", Rarity = "Rare", Description = "Quacks in binary.", IncomeMult = 1.4, Category = "Sky", Color = Color3.fromRGB(60, 160, 255), Accent = Color3.fromRGB(40, 255, 200) },

		-- EPIC
		{ Id = "plasmarooster", Name = "Plasma Rooster", Rarity = "Epic", Description = "Crow that fries toast.", IncomeMult = 1.7, Category = "Neon", Color = Color3.fromRGB(200, 80, 255), Accent = Color3.fromRGB(255, 80, 200) },
		{ Id = "neoncrow", Name = "Neon Crow", Rarity = "Epic", Description = "Steals shiny thoughts.", IncomeMult = 1.75, Category = "Neon", Color = Color3.fromRGB(40, 255, 200), Accent = Color3.fromRGB(180, 80, 255) },
		{ Id = "crystalchick", Name = "Crystal Chick", Rarity = "Epic", Description = "Refracts gossip.", IncomeMult = 1.8, Category = "Neon", Color = Color3.fromRGB(200, 160, 255), Accent = Color3.fromRGB(120, 255, 255) },
		{ Id = "thunderbeak", Name = "Thunder Beak", Rarity = "Epic", Description = "Weather report: loud.", IncomeMult = 1.85, Category = "Neon", Color = Color3.fromRGB(120, 100, 255), Accent = Color3.fromRGB(255, 255, 80) },
		{ Id = "cyberduck", Name = "Cyber Duck", Rarity = "Epic", Description = "Firmware update: quack 2.0.", IncomeMult = 1.9, Category = "Neon", Color = Color3.fromRGB(80, 180, 255), Accent = Color3.fromRGB(255, 60, 160) },
		{ Id = "shadowhen", Name = "Shadow Hen", Rarity = "Epic", Description = "Lays eggs made of dusk.", IncomeMult = 2.0, Category = "Neon", Color = Color3.fromRGB(50, 30, 70), Accent = Color3.fromRGB(160, 80, 255) },

		-- LEGENDARY
		{ Id = "goldenrooster", Name = "Golden Rooster", Rarity = "Legendary", Description = "Worth its weight in brunch.", IncomeMult = 2.4, Category = "Gold", Color = Color3.fromRGB(255, 200, 60), Accent = Color3.fromRGB(255, 240, 160) },
		{ Id = "phoenixpeck", Name = "Phoenix Peck", Rarity = "Legendary", Description = "Respawns mid-sentence.", IncomeMult = 2.5, Category = "Gold", Color = Color3.fromRGB(255, 120, 40), Accent = Color3.fromRGB(255, 220, 80) },
		{ Id = "dragonshell", Name = "Dragon Shell", Rarity = "Legendary", Description = "Tiny wings. Huge roar attempts.", IncomeMult = 2.6, Category = "Gold", Color = Color3.fromRGB(255, 90, 60), Accent = Color3.fromRGB(80, 255, 160) },
		{ Id = "starturkey", Name = "Star Turkey", Rarity = "Legendary", Description = "Constellation with gravy issues.", IncomeMult = 2.7, Category = "Gold", Color = Color3.fromRGB(255, 230, 140), Accent = Color3.fromRGB(120, 160, 255) },
		{ Id = "electricswan", Name = "Electric Swan", Rarity = "Legendary", Description = "Graceful. Also 12 volts.", IncomeMult = 2.8, Category = "Gold", Color = Color3.fromRGB(180, 220, 255), Accent = Color3.fromRGB(255, 255, 100) },

		-- MYTHIC
		{ Id = "voidphoenix", Name = "Void Phoenix", Rarity = "Mythic", Description = "Burned a hole in the night market.", IncomeMult = 3.5, Category = "Myth", Color = Color3.fromRGB(40, 10, 60), Accent = Color3.fromRGB(255, 60, 180) },
		{ Id = "cosmicdragon", Name = "Cosmic Dragon", Rarity = "Mythic", Description = "Sleeps on asteroids.", IncomeMult = 3.7, Category = "Myth", Color = Color3.fromRGB(60, 40, 120), Accent = Color3.fromRGB(120, 200, 255) },
		{ Id = "rainbowemperor", Name = "Rainbow Emperor", Rarity = "Mythic", Description = "Rules with glitter and fear.", IncomeMult = 3.9, Category = "Myth", Color = Color3.fromRGB(255, 120, 200), Accent = Color3.fromRGB(120, 255, 200) },
		{ Id = "timekeeperegg", Name = "Timekeeper Egg", Rarity = "Mythic", Description = "Late to every meeting, somehow early.", IncomeMult = 4.0, Category = "Myth", Color = Color3.fromRGB(100, 80, 160), Accent = Color3.fromRGB(255, 200, 80) },
		{ Id = "galaxyhen", Name = "Galaxy Hen", Rarity = "Mythic", Description = "Lays miniature nebulae.", IncomeMult = 4.2, Category = "Myth", Color = Color3.fromRGB(30, 20, 80), Accent = Color3.fromRGB(180, 120, 255) },

		-- SPECIAL
		{ Id = "glitchchick", Name = "Glitch Chick", Rarity = "Epic", Description = "Exists in two nests at once. Usually.", IncomeMult = 2.1, Category = "Special", Color = Color3.fromRGB(80, 255, 120), Accent = Color3.fromRGB(255, 60, 255) },
		{ Id = "hauntedege", Name = "Haunted Egg", Rarity = "Legendary", Description = "Boo. Also: peep.", IncomeMult = 2.9, Category = "Special", Color = Color3.fromRGB(180, 200, 180), Accent = Color3.fromRGB(100, 255, 140) },
		{ Id = "toxicchicken", Name = "Toxic Chicken", Rarity = "Rare", Description = "Do not lick.", IncomeMult = 1.45, Category = "Special", Color = Color3.fromRGB(120, 255, 80), Accent = Color3.fromRGB(80, 160, 40) },
		{ Id = "meteoregg", Name = "Meteor Egg", Rarity = "Legendary", Description = "Arrived hot. Stayed dramatic.", IncomeMult = 2.75, Category = "Special", Color = Color3.fromRGB(255, 100, 40), Accent = Color3.fromRGB(80, 40, 20) },
		{ Id = "secretduck", Name = "Secret Agent Duck", Rarity = "Mythic", Description = "The feathers are a disguise.", IncomeMult = 4.5, Category = "Special", Color = Color3.fromRGB(30, 30, 40), Accent = Color3.fromRGB(255, 200, 60) },
	},
}

function Creatures.Get(id: string)
	for _, c in Creatures.List do
		if c.Id == id then
			return c
		end
	end
	return nil
end

function Creatures.ByRarity(rarity: string): { any }
	local out = {}
	for _, c in Creatures.List do
		if c.Rarity == rarity then
			table.insert(out, c)
		end
	end
	return out
end

function Creatures.RollForRarity(rarity: string, rng: Random?): any
	local pool = Creatures.ByRarity(rarity)
	if #pool == 0 then
		pool = Creatures.ByRarity("Common")
	end
	local random = rng or Random.new()
	return pool[random:NextInteger(1, #pool)]
end

function Creatures.Count(): number
	return #Creatures.List
end

return Creatures
