// Every gameplay number lives here. Modes are presets of these values, and the
// tuning panel (press ` or add ?dev to the URL) edits them live.

/** World size in world units. Everything scales from this to the screen. The width is each
 *  match's (`cfg.width`, set by `useWidth` in sim/plane.js as a match steps): the play area
 *  is as wide as the window's shape, at least the original 320. */
export const WORLD = { w: 320, h: 200, groundY: 182 };
/** The narrowest and widest a match's play area can be (320 is the original 16:10). */
export const WIDTHS = { min: 320, max: 480 };
/** Fixed shapes the screen can keep to, as width / height (a Pilot Server port's setting, or the
 *  Screen setting in a copy of the game no server serves); "fill" (or nothing) is 0. */
export const SHAPES = { '16:10': 16 / 10, '4:3': 4 / 3, '16:9': 16 / 9, '21:9': 21 / 9 };
/** What can go around a fixed shape (render/frame.js). */
export const FRAMES = ['barn', 'arcade', 'window', 'handheld', 'colour', 'gradient', 'image'];
/** A width for a window of this shape (width / height). */
export const widthFor = (aspect) => Math.round(Math.max(WIDTHS.min, Math.min(WIDTHS.max, WORLD.h * (aspect || 0))));

/** The Classic preset: what a match plays like out of the box. */
export function classicConfig() {
  return {
    width: WORLD.w,         // the play area's width (WIDTHS): a match takes it from the window's shape, or its server
    // Flight
    gravity: 62,            // units/s², always pulling down
    thrust: 72,             // units/s² at full throttle
    drag: 0.014,            // drag accel = drag × speed²
    grip: 7,                // how fast the wings turn velocity towards the nose (1/s)
    stallSpeed: 28,         // below this the wings lose grip and the engine dies
    fullGripSpeed: 46,      // wings at full grip from this speed
    turnRate: 230,          // degrees/s at full stick
    stallTurnRate: 200,     // degrees/s while stalled or engine-out
    rotationSteps: 16,      // headings per circle (0 = smooth)
    throttleRate: 1.6,      // keyboard throttle change per second
    // Engine
    climbAngle: 42,         // degrees of nose-up above which climb strain builds
    climbLimit: 1.35,       // seconds of steep climbing before the engine cuts
    strainRecover: 0.7,     // strain drained per second when not climbing steeply
    restartAngle: 50,       // nose must be this many degrees below level to restart
    restartSpeed: 40,       // and moving at least this fast
    restartDelay: 0.25,     // seconds pointing down before it catches
    // Ground
    groundFriction: 18,
    takeoffPitch: 22.5,      // max nose-up angle while rolling
    landMaxVy: 30,          // max sink rate for a safe landing
    landMaxPitch: 20,       // max degrees off level for a safe landing
    // Guns
    bulletSpeed: 150,
    bulletInherit: 0,       // share of the plane's velocity a bullet keeps
    bulletLife: 1.5,        // seconds
    bulletGravity: 0,       // units/s² (0 = dead straight)
    fireCooldown: 0.75,     // seconds between shots
    maxBullets: 1,          // bullets in the air per plane
    bulletDamage: 1,
    planeHp: 1,
    // World
    ceiling: false,         // false: planes fly off the top of the screen
    wrap: true,
    balloons: true,
    balloonEvery: [7, 16],  // seconds between balloons (min, max)
    balloonSpeed: 9,
    balloonHp: 1,
    balloonBurners: false,  // the burner flares now and then above the basket
    poop: false,            // a near miss scares the poop out of an animal
    poopMargin: 9,          // how close (units, edge to edge) a plane must pass to count as a near miss
    poopMin: 0.6,           // poops smaller than this don't happen
    poopChance: 1 / 3,      // the chance a near miss does it at all
    poopLife: 12,           // seconds a poop stays...
    poopLifePerSize: 5,     // ...plus this many per unit of size
    clouds: 5,
    goats: false,           // goats wander onto the runways (Animal Mayhem)
    goatEvery: [5, 12],     // seconds between goats (min, max)
    goatSpeed: 16,          // running speed, units/s
    goatGraze: [3, 8],      // seconds a goat stays on the runway (min, max)
    maxGoats: 3,
    goatSpray: 1,           // how much of a mess animals make when they splat (0 = none)
    chickens: false,        // barn chickens (and the odd chick) come out of the hangar
    chickenEvery: [8, 18],
    maxChickens: 4,
    chickSpawn: 0.3,        // chance a chicken brings a chick
    cows: false,            // a big cow that wanders on, mooing and squirting milk
    cowEvery: [25, 50],
    cowSpeed: 7,
    cowHp: 2,
    eagle: false,           // a mighty eagle crosses now and then
    eagleEvery: [45, 90],
    eagleSpeed: 24,
    eagleSense: 42,         // a plane this close makes it stop and blast
    eagleBlast: 56,         // radius of its blast of light
    eaglePerch: 1.6,        // seconds it sits up and looks about before the blast
    eagleDiveSpeed: 240,    // how fast it nose dives into the ground afterwards
    eagleImpact: 34,        // radius of the crater it makes: everything in it is wiped out
    eagleHp: 3,             // hits to bring it down
    eaglePoints: 3,         // for the final hit
    eagleDivePoints: 5,     // for the final hit while it's diving
    splatSpeed: 45,         // a flung animal landing faster than this splats
    // The Toy Box: B uses the toy you've picked, and two more buttons cycle through them
    tools: [],              // which ones are in the game: 'hook', 'feed', 'flute', 'neck', 'tea', 'golf', 'ear', 'vhs'
    hookMaxLen: 48,         // rope length at most, units
    hookPayRate: 40,        // rope paid out per second after a press, up to hookMaxLen
    hookReelRate: 90,
    hookDrag: 1.6,          // how hard the air pushes the hook about (1/s)
    hookHold: 0.7,          // seconds a hooked plane stays hooked
    hookPull: 7,            // how hard a hooked plane is dragged along (1/s)
    hookCarry: [0.8, 1.6],  // seconds an animal is carried before it flies off
    hookEagleHold: 1.8,     // seconds the eagle whirls a plane round before the rope gives
    hookEagleSpin: 120,     // how fast it whirls round
    feedCooldown: 0.6,      // chicken feed: seconds between sacks
    feedServings: 4,        // mouthfuls in a sack
    feedEatTime: 0.7,       // seconds a mouthful takes
    feedGrow: 0.5,          // how much a chicken grows per mouthful (1 is its own size)
    feedMaxSize: 10,
    feedBully: 2,           // a chicken this big eats chicks and smaller chickens
    feedSticky: 10,         // seconds a plane hit by feed stays tasty
    feedCling: [4, 8],      // seconds a chicken hangs on to a plane
    feedPull: 6,            // how hard a hanging chicken drags a plane down
    fluteTime: 5,           // Poop Flute: seconds the pilot plays
    fluteCooldown: 3,
    fluteReach: 34,         // an animal this close to the plane as it plays is charmed
    fluteCharm: 0.5,        // seconds of the tune it takes
    fluteRest: 12,          // seconds before an animal can be charmed again
    blastTime: 1.4,         // seconds of sludge (a river from a giant chicken lasts longer)
    sludgeRate: 70,         // blobs a second (three times that for a river)
    sludgeSpeed: 170,
    sludgeGravity: 35,
    slimeTime: 10,          // seconds sludge stays on a plane
    slimeFits: [1.2, 2.8],  // seconds between the pilot's coughing fits
    slimeSwerve: 0.9,       // how hard a fit jerks the plane off its line (1 is full turn)
    neckLen: 22,            // Giraffe Neck: how far it reaches
    neckReach: 30,          // the other plane this close swings it out
    neckSwing: 0.6,         // seconds for one swing round
    neckCooldown: 1.2,
    neckHead: 4,            // the size of the head (what it can hit)
    neckPush: 240,          // how hard it knocks things away
    neckDecay: 2.4,         // how fast they slow down again (1/s): they go about push / decay
    teaTime: 5,             // Cup of Earl Grey: seconds the pilot sips their tea
    teaBoost: 0.1,          // top speed goes up by this much while they do
    teaWobble: 0.35,        // how much a sipping pilot's controls wander (1 is full turn)
    teaCooldown: 2,         // seconds before another cup
    scaldTime: 3,           // seconds a pilot scalded by spilt tea has very wobbly controls
    scaldWobble: 1.1,
    cupSpeed: 85,           // how fast the cup and saucer go over the side
    madTime: 9,             // seconds a scalded animal runs mad before its finale
    madSpeed: 30,
    madKill: 0.35,          // chance a mad animal's bite kills
    flakeTime: 1.6,         // Golf in Cornflakes: seconds a spray of cornflakes lasts
    flakeCooldown: 1.2,
    flakeReach: 55,         // how far the spray of cornflakes goes
    flakeCone: 0.3,         // and how wide it is (radians either side)
    flakeFront: 0.8,        // flakes clog an engine sprayed at it within this of its nose (radians either side: about 90 degrees in all)
    flakeClog: 0.2,         // seconds of flakes it takes
    clogTime: 2.5,          // seconds before a clogged engine can be started again (by diving, as usual)
    flakeStick: 8,          // seconds cornflakes stay on an animal (less, the more it shakes)
    flakePush: 70,          // how hard a spray pushes a balloon
    golfEvery: [0.5, 1.3],  // seconds between golf balls in a spray
    golfSpeed: 120,
    golfGravity: 45,
    golfDamage: 0.34,       // a ball does about a third of a bullet's damage
    dizzyTime: 3.5,         // seconds an animal hit by a golf ball stays dizzy
    craterLife: 45,         // seconds an eagle's crater stays
    domeR: 38,              // the dome over the putting green
    golfPoints: 5,          // for the ball Mr. Dog putts
    // Mr. Dog Fan Club characters (one at a time)
    folkGap: [4, 10],       // seconds between one leaving and the next turning up
    sausage: false,         // Little Sausage wriggles about, dives out of the way, digs holes
    sausageSpeed: 7,
    sausageSense: 34,       // a plane this close makes him dive out of the way
    sausageHide: [2.5, 6],  // seconds he hides in his hole
    holeLife: 30,           // seconds one of his holes stays open
    jayel: false,           // JLP beams down, looks about, and despairs of you
    jayelStay: [16, 26],    // seconds before he beams back up
    jayelTeaPoints: 1,      // for the tea he catches in his own cup
    geordie: false,         // Geordie Clubber staggers about, dances at his nightclub, drinks, and throws his cans at you
    geordieStay: [30, 45],
    clubNotes: [0.18, 0.4], // seconds between notes floating up out of the nightclub
    noteRise: 24,           // how fast they float up
    noteLife: 7,
    drinkSpeed: 115,        // how hard he throws
    drinkDamage: 1,         // a full drink in the propeller
    sancho: false,          // Sancho struts about to his guitar
    sanchoStay: [20, 32],
    sanchoTime: 5,          // seconds you are Sancho, banner and all
    sanchoPoints: 3,        // for keeping the banner till it falls off
    earNotes: 12,           // Data's Left Ear: notes from the nightclub it takes to fill it
    earReach: 8,            // how close a note must pass to go in
    earPoints: 5,           // for filling it
    podTime: 6,             // Star Wars on VHS: seconds the plane is a pod racer
    podThrust: 3,           // its thrust, times a plane's (top speed goes up by the square root)
    podTurn: 0.4,           // its turning, times a plane's
    podCooldown: 3,         // seconds before it can be played again
    // Sky
    dayNight: false,        // the sun sets, the stars come out, the moon rises
    dayLength: 420,         // seconds for a whole day and night
    dayStart: 0.38,         // where the day starts (0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk)
    weather: false,         // clear spells, rain, storms with lightning, snow
    windMax: 26,            // strongest wind, units/s
    singer: true,           // someone always runs out to sing to a big storm
    // Rules
    crashGivesPoint: true,  // crashing on your own gives the other player a point
    targetScore: 10,        // first to this many points wins (0 = play on forever)
    respawnDelay: 2.2,
    // Computer pilot
    aiLevel: 1,             // 0 easy, 1 normal, 2 hard
  };
}

