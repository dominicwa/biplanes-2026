// Every gameplay number lives here. Modes are presets of these values, and the
// tuning panel (press ` or add ?dev to the URL) edits them live.

/** World size in world units. Everything scales from this to the screen. */
export const WORLD = { w: 320, h: 200, groundY: 182 };

/** The Classic preset: what a match plays like out of the box. */
export function classicConfig() {
  return {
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
    clouds: 5,
    goats: false,           // goats wander onto the runways (2026 Special Edition)
    goatEvery: [5, 12],     // seconds between goats (min, max)
    goatSpeed: 16,          // running speed, units/s
    goatGraze: [3, 8],      // seconds a goat stays on the runway (min, max)
    maxGoats: 3,
    goatSpray: 1,           // how much of a mess a goat makes (0 = none)
    // Rules
    crashGivesPoint: true,  // crashing on your own gives the other player a point
    targetScore: 10,        // first to this many points wins (0 = play on forever)
    respawnDelay: 2.2,
    // Computer pilot
    aiLevel: 1,             // 0 easy, 1 normal, 2 hard
  };
}

/** 2026 Special Edition: Classic plus the new features, one at a time. */
export function seConfig() {
  return { ...classicConfig(), goats: true };
}

/** The game modes, in carousel order. Each one is a preset of the numbers above. */
export const MODES = [
  { id: 'classic', name: 'Classic', config: classicConfig },
  { id: 'se', name: '2026 Special Edition', config: seConfig },
];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];

/** Sliders shown in the tuning panel: [key, min, max, step]. */
export const TUNING = [
  ['gravity', 10, 150, 1], ['thrust', 20, 200, 1], ['drag', 0.002, 0.03, 0.0005],
  ['grip', 0, 20, 0.5], ['stallSpeed', 5, 80, 1], ['fullGripSpeed', 10, 120, 1],
  ['turnRate', 60, 500, 5], ['stallTurnRate', 30, 500, 5], ['rotationSteps', 0, 64, 1],
  ['climbAngle', 10, 85, 1], ['climbLimit', 0.2, 5, 0.05], ['strainRecover', 0.1, 3, 0.05],
  ['restartAngle', 0, 90, 1], ['restartSpeed', 0, 120, 1], ['restartDelay', 0, 2, 0.05],
  ['bulletSpeed', 40, 400, 5], ['bulletInherit', 0, 1, 0.05], ['bulletLife', 0.2, 4, 0.1],
  ['bulletGravity', 0, 150, 1], ['fireCooldown', 0.03, 2, 0.01], ['maxBullets', 1, 30, 1],
  ['planeHp', 1, 10, 1], ['bulletDamage', 0.1, 5, 0.1],
  ['goatSpeed', 4, 60, 1], ['maxGoats', 0, 8, 1], ['goatSpray', 0, 3, 0.1],
];
