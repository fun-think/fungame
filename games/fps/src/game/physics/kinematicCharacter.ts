import type { RapierContext } from "@react-three/rapier";
import { Vector3 } from "three";
import { PLAYER } from "../config/gameplay";

type World = RapierContext["world"];
type CharacterBody = ReturnType<World["createRigidBody"]>;
type CharacterCollider = ReturnType<World["createCollider"]>;
type CharacterController = ReturnType<World["createCharacterController"]>;

export interface CharacterPhysicsContext {
  world: World;
  rapier: RapierContext["rapier"];
}

export interface KinematicCharacterOptions {
  position: Vector3;
  radius: number;
  totalHeight: number;
  collisionGroups: number;
  jumpSpeed?: number;
  gravity?: number;
  applyImpulsesToDynamicBodies?: boolean;
}

export interface CharacterStepResult {
  position: Vector3;
  grounded: boolean;
}

export class KinematicCharacter {
  readonly body: CharacterBody;
  readonly collider: CharacterCollider;
  private readonly ctx: CharacterPhysicsContext;
  private readonly controller: CharacterController;
  private readonly gravity: number;
  private readonly jumpSpeed: number;
  private verticalVelocity = 0;
  private grounded = false;
  private disposed = false;

  constructor(ctx: CharacterPhysicsContext, options: KinematicCharacterOptions) {
    this.ctx = ctx;
    const halfHeight = Math.max(0.05, options.totalHeight / 2 - options.radius);
    const bodyDesc = ctx.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
      options.position.x,
      options.position.y,
      options.position.z,
    );
    this.body = ctx.world.createRigidBody(bodyDesc);
    const colliderDesc = ctx.rapier.ColliderDesc.capsule(halfHeight, options.radius)
      .setCollisionGroups(options.collisionGroups)
      .setFriction(0.1)
      .setRestitution(0);
    this.collider = ctx.world.createCollider(colliderDesc, this.body);
    this.controller = ctx.world.createCharacterController(0.02);
    this.controller.enableAutostep(PLAYER.autostep, 0.2, true);
    this.controller.enableSnapToGround(PLAYER.snapToGround);
    this.controller.setMaxSlopeClimbAngle((PLAYER.maxSlopeDeg * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((25 * Math.PI) / 180);
    this.controller.setSlideEnabled(true);
    this.controller.setApplyImpulsesToDynamicBodies(options.applyImpulsesToDynamicBodies ?? true);
    this.gravity = options.gravity ?? PLAYER.gravity;
    this.jumpSpeed = options.jumpSpeed ?? PLAYER.jumpSpeed;
  }

  get handle(): number {
    return this.collider.handle;
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  getPosition(target = new Vector3()): Vector3 {
    const translation = this.body.translation();
    return target.set(translation.x, translation.y, translation.z);
  }

  step(desiredVelocity: Vector3, jump: boolean, deltaSeconds: number): CharacterStepResult {
    if (this.disposed) return { position: this.getPosition(), grounded: this.grounded };
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
    if (dt <= 0) return { position: this.getPosition(), grounded: this.grounded };

    if (this.grounded && jump) {
      this.verticalVelocity = this.jumpSpeed;
    } else {
      this.verticalVelocity -= this.gravity * dt;
      if (this.grounded && this.verticalVelocity < 0) this.verticalVelocity = -1;
    }

    const desiredTranslation = {
      x: desiredVelocity.x * dt,
      y: this.verticalVelocity * dt,
      z: desiredVelocity.z * dt,
    };
    this.controller.computeColliderMovement(
      this.collider,
      desiredTranslation,
      this.ctx.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      this.collider.collisionGroups(),
    );
    const corrected = this.controller.computedMovement();
    const current = this.body.translation();
    const next = new Vector3(current.x + corrected.x, current.y + corrected.y, current.z + corrected.z);
    this.body.setNextKinematicTranslation({ x: next.x, y: next.y, z: next.z });
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.verticalVelocity < 0) this.verticalVelocity = 0;
    return { position: next, grounded: this.grounded };
  }

  teleport(position: Vector3): void {
    this.body.setTranslation({ x: position.x, y: position.y, z: position.z }, true);
    this.body.setNextKinematicTranslation({ x: position.x, y: position.y, z: position.z });
    this.verticalVelocity = 0;
  }

  setEnabled(enabled: boolean): void {
    this.collider.setEnabled(enabled);
    this.body.setEnabled(enabled);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // Rapier's WASM world may already have been torn down by <Physics> before
    // React flushes child cleanup. Touching the freed world throws a WASM trap,
    // so disposal must be best-effort.
    try {
      this.controller.free();
    } catch {
      // World already released.
    }
    try {
      this.ctx.world.removeRigidBody(this.body);
    } catch {
      // World already released.
    }
  }
}
