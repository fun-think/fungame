import { Vector3 } from "three";
import { SCORE, type LandingQuality } from "./constants";
import { buildCourse, type Course } from "./course";
import {
  createPlayer,
  stepAir,
  stepRack,
  type ControlInput,
  type PhysicsEvent,
  type PlayerState,
} from "./physics";

export type RunPhase = "riding" | "dying" | "dead" | "finished";

export type GameEvent =
  | {
      type: "land";
      quality: LandingQuality;
      points: number;
      combo: number;
      multiplier: number;
      airTime: number;
      rack: number;
      impact: number;
      offset: number;
    }
  | { type: "jump"; boost: boolean }
  | { type: "launch"; boost: boolean }
  | { type: "fall" }
  | { type: "rail" }
  | { type: "finish"; score: number };

/** Mutable values read by the DOM HUD every animation frame (no React re-renders). */
export const telemetry = {
  speed: 0,
  altitude: 0,
  score: 0,
  multiplier: 1,
  rack: 0,
  rackCount: 0,
  distance: 0,
  airTime: 0,
  air: false,
  jumpReady: false,
  tuck: false,
  progress: 0,
  best: 0,
};

const QUALITY_POINTS: Record<LandingQuality, number> = {
  perfect: SCORE.perfect,
  good: SCORE.good,
  rough: SCORE.rough,
};

export class GameRuntime {
  course: Course;
  player: PlayerState;
  phase: RunPhase = "riding";
  score = 0;
  combo = 0;
  multiplier = 1;
  distance = 0;
  best = 0;
  paused = false;
  private events: GameEvent[] = [];
  private lastRack = 0;
  /** Presentation-only effects consumed by the 3D scene. */
  fx = {
    landing: {
      pos: new Vector3(),
      normal: new Vector3(0, 1, 0),
      age: 99,
      quality: "good" as LandingQuality,
      impact: 0,
    },
  };

  constructor(seed?: number) {
    this.course = buildCourse(seed);
    this.player = createPlayer(this.course.racks[0]);
    this.best = readBest();
    telemetry.rackCount = this.course.racks.length;
    telemetry.best = this.best;
    this.syncTelemetry();
  }

  reset(): void {
    this.player = createPlayer(this.course.racks[0]);
    this.phase = "riding";
    this.score = 0;
    this.combo = 0;
    this.multiplier = 1;
    this.distance = 0;
    this.lastRack = 0;
    this.paused = false;
    this.events.length = 0;
    this.syncTelemetry();
  }

  drainEvents(): GameEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  get rack(): number {
    return this.player.rack;
  }

  step(dt: number, input: ControlInput): void {
    if (this.phase !== "riding" && this.phase !== "dying") return;
    const player = this.player;
    const racks = this.course.racks;
    const rack = racks[Math.min(player.rack, racks.length - 1)];
    const events: PhysicsEvent[] = [];

    if (player.mode === "rack") {
      const before = player.s;
      stepRack(player, rack, input, dt, events, player.rack === racks.length - 1);
      const advanced = Math.max(0, player.s - before);
      this.distance += advanced;
      this.score += advanced * SCORE.perMetre * this.multiplier;
    } else if (player.mode === "air") {
      stepAir(player, racks, input, dt, events);
      this.score += dt * SCORE.airTimePerSecond * this.multiplier;
    } else if (player.mode === "falling") {
      stepAir(player, racks, input, dt, events);
    }

    for (const ev of events) {
      switch (ev.type) {
        case "jump": {
          this.events.push({ type: "jump", boost: ev.boost });
          break;
        }
        case "launch": {
          this.events.push({ type: "launch", boost: ev.boost });
          break;
        }
        case "rail": {
          this.events.push({ type: "rail" });
          break;
        }
        case "land": {
          const target = racks[ev.rack];
          const off = Math.abs(ev.u) / target.halfWidth;
          const quality: LandingQuality =
            off < 0.28 && ev.impact < 42 ? "perfect" : off < 0.7 ? "good" : "rough";
          this.fx.landing.pos.copy(this.player.pos);
          this.fx.landing.normal.copy(ev.normal);
          this.fx.landing.age = 0;
          this.fx.landing.quality = quality;
          this.fx.landing.impact = ev.impact;
          if (quality === "rough") {
            this.combo = Math.max(0, this.combo - 1);
          } else {
            this.combo += 1;
          }
          this.multiplier = 1 + Math.min(this.combo, 8) * 0.15;
          if (quality === "rough") {
            this.player.speed *= 0.78;
          } else if (quality === "perfect") {
            this.player.speed = Math.min(58, this.player.speed * 1.06);
          }
          const progressBonus = ev.rack > this.lastRack ? SCORE.rackClear : 0;
          const points = Math.round((QUALITY_POINTS[quality] + progressBonus) * this.multiplier);
          this.score += points;
          this.lastRack = Math.max(this.lastRack, ev.rack);
          this.events.push({
            type: "land",
            quality,
            points,
            combo: this.combo,
            multiplier: this.multiplier,
            airTime: ev.airTime,
            rack: ev.rack,
            impact: ev.impact,
            offset: Math.abs(ev.u),
          });
          break;
        }
        case "fall": {
          this.phase = "dying";
          this.combo = 0;
          this.multiplier = 1;
          this.events.push({ type: "fall" });
          break;
        }
        case "finish": {
          this.score += SCORE.finish;
          this.phase = "finished";
          this.best = Math.max(this.best, Math.round(this.score));
          writeBest(this.best);
          telemetry.best = this.best;
          this.events.push({ type: "finish", score: Math.round(this.score) });
          break;
        }
      }
    }

    if (player.mode === "done" && this.phase === "dying") {
      this.phase = "dead";
      this.best = Math.max(this.best, Math.round(this.score));
      writeBest(this.best);
      telemetry.best = this.best;
    }

    this.fx.landing.age += dt;
    this.syncTelemetry(input);
  }

  private syncTelemetry(input?: ControlInput): void {
    const p = this.player;
    telemetry.speed = p.speed;
    telemetry.altitude = p.pos.y;
    telemetry.score = Math.round(this.score);
    telemetry.multiplier = this.multiplier;
    telemetry.rack = p.rack;
    telemetry.distance = this.distance;
    telemetry.air = p.mode === "air";
    telemetry.airTime = p.airTime;
    if (input) telemetry.tuck = input.tuck;
    const rack = this.course.racks[Math.min(p.rack, this.course.racks.length - 1)];
    telemetry.jumpReady = p.mode === "rack" && rack.length - p.s < 14;
    telemetry.progress =
      (p.rack + Math.min(1, p.s / Math.max(1, rack.length))) / this.course.racks.length;
  }
}

function readBest(): number {
  try {
    const raw = localStorage.getItem("skyslide.best");
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeBest(value: number): void {
  try {
    localStorage.setItem("skyslide.best", String(Math.round(value)));
  } catch {
    /* storage can be unavailable in private mode */
  }
}
