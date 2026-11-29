-- 60 collectible creatures — 4 per each of the 15 egg ranks.

local Creatures = {
	List = {
		-- 1 COMMON
		{ Id = "chirpy", Name = "Chirpy", Rarity = "Common", Description = "Peeps before thinking.", IncomeMult = 1.0, Color = Color3.fromRGB(240, 230, 200), Accent = Color3.fromRGB(180, 120, 70) },
		{ Id = "yolkie", Name = "Yolkie", Rarity = "Common", Description = "Soft center. Soft opinions.", IncomeMult = 1.05, Color = Color3.fromRGB(250, 220, 120), Accent = Color3.fromRGB(220, 160, 60) },
		{ Id = "pip", Name = "Pip", Rarity = "Common", Description = "Fits in a teacup. Refuses to.", IncomeMult = 1.0, Color = Color3.fromRGB(235, 225, 210), Accent = Color3.fromRGB(140, 100, 80) },
		{ Id = "nugget", Name = "Nugget", Rarity = "Common", Description = "Crispy reputation.", IncomeMult = 1.08, Color = Color3.fromRGB(210, 160, 90), Accent = Color3.fromRGB(160, 100, 50) },

		-- 2 UNCOMMON
		{ Id = "sprout", Name = "Sprout", Rarity = "Uncommon", Description = "Photosynthesis optional.", IncomeMult = 1.15, Color = Color3.fromRGB(140, 190, 120), Accent = Color3.fromRGB(80, 130, 70) },
		{ Id = "mosscap", Name = "Mosscap", Rarity = "Uncommon", Description = "Wears the forest as a hat.", IncomeMult = 1.18, Color = Color3.fromRGB(100, 140, 90), Accent = Color3.fromRGB(180, 200, 140) },
		{ Id = "clover", Name = "Clover", Rarity = "Uncommon", Description = "Four-leaf attitude.", IncomeMult = 1.2, Color = Color3.fromRGB(90, 170, 110), Accent = Color3.fromRGB(220, 240, 180) },
		{ Id = "fernling", Name = "Fernling", Rarity = "Uncommon", Description = "Unfurls when praised.", IncomeMult = 1.16, Color = Color3.fromRGB(120, 160, 100), Accent = Color3.fromRGB(60, 90, 55) },

		-- 3 RARE
		{ Id = "frostling", Name = "Frostling", Rarity = "Rare", Description = "Leaves tiny ice footprints.", IncomeMult = 1.3, Color = Color3.fromRGB(180, 220, 250), Accent = Color3.fromRGB(100, 170, 230) },
		{ Id = "zappy", Name = "Zappy", Rarity = "Rare", Description = "Static cling personality.", IncomeMult = 1.32, Color = Color3.fromRGB(100, 180, 240), Accent = Color3.fromRGB(255, 240, 120) },
		{ Id = "bubblebeak", Name = "Bubblebeak", Rarity = "Rare", Description = "Floats in its own soap opera.", IncomeMult = 1.28, Color = Color3.fromRGB(150, 210, 245), Accent = Color3.fromRGB(230, 180, 220) },
		{ Id = "coralbird", Name = "Coralbird", Rarity = "Rare", Description = "Reef royalty on lunch break.", IncomeMult = 1.35, Color = Color3.fromRGB(80, 160, 210), Accent = Color3.fromRGB(255, 160, 140) },

		-- 4 EPIC
		{ Id = "shadowhen", Name = "Shadowhen", Rarity = "Epic", Description = "Lays eggs made of dusk.", IncomeMult = 1.7, Color = Color3.fromRGB(50, 30, 70), Accent = Color3.fromRGB(140, 90, 200) },
		{ Id = "pyrochick", Name = "Pyrochick", Rarity = "Epic", Description = "Crow that fries toast.", IncomeMult = 1.75, Color = Color3.fromRGB(200, 80, 50), Accent = Color3.fromRGB(255, 160, 60) },
		{ Id = "crystalbird", Name = "Crystalbird", Rarity = "Epic", Description = "Refracts gossip.", IncomeMult = 1.8, Color = Color3.fromRGB(170, 130, 220), Accent = Color3.fromRGB(140, 220, 240) },
		{ Id = "thunderhen", Name = "Thunderhen", Rarity = "Epic", Description = "Weather report: loud.", IncomeMult = 1.85, Color = Color3.fromRGB(90, 80, 160), Accent = Color3.fromRGB(240, 230, 100) },

		-- 5 LEGENDARY
		{ Id = "stormwing", Name = "Stormwing", Rarity = "Legendary", Description = "Thunder follows politely.", IncomeMult = 2.3, Color = Color3.fromRGB(70, 90, 140), Accent = Color3.fromRGB(220, 200, 80) },
		{ Id = "solarwyrm", Name = "Solarwyrm", Rarity = "Legendary", Description = "Tiny sun with opinions.", IncomeMult = 2.4, Color = Color3.fromRGB(240, 160, 50), Accent = Color3.fromRGB(255, 230, 140) },
		{ Id = "moonpecker", Name = "Moonpecker", Rarity = "Legendary", Description = "Works the night shift.", IncomeMult = 2.5, Color = Color3.fromRGB(200, 210, 240), Accent = Color3.fromRGB(255, 230, 160) },
		{ Id = "goldtalon", Name = "Goldtalon", Rarity = "Legendary", Description = "Worth its weight in brunch.", IncomeMult = 2.6, Color = Color3.fromRGB(230, 185, 70), Accent = Color3.fromRGB(255, 240, 170) },

		-- 6 MYTHIC
		{ Id = "rosewing", Name = "Rosewing Phoenix", Rarity = "Mythic", Description = "Burns pink, rises louder.", IncomeMult = 3.2, Color = Color3.fromRGB(220, 80, 130), Accent = Color3.fromRGB(255, 180, 200) },
		{ Id = "prismcock", Name = "Prism Cockatrice", Rarity = "Mythic", Description = "Stare politely. Or don't.", IncomeMult = 3.4, Color = Color3.fromRGB(200, 100, 180), Accent = Color3.fromRGB(140, 220, 255) },
		{ Id = "crimsonrooster", Name = "Crimson Rooster", Rarity = "Mythic", Description = "Dawn arrives early when it crows.", IncomeMult = 3.5, Color = Color3.fromRGB(180, 40, 70), Accent = Color3.fromRGB(255, 120, 80) },
		{ Id = "eggzilla", Name = "Eggzilla", Rarity = "Mythic", Description = "City skyline is a suggestion.", IncomeMult = 3.7, Color = Color3.fromRGB(80, 140, 90), Accent = Color3.fromRGB(220, 200, 80) },

		-- 7 ARCANE
		{ Id = "sigilbird", Name = "Sigilbird", Rarity = "Arcane", Description = "Spells written in feathers.", IncomeMult = 4.0, Color = Color3.fromRGB(70, 60, 140), Accent = Color3.fromRGB(160, 180, 255) },
		{ Id = "runehen", Name = "Runehen", Rarity = "Arcane", Description = "Clucks in dead languages.", IncomeMult = 4.1, Color = Color3.fromRGB(90, 70, 160), Accent = Color3.fromRGB(200, 180, 255) },
		{ Id = "spellbeak", Name = "Spellbeak", Rarity = "Arcane", Description = "Miscasts breakfast.", IncomeMult = 4.2, Color = Color3.fromRGB(60, 50, 120), Accent = Color3.fromRGB(120, 200, 255) },
		{ Id = "archmagecluck", Name = "Archmage Cluck", Rarity = "Arcane", Description = "Staff optional. Attitude not.", IncomeMult = 4.4, Color = Color3.fromRGB(100, 80, 180), Accent = Color3.fromRGB(255, 210, 120) },

		-- 8 INFERNAL
		{ Id = "emberhen", Name = "Emberhen", Rarity = "Infernal", Description = "Nests in coal.", IncomeMult = 5.0, Color = Color3.fromRGB(120, 40, 30), Accent = Color3.fromRGB(240, 120, 40) },
		{ Id = "magmaw", Name = "Magmaw", Rarity = "Infernal", Description = "Breathes carefully indoors.", IncomeMult = 5.2, Color = Color3.fromRGB(80, 25, 20), Accent = Color3.fromRGB(255, 140, 50) },
		{ Id = "cinderbird", Name = "Cinderbird", Rarity = "Infernal", Description = "Ash trail included.", IncomeMult = 5.3, Color = Color3.fromRGB(100, 50, 40), Accent = Color3.fromRGB(220, 100, 50) },
		{ Id = "hellcluck", Name = "Hellcluck", Rarity = "Infernal", Description = "The rooster of bad decisions.", IncomeMult = 5.5, Color = Color3.fromRGB(60, 15, 15), Accent = Color3.fromRGB(255, 80, 40) },

		-- 9 CELESTIAL
		{ Id = "starling", Name = "Starling", Rarity = "Celestial", Description = "Constellation with manners.", IncomeMult = 6.0, Color = Color3.fromRGB(190, 210, 240), Accent = Color3.fromRGB(255, 245, 200) },
		{ Id = "halobird", Name = "Halobird", Rarity = "Celestial", Description = "Ring light optional.", IncomeMult = 6.2, Color = Color3.fromRGB(210, 225, 245), Accent = Color3.fromRGB(255, 230, 160) },
		{ Id = "skyroc", Name = "Skyroc", Rarity = "Celestial", Description = "Clouds make way.", IncomeMult = 6.4, Color = Color3.fromRGB(160, 195, 230), Accent = Color3.fromRGB(240, 240, 255) },
		{ Id = "angelwing", Name = "Angelwing", Rarity = "Celestial", Description = "Judges your nest softly.", IncomeMult = 6.6, Color = Color3.fromRGB(245, 240, 230), Accent = Color3.fromRGB(220, 200, 140) },

		-- 10 COSMIC
		{ Id = "nebulark", Name = "Nebulark", Rarity = "Cosmic", Description = "Carries weather systems.", IncomeMult = 7.2, Color = Color3.fromRGB(40, 50, 110), Accent = Color3.fromRGB(160, 140, 220) },
		{ Id = "voidpecker", Name = "Voidpecker", Rarity = "Cosmic", Description = "Pecks holes in silence.", IncomeMult = 7.4, Color = Color3.fromRGB(30, 25, 60), Accent = Color3.fromRGB(120, 100, 200) },
		{ Id = "planetchick", Name = "Planetchick", Rarity = "Cosmic", Description = "Orbit is a personality.", IncomeMult = 7.6, Color = Color3.fromRGB(50, 70, 130), Accent = Color3.fromRGB(100, 180, 220) },
		{ Id = "galaxygoose", Name = "Galaxy Goose", Rarity = "Cosmic", Description = "Honks across light-years.", IncomeMult = 7.8, Color = Color3.fromRGB(25, 35, 80), Accent = Color3.fromRGB(200, 160, 255) },

		-- 11 DIVINE
		{ Id = "seraphin", Name = "Seraphin", Rarity = "Divine", Description = "Six wings. Zero chill.", IncomeMult = 9.0, Color = Color3.fromRGB(250, 240, 220), Accent = Color3.fromRGB(255, 210, 120) },
		{ Id = "holyhen", Name = "Holyhen", Rarity = "Divine", Description = "Blesses the breakfast table.", IncomeMult = 9.2, Color = Color3.fromRGB(245, 235, 200), Accent = Color3.fromRGB(230, 190, 100) },
		{ Id = "radianroc", Name = "Radiant Roc", Rarity = "Divine", Description = "Casts daylight indoors.", IncomeMult = 9.5, Color = Color3.fromRGB(255, 245, 210), Accent = Color3.fromRGB(255, 220, 140) },
		{ Id = "goldenhalo", Name = "Goldenhalo", Rarity = "Divine", Description = "The ring never slips.", IncomeMult = 9.8, Color = Color3.fromRGB(240, 220, 160), Accent = Color3.fromRGB(255, 200, 80) },

		-- 12 GLITCHED
		{ Id = "glitchling", Name = "Glitchling", Rarity = "Glitched", Description = "Exists in two nests at once.", IncomeMult = 11.0, Color = Color3.fromRGB(60, 230, 210), Accent = Color3.fromRGB(230, 60, 200) },
		{ Id = "nullbird", Name = "NullBird", Rarity = "Glitched", Description = "Return type: bird?", IncomeMult = 11.2, Color = Color3.fromRGB(40, 40, 50), Accent = Color3.fromRGB(80, 255, 200) },
		{ Id = "pixelhen", Name = "Pixelhen", Rarity = "Glitched", Description = "Low-res legend.", IncomeMult = 11.5, Color = Color3.fromRGB(255, 80, 200), Accent = Color3.fromRGB(80, 255, 255) },
		{ Id = "error404", Name = "Error 404", Rarity = "Glitched", Description = "Creature not found. Still here.", IncomeMult = 12.0, Color = Color3.fromRGB(255, 60, 80), Accent = Color3.fromRGB(60, 255, 200) },

		-- 13 ETERNAL
		{ Id = "chronohen", Name = "Chronohen", Rarity = "Eternal", Description = "Late forever, somehow early.", IncomeMult = 13.0, Color = Color3.fromRGB(180, 185, 195), Accent = Color3.fromRGB(120, 130, 160) },
		{ Id = "timepecker", Name = "Timepecker", Rarity = "Eternal", Description = "Ticks louder than clocks.", IncomeMult = 13.3, Color = Color3.fromRGB(160, 165, 180), Accent = Color3.fromRGB(220, 200, 120) },
		{ Id = "ancientroc", Name = "Ancient Roc", Rarity = "Eternal", Description = "Remembers continents.", IncomeMult = 13.6, Color = Color3.fromRGB(140, 145, 155), Accent = Color3.fromRGB(200, 180, 120) },
		{ Id = "foreverbird", Name = "Foreverbird", Rarity = "Eternal", Description = "Song never ends. Playlist loops.", IncomeMult = 14.0, Color = Color3.fromRGB(200, 205, 215), Accent = Color3.fromRGB(100, 110, 140) },

		-- 14 SINGULARITY
		{ Id = "blackholechick", Name = "Blackhole Chick", Rarity = "Singularity", Description = "Snacks on light.", IncomeMult = 16.0, Color = Color3.fromRGB(15, 15, 20), Accent = Color3.fromRGB(220, 220, 240) },
		{ Id = "eventhorizon", Name = "Eventhorizon", Rarity = "Singularity", Description = "No take-backs past this line.", IncomeMult = 16.5, Color = Color3.fromRGB(10, 10, 14), Accent = Color3.fromRGB(180, 180, 200) },
		{ Id = "gravitywing", Name = "Gravitywing", Rarity = "Singularity", Description = "Flight is a suggestion.", IncomeMult = 17.0, Color = Color3.fromRGB(20, 18, 28), Accent = Color3.fromRGB(140, 140, 180) },
		{ Id = "darkstar", Name = "Dark Star", Rarity = "Singularity", Description = "Shines by not shining.", IncomeMult = 17.5, Color = Color3.fromRGB(8, 8, 12), Accent = Color3.fromRGB(255, 255, 255) },

		-- 15 SECRET
		{ Id = "auroraroc", Name = "Aurora Roc", Rarity = "Secret", Description = "Sky paints itself around it.", IncomeMult = 20.0, Color = Color3.fromRGB(120, 220, 200), Accent = Color3.fromRGB(255, 140, 200) },
		{ Id = "glitchgod", Name = "Glitch God", Rarity = "Secret", Description = "Debug mode: permanent.", IncomeMult = 21.0, Color = Color3.fromRGB(255, 80, 220), Accent = Color3.fromRGB(80, 255, 220) },
		{ Id = "eggstronaut", Name = "Eggstronaut", Rarity = "Secret", Description = "One small peep for birdkind.", IncomeMult = 22.0, Color = Color3.fromRGB(240, 240, 250), Accent = Color3.fromRGB(100, 160, 255) },
		{ Id = "yolkking", Name = "The Yolk King", Rarity = "Secret", Description = "Absolute monarchy of brunch.", IncomeMult = 25.0, Color = Color3.fromRGB(255, 210, 80), Accent = Color3.fromRGB(255, 120, 180) },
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
		-- Fallbacks for legacy rarity ids
		if rarity == "Void" then
			pool = Creatures.ByRarity("Singularity")
		end
	end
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
