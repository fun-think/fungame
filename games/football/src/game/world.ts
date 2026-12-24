import { BALL, FORMATION, MATCH_SECONDS, PITCH, ROLES, TEAMS } from "./config";
import { input } from "./input";
import {
  add,
  angleOf,
  clamp,
  damp,
  dampAngle,
  dist,
  dist2,
  dot,
  fromAngle,
  len,
  norm,
  scale,
  sub,
} from "./math";
import type {
  Ball,
  Difficulty,
  FxEvent,
  MatchEvent,
  MatchPhase,
  MatchSnapshot,
  Player,
  PlayerRole,
  TeamId,
  Vec2,
} from "./types";
import { DIFFICULTY } from "./types";

const dirOf = (team: TeamId) => (team === "home" ? 1 : -1);
const otherTeam = (team: TeamId): TeamId => (team === "home" ? "away" : "home");
const ownGoalX = (team: TeamId) => -dirOf(team) * PITCH.halfLength;
const targetGoalX = (team: TeamId) => dirOf(team) * PITCH.halfLength;

interface RosterSlot {
  role: PlayerRole;
  number: number;
  base: Vec2;
}

const ROSTER: RosterSlot[] = [
  { role: "gk", number: 1, base: { x: -13.55, z: 0 } },
  { role: "df", number: 4, base: { x: FORMATION.df.x, z: -4.4 } },
  { role: "df", number: 5, base: { x: FORMATION.df.x, z: 4.4 } },
  { role: "mf", number: 8, base: { x: FORMATION.mf.x, z: 0.2 } },
  { role: "fw", number: 9, base: { x: FORMATION.fw.x, z: 0.4 } },
];

function makePlayer(team: TeamId, slot: RosterSlot, index: number): Player {
  const dir = dirOf(team);
  return {
    id: `${team}-${slot.role}-${index}`,
    team,
    role: slot.role,
    number: slot.number,
    base: { ...slot.base },
    pos: { x: slot.base.x * dir, z: slot.base.z },
    vel: { x: 0, z: 0 },
    facing: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
    stamina: 1,
    radius: ROLES[slot.role].radius,
    speed: 0,
    kickAnim: 0,
    kickCooldown: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    stun: 0,
    dive: 0,
    diveTimer: 0,
    isUser: false,
    thinkTimer: Math.random() * 0.15,
    target: { x: 0, z: 0 },
    holdTimer: 0,
    attacking: false,
  };
}

export class MatchWorld {
  phase: MatchPhase = "menu";
  difficulty: Difficulty = "pro";
  players: Player[] = [];
  ball: Ball = {
    pos: { x: 0, z: 0 },
    height: 0.115,
    vel: { x: 0, z: 0 },
    vy: 0,
    ownerId: null,
    lastKickerId: null,
    lastKickerTeam: null,
    lastKickTime: -10,
    roll: { x: 0, z: 0 },
  };
  score = { home: 0, away: 0 };
  goalLog: { team: TeamId; clock: number; x: number; z: number; owner: string | null }[] = [];
  clock = MATCH_SECONDS;
  kickoffTimer = 0;
  kickoffGrace = 0;
  celebration = 0;
  shake = 0;
  time = 0;
  goalTeam: TeamId | null = null;
  kickoffTeam: TeamId = "home";
  userPlayerId: string | null = null;
  charging = false;
  charge = 0;
  private previousPhase: MatchPhase = "playing";
  private syncPlayerTimer = 0;
  private stats = { shotsHome: 0, shotsAway: 0, possessionHome: 0, possessionAway: 0 };

  audioEvents: MatchEvent[] = [];
  fxEvents: FxEvent[] = [];

  constructor() {
    for (const team of ["home", "away"] as TeamId[]) {
      ROSTER.forEach((slot, index) => {
        this.players.push(makePlayer(team, slot, index));
      });
    }
    this.resetPositions("home");
    this.refreshUser(true);
    this.syncMenuPositions();
  }

  // ------------------------------------------------------------------ setup

  startMatch(difficulty: Difficulty) {
    this.difficulty = difficulty;
    this.score = { home: 0, away: 0 };
    this.goalLog = [];
    this.clock = MATCH_SECONDS;
    this.stats = { shotsHome: 0, shotsAway: 0, possessionHome: 0, possessionAway: 0 };
    this.charging = false;
    this.charge = 0;
    this.goalTeam = null;
    this.kickoff("home");
  }

  kickoff(team: TeamId) {
    this.kickoffTeam = team;
    this.phase = "kickoff";
    this.kickoffTimer = 1.8;
    this.kickoffGrace = 0;
    this.goalTeam = null;
    this.charging = false;
    this.charge = 0;
    this.ball.pos = { x: 0, z: 0 };
    this.ball.height = BALL.radius;
    this.ball.vel = { x: 0, z: 0 };
    this.ball.vy = 0;
    this.ball.ownerId = null;
    this.ball.lastKickerId = null;
    this.ball.lastKickerTeam = null;
    this.ball.lastKickTime = -10;
    this.resetPositions(team);
    this.refreshUser(true);
  }

  resetPositions(kickoffTeam: TeamId) {
    for (const p of this.players) {
      const dir = dirOf(p.team);
      p.vel = { x: 0, z: 0 };
      p.speed = 0;
      p.stamina = 1;
      p.kickAnim = 0;
      p.kickCooldown = 0;
      p.tackleTimer = 0;
      p.tackleCooldown = 0;
      p.stun = 0;
      p.dive = 0;
      p.diveTimer = 0;
      p.holdTimer = 0;
      p.attacking = false;
      if (p.role === "gk") {
        p.pos = { x: -dir * 13.55, z: 0 };
      } else if (p.role === "fw") {
        p.pos = { x: kickoffTeam === p.team ? -dir * 0.72 : -dir * 5.2, z: 0 };
      } else if (p.role === "mf") {
        p.pos = { x: -dir * 3.4, z: 0.6 };
      } else {
        p.pos = { x: -dir * 7.8, z: p.number === 4 ? -4.2 : 4.2 };
      }
      p.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.target = { ...p.pos };
    }
    this.ball.pos = { x: 0, z: 0 };
    this.ball.height = BALL.radius;
    this.ball.vel = { x: 0, z: 0 };
    this.ball.vy = 0;
    this.ball.ownerId = null;
  }