/** Animal Mayhem: Classic plus the farmyard, the eagle, the sky and four toys. */
export function mayhemConfig() {
  return {
    ...classicConfig(), goats: true, chickens: true, cows: true, eagle: true,
    tools: ['hook', 'feed', 'flute', 'neck'], dayNight: true, weather: true, balloonBurners: true, poop: true,
  };
}

/** Mr. Dog Fan Club: Classic plus the characters, the sky and the other two toys. */
export function clubConfig() {
  return {
    ...classicConfig(), sausage: true, jayel: true, geordie: true, sancho: true,
    tools: ['tea', 'golf', 'ear', 'vhs'], dayNight: true, weather: true, balloonBurners: true,
  };
}

/** The animals that can be switched on and off in Animal Mayhem settings. */
export const ANIMALS = [['goats', 'Frolicking Goats'], ['chickens', 'Chicken Nuggets'], ['cows', 'Cows with Udders'], ['eagle', 'Mighty Eagles']];
/** The characters that can be switched on and off in Mr. Dog Fan Club settings. */
export const CHARACTERS = [['sausage', 'Little Sausage'], ['jayel', 'JLP'], ['geordie', 'Geordie Clubber'], ['sancho', 'Sancho']];
/** The Toy Box (button B), in the order the toys cycle. */
export const TOOLS = [['hook', "Terry's Crazy Hook"], ['feed', 'Chicken Feed'], ['flute', 'Poop Flute'], ['neck', 'Giraffe Neck'], ['tea', 'Cup of Earl Grey'], ['golf', 'Golf in Cornflakes'], ['ear', "Data's Left Ear"], ['vhs', 'Star Wars on VHS']];

