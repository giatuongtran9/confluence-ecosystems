# Confluence · The Ninefold Crossing

[**Play the game on GitHub Pages**](https://giatuongtran9.github.io/confluence-ecosystems/)

A browser-based roguelite auto-battler: nine genres, a branching 16-stage map, and a 3×3 formation that defends a 16-tile loop.

## Run locally

Requires Node.js 22 or later. The UI is ES modules bundled by [Vite](https://vite.dev); there is no backend.

```sh
npm install
npm run dev       # dev server with reload at http://localhost:5173
npm run build     # production build in dist/ (Vite bundle + a copy of assets/)
npm run preview   # serve dist/
```

## Spirit Root Trial (Three.js)

A second, separate game lives in `cultivation/`: a third-person cultivation sandbox built with [Three.js](https://threejs.org), set in a mountain-sect valley you can break apart. In development it runs at http://localhost:5173/cultivation/, and the build publishes it to `dist/cultivation/`.

- Awaken **one to five spirit roots** (金 Metal, 木 Wood, 水 Water, 火 Fire, 土 Earth): all 31 combinations are playable, and so are the three rare **variant roots** described below.
- Every root has three techniques: **left click** (primary), **right click** (secondary) and **Q** (ultimate), and each is held:
  - **Left click gathers.** Tap for a quick shot, or hold and qi gathers into an orb in your hand, with motes of your phases circling it and the ground's grass, earth, water or embers drawn up to it. Let go to loose it, up to ×2.5 damage and almost twice the size.
  - **Right click** goes three ways, read from what the technique does: fields on the ground (rain, swamp, root snares, the formation arrays, the geyser, lava) are **steered** with your aim while you hold, joined to your hand by a thread of qi and kept alive as long as your qi lasts (up to 6s more); dashes, shields and guardians go off at once; the rest gather like left click.
  - **Q charges.** Formation circles gather in the sky over the target, one per stage, with a column of light reaching down; at full charge, held a moment longer, it goes off by itself, for up to ×1.6 damage and a wider reach.
- **Every skill is its own.** Across the 34 roots there are 242 skills (102 techniques on LMB, RMB and Q, and 140 spells), and none of them appears for two roots: no shared templates, and no spell in two books.
- **The full list** of all 242 abilities, root by root, with the school and anime each one draws on, is in [`cultivation/ABILITIES.md`](cultivation/ABILITIES.md) (generated from the code).
- **Variant roots (异灵根): 冰 Ice, 风 Wind, 雷 Thunder.** A variant root is a single, pure root that has left the five phases: ice grew out of water, wind out of wood, thunder out of fire. It cannot be mixed with any other root, so it never reacts, but it carries potency ×1.5, a mark and a passive of its own, three techniques and a book of five spells, each spell from a different school. They are on the last row of the root list, and about one Fate Test in thirty draws one.

  | Root | Mark | Passive | LMB · RMB · Q | Spellbook (E F C X Z) |
  |---|---|---|---|---|
  | 冰 Ice, *Winter Immortal* | **Frostbitten**: slowed by half | **Absolute Cold**: frozen beasts take 40% more damage, and freezes last half again as long | Icicle Lance (lances of clear six-sided ice that burst into crystal) · Moulded Ice Barricade (a wall of ice crystals that freezes what it bursts up under) · Eternal Winter Descends (a glacier grows outward in rings under falling snow, everything freezes, then the glacier shatters) | Breath of the Frozen Calm · Dome of Ice Mirrors · Page of the Ice Coffin · Glacier Fang · Rite of the Frozen Hour |
  | 风 Wind, *Wind Wanderer* | **Buffeted**: slowed, and knocked twice as far | **Riding the Wind**: you move 30% faster, and knockback flies half again as far | Wind Blade (crescents of cut air through four beasts) · Riding the Gale (ride a gust; the air behind you bursts out to both sides) · Heaven-Scouring Tempest (a dust tornado that strips roofs and lifts halls, steered for 8s) | Sky Slayer's Roar · Page of the Spirit Storm · Spinning Wind Star · Rite of the Cyclone Wall · Thousand Winds |
  | 雷 Thunder, *Thunder Tribulation Lord* | **Charged**: a thunder hit on it arcs to the next beast | **Tribulation Body**: arcs leap to two more beasts, and stunned beasts take 25% more damage | Arc Bolt (a ball of lightning that leaps between beasts) · Thunder God's Step (strike ten paces as lightning; a bolt falls where you land) · Nine Heavens Tribulation (storm clouds mass, eight bolts fall among the beasts and the ninth leaves a crater) | Thunder Slayer's Roar · Crackling Hand Thrust · Rite of the Thunder Dragon · Storm of Spears · Charge and Discharge |
- **Realistic effects.** Fire, frost, lightning and wind are drawn as the things they are rather than as glowing shapes:
  - **Light on the valley.** Lightning, fire and frost blasts lend one of a small pool of point lights (always in the scene, so nothing recompiles), and it falls off fast: a bolt lights the hills violet-white for an instant, a fireball lights the grass orange round it.
  - **Marks on the ground.** Fire leaves scorched, streaked earth, frost leaves feathered hoar frost and mud leaves dark wet ground, fading over ten seconds or so.
  - **Real ice.** Frost blasts, the ice wall, the glacier and the coffins grow clusters of six-sided, needle-tipped crystals of clear physical ice (transmission, refraction, clearcoat, faceted) that rise out of the ground, stand, and shatter into splinters and cold mist.
  - **Lightning** is a crooked, forking channel (midpoint displacement) with a white-hot core, a violet glow round it and a wide faint haze, striking two or three times in a breath and leaving smoke and scorched ground. Storm clouds of dark smoke mass and flicker from inside before the tribulation falls.
  - **Wind** is pale streaks of moving air running down the aim with dust and torn grass carried along the ground; the tornado is a funnel of noisy, streaming dust with a skirt of dust at its foot.
  - **Lights that ride.** Fireballs, lava, embers, molten swords and ball lightning carry a light with them, so the grass under a shot glows as it passes.
  - **Water leaves the ground wet** and dark where it strikes, and blasts push out a soft ring of air rather than a neon hoop.
  - Smoke, mist and dust in the school effects now go through the smoke system (drawn over the scene) instead of being added as light, so dark smoke is visible.
- **Every root has its own spellbook** on **E, F, C and X** (and **Z** for the five-phase root): spells cast at once through a circle at your hand.
  - 55 come from the old libraries: each heavenly root keeps two spells of its phase, each dual root the two spells of its pair, each triple its signature spell and one phase spell, and each quad the Descent of its guardians. The other 70 are written for one root each.
  - Every spell, and every triple and quad technique, belongs to one of **seven schools** and is one **form** of that school, shown on the root screen (for example *Curse Arts · Attraction*). No book has two spells of the same school. Each school grew from the many kinds of magic in one story, retold in qi, formations and the five phases. Names, characters and looks are our own, not taken from any of them:

    | School | Forms in the game | Grew from |
    |---|---|---|
    | 法师道 **Mage's Way** | piercing rays from rows of circles; layered wards that burst when broken; fields of flowers; a binding gaze that holds everything you look at; hellfire; whirlwinds; weather; arrows of light falling from the sky; mirror doubles of you | *Frieren* |
    | 公会术 **Guild Magic** | slayer roars and wings; requip (armour and swords changed in a flash); moulding shapes out of ice, mud and steel; beast-soul take-over; heavenly bodies (seven iron stars in the Dipper, your body as a comet); star-keys that call spirits through gates; words written in the air that become what they say; water prisons; a light that strikes every foe and spares you | *Fairy Tail* |
    | 魔典页 **Grimoire Pages** | a page holds a creation: a giant stone hand, magma spears, a reed wall, a siege ballista, a host of trees; a blade that severs qi; trap runes; sealing chains and walls; a wind spirit | *Black Clover* |
    | 魔王术 **Monster Lord's Arts** | the magic cast in that world, not the slime itself: a hundred water lenses focusing sunlight into needles of light; black lightning that forks; a dome of black flame; water blades; webs of steel thread; shadow steps from beast to beast; storm dragons; gravity; poison breath; disintegration; swallowing | *That Time I Got Reincarnated as a Slime* |
    | 位阶 **Tiered Rites** | a heart crushed from afar; space itself cut; time halted; servants and guardians summoned; thrice-strengthened blast mines; walls of stakes; black holes; meteors; super-tier rites across the sky | *Overlord* |
    | 忍道 **Ninja Way** | one technique in every root's book, 34 in all, each its own: a storm of shuriken; a living forest of trunks; a water dragon; a great breath of fire; a wave of desert sand that closes like a fist; a dome of ice mirrors; a spinning wind star; a hand of crackling lightning; iron sand; exploding-tag kunai; hidden in the mist; a whirlwind kick; a thousand wooden hands; scattered fire blossoms; water doubles and shadow doubles; a mud dragon; steam armour; spat lava; exploding clay birds; a hexagonal crystal prison; the spiralling sphere; a forest of ivory spikes; a burning wire snare; five water sharks; a summoned mountain salamander; a great waterfall; a storm of paper butterflies; melting mist; a peacock of burning fists; a four-post sealing wall; a marked-kunai flash; nature-energy kata; the beast's black orb | *Naruto* |
    | 咒法 **Curse Arts** | many different sealed realms, each with its own rule (an open shrine of endless cuts, a realm of planted blades, an endless shore of spirit fish, the inside of a volcano, a flower garden, an iron court that sentences the toughest beast, a boundless void that stuns all inside); a point that pulls, a point that pushes, and the violet mass where the two are forced together; dismantling cuts and a flame arrow; the black spark that hits two and a half times as hard; echoing fists; shadow hounds and a shadow flood beast; cursed buds; the seven-three weak-point strike; nail resonance; a clap that swaps you with a beast | *Jujutsu Kaisen* |

  - **Each school looks like its own magic**, not the same effect in another colour. A spell from a school is cast with that school's own signature in place of the cultivation circle, and the signature techniques have effects of their own (`cultivation/src/schoolfx.js`, reached by spells through `api.vfx`):

    | School | How it casts | Its own effects |
    |---|---|---|
    | Mage's Way | three hair-thin circles of white-gold open in a row down your aim | an exact circle at every point a ray is fired from; wards of hexagon panels that follow you; a great circle in the sky for falling light; a hanging dewdrop that splits the light; mirror panes your doubles step out of; light gathering on you before it fills everything |
    | Guild Magic | one bold, fast-turning circle of runes at the hand and another under the feet, with sparks | gold star-gates spirits step through; written words of light (BURN, DROWN, GROW) that fly to their beast; the Dipper drawn in stars before they fall; wings of flame; rings of a roar; a column of light for a change of armour; the shape of a beast's soul round you; a comet's head of flame; a sphere of water closed round a beast |
    | Grimoire Pages | an open grimoire floats at your shoulder and turns its pages, with a trefoil rune at the hand | pages that fly to where their creation appears; trefoil trap runes; a giant stone hand that comes down on the target; a ballista built at your side; red-hot sealing chains; a black greatsword swept through a half-circle; a fist of light and its echo |
    | Monster Lord's Arts | no circle: darkness wells up from the ground and spirals up your body | jagged black lightning with a violet glow that forks from beast to beast; a dome of black flame; glass lenses of water hanging in the sky; a web of steel thread; clouds of spores and numbing mist; dark rings of gravity falling again and again on cracking ground; a mouth of stone teeth that snaps shut; a storm dragon coiled round its storm; shadow pools to step out of; a sphere of five-coloured light |
    | Tiered Rites | rings of a rite stacked one over another round you, turning against each other (four for the higher tiers) | rites drawn across the sky over the target; a heart that beats over the toughest beast and is crushed |
    | Ninja Way | no circle: the hands meet in a seal, chakra rises round you like heat off a road, and a sealing formula is burnt into the ground under your feet; techniques that call doubles or a summoning go off in a burst of white smoke | every technique has its own effect: steel shuriken and kunai that spin and flutter their paper tags; trunks of bark that grow and coil; a dragon of water and a wall of falling water; a breath of flame that cools to soot; ice mirrors; a sphere of chakra that grinds into a beast and bursts; ivory spikes in rings; clay birds that flap; water sharks that rise out of the ground; a salamander as big as a hall that lands in smoke and breathes fire; paper butterflies; violet barrier walls; doubles that are you, in smoke or in water; a black orb ringed with five colours |
    | Curse Arts | a flickering blue-black aura licking up your body like cold fire, black sparks at the hand | every realm is a dome with its own inside: a shrine in a red dome full of flashing cuts, a dark void full of stars, a seashore with sand, sea and sun, the inside of a volcano, a garden of glowing flowers, a gold court of pillars over a judge's floor, still water with blades standing in it; a blue point that space falls into, a red point that bursts, both drifting together into violet that gouges a trench; a seam of white that opens into black where space is cut; the black spark's red lightning round a black heart |

    Triple and quad techniques on RMB and Q open their school's signature too.
  - For example, Fire's book: Great Fire Breath, Meteor Shower, Dome of Black Flame, Rite of the Inner Furnace. Water and Fire: Steam Cannon, Boiling Rain, Page of the Geysers, Hundred Water Lenses. The five-phase root: Rain of a Thousand Light Arrows, Beast's Black Orb, Five-Phase Disintegration, Five Star Gates, Realm of the Boundless Void.
- **Magic circles.** Gathering, charging and the great techniques draw a magic circle that sweeps itself in with light, in the style of the circles of the mage anime: an outer band of runes, ticks and eight sigil-rings, and an inner star of your elements around their sigils (the alchemists' triangles for fire, water, earth and wind; a sword-cross for metal, a branching tree for wood, a six-armed flake for ice, a forked bolt for thunder). Each layer turns against the other.
  - While you gather, the circle opens in front of your hand and widens and spins faster as it fills. When you let go, it flares and two or three more open one after another along the technique's path.
  - Dashes, shields and guardians open a circle on the ground under you. Fields are laid down by a circle drawn under them, which follows them while you steer.
  - Charging Q stacks circles in the sky and widens one at your feet.
  - Every great technique lays a great circle over the valley where it falls: 11 to 26 metres across, with another in the sky for the falling sun and for Chaos.
- **Great techniques reshape the valley.** Each heavenly root's Q, and the five-phase root's, works at the scale of the whole valley rather than one fight:
  - **Metal, World-Severing Cleave** (*Curse Arts*, after *Jujutsu Kaisen*): a seam of white opens, and a blade of light seventy metres long falls along your aim and cuts a trench through the ground; walls, halls and trees it crosses are split in two along the line.
  - **Wood, Spell of the Blooming World-Tree** (*Mage's Way*, after *Frieren*'s flower-field spell): a thirty-metre world tree bursts from the ground, heaving the earth into root ridges, sending out vines that bind, making the meadow bloom, and healing and shielding you; it sinks back after 22 seconds.
  - **Water, Storm Dragon's Waterspout** (*Monster Lord's Arts*, after *Slime*'s storm dragon): a waterspout follows your aim for eight seconds, tearing up to 260 pieces of buildings loose and carrying them round and up, then flings them all outward.
  - **Fire, Super-Tier: Falling Sun** (*Tiered Rites*, after *Overlord*): a rite is drawn across the sky and a small sun forms high over the target and falls, leaving a deep crater, a burning field, lava and a column of smoke.
  - **Earth, Gravity Lift: Floating Hill** (*Monster Lord's Arts*, gravity magic): gravity turns over and the ground under the target, and everything standing on it, is torn out as a mesa, lifted into the sky and thrown to wherever you aim, where it lands as a hill.
  - **Five-element, Gluttonous Devouring of the Valley** (*Monster Lord's Arts*, after *Slime*'s gluttony): a maw opens, the sky dims, five cracks of the five phases split the ground, everything within 36 metres is lifted into a vortex and drawn into a core, which then bursts.
  - They always land at least 13 to 26 metres out, so a tree or wall in your line of aim does not bring them down on you.
- **Secret Arts, keys 1 to 7.** Seven techniques every root can use, coloured by your elements, one from each school and so one from each anime:
  - **1 · Hundred-Circle Barrage** (*Mage's Way*, *Frieren*): nine circles open in a fan behind you and each fires a piercing ray at your aim, one after another.
  - **2 · Slayer's Breath** (*Guild Magic*, *Fairy Tail*): for two seconds you roar a torrent of your first phase along your aim and steer it as you look: fire, a water jet, a gale of blades, spores or sand. It stops at whatever it meets.
  - **3 · Grimoire of Chained Runes** (*Grimoire Pages*, *Black Clover*): your grimoire opens at your shoulder; twelve rune pages fly out, stick to beasts (or the ground round the target) and go off in a chain.
  - **4 · Glutton's Maw** (*Monster Lord's Arts*, *Slime*): a black orb of hunger ringed with teeth draws in rubble, trees, roofs and beasts ahead of you for two seconds, shrinking everything into its mouth, then spits all of it out where you aim.
  - **5 · Super-Tier: Ninefold Judgement** (*Tiered Rites*, *Overlord*): storm cloud and three great rites gather over the target and the sky darkens; nine bolts of judgement fall on the beasts beneath, then a pillar of light.
  - **6 · Realm of My Own** (*Curse Arts*, *Jujutsu Kaisen*): a dome of your own realm seals the ground 18 metres round you for ten seconds. Inside, its sky turns the colour of your phases, beasts are slowed, and each second every one of them is struck and marked with all your phases at once, while you recover qi and health.
  - **7 · Army of Shadow Doubles** (*Ninja Way*, *Naruto*): your hands meet, the field round you fills with smoke, and twelve doubles of you step out of it. Each runs down one of the nearest beasts, hits it three times with a blow of one of your phases, and vanishes in smoke.
- Controls: mouse to look, WASD to move, **Space** to jump (twice for a double jump), **Shift** to dash, **E F C X** (and **Z**) for your spells, **1 to 7** for the Secret Arts, **V** for first person, **R** to mend the valley (everything broken flies back and the ground smooths, like the destruction played backwards), **G** to cycle graphics quality (High, Medium, Low; it also steps down on its own if the frame rate drops), **Tab** or **Esc** for the root screen.
- **The valley is destructible.** Halls, the pagoda, the gate, houses, walls, lanterns and trees are built from pieces that break off, topple when what holds them up is gone, and fly as rubble that hurts beasts. Big blasts leave craters.
- **The valley reacts to the elements.** Fire sets the grass alight, and the blaze spreads and chars timber. Water puts it out and frosts the grass. Wood grows burnt ground back and makes the meadow bloom. Burning grass hurts you unless Fire is one of your roots.
- **Every technique is anime magic now.** The single and dual roots' own techniques, which used to be plain cultivation arts, each belong to a school and name its anime on the root screen, like everything else: Metal is a *Knight of a Hundred Blades* who requips swords; Fire is a *Flame Slayer* with a third-tier Fireball; Wood is a *Mage of the Flower Field*; Water a *Rain Mage*; Earth a *Lord of the Floating Hills*. All 242 abilities and the seven Secret Arts have a school.
- **No two abilities look the same.** 119 abilities have effects built just for them (34 of them the Ninja Way's); each of the other 123, which were made from the shared blasts, beams and zones, adds a touch of its own on top: one of 42 small effects, such as falling petals, a vine coiling up, butterflies, rain sheets, a crown of splash, embers rising, cracks of magma, a smoke ring, sky lanterns, a ringing bronze bell, mirror shards, rising rubble, a column of dust, frost creeping over the ground, drifting feathers, static arcs, a soft pillar of light, shadow tendrils or rising runes. Each fits the ability's phases and school, plays where it lands, at the caster or along the aim, and never repeats inside a root. A touch can turn up again in other roots, at most four times in all, but always next to different effects, so no two of the 242 look alike. The touches are listed in `cultivation/src/accents.js`, made by `cultivation/tools/assign-accents.mjs`, and a test checks that every ability's look is unique.
- **Heavenly roots** (one phase) and **dual roots** have hand-built kits. Generating pairs (相生) restore qi on reactions; overcoming pairs (相克) hit harder. **Triple and quad roots** each have three techniques of their own, drawn from the seven schools: Burning Blade throws Cinder Leaf-Blades, rings itself with Smouldering Swords and fells a forest with Forest-Felling Pyre; Steel and Steam alternates Quench Needles, lays a Steam Veil and calls down the Thousand-Fold Tempering; the Four Symbols without the Yellow Dragon fire Twin Spirit Bolts, take the Marked-Kunai Flash and raise the Storm Without a Centre. The five-phase root keeps Primordial Chaos.
- Hits leave an element **mark**. A hit of another phase on a marked enemy sets off one of ten **reactions** (Wildfire, Magma, Ore Vein, Frost Edge, Bloom, Steam Burst, Felling, Uproot, Mudslide, Molten). Every pair of phases reacts in exactly one direction, so multi-root kits react with themselves.
- Fewer roots are purer: potency runs from ×1.5 (heavenly) down to ×0.9 (five-phase).
- **Realistic rendering, all procedural.** Stone, plaster, lacquer, wood, tile, bamboo, rock, soil and sand are generated at load into one texture array and mapped tri-planar with relief. Roofs are curved hip roofs with upturned corners; pines, broadleaf trees, maples and bamboo use leaf and needle cards that sway in the wind; the meadow is a field of curved grass blades. A sky with sun and clouds lights the scene through image-based lighting, under soft shadows, bloom, fog and a ring of distant snow-capped ranges.
- **Realistic effects.**
  - Particles are drawn from a procedural atlas: flame tongues white-hot at the root, billowing smoke, sparks and soft glows.
  - Dust, ash, mud and smoke use ordinary blending, so they darken the scene instead of glowing. Every blast rolls a ring of dust (or mist, around water and ice) along the ground, and fire leaves smoke climbing.
  - Fireballs, lava bombs, meteors and the falling sun are wrapped in turbulent flame that streams back along their flight.
  - Flying swords are polished steel with a qi-lit edge; water bolts are glossy water, ice shards faceted ice, and leaves real leaves.
  - **Heat haze.** Air over large flames shimmers, and the front of a big blast is a ring of bent air racing outward, drawn by a refraction pass between the scene and the bloom.
  - **Flames cool as they rise**: white-yellow at the root, deepening to orange and dull red as they age, flickering, and leaving warm smoke behind when a big fire dies down. Big fire blasts roll up as a fireball of swelling flame.
  - **Sparks are streaks** stretched along their motion, falling under gravity and bouncing once off the ground with lost speed.
  - **Smoke is lit by the sun** on one side and glows warm from beneath over fire; smoke and particles fade where they meet the ground instead of cutting off in a hard line.
  - **The camera sees like a camera.** A lens pass after the bloom adds light shafts from the sun (bright sky and cloud near the sun streak outward, and trees, roofs and smoke in front of it cut shadows into the streaks, even with the sun just above the frame), eye adaptation (two running averages of the frame's brightness are kept on the GPU, and a sudden flash such as lightning or a great blast dims everything else for a moment before the eye opens up again; a steady scene keeps its tuned exposure), a grade with cool shadows and warm light, a soft vignette, a little colour split toward the corners, and fine film grain.
  - **Beasts wear what happened to them.** Fire chars the hide in black patches whose cracks glow and pulse while it burns, with flames licking up the body and smoke rising off it; frost builds white rime on the faces turned to the sky and a pale glaze elsewhere, and cold mist falls off it; water darkens the hide, makes it glossy, runs down it in streaks and drips off it (a burning wet beast steams, and melting frost leaves it wet); mud cakes the legs; a charged beast crackles. A hide dries in a few seconds and char fades slowly. A blow only brightens the hide a little instead of flashing it white.
  - **Beasts die as bodies.** Instead of vanishing in a burst of violet, a beast topples away from you, hits the ground in a thud of dust, lies a few seconds (smouldering if it was burning) and sinks into the earth; a frozen beast shatters into ice and cold mist.
  - **Blasts are made of matter, not coloured light.** A blast throws what its phases are: sparks off metal, splinters and torn leaves off wood, a crown of water drops with a column of spray and rolling mist, dark clods of earth, flames and embers, splinters of ice, torn grass on the wind, sparks of lightning. Solid bits are drawn with ordinary blending so a dark clod is dark. Fire leaves embers drifting up and settling as they cool, and the biggest blasts raise a column of smoke that spreads into a rolling cap, lit from below while it burns.
  - **Heat haze is held in check**: a frame takes only so many new hot spots, and the bend is soft-limited, so a field of burning beasts shimmers instead of tearing the picture.
  - **Heavy dry blasts throw debris** (twelve stones of uneven shape that tumble, trail dust, kick up a puff where they land, skip and sink) as well as dust; the strike swords are steel great swords with a gold guard and only a thin glow at the edge, and the meteor's flame shell is thin enough to see the rock inside it.
  - **Ability effects are matter and light, not neon.**
    - **Blast fronts** are no longer glowing hoops. Each one bends the air and rolls a ring of dust out along the ground, and its leading edge shows only as a faint pale band.
    - **Impact flashes** are a lamp lit for an instant, so the ground and the beasts round the hit are lit by it.
    - **Beams** have a thin white-hot core in a soft column that thins with height and shimmers. They bend the air with heat, light the ground and spit molten specks where they strike.
    - **Fields are drawn as the ground they make**: scorched (and lit by their own flames) under fire, a crust glowing through under lava, dark wet ground under rain and mud, frost under ice, moss under vines. Only formation arrays are still circles of glyphs, and their standing stones are stone.
    - **Each field throws up its own stuff.** Rain falls in streaks and splashes, mud bubbles and spatters, whirlpools fling spray, leaf storms tear real leaves about, steam rises, and frost mist creeps.
    - **Waves** push a front of water spray, mud, flame, dust and grit, ice splinters or sparks.
    - **Hits spatter** what the technique is made of (sparks, a splash, a lick of flame, grit, splinters, ice glints) instead of a coloured burst.
    - **Steel, stone, ice, wood and paper fly without a trail of light**, and energy orbs are soft volumetric glows with a white heart instead of flat coloured balls.
    - **Dashes** tear up dust and stream air past you, and **blinks** go in a rush of displaced dust.
    - **Wards** are a clear shell lit only at the rim, with their element playing over them (grit carried round, water running down, flames at the foot).
    - **Beasts spit globs** of wet, dripping acid.
  - **Glows are soft and light the world.**
    - Balls, rods, cones and rings of light thin out toward their edges, as light in air does, and their hearts run toward white instead of ending in a hard coloured edge. This covers the schools' bespoke techniques, the Secret Arts' beams and bolts, the gathering orb and the sky-charge column.
    - A bright ball of light is also a lamp: while it lasts it lights the ground and the beasts round it in its own colour.
    - Flourishes, guards, parries and clashes throw streaking sparks instead of coloured blobs.
    - A double jump kicks up dust, and beasts arrive in a puff of dust instead of a violet burst.
  - **Air does not glow; big things are made of real stuff.**
    - A roar of wind and a pushed blast of air show as a ripple of bent light running down the aim, with streaks and torn grass, instead of glowing white rings.
    - A fireball as tall as a house rolls with black soot torn open by the fire burning through it, and is drawn the size it hits instead of swelling to fill the screen.
    - The summoned salamander is one smooth animal, bent in an S, with stout splayed legs and wet, mottled black-and-orange skin. It lands half side-on, breathes, turns its head and lights the field when it breathes fire.
    - The five-phase sphere is a lens of bent air with a faint rim. Dust and motes of the five colours are dragged spiralling into it, instead of a white dome ringed with neon.
  - **Fire and smoke are simulated, and the camera is a camera.**
    - Flames and smoke puffs are played from flipbooks baked by a small 2D fluid simulation (`tools/bake_flipbooks.py`: buoyancy, vorticity confinement, cooling), so a flame licks and curls and a puff of smoke billows and tears apart instead of being a soft round sprite.
    - Depth of field blurs the far valley and anything right in front of the lens; fast turns and fast-moving things smear with motion blur (measured against the camera before its shake, so a shaking camera does not blur the whole frame).
    - The last glowing rings and coloured sparks are gone: rings that showed a pulse of force are now a ripple of bent air, gold hoops are metal, and spark colours are the colours hot metal and burning embers really are.
  - **A darker valley, and effects that keep their colour.**
    - The valley is lit a little lower: less exposure and sky light, a dimmer hemisphere and sun, a darker and slightly thicker haze, a firmer contrast round mid-grey and a deeper vignette. Fire and lightning stand out against it more.
    - **Fast things leave streaks** (`Ribbons` in `cultivation/src/vfx.js`). A ribbon follows each shot through the air, turned to face the camera, widest at the head and thinning and fading toward the tail, and what is left of it fades where it lies when the shot is gone. Fire, lightning and qi streak as light (a fireball trails fire and a column of smoke, a flying sword a thin line of qi in the air it cuts). Spray, dust and smoke streak as matter (a water bullet trails water and spray, a stone trails dust). Leaves and seeds trail a wavering green line. Falling meteors trail fire and a long column of smoke, and falling great swords cut a line through the air. Streaks fade out near the lens so they never lay a sheet across the view.
    - **Basic shots are drawn bolder than life** so they read across the valley: small shots are half again as big, carry a soft glow of their element (water blue, leaf green, qi gold, ice pale blue, lightning violet; not stones, tools or beasts, which read by their shape), leave a heavier streak, and burst a little of their stuff at the hand as they leave it. The glow shrinks away close to the lens so a shot passing the camera never fills the screen.
    - **The flying blade and the leaves** get more still. A thrown sword has both edges lit with qi and a glint at its point, a bright streak behind it, and fading afterimages of the blade, as the eye keeps a copy of a blade that fast. A leaf is a real leaf shape with a raised, glowing midrib; it flutters as it flies, with two smaller leaves swirling round it and flecks of green and motes of light shed behind. The flame spirit's burning leaves do the same in orange.
    - **Hits land harder.** Each hit throws a moment of light on what is round it and a bigger spray of its own stuff: twice the sparks off steel, a crown of water drops, clods and a puff of dust off stone, a flurry of leaves, ice chips, arcs of lightning crackling off the body.
    - Smoke puffs from the simulated flipbook fade out before the edge of their frame, so they are soft billows instead of squared-off brown tufts, and fire only glows through the dense body of the smoke. Smoke right at the lens thins out instead of becoming a white wall.
    - Effects no longer wash out to white. The meteor's falling flame shell is a thin orange layer over the glowing rock, and a fireball's heart is orange-gold. Shafts of light are a coloured column round a thin hot thread. A blast's shock dome is a faint bend of the air. The meteor's impact is its fireball and soot, not a white column. Falling great swords are grey forged steel with hairline edges of qi, and no trail of light. Lightning is a white thread in a violet halo. Frost breath is a thin blue-grey mist with glittering ice. The thunder dragon is a violet coil with arcs crackling along it.
    - **No more white sheets and blowouts.** A water wave rolls out as a standing wall of green-blue water with a ragged foaming crest instead of a pale ring. Water soaks the grass dark rather than frosting it white; only ice leaves hoar frost, and that is a grey-blue rime that keeps the ground's grain. Casting circles of pale roots (wind, metal, frost) are dimmed by their own brightness and wide ground circles dimmer still, so they no longer bloom into a disc of light. The world-severing cut opens a few paces ahead of you, so you no longer look down seventy metres of light; its falling blade is solid and the screen flash is soft. The waterspout is grey-green spray, not columns of light, and the chaos burst no longer whites out the screen.
    - **Beasts react to hits.** A struck beast flinches (a quick squash and recoil, bigger for heavy blows) and its hide flushes in the colour of what hit it, weaker for pale colours so wind and frost never bleach it white.
    - **The flame charge is a comet.** Charging with fire pours flame back off your body with a tail of fire behind you, lights the ground orange as you pass, and leaves smoke rolling up in your wake.
    - **Effects pass, held to a close look** (`cultivation/src/vfx.js`, `combat.js`, `actors.js`, `schoolfx.js`):
      - *A hit lights the outline, not the whole beast.* The flush of colour from a blow now sits on the silhouette, brightest at the edges and faint face-on, so a struck beast keeps its shading and hide instead of turning flat pink, blue or green.
      - *Explosions billow.* The fireball's blast is lumpier and thins into wisps at its edge, its smoke is grey and lets a little light through, and it is lit by the valley's real sun; it reads as fire and smoke rather than a glowing boulder.
      - *Nothing flies through the lens.* A shot that comes within its own length of the camera is not drawn (its trail still is); swords leave with the hilt at the hand, so a long blade no longer reaches back past your shoulder; the fading copy a fast sword leaves is now only a glint along its edge, not a flat slab.
      - *Water looks like water.* Bullets and sharks of water are clear in the middle and reflect the sky toward their edges (no glow of their own, no halo), instead of a pale blue balloon.
      - *Light in columns, not prisms.* The light of a change of armour and the soft pillars rise as round, shimmering beams that fade up their length, not six-sided frosted blocks; the dark that wells up round a beast-school caster is thin vapour, not black blobs.
    - **The other elements, held to the same look** (`cultivation/src/great.js`, `combat.js`, `vfx.js`, `world.js`):
      - *The Floating Hill shows its roots.* The torn-out underside is rock in crags and buttresses, cracked and lit from below by the sunlit valley, with roots hanging from the soil under its rim and swinging as it flies; it no longer reads as a black cone.
      - *Vines that curl.* The World-Tree's vines rise as dark, tapering, curling tendrils with hooked thorns instead of bright green cones.
      - *Frost follows the ground.* The frost that ice leaves on the land is broken up by the ground's own grain and takes its texture as pale rime, so it no longer ends in hard-edged triangles of flat grey.
      - *A blade you can see.* The Wind Blade bends the light along its edge, draws thin lines of moving air from its tips, and tears up dust and cut grass beneath it as it passes low.
    - **Thunder, and light that does not bleach** (`cultivation/src/vfx.js`, `combat.js`, `actors.js`, `schoolfx.js`):
      - *Arc Bolt is arcs.* The ball of lightning is a small white-hot heart in a thin violet skin with five arcs crawling over it, instead of a soft glow that bloomed into a white blot.
      - *A blow glows as hard as it lands.* The flush on a struck beast scales with the blow: a burn's tick or a graze barely warms the hide, so a beast standing in fire no longer turns peach and a charged beast flickers only faintly violet.
      - *Lamps stand in the flame, not at its foot.* Lights carried by fires sit in the body of the flame and every effect light is paler than its glow, so nothing lights a beast's legs from inches away; lightning lights the scene near-white and briefly.
      - *Nothing grows across your view.* Crystals and glaciers leave the line between the camera and you clear, so Eternal Winter no longer fills the screen with ice; its frost lies thinner, showing the ground's grain.
    - **The whole frame, not just the techniques** (`cultivation/src/realism.js`, `world.js`, `shapes.js`):
      - *Air with height.* The haze lies low in the valley and thins with altitude, so a mountain's foot sinks into it while its crest stands clear; distant ranges turn bluer than near ones, the haze glows warm toward the sun, and the first few tens of metres stay clear.
      - *Dust in the light.* Fine dust and pollen drift round you, nearly invisible in shade and glinting when you look toward the sun.
      - *A filmic grade.* Shade leans a little cool but never teal, sunlight warm, colour fuller in the mid-tones, a firmer roll from shade to light; colour fringing at the frame's edge is a quarter of what it was.
      - *No phantom shadows.* Ambient occlusion only counts solid surfaces, so see-through decals and glows no longer darken the ground in hard squares.
      - *Living ground.* The meadow is half again as dense, with short undergrowth between the tall blades and patches lusher or drier; the photo-scanned nasturtiums are their real mid-green instead of black blots (their scan's colour map is nearly black and is lifted to life).
      - *Trees and halls.* Broadleaf crowns are built from leafy clumps with sky between them rather than one ball; hall walls are warm lime plaster over a timber skirting course.
      - *Real mountains* (`world.js`, `buildMountains`). The ring of ranges round the valley is rebuilt as one sculpted massif: grassy foothills rise to forested spurs, then to bare rock and snow-capped peaks a kilometre out. Ridges branch and bend instead of running in rows, since the shape is ridged fractal noise on a warped domain, and detail is never finer than the mesh can carry, so slopes never step into contour lines. The surface is painted by what the ground would be: forest below a ragged treeline and off the sheerest faces, scree and bare rock on steep ground and crests, snow above a snowline that climbs higher on exposed ridges and lower in sheltered gullies. The foothills and lower spurs carry stands of spruce, thirty thousand spires of three tiers each, every tier shaded at its skirt by the one above, banded darker under each whorl of branches and glowing at the edges when you look toward the sun, swaying on the same wind as the valley's trees while gusts roll across the slopes as broad waves of leaning, paler canopy, in stands broken by clearings and thinning on the crests, placed from the same forest map that paints the forest floor beneath them, so near slopes read as forest rather than a green wash; slope detail holds out to a few hundred metres instead of fading flat. Gullies hold shade, ridges catch the light, and the haze turns each range bluer the farther it is. The camera's far blur is gentler too, so the peaks stay crisp behind the fight.
- **Not every technique is damage: buffs, debuffs and crowd control** (`cultivation/src/status.js`). Each shows on the body it is on, as a body would show it, never as an icon or a coloured glow. Your own buffs are also listed above your health bar with their time left; a beast's are named as they land.

  | On you | What it does | How it looks | From |
  | --- | --- | --- | --- |
  | Haste | faster on your feet; dash recovers sooner | wind streams off you as you run, your feet kick up dust, the air shimmers behind you | Riding the Gale, Thunder God's Step, Rite of the Inner Furnace, Peacock of Burning Fists |
  | Stone Skin | takes almost half less damage | plates of rock grow over chest, shoulders and hips, and crumble to grit when it ends | Rock-Iron Body |
  | Might | deals more damage | the skin flushes, the air round you bends with heat, steam rolls off your shoulders | Rite of the Whetted Will, Rite of the Inner Furnace, Peacock of Burning Fists |
  | Renewal | heals every second | warm vapour and pollen-fine motes drift up off you | Grove of Renewal |
  | Focus | qi flows twice as fast; techniques recover half again as fast | slow visible breaths; gravel lifts off the ground round your feet | Nature-Energy Kata |
  | Veiled | beasts lose you beyond a few paces and wander | you fade to a shimmer in the air | Hidden in the Mist |

  | On a beast | What it does | How it looks | From |
  | --- | --- | --- | --- |
  | Weakened | deals less damage, moves slower | the hide goes grey; it slumps, sweats and breathes hard | Gaze of the Old Oak, Water Prison, Numbing Mist Breath, Breath of the Frozen Calm |
  | Exposed | takes a third more damage | the hide splits along raw red cracks and bleeds | Page of Crumbling Hide, Armour-Breaking Lance, Seven-Three Strike |
  | Poisoned | loses health every second | sickly yellow-green blotches with dark veins, a sour reek, bile dripping from the mouth | Smouldering Spore Breath |
  | Blinded | wanders; most attacks miss | grit caked round the eyes, a haze of dust at the head, a shaking head | Sky Slayer's Roar, Steam Veil, Smouldering Spore Breath, Hidden in the Mist |
  | Terrified | runs from you and will not fight | pale, trembling, sweating, panting | Thunder Slayer's Roar |
  | Asleep | does nothing until struck | sags and tilts, breathing slow clouds | Pollen of the Long Sleep |
  | Sealed | cannot spit; the rival cannot cast | a paper talisman pasted on its brow, fluttering | Page of the Tempering Chains, Iron-Root Prison, Four-Post Sealing Wall |
  | Airborne | helpless until it lands, then stunned a moment | thrown up in an arc, tumbling, landing in a thud of dust | Earthquake, Reed-Tossing Whirlwind, Bellows Blast |
  | Rooted, Stunned, Frozen, Slowed | as before | rooted beasts now have vines wound up their legs; stunned ones sway | many |

  - Four spells are now pure buffs or debuffs: **Rite of the Whetted Will** (metal), **Pollen of the Long Sleep** (wood), **Page of Crumbling Hide** (earth) and **Rite of the Inner Furnace** (fire).
  - The rival in a duel takes every debuff too: asleep or airborne it cannot move, sealed or terrified it casts nothing, blinded its bolts go wide, weakened it hits softer. It shakes off sleep and fear in half the time a beast does.
- **Sculpted creatures** (`tools/sculpt_creatures.py`, `assets/cultivation/creatures/`). The wolves, toads, ogres and the summoned salamander are sculpted as signed-distance fields, the way a sculptor blocks out a body: ribcage, haunches, shoulders, skull, muzzle, ears, warts and glands as rounded solids blended together, eye sockets and the line of the mouth carved out, a little noise for a coat or lumpy skin. The field is meshed with marching cubes, smoothed, painted (dark backs, pale bellies, blotches) and baked to GLB, one part per moving limb so the old rigs still walk them.
  - Summoned spirits and doubles are robed figures standing in a curl of mist that turn to the beast they strike and raise a hand as they cast, instead of a glowing cone under a halo.
- Three modes:
  - **Wander the Valley:** a sandbox with practice dummies.
  - **Beast Tide:** endless waves.
  - **1v1 Cultivator Duel:** best of three against a rival cultivator with a spirit root of its own, picked or random.
    - The rival keeps its distance, strafes, dashes out of danger, guards with its qi and channels telegraphed spells.
    - You have **Shift** dash, **V** qi guard (tap it for a perfect parry) and **T** lock-on.
    - Nobody can be hurt during the countdown or between rounds.
- The valley also carries photoscanned props (stone lanterns, lichen and sandstone boulders, ground plants), PBR ground and building textures, and an HDR sky. They live in `assets/cultivation/`.

![The sect valley: gate, main hall, pagoda and the ranges beyond](cultivation/screenshots/valley.png)

| A charged Fire meteor falls on the sect gate | Water freezes the field as the gate breaks apart |
| --- | --- |
| ![Fire meteor falling on the gate](cultivation/screenshots/destruction.png) | ![Frost whirlpool among falling roof pieces](cultivation/screenshots/frost.png) |

| Hold left click: qi gathers in the hand | Hold right click: steer the swamp | Hold Q: circles gather in the sky |
| --- | --- | --- |
| ![A fireball gathering in the cultivator's hand](cultivation/screenshots/gather.png) | ![A thread of qi leading a swamp across the field](cultivation/screenshots/steer.png) | ![Formation circles stacked over the target with a column of light](cultivation/screenshots/charge.png) |

| Metal: the sword qi's trench through the gate | Earth: the gate lifted on a torn-out mesa | Water: the waterspout tears the gate apart |
| --- | --- | --- |
| ![A long trench cut along the path through the broken gate](cultivation/screenshots/great-cleave.jpg) | ![A mesa of rock with the gate on top hanging in the sky](cultivation/screenshots/great-uplift.jpg) | ![A tall waterspout carrying pieces of the gate](cultivation/screenshots/great-spout.jpg) |

| Gathering through a circle at the hand | Loosed: more circles open along the path | Charging Q: circles in the sky and at your feet |
| --- | --- | --- |
| ![A Water and Wood circle in front of the cultivator's hand](cultivation/screenshots/circle-gather.jpg) | ![A stack of circles thrown along the shot](cultivation/screenshots/circle-loose.jpg) | ![Stacked sky circles over the target and a wide circle on the ground](cultivation/screenshots/circle-charge.jpg) |

| Fire, X: Meteor Shower | Metal, C: Ten Thousand Swords Fall | Five phases, F: Molten Star | Metal, Wood and Fire, X: Burning Blade Storm |
| --- | --- | --- | --- |
| ![Meteors falling among horned ogres](cultivation/screenshots/spell-meteors.jpg) | ![Swords of light falling around the ogres](cultivation/screenshots/spell-swords.jpg) | ![A great burning stone landing on the path](cultivation/screenshots/spell-molten-star.jpg) | ![Ogres caught in Wildfire, with the five spell slots below](cultivation/screenshots/spell-blade-storm.jpg) |

| 1 · Hundred-Circle Barrage | 2 · Slayer's Breath | 3 · Grimoire of Chained Runes |
| --- | --- | --- |
| ![Nine circles in a fan firing rays at the target](cultivation/screenshots/art-volley.jpg) | ![A torrent of fire breathed along the path](cultivation/screenshots/art-breath.jpg) | ![A book at the shoulder and talismans flying out](cultivation/screenshots/art-codex.jpg) |

| 4 · Glutton's Maw | 5 · Super-Tier: Ninefold Judgement | 6 · Realm of My Own |
| --- | --- | --- |
| ![A gourd drawing rubble into its mouth](cultivation/screenshots/art-gourd.jpg) | ![Lightning falling from a storm cloud over the gate](cultivation/screenshots/art-tribulation.jpg) | ![Inside a dome of a fiery sky ringed with light, the field ablaze](cultivation/screenshots/art-realm.jpg) |

| Return to Chaos: the great circles over the valley | A blast: flames, and dust rolling out along the ground |
| --- | --- |
| ![A huge circle drawing itself in the sky and another on the ground](cultivation/screenshots/circle-great.jpg) | ![Flame tongues and a brown dust cloud at the sect gate](cultivation/screenshots/fire-dust.jpg) |

| Fire: the sun lands | Wood: the world tree | Five phases: the valley drawn into chaos | R: the valley mends |
| --- | --- | --- | --- |
| ![A red dome of fire over the sect gate](cultivation/screenshots/great-sun.jpg) | ![A huge tree grown in the middle of the valley](cultivation/screenshots/great-tree.jpg) | ![Buildings lifted into a swirling cloud of pieces](cultivation/screenshots/great-chaos.jpg) | ![Pieces flying back into place](cultivation/screenshots/mend.jpg) |

| Path | Purpose |
| --- | --- |
| `cultivation/src/elements.js` | The five phases, both cycles and the reaction table (no Three.js) |
| `cultivation/src/roots.js` | The 31 roots, tiers and passives (no Three.js) |
| `cultivation/src/kits.js` | Every technique, written against the combat `api` (no Three.js) |
| `cultivation/src/world.js` | Terrain and craters, the grass field and its fire, frost and growth, the valley's buildings as breakable pieces with support and debris physics; terrain sculpting, cutting pieces in two, and the mend |
| `cultivation/src/great.js` | The valley-scale great techniques: world cut, world tree, waterspout, falling sun, floating hill and the devouring |
| `cultivation/src/spells.js` | The seven schools and the 125 spells of the spellbooks, each in one root's book only, and how each book is put together (no Three.js) |
| `cultivation/src/arts.js` | The seven Secret Arts on keys 1 to 7: the volley, the breath, the rune grimoire, the maw, the judgement, the realm and the army of doubles |
| `cultivation/src/schoolfx.js` | The realistic effects (lights lent to blasts, scorch and frost marks, physical ice crystals, forking lightning, storm clouds, glaciers, snow, gusts, the dust tornado) and the look of the seven schools: each school's casting signature and the effects of its signature techniques (realm domes, Blue, Red and Violet, black lightning, water lenses, steel web, star-gates, written words, the grimoire, the stone hand, the Ninja Way's 34 techniques and more), and the 44 small touches that give each shared-effect ability a look of its own |
| `cultivation/src/accents.js` | Which of the touches (`acc_*` in `schoolfx.js`) each of the 123 abilities that needed one adds, and where it plays; generated by `cultivation/tools/assign-accents.mjs` |
| `cultivation/src/ninja.js` | The Ninja Way: the 34 Naruto-inspired techniques, one per root, each replacing one ability of that root's kit or book (no Three.js) |
| `cultivation/src/realism.js` | The heat-haze pass (air above flames and the ring of a shock front bend the image behind them) and the lens pass (sun shafts, eye adaptation, grade, vignette, lens colour split, grain) |
| `cultivation/src/circles.js` | Casting circles: the procedural formation textures, the draw-in shader, hand, ground, sky and great circles |
| `cultivation/src/channel.js` | The look of held techniques: the gathering orb, the thread to a steered field, the release |
| `cultivation/src/textures.js`, `shapes.js` | Procedural surface textures, foliage atlas and creature skins; roof, tree, trunk, boulder and grass-blade geometry |
| `cultivation/src/combat.js` | Projectiles, explosions, zones, waves, strikes, dashes, shields, orbiters, summons; hits and reactions |
| `cultivation/src/duel.js`, `artPool.js`, `pbrAssets.js` | The 1v1 duel and its rival AI; the Secret Arts each root carries; the loader for the photoscanned props |
| `cultivation/src/actors.js`, `vfx.js`, `ui.js`, `main.js` | Player and beasts; the particle atlas, smoke, flame shader, soft aura and shell shaders, projectile meshes and effect meshes (dust fronts, lit flashes, beams); the DOM interface; the renderer and game loop |

## Repository layout

| Path | Purpose |
| --- | --- |
| `index.html`, `style.css` | Page shell and styles |
| `data.js` | Leaders, 90 draftable cards, 130 earned forms, 17 tokens, relics |
| `engine.js` | Run, draft, map and combat rules (no DOM; also loadable from Node) |
| `battlefield-view.js` | Perspective mapping of the 2.5D battlefield images |
| `src/main.js` | Entry point: loads the save, starts the frame loop |
| `src/state.js` | Shared mutable UI state (`S`: run, battle, screen, Lab settings…) |
| `src/save.js` | Versioned save envelope with migrations and corrupt-save quarantine |
| `src/screens.js`, `map.js`, `cards.js`, `board.js` | HTML screens, map and node pop-ups, card faces, the battle board |
| `src/battlefield.js`, `arena.js` | Battlefield images and projection; the combat canvas and live HUD |
| `src/lab.js`, `input.js` | Ability Lab; click and input handlers |
| `src/effects/` | Canvas ability effects (Mythic channels and 10th attacks) |
| `src/vfx.js` | Textured particle and sprite layer (Kenney CC0 textures in `assets/vfx`) |
| `assets/` | Battlefields and card art |
| `tests/` | Node test suite |

GitHub Actions runs `npm ci && npm run build` and deploys `dist/` to GitHub Pages on each push to `main`.

## Tests

```sh
npm test
```

## How a run works

- Choose one of nine leaders. Each has a benefit, a drawback, and a genre that gets 1.5× weight in every draft.
- Draft one of three cards after each cleared stage, skip, or reroll for 10 coins. Normal and Rare cards appear first, Epic from crossing 5, Legendary from crossing 10. Mythic forms are earned, never drafted.
- Pick a connected node on the map: battles, Elites (a relic and better draft odds), rest, cache, event and Fate Workshop nodes, then the final boss at stage 16.
- Deploying draws up to nine cards from the deck onto random slots of the 3×3 grid. A Titan occupies two adjacent slots. Cards attack automatically with global reach; runners that complete the loop damage the player.
- Permanent ATK and ecosystem progress persist for the run. Saves live in the browser; a save from an older version is discarded on load.

## Ecosystems

Each genre has an engine that grows across battles and ends in Mythic forms. Every Mythic is earned through a trial on an Elite or Boss node that must be cleared with zero leaks; failing a trial removes the cards involved.

| Genre (leader) | Engine | Mythic trial |
| --- | --- | --- |
| Cultivation (Shen) | Spirit Grass, Lotus Blossoms and Cauldron pills feed Qi; Breakthrough Pills advance realms at 30/85/175 Qi | Heavenly Tribulation at 200 Qi beside an eligible relic |
| Haunted (Yara) | Investigators earn Dread from Violation Marks; Urban Legends earn Violations from rule-breaking runners | Subject Zero containment beside a Containment Relic; Folklore Merger between adjacent Legends |
| Bloodline (Vesper) | The Blood Cub's first meal locks one of five lineages; prey breed tokens that feed it | Ancestral Ascension beside the lineage's relic |
| Arcane (Lyra) | Adjacent mages supply essences; two different essences make a permanent pair point | Astral Loom trial: prove the pair's reaction on a priority target |
| Post-Apocalypse (Rook) | Scavenged scrap is smelted into two locked weapons; Alloy grows the Frame into a two-slot Titan | Titan Reactor field test: each module must hit a priority target |
| Science Fiction (Orion) | Scanners stack Weakpoints for crits; Nanites extract Helices that the Gene-Splicer sequences into Genome | Metamorphosis at 130 Genome beside the matching Serum |
| Cyberpunk (Nyx) | Operatives install one Arm and one OS, earn Chrome from attacks, and manage heat and RAM | Cyber-Reactor trial at 120 Chrome: prove the installed OS |
| Dark Fantasy (Morrow) | Witch Hunters brand a quarry; trophies are mounted and carved into permanent relics | Eclipse Hunt trial at 100 Trophy Points beside a forged Hunt Relic |
| Cosmic Horror (Naal) | Chants and deciphered pages give Idols Syllables and up to two scripts | Forbidden Recitation beside the matching Grimoire |

Exact numbers are on each card in the in-game Codex, which is generated from `data.js`.

## Battlefields

Each leader has a square battlefield image in `assets/battlefields/`. `src/battlefield.js` keeps per-image percentage bounds (`FIELD_GRIDS`) for the central 3×3, so cards, the enemy route and effects line up with the art. Replace an image and adjust its bounds together.
