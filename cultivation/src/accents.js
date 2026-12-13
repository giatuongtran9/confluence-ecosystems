// Accents: the one touch of its own that each ability built from the shared pieces (projectiles, blasts, fields,
// falling swords) carries on top of them, so that no two abilities look the same. [effect, where it plays]:
// 'target' where the ability lands, 'self' on you, 'hand' at your hand as it leaves, 'aim' down your aim.
// Chosen to suit the ability's elements and school, never the same effect twice in one root's set of abilities.
// The effects themselves are the acc_* methods in schoolfx.js.
export const ACCENTS = {
  // metal
  "Requip: Flying Blade": ['sparkShower', 'hand'],
  "Ten Thousand Swords Fall": ['glint', 'target'],
  "Sword Wheel": ['mirrorShards', 'self'],
  // wood
  "Page of Healing Leaves": ['petals', 'hand'],
  "Page of Binding Thorns": ['vineCoil', 'aim'],
  "Spell of the Blooming World-Tree": ['leafSwirl', 'target'],
  "Grove of Renewal": ['pollen', 'self'],
  "Strangling Roots": ['butterflies', 'aim'],
  "Budding Curse": ['lotus', 'self'],
  // water
  "Water Bullet": ['ripples', 'hand'],
  "Wave of the Rain Mage": ['splashCrown', 'aim'],
  "Storm Dragon's Waterspout": ['bubbles', 'target'],
  "Maelstrom": ['rainSheet', 'target'],
  "Frost Nova": ['mistBank', 'hand'],
  // fire
  "Third-Tier Fireball": ['emberRise', 'hand'],
  "Fire Lotus": ['magmaCracks', 'target'],
  "Meteor Shower": ['ashFall', 'target'],
  // earth
  "Page of the Stone Bullet": ['debris', 'hand'],
  "Rock-Iron Body": ['dustColumn', 'self'],
  "Earthquake": ['cracks', 'aim'],
  "Sand Burial": ['sandSwirl', 'target'],
  // metal+earth
  "Iron Slayer's Shards": ['bell', 'hand'],
  "Golden Ward": ['goldDust', 'self'],
  "Fifth-Tier Iron Stakes": ['pebbleHop', 'aim'],
  "Iron Avalanche": ['runeRise', 'target'],
  "Bell-Toll Quake": ['shadowTendrils', 'aim'],
  // metal+fire
  "Requip: Red-Hot Blade": ['smokeRing', 'hand'],
  "Molten Shrapnel": ['lanterns', 'hand'],
  "Forge Hammer": ['lensFlare', 'target'],
  "Molten Wheels": ['orbitRings', 'self'],
  "Black Spark of the Forge": ['inkSplash', 'self'],
  // metal+water
  "Ice-Moulded Sword": ['starBurst', 'hand'],
  "Ring of Mirror-Ice Swords": ['sigilFloat', 'hand'],
  "Ninth-Tier Glacial Sword": ['softPillar', 'target'],
  "Icicle Sword Rain": ['sparkShower', 'target'],
  "Mirror-Lake Ward": ['glint', 'self'],
  "Water-Blade Sweep": ['wisps', 'hand'],
  // metal+wood
  "Page of Razor Leaves": ['thornBurst', 'hand'],
  "Moulded Bamboo Spears": ['mirrorShards', 'aim'],
  "Whirlwind of Falling Blades": ['bell', 'target'],
  "Leaf-Blade Whirl": ['goldDust', 'self'],
  "Bamboo Cage": ['petals', 'target'],
  // wood+earth
  "Cursed Seed Pod": ['vineCoil', 'hand'],
  "Cursed Flower Snare": ['leafSwirl', 'target'],
  "Page of the World Tree": ['pollen', 'self'],
  "Camphor Guardian": ['butterflies', 'target'],
  "Root Quake": ['lotus', 'aim'],
  // wood+fire
  "Page of Burning Leaves": ['thornBurst', 'hand'],
  "Seeded Blast Mines": ['emberRise', 'target'],
  "Grove of Burning Treants": ['magmaCracks', 'target'],
  "Burning Thorns": ['ashFall', 'hand'],
  "Prairie Fire": ['smokeRing', 'target'],
  // wood+water
  "Spell of Rain Seeds": ['ripples', 'hand'],
  "Healing Rain of the Rain Mage": ['splashCrown', 'target'],
  "Page of the Green Tide": ['bubbles', 'aim'],
  "Lotus Pond": ['rainSheet', 'self'],
  "Willow Lash": ['mistBank', 'aim'],
  // water+earth
  "Spell of the Mud Ball": ['debris', 'hand'],
  "Page of the Sucking Swamp": ['dustColumn', 'target'],
  "Seventh-Tier Mudslide": ['cracks', 'aim'],
  "Quicksand Vortex": ['sandSwirl', 'target'],
  "Mud Fists": ['pebbleHop', 'target'],
  // water+fire
  "Twin Spiral Orbs": ['steamPlume', 'hand'],
  "Boiling Geyser": ['lanterns', 'target'],
  "Steam Cannon": ['lensFlare', 'hand'],
  "Boiling Rain": ['sigilFloat', 'target'],
  // fire+earth
  "Page of the Lava Stone": ['runeRise', 'target'],
  "Earth-Splitting Eruption": ['shadowTendrils', 'target'],
  "Rite of the Fire Mountain": ['softPillar', 'target'],
  "Molten Star": ['starBurst', 'target'],
  "Lava Fissure": ['emberRise', 'target'],
  // metal+fire+earth
  "Slag Shot": ['sparkShower', 'hand'],
  "Bellows Blast": ['glint', 'aim'],
  "Casting of Ten Thousand Blades": ['inkSplash', 'target'],
  "Furnace Mountain": ['wisps', 'target'],
  "Boulder Toss": ['debris', 'target'],
  // metal+water+earth
  "Spring-Ice Pebbles": ['mirrorShards', 'hand'],
  "Cold-Spring Geysers": ['bell', 'target'],
  "Ice-Vein Mountain": ['goldDust', 'target'],
  "Spring of Blades": ['ripples', 'target'],
  "Ice Lance Volley": ['splashCrown', 'hand'],
  // metal+water+fire
  "Quench Needles": ['steamPlume', 'hand'],
  "Steam Veil": ['bubbles', 'target'],
  "Thousand-Fold Tempering": ['rainSheet', 'target'],
  "Quenching Strike": ['mistBank', 'target'],
  "Armour-Breaking Lance": ['starBurst', 'hand'],
  // metal+wood+earth
  "Iron Seed Shot": ['orbitRings', 'self'],
  "Rootspike Rows": ['petals', 'aim'],
  "Iron Forest Rising": ['vineCoil', 'target'],
  "Iron-Root Prison": ['leafSwirl', 'aim'],
  "Thorn Spiral": ['pollen', 'hand'],
  // metal+wood+fire
  "Cinder Leaf-Blades": ['butterflies', 'hand'],
  "Ring of Smouldering Swords": ['shockCone', 'self'],
  "Forest-Felling Pyre": ['lotus', 'target'],
  "Burning Blade Storm": ['thornBurst', 'target'],
  "Flame Serpent": ['magmaCracks', 'target'],
  "Thrice-Strengthened Blast Mines": ['ashFall', 'target'],
  // metal+wood+water
  "Dew-Edge Darts": ['sigilFloat', 'hand'],
  "Misty Grove": ['softPillar', 'target'],
  "Ten-Mile Bamboo Sea": ['sparkShower', 'target'],
  "Dew-Bamboo Sword Forest": ['runeRise', 'aim'],
  "Crescent Sword Qi": ['inkSplash', 'aim'],
  // wood+fire+earth
  "Ash-Bloom Seeds": ['smokeRing', 'hand'],
  "Kiln Wall": ['lanterns', 'target'],
  "Ash Into Forest": ['lensFlare', 'target'],
  "Ashen Rebirth": ['dustColumn', 'target'],
  "Seed Rain": ['petals', 'target'],
  // wood+water+earth
  "Silt Seeds": ['cracks', 'hand'],
  "Reedbed Snare": ['sandSwirl', 'target'],
  "Delta of Ten Thousand Roots": ['pebbleHop', 'target'],
  "Drowned Forest": ['vineCoil', 'target'],
  "Threefold Tide": ['shadowTendrils', 'aim'],
  "Page of the Reed Wall": ['leafSwirl', 'aim'],
  "Reed-Tossing Whirlwind": ['pollen', 'target'],
  // wood+water+fire
  "Sap-Fire Drops": ['steamPlume', 'hand'],
  "Monsoon Front": ['butterflies', 'target'],
  "Season of Fire and Flood": ['wisps', 'target'],
  "Monsoon Blaze": ['lotus', 'target'],
  "Phoenix Feathers": ['emberRise', 'self'],
  // water+fire+earth
  "Mud-Steam Ball": ['steamPlume', 'hand'],
  "Scalding Faults": ['ripples', 'target'],
  "Primeval Hot Spring": ['splashCrown', 'target'],
  "Boiling Mire Pit": ['bubbles', 'target'],
  "Stone Spire Row": ['debris', 'aim'],
  // metal+water+fire+earth
  "Siege Bolt": ['glint', 'hand'],
  "Forge-Sea Tide": ['mirrorShards', 'aim'],
  "Molten Sea Rising": ['bell', 'target'],
  "Descent of the White Tiger, Vermilion Bird and Black Tortoise": ['goldDust', 'target'],
  // metal+wood+fire+earth
  "Ember-Iron Pellets": ['thornBurst', 'hand'],
  "Pyre Rampart": ['orbitRings', 'self'],
  "Burning Iron Forest": ['magmaCracks', 'target'],
  "Descent of the Azure Dragon, White Tiger and Vermilion Bird": ['ashFall', 'target'],
  // metal+wood+water+earth
  "Shattering Frost Seed": ['rainSheet', 'hand'],
  "Cold Garden Cage": ['mistBank', 'target'],
  "Great Glacier Garden": ['dustColumn', 'target'],
  "Descent of the Black Tortoise, Azure Dragon and White Tiger": ['cracks', 'target'],
  "Page of the Four Walls": ['sandSwirl', 'target'],
  // metal+wood+water+fire
  "Twin Spirit Bolts": ['smokeRing', 'hand'],
  "Storm Step": ['orbitRings', 'self'],
  "Storm Without a Centre": ['lanterns', 'target'],
  "Descent of the Vermilion Bird, Black Tortoise, Azure Dragon and White Tiger": ['lensFlare', 'target'],
  // wood+water+fire+earth
  "Season Seeds": ['pebbleHop', 'hand'],
  "Spore Meadow": ['shadowTendrils', 'target'],
  "Primordial Flood": ['inkSplash', 'target'],
  "Descent of the Vermilion Bird, Black Tortoise and Azure Dragon": ['softPillar', 'target'],
  // metal+wood+water+fire+earth
  "Five-Element Barrage": ['sigilFloat', 'hand'],
  "Rite of the Five-Element Wheel": ['steamPlume', 'target'],
  "Page of the Five Weapons": ['runeRise', 'hand'],
  // ice
  "Icicle Lance": ['frostCreep', 'hand'],
  "Moulded Ice Barricade": ['crystalRing', 'aim'],
  "Moulded Thousand Lances": ['snowBurst', 'self'],
  // wind
  "Heaven-Scouring Tempest": ['feathers', 'target'],
  "Vacuum Blades": ['wisps', 'hand'],
  "Thousand Winds": ['starBurst', 'target'],
  // thunder
  "Arc Bolt": ['staticArcs', 'hand'],
};