  syncMenuPositions() {
    for (const p of this.players) {
      const dir = dirOf(p.team);
      p.pos = {
        x: p.role === "gk" ? -dir * 13.55 : p.base.x * dir,
        z: p.role === "gk" ? 0 : p.base.z,
      };
      p.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    this.ball.pos = { x: 0, z: 0 };
    this.ball.height = BALL.radius;
    this.ball.ownerId = null;
  }

  toMenu() {
    this.phase = "menu";
    this.score = { home: 0, away: 0 };
    this.goalLog = [];
    this.clock = MATCH_SECONDS;
    this.charging = false;
    this.charge = 0;
    this.goalTeam = null;
    this.syncMenuPositions();
  }

  pause() {
    if (this.phase === "playing" || this.phase === "kickoff") {
      this.previousPhase = this.phase;
      this.phase = "paused";
    }
  }

  resume() {
    if (this.phase === "paused") {
      this.phase = this.previousPhase;
    }
  }

  // ---------------------------------------------------------------- update

  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.033);
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2.6);

    if (this.phase === "menu") {
      this.menuIdle(dt);
      return;
    }
    if (this.phase === "paused" || this.phase === "ended") {
      return;
    }
    if (this.phase === "celebrating") {
      this.celebration -= dt;
      this.simulateBall(dt);
      this.simulatePlayerTimers(dt);
      if (this.celebration <= 0) {
        if (this.clock <= 0) this.endMatch();
        else this.kickoff(this.kickoffTeam);
      }
      return;
    }
    if (this.phase === "kickoff") {
      this.kickoffTimer -= dt;
      this.simulatePlayerTimers(dt);
      for (const p of this.players) p.speed = damp(p.speed, 0, 8, dt);
      if (this.kickoffTimer <= 0) {
        this.phase = "playing";
        this.giveKickoffPossession();
        this.emit("whistle", { x: 0, z: 0 });
      }
      return;
    }

    this.clock -= dt;
    this.kickoffGrace = Math.max(0, this.kickoffGrace - dt);
    if (this.clock <= 0) {
      this.clock = 0;
      this.endMatch();
      return;
    }

    this.syncPlayerTimer -= dt;
    if (this.syncPlayerTimer <= 0) {
      this.syncPlayerTimer = 0.18;
      this.refreshUser();
    }

    this.updateUser(dt);
    this.updateAI(dt);
    this.integratePlayers(dt);
    this.simulateBall(dt);
    this.updatePossession(dt);
    this.trackStats(dt);
  }

  private menuIdle(dt: number) {
    for (const p of this.players) {
      p.speed = damp(p.speed, 0, 5, dt);
      p.facing = dampAngle(p.facing, p.team === "home" ? Math.PI / 2 : -Math.PI / 2, 1.4, dt);
      p.kickAnim = Math.max(0, p.kickAnim - dt);
    }
  }

  private giveKickoffPossession() {
    const takers = this.players.filter(
      (p) => p.team === this.kickoffTeam && p.role !== "gk",
    );
    if (!takers.length) return;
    const taker = takers.reduce((a, b) =>
      dist2(a.pos, this.ball.pos) <= dist2(b.pos, this.ball.pos) ? a : b,
    );
    this.ball.ownerId = taker.id;
    this.ball.lastKickerId = taker.id;
    this.ball.lastKickerTeam = taker.team;
    this.ball.lastKickTime = this.time;
    this.ball.height = BALL.radius;
    this.ball.vel = { x: 0, z: 0 };
    this.ball.vy = 0;
    this.ball.pos = add(taker.pos, scale(fromAngle(taker.facing), 0.48));
    taker.facing = angleOf(norm(sub({ x: 0, z: 0 }, taker.pos)));
    this.kickoffGrace = 1.1;
    this.refreshUser(true);
  }

  private simulatePlayerTimers(dt: number) {
    for (const p of this.players) {
      p.kickAnim = Math.max(0, p.kickAnim - dt);
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.diveTimer = Math.max(0, p.diveTimer - dt);
      p.speed = len(p.vel);
    }
  }

  private refreshUser(force = false) {
    const homeOwner = this.players.find((p) => p.id === this.ball.ownerId && p.team === "home");
    const candidates = this.players.filter((p) => p.team === "home" && p.role !== "gk");
    if (!candidates.length) return;
    let next: Player;
    if (homeOwner && homeOwner.role !== "gk") {
      next = homeOwner;
    } else {
      next = candidates.reduce((a, b) =>
        dist2(a.pos, this.ball.pos) <= dist2(b.pos, this.ball.pos) ? a : b,
      );
    }
    const current = this.players.find((p) => p.isUser);
    if (!force && current && current.id !== next.id && !homeOwner) {
      const currentD = dist(current.pos, this.ball.pos);
      const nextD = dist(next.pos, this.ball.pos);
      if (currentD <= nextD + 1.35) {
        this.userPlayerId = current.id;
        return;
      }
    }
    this.userPlayerId = next.id;
    for (const p of this.players) p.isUser = p.id === next.id;
  }

  // ------------------------------------------------------------------ user

  private updateUser(dt: number) {
    const p = this.players.find((q) => q.id === this.userPlayerId);
    if (!p) return;
    p.stamina = clamp(p.stamina, 0, 1);
    const move = input.move();
    const moving = move.x !== 0 || move.z !== 0;
    const sprint = input.sprintHeld && p.stamina > 0.06 && moving;
    if (sprint) p.stamina = Math.max(0, p.stamina - dt * 0.26);
    else p.stamina = Math.min(1, p.stamina + dt * 0.16);

    const baseSpeed = ROLES[p.role].speed;
    const speed = baseSpeed * (sprint ? 1.34 : 1) * (this.charging ? 0.46 : 1);
    if (moving && p.stun <= 0) {
      const dir = norm(move);
      p.vel.x = damp(p.vel.x, dir.x * speed, 11, dt);
      p.vel.z = damp(p.vel.z, dir.z * speed, 11, dt);
      p.facing = dampAngle(p.facing, angleOf(dir), 12, dt);
    } else {
      p.vel.x = damp(p.vel.x, 0, 7, dt);
      p.vel.z = damp(p.vel.z, 0, 7, dt);
      if (p.stun <= 0) {
        const look = this.charging
          ? norm(sub({ x: targetGoalX(p.team), z: 0 }, p.pos))
          : norm(sub(this.ball.pos, p.pos));
        if (len(look) > 0.1) p.facing = dampAngle(p.facing, angleOf(look), 5, dt);
      }
    }

    if (this.ball.ownerId !== p.id && this.charging) {
      this.charging = false;
      this.charge = 0;
    }

    if (input.shootPressed) {
      if (this.ball.ownerId === p.id) {
        this.charging = true;
        this.charge = 0.1;
      } else {
        this.attemptTackle(p);
      }
    }
    if (this.charging) {
      this.charge = Math.min(1, this.charge + dt / 0.82);
      if (input.shootReleased) {
        this.userShoot(p, this.charge);
        this.charging = false;
        this.charge = 0;
      }
    }
    if (input.passPressed && this.ball.ownerId === p.id) {
      this.userPass(p);
    }
  }

  private userShoot(p: Player, charge: number) {
    const power = clamp(0.3 + charge * 0.7, 0.3, 1);
    const dir = dirOf(p.team);
    const move = input.move();
    const goalZ =
      move.z < -0.2
        ? -PITCH.goalWidth / 2 + 0.55
        : move.z > 0.2
          ? PITCH.goalWidth / 2 - 0.55
          : clamp(p.pos.z * 0.12, -0.65, 0.65);
    const goal = { x: dir * PITCH.halfLength, z: goalZ };
    const aim = norm(sub(goal, p.pos));
    const spread = (Math.random() * 2 - 1) * (0.035 + power * 0.035);
    const c = Math.cos(spread);
    const s = Math.sin(spread);
    const rotated = { x: aim.x * c - aim.z * s, z: aim.x * s + aim.z * c };
    const speed = 13 + power * 14;
    this.kickBall(p, rotated, speed, power > 0.78 ? (power - 0.78) * 7 : 0, true);
    this.shake = Math.max(this.shake, 0.18 + power * 0.4);
  }

  private userPass(p: Player) {
    const mate = this.bestPassTarget(p);
    if (!mate) {
      const aim = norm(add(fromAngle(p.facing), scale(norm(sub(this.ball.pos, p.pos)), 0.2)));
      this.kickBall(p, aim, 11, 0, false, "pass");
      return;
    }
    const lead = scale(mate.vel, 0.24);
    const target = add(mate.pos, lead);
    const d = dist(p.pos, target);
    const aim = norm(sub(target, p.pos));
    const speed = clamp(8.5 + d * 0.72, 9, 19.5);
    this.kickBall(p, aim, speed, 0, false, "pass");
  }

  private bestPassTarget(p: Player) {
    const dir = dirOf(p.team);
    const attack = { x: dir, z: 0 };
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.team !== p.team || mate.id === p.id) continue;
      const to = sub(mate.pos, p.pos);
      const d = len(to);
      if (d < 1.5 || d > 22) continue;
      const forward = dot(norm(to), attack);
      const nearest = this.nearestOpponent(mate.pos, p.team, 18);
      const openness = nearest ? Math.min(dist(nearest.pos, mate.pos), 6) : 6;
      const behind = mate.role === "gk" ? -4 : 0;
      const score = forward * 4 + openness * 0.55 - d * 0.1 + behind;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private attemptTackle(p: Player) {
    if (p.tackleCooldown > 0) return;
    p.tackleCooldown = 0.62;
    p.tackleTimer = 0.28;
    p.vel.x += Math.sin(p.facing) * 1.6;
    p.vel.z += Math.cos(p.facing) * 1.6;
    const owner = this.playerById(this.ball.ownerId);
    if (owner && owner.team !== p.team && dist(owner.pos, p.pos) < 1.25) {
      const chance = 0.72;
      if (Math.random() < chance) {
        this.ball.ownerId = null;
        this.ball.lastKickerId = p.id;
        this.ball.lastKickerTeam = p.team;
        this.ball.lastKickTime = this.time;
        this.ball.vel = scale(norm(sub(owner.pos, p.pos)), 3.5 + Math.random() * 3);
        owner.stun = 0.38;
        p.kickAnim = 0.2;
        this.emit("tackle", p.pos, { power: 1 });
        this.fx("tackle", p.pos, { power: 1 });
        this.shake = Math.max(this.shake, 0.2);
        return;
      }
      owner.stun = 0.16;
    }
    if (!owner && dist(this.ball.pos, p.pos) < 1.05 && this.ball.height < 0.6) {
      this.kickBall(p, norm(sub(this.ball.pos, p.pos)), 7, 0, false, "pass");
    }
    this.emit("tackle", p.pos, { power: 0.4 });
  }

  // -------------------------------------------------------------------- AI

  private updateAI(dt: number) {
    const b = this.ball;
    const owner = this.playerById(b.ownerId);
    const possessionTeam = owner ? owner.team : null;

    for (const p of this.players) {
      p.thinkTimer -= dt;
      p.kickAnim = Math.max(0, p.kickAnim - dt);
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.diveTimer = Math.max(0, p.diveTimer - dt);

      if (p.isUser || p.role === "gk") continue;
      if (p.stun > 0) {
        p.vel.x = damp(p.vel.x, 0, 4, dt);
        p.vel.z = damp(p.vel.z, 0, 4, dt);
        continue;
      }
      if (p.thinkTimer <= 0) {
        p.thinkTimer = DIFFICULTY[this.difficulty].reaction * (0.7 + Math.random() * 0.6);
        if (owner && owner.id === p.id) {
          this.carrierDecision(p);
        }
      }

      let target: Vec2;
      let speedMul = 1;
      if (owner && owner.id === p.id) {
        target = this.carrierMoveTarget(p);
        speedMul = 1;
        p.attacking = true;
      } else if (possessionTeam === p.team) {
        target = this.attackShape(p);
        speedMul = p.role === "fw" ? 1.02 : 0.94;
        p.attacking = true;
      } else if (possessionTeam && possessionTeam !== p.team) {
        const dir = dirOf(p.team);
        const defendingDeep = b.pos.x * dir < 1.5;
        const mates = this.players
          .filter((q) => q.team === p.team && q.role !== "gk")
          .sort((a, b2) => dist2(a.pos, b.pos) - dist2(b2.pos, b.pos));
        const rank = mates.findIndex((q) => q.id === p.id);
        if (rank === 0) {
          target = this.chaseTarget();
          speedMul = 1.18;
        } else if (rank === 1 && defendingDeep) {
          target = this.coverTarget(p.team, owner ?? null);
          speedMul = 1.12;
        } else {
          target = this.defendShape(p, owner ?? null);
          speedMul = 0.98;
        }
        p.attacking = false;
      } else {
        const chaser = this.closestToBall(p.team, false);
        if (chaser && chaser.id === p.id) {
          target = this.chaseTarget();
          speedMul = 1.08;
        } else {
          target = this.looseShape(p);
          speedMul = 0.9;
        }
        p.attacking = false;
      }

      this.steer(p, target, speedMul, dt);
    }

    for (const p of this.players) {
      if (p.role === "gk") this.updateGoalkeeper(p, dt);
    }
  }

  private carrierDecision(p: Player) {
    const dir = dirOf(p.team);
    const goalDist = Math.hypot(targetGoalX(p.team) - p.pos.x, p.pos.z);
    const diff = DIFFICULTY[this.difficulty];
    if (goalDist < diff.shootRange && p.kickCooldown <= 0 && p.diveTimer <= 0) {
      const angleOk = Math.abs(p.pos.z) < 8.4;
      if (angleOk && Math.random() < diff.shootWill) {
        const enemyGk = this.players.find((q) => q.team !== p.team && q.role === "gk");
        const aimZ = enemyGk && enemyGk.pos.z > 0 ? -1.2 : 1.2;
        const goal = { x: targetGoalX(p.team) + dir * 0.25, z: aimZ };
        const aim = norm(sub(goal, p.pos));
        const spread = (Math.random() * 2 - 1) * diff.spread * 3;
        const c = Math.cos(spread);
        const s = Math.sin(spread);
        const rotated = { x: aim.x * c - aim.z * s, z: aim.x * s + aim.z * c };
        this.kickBall(p, rotated, 16 + Math.random() * 7, Math.random() < 0.22 ? 3 : 0, true);
        return;
      }
    }
    const pressure = this.nearestOpponent(p.pos, p.team, 3.2);
    if (pressure && dist(pressure.pos, p.pos) < 2.3 && Math.random() < 0.55) {
      const mate = this.bestPassTarget(p);
      if (mate) {
        const lead = scale(mate.vel, 0.2);
        const aim = norm(sub(add(mate.pos, lead), p.pos));
        const d = dist(p.pos, mate.pos);
        this.kickBall(p, aim, clamp(9 + d * 0.7, 9, 20), 0, false, "pass");
        return;
      }
    }
  }

  private carrierMoveTarget(p: Player) {
    const goal = { x: targetGoalX(p.team), z: 0 };
    const nearest = this.nearestOpponent(p.pos, p.team, 8);
    let target = goal;
    if (nearest) {
      const away = norm(sub(p.pos, nearest.pos));
      target = add(goal, scale(away, 2.4));
      target = add(target, { x: 0, z: Math.sign(p.pos.z || 1) * 1.2 });
    } else {
      target = add(goal, { x: 0, z: clamp(p.pos.z * 0.3, -1.6, 1.6) });
    }
    target.z = clamp(target.z, -6.4, 6.4);
    return target;
  }

  private attackShape(p: Player) {
    const dir = dirOf(p.team);
    const b = this.ball;
    const advance = clamp((b.pos.x * dir) / PITCH.halfLength, -1, 1);
    const baseX = p.base.x * dir;
    let x = baseX + dir * (2.2 + (advance + 1) * 2.8);
    let z = p.base.z + (b.pos.z - p.base.z) * 0.22;
    if (p.role === "fw") {
      x = dir * clamp(advance * 11 + 5, 4, 13.2);
      z = clamp((p.number === 9 ? 1.15 : -1.15) + b.pos.z * 0.42, -6.6, 6.6);
    } else if (p.role === "mf") {
      x = baseX + dir * (2.8 + advance * 3.2);
      z = b.pos.z * 0.4 + (p.base.z - 0.2) * 0.6;
    } else {
      x = baseX + dir * (1.8 + advance * 2.2);
    }
    const owner = this.playerById(b.ownerId);
    if (owner && owner.team === p.team && owner.id !== p.id) {
      const d = Math.hypot(x - owner.pos.x, z - owner.pos.z);
      if (d < 2.2) z += z >= owner.pos.z ? 2.2 : -2.2;
    }
    return {
      x: clamp(x, -PITCH.halfLength + 1.2, PITCH.halfLength - 1.2),
      z: clamp(z, -PITCH.halfWidth + 1.2, PITCH.halfWidth - 1.2),
    };
  }

  private coverTarget(team: TeamId, owner: Player | null): Vec2 {
    const threat = owner ? owner.pos : this.ball.pos;
    const goal = { x: ownGoalX(team), z: 0 };
    const toGoal = norm(sub(goal, threat));
    return {
      x: clamp(threat.x + toGoal.x * 2.4, -PITCH.halfLength + 1, PITCH.halfLength - 1),
      z: clamp(threat.z + toGoal.z * 2.4, -PITCH.halfWidth + 1, PITCH.halfWidth - 1),
    };
  }

  private defendShape(p: Player, owner: Player | null) {
    const dir = dirOf(p.team);
    const b = this.ball;
    const threat = owner ? owner.pos : b.pos;
    const goal = { x: ownGoalX(p.team), z: 0 };
    const toGoal = norm(sub(goal, threat));
    const line = add(threat, scale(toGoal, clamp(dist(threat, goal) * 0.36, 2.8, 6.5)));
    const base = { x: p.base.x * dir, z: p.base.z };
    let target = {
      x: base.x * 0.45 + line.x * 0.55 - dir * 1.1,
      z: base.z * 0.5 + line.z * 0.5,
    };
    if (p.role === "fw") {
      target = { x: clamp(b.pos.x - dir * 1.8, -10, 10), z: clamp(b.pos.z + 1.5, -7, 7) };
    }
    const nearest = this.nearestOpponent(p.pos, p.team, 7);
    if (nearest && p.role !== "fw" && dist(nearest.pos, threat) > 1.5) {
      target.x = target.x * 0.85 + nearest.pos.x * 0.15;
      target.z = target.z * 0.85 + nearest.pos.z * 0.15;
    }
    return {
      x: clamp(target.x, -PITCH.halfLength + 1, PITCH.halfLength - 1),
      z: clamp(target.z, -PITCH.halfWidth + 1, PITCH.halfWidth - 1),
    };
  }

  private looseShape(p: Player) {
    const dir = dirOf(p.team);
    const base = { x: p.base.x * dir, z: p.base.z };
    const pull = p.role === "fw" ? 0.34 : 0.2;
    return {
      x: clamp(
        base.x * (1 - pull) + this.ball.pos.x * pull,
        -PITCH.halfLength + 1,
        PITCH.halfLength - 1,
      ),
      z: clamp(
        base.z * (1 - pull) + this.ball.pos.z * pull,
        -PITCH.halfWidth + 1,
        PITCH.halfWidth - 1,
      ),
    };
  }

  private chaseTarget(): Vec2 {
    const b = this.ball;
    if (b.ownerId) {
      const owner = this.playerById(b.ownerId);
      if (owner) {
        return add(owner.pos, scale(owner.vel, 0.16));
      }
    }
    return add(b.pos, scale(b.vel, 0.22));
  }

  private updateGoalkeeper(p: Player, dt: number) {
    const dir = dirOf(p.team);
    const goalX = ownGoalX(p.team) + dir * 0.52;
    const b = this.ball;
    const owner = this.playerById(b.ownerId);
    const diff = DIFFICULTY[this.difficulty];
    const skill = p.team === "away" ? diff.gkSkill * 1.06 : 0.84;

    if (b.ownerId === p.id) {
      p.holdTimer -= dt;
      p.vel.x = damp(p.vel.x, 0, 8, dt);
      p.vel.z = damp(p.vel.z, 0, 8, dt);
      p.facing = dampAngle(p.facing, angleOf(norm(sub(b.pos, p.pos))), 6, dt);
      if (p.holdTimer <= 0) {
        const mate = this.bestPassTarget(p);
        if (mate) {
          const aim = norm(sub(mate.pos, p.pos));
          this.kickBall(p, aim, 13, 0, false, "pass");
        } else {
          this.kickBall(p, { x: dir, z: 0 }, 17, 2.4, false, "pass");
        }
      }
      return;
    }

    if (p.diveTimer > 0) {
      p.vel.z = damp(p.vel.z, p.dive * 8.4, 9, dt);
      p.vel.x = damp(p.vel.x, 0, 5, dt);
      p.pos.z = clamp(p.pos.z, -PITCH.goalWidth / 2 + 0.25, PITCH.goalWidth / 2 - 0.25);
      return;
    }

    if (!b.ownerId && b.vel.x * dir < -6 && p.tackleCooldown <= 0) {
      const dx = goalX - b.pos.x;
      const vx = b.vel.x;
      if (Math.abs(vx) > 0.1) {
        const t = dx / vx;
        if (t > 0.04 && t < 0.95) {
          const predZ = b.pos.z + b.vel.z * t;
          if (Math.abs(predZ) < 2.5) {
            const reach = 1.0 + skill * 0.95;
            if (Math.abs(predZ - p.pos.z) > 0.1 && Math.abs(predZ - p.pos.z) < reach) {
              if (Math.random() < dt * 24 * skill) {
                p.dive = Math.sign(predZ - p.pos.z) || 1;
                p.diveTimer = 0.55;
                p.tackleCooldown = 1.1;
                return;
              }
            }
          }
        }
      }
    }

    let targetX = goalX;
    let targetZ = clamp(b.pos.z * 0.78, -1.85, 1.85);
    const ballDist = dist(b.pos, { x: ownGoalX(p.team), z: 0 });
    if (ballDist < 5.2 && b.height < 1.1 && (!owner || owner.team !== p.team)) {
      const canRush = !owner || ballDist < 3.1;
      if (canRush) {
        targetX = clamp(
          lerpTo(goalX, b.pos.x, 0.55),
          Math.min(goalX, -dir * 2.5),
          Math.max(goalX, -dir * 2.5),
        );
        targetZ = clamp(b.pos.z * 0.85, -1.9, 1.9);
      }
    }
    if (owner && owner.team !== p.team) {
      targetZ = clamp(owner.pos.z * 0.82, -1.85, 1.85);
    }
    this.steer(p, { x: targetX, z: targetZ }, 1.02, dt, 8);
    p.facing = dampAngle(p.facing, angleOf(norm(sub(b.pos, p.pos))), 5, dt);
  }

  private steer(p: Player, target: Vec2, speedMul: number, dt: number, accel = 7) {
    const d = sub(target, p.pos);
    const l = len(d);
    const diff = DIFFICULTY[this.difficulty];
    const teamMul = p.team === "away" ? diff.speed : 1.04;
    const max = ROLES[p.role].speed * teamMul * speedMul;
    let desired = { x: 0, z: 0 };
    if (l > 0.18) {
      const arrival = clamp(l / 1.1, 0.15, 1);
      desired = scale(norm(d), max * arrival);
    }
    p.vel.x = damp(p.vel.x, desired.x, accel, dt);
    p.vel.z = damp(p.vel.z, desired.z, accel, dt);
    p.target = target;
    if (len(p.vel) > 0.5) p.facing = dampAngle(p.facing, angleOf(p.vel), 8, dt);
  }

  // -------------------------------------------------------------- integrate

  private integratePlayers(dt: number) {
    for (const p of this.players) {
      if (p.isUser && (this.phase === "playing" || this.phase === "kickoff")) {
        // user already steered in updateUser
      }
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
      p.pos.x = clamp(p.pos.x, -PITCH.halfLength + 0.45, PITCH.halfLength - 0.45);
      p.pos.z = clamp(p.pos.z, -PITCH.halfWidth + 0.45, PITCH.halfWidth - 0.45);
      p.speed = len(p.vel);
    }

    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const min = a.radius + b.radius;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.0001 && d < min) {
          const push = (min - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.pos.x -= nx * push;
          a.pos.z -= nz * push;
          b.pos.x += nx * push;
          b.pos.z += nz * push;
          const rel = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
          if (rel < 0) {
            const imp = rel * 0.35;
            a.vel.x += nx * imp;
            a.vel.z += nz * imp;
            b.vel.x -= nx * imp;
            b.vel.z -= nz * imp;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------- ball

  private simulateBall(dt: number) {
    const b = this.ball;
    const prevX = b.pos.x;
    const prevZ = b.pos.z;

    if (b.ownerId) {
      const owner = this.playerById(b.ownerId);
      if (!owner || dist(owner.pos, b.pos) > 1.45 || owner.stun > 0) {
        b.ownerId = null;
      } else {
        const ahead = 0.44 + Math.min(owner.speed, 7) * 0.052;
        const dir = fromAngle(owner.facing);
        const target = add(owner.pos, scale(dir, ahead));
        const desired = scale(sub(target, b.pos), 14);
        const max = 13.5;
        const dl = len(desired);
        const clamped = dl > max ? scale(norm(desired), max) : desired;
        b.vel.x = damp(b.vel.x, clamped.x, 16, dt);
        b.vel.z = damp(b.vel.z, clamped.z, 16, dt);
        b.pos.x += b.vel.x * dt;
        b.pos.z += b.vel.z * dt;
        b.height = damp(b.height, BALL.radius, 18, dt);
        b.vy = 0;
        b.roll.x = b.vel.x;
        b.roll.z = b.vel.z;
        this.clampOwnedBall(b);
        return;
      }
    }

    b.pos.x += b.vel.x * dt;
    b.pos.z += b.vel.z * dt;
    b.height += b.vy * dt;
    b.vy -= BALL.gravity * dt;
    if (b.height <= BALL.radius) {
      b.height = BALL.radius;
      if (b.vy < -1.1) {
        b.vy = -b.vy * BALL.bounce;
        b.vel.x *= 0.92;
        b.vel.z *= 0.92;
      } else {
        b.vy = 0;
      }
    }
    const drag = b.height > BALL.radius + 0.25 ? BALL.airDrag : BALL.groundDrag;
    const decay = Math.exp(-drag * dt);
    b.vel.x *= decay;
    b.vel.z *= decay;
    if (Math.hypot(b.vel.x, b.vel.z) < 0.12) {
      b.vel.x = 0;
      b.vel.z = 0;
    }
    b.roll.x = b.vel.x;
    b.roll.z = b.vel.z;

    this.ballWallCollisions(b);
    this.ballPostCollisions(b);
    this.ballPlayerCollisions(b);

    if (this.phase === "playing" && !b.ownerId) {
      this.goalCheck(b, prevX, prevZ);
    }
  }

  private clampOwnedBall(b: Ball) {
    b.pos.x = clamp(b.pos.x, -PITCH.halfLength + 0.2, PITCH.halfLength - 0.2);
    b.pos.z = clamp(b.pos.z, -PITCH.halfWidth + 0.2, PITCH.halfWidth - 0.2);
  }

  private ballWallCollisions(b: Ball) {
    const zLimit = PITCH.wallZ - BALL.radius;
    if (b.pos.z > zLimit) {
      b.pos.z = zLimit;
      b.vel.z = -Math.abs(b.vel.z) * 0.66;
      this.wallImpact(b);
    } else if (b.pos.z < -zLimit) {
      b.pos.z = -zLimit;
      b.vel.z = Math.abs(b.vel.z) * 0.66;
      this.wallImpact(b);
    }
    const xLimit = PITCH.wallX - BALL.radius;
    const inMouth = Math.abs(b.pos.z) < PITCH.goalWidth / 2 - BALL.radius;
    const overBar = b.height > PITCH.goalHeight - BALL.radius;
    if (b.pos.x > xLimit) {
      if (inMouth && this.phase === "playing" && !overBar) {
        // the ball is crossing the goal line; goalCheck() owns this case
      } else if (inMouth && this.phase !== "playing") {
        b.pos.x = Math.min(b.pos.x, PITCH.halfLength + PITCH.netDepth - 0.15);
        b.vel.x *= 0.8;
      } else {
        b.pos.x = xLimit;
        b.vel.x = -Math.abs(b.vel.x) * 0.64;
        this.wallImpact(b);
      }
    } else if (b.pos.x < -xLimit) {
      if (inMouth && this.phase === "playing" && !overBar) {
        // goal line crossing
      } else if (inMouth && this.phase !== "playing") {
        b.pos.x = Math.max(b.pos.x, -(PITCH.halfLength + PITCH.netDepth - 0.15));
        b.vel.x *= 0.8;
      } else {
        b.pos.x = -xLimit;
        b.vel.x = Math.abs(b.vel.x) * 0.64;
        this.wallImpact(b);
      }
    }
  }

  private wallImpact(b: Ball) {
    if (Math.hypot(b.vel.x, b.vel.z) > 5) {
      this.emit("wall", b.pos, { power: Math.min(1, Math.hypot(b.vel.x, b.vel.z) / 25) });
      this.fx("wall", b.pos, { height: b.height, power: 0.5 });
    }
  }

  private ballPostCollisions(b: Ball) {
    if (b.height > PITCH.goalHeight) return;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * PITCH.halfLength;
        const pz = sz * (PITCH.goalWidth / 2);
        const dx = b.pos.x - px;
        const dz = b.pos.z - pz;
        const d = Math.hypot(dx, dz);
        const rr = BALL.radius + 0.07;
        if (d < rr && d > 0.0001) {
          const nx = dx / d;
          const nz = dz / d;
          b.pos.x = px + nx * rr;
          b.pos.z = pz + nz * rr;
          const vn = b.vel.x * nx + b.vel.z * nz;
          if (vn < 0) {
            b.vel.x -= 2 * vn * nx * 0.82;
            b.vel.z -= 2 * vn * nz * 0.82;
            this.emit("post", b.pos, { power: 0.8 });
            this.fx("post", b.pos, { height: b.height, power: 0.8 });
            this.shake = Math.max(this.shake, 0.28);
          }
        }
      }
    }
  }

  private ballPlayerCollisions(b: Ball) {
    if (this.phase !== "playing" && this.phase !== "celebrating") return;
    if (b.height > 1.3) return;
    for (const p of this.players) {
      if (b.ownerId === p.id) continue;
      const dx = b.pos.x - p.pos.x;
      const dz = b.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      const rr = p.radius + BALL.radius + (p.role === "gk" ? 0.16 : 0);
      if (d >= rr || d < 0.0001) continue;
      const nx = dx / d;
      const nz = dz / d;
      b.pos.x = p.pos.x + nx * rr;
      b.pos.z = p.pos.z + nz * rr;
      const speed = Math.hypot(b.vel.x, b.vel.z);
      if (p.role === "gk") {
        if (speed > 4 || !b.ownerId) {
          b.ownerId = null;
          const outward = norm({ x: b.pos.x - ownGoalX(p.team), z: b.pos.z });
          b.vel.x = outward.x * Math.max(7, speed * 0.5);
          b.vel.z = outward.z * Math.max(7, speed * 0.5) + (Math.random() - 0.5) * 4;
          b.vy = 2.2;
          b.height = Math.max(b.height, 0.25);
          this.emit("save", p.pos, { power: clamp(speed / 25, 0, 1) });
          this.fx("save", p.pos, { height: 0.6, power: 1 });
          this.shake = Math.max(this.shake, 0.35);
          p.dive = Math.sign(nz) || 1;
          p.diveTimer = 0.4;
          p.kickAnim = 0.3;
        }
        continue;
      }
      const vn = b.vel.x * nx + b.vel.z * nz;
      if (vn < 0) {
        b.vel.x -= 1.4 * vn * nx;
        b.vel.z -= 1.4 * vn * nz;
      }
      b.vel.x *= 0.82;
      b.vel.z *= 0.82;
    }
  }

  private goalCheck(b: Ball, prevX: number, prevZ: number) {
    const line = PITCH.halfLength;
    const insideMouth = Math.abs(b.pos.z) < PITCH.goalWidth / 2 - BALL.radius * 0.4;
    if (!insideMouth || b.height > PITCH.goalHeight - BALL.radius) return;
    const crossedRight = prevX <= line && b.pos.x > line;
    const crossedLeft = prevX >= -line && b.pos.x < -line;
    if (crossedRight) {
      this.scoreGoal("home");
    } else if (crossedLeft) {
      this.scoreGoal("away");
    } else if (Math.abs(prevZ) < 11 && Math.abs(b.pos.x) > line + 0.6) {
      // safety net for tunnelling at very high speed
      if (b.pos.x > line) this.scoreGoal("home");
      else if (b.pos.x < -line) this.scoreGoal("away");
    }
  }

  private scoreGoal(team: TeamId) {
    this.goalLog.push({
      team,
      clock: this.clock,
      x: this.ball.pos.x,
      z: this.ball.pos.z,
      owner: this.ball.lastKickerId,
    });
    if (this.goalLog.length > 30) this.goalLog.shift();
    this.score[team] += 1;
    this.goalTeam = team;
    this.phase = "celebrating";
    this.celebration = 2.8;
    this.kickoffTeam = otherTeam(team);
    this.charging = false;
    this.charge = 0;
    this.shake = 1;
    this.ball.ownerId = null;
    this.ball.vel = scale(norm(this.ball.vel), Math.max(4, Math.min(12, len(this.ball.vel))));
    this.emit("goal", { x: -dirOf(team) * PITCH.halfLength, z: this.ball.pos.z }, { team });
    this.fx("goal", { x: this.ball.pos.x, z: this.ball.pos.z }, { team });
    for (let i = 0; i < 2; i++) {
      this.fx("confetti", {
        x: this.ball.pos.x + (Math.random() - 0.5) * 5,
        z: this.ball.pos.z + (Math.random() - 0.5) * 5,
      }, { team });
    }
  }

  private endMatch() {
    this.clock = 0;
    this.phase = "ended";
    this.charging = false;
    this.charge = 0;
    this.fx("confetti", { x: 0, z: 0 }, {});
  }

  // -------------------------------------------------------------- possession

  private updatePossession(dt: number) {
    const b = this.ball;
    const owner = this.playerById(b.ownerId);
    if (owner) {
      if (dist(owner.pos, b.pos) > 1.42 || owner.stun > 0.05) {
        b.ownerId = null;
      }
    }

    if (!b.ownerId) {
      const speed = Math.hypot(b.vel.x, b.vel.z);
      if (b.height < 0.55 && speed < 13) {
        let best: Player | null = null;
        let bestD = Infinity;
        for (const p of this.players) {
          if (p.stun > 0.05) continue;
          if (p.id === b.lastKickerId && this.time - b.lastKickTime < 0.28) continue;
          const reach = p.role === "gk" ? 0.72 : 0.64;
          const d = dist(p.pos, b.pos);
          if (d < reach && d < bestD) {
            best = p;
            bestD = d;
          }
        }
        if (best) {
          b.ownerId = best.id;
          b.vel.x *= 0.25;
          b.vel.z *= 0.25;
          b.height = BALL.radius;
          b.vy = 0;
          if (best.role === "gk") best.holdTimer = 0.85;
          this.emit("pickup", best.pos, { team: best.team });
        }
      }
    }

    const holder = this.playerById(b.ownerId);
    if (!holder) return;
    if (this.kickoffGrace > 0) return;
    for (const p of this.players) {
      if (p.team === holder.team || p.stun > 0 || p.tackleCooldown > 0) continue;
      if (p.isUser) continue;
      if (dist(p.pos, holder.pos) < 0.82 && this.phase === "playing") {
        const facing = dot(fromAngle(p.facing), norm(sub(holder.pos, p.pos)));
        if (facing < 0.05) continue;
        let skill = p.team === "away" ? DIFFICULTY[this.difficulty].tackleSkill : 0.55;
        if (holder.isUser) skill *= 0.58;
        const shield = clamp(1.15 - Math.hypot(holder.vel.x, holder.vel.z) * 0.09, 0.52, 1.1);
        if (Math.random() < dt * 1.8 * skill * shield) {
          b.ownerId = null;
          b.lastKickerId = p.id;
          b.lastKickerTeam = p.team;
          b.lastKickTime = this.time;
          b.vel = scale(norm(sub(holder.pos, p.pos)), 3.4 + Math.random() * 2);
          holder.stun = 0.35;
          p.tackleTimer = 0.25;
          p.tackleCooldown = 0.7;
          this.emit("tackle", p.pos, { power: 0.8 });
          this.fx("tackle", p.pos, { power: 0.8 });
        }
      }
    }
  }

  private trackStats(dt: number) {
    const owner = this.playerById(this.ball.ownerId);
    if (owner) {
      if (owner.team === "home") this.stats.possessionHome += dt;
      else this.stats.possessionAway += dt;
    }
  }

  // ------------------------------------------------------------------- kick

  private kickBall(
    p: Player,
    dir: Vec2,
    speed: number,
    loft: number,
    countShot: boolean,
    kind: "kick" | "pass" = "kick",
  ) {
    const d = norm(dir);
    if (len(d) < 0.01) return;
    const b = this.ball;
    b.ownerId = null;
    b.lastKickerId = p.id;
    b.lastKickerTeam = p.team;
    b.lastKickTime = this.time;
    b.pos.x = p.pos.x + d.x * (p.radius + BALL.radius + 0.03);
    b.pos.z = p.pos.z + d.z * (p.radius + BALL.radius + 0.03);
    b.height = Math.max(BALL.radius, 0.06);
    b.vel.x = d.x * speed + p.vel.x * 0.18;
    b.vel.z = d.z * speed + p.vel.z * 0.18;
    b.vy = loft;
    p.kickAnim = 0.3;
    p.kickCooldown = kind === "kick" ? 0.28 : 0.18;
    p.facing = angleOf(d);
    if (countShot) {
      if (p.team === "home") this.stats.shotsHome += 1;
      else this.stats.shotsAway += 1;
    }
    this.emit(kind, p.pos, { power: clamp(speed / 26, 0, 1), team: p.team });
    this.fx(kind === "kick" ? "kick" : "tackle", p.pos, {
      power: clamp(speed / 26, 0, 1),
      height: 0.18,
    });
  }

  // ------------------------------------------------------------------ utils

  playerById(id: string | null | undefined) {
    if (!id) return null;
    return this.players.find((p) => p.id === id) ?? null;
  }

  private closestToBall(team: TeamId, includeGk: boolean) {
    let best: Player | null = null;
    let bestD = Infinity;
    const target = add(this.ball.pos, scale(this.ball.vel, 0.1));
    for (const p of this.players) {
      if (p.team !== team) continue;
      if (!includeGk && p.role === "gk") continue;
      const d = dist2(p.pos, target);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private nearestOpponent(pos: Vec2, team: TeamId, maxDist: number) {
    let best: Player | null = null;
    let bestD = maxDist;
    for (const p of this.players) {
      if (p.team === team) continue;
      const d = dist(p.pos, pos);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private emit(kind: MatchEvent["kind"], pos: Vec2, extra: Partial<MatchEvent> = {}) {
    this.audioEvents.push({ kind, pos: { ...pos }, ...extra });
    if (this.audioEvents.length > 48) this.audioEvents.shift();
  }

  private fx(kind: FxEvent["kind"], pos: Vec2, extra: Partial<FxEvent> = {}) {
    this.fxEvents.push({ kind, pos: { ...pos }, ...extra });
    if (this.fxEvents.length > 64) this.fxEvents.shift();
  }

  drainAudio(): MatchEvent[] {
    const out = this.audioEvents;
    this.audioEvents = [];
    return out;
  }

  drainFx(): FxEvent[] {
    const out = this.fxEvents;
    this.fxEvents = [];
    return out;
  }

  get userPlayer() {
    return this.playerById(this.userPlayerId);
  }

  get possessionTeam(): TeamId | null {
    return this.playerById(this.ball.ownerId)?.team ?? null;
  }

  get countdown() {
    if (this.phase !== "kickoff") return 0;
    return Math.max(1, Math.ceil(this.kickoffTimer / 0.6));
  }

  snapshot(): MatchSnapshot {
    const possession = this.possessionTeam;
    const user = this.userPlayer;
    return {
      phase: this.phase,
      scoreHome: this.score.home,
      scoreAway: this.score.away,
      clock: this.clock,
      userPlayerId: this.userPlayerId,
      userNumber: user?.number ?? 9,
      userRole: user?.role ?? "fw",
      possession,
      stamina: user ? user.stamina : 1,
      power: this.charge,
      charging: this.charging,
      goalTeam: this.goalTeam,
      shotsHome: this.stats.shotsHome,
      shotsAway: this.stats.shotsAway,
      possessionHome: this.stats.possessionHome,
      possessionAway: this.stats.possessionAway,
      countdown: this.countdown,
      minimap: {
        players: this.players.map((p) => ({
          x: p.pos.x,
          z: p.pos.z,
          team: p.team,
          role: p.role,
          user: p.isUser,
        })),
        ball: { x: this.ball.pos.x, z: this.ball.pos.z },
      },
    };
  }
}

function lerpTo(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export const teamColor = (team: TeamId) => TEAMS[team].primary;
