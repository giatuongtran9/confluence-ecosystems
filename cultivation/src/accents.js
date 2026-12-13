// Accents: the one touch of its own that each ability built from the shared pieces (projectiles, blasts, fields,
// falling swords) carries on top of them, so that no two abilities look the same. [effect, where it plays]:
// 'target' where the ability lands, 'self' on you, 'hand' at your hand as it leaves, 'aim' down your aim.
// Chosen to suit the ability's elements and school, never the same effect twice in one root's set of abilities.
// The effects themselves are the acc_* methods in schoolfx.js.
export const ACCENTS = {
  // metal
  "Requip: Flying Blade": ['sparkShower', 'hand'],
  "Ten Thousand Swords Fall": ['glint', 'target'],
  // wood
  "Page of Healing Leaves": ['petals', 'hand'],
  "Page of Binding Thorns": ['vineCoil', 'aim'],
  "Spell of the Blooming World-Tree": ['leafSwirl', 'target'],
  "Grove of Renewal": ['pollen', 'self'],
  "Budding Curse": ['butterflies', 'self'],
  // water
  "Water Bullet": ['ripples', 'hand'],
  "Wave of the Rain Mage": ['splashCrown', 'aim'],
  "Storm Dragon's Waterspout": ['bubbles', 'target'],
  "Frost Nova": ['rainSheet', 'hand'],
  // fire
  "Third-Tier Fireball": ['emberRise', 'hand'],
  "Meteor Shower": ['magmaCracks', 'target'],
  // earth
  "Page of the Stone Bullet": ['debris', 'hand'],
  "Rock-Iron Body": ['dustColumn', 'self'],
  "Earthquake": ['cracks', 'aim'],
  // metal+earth
  "Iron Slayer's Shards": ['mirrorShards', 'hand'],
  "Golden Ward": ['bell', 'self'],
  "Fifth-Tier Iron Stakes": ['goldDust', 'aim'],
  "Bell-Toll Quake": ['sandSwirl', 'aim'],
  // metal+fire
  "Requip: Red-Hot Blade": ['ashFall', 'hand'],
  "Molten Shrapnel": ['smokeRing', 'hand'],
  "Forge Hammer": ['lanterns', 'target'],
  "Black Spark of the Forge": ['lensFlare', 'self'],
  // metal+water
  "Ice-Moulded Sword": ['mistBank', 'hand'],
  "Ring of Mirror-Ice Swords": ['sigilFloat', 'hand'],
  "Ninth-Tier Glacial Sword": ['softPillar', 'target'],
  "Icicle Sword Rain": ['starBurst', 'target'],
  "Mirror-Lake Ward": ['orbitRings', 'self'],
  // metal+wood
  "Page of Razor Leaves": ['lotus', 'hand'],
  "Moulded Bamboo Spears": ['thornBurst', 'aim'],
  "Whirlwind of Falling Blades": ['sparkShower', 'target'],
  "Bamboo Cage": ['glint', 'target'],
  // wood+earth
  "Cursed Seed Pod": ['pebbleHop', 'hand'],
  "Cursed Flower Snare": ['shadowTendrils', 'target'],
  "Page of the World Tree": ['runeRise', 'self'],
  "Root Quake": ['inkSplash', 'aim'],
  // wood+fire
  "Page of Burning Leaves": ['vineCoil', 'hand'],
  "Seeded Blast Mines": ['petals', 'target'],
  "Grove of Burning Treants": ['wisps', 'target'],
  "Burning Thorns": ['leafSwirl', 'hand'],
  // wood+water
  "Spell of Rain Seeds": ['pollen', 'hand'],
  "Healing Rain of the Rain Mage": ['butterflies', 'target'],
  "Page of the Green Tide": ['lotus', 'aim'],
  "Lotus Pond": ['thornBurst', 'self'],
  // water+earth
  "Spell of the Mud Ball": ['ripples', 'hand'],
  "Page of the Sucking Swamp": ['splashCrown', 'target'],
  "Seventh-Tier Mudslide": ['bubbles', 'aim'],
  "Quicksand Vortex": ['rainSheet', 'target'],
  // water+fire
  "Twin Spiral Orbs": ['steamPlume', 'hand'],
  "Steam Cannon": ['mistBank', 'hand'],
  "Boiling Rain": ['emberRise', 'target'],
  // fire+earth
  "Page of the Lava Stone": ['magmaCracks', 'target'],
  "Earth-Splitting Eruption": ['ashFall', 'target'],
  "Rite of the Fire Mountain": ['smokeRing', 'target'],
  "Molten Star": ['lanterns', 'target'],
  "Spat Lava Globs": ['lensFlare', 'target'],
  // metal+fire+earth
  "Slag Shot": ['mirrorShards', 'hand'],
  "Bellows Blast": ['bell', 'aim'],
  "Casting of Ten Thousand Blades": ['goldDust', 'target'],
  "Furnace Mountain": ['debris', 'target'],
  // metal+water+earth
  "Spring-Ice Pebbles": ['dustColumn', 'hand'],
  "Cold-Spring Geysers": ['cracks', 'target'],
  "Ice-Vein Mountain": ['sandSwirl', 'target'],
  "Spring of Blades": ['pebbleHop', 'target'],
  // metal+water+fire
  "Quench Needles": ['steamPlume', 'hand'],
  "Steam Veil": ['shadowTendrils', 'target'],
  "Thousand-Fold Tempering": ['starBurst', 'target'],
  "Armour-Breaking Lance": ['softPillar', 'hand'],
  // metal+wood+earth
  "Iron Seed Shot": ['orbitRings', 'self'],
  "Rootspike Rows": ['runeRise', 'aim'],
  "Iron Forest Rising": ['sigilFloat', 'target'],
  "Iron-Root Prison": ['inkSplash', 'aim'],
  // metal+wood+fire
  "Cinder Leaf-Blades": ['sparkShower', 'hand'],
  "Ring of Smouldering Swords": ['shockCone', 'self'],
  "Forest-Felling Pyre": ['glint', 'target'],
  "Burning Blade Storm": ['wisps', 'target'],
  "Flame Serpent": ['emberRise', 'target'],
  // metal+wood+water
  "Dew-Edge Darts": ['mirrorShards', 'hand'],
  "Misty Grove": ['bell', 'target'],
  "Ten-Mile Bamboo Sea": ['goldDust', 'target'],
  "Dew-Bamboo Sword Forest": ['petals', 'aim'],
  // wood+fire+earth
  "Ash-Bloom Seeds": ['vineCoil', 'hand'],
  "Kiln Wall": ['leafSwirl', 'target'],
  "Ash Into Forest": ['pollen', 'target'],
  "Ashen Rebirth": ['butterflies', 'target'],
  // wood+water+earth
  "Silt Seeds": ['lotus', 'hand'],
  "Reedbed Snare": ['thornBurst', 'target'],
  "Delta of Ten Thousand Roots": ['ripples', 'target'],
  "Drowned Forest": ['splashCrown', 'target'],
  "Page of the Reed Wall": ['bubbles', 'aim'],
  "Reed-Tossing Whirlwind": ['rainSheet', 'target'],
  // wood+water+fire
  "Sap-Fire Drops": ['steamPlume', 'hand'],
  "Monsoon Front": ['mistBank', 'target'],
  "Season of Fire and Flood": ['magmaCracks', 'target'],
  "Monsoon Blaze": ['ashFall', 'target'],
  // water+fire+earth
  "Mud-Steam Ball": ['smokeRing', 'hand'],
  "Scalding Faults": ['lanterns', 'target'],
  "Primeval Hot Spring": ['lensFlare', 'target'],
  "Boiling Mire Pit": ['debris', 'target'],
  // metal+water+fire+earth
  "Siege Bolt": ['dustColumn', 'hand'],
  "Molten Sea Rising": ['cracks', 'target'],
  "Descent of the White Tiger, Vermilion Bird and Black Tortoise": ['sandSwirl', 'target'],
  // metal+wood+fire+earth
  "Ember-Iron Pellets": ['pebbleHop', 'hand'],
  "Burning Iron Forest": ['softPillar', 'target'],
  "Descent of the Azure Dragon, White Tiger and Vermilion Bird": ['sigilFloat', 'target'],
  // metal+wood+water+earth
  "Shattering Frost Seed": ['shadowTendrils', 'hand'],
  "Great Glacier Garden": ['sparkShower', 'target'],
  "Descent of the Black Tortoise, Azure Dragon and White Tiger": ['glint', 'target'],
  "Page of the Four Walls": ['runeRise', 'target'],
  // metal+wood+water+fire
  "Twin Spirit Bolts": ['starBurst', 'hand'],
  "Storm Without a Centre": ['wisps', 'target'],
  "Descent of the Vermilion Bird, Black Tortoise, Azure Dragon and White Tiger": ['steamPlume', 'target'],
  // wood+water+fire+earth
  "Season Seeds": ['petals', 'hand'],
  "Primordial Flood": ['inkSplash', 'target'],
  "Descent of the Vermilion Bird, Black Tortoise and Azure Dragon": ['vineCoil', 'target'],
  // metal+wood+water+fire+earth
  "Five-Element Barrage": ['mirrorShards', 'hand'],
  "Rite of the Five-Element Wheel": ['bell', 'target'],
  // ice
  "Icicle Lance": ['frostCreep', 'hand'],
  "Moulded Ice Barricade": ['crystalRing', 'aim'],
  // wind
  "Heaven-Scouring Tempest": ['feathers', 'target'],
  "Thousand Winds": ['leafSwirl', 'target'],
  // thunder
  "Arc Bolt": ['staticArcs', 'hand'],
};