/**
 * The game modes, in carousel order. Each one is a preset of the numbers above; `cast` is
 * what its settings switch on and off (and what that group is called), `soon` its toys to come.
 */
export const MODES = [
  { id: 'classic', name: 'Classic', config: classicConfig },
  { id: 'se', name: 'Animal Mayhem', config: mayhemConfig, cast: ANIMALS, castName: 'Animals', castKey: 'animals' },
  { id: 'club', name: 'Mr. Dog Fan Club', config: clubConfig, cast: CHARACTERS, castName: 'Characters', castKey: 'characters' },
];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];

/** Sliders shown in the tuning panel: [key, min, max, step]. */
// The Advanced settings sliders, in tabs: [key, min, max, step]
export const TUNING_TABS = [
  ['Flight', [
    ['gravity', 10, 150, 1], ['thrust', 20, 200, 1], ['drag', 0.002, 0.03, 0.0005],
    ['grip', 0, 20, 0.5], ['stallSpeed', 5, 80, 1], ['fullGripSpeed', 10, 120, 1],
    ['turnRate', 60, 500, 5], ['stallTurnRate', 30, 500, 5], ['rotationSteps', 0, 64, 1],
    ['climbAngle', 10, 85, 1], ['climbLimit', 0.2, 5, 0.05], ['strainRecover', 0.1, 3, 0.05],
    ['restartAngle', 0, 90, 1], ['restartSpeed', 0, 120, 1], ['restartDelay', 0, 2, 0.05],
  ]],
  ['Guns', [
    ['bulletSpeed', 40, 400, 5], ['bulletInherit', 0, 1, 0.05], ['bulletLife', 0.2, 4, 0.1],
    ['bulletGravity', 0, 150, 1], ['fireCooldown', 0.03, 2, 0.01], ['maxBullets', 1, 30, 1],
    ['planeHp', 1, 10, 1], ['bulletDamage', 0.1, 5, 0.1],
  ]],
  ['Animals', [
    ['goatSpeed', 4, 60, 1], ['maxGoats', 0, 8, 1], ['goatSpray', 0, 3, 0.1],
    ['maxChickens', 0, 10, 1], ['cowSpeed', 2, 30, 1], ['splatSpeed', 10, 120, 1],
    ['eagleSpeed', 8, 60, 1], ['eagleBlast', 10, 120, 1], ['eagleHp', 1, 10, 1],
    ['poopMargin', 0, 30, 0.5],
  ]],
  ['Toys', [
    ['hookMaxLen', 10, 120, 1], ['hookDrag', 0, 6, 0.1], ['hookPull', 0, 20, 0.5],
    ['hookHold', 0.1, 3, 0.05], ['hookEagleSpin', 20, 250, 5],
    ['feedGrow', 0.1, 3, 0.1], ['feedPull', 0, 40, 1],
    ['fluteReach', 5, 80, 1], ['sludgeSpeed', 60, 300, 5], ['slimeTime', 1, 30, 0.5], ['slimeSwerve', 0, 2, 0.05],
    ['neckLen', 8, 50, 1], ['neckReach', 0, 60, 1], ['neckPush', 40, 500, 10], ['neckDecay', 0.5, 8, 0.1],
    ['teaBoost', 0, 0.5, 0.01], ['teaWobble', 0, 1.5, 0.05], ['scaldWobble', 0, 2, 0.05],
    ['cupSpeed', 20, 200, 5], ['madKill', 0, 1, 0.05],
    ['golfSpeed', 40, 250, 5], ['golfGravity', 0, 150, 1], ['golfDamage', 0, 1, 0.02], ['domeR', 15, 80, 1],
    ['flakeReach', 10, 120, 1], ['clogTime', 0, 10, 0.5], ['flakePush', 0, 300, 5],
    ['earReach', 2, 30, 0.5], ['podTime', 1, 20, 0.5], ['podThrust', 1, 6, 0.1], ['podTurn', 0.1, 1.5, 0.05],
  ]],
  ['Characters', [
    ['sausageSpeed', 2, 30, 1], ['sausageSense', 0, 80, 1], ['holeLife', 5, 90, 1],
    ['drinkSpeed', 40, 250, 5], ['drinkDamage', 0, 1, 0.05], ['sanchoTime', 1, 15, 0.5], ['sanchoPoints', 0, 10, 1],
    ['noteRise', 5, 80, 1], ['earNotes', 1, 40, 1], ['earPoints', 0, 10, 1],
  ]],
  ['Sky', [['dayLength', 60, 1800, 10], ['windMax', 0, 80, 1]]],
];
export const TUNING = TUNING_TABS.flatMap(([, rows]) => rows);
