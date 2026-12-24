/**
 * Tuning constants. Everything here is in metres / seconds / radians and shared by the
 * simulation, the course generator and the renderer so the designed jump arcs stay honest.
 */

export const GRAVITY = 9.81;

export const PHYSICS = {
  /** Constant sliding friction of the glass ball on the wet flume floor. */
  slideFriction: 0.55,
  /** Quadratic drag on the slide (sets the terminal speed). */
  slideDrag: 0.0038,
  /** Quadratic air drag while flying (sets the terminal fall speed). */
  airDrag: 0.0016,
  /** How fast the rider can swing the flight heading around, rad/s. */
  airTurnRate: 1.25,
  /** How fast W/S pitches the flight vector up or down, rad/s. */
  airPitchRate: 1.6,
  /** Upward kick of a manual jump. */
  jumpPop: 6.4,
  /** Upward kick added when jumping right off the launch lip. */
  lipBoost: 4.6,
  /** Glass ball radius, also the surface contact offset and the eye height. */
  ballRadius: 0.95,
  /** Rim height of the U-shaped flume at |u| = halfWidth. */
  rimHeight: 0.55,
  /** Lateral acceleration the rider can apply with A/D. */
  steerAccel: 17,
  /** Lateral damping on the flume. */
  steerDamping: 3.4,
  /** Fake centrifugal outward drift in curves (0 disables). */
  curveDrift: 0.16,
  /** Racks are considered landable when the flight path crosses their surface within this band. */
  landBand: 0.55,
};

export const COURSE = {
  rackCount: 12,
  /** World height of the very first slide entrance. */
  startAltitude: 560,
  firstHalfWidth: 2.85,
  lastHalfWidth: 2.25,
  /** Centreline sampling resolution for gameplay + surface meshes. */
  sampleStep: 0.6,
  /** Nominal speed used when designing each jump. */
  designEntrySpeed: 20,
  /** Seeded run so the sky tower looks the same every reload. */
  seed: 0xa1b2c3,
};

export const WORLD = {
  /** Floor of the alpine massif; also the altitude reference. */
  groundLevel: -3300,
  /** Peak height above the massif floor. */
  relief: 2650,
  /** Where the camera's far plane sits. */
  farPlane: 16000,
  fogColor: "#b7d0e6",
  fogDensity: 0.00003,
  sunDirection: [0.42, 0.62, 0.24] as const,
};

export const SCORE = {
  perMetre: 1.1,
  airTimePerSecond: 55,
  perfect: 520,
  good: 260,
  rough: 90,
  rackClear: 180,
  finish: 4000,
};

export type LandingQuality = "perfect" | "good" | "rough";
